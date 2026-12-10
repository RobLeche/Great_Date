import * as SunCalc from "suncalc";
import type { WeatherInfo } from "./types";

const CODES: [number[], string, string][] = [
  [[0], "Clear skies", "☀️"],
  [[1, 2], "Partly cloudy", "⛅"],
  [[3], "Overcast", "☁️"],
  [[45, 48], "Foggy", "🌫️"],
  [[51, 53, 55, 56, 57], "Drizzle", "🌦️"],
  [[61, 63, 65, 66, 67, 80, 81, 82], "Rain", "🌧️"],
  [[71, 73, 75, 77, 85, 86], "Snow", "🌨️"],
  [[95, 96, 99], "Thunderstorms", "⛈️"],
];

export interface DayContext {
  weather?: WeatherInfo;
  sunset?: string; // HH:MM, local to the place
}

function hhmm(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Forecast (Open-Meteo, free, no key) + sunset time for a date and place. */
export async function getDayContext(lat: number, lon: number, date: string): Promise<DayContext> {
  // SunCalc fallback (shown in the viewer's timezone) for dates beyond the forecast window
  const sun = SunCalc.getTimes(new Date(`${date}T12:00:00`), lat, lon).sunset;
  const fallbackSunset = sun && !isNaN(sun.getTime()) ? hhmm(sun) : undefined;
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunset` +
      `&temperature_unit=fahrenheit&timezone=auto&start_date=${date}&end_date=${date}`;
    const res = await fetch(url);
    if (!res.ok) return { sunset: fallbackSunset };
    const d = (await res.json()).daily;
    if (!d?.time?.length) return { sunset: fallbackSunset };
    const code = d.weather_code[0] as number;
    const match = CODES.find(([codes]) => codes.includes(code)) ?? CODES[1];
    return {
      sunset: (d.sunset[0] as string)?.slice(11, 16) || fallbackSunset,
      weather: {
        summary: match[1],
        icon: match[2],
        tempHigh: Math.round(d.temperature_2m_max[0]),
        tempLow: Math.round(d.temperature_2m_min[0]),
        rainChance: d.precipitation_probability_max[0] ?? 0,
      },
    };
  } catch {
    return { sunset: fallbackSunset };
  }
}

export function toMinutes(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function fromMinutes(min: number) {
  const m = ((Math.round(min / 5) * 5) % 1440 + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function displayTime(t: string) {
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${ampm}`;
}
