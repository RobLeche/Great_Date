import type { Itinerary, Place, PlaceCategory, PlanRequest, Stop, Vibe } from "./types";
import { estimateCost } from "./overpass";
import { distanceKm, travel } from "./geo";
import { displayTime, fromMinutes, toMinutes, type DayContext } from "./weather";
import { uid } from "./storage";

interface Slot {
  label: string;
  categories: PlaceCategory[];
  durationMin: number;
  share: number; // share of the budget
  optional?: boolean;
  filter?: (p: Place) => boolean;
  bonus?: (p: Place) => number;
}

const isWineOrCocktail = (p: Place) => /Wine|Cocktail/.test(p.kind);

const TEMPLATES: Record<Vibe, Slot[]> = {
  romantic: [
    { label: "Dinner", categories: ["restaurant"], durationMin: 90, share: 0.6, bonus: (p) => (p.tags.includes("Outdoor seating") ? 1 : 0) },
    { label: "Sunset walk", categories: ["scenic"], durationMin: 40, share: 0, bonus: (p) => (/Beach|Viewpoint|Garden/.test(p.kind) ? 2 : 0) },
    { label: "Dessert or a nightcap", categories: ["dessert", "bar"], durationMin: 45, share: 0.4, bonus: (p) => (isWineOrCocktail(p) ? 1.5 : 0) },
  ],
  "low-key": [
    { label: "Drinks", categories: ["bar", "cafe"], durationMin: 75, share: 0.45, bonus: (p) => (p.kind === "Wine bar" ? 2 : p.kind === "Pub" ? 0.5 : 0) },
    { label: "Easy stroll", categories: ["scenic"], durationMin: 30, share: 0, bonus: (p) => (/Park|Garden|Viewpoint/.test(p.kind) ? 1 : 0) },
    { label: "Late bite", categories: ["restaurant", "dessert"], durationMin: 45, share: 0.55, filter: (p) => p.priceLevel <= 2 },
  ],
  adventurous: [
    { label: "Something to do", categories: ["activity", "event"], durationMin: 75, share: 0.35 },
    { label: "Dinner", categories: ["restaurant"], durationMin: 75, share: 0.45, bonus: (p) => (p.cuisine && !/american|pizza|burger/i.test(p.cuisine) ? 1 : 0) },
    { label: "Drinks", categories: ["bar"], durationMin: 45, share: 0.2, bonus: (p) => (p.tags.includes("Live music") ? 2 : 0) },
  ],
  creative: [
    { label: "Gallery or museum", categories: ["culture"], durationMin: 60, share: 0.2, bonus: (p) => (p.kind === "Art gallery" ? 1.5 : 0) },
    { label: "Dinner", categories: ["restaurant"], durationMin: 90, share: 0.55 },
    { label: "Nightcap", categories: ["bar", "dessert"], durationMin: 45, share: 0.25, bonus: (p) => (isWineOrCocktail(p) ? 1 : 0) },
  ],
  fancy: [
    { label: "Cocktails", categories: ["bar"], durationMin: 45, share: 0.25, bonus: (p) => (p.kind === "Cocktail bar" ? 2 : p.tags.includes("Rooftop") ? 2 : 0) },
    { label: "Dinner", categories: ["restaurant"], durationMin: 105, share: 0.75, bonus: (p) => (p.priceLevel >= 3 ? 2.5 : 0) },
    { label: "A view to end on", categories: ["scenic"], durationMin: 30, share: 0, bonus: (p) => (/Viewpoint|Beach/.test(p.kind) ? 2 : -1) },
  ],
};

