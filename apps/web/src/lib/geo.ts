import type { GeoPoint } from "./types";

/** Great-circle distance in km. */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Rough door-to-door travel estimate: walk under ~1.2 km, otherwise drive/ride in city traffic. */
export function travel(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const km = distanceKm(a, b) * 1.3; // streets aren't straight lines
  if (km < 1.2) return { mode: "walk" as const, minutes: Math.max(2, Math.round((km / 4.8) * 60)), km };
  return { mode: "drive" as const, minutes: Math.round((km / 28) * 60) + 6, km };
}

export function formatKm(km: number) {
  const mi = km * 0.621371;
  return mi < 0.2 ? `${Math.round(mi * 5280)} ft` : `${mi.toFixed(mi < 10 ? 1 : 0)} mi`;
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    name?: string;
    city?: string;
    district?: string;
    county?: string;
    state?: string;
    country?: string;
    countrycode?: string;
    type?: string;
  };
}

function labelFor(p: PhotonFeature["properties"]) {
  const parent = p.city && p.city !== p.name ? p.city : p.type === "district" && p.county !== p.name ? p.county : undefined;
  const parts = [p.name, parent, p.state, p.countrycode === "US" ? undefined : p.country];
  return parts.filter(Boolean).join(", ");
}

/** Last place we know the user is near, used to rank nearby towns first in suggestions. */
function biasPoint(): { lat: number; lon: number } | null {
  try {
    const raw = sessionStorage.getItem("gd-device-geo") ?? localStorage.getItem("gd-last-geo");
    return raw ? (JSON.parse(raw) as { lat: number; lon: number }) : null;
  } catch {
    return null;
  }
}

function rememberPoint(p: GeoPoint) {
  try {
    localStorage.setItem("gd-last-geo", JSON.stringify({ lat: p.lat, lon: p.lon }));
  } catch {
    /* ignore */
  }
}

async function photon(query: string, layers: string[], limit: number, signal?: AbortSignal): Promise<GeoPoint[]> {
  const bias = biasPoint();
  const url =
    `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=${limit}&lang=en` +
    layers.map((l) => `&layer=${l}`).join("") +
    (bias ? `&lat=${bias.lat.toFixed(3)}&lon=${bias.lon.toFixed(3)}&zoom=6&location_bias_scale=0.5` : "");
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error("Couldn't look that place up right now.");
  const data = (await res.json()) as { features: PhotonFeature[] };
  const seen = new Set<string>();
  return data.features
    .map((f) => ({ name: labelFor(f.properties), lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }))
    .filter((p) => p.name && !seen.has(p.name) && seen.add(p.name));
}

const CITY_LAYERS = ["city", "locality", "district", "county"];

/** Free autocomplete via Photon (OpenStreetMap): cities, towns and neighborhoods first. */
export async function geocode(query: string, signal?: AbortSignal): Promise<GeoPoint[]> {
  if (query.trim().length < 2) return [];
  return photon(query.trim(), CITY_LAYERS, 6, signal);
}

/** Best single match for typed text: a city/neighborhood if there is one, otherwise any place. */
export async function resolvePlace(query: string): Promise<GeoPoint | null> {
  const q = query.trim();
  if (q.length < 2) return null;
  const hit = (await photon(q, CITY_LAYERS, 1))[0] ?? (await photon(q, [], 1))[0] ?? null;
  if (hit) rememberPoint(hit);
  return hit;
}

export function rememberChoice(p: GeoPoint) {
  if (!p.fromDevice) rememberPoint(p);
}

export async function reverseGeocode(lat: number, lon: number): Promise<string> {
  try {
    const res = await fetch(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lon}&lang=en`);
    const data = (await res.json()) as { features: PhotonFeature[] };
    const p = data.features[0]?.properties;
    if (!p) return "Current location";
    return [p.city ?? p.name, p.state].filter(Boolean).join(", ") || "Current location";
  } catch {
    return "Current location";
  }
}

export function currentPosition(): Promise<GeoPoint> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Location isn't available in this browser."));
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lon } = pos.coords;
        try {
          sessionStorage.setItem("gd-device-geo", JSON.stringify({ lat, lon }));
        } catch {
          /* ignore */
        }
        resolve({ lat, lon, name: await reverseGeocode(lat, lon), fromDevice: true });
      },
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? "Location access is off for this site. Type a city instead."
              : "We couldn't get your location. Type a city instead.",
          ),
        ),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  });
}

export function mapsLink(p: { lat: number; lon: number; name: string }) {
  const apple = typeof navigator !== "undefined" && /iPhone|iPad|Macintosh/.test(navigator.userAgent);
  return apple
    ? `https://maps.apple.com/?q=${encodeURIComponent(p.name)}&ll=${p.lat},${p.lon}`
    : `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`;
}

export function directionsLink(stops: { lat: number; lon: number }[]) {
  if (stops.length === 0) return "#";
  const dest = stops[stops.length - 1];
  const way = stops.slice(0, -1).map((s) => `${s.lat},${s.lon}`).join("|");
  return `https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lon}${way ? `&waypoints=${encodeURIComponent(way)}` : ""}`;
}
