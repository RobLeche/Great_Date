import { TrashIcon } from "@heroicons/react/24/outline";
import { useState } from "react";
import { Link } from "react-router-dom";
import { PlaceSheet } from "../components/PlaceSheet";
import { useFavorites, VenueCard } from "../components/VenueCard";
import { localDate, usePlans, weekday } from "../lib/plans";
import type { Place } from "../lib/types";
import { displayTime } from "../lib/weather";

export default function Saved() {
  const { plans, remove } = usePlans();
  const { favs } = useFavorites();
  const [open, setOpen] = useState<Place | null>(null);
  const saved = plans.filter((p) => p.saved);
  const today = localDate();
  const upcoming = saved.filter((p) => p.request.date >= today).sort((a, b) => a.request.date.localeCompare(b.request.date));
  const past = saved.filter((p) => p.request.date < today).sort((a, b) => b.request.date.localeCompare(a.request.date));
  const recent = plans.filter((p) => !p.saved).slice(0, 5);

  const PlanRow = ({ id }: { id: string }) => {
    const p = plans.find((x) => x.id === id)!;
    return (
      <li className="flex items-center gap-3 rounded-box bg-base-100 p-4 shadow-sm">
        <Link to={`/date/${p.id}`} className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wider text-caramel">
            {weekday(p.request.date)}, {new Date(`${p.request.date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })} · {p.request.location.name}
          </p>
          <p className="truncate text-lg font-semibold">{p.title}</p>
          <p className="truncate text-sm text-base-content/70">
            {p.stops.map((s) => `${displayTime(s.time)} ${s.place.name}`).join(" → ")}
          </p>
          {p.rating ? <p className="text-sm">{"❤️".repeat(p.rating)}</p> : null}
        </Link>
        <button type="button" className="btn btn-ghost btn-square" aria-label={`Delete ${p.title}`} onClick={() => remove(p.id)}>
          <TrashIcon className="size-5" />
        </button>
      </li>
    );
  };

  return (
    <div className="mx-auto max-w-4xl space-y-10 px-4 py-6">
      <h1 className="text-4xl sm:text-5xl">Saved</h1>

      <section aria-labelledby="up-h">
        <h2 id="up-h" className="mb-3 text-2xl">Coming up</h2>
        {upcoming.length ? (
          <ul className="space-y-3">{upcoming.map((p) => <PlanRow key={p.id} id={p.id} />)}</ul>
        ) : (
          <div className="rounded-box bg-base-100 p-6 text-center shadow-sm">
            <p>No dates on the calendar yet.</p>
            <Link to="/plan" className="btn btn-primary mt-3">Plan one in a minute</Link>
          </div>
        )}
      </section>

      {past.length > 0 && (
        <section aria-labelledby="past-h">
          <h2 id="past-h" className="mb-3 text-2xl">Past dates</h2>
          <p className="mb-3 text-sm text-base-content/70">We remember these places so your next plan doesn't repeat them.</p>
          <ul className="space-y-3">{past.map((p) => <PlanRow key={p.id} id={p.id} />)}</ul>
        </section>
      )}

      <section aria-labelledby="fav-h">
        <h2 id="fav-h" className="mb-3 text-2xl">Favorite places</h2>
        {favs.length ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {favs.map((p, i) => (
              <VenueCard key={p.id} place={{ ...p, distanceKm: undefined }} index={i} onOpen={setOpen} />
            ))}
          </div>
        ) : (
          <p className="text-base-content/70">Tap the heart on any place in Explore to keep it here.</p>
        )}
      </section>

      {recent.length > 0 && (
        <section aria-labelledby="recent-h">
          <h2 id="recent-h" className="mb-3 text-2xl">Recent plans (not saved)</h2>
          <ul className="space-y-3">{recent.map((p) => <PlanRow key={p.id} id={p.id} />)}</ul>
        </section>
      )}

      <PlaceSheet place={open} onClose={() => setOpen(null)} />
    </div>
  );
}
