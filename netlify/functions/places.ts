/**
 * GET /api/places?lat=..&lon=..
 * Rich venue data (restaurants, bars, cafés, dessert, culture, activities) from the first
 * configured provider, normalized to the app's Place shape. Scenic spots still come from
 * OpenStreetMap in the browser.
 *
 * The browser asks each provider separately (?provider=google|foursquare|geoapify) so free
 * providers can be edge-cached while Google (whose terms forbid storing content) is not; results
 * are merged in the browser, Google first. Without ?provider, all configured providers are merged here.
 *
 * Providers (PLACES_PROVIDERS can limit or reorder them):
 *   google      GOOGLE_PLACES_API_KEY   Ratings, prices, hours, photos. 1,000 free searches/mo on this tier.
 *   foursquare  FOURSQUARE_API_KEY      Free tier: names, categories, website, phone, chain flag.
 *                                       FOURSQUARE_PREMIUM=true adds rating, price, hours, photos (paid per call).
 *   geoapify    GEOAPIFY_API_KEY        Free 3,000 credits/day. OpenStreetMap-based; no photos or ratings.
 */
import type { Config } from "@netlify/functions";

type Category = "restaurant" | "bar" | "cafe" | "dessert" | "culture" | "activity" | "cinema" | "scenic";

interface Photo {
  url: string;
  credit?: string;
  creditUrl?: string;
}

interface Place {
  id: string;
  name: string;
  category: Category;
  kind: string;
  lat: number;
  lon: number;
  address?: string;
  priceLevel: 1 | 2 | 3 | 4;
  priceEstimated: boolean;
  cuisine?: string;
  website?: string;
  phone?: string;
  openingHours?: string;
  tags: string[];
  source: "google" | "foursquare" | "geoapify";
  photos?: Photo[];
  rating?: number;
  ratingCount?: number;
  dataBy?: string;
  mapsUrl?: string;
  chain?: boolean;
  wikidata?: string;
}

const RADIUS_M = 6000;
const titleCase = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

function defaultPrice(category: Category): 1 | 2 | 3 | 4 {
  return category === "cafe" || category === "dessert" ? 1 : 2;
}

/** Map a free-text category label (Foursquare names, Google types, Geoapify categories) to ours. */
function classify(label: string): { category: Category; kind: string } | null {
  const l = label.toLowerCase();
  if (/movie|cinema/.test(l)) return { category: "cinema", kind: "Movie theater" };
  if (/wine bar|wine_bar/.test(l)) return { category: "bar", kind: "Wine bar" };
  if (/cocktail|speakeasy|lounge/.test(l)) return { category: "bar", kind: "Cocktail bar" };
  if (/brewery|beer|pub|biergarten|bar\b|bar$|_bar|night ?club/.test(l) && !/restaurant|sushi|salad|juice|coffee|snack/.test(l))
    return { category: "bar", kind: /pub/.test(l) ? "Pub" : /brew|beer/.test(l) ? "Brewery" : "Bar" };
  if (/ice.?cream|gelato|frozen yogurt|dessert|bakery|pastry|patisserie|chocolate|donut|cupcake|sweet/.test(l))
    return { category: "dessert", kind: /ice.?cream|gelato/.test(l) ? "Ice cream" : /bakery/.test(l) ? "Bakery" : "Dessert" };
  if (/coffee|café|cafe|tea room|tea house/.test(l)) return { category: "cafe", kind: "Café" };
  if (/gallery/.test(l)) return { category: "culture", kind: "Art gallery" };
  if (/museum/.test(l)) return { category: "culture", kind: "Museum" };
  if (/theater|theatre|performing|concert|opera|comedy|jazz|music venue|arts/.test(l)) return { category: "culture", kind: titleCase(label) };
  if (/bowling|arcade|escape|mini ?golf|karaoke|amusement|axe|billiard|pool hall|climbing|skating|go.?kart/.test(l))
    return { category: "activity", kind: titleCase(label) };
  if (/restaurant|food|diner|bistro|steak|sushi|pizza|taco|grill|kitchen|eatery|ramen|noodle|bbq|barbecue|brasserie|trattoria|tapas/.test(l))
    return { category: "restaurant", kind: /restaurant/.test(l) ? titleCase(label) : `${titleCase(label)} restaurant` };
  return null;
}

