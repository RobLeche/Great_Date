import type { Place, PlaceCategory, PlacePhoto } from "./types";
import { distanceKm } from "./geo";

/**
 * Free venue + date-spot data from OpenStreetMap via the Overpass API.
 * No API key needed. Results are cached in sessionStorage per area.
 */
const MIRRORS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];

function buildQuery(lat: number, lon: number) {
  const a = (r: number) => `(around:${r},${lat},${lon})`;
  return `[out:json][timeout:25];
nwr["amenity"="restaurant"]["name"]${a(4000)};out center tags 160;
nwr["amenity"~"^(bar|pub|biergarten)$"]["name"]${a(4000)};out center tags 80;
nwr["amenity"="cafe"]["name"]${a(3000)};out center tags 50;
(nwr["amenity"="ice_cream"]["name"]${a(4000)};nwr["shop"~"^(pastry|confectionery|chocolate)$"]["name"]${a(4000)};);out center tags 40;
(nwr["tourism"~"^(museum|gallery)$"]["name"]${a(8000)};nwr["amenity"~"^(arts_centre|theatre)$"]["name"]${a(8000)};);out center tags 50;
nwr["amenity"="cinema"]["name"]${a(10000)};out center tags 15;
nwr["leisure"~"^(bowling_alley|escape_game|miniature_golf|ice_rink|amusement_arcade|dance)$"]["name"]${a(12000)};out center tags 30;
(nwr["tourism"="viewpoint"]${a(15000)};nwr["natural"="beach"]["name"]${a(25000)};nwr["tourism"="picnic_site"]["name"]${a(10000)};);out center tags 50;
(nwr["leisure"="park"]["wikidata"]${a(10000)};nwr["leisure"="park"]["name"~"botanic|lake|beach|waterfront|riverwalk|river|bay|harbou?r|pier|marina|island|state park|regional park|sculpture|japanese|rose garden|overlook|promenade|boardwalk",i]${a(12000)};nwr["leisure"="garden"]["name"]["garden:type"!~"residential|community|private|allotment"]${a(10000)};nwr["man_made"="pier"]["name"]${a(20000)};nwr["leisure"="marina"]["name"]${a(20000)};);out center tags 60;`;
}

interface OsmElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const PRICEY = /(fine_dining|steak|french|sushi|omakase|seafood|tasting)/i;
const CHEAP = /(burger|pizza|taco|kebab|sandwich|hot_dog|fast_food|noodle|dumpling|chicken|ramen|bagel)/i;

