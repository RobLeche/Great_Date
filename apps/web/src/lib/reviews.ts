import type { Review } from "./types";
import { readJSON, writeJSON, KEYS, uid } from "./storage";
import { ensureUser, getSupabase } from "./supabase";
import { SEED_REVIEWS } from "../data/seed";

const BLOCK = /\b(fuck|shit|bitch|cunt|nigg|fag|retard|kill yourself|kys)\b|https?:\/\/|www\./i;

/** Light client-side screen. Server-side AI moderation runs in the moderate-review function. */
export function screen(text: string): Review["status"] {
  return BLOCK.test(text) ? "pending" : "published";
}

interface Row {
  id: string;
  place_ref: string;
  place_name: string;
  author_name: string;
  overall: number;
  romance_score: number;
  first_date_friendly: boolean;
  noise: Review["noise"];
  value_score: number;
  spent_amount: number | null;
  text: string;
  created_at: string;
  moderation_status: Review["status"];
}

const fromRow = (r: Row): Review => ({
  id: r.id,
  placeId: r.place_ref,
  placeName: r.place_name,
  author: r.author_name,
  overall: r.overall,
  romance: r.romance_score,
  firstDateFriendly: r.first_date_friendly,
  noise: r.noise,
  worthIt: r.value_score >= 3,
  spent: r.spent_amount ?? undefined,
  text: r.text,
  createdAt: r.created_at,
  status: r.moderation_status,
});

export async function listReviews(placeId: string): Promise<Review[]> {
  const local = readJSON<Review[]>(KEYS.reviews, []).filter((r) => r.placeId === placeId);
  let remote: Review[] = [];
  const supabase = await getSupabase();
  if (supabase) {
    const { data } = await supabase
      .from("reviews")
      .select("*")
      .eq("place_ref", placeId)
      .eq("moderation_status", "published")
      .order("created_at", { ascending: false })
      .limit(50);
    remote = (data as Row[] | null)?.map(fromRow) ?? [];
  }
  const ids = new Set(remote.map((r) => r.id));
  return [...remote, ...local.filter((r) => !ids.has(r.id))];
}

export async function addReview(input: Omit<Review, "id" | "createdAt" | "status">): Promise<Review> {
  const review: Review = { ...input, id: uid("r-"), createdAt: new Date().toISOString(), status: screen(input.text) };
  writeJSON(KEYS.reviews, [review, ...readJSON<Review[]>(KEYS.reviews, [])]);
  const supabase = await getSupabase();
  if (supabase && (await ensureUser())) {
    const { data } = await supabase.from("reviews").insert({
      place_ref: review.placeId,
      place_name: review.placeName,
      author_name: review.author,
      overall: review.overall,
      romance_score: review.romance,
      first_date_friendly: review.firstDateFriendly,
      noise: review.noise,
      value_score: review.worthIt ? 4 : 2,
      spent_amount: review.spent ?? null,
      text: review.text,
    }).select("id").single();
    // New rows land as "pending"; the moderate-review function publishes or rejects them.
    if (data?.id) fetch("/api/moderate-review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: data.id }) }).catch(() => {});
  }
  return review;
}

export function scoreOf(reviews: Review[]) {
  const pub = reviews.filter((r) => r.status === "published");
  if (!pub.length) return null;
  const avg = (f: (r: Review) => number) => pub.reduce((n, r) => n + f(r), 0) / pub.length;
  const noiseCounts = { quiet: 0, moderate: 0, loud: 0 };
  pub.forEach((r) => noiseCounts[r.noise]++);
  const noise = (Object.entries(noiseCounts).sort((a, b) => b[1] - a[1])[0][0]) as Review["noise"];
  return {
    count: pub.length,
    dateWorthy: Math.round(avg((r) => (r.overall + r.romance) / 2) * 10) / 10,
    firstDatePct: Math.round(avg((r) => (r.firstDateFriendly ? 1 : 0)) * 100),
    worthItPct: Math.round(avg((r) => (r.worthIt ? 1 : 0)) * 100),
    noise,
  };
}

export { SEED_REVIEWS };
