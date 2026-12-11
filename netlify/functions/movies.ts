/**
 * GET /api/movies?list=now_playing|upcoming|streaming&region=US
 * GET /api/movies?id=123&region=US      (details: runtime, genres, rating, trailer, where to stream)
 *
 * TMDB proxy. Env: TMDB_API_KEY (v3 key) or TMDB_READ_TOKEN (v4 bearer).
 * This product uses the TMDB API but is not endorsed or certified by TMDB.
 * Streaming availability is provided to TMDB by JustWatch.
 */
import type { Config } from "@netlify/functions";

interface TmdbMovie {
  id: number;
  title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  vote_count: number;
  release_date: string;
  genre_ids?: number[];
}

interface TmdbDetails extends TmdbMovie {
  runtime: number | null;
  tagline: string;
  genres: { id: number; name: string }[];
  videos?: { results: { key: string; site: string; type: string; official: boolean; name: string }[] };
  release_dates?: { results: { iso_3166_1: string; release_dates: { certification: string; type: number }[] }[] };
  "watch/providers"?: {
    results: Record<string, { link: string; flatrate?: Provider[]; rent?: Provider[]; buy?: Provider[] }>;
  };
}

interface Provider {
  provider_name: string;
  logo_path: string;
}

const IMG = "https://image.tmdb.org/t/p/";

function headers(ttl: number) {
  return {
    "Content-Type": "application/json",
    "Cache-Control": "public, max-age=900",
    "Netlify-CDN-Cache-Control": `public, durable, s-maxage=${ttl}, stale-while-revalidate=${ttl}`,
  };
}

function summary(m: TmdbMovie) {
  return {
    id: m.id,
    title: m.title,
    overview: m.overview,
    poster: m.poster_path ? `${IMG}w342${m.poster_path}` : null,
    backdrop: m.backdrop_path ? `${IMG}w780${m.backdrop_path}` : null,
    rating: Math.round(m.vote_average * 10) / 10,
    voteCount: m.vote_count,
    releaseDate: m.release_date,
    genreIds: m.genre_ids ?? [],
  };
}

export default async (req: Request) => {
  const key = process.env.TMDB_API_KEY;
  const token = process.env.TMDB_READ_TOKEN;
  if (!key && !token) return new Response(JSON.stringify({ configured: false, movies: [] }), { headers: headers(3600) });

  const u = new URL(req.url);
  const region = (u.searchParams.get("region") ?? "US").replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase() || "US";
  const list = u.searchParams.get("list") ?? "now_playing";
  const id = Number(u.searchParams.get("id"));

  const tmdb = async <T,>(path: string): Promise<T> => {
    const sep = path.includes("?") ? "&" : "?";
    const res = await fetch(`https://api.themoviedb.org/3${path}${key ? `${sep}api_key=${key}` : ""}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error(`TMDB ${res.status}`);
    return (await res.json()) as T;
  };

  try {
    // ----- details for one movie -----
    if (Number.isInteger(id) && id > 0) {
      const d = await tmdb<TmdbDetails>(`/movie/${id}?language=en-US&append_to_response=videos,release_dates,watch/providers`);
      const videos = d.videos?.results.filter((v) => v.site === "YouTube") ?? [];
      const trailer = videos.find((v) => v.type === "Trailer" && v.official) ?? videos.find((v) => v.type === "Trailer") ?? videos[0];
      const cert = d.release_dates?.results
        .find((r) => r.iso_3166_1 === region)
        ?.release_dates.map((r) => r.certification)
        .find(Boolean);
      const wp = d["watch/providers"]?.results?.[region];
      const prov = (list?: Provider[]) => (list ?? []).slice(0, 6).map((p) => ({ name: p.provider_name, logo: `${IMG}w92${p.logo_path}` }));
      return new Response(
        JSON.stringify({
          configured: true,
          movie: {
            ...summary(d),
            genreIds: d.genres.map((g) => g.id),
            genres: d.genres.map((g) => g.name),
            runtime: d.runtime,
            tagline: d.tagline,
            certification: cert ?? null,
            trailerKey: trailer?.key ?? null,
            watch: wp ? { link: wp.link, stream: prov(wp.flatrate), rent: prov(wp.rent), buy: prov(wp.buy) } : null,
          },
        }),
        { headers: headers(43200) },
      );
    }

    // ----- lists -----
    const today = new Date().toISOString().slice(0, 10);
    let results: TmdbMovie[];
    if (list === "upcoming") {
      const pages = await Promise.all([1, 2].map((p) => tmdb<{ results: TmdbMovie[] }>(`/movie/upcoming?language=en-US&page=${p}&region=${region}`)));
      results = pages
        .flatMap((p) => p.results)
        .filter((m) => m.release_date > today)
        .sort((a, b) => a.release_date.localeCompare(b.release_date));
    } else if (list === "streaming") {
      // Popular recent movies that are on a subscription streaming service in this region.
      const since = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
      results = (
        await tmdb<{ results: TmdbMovie[] }>(
          `/discover/movie?language=en-US&sort_by=popularity.desc&watch_region=${region}&with_watch_monetization_types=flatrate&primary_release_date.gte=${since}&vote_count.gte=50`,
        )
      ).results;
    } else {
      const pages = await Promise.all([1, 2].map((p) => tmdb<{ results: TmdbMovie[] }>(`/movie/now_playing?language=en-US&page=${p}&region=${region}`)));
      results = pages.flatMap((p) => p.results).sort((a, b) => b.vote_count * b.vote_average - a.vote_count * a.vote_average);
    }
    const seen = new Set<number>();
    const movies = results.filter((m) => !seen.has(m.id) && seen.add(m.id)).slice(0, 36).map(summary);
    return new Response(JSON.stringify({ configured: true, list, movies }), { headers: headers(21600) });
  } catch (e) {
    return new Response(JSON.stringify({ configured: true, movies: [], error: (e as Error).message }), {
      headers: { "Content-Type": "application/json" },
    });
  }
};

export const config: Config = { path: "/api/movies" };
