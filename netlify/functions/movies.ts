/**
 * GET /api/movies?region=US
 * TMDB "Now Playing" proxy. Env: TMDB_API_KEY (v3 key) or TMDB_READ_TOKEN (v4 bearer).
 * This product uses the TMDB API but is not endorsed or certified by TMDB.
 */
import type { Config } from "@netlify/functions";

interface TmdbMovie {
  id: number;
  title: string;
  overview: string;
  poster_path: string | null;
  vote_average: number;
  release_date: string;
}

export default async (req: Request) => {
  const headers = { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" };
  const key = process.env.TMDB_API_KEY;
  const token = process.env.TMDB_READ_TOKEN;
  if (!key && !token) return new Response(JSON.stringify({ configured: false, movies: [] }), { headers });

  const region = (new URL(req.url).searchParams.get("region") ?? "US").slice(0, 2).toUpperCase();
  const url = `https://api.themoviedb.org/3/movie/now_playing?language=en-US&page=1&region=${region}${key ? `&api_key=${key}` : ""}`;
  try {
    const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) return new Response(JSON.stringify({ configured: true, movies: [], error: `TMDB ${res.status}` }), { headers });
    const data = (await res.json()) as { results: TmdbMovie[] };
    const movies = data.results.slice(0, 20).map((m) => ({
      id: m.id,
      title: m.title,
      overview: m.overview,
      poster: m.poster_path ? `https://image.tmdb.org/t/p/w342${m.poster_path}` : null,
      rating: Math.round(m.vote_average * 10) / 10,
      releaseDate: m.release_date,
    }));
    return new Response(JSON.stringify({ configured: true, movies }), { headers });
  } catch {
    return new Response(JSON.stringify({ configured: true, movies: [], error: "TMDB unreachable" }), { headers });
  }
};

export const config: Config = { path: "/api/movies" };