/* ------------------------------ Not-a-date-spot filter ------------------------------ */
// Supermarkets, big-box stores and food shops often carry "bakery"/"deli"/"food" tags. Drop them.
const STORE_TYPES = [
  "supermarket",
  "grocery_store",
  "department_store",
  "discount_store",
  "convenience_store",
  "warehouse_store",
  "wholesaler",
  "butcher_shop",
  "food_store",
  "market",
  "liquor_store",
  "drugstore",
  "pharmacy",
  "gas_station",
  "shopping_mall",
  "hypermarket",
  "asian_grocery_store",
];
// Words that mean "store", not "place to eat" (kept narrow so restaurants named "... Fish Market" survive).
const STORE_WORDS =
  /\b(supermarket|super market|super ?center|grocery|groceries|hypermarket|wholesale club|warehouse club|butcher shop|meat market|meat (and|&) fish|convenience store|gas station|pharmacy|drug ?store|liquor store|food mart|mini ?mart|department store)\b/i;
// Big chains: only when the whole name is the chain (optionally + "Supercenter", "Market", "#123", "at X Plaza"...).
const STORE_CHAINS =
  /^(walmart|target|publix|costco|sam'?s club|bj'?s|kroger|aldi|lidl|whole foods|trader joe'?s|sprouts|winn[- ]?dixie|safeway|albertsons|food lion|giant|h-?e-?b|meijer|wegmans|stop ?& ?shop|harris teeter|ralphs|vons|the fresh market|fresh market|save ?a ?lot|piggly wiggly|cvs|walgreens|rite aid|7-?eleven|wawa|circle k|racetrac|speedway|shell|chevron|exxon|mobil|dollar general|dollar tree|family dollar|big lots|kmart|macy'?s|kohl'?s|tj ?maxx|marshalls|ross|home depot|lowe'?s|best buy|ikea|sedano'?s|bravo|fresco y m[aá]s|presidente)(\s+(supercenter|super ?market|neighborhood market|market(place)?|grocery|pharmacy|wholesale|express|fuel|gas|store|stores|dress for less|supermarkets?|#?\d+|at\b|-|–|\().*)?$/i;
// Strong signals in Google's type list; anything here means it's a store, even if it also has a bakery.
const STRONG_STORE_TYPES = ["supermarket", "grocery_store", "department_store", "discount_store", "warehouse_store", "hypermarket", "gas_station", "convenience_store", "wholesaler"];

function isStore(name: string, primaryType = "", types: string[] = []) {
  if (STORE_TYPES.includes(primaryType)) return true;
  if (types.some((t) => STRONG_STORE_TYPES.includes(t))) return true;
  return STORE_CHAINS.test(name.trim()) || STORE_WORDS.test(name);
}

function cdnHeaders(cacheSeconds: number) {
  return {
    "Content-Type": "application/json",
    "Cache-Control": "public, max-age=300",
    // Shared edge cache across visitors keeps us inside free tiers.
    ...(cacheSeconds > 0 ? { "Netlify-CDN-Cache-Control": `public, durable, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds}` } : {}),
  };
}

/* ------------------------------ Google Places (New) ------------------------------ */
// Nearby Search returns at most 20 places per call, so we make one call per group.
const GOOGLE_GROUPS: string[][] = [
  ["restaurant"],
  ["bar", "wine_bar", "pub"],
  ["cafe", "ice_cream_shop", "dessert_shop", "bakery"],
  ["art_gallery", "museum", "performing_arts_theater", "movie_theater", "bowling_alley", "amusement_center"],
];
// Enterprise-tier fields only (no Atmosphere fields like reviews/outdoorSeating), to keep the cheaper SKU.
const GOOGLE_FIELDS = [
  "places.id",
  "places.displayName",
  "places.location",
  "places.primaryType",
  "places.primaryTypeDisplayName",
  "places.types",
  "places.shortFormattedAddress",
  "places.rating",
  "places.userRatingCount",
  "places.priceLevel",
  "places.websiteUri",
  "places.nationalPhoneNumber",
  "places.regularOpeningHours.weekdayDescriptions",
  "places.photos",
  "places.googleMapsUri",
  "places.businessStatus",
].join(",");

const GOOGLE_PRICE: Record<string, 1 | 2 | 3 | 4> = {
  PRICE_LEVEL_FREE: 1,
  PRICE_LEVEL_INEXPENSIVE: 1,
  PRICE_LEVEL_MODERATE: 2,
  PRICE_LEVEL_EXPENSIVE: 3,
  PRICE_LEVEL_VERY_EXPENSIVE: 4,
};

interface GooglePlace {
  id: string;
  displayName?: { text: string };
  location?: { latitude: number; longitude: number };
  primaryType?: string;
  primaryTypeDisplayName?: { text: string };
  types?: string[];
  shortFormattedAddress?: string;
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string;
  websiteUri?: string;
  nationalPhoneNumber?: string;
  regularOpeningHours?: { weekdayDescriptions?: string[] };
  photos?: { name: string; authorAttributions?: { displayName?: string; uri?: string }[] }[];
  googleMapsUri?: string;
  businessStatus?: string;
}

async function googleNearby(key: string, lat: number, lon: number, types: string[]): Promise<GooglePlace[]> {
  const call = (includedTypes: string[], excludedTypes: string[]) =>
    fetch("https://places.googleapis.com/v1/places:searchNearby", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": GOOGLE_FIELDS },
      body: JSON.stringify({
        includedTypes,
        excludedTypes,
        excludedPrimaryTypes: excludedTypes,
        maxResultCount: 20,
        rankPreference: "POPULARITY",
        locationRestriction: { circle: { center: { latitude: lat, longitude: lon }, radius: RADIUS_M } },
      }),
    });
  const exclude = STORE_TYPES.filter((t) => !types.includes(t));
  let res = await call(types, exclude);
  // An unsupported type makes the whole request fail; retry with the core types only.
  if (res.status === 400) res = await call(types, ["supermarket", "grocery_store", "department_store", "convenience_store", "gas_station"]);
  if (res.status === 400 && types.length > 1) res = await call(types.slice(0, 1), ["supermarket", "grocery_store"]);
  if (!res.ok) throw new Error(`google ${res.status}`);
  return ((await res.json()) as { places?: GooglePlace[] }).places ?? [];
}

