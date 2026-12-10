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
  properties: { name?: string; city?: string; state?: string; country?: string; countrycode?: string; type?: string };
}

function labelFor(p: PhotonFeature["properties"]) {
  const parts = [p.name, p.city && p.city !== p.name ? p.city : undefined, p.state, p.countrycode === "US" ? undefined : p.country];
  return parts.filter(Boolean).join(", ");
}

/** Free geocoding via Photon (OpenStreetMap). */
export async function geocode(query: string, signal?: AbortSignal): Promise<GeoPoint[]> {
  if (query.trim().length < 2) return [];
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=6&lang=en`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error("Couldn't look that place up right now.");
  const data = (await res.json()) as { features: PhotonFeature[] };
  const seen = new Set<string>();
  return data.features
    .map((f) => ({ name: labelFor(f.properties), lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }))
    .filter((p) => p.name && !seen.has(p.name) && seen.add(p.name));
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
        resolve({ lat, lon, name: await reverseGeocode(lat, lon) });
      },
      () => reject(new Error("We couldn't get your location. Type a city instead.")),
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