function title(s: string) {
  return s.replace(/_/g, " ").replace(/;/g, ", ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function classify(t: Record<string, string>): { category: PlaceCategory; kind: string; price: 1 | 2 | 3 | 4; tags: string[] } | null {
  const tags: string[] = [];
  if (t.outdoor_seating === "yes") tags.push("Outdoor seating");
  if (t.wheelchair === "yes") tags.push("Accessible");
  if (t["diet:vegan"] === "yes" || t["diet:vegan"] === "only") tags.push("Vegan options");
  if (t["diet:vegetarian"] === "yes" || t["diet:vegetarian"] === "only") tags.push("Vegetarian options");
  if (t.reservation === "yes" || t.reservation === "recommended") tags.push("Takes reservations");
  if (t.live_music === "yes") tags.push("Live music");
  if (t.rooftop === "yes" || /rooftop/i.test(t.name ?? "")) tags.push("Rooftop");

  const a = t.amenity, tour = t.tourism, lei = t.leisure;
  if (a === "restaurant") {
    const c = t.cuisine ?? "";
    const price = PRICEY.test(c) ? 3 : CHEAP.test(c) ? 1 : 2;
    return { category: "restaurant", kind: c ? `${title(c.split(";")[0])} restaurant` : "Restaurant", price, tags };
  }
  if (a === "bar" || a === "pub" || a === "biergarten") {
    const wine = /wine/i.test(`${t.name} ${t.drink ?? ""} ${t["drink:wine"] ?? ""}`);
    const cocktail = /cocktail|speakeasy|lounge/i.test(`${t.name} ${t.bar ?? ""} ${t["drink:cocktail"] ?? ""}`);
    if (wine) tags.push("Wine");
    if (cocktail) tags.push("Cocktails");
    const kind = wine ? "Wine bar" : cocktail ? "Cocktail bar" : a === "pub" ? "Pub" : a === "biergarten" ? "Beer garden" : "Bar";
    return { category: "bar", kind, price: cocktail ? 3 : 2, tags };
  }
  if (a === "cafe") return { category: "cafe", kind: "Café", price: 1, tags };
  if (a === "ice_cream") return { category: "dessert", kind: "Ice cream", price: 1, tags };
  if (t.shop === "pastry" || t.shop === "confectionery" || t.shop === "chocolate")
    return { category: "dessert", kind: t.shop === "chocolate" ? "Chocolatier" : "Dessert & pastry", price: 1, tags };
  if (tour === "museum") return { category: "culture", kind: "Museum", price: 2, tags };
  if (tour === "gallery") return { category: "culture", kind: "Art gallery", price: 1, tags };
  if (a === "arts_centre") return { category: "culture", kind: "Arts center", price: 2, tags };
  if (a === "theatre") return { category: "culture", kind: "Theater", price: 3, tags };
  if (a === "cinema") return { category: "cinema", kind: "Movie theater", price: 2, tags };
  if (lei && /bowling_alley|escape_game|miniature_golf|ice_rink|amusement_arcade|dance/.test(lei))
    return { category: "activity", kind: title(lei === "amusement_arcade" ? "arcade" : lei), price: 2, tags };
  if (tour === "viewpoint") return { category: "scenic", kind: "Viewpoint", price: 1, tags: [...tags, "Great at sunset"] };
  if (t.natural === "beach") return { category: "scenic", kind: "Beach", price: 1, tags: [...tags, "Sunset spot"] };
  if (tour === "picnic_site") return { category: "scenic", kind: "Picnic spot", price: 1, tags };
  if (t.man_made === "pier") return { category: "scenic", kind: "Pier", price: 1, tags: [...tags, "Great at sunset"] };
  if (lei === "marina") return { category: "scenic", kind: "Marina", price: 1, tags: [...tags, "Waterfront"] };
  if (lei === "park") return { category: "scenic", kind: "Park", price: 1, tags };
  if (lei === "garden") return { category: "scenic", kind: "Garden", price: 1, tags };
  return null;
}

/** Parks that exist but aren't anyone's idea of a date. */
const NOT_A_DATE_SPOT = /dog park|dog run|bark park|playground|tot lot|ball ?field|ballpark|sports? (complex|field|park)|athletic|skate ?park|cemetery|retention|pocket park|tennis|softball|baseball|soccer/i;

function address(t: Record<string, string>) {
  const line = [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ");
  return [line, t["addr:city"]].filter(Boolean).join(", ") || undefined;
}

/** Free photos for landmarks, beaches and venues that OpenStreetMap links to Wikimedia Commons. */
function osmPhotos(t: Record<string, string>): PlacePhoto[] | undefined {
  const commons = t.wikimedia_commons;
  if (commons?.startsWith("File:")) {
    const file = commons.slice(5);
    return [
      {
        url: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=800`,
        credit: "Wikimedia Commons",
        creditUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(commons)}`,
      },
    ];
  }
  const img = t.image;
  if (img && /^https:\/\//.test(img) && /\.(jpe?g|png|webp)$/i.test(img)) return [{ url: img, credit: new URL(img).hostname }];
  return undefined;
}

function toPlace(el: OsmElement, origin: { lat: number; lon: number }): Place | null {
  const t = el.tags ?? {};
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (lat == null || lon == null) return null;
  const c = classify(t);
  if (!c) return null;
  const name = t.name ?? (c.kind === "Viewpoint" ? "Scenic lookout" : null);
  if (!name) return null;
  if (c.category === "scenic" && NOT_A_DATE_SPOT.test(name)) return null;
  return {
    id: `osm-${el.type[0]}${el.id}`,
    name,
    category: c.category,
    kind: c.kind,
    lat,
    lon,
    address: address(t),
    priceLevel: c.price,
    priceEstimated: true,
    cuisine: t.cuisine,
    website: t.website ?? t["contact:website"],
    phone: t.phone ?? t["contact:phone"],
    openingHours: t.opening_hours,
    tags: c.tags,
    source: "osm",
    photos: osmPhotos(t),
    wikidata: t.wikidata,
    distanceKm: distanceKm(origin, { lat, lon }),
  };
}

const memory = new Map<string, Place[]>();

export async function fetchOsmPlaces(lat: number, lon: number, signal?: AbortSignal): Promise<Place[]> {
  const key = `gd-osm2-${lat.toFixed(2)},${lon.toFixed(2)}`;
  if (memory.has(key)) return memory.get(key)!;
  try {
    const cached = sessionStorage.getItem(key);
    if (cached) {
      const places = JSON.parse(cached) as Place[];
      memory.set(key, places);
      return places;
    }
  } catch {
    /* ignore */
  }

  const body = "data=" + encodeURIComponent(buildQuery(lat, lon));
  let lastErr: unknown;
  for (const url of MIRRORS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        signal,
      });
      if (!res.ok) throw new Error(`Overpass ${res.status}`);
      const data = (await res.json()) as { elements: OsmElement[] };
      const seen = new Set<string>();
      const places = data.elements
        .map((e) => toPlace(e, { lat, lon }))
        .filter((p): p is Place => !!p && !seen.has(p.id) && !!seen.add(p.id));
      memory.set(key, places);
      try {
        sessionStorage.setItem(key, JSON.stringify(places));
      } catch {
        /* ignore quota */
      }
      return places;
    } catch (e) {
      if (signal?.aborted) throw e;
      lastErr = e;
    }
  }
  console.warn("Overpass failed", lastErr);
  throw new Error("We couldn't load places for this area right now. Try again in a moment.");
}

/** Typical spend for two people at a place of this kind and price level. */
export function estimateCost(p: Place): number {
  if (p.category === "event") return p.priceLevel * 45;
  const table: Record<PlaceCategory, number[]> = {
    restaurant: [35, 75, 140, 240],
    bar: [25, 40, 60, 90],
    cafe: [12, 18, 25, 35],
    dessert: [14, 18, 25, 35],
    culture: [0, 30, 110, 180],
    cinema: [30, 36, 45, 60],
    activity: [30, 50, 70, 100],
    scenic: [0, 0, 0, 0],
    event: [45, 90, 135, 180],
  };
  let cost = table[p.category][p.priceLevel - 1];
  if (p.kind === "Museum") cost = 40;
  return cost;
}

export const CATEGORY_LABEL: Record<PlaceCategory, string> = {
  restaurant: "Restaurants",
  bar: "Bars & wine",
  cafe: "Cafés",
  dessert: "Dessert",
  culture: "Arts & culture",
  activity: "Activities",
  cinema: "Movies",
  scenic: "Date spots",
  event: "Events",
};