async function fromGoogle(key: string, lat: number, lon: number): Promise<Place[]> {
  const groups = await Promise.allSettled(GOOGLE_GROUPS.map((g) => googleNearby(key, lat, lon, g)));
  const ok = groups.flatMap((g) => (g.status === "fulfilled" ? g.value : []));
  if (!ok.length && groups.every((g) => g.status === "rejected")) throw (groups[0] as PromiseRejectedResult).reason;
  return ok.flatMap((p): Place[] => {
    if (!p.location || !p.displayName?.text || (p.businessStatus && p.businessStatus !== "OPERATIONAL")) return [];
    if (isStore(p.displayName.text, p.primaryType, p.types)) return [];
    const label = p.primaryTypeDisplayName?.text ?? p.primaryType ?? p.types?.[0] ?? "";
    const c = classify(`${p.primaryType ?? ""} ${label}`) ?? classify((p.types ?? []).join(" "));
    if (!c) return [];
    const price = p.priceLevel ? GOOGLE_PRICE[p.priceLevel] : undefined;
    return [
      {
        id: `g-${p.id}`,
        name: p.displayName.text,
        category: c.category,
        kind: c.category === "restaurant" && label && !/^restaurant$/i.test(label) ? label : c.kind,
        lat: p.location.latitude,
        lon: p.location.longitude,
        address: p.shortFormattedAddress,
        priceLevel: price ?? defaultPrice(c.category),
        priceEstimated: price == null,
        website: p.websiteUri,
        phone: p.nationalPhoneNumber,
        openingHours: p.regularOpeningHours?.weekdayDescriptions?.join(" · "),
        tags: [],
        source: "google",
        rating: p.rating,
        ratingCount: p.userRatingCount,
        dataBy: "Google Maps",
        mapsUrl: p.googleMapsUri,
        photos: (p.photos ?? []).slice(0, 4).map((ph) => ({
          url: `/api/place-photo?ref=${encodeURIComponent(ph.name)}&w=800`,
          credit: ph.authorAttributions?.[0]?.displayName,
          creditUrl: ph.authorAttributions?.[0]?.uri,
        })),
      },
    ];
  });
}

