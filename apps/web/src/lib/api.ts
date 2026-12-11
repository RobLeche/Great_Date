import type { Itinerary, Place, PlanRequest, Stop } from "./types";
import { estimateCost } from "./overpass";
import { loadPlaces } from "./places";
import { getDayContext } from "./weather";
import { movieLink, planLocally, retime, summaryFor } from "./planner";
import { distanceKm } from "./geo";
import { uid } from "./storage";

export interface Movie {
  id: number;
  title: string;
  overview: string;
  poster: string | null;
  backdrop: string | null;
  rating: number;
  voteCount: number;
  releaseDate: string;
  genreIds: number[];
}

export interface WatchProvider {
  name: string;
  logo: string;
}

export interface MovieDetails extends Movie {
  genres: string[];
  runtime: number | null;
  tagline: string;
  certification: string | null;
  trailerKey: string | null;
  watch: { link: string; stream: WatchProvider[]; rent: WatchProvider[]; buy: WatchProvider[] } | null;
}

export type MovieList = "now_playing" | "upcoming" | "streaming";

async function getJSON<T>(url: string, timeoutMs = 8000): Promise<T | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok || !res.headers.get("content-type")?.includes("json")) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export async function fetchEvents(lat: number, lon: number, date: string, days = 1) {
  const data = await getJSON<{ configured: boolean; events: Place[] }>(`/api/events?lat=${lat}&lon=${lon}&date=${date}&days=${days}`);
  return {
    configured: !!data?.configured,
    events: (data?.events ?? []).map((e) => ({ ...e, distanceKm: distanceKm({ lat, lon }, e) })),
  };
}

export async function fetchMovies(list: MovieList = "now_playing", region = "US") {
  const data = await getJSON<{ configured: boolean; movies: Movie[] }>(`/api/movies?list=${list}&region=${region}`);
  return { configured: !!data?.configured, movies: data?.movies ?? [] };
}

export async function fetchMovie(id: number, region = "US") {
  const data = await getJSON<{ configured: boolean; movie?: MovieDetails }>(`/api/movies?id=${id}&region=${region}`);
  return data?.movie ?? null;
}

/** Pick a compact, varied candidate list for the AI planner: nearest few per category. */
function candidatesFor(places: Place[], avoid: Set<string>) {
  // Kept small (~65) so the AI request finishes well inside Netlify's 10-second limit.
  const per: Record<string, number> = { restaurant: 14, bar: 10, cafe: 5, dessert: 6, culture: 7, cinema: 3, activity: 5, scenic: 8, event: 7 };
  const byCat = new Map<string, Place[]>();
  for (const p of [...places].sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0))) {
    if (avoid.has(p.id)) continue;
    const list = byCat.get(p.category) ?? [];
    if (list.length < (per[p.category] ?? 6)) list.push(p);
    byCat.set(p.category, list);
  }
  return [...byCat.values()].flat();
}

export interface PlanOptions {
  history?: string[];
  avoidIds?: string[];
  shuffle?: number;
  preferAI?: boolean;
  onStatus?: (s: string) => void;
}

/**
 * The full planning pipeline:
 * real places (OSM) + events (Ticketmaster, if configured) + weather/sunset
 * -> AI planner (Claude, if configured) -> fallback to the local planner.
 */
export async function createPlan(req: PlanRequest, opts: PlanOptions = {}): Promise<Itinerary> {
  const { lat, lon } = req.location;
  opts.onStatus?.("Scouting spots near you…");
  const [{ places }, day, ev] = await Promise.all([
    loadPlaces(lat, lon),
    getDayContext(lat, lon, req.date),
    fetchEvents(lat, lon, req.date),
  ]);
  const all = [...places, ...ev.events.filter((e) => e.startsAt?.startsWith(req.date))];
  if (all.length < 3) throw new Error("Nothing matches that yet. Try a bigger city nearby or a different location.");

  const ctx = { ...day, places: all, history: opts.history, avoidIds: opts.avoidIds, shuffle: opts.shuffle };

  if (opts.preferAI !== false) {
    opts.onStatus?.("Finding the quiet corner booth…");
    const ai = await planWithAI(req, ctx.places, day, opts.avoidIds ?? []);
    if (ai.itinerary) return ai.itinerary;
    if (ai.notice) {
      opts.onStatus?.("Lining up the night…");
      return { ...planLocally(req, ctx), notice: ai.notice };
    }
  }
  opts.onStatus?.("Lining up the night…");
  return planLocally(req, ctx);
}

