import type { Itinerary } from "./types";
import { displayTime } from "./weather";

function toB64Url(bytes: Uint8Array) {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64Url(str: string) {
  const s = atob(str.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** Encode a plan into a URL-safe string (no server needed). */
export async function encodePlan(it: Itinerary): Promise<string> {
  const slim = {
    ...it,
    memory: undefined,
    rating: undefined,
    stops: it.stops.map((s) => ({ ...s, alternatives: [], actualCost: undefined })),
  };
  const raw = new TextEncoder().encode(JSON.stringify(slim));
  if (typeof CompressionStream !== "undefined") return "z" + toB64Url(await pipe(raw, new CompressionStream("deflate-raw")));
  return "r" + toB64Url(raw);
}

export async function decodePlan(code: string): Promise<Itinerary> {
  const body = fromB64Url(code.slice(1));
  const bytes = code[0] === "z" ? await pipe(body, new DecompressionStream("deflate-raw")) : body;
  return JSON.parse(new TextDecoder().decode(bytes)) as Itinerary;
}

function icsDate(date: string, time: string) {
  return `${date.replace(/-/g, "")}T${time.replace(":", "")}00`;
}
function esc(s: string) {
  return s.replace(/[\\,;]/g, (m) => "\\" + m).replace(/\n/g, "\\n");
}

/** One calendar file with an event per stop (floating local time). */
export function downloadICS(it: Itinerary) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Great Date//EN", "CALSCALE:GREGORIAN"];
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  for (const s of it.stops) {
    const [h, m] = s.time.split(":").map(Number);
    const endMin = h * 60 + m + s.durationMin;
    const end = `${String(Math.floor(endMin / 60) % 24).padStart(2, "0")}:${String(endMin % 60).padStart(2, "0")}`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${s.id}@greatdate`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsDate(it.request.date, s.time)}`,
      `DTEND:${icsDate(it.request.date, end)}`,
      `SUMMARY:${esc(`${s.label}: ${s.place.name}`)}`,
      `LOCATION:${esc(s.place.address ?? `${s.place.lat},${s.place.lon}`)}`,
      `GEO:${s.place.lat};${s.place.lon}`,
      `DESCRIPTION:${esc(`${s.why}\nPlanned with Great Date.`)}`,
      "BEGIN:VALARM",
      "TRIGGER:-PT2H",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(`${s.label} at ${displayTime(s.time)}`)}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "great-date.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function shareLink(it: Itinerary) {
  const url = `${location.origin}/shared#${await encodePlan(it)}`;
  const text = `${it.title}: ${it.stops.map((s) => `${displayTime(s.time)} ${s.place.name}`).join(" → ")}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: "Our date night", text, url });
      return "shared" as const;
    } catch {
      /* user cancelled: fall through to copy */
    }
  }
  await navigator.clipboard?.writeText(url);
  return "copied" as const;
}