/* ------------------------------ Foursquare Places ------------------------------ */
// Top-level Foursquare categories: Dining and Drinking, Arts and Entertainment.
const FSQ_GROUPS = [
  { ids: "63be6904847c3692a84b9bb5", query: "restaurant bar cafe", limit: 50 },
  { ids: "4d4b7104d754a06370d81259", query: "museum gallery theater", limit: 30 },
];
const FSQ_PRO = "fsq_place_id,name,categories,latitude,longitude,location,website,tel,chains";
const FSQ_PREMIUM = ",rating,price,hours,photos,stats";

interface FsqPlace {
  fsq_place_id: string;
  name: string;
  latitude?: number;
  longitude?: number;
  categories?: { name: string }[];
  location?: { address?: string; locality?: string; formatted_address?: string };
  website?: string;
  tel?: string;
  chains?: { name: string }[];
  rating?: number;
  price?: number;
  hours?: { display?: string };
  photos?: { prefix: string; suffix: string }[];
  stats?: { total_ratings?: number };
}

async function fromFoursquare(key: string, lat: number, lon: number, premium: boolean): Promise<Place[]> {
  const headers = { Authorization: `Bearer ${key}`, "X-Places-Api-Version": "2025-06-17", accept: "application/json" };
  const fields = FSQ_PRO + (premium ? FSQ_PREMIUM : "");
  const search = async (g: (typeof FSQ_GROUPS)[number]) => {
    const base = `https://places-api.foursquare.com/places/search?ll=${lat},${lon}&radius=${RADIUS_M}&limit=${g.limit}&sort=POPULARITY&fields=${fields}`;
    let res = await fetch(`${base}&fsq_category_ids=${g.ids}`, { headers });
    if (res.status === 400) res = await fetch(`${base}&query=${encodeURIComponent(g.query)}`, { headers });
    if (!res.ok) throw new Error(`foursquare ${res.status}`);
    return ((await res.json()) as { results?: FsqPlace[] }).results ?? [];
  };
  const groups = await Promise.allSettled(FSQ_GROUPS.map(search));
  if (groups.every((g) => g.status === "rejected")) throw (groups[0] as PromiseRejectedResult).reason;
  return groups
    .flatMap((g) => (g.status === "fulfilled" ? g.value : []))
    .flatMap((p): Place[] => {
      if (p.latitude == null || p.longitude == null) return [];
      const label = p.categories?.[0]?.name ?? "";
      if (isStore(p.name) || STORE_WORDS.test(label)) return [];
      const c = classify(label) ?? classify((p.categories ?? []).map((x) => x.name).join(" "));
      if (!c) return [];
      const chain = !!p.chains?.length;
      const price = p.price && p.price >= 1 && p.price <= 4 ? (p.price as 1 | 2 | 3 | 4) : undefined;
      return [
        {
          id: `fsq-${p.fsq_place_id}`,
          name: p.name,
          category: c.category,
          kind: c.category === "restaurant" && label ? (/restaurant/i.test(label) ? label : `${label} restaurant`) : c.kind,
          lat: p.latitude,
          lon: p.longitude,
          address: p.location?.address ? [p.location.address, p.location.locality].filter(Boolean).join(", ") : p.location?.formatted_address,
          priceLevel: price ?? defaultPrice(c.category),
          priceEstimated: price == null,
          website: p.website,
          phone: p.tel,
          openingHours: p.hours?.display,
          tags: chain ? ["Chain"] : [],
          source: "foursquare",
          chain,
          rating: p.rating != null ? Math.round((p.rating / 2) * 10) / 10 : undefined,
          ratingCount: p.stats?.total_ratings,
          dataBy: "Foursquare",
          photos: p.photos?.slice(0, 4).map((ph) => ({ url: `${ph.prefix}800x600${ph.suffix}`, credit: "Foursquare" })),
        },
      ];
    });
}