const FIRST_DATE: Slot[] = [
  { label: "Drinks", categories: ["bar", "cafe"], durationMin: 75, share: 0.5, bonus: (p) => (p.kind === "Wine bar" ? 2 : p.kind === "Café" ? 0.5 : 0) },
  { label: "If it's going well", categories: ["culture", "scenic", "dessert"], durationMin: 45, share: 0.15, optional: true, bonus: (p) => (p.kind === "Art gallery" ? 1 : 0) },
  { label: "Late bite (backup)", categories: ["restaurant", "dessert"], durationMin: 40, share: 0.35, optional: true, filter: (p) => p.priceLevel <= 2 },
];

export function movieLink(title: string) {
  return { label: "Showtimes", url: `https://www.fandango.com/search?q=${encodeURIComponent(title)}` };
}

const MOVIE_SLOT: Slot = { label: "Movie", categories: ["cinema"], durationMin: 140, share: 0.2 };

function interestWords(req: PlanRequest) {
  return (req.notes ?? "")
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length > 3 && !["loves", "likes", "really", "with", "that", "this", "date", "night", "want"].includes(w));
}

function interestBonus(p: Place, words: string[]) {
  if (!words.length) return 0;
  const hay = `${p.name} ${p.kind} ${p.cuisine ?? ""} ${p.tags.join(" ")}`.toLowerCase();
  const synonyms: Record<string, string[]> = {
    ocean: ["beach", "seafood", "view"],
    beach: ["beach", "seafood"],
    art: ["gallery", "museum", "arts"],
    ceramics: ["gallery", "arts"],
    pottery: ["gallery", "arts"],
    music: ["live music", "theater"],
    wine: ["wine"],
    sushi: ["sushi", "japanese"],
    italian: ["italian", "pizza"],
    nature: ["park", "garden", "viewpoint"],
    sunset: ["viewpoint", "beach"],
  };
  let b = 0;
  for (const w of words) {
    const terms = [w, ...(synonyms[w] ?? [])];
    if (terms.some((t) => hay.includes(t))) b += 3;
  }
  return Math.min(b, 6);
}

function whyFor(slot: Slot, p: Place, req: PlanRequest, words: string[], km: number) {
  const bits: string[] = [];
  if (interestBonus(p, words) > 0) bits.push("Built around what they love.");
  if (req.firstDateSafe && (p.category === "bar" || p.category === "cafe")) bits.push("Public, easy to talk, easy to wrap up.");
  if (p.kind === "Wine bar") bits.push("Quiet enough to actually talk.");
  if (p.kind === "Beach" || p.kind === "Viewpoint") bits.push("Time it for golden hour.");
  if (p.tags.includes("Outdoor seating")) bits.push("Has outdoor seating.");
  if (p.tags.includes("Live music")) bits.push("Live music on the right nights.");
  if (p.tags.includes("Rooftop")) bits.push("Rooftop views.");
  if (p.category === "culture" && p.kind === "Art gallery") bits.push("Gives you both something to talk about.");
  if (p.category === "restaurant" && p.priceLevel >= 3) bits.push("A proper special-occasion spot.");
  if (slot.optional) bits.push("Optional. Read the room.");
  if (!bits.length) bits.push(km < 1 ? "Close to the rest of the night." : `${p.kind}, a good fit for the vibe.`);
  return bits.slice(0, 2).join(" ");
}

export interface PlanContext extends DayContext {
  places: Place[];
  history?: string[];
  avoidIds?: string[];
  /** Random seed shift so "regenerate" gives a different plan */
  shuffle?: number;
}

