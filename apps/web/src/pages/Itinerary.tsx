import { ArrowPathIcon, BanknotesIcon, BookmarkIcon, CalendarDaysIcon, MapIcon, ShareIcon } from "@heroicons/react/24/outline";
import { BookmarkIcon as BookmarkSolid } from "@heroicons/react/24/solid";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Confetti } from "../components/Confetti";
import { DateMark } from "../components/Logo";
import { PlaceSheet } from "../components/PlaceSheet";
import { StarInput } from "../components/Stars";
import { BudgetMeter, Timeline } from "../components/Timeline";
import { useToast } from "../components/Toast";
import { createPlan } from "../lib/api";
import { directionsLink } from "../lib/geo";
import { makeCheaper } from "../lib/planner";
import { localDate, rememberPlaces, usePlans, weekday } from "../lib/plans";
import { downloadICS, shareLink } from "../lib/share";
import { readJSON, KEYS } from "../lib/storage";
import type { Itinerary as It, Place } from "../lib/types";
import { displayTime } from "../lib/weather";

export function PlanHeader({ it }: { it: It }) {
  return (
    <header className="bg-gd-gradient-soft rounded-3xl p-6 text-cream sm:p-8">
      <p className="text-sm uppercase tracking-wider opacity-80">
        Your {weekday(it.request.date)} · {it.request.location.name}
      </p>
      <h1 className="mt-1 text-4xl sm:text-5xl">{it.title}</h1>
      <p className="mt-2 opacity-90">{it.summary}</p>
      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        {it.weather && (
          <span className="badge border-0 bg-black/25 py-3 text-cream">
            {it.weather.icon} {it.weather.summary}, {it.weather.tempHigh}°/{it.weather.tempLow}° · {it.weather.rainChance}% rain
          </span>
        )}
        {it.sunset && <span className="badge border-0 bg-black/25 py-3 text-cream">🌅 Sunset {displayTime(it.sunset)}</span>}
        {it.request.firstDateSafe && <span className="badge border-0 bg-black/25 py-3 text-cream">🛟 First Date Safe</span>}
        <span className="badge border-0 bg-black/25 py-3 text-cream">{it.source === "ai" ? "✨ AI-planned" : "📍 Planned from local spots"}</span>
      </div>
    </header>
  );
}

export default function ItineraryPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { plans, upsert, remove } = usePlans();
  const it = plans.find((p) => p.id === id);
  const [place, setPlace] = useState<Place | null>(null);
  const [confetti, setConfetti] = useState(0);
  const [busy, setBusy] = useState(false);

  if (!it) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <DateMark size={64} className="mx-auto" />
        <h1 className="mt-4 text-4xl">That plan isn't here</h1>
        <p className="mt-2 text-base-content/70">It may have been cleared from this device.</p>
        <Link to="/plan" className="btn btn-primary mt-6">Plan a new date</Link>
      </div>
    );
  }

  const past = it.request.date < localDate();

  const save = () => {
    const next = { ...it, saved: !it.saved };
    upsert(next);
    if (next.saved) {
      rememberPlaces(next);
      setConfetti((c) => c + 1);
      toast("You're set. Now go look like you planned this for weeks.");
    } else toast("Removed from Saved", "info");
  };

  const regenerate = async () => {
    setBusy(true);
    try {
      const fresh = await createPlan(it.request, {
        history: readJSON<string[]>(KEYS.history, []),
        avoidIds: it.stops.map((s) => s.place.id),
        shuffle: Math.random() * 1000,
      });
      upsert(fresh);
      if (!it.saved) remove(it.id);
      navigate(`/date/${fresh.id}`, { replace: true });
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    try {
      const r = await shareLink(it);
      if (r === "copied") toast("Link copied. Send it to your date, or keep it a surprise.");
    } catch {
      toast("Couldn't share that link.", "error");
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
      <Confetti fire={confetti} />
      <PlanHeader it={it} />

      {it.notice && (
        <div className="alert alert-info text-sm" role="status">
          <span>{it.notice}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" className={`btn ${it.saved ? "btn-secondary" : "btn-primary"}`} onClick={save}>
          {it.saved ? <BookmarkSolid className="size-5" /> : <BookmarkIcon className="size-5" />} {it.saved ? "Saved" : "Save this date"}
        </button>
        <button type="button" className="btn btn-outline" onClick={() => downloadICS(it)}>
          <CalendarDaysIcon className="size-5" /> Add to calendar
        </button>
        <button type="button" className="btn btn-outline" onClick={share}>
          <ShareIcon className="size-5" /> Share
        </button>
        <a className="btn btn-outline" href={directionsLink(it.stops.map((s) => s.place))} target="_blank" rel="noreferrer">
          <MapIcon className="size-5" /> Route
        </a>
      </div>

      <BudgetMeter itinerary={it} />

      <section aria-labelledby="night-h">
        <h2 id="night-h" className="mb-4 text-3xl">The night</h2>
        <Timeline itinerary={it} editable onChange={upsert} onOpenPlace={setPlace} />
      </section>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            upsert(makeCheaper(it));
            toast("Trimmed it down. Same vibe, smaller bill.", "info");
          }}
        >
          <BanknotesIcon className="size-5" /> Make it cheaper
        </button>
        <button type="button" className="btn btn-ghost" onClick={regenerate} disabled={busy}>
          {busy ? <span className="loading loading-spinner" /> : <ArrowPathIcon className="size-5" />} Surprise me with another plan
        </button>
        <Link to="/plan" className="btn btn-ghost">Change the details</Link>
      </div>

      {it.tips.length > 0 && (
        <section className="rounded-box bg-base-100 p-5 shadow-sm" aria-labelledby="tips-h">
          <h2 id="tips-h" className="font-sans text-lg font-semibold">Good to know</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {it.tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      )}

      {past && (
        <section className="rounded-box bg-base-100 p-5 shadow-sm" aria-labelledby="how-h">
          <h2 id="how-h" className="font-sans text-lg font-semibold">How was it?</h2>
          <div className="mt-2">
            <StarInput label="The night overall" value={it.rating ?? 0} onChange={(v) => upsert({ ...it, rating: v, saved: true })} />
          </div>
          <label className="mt-3 block">
            <span className="mb-1 block text-sm font-medium">Something to remember</span>
            <textarea
              className="textarea w-full"
              rows={2}
              placeholder="She told me about the pottery class she's always wanted to take…"
              value={it.memory ?? ""}
              onChange={(e) => upsert({ ...it, memory: e.target.value, saved: true })}
            />
          </label>
          <p className="mt-2 text-sm text-base-content/60">Tap a place above and choose "We went here" to help the next couple.</p>
        </section>
      )}

      <PlaceSheet place={place} onClose={() => setPlace(null)} />
    </div>
  );
}