/* ------------------------------ Geoapify Places ------------------------------ */
const GEOAPIFY_VENUES =
  "catering.restaurant,catering.bar,catering.pub,catering.cafe,catering.ice_cream,entertainment.museum,entertainment.culture,entertainment.cinema,entertainment.bowling_alley";
// Beaches and viewpoints too (not every neighborhood park), as a backup for when OpenStreetMap is busy.
const GEOAPIFY_SCENIC = "beach,tourism.attraction.viewpoint";

function geoapifyScenic(cats: string): { kind: string; tags: string[] } | null {
  if (/\bbeach\b/.test(cats)) return { kind: "Beach", tags: ["Sunset spot"] };
  if (/viewpoint/.test(cats)) return { kind: "Viewpoint", tags: ["Great at sunset"] };
  return null;
}

interface GeoFeature {
  properties: {
    place_id: string;
    name?: string;
    lat: number;
    lon: number;
    categories?: string[];
    address_line2?: string;
    website?: string;
    opening_hours?: string;
    contact?: { phone?: string };
    catering?: { cuisine?: string };
    brand?: string;
    wiki_and_media?: { wikidata?: string; image?: string };
    datasource?: { raw?: Record<string, string> };
  };
}

async function fromGeoapify(key: string, lat: number, lon: number): Promise<Place[]> {
  const url = (cats: string) =>
    `https://api.geoapify.com/v2/places?categories=${cats}&filter=circle:${lon},${lat},${RADIUS_M}&bias=proximity:${lon},${lat}&limit=200&apiKey=${key}`;
  let res = await fetch(url(`${GEOAPIFY_VENUES},${GEOAPIFY_SCENIC}`));
  if (res.status === 400) res = await fetch(url(GEOAPIFY_VENUES));
  if (res.status === 400) res = await fetch(url("catering,entertainment"));
  if (!res.ok) throw new Error(`geoapify ${res.status}`);
  const data = (await res.json()) as { features?: GeoFeature[] };
  return (data.features ?? []).flatMap((f): Place[] => {
    const p = f.properties;
    if (!p.name) return [];
    const cats = (p.categories ?? []).join(" ");
    if (isStore(p.name) || /commercial\.(supermarket|marketplace|food_and_drink|convenience|department_store)/.test(cats)) return [];
    const scenic = !/catering|entertainment/.test(cats) ? geoapifyScenic(cats) : null;
    if (scenic) {
      return [
        {
          id: `geo-${p.place_id}`,
          name: p.name,
          category: "scenic",
          kind: scenic.kind,
          lat: p.lat,
          lon: p.lon,
          address: p.address_line2,
          priceLevel: 1,
          priceEstimated: true,
          website: p.website,
          openingHours: p.opening_hours,
          tags: scenic.tags,
          wikidata: p.wiki_and_media?.wikidata ?? p.datasource?.raw?.wikidata,
          source: "geoapify",
          dataBy: "Geoapify · OpenStreetMap",
        },
      ];
    }
    const cuisine = p.catering?.cuisine ?? p.datasource?.raw?.cuisine;
    const c = classify(`${cats.replace(/\./g, " ")} ${cuisine ?? ""}`);
    if (!c) return [];
    const kind =
      c.category === "restaurant" && cuisine ? `${titleCase(cuisine.split(";")[0])} restaurant` : c.kind;
    return [
      {
        id: `geo-${p.place_id}`,
        name: p.name,
        category: c.category,
        kind,
        lat: p.lat,
        lon: p.lon,
        address: p.address_line2,
        priceLevel: defaultPrice(c.category),
        priceEstimated: true,
        cuisine,
        website: p.website,
        phone: p.contact?.phone,
        openingHours: p.opening_hours,
        tags: p.brand ? ["Chain"] : [],
        chain: !!p.brand,
        wikidata: p.wiki_and_media?.wikidata ?? p.datasource?.raw?.wikidata,
        source: "geoapify",
        dataBy: "Geoapify · OpenStreetMap",
      },
    ];
  });
}

