/**
 * POST /api/moderate-review  { id }
 * Community feedback moderation. New reviews are inserted as "pending" (enforced by RLS);
 * this function classifies the text with an OpenRouter model and publishes or rejects it.
 *
 * Env: OPENROUTER_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (server only, never VITE_*)
 */
import type { Config } from "@netlify/functions";
import { aiConfigured, chatJSON } from "../lib/openrouter";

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
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: service } = process.env;
  if (!url || !service || !aiConfigured()) return json({ configured: false }, 501);

  const { id } = (await req.json().catch(() => ({}))) as { id?: string };
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "id required" }, 400);

  // New-style secret keys (sb_secret_...) go only in the apikey header; legacy service_role JWTs also need Authorization.
  const headers: Record<string, string> = { apikey: service, "Content-Type": "application/json" };
  if (!service.startsWith("sb_")) headers.Authorization = `Bearer ${service}`;
  const rowRes = await fetch(`${url}/rest/v1/reviews?id=eq.${id}&select=id,text,place_name,moderation_status`, { headers });
  const [row] = (await rowRes.json()) as { id: string; text: string; place_name: string; moderation_status: string }[];
  if (!row) return json({ error: "Not found" }, 404);
  if (row.moderation_status !== "pending") return json({ status: row.moderation_status });

  type Verdict = "publish" | "reject" | "needs_review";
  let verdict: Verdict = "needs_review" as Verdict;
  let reason = "";
  try {
    const { data } = await chatJSON<{ verdict: Verdict; reason: string }>({
      system:
        "You moderate short venue reviews for a date-planning app. Publish honest opinions, including negative ones. " +
        "Reject spam, ads, links, hate, harassment, sexual content, personal info about private individuals (names, phone numbers), " +
        "or text unrelated to the venue. Use needs_review when unsure. Reply with JSON: {\"verdict\": \"publish\"|\"reject\"|\"needs_review\", \"reason\": \"...\"}.",
      user: `Venue: ${row.place_name}\nReview:\n"""${row.text.slice(0, 2000)}"""`,
      schemaName: "moderation",
      schema: SCHEMA,
      maxTokens: 300,
      budgetMs: 8000,
      validate: (d) => {
        const v = d as { verdict?: string; reason?: string };
        if (!v || !["publish", "reject", "needs_review"].includes(String(v.verdict))) throw new Error("bad verdict");
        return { verdict: v.verdict as Verdict, reason: String(v.reason ?? "") };
      },
    });
    ({ verdict, reason } = data);
  } catch {
    // Rate-limited or unavailable: leave it pending; an admin (or a later retry) can decide.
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
