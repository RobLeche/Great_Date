/**
 * POST /api/plan-date
 * The AI Date Planner. The client sends the date request plus a list of REAL candidate
 * venues (OpenStreetMap / Ticketmaster). Claude picks and sequences stops from that list
 * only, and the server rejects any stop whose id isn't a candidate: it never invents venues.
 *
 * Env: ANTHROPIC_API_KEY (required), CLAUDE_MODEL (optional, defaults to claude-opus-5-5)
 */
import Anthropic from "@anthropic-ai/sdk";
import type { Config } from "@netlify/functions";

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

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "tips", "stops"],
  properties: {
    title: { type: "string", description: "Short, warm plan title, e.g. 'Candlelight and a riverfront walk'" },
    tips: { type: "array", items: { type: "string" }, description: "1-3 practical tips (reservations, timing, weather, alcohol rules)" },
    stops: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["placeId", "label", "time", "durationMin", "estCost", "why", "alternativeIds"],
        properties: {
          placeId: { type: "string" },
          label: { type: "string", description: "Role of the stop, e.g. Dinner, Sunset walk, Nightcap" },
          time: { type: "string", description: "Start time HH:MM, 24h" },
          durationMin: { type: "integer" },
          estCost: { type: "integer", description: "Estimated spend for two, USD" },
          why: { type: "string", description: "One or two short, specific sentences on why this fits" },
          alternativeIds: { type: "array", items: { type: "string" }, description: "Up to 3 Plan B candidate ids of a similar kind" },
        },
      },
    },
  },
} as const;

const SYSTEM = `You are Great Date's planner: a well-connected best friend who always knows the spot.
Build one complete date night as 2-4 timed stops in a sensible order (e.g. dinner, then a walk or event, then dessert or a nightcap).

Hard rules:
- Use ONLY venues from the candidate list, referenced by their exact id. Never invent a venue.
- Stay within the budget for two. Use each candidate's estCost as the default spend unless you have a reason to adjust it.
- Leave realistic travel time between stops; prefer stops close to each other.
- First Date Safe means: public places, quiet enough to talk, an easy exit after the first stop, main part under 2 hours.
- If rain is likely, avoid outdoor stops. If sunset falls during the night, time a scenic stop around it.
- Prefer well-rated independent spots when a rating is given (rating is 0-5, ratingCount is how many people rated it).
- Respect partner interests and notes: the plan should make the planner look like they listened.

Voice for "why" and tips: confident, warm, plain and specific. "Quiet enough to actually talk" beats "intimate ambiance". No cheese, no hype, no emoji.`;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: "AI planner not configured", configured: false }, 501);

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const candidates = (body.candidates ?? []).slice(0, 120);
  if (candidates.length < 2 || !body.request) return json({ error: "Not enough candidates" }, 400);

  const r = body.request;
  const brief = [
    `Location: ${r.location?.name}`,
    `Date: ${r.date}, starting ${r.startTime}`,
    `Relationship stage: ${r.stage}`,
    `Vibes: ${r.vibes.join(", ") || "romantic"}`,
    `Budget for two: $${r.budget}`,
    `First Date Safe: ${r.firstDateSafe ? "yes" : "no"}`,
    r.partnerName ? `Partner: ${r.partnerName}` : "",
    r.notes ? `Notes and partner interests: ${r.notes}` : "",
    r.movie
      ? `They want to see the movie "${r.movie.title}"${r.movie.runtime ? ` (${r.movie.runtime} min + ~20 min trailers)` : ""}: include a movie-theater stop sized to that runtime, usually after dinner.`
      : "",
    body.sunset ? `Sunset: ${body.sunset}` : "",
    body.weather ? `Weather: ${body.weather.summary}, high ${body.weather.tempHigh}°F, ${body.weather.rainChance}% chance of rain` : "",
    body.avoidIds?.length ? `Avoid these ids (already used or rejected): ${body.avoidIds.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const client = new Anthropic();
  try {
    const response = await client.beta.messages.create({
      model: process.env.CLAUDE_MODEL || "claude-opus-5-5",
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `${brief}\n\nCandidates (JSON):\n${JSON.stringify(candidates)}\n\nPlan the night.`,
        },
      ],
    });

    if (response.stop_reason === "refusal") return json({ error: "The planner declined this request." }, 422);
    const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    const plan = JSON.parse(text) as {
      title: string;
      tips: string[];
      stops: { placeId: string; label: string; time: string; durationMin: number; estCost: number; why: string; alternativeIds: string[] }[];
    };

    // Enforce "never invent venues"
    const ids = new Set(candidates.map((c) => c.id));
    plan.stops = plan.stops
      .filter((s) => ids.has(s.placeId))
      .map((s) => ({ ...s, alternativeIds: s.alternativeIds.filter((id) => ids.has(id) && id !== s.placeId).slice(0, 3) }));
    if (plan.stops.length < 1) return json({ error: "Planner returned no valid stops" }, 502);

    return json({ plan, model: response.model });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return json({ error: "The planner is busy. Try again in a minute." }, 429);
    if (err instanceof Anthropic.AuthenticationError) return json({ error: "AI planner key is invalid" }, 501);
    if (err instanceof Anthropic.APIError) return json({ error: `Planner error (${err.status})` }, 502);
    if (err instanceof SyntaxError) return json({ error: "Planner returned malformed JSON" }, 502);
    return json({ error: "Planner unavailable" }, 502);
  }
};

export const config: Config = { path: "/api/plan-date" };
