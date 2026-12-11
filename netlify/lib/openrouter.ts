/**
 * Server-only OpenRouter client (OpenAI-compatible API) shared by Netlify Functions.
 * The API key is read from OPENROUTER_API_KEY and never reaches the browser.
 *
 * Env:
 *   OPENROUTER_API_KEY         required
 *   OPENROUTER_MODEL           primary model   (default meta/muse-ember-1.1:free)
 *   OPENROUTER_FALLBACK_MODEL  second model    (default google/gemma-4-31b-it:free; "none" to disable)
 *   OPENROUTER_REASONING       reasoning effort for reasoning models (default "minimal": keeps replies fast)
 *   OPENROUTER_BASE_URL        testing only: point at a mock server instead of openrouter.ai
 */
import OpenAI from "openai";
import type { ChatCompletionCreateParamsNonStreaming } from "openai/resources/chat/completions";

export const PRIMARY_MODEL = process.env.OPENROUTER_MODEL || "meta/muse-ember-1.1:free";
export const FALLBACK_MODEL =
  process.env.OPENROUTER_FALLBACK_MODEL === "none" ? "" : process.env.OPENROUTER_FALLBACK_MODEL || "google/gemma-4-31b-it:free";

/** An error that is safe to show to users. */
export class AIError extends Error {
  constructor(
    readonly status: number,
    readonly friendly: string,
    readonly retryAfterSec?: number,
  ) {
    super(friendly);
  }
}

export function aiConfigured() {
  return !!process.env.OPENROUTER_API_KEY;
}

let client: OpenAI | null = null;
function getClient() {
  client ??= new OpenAI({
    baseURL: process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1",
    apiKey: process.env.OPENROUTER_API_KEY,
    maxRetries: 0, // we manage retries ourselves to stay inside Netlify's 10s limit
    defaultHeaders: {
      // Optional OpenRouter attribution headers
      "HTTP-Referer": process.env.URL || "https://great-date.netlify.app",
      "X-Title": "Great Date",
    },
  });
  return client;
}

/** Pull a JSON object out of a reply, tolerating ```json fences or stray text. */
function parseJSON(text: string | null | undefined): unknown {
  if (!text) throw new Error("empty reply");
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("no JSON in reply");
    return JSON.parse(cleaned.slice(start, end + 1));
  }
}

interface OpenRouterErrorBody {
  message?: string;
  code?: number;
  metadata?: { provider_name?: string; provider_code?: string | number; error_type?: string };
}

function retryAfter(headers: Headers | undefined): number | undefined {
  const reset = Number(headers?.get("x-ratelimit-reset"));
  if (Number.isFinite(reset) && reset > 0) return Math.max(1, Math.round((reset - Date.now()) / 1000));
  const ra = Number(headers?.get("retry-after"));
  return Number.isFinite(ra) && ra > 0 ? ra : undefined;
}

export interface ChatJSONOptions<T> {
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
  maxTokens: number;
  /** Total time for all attempts. Netlify sync functions stop at 10s, so leave headroom. */
  budgetMs?: number;
  /** Throw if the parsed object isn't usable; the next model is tried. */
  validate?: (data: unknown) => T;
}

/**
 * Ask for a JSON object. Tries the primary model, then the fallback model, within one time budget.
 * - 429 from an overloaded upstream provider: try the fallback model.
 * - 429 from OpenRouter's own free-tier limit: stop (the fallback shares that limit) and throw a friendly AIError.
 */
export async function chatJSON<T>(opts: ChatJSONOptions<T>): Promise<{ data: T; model: string }> {
  if (!aiConfigured()) throw new AIError(501, "The AI planner isn't set up yet.");
  const models = [...new Set([PRIMARY_MODEL, FALLBACK_MODEL].filter(Boolean))];
  const budget = opts.budgetMs ?? 9000;
  const started = Date.now();
  let lastError: unknown;

  for (let i = 0; i < models.length; i++) {
    const remaining = budget - (Date.now() - started);
    if (remaining < 1500) break;
    // Leave the fallback at least ~2.5s if the primary is slow.
    const timeout = i < models.length - 1 ? Math.max(1500, Math.min(remaining - 2500, 6500)) : remaining;

    const body = {
      model: models[i],
      max_tokens: opts.maxTokens,
      temperature: 0.4,
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: opts.user },
      ],
      response_format: { type: "json_schema", json_schema: { name: opts.schemaName, strict: true, schema: opts.schema } },
      // OpenRouter extension: keep reasoning short and out of the reply so we finish in time.
      reasoning: { effort: process.env.OPENROUTER_REASONING || "minimal", exclude: true },
    } as unknown as ChatCompletionCreateParamsNonStreaming;

    try {
      const completion = await getClient().chat.completions.create(body, { timeout });
      const choice = completion.choices[0];
      if (choice?.finish_reason === "length") throw new Error("reply cut off at max_tokens");
      const parsed = parseJSON(choice?.message?.content);
      const data = opts.validate ? opts.validate(parsed) : (parsed as T);
      return { data, model: completion.model || models[i] };
    } catch (err) {
      lastError = err;
      if (err instanceof OpenAI.RateLimitError) {
        const meta = (err.error as OpenRouterErrorBody | undefined)?.metadata;
        const upstream = !!(meta?.provider_name || meta?.provider_code);
        if (upstream) continue; // that model's provider is busy: try the fallback model
        const wait = retryAfter(err.headers);
        throw new AIError(
          429,
          wait && wait > 3600
            ? "Our free AI planner has hit today's limit. We'll plan with our built-in planner until it resets."
            : "Our free AI planner is busy right now. Give it a minute and try again.",
          wait,
        );
      }
      if (err instanceof OpenAI.AuthenticationError || err instanceof OpenAI.PermissionDeniedError) {
        throw new AIError(502, "The AI planner's key isn't working.");
      }
      // Timeouts, 5xx, 404 (model unavailable / privacy settings), bad JSON: try the next model.
      continue;
    }
  }

  if (lastError instanceof OpenAI.RateLimitError) {
    throw new AIError(429, "Our free AI planner is busy right now. Give it a minute and try again.", retryAfter(lastError.headers));
  }
  if (lastError instanceof OpenAI.APIConnectionTimeoutError || (lastError as Error | undefined)?.name === "AbortError") {
    throw new AIError(504, "The AI planner took too long.");
  }
  console.error("OpenRouter failed:", lastError instanceof Error ? lastError.message : lastError);
  throw new AIError(502, "The AI planner isn't available right now.");
}