/* ------------------------------ Handler ------------------------------ */
const TTL: Record<string, number> = { google: 0, foursquare: 21600, geoapify: 86400 };
const norm = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");

function sameVenue(a: Place, b: Place) {
  const dLat = (a.lat - b.lat) * 111;
  const dLon = (a.lon - b.lon) * 111 * Math.cos((a.lat * Math.PI) / 180);
  if (Math.hypot(dLat, dLon) > 0.15) return false;
  const x = norm(a.name);
  const y = norm(b.name);
  return x === y || (x.length > 4 && y.length > 4 && (x.includes(y) || y.includes(x)));
}

export default async (req: Request) => {
  const u = new URL(req.url);
  const lat = Math.round(Number(u.searchParams.get("lat")) * 100) / 100;
  const lon = Math.round(Number(u.searchParams.get("lon")) * 100) / 100;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
    return new Response(JSON.stringify({ error: "lat/lon required" }), { status: 400, headers: cdnHeaders(0) });

  const env = process.env;
  const order = (env.PLACES_PROVIDERS ?? "google,foursquare,geoapify").split(",").map((s) => s.trim());
  const available: Record<string, (() => Promise<Place[]>) | undefined> = {
    google: env.GOOGLE_PLACES_API_KEY ? () => fromGoogle(env.GOOGLE_PLACES_API_KEY!, lat, lon) : undefined,
    foursquare: env.FOURSQUARE_API_KEY ? () => fromFoursquare(env.FOURSQUARE_API_KEY!, lat, lon, env.FOURSQUARE_PREMIUM === "true") : undefined,
    geoapify: env.GEOAPIFY_API_KEY ? () => fromGeoapify(env.GEOAPIFY_API_KEY!, lat, lon) : undefined,
  };
  const wanted = u.searchParams.get("provider");
  const providers = order.filter((p) => available[p] && (!wanted || p === wanted));
  if (!providers.length) return new Response(JSON.stringify({ configured: false, places: [] }), { headers: cdnHeaders(3600) });

  const settled = await Promise.allSettled(providers.map((p) => available[p]!()));
  const merged: Place[] = [];
  const used: string[] = [];
  const errors: string[] = [];
  settled.forEach((r, i) => {
    if (r.status === "rejected") return void errors.push((r.reason as Error).message);
    if (r.value.length) used.push(providers[i]);
    for (const p of r.value) if (!merged.some((m) => sameVenue(m, p))) merged.push(p);
  });
  // Cache only as long as the strictest provider in the response allows (Google: not at all).
  const ttl = used.length ? Math.min(...used.map((p) => TTL[p])) : 0;
  return new Response(JSON.stringify({ configured: true, provider: used.join("+") || null, providers: used, places: merged, errors }), {
    headers: cdnHeaders(ttl),
  });
};

export const config: Config = { path: "/api/places" };
