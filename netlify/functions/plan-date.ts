/**
 * POST /api/plan-date
 * The AI Date Planner, via OpenRouter (see netlify/lib/openrouter.ts).
 * The browser sends the date request plus REAL candidate venues (OpenStreetMap / Google / Ticketmaster).
 * The model picks and orders stops from that list only, and this function drops any stop whose id
 * isn't a candidate, so it never invents venues.
 *
 * Responses: 200 { plan, model } · 429 { error, rateLimited, retryAfter } · 501 not configured · 502/504 failed.
 * The browser falls back to its built-in planner on anything but 200.
 */
import type { Config } from "@netlify/functions";
import { AIError, aiConfigured, chatJSON } from "../lib/openrouter";

interface Candidate {
  id: string;
  name: string;
  category: string;
  kind: string;
  priceLevel: number;
  estCost: number;
  distanceKm?: number;
  tags: string[];
  cuisine?: string;
  startsAt?: string;
  rating?: number;
  ratingCount?: number;
}

interface Body {
  request: {
    stage: string;
    vibes: string[];
    budget: number;
    date: string;
    startTime: string;
    location: { name: string };
    firstDateSafe: boolean;
    notes?: string;
    partnerName?: string;
    movie?: { title: string; runtime?: number };
  };
  candidates: Candidate[];
  sunset?: string;
  weather?: { summary: string; tempHigh: number; rainChance: number };
  avoidIds?: string[];
}

interface PlanStop {
  placeId: string;
  label: string;
  time: string;
  durationMin: number;
  estCost: number;
  why: string;
  alternativeIds: string[];
}

interface Plan {
  title: string;
  tips: string[];
  stops: PlanStop[];
}

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "tips", "stops"],
  properties: {
    title: { type: "string" },
    tips: { type: "array", items: { type: "string" } },
    stops: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["placeId", "label", "time", "durationMin", "estCost", "why", "alternativeIds"],
        properties: {
          placeId: { type: "string" },
          label: { type: "string" },
          time: { type: "string" },
          durationMin: { type: "integer" },
          estCost: { type: "integer" },
          why: { type: "string" },
          alternativeIds: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
};

const SYSTEM = `You are Great Date's planner: a well-connected best friend who always knows the spot.
Plan one date night as 2-4 timed stops in a sensible order (e.g. dinner, then a walk or event, then dessert or a nightcap).

Rules:
- Use ONLY venues from the candidate list, by their exact "id". Never invent a venue.
- Stay within the budget for two. Use each candidate's "cost" unless you have a reason to adjust it.
- Allow travel time between stops; prefer stops close together ("km" is distance from the start).
- First Date Safe: public places, quiet enough to talk, easy exit after the first stop, main part under 2 hours.
- If rain is likely, avoid outdoor stops. If sunset falls during the night, time a scenic stop around it.
- Prefer well-rated independent spots ("rating" 0-5, "votes" = number of ratings).
- Honor partner interests and notes so the planner looks like they listened.

Output JSON only, matching the schema: title (short, warm), tips (1-3 practical tips), stops with
placeId, label (e.g. "Dinner"), time ("HH:MM" 24h), durationMin, estCost (USD for two), why (one short,
specific sentence), alternativeIds (up to 2 similar candidate ids).
Voice: confident, warm, plain. "Quiet enough to actually talk" beats "intimate ambiance". No emoji.`;

function json(data: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...extra } });
}

/** Compact candidate rows keep the prompt small, so the model answers well inside 10 seconds. */
function compact(c: Candidate) {
  return {
    id: c.id,
    name: c.name,
    kind: c.kind,
    cat: c.category,
    cost: c.estCost,
    km: c.distanceKm,
    ...(c.rating ? { rating: c.rating, votes: c.ratingCount } : {}),
    ...(c.tags?.length ? { tags: c.tags.slice(0, 3) } : {}),
    ...(c.startsAt ? { startsAt: c.startsAt } : {}),
  };
}

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  if (!aiConfigured()) return json({ error: "AI planner not configured", configured: false }, 501);

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const candidates = (body.candidates ?? []).slice(0, 70);
  if (candidates.length < 2 || !body.request) return json({ error: "Not enough candidates" }, 400);

  const r = body.request;
  const brief = [
    `Location: ${r.location?.name}`,
    `Date: ${r.date}, starting ${r.startTime}`,
    `Relationship stage: ${r.stage}`,
    `Vibes: ${r.vibes?.join(", ") || "romantic"}`,
    `Budget for two: $${r.budget}`,
    `First Date Safe: ${r.firstDateSafe ? "yes" : "no"}`,
    r.partnerName ? `Partner: ${r.partnerName}` : "",
    r.notes ? `Notes and partner interests: ${r.notes}` : "",
    r.movie
      ? `They want to see "${r.movie.title}"${r.movie.runtime ? ` (${r.movie.runtime} min + ~20 min trailers)` : ""}: include a movie-theater stop sized to that, usually after dinner.`
      : "",
    body.sunset ? `Sunset: ${body.sunset}` : "",
    body.weather ? `Weather: ${body.weather.summary}, high ${body.weather.tempHigh}°F, ${body.weather.rainChance}% rain` : "",
    body.avoidIds?.length ? `Do not use these ids: ${body.avoidIds.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const ids = new Set(candidates.map((c) => c.id));

  try {
    const { data: plan, model } = await chatJSON<Plan>({
      system: SYSTEM,
      user: `${brief}\n\nCandidates:\n${JSON.stringify(candidates.map(compact))}`,
      schemaName: "date_plan",
      schema: SCHEMA,
      maxTokens: 1200,
      budgetMs: 9000,
      validate: (d) => {
        const p = d as Plan;
        if (!p || !Array.isArray(p.stops)) throw new Error("no stops");
        // Enforce "never invent venues"
        const stops = p.stops
          .filter((s) => s && ids.has(s.placeId))
          .map((s) => ({
            ...s,
            alternativeIds: (Array.isArray(s.alternativeIds) ? s.alternativeIds : []).filter((id) => ids.has(id) && id !== s.placeId).slice(0, 3),
          }));
        if (!stops.length) throw new Error("no valid stops");
        return { title: String(p.title || "Your night out"), tips: Array.isArray(p.tips) ? p.tips.map(String).slice(0, 3) : [], stops };
      },
    });
    return json({ plan, model });
  } catch (err) {
    if (err instanceof AIError) {
      const headers: Record<string, string> = err.retryAfterSec ? { "Retry-After": String(err.retryAfterSec) } : {};
      return json({ error: err.friendly, rateLimited: err.status === 429, retryAfter: err.retryAfterSec }, err.status, headers);
    }
    console.error("plan-date failed:", err);
    return json({ error: "The AI planner isn't available right now." }, 502);
  }
};

export const config: Config = { path: "/api/plan-date" };
