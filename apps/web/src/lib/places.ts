import type { Place } from "./types";
import { distanceKm } from "./geo";
import { fetchOsmPlaces } from "./overpass";
import { enrichPhotos } from "./photos";

/**
 * All venues for an area: rich data (Google / Foursquare / Geoapify, via /api/places) when a key
 * is configured, merged with OpenStreetMap, which also supplies scenic date spots.
 */
export interface PlaceSet {
  places: Place[];
  provider: string | null;
}

const memory = new Map<string, PlaceSet>();

const PROVIDERS = ["google", "foursquare", "geoapify"] as const;

async function fetchProvider(provider: string, rlat: string, rlon: string, signal?: AbortSignal) {
  try {
    const res = await fetch(`/api/places?lat=${rlat}&lon=${rlon}&provider=${provider}`, { signal });
    if (!res.ok || !res.headers.get("content-type")?.includes("json")) return [] as Place[];
    return ((await res.json()) as { places?: Place[] }).places ?? [];
  } catch {
    return [] as Place[];
  }
}

/** Ask each provider separately (so free ones are edge-cached), then merge: Google first. */
async function fetchRich(lat: number, lon: number, signal?: AbortSignal) {
  // Round so nearby searches share the edge cache.
  const rlat = lat.toFixed(2);
  const rlon = lon.toFixed(2);
  const lists = await Promise.all(PROVIDERS.map((p) => fetchProvider(p, rlat, rlon, signal)));
  const places: Place[] = [];
  const used: string[] = [];
  lists.forEach((list, i) => {
    if (list.length) used.push(PROVIDERS[i]);
    for (const p of list) if (!places.some((m) => isDuplicate(m, p))) places.push({ ...p, distanceKm: distanceKm({ lat, lon }, p) });
  });
  return { provider: used.join("+") || null, places };
}

const norm = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");

/** Same venue if the names match closely and they're within ~150 m. */
function isDuplicate(a: Place, b: Place) {
  if (distanceKm(a, b) > 0.15) return false;
  const x = norm(a.name);
  const y = norm(b.name);
  return x === y || (x.length > 4 && y.length > 4 && (x.includes(y) || y.includes(x)));
}

export async function loadPlaces(lat: number, lon: number, signal?: AbortSignal): Promise<PlaceSet> {
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  if (memory.has(key)) return memory.get(key)!;

  const [osm, rich] = await Promise.allSettled([fetchOsmPlaces(lat, lon, signal), fetchRich(lat, lon, signal)]);
  const osmPlaces = osm.status === "fulfilled" ? osm.value : [];
  const richSet = rich.status === "fulfilled" ? rich.value : { provider: null, places: [] };
  if (!osmPlaces.length && !richSet.places.length) {
    throw osm.status === "rejected" ? osm.reason : new Error("Nothing matches that yet. Try a bigger city nearby.");
  }

  // Rich entries win; OSM fills in scenic spots and anything the provider missed (keeping useful OSM tags).
  const merged: Place[] = [...richSet.places];
  for (const o of osmPlaces) {
    const dup = merged.find((r) => r.category === o.category && isDuplicate(r, o));
    if (dup) {
      dup.tags = [...new Set([...dup.tags, ...o.tags])];
      dup.photos ??= o.photos;
      dup.wikidata ??= o.wikidata;
      dup.cuisine ??= o.cuisine;
    } else merged.push(o);
  }
  await enrichPhotos(merged);
  const set = { places: merged, provider: richSet.provider };
  memory.set(key, set);
  return set;
}

/**
 * "Date spots": real scenic spots plus the most-loved date venues nearby
 * (highly rated with lots of ratings, rooftops, wine and cocktail bars).
 */
export function isDateSpot(p: Place) {
  if (p.category === "scenic") return true;
  if (!["restaurant", "bar", "dessert", "cafe", "culture"].includes(p.category) || p.chain) return false;
  if (p.tags.includes("Rooftop")) return true;
  const r = p.rating ?? 0;
  const n = p.ratingCount ?? 0;
  if ((p.kind === "Wine bar" || p.kind === "Cocktail bar") && (r === 0 || r >= 4.3)) return true;
  return r >= 4.5 && n >= 150;
}

/** Ranking for the Date spots list: well-loved and nearby first, real photos help. */
export function dateSpotScore(p: Place) {
  const quality = p.rating ? p.rating + Math.min(Math.log10((p.ratingCount ?? 1) + 1), 4) * 0.25 : p.category === "scenic" ? 4.7 : 4.3;
  const photo = p.photos?.some((ph) => !ph.stock) ? 0.3 : 0;
  return quality + photo - (p.distanceKm ?? 0) * 0.08;
}
