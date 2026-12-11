/**
 * GET /api/place-photo?ref=places/{placeId}/photos/{photoId}&w=800
 * Turns a Google Places photo reference into an image without exposing the API key:
 * asks Google for a short-lived photo URL and redirects the browser to it.
 * Each call counts against the Place Photos SKU (1,000 free/month), so the app lazy-loads photos.
 */
import type { Config } from "@netlify/functions";

export default async (req: Request) => {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) return new Response("Not configured", { status: 501 });
  const u = new URL(req.url);
  const ref = u.searchParams.get("ref") ?? "";
  const w = Math.min(Math.max(Number(u.searchParams.get("w")) || 800, 100), 1600);
  if (!/^places\/[\w-]+\/photos\/[\w-]+$/.test(ref)) return new Response("Bad ref", { status: 400 });

  const res = await fetch(`https://places.googleapis.com/v1/${ref}/media?maxWidthPx=${w}&skipHttpRedirect=true&key=${key}`);
  if (!res.ok) return new Response("Photo unavailable", { status: 404 });
  const { photoUri } = (await res.json()) as { photoUri?: string };
  if (!photoUri) return new Response("Photo unavailable", { status: 404 });
  return new Response(null, { status: 302, headers: { Location: photoUri, "Cache-Control": "public, max-age=3600" } });
};

export const config: Config = { path: "/api/place-photo" };
