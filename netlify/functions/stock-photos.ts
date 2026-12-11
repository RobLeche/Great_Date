/**
 * GET /api/stock-photos?topic=wine-bar
 * Representative stock photos from Pexels for venues that have no real photo.
 * Topics are a fixed list (no free-text queries), and each topic's response is cached at the edge
 * for a week, so the whole site uses a few dozen Pexels requests per week.
 * Env: PEXELS_API_KEY. Free: 200 requests/hour, 20,000/month. Credit photographers and link to Pexels.
 */
import type { Config } from "@netlify/functions";

const TOPICS: Record<string, string> = {
  restaurant: "restaurant dinner table candlelight",
  "restaurant-italian": "italian restaurant pasta dinner",
  "restaurant-steak": "steakhouse dinner",
  "restaurant-sushi": "sushi restaurant",
  "restaurant-mexican": "mexican restaurant tacos",
  "restaurant-seafood": "seafood restaurant dinner",
  "restaurant-asian": "asian restaurant dinner",
  "restaurant-casual": "cozy casual restaurant",
  "wine-bar": "wine bar glasses",
  "cocktail-bar": "cocktail bar",
  bar: "bar drinks night",
  pub: "pub beer",
  brewery: "craft brewery beer",
  cafe: "coffee shop latte",
  dessert: "dessert cafe cake",
  "ice-cream": "ice cream cone",
  bakery: "bakery pastries",
  gallery: "art gallery",
  museum: "museum interior",
  theater: "theater stage audience",
  cinema: "movie theater seats",
  bowling: "bowling alley",
  arcade: "arcade games neon",
  activity: "couple having fun night out",
  beach: "beach sunset",
  viewpoint: "city skyline sunset view",
  garden: "botanical garden",
  park: "park sunset",
  pier: "pier sunset",
  marina: "marina boats sunset",
  event: "concert crowd lights",
};

export default async (req: Request) => {
  const key = process.env.PEXELS_API_KEY;
  if (!key) return Response.json({ configured: false, photos: [] }, { headers: { "Cache-Control": "public, max-age=3600" } });
  const topic = new URL(req.url).searchParams.get("topic") ?? "";
  const query = TOPICS[topic];
  if (!query) return Response.json({ error: "unknown topic" }, { status: 400 });

  const res = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&orientation=landscape&per_page=15`, {
    headers: { Authorization: key },
  });
  if (!res.ok) return Response.json({ configured: true, photos: [], error: `pexels ${res.status}` });
  const data = (await res.json()) as {
    photos?: { url: string; alt?: string; photographer: string; photographer_url: string; src: { large: string; medium: string } }[];
  };
  const photos = (data.photos ?? []).map((p) => ({
    url: p.src.large,
    thumb: p.src.medium,
    alt: p.alt ?? "",
    credit: `${p.photographer} / Pexels`,
    creditUrl: p.url,
  }));
  return Response.json(
    { configured: true, topic, photos },
    {
      headers: {
        "Cache-Control": "public, max-age=86400",
        "Netlify-CDN-Cache-Control": "public, durable, s-maxage=604800, stale-while-revalidate=604800",
      },
    },
  );
};

export const config: Config = { path: "/api/stock-photos" };
