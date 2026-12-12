export type Stage = "first-date" | "dating" | "committed" | "married" | "anniversary";
export type Vibe = "romantic" | "low-key" | "adventurous" | "creative" | "fancy";

export type PlaceCategory =
  | "restaurant"
  | "bar"
  | "cafe"
  | "dessert"
  | "culture"
  | "activity"
  | "cinema"
  | "scenic"
  | "event";

export type PlaceSource = "osm" | "ticketmaster" | "curated" | "google" | "foursquare" | "geoapify";

export interface PlacePhoto {
  url: string;
  /** Representative stock photo, not the actual venue */
  stock?: boolean;
  credit?: string;
  creditUrl?: string;
}

export interface MovieRef {
  id: number;
  title: string;
  runtime?: number;
  poster?: string | null;
}

export interface GeoPoint {
  name: string;
  lat: number;
  lon: number;
  /** Came from the browser's location, not something the user typed */
  fromDevice?: boolean;
}

export interface Place {
  id: string;
  name: string;
  category: PlaceCategory;
  /** Human label, e.g. "Italian restaurant", "Viewpoint" */
  kind: string;
  lat: number;
  lon: number;
  address?: string;
  /** 1–4 ($–$$$$). Estimated when the source has no price data. */
  priceLevel: 1 | 2 | 3 | 4;
  priceEstimated: boolean;
  cuisine?: string;
  website?: string;
  phone?: string;
  openingHours?: string;
  tags: string[];
  source: PlaceSource;
  /** Ready-to-use image URLs (proxied for Google so the key stays server-side) */
  photos?: PlacePhoto[];
  /** Normalized to 0–5 */
  rating?: number;
  ratingCount?: number;
  /** Who the rating/photos come from, for attribution */
  dataBy?: string;
  mapsUrl?: string;
  chain?: boolean;
  wikidata?: string;
  /** For events: ISO start time and a ticket link */
  startsAt?: string;
  url?: string;
  distanceKm?: number;
}

export interface PlanRequest {
  stage: Stage;
  vibes: Vibe[];
  budget: number;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  location: GeoPoint;
  firstDateSafe: boolean;
  notes?: string;
  partnerName?: string;
  /** Dinner-and-a-movie plans */
  movie?: MovieRef;
}

export interface Stop {
  id: string;
  time: string; // HH:MM
  durationMin: number;
  label: string; // "Dinner", "Sunset walk"
  place: Place;
  estCost: number;
  actualCost?: number;
  why: string;
  notes?: string;
  link?: { label: string; url: string };
  alternatives: Place[];
}

export interface WeatherInfo {
  summary: string;
  icon: string;
  tempHigh: number; // °F
  tempLow: number; // °F
  rainChance: number;
}

export interface Itinerary {
  id: string;
  title: string;
  summary: string;
  createdAt: string;
  request: PlanRequest;
  stops: Stop[];
  sunset?: string; // HH:MM local
  weather?: WeatherInfo;
  source: "ai" | "local";
  tips: string[];
  /** Shown when the AI planner was rate-limited or unavailable and the built-in planner stepped in */
  notice?: string;
  saved?: boolean;
  /** After the date: how it went */
  rating?: number;
  memory?: string;
}

export interface Review {
  id: string;
  placeId: string;
  placeName: string;
  author: string;
  overall: number; // 1–5
  romance: number; // 1–5
  firstDateFriendly: boolean;
  noise: "quiet" | "moderate" | "loud";
  worthIt: boolean;
  spent?: number;
  text: string;
  createdAt: string;
  status: "published" | "pending";
}

export interface Profile {
  name: string;
  partnerName: string;
  partnerInterests: string;
  dietary: string;
  stage: Stage;
  defaultBudget: number;
  vibes: Vibe[];
  home?: GeoPoint;
}

export interface Occasion {
  id: string;
  label: string;
  /** MM-DD for yearly occasions; "monthly" for first Saturday each month */
  date: string;
  kind: "anniversary" | "birthday" | "monthly" | "other";
}