/** Deterministic-ish local planner. Works with zero API keys using OSM data. */
export function planLocally(req: PlanRequest, ctx: PlanContext): Itinerary {
  const words = interestWords(req);
  const vibe = req.vibes[0] ?? "romantic";
  let slots = (req.firstDateSafe || req.stage === "first-date" ? FIRST_DATE : TEMPLATES[vibe]).map((s) => ({ ...s }));
  if (req.movie) {
    // Dinner first, then the movie (runtime + ~20 min of trailers), then a short nightcap if time allows.
    const dinner = TEMPLATES.romantic[0];
    const movie = { ...MOVIE_SLOT, label: `Movie: ${req.movie.title}`, durationMin: (req.movie.runtime ?? 120) + 20 };
    slots = [{ ...dinner, durationMin: 75, share: 0.65 }, movie, { ...TEMPLATES.romantic[2], label: "Dessert after", optional: true, durationMin: 35, share: 0.15 }];
  } else if (/movie|film|cinema/i.test(req.notes ?? "")) slots = [slots[0], MOVIE_SLOT, ...slots.slice(1, 2)];

  const rainy = (ctx.weather?.rainChance ?? 0) >= 55;
  const tips: string[] = [];
  if (rainy) {
    slots = slots.map((s) =>
      s.categories.includes("scenic") ? { ...s, label: "Cozy indoor stop", categories: ["dessert", "culture", "cafe"] as PlaceCategory[] } : s,
    );
    tips.push(`${ctx.weather?.rainChance}% chance of rain, so we swapped the outdoor stop for something indoors.`);
  }

  // Put the scenic stop first if sunset is close to the start time
  const start = toMinutes(req.startTime);
  const sunset = ctx.sunset ? toMinutes(ctx.sunset) : undefined;
  const scenicIdx = slots.findIndex((s) => s.categories.includes("scenic"));
  if (scenicIdx > 0 && sunset != null && sunset - start >= 0 && sunset - start < 75) {
    const [s] = slots.splice(scenicIdx, 1);
    slots.unshift({ ...s, label: "Sunset" });
  } else if (scenicIdx >= 0 && sunset != null) {
    let t = start;
    for (let i = 0; i < scenicIdx; i++) t += slots[i].durationMin + 10;
    if (t > sunset + 30) slots[scenicIdx] = { ...slots[scenicIdx], label: "Night walk" };
  }

  const used = new Set<string>(ctx.avoidIds ?? []);
  const history = new Set(ctx.history ?? []);
  const seed = ctx.shuffle ?? Math.random() * 1000;
  const jitter = (id: string) => {
    let h = Math.floor(seed);
    for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 9973;
    return (h / 9973) * 1.6;
  };

  let prev = { lat: req.location.lat, lon: req.location.lon };
  let clock = start;
  const stops: Stop[] = [];

  for (const slot of slots) {
    const cap = slot.share * req.budget * 1.15;
    let pool = ctx.places.filter((p) => slot.categories.includes(p.category) && !used.has(p.id) && (!slot.filter || slot.filter(p)));
    if (!pool.length && slot.categories.includes("scenic")) {
      // No real date spot nearby (we skip ordinary neighborhood parks): swap in dessert or a gallery.
      slot.label = "Stroll and a sweet stop";
      slot.categories = ["dessert", "culture", "cafe"];
      pool = ctx.places.filter((p) => slot.categories.includes(p.category) && !used.has(p.id));
    }
    if (!pool.length) continue;
    const affordable = pool.filter((p) => estimateCost(p) <= Math.max(cap, 1));
    if (affordable.length >= 2) pool = affordable;

    const scored = pool
      .map((p) => {
        const km = distanceKm(prev, p);
        let s = -km * (p.category === "scenic" ? 0.25 : 0.6);
        s += slot.bonus?.(p) ?? 0;
        s += interestBonus(p, words);
        s += jitter(p.id);
        if (history.has(p.id)) s -= 3;
        if (req.vibes.includes("fancy") && p.priceLevel >= 3) s += 1;
        if (req.vibes.includes("low-key") && p.priceLevel >= 3) s -= 1;
        if (p.website) s += 0.3; // a little more established
        if (p.rating != null) s += (p.rating - 4) * 1.5 * Math.min(1, (p.ratingCount ?? 20) / 50); // well-loved spots
        if (p.chain) s -= 1.5; // date nights skew local
        if (p.photos?.some((ph) => !ph.stock)) s += 0.2;
        return { p, s, km };
      })
      .sort((a, b) => b.s - a.s);

    const best = scored[0];
    const t = stops.length ? travel(prev, best.p).minutes : 0;
    clock += t;
    used.add(best.p.id);
    const isMovie = slot.categories.includes("cinema") && req.movie;
    stops.push({
      id: uid("s-"),
      link: isMovie ? movieLink(req.movie!.title) : undefined,
      time: fromMinutes(clock),
      durationMin: slot.durationMin,
      label: slot.label,
      place: best.p,
      estCost: isMovie ? 36 : estimateCost(best.p),
      why: isMovie ? `${req.movie!.title} is playing in theaters. Check showtimes and grab seats ahead.` : whyFor(slot, best.p, req, words, best.km),
      alternatives: scored.slice(1, 4).map((x) => x.p),
    });
    clock += slot.durationMin;
    prev = best.p;
  }

  const total = stops.reduce((n, s) => n + s.estCost, 0);
  if (stops.some((s) => s.place.category === "restaurant")) tips.push("Book dinner today. Prime-time tables go fast on weekends.");
  if (stops.some((s) => s.place.category === "scenic" && /Beach|Park|Picnic/.test(s.place.kind)))
    tips.push("Bringing wine? Many beaches and parks ban open alcohol. Check local rules first.");
  if (req.firstDateSafe) tips.push("First Date Safe: everything is public, and the first stop works fine as the whole date.");
  if (total > req.budget) tips.push(`This runs about $${total - req.budget} over budget. Tap "Make it cheaper" to trim it.`);

  return {
    id: uid("it-"),
    title: titleFor(req),
    summary: summaryFor(stops, req),
    createdAt: new Date().toISOString(),
    request: req,
    stops,
    sunset: ctx.sunset,
    weather: ctx.weather,
    source: "local",
    tips,
  };
}

