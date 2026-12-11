import type { Place, PlacePhoto } from "./types";

/**
 * Fills in photos for places that don't have one:
 * 1. Real photos of well-known places via Wikidata (free, no key): the place's main image on Wikimedia Commons.
 * 2. Representative stock photos from Pexels via /api/stock-photos (labelled "Stock photo" in the UI).
 */

const wikiCache = new Map<string, string | null>();

async function wikidataImages(ids: string[]): Promise<void> {
  const todo = [...new Set(ids)].filter((id) => /^Q\d+$/.test(id) && !wikiCache.has(id));
  for (let i = 0; i < todo.length; i += 50) {
    const batch = todo.slice(i, i + 50);
    const query = `SELECT ?item ?img WHERE { VALUES ?item { ${batch.map((q) => `wd:${q}`).join(" ")} } ?item wdt:P18 ?img }`;
    try {
      const res = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`, {
        headers: { Accept: "application/sparql-results+json" },
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { results: { bindings: { item: { value: string }; img: { value: string } }[] } };
      batch.forEach((q) => wikiCache.set(q, null));
      for (const b of data.results.bindings) {
        const q = b.item.value.split("/").pop()!;
        if (!wikiCache.get(q)) wikiCache.set(q, b.img.value.replace(/^http:/, "https:"));
      }
    } catch {
      /* network hiccup: just no photo */
    }
  }
}

/** Pick a Pexels topic that matches the kind of place. */
export function stockTopic(p: Place): string {
  const k = `${p.kind} ${p.cuisine ?? ""}`.toLowerCase();
  switch (p.category) {
    case "restaurant":
      if (/italian|pizza|trattoria/.test(k)) return "restaurant-italian";
      if (/steak|grill|bbq|barbecue/.test(k)) return "restaurant-steak";
      if (/sushi|japanese|ramen/.test(k)) return "restaurant-sushi";
      if (/mexican|taco|latin|cuban/.test(k)) return "restaurant-mexican";
      if (/seafood|fish|oyster/.test(k)) return "restaurant-seafood";
      if (/chinese|thai|vietnam|korean|asian|indian|dumpling|noodle/.test(k)) return "restaurant-asian";
      if (/burger|sandwich|diner|fast|chicken|wings/.test(k)) return "restaurant-casual";
      return "restaurant";
    case "bar":
      if (/wine/.test(k)) return "wine-bar";
      if (/cocktail|lounge/.test(k)) return "cocktail-bar";
      if (/brew/.test(k)) return "brewery";
      if (/pub|beer/.test(k)) return "pub";
      return "bar";
    case "cafe":
      return "cafe";
    case "dessert":
      return /ice cream|gelato/.test(k) ? "ice-cream" : /bakery|pastr/.test(k) ? "bakery" : "dessert";
    case "culture":
      return /gallery/.test(k) ? "gallery" : /museum/.test(k) ? "museum" : "theater";
    case "cinema":
      return "cinema";
    case "activity":
      return /bowling/.test(k) ? "bowling" : /arcade/.test(k) ? "arcade" : "activity";
    case "scenic":
      return /beach/.test(k) ? "beach" : /view|lookout/.test(k) ? "viewpoint" : /garden/.test(k) ? "garden" : /pier/.test(k) ? "pier" : /marina/.test(k) ? "marina" : "park";
    case "event":
      return "event";
  }
}

const stockCache = new Map<string, Promise<PlacePhoto[]>>();

function stockPhotos(topic: string): Promise<PlacePhoto[]> {
  if (!stockCache.has(topic)) {
    stockCache.set(
      topic,
      fetch(`/api/stock-photos?topic=${topic}`)
        .then((r) => (r.ok && r.headers.get("content-type")?.includes("json") ? r.json() : { photos: [] }))
        .then((d: { photos?: { url: string; credit: string; creditUrl: string }[] }) =>
          (d.photos ?? []).map((p) => ({ url: p.url, credit: p.credit, creditUrl: p.creditUrl, stock: true })),
        )
        .catch(() => []),
    );
  }
  return stockCache.get(topic)!;
}

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

const timeout = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Adds photos in place. Never takes longer than ~3.5s; anything slower just stays photo-less. */
export async function enrichPhotos(places: Place[]): Promise<void> {
  const work = (async () => {
    const needWiki = places.filter((p) => !p.photos?.length && p.wikidata);
    await wikidataImages(needWiki.map((p) => p.wikidata!));
    for (const p of needWiki) {
      const file = wikiCache.get(p.wikidata!);
      if (file) p.photos = [{ url: `${file}?width=800`, credit: "Wikimedia Commons", creditUrl: `https://www.wikidata.org/wiki/${p.wikidata}` }];
    }

    const needStock = places.filter((p) => !p.photos?.length);
    const topics = [...new Set(needStock.map(stockTopic))];
    const results = new Map(await Promise.all(topics.map(async (t) => [t, await stockPhotos(t)] as const)));
    for (const p of needStock) {
      const list = results.get(stockTopic(p)) ?? [];
      if (list.length) p.photos = [list[hash(p.id) % list.length]];
    }
  })();
  await Promise.race([work, timeout(3500)]);
}
