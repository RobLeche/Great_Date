/**
 * GET /api/events?lat=..&lon=..&date=YYYY-MM-DD
 * Ticketmaster Discovery API proxy (free, 5,000 calls/day). Keeps the key off the client.
 * Env: TICKETMASTER_API_KEY. Without it, returns { configured: false, events: [] }.
 */
import type { Config } from "@netlify/functions";

interface TmEvent {
  id: string;
  name: string;
  url?: string;
  dates?: { start?: { localDate?: string; localTime?: string; dateTime?: string } };
  priceRanges?: { min?: number; max?: number }[];
  classifications?: { segment?: { name?: string }; genre?: { name?: string } }[];
  _embedded?: { venues?: { name?: string; location?: { latitude?: string; longitude?: string }; address?: { line1?: string }; city?: { name?: string } }[] };
}

export default async (req: Request) => {
  const headers = { "Content-Type": "application/json", "Cache-Control": "public, max-age=900" };
  const key = process.env.TICKETMASTER_API_KEY;
  if (!key) return new Response(JSON.stringify({ configured: false, events: [] }), { headers });

  const u = new URL(req.url);
  const lat = Number(u.searchParams.get("lat"));
  const lon = Number(u.searchParams.get("lon"));
  const date = u.searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return new Response(JSON.stringify({ error: "lat/lon required" }), { status: 400, headers });

  const days = Math.min(Math.max(Number(u.searchParams.get("days") ?? 1), 1), 14);
  const start = new Date(`${date}T00:00:00Z`);
  const end = new Date(start.getTime() + days * 86400000);
  const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
  const api =
    `https://app.ticketmaster.com/discovery/v2/events.json?apikey=${key}` +
    `&latlong=${lat},${lon}&radius=25&unit=miles&size=40&sort=date,asc` +
    `&startDateTime=${iso(start)}&endDateTime=${iso(end)}`;

  try {
    const res = await fetch(api);
    if (!res.ok) return new Response(JSON.stringify({ configured: true, events: [], error: `Ticketmaster ${res.status}` }), { headers });
    const data = (await res.json()) as { _embedded?: { events?: TmEvent[] } };
    const events = (data._embedded?.events ?? []).flatMap((e) => {
      const v = e._embedded?.venues?.[0];
      const vlat = Number(v?.location?.latitude);
      const vlon = Number(v?.location?.longitude);
      if (!Number.isFinite(vlat) || !Number.isFinite(vlon)) return [];
      const min = e.priceRanges?.[0]?.min;
      const c = e.classifications?.[0];
      return [
        {
          id: `tm-${e.id}`,
          name: e.name,
          category: "event",
          kind: [c?.genre?.name, c?.segment?.name].filter((x) => x && x !== "Undefined").join(" · ") || "Live event",
          lat: vlat,
          lon: vlon,
          address: [v?.name, v?.address?.line1, v?.city?.name].filter(Boolean).join(", "),
          priceLevel: !min ? 2 : min < 30 ? 1 : min < 70 ? 2 : min < 120 ? 3 : 4,
          priceEstimated: !min,
          tags: min ? [`From $${Math.round(min)}`] : [],
          source: "ticketmaster",
          startsAt: e.dates?.start?.dateTime ?? `${e.dates?.start?.localDate}T${e.dates?.start?.localTime ?? "19:00:00"}`,
          url: e.url,
        },
      ];
    });
    return new Response(JSON.stringify({ configured: true, events }), { headers });
  } catch {
    return new Response(JSON.stringify({ configured: true, events: [], error: "Ticketmaster unreachable" }), { headers });
  }
};

export const config: Config = { path: "/api/events" };