const VIBE_TITLES: Record<Vibe, string> = {
  romantic: "A romantic night out",
  "low-key": "Low-key, not boring",
  adventurous: "A little adventure",
  creative: "An artsy evening",
  fancy: "Dressed-up and special",
};

export function titleFor(req: PlanRequest) {
  if (req.stage === "anniversary") return "Your anniversary, handled";
  if (req.stage === "first-date" || req.firstDateSafe) return "A first date that flows";
  return VIBE_TITLES[req.vibes[0] ?? "romantic"];
}

export function summaryFor(stops: Stop[], req: PlanRequest) {
  const total = stops.reduce((n, s) => n + s.estCost, 0);
  const last = stops[stops.length - 1];
  const end = last ? fromMinutes(toMinutes(last.time) + last.durationMin) : req.startTime;
  return `${stops.length} stops · about $${total} of your $${req.budget} · wraps up around ${displayTime(end)}`;
}

/** Recalculate times after edits (reorder, swap, remove). */
export function retime(stops: Stop[], startTime: string): Stop[] {
  let clock = toMinutes(startTime);
  return stops.map((s, i) => {
    if (i > 0) clock += travel(stops[i - 1].place, s.place).minutes;
    const next = { ...s, time: fromMinutes(clock) };
    clock += s.durationMin;
    return next;
  });
}

/** Swap each paid stop for its cheapest alternative. */
export function makeCheaper(it: Itinerary): Itinerary {
  const stops = it.stops.map((s) => {
    const options = [s.place, ...s.alternatives].sort((a, b) => estimateCost(a) - estimateCost(b));
    const cheapest = options[0];
    if (cheapest.id === s.place.id) return s;
    return {
      ...s,
      place: cheapest,
      estCost: estimateCost(cheapest),
      why: "Same vibe, easier on the wallet.",
      alternatives: options.filter((p) => p.id !== cheapest.id).slice(0, 3),
    };
  });
  const retimed = retime(stops, it.request.startTime);
  return { ...it, stops: retimed, summary: summaryFor(retimed, it.request) };
}
