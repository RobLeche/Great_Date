import type { Itinerary, PlanRequest, Profile, Stage, Vibe } from "./types";
import { readJSON, writeJSON, KEYS, useStored } from "./storage";

export function usePlans() {
  const [plans, setPlans] = useStored<Itinerary[]>(KEYS.itineraries, []);
  const upsert = (it: Itinerary) =>
    setPlans((list) => {
      const rest = list.filter((p) => p.id !== it.id);
      // keep every saved plan plus the 10 most recent unsaved ones
      const merged = [it, ...rest];
      let unsaved = 0;
      return merged.filter((p) => p.saved || ++unsaved <= 10);
    });
  const remove = (id: string) => setPlans((list) => list.filter((p) => p.id !== id));
  return { plans, upsert, remove };
}

export function getPlan(id: string) {
  return readJSON<Itinerary[]>(KEYS.itineraries, []).find((p) => p.id === id);
}

export function rememberPlaces(it: Itinerary) {
  const hist = new Set(readJSON<string[]>(KEYS.history, []));
  it.stops.forEach((s) => hist.add(s.place.id));
  writeJSON(KEYS.history, [...hist].slice(-300));
}

export function nextWeekend(): string {
  const d = new Date();
  const day = d.getDay();
  const add = day === 5 || day === 6 ? 0 : (5 - day + 7) % 7; // Friday, or today if Fri/Sat
  d.setDate(d.getDate() + add);
  return localDate(d);
}

export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function weekday(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long" });
}

export function defaultRequest(profile?: Profile | null): PlanRequest {
  return {
    stage: profile?.stage ?? "dating",
    vibes: profile?.vibes?.length ? profile.vibes.slice(0, 2) : ["romantic"],
    budget: profile?.defaultBudget ?? 120,
    date: nextWeekend(),
    startTime: "19:00",
    location: profile?.home ?? { name: "", lat: 0, lon: 0 },
    firstDateSafe: profile?.stage === "first-date",
    notes: profile?.partnerInterests ?? "",
    partnerName: profile?.partnerName,
  };
}

export const STAGES: { id: Stage; label: string; emoji: string; hint: string }[] = [
  { id: "first-date", label: "First date", emoji: "✨", hint: "Easy, public, no pressure" },
  { id: "dating", label: "Dating", emoji: "💫", hint: "Past the talking stage" },
  { id: "committed", label: "Committed", emoji: "❤️", hint: "Together a while" },
  { id: "married", label: "Married", emoji: "💍", hint: "Date night, finally" },
  { id: "anniversary", label: "Anniversary", emoji: "🥂", hint: "Go big" },
];

export const VIBES: { id: Vibe; label: string; emoji: string }[] = [
  { id: "romantic", label: "Romantic", emoji: "🕯️" },
  { id: "low-key", label: "Low-key", emoji: "🛋️" },
  { id: "adventurous", label: "Adventurous", emoji: "🧗" },
  { id: "creative", label: "Creative", emoji: "🎨" },
  { id: "fancy", label: "Fancy", emoji: "🥂" },
];