async function planWithAI(
  req: PlanRequest,
  places: Place[],
  day: { sunset?: string; weather?: Itinerary["weather"] },
  avoidIds: string[],
): Promise<{ itinerary?: Itinerary; notice?: string }> {
  const candidates = candidatesFor(places, new Set(avoidIds));
  const byId = new Map(candidates.map((p) => [p.id, p]));
  const ctl = new AbortController();
  // The function gives up by ~9s (Netlify's limit is 10s); don't wait much longer than that.
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const res = await fetch("/api/plan-date", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: ctl.signal,
      body: JSON.stringify({
        request: req,
        sunset: day.sunset,
        weather: day.weather,
        avoidIds,
        candidates: candidates.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          kind: p.kind,
          priceLevel: p.priceLevel,
          estCost: estimateCost(p),
          distanceKm: Math.round((p.distanceKm ?? 0) * 10) / 10,
          tags: p.tags,
          cuisine: p.cuisine,
          rating: p.rating,
          ratingCount: p.ratingCount,
          startsAt: p.startsAt,
        })),
      }),
    });
    // AI not configured, or plain `vite` dev with no functions running: fall back quietly.
    if (res.status === 501 || res.status === 404 || !res.headers.get("content-type")?.includes("json")) return {};
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string; rateLimited?: boolean };
      return {
        notice: err.rateLimited
          ? `${err.error ?? "Our free AI planner is busy right now."} This plan comes from our built-in planner instead.`
          : "The AI planner didn't answer in time, so this plan comes from our built-in planner.",
      };
    }
    const { plan } = (await res.json()) as {
      plan: {
        title: string;
        tips: string[];
        stops: { placeId: string; label: string; time: string; durationMin: number; estCost: number; why: string; alternativeIds: string[] }[];
      };
    };
    const stops: Stop[] = plan.stops.flatMap((s) => {
      const place = byId.get(s.placeId);
      if (!place) return [];
      const alternatives = s.alternativeIds.map((id) => byId.get(id)).filter((p): p is Place => !!p);
      // top up Plan B options from the same category
      for (const p of candidates) {
        if (alternatives.length >= 3) break;
        if (p.category === place.category && p.id !== place.id && !alternatives.includes(p)) alternatives.push(p);
      }
      return [
        {
          id: uid("s-"),
          time: /^\d{2}:\d{2}$/.test(s.time) ? s.time : req.startTime,
          durationMin: Math.min(Math.max(s.durationMin, 20), 240),
          label: s.label,
          place,
          estCost: Math.max(0, Math.round(s.estCost)),
          why: s.why,
          link: req.movie && place.category === "cinema" ? movieLink(req.movie.title) : undefined,
          alternatives,
        },
      ];
    });
    if (!stops.length) return { notice: "The AI planner's answer didn't fit, so this plan comes from our built-in planner." };
    const itinerary: Itinerary = {
      id: uid("it-"),
      title: plan.title,
      summary: summaryFor(stops, req),
      createdAt: new Date().toISOString(),
      request: req,
      stops,
      sunset: day.sunset,
      weather: day.weather,
      source: "ai",
      tips: plan.tips.slice(0, 4),
    };
    return { itinerary };
  } catch {
    return { notice: "The AI planner didn't answer in time, so this plan comes from our built-in planner." };
  } finally {
    clearTimeout(timer);
  }
}

export { retime };
