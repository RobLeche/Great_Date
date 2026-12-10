/**
 * POST /api/moderate-review  { id }
 * Community feedback moderation. New reviews are inserted as "pending" (enforced by RLS);
 * this function classifies the text with Claude and publishes or rejects it.
 *
 * Env: ANTHROPIC_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (server only, never VITE_*)
 */
import Anthropic from "@anthropic-ai/sdk";
import type { Config } from "@netlify/functions";

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["verdict", "reason"],
  properties: {
    verdict: { type: "string", enum: ["publish", "reject", "needs_review"] },
    reason: { type: "string" },
  },
} as const;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: service, ANTHROPIC_API_KEY } = process.env;
  if (!url || !service || !ANTHROPIC_API_KEY) return json({ configured: false }, 501);

  const { id } = (await req.json().catch(() => ({}))) as { id?: string };
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "id required" }, 400);

  // New-style secret keys (sb_secret_...) go only in the apikey header; legacy service_role JWTs also need Authorization.
  const headers: Record<string, string> = { apikey: service, "Content-Type": "application/json" };
  if (!service.startsWith("sb_")) headers.Authorization = `Bearer ${service}`;
  const rowRes = await fetch(`${url}/rest/v1/reviews?id=eq.${id}&select=id,text,place_name,moderation_status`, { headers });
  const [row] = (await rowRes.json()) as { id: string; text: string; place_name: string; moderation_status: string }[];
  if (!row) return json({ error: "Not found" }, 404);
  if (row.moderation_status !== "pending") return json({ status: row.moderation_status });

  const client = new Anthropic();
  let verdict: "publish" | "reject" | "needs_review" = "needs_review";
  let reason = "";
  try {
    const res = await client.beta.messages.create({
      model: process.env.CLAUDE_MODERATION_MODEL || "claude-opus-5-5",
      max_tokens: 2000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system:
        "You moderate short venue reviews for a date-planning app. Publish honest opinions, including negative ones. " +
        "Reject spam, ads, links, hate, harassment, sexual content, personal info about private individuals (names, phone numbers), " +
        "or text unrelated to the venue. Use needs_review when unsure.",
      messages: [{ role: "user", content: `Venue: ${row.place_name}\nReview:\n"""${row.text.slice(0, 2000)}"""` }],
    });
    if (res.stop_reason !== "refusal") {
      const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      ({ verdict, reason } = JSON.parse(text));
    }
  } catch {
    return json({ status: "pending" }, 202);
  }

  if (verdict === "needs_review") return json({ status: "pending", reason });
  const status = verdict === "publish" ? "published" : "rejected";
  await fetch(`${url}/rest/v1/reviews?id=eq.${id}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ moderation_status: status, moderation_reason: reason }),
  });
  return json({ status });
};

export const config: Config = { path: "/api/moderate-review" };
