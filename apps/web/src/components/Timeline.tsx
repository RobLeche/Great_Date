import { ArrowDownIcon, ArrowUpIcon, ArrowsRightLeftIcon, MapIcon, TrashIcon } from "@heroicons/react/24/outline";
import { motion } from "framer-motion";
import type { Itinerary, Place, Stop } from "../lib/types";
import { mapsLink, travel } from "../lib/geo";
import { estimateCost } from "../lib/overpass";
import { retime, summaryFor } from "../lib/planner";
import { displayTime } from "../lib/weather";
import { placeEmoji } from "./VenueCard";
import { PlaceImage, RatingBadge } from "./PlaceImage";

interface Props {
  itinerary: Itinerary;
  editable?: boolean;
  onChange?: (it: Itinerary) => void;
  onOpenPlace?: (p: Place) => void;
}

export function Timeline({ itinerary, editable, onChange, onOpenPlace }: Props) {
  const { stops } = itinerary;

  const update = (next: Stop[]) => {
    const retimed = retime(next, itinerary.request.startTime);
    onChange?.({ ...itinerary, stops: retimed, summary: summaryFor(retimed, itinerary.request) });
  };
  const move = (i: number, d: -1 | 1) => {
    const next = [...stops];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    update(next);
  };
  const remove = (i: number) => update(stops.filter((_, j) => j !== i));
  const swap = (i: number, p: Place) => {
    const s = stops[i];
    const next = [...stops];
    next[i] = {
      ...s,
      place: p,
      estCost: estimateCost(p),
      why: "Your Plan B, swapped in.",
      alternatives: [s.place, ...s.alternatives.filter((a) => a.id !== p.id)].slice(0, 3),
    };
    update(next);
  };
  const setActual = (i: number, v: string) => {
    const next = [...stops];
    next[i] = { ...next[i], actualCost: v === "" ? undefined : Number(v) };
    onChange?.({ ...itinerary, stops: next });
  };

  return (
    <ol className="relative space-y-0" aria-label={`${itinerary.title}, ${stops.length} stops`}>
      {stops.map((s, i) => {
        const leg = i > 0 ? travel(stops[i - 1].place, s.place) : null;
        return (
          <motion.li
            key={s.id}
            layout
            initial={{ opacity: 0, y: 12, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.35, delay: i * 0.12 }}
            aria-label={`Step ${i + 1} of ${stops.length}: ${s.label} at ${displayTime(s.time)}`}
          >
            {leg && (
              <div className="ml-[3.25rem] flex items-center gap-2 border-l-2 border-dashed border-caramel/50 py-3 pl-6 text-sm text-base-content/70">
                <span aria-hidden="true">{leg.mode === "walk" ? "🚶" : "🚗"}</span>
                {leg.minutes} min {leg.mode === "walk" ? "walk" : "drive or ride"}
              </div>
            )}
            <div className="flex gap-4">
              <div className="flex w-14 shrink-0 flex-col items-center">
                <div className="bg-gd-gradient-soft grid size-14 place-items-center rounded-2xl text-2xl shadow-candle" aria-hidden="true">
                  {placeEmoji(s.place)}
                </div>
                <div className="mt-1 text-center text-sm font-bold tabular-nums">{displayTime(s.time)}</div>
              </div>
              <div className="card flex-1 bg-base-100 shadow-sm">
                <div className="card-body gap-2 p-4">
                  <div className="text-xs font-medium uppercase tracking-wider text-caramel">{s.label}</div>
                  <h3 className="font-sans text-xl font-semibold leading-tight">
                    {onOpenPlace ? (
                      <button type="button" className="text-left hover:underline" onClick={() => onOpenPlace(s.place)}>
                        {s.place.name}
                      </button>
                    ) : (
                      s.place.name
                    )}
                  </h3>
                  {s.place.photos?.length ? <PlaceImage place={s.place} className="h-40 w-full" /> : null}
                  <p className="text-sm text-base-content/70">
                    <RatingBadge place={s.place} compact />
                    {s.place.rating != null && " · "}
                    {s.place.kind} · {s.durationMin} min · {s.estCost === 0 ? "Free" : `~$${s.estCost}`}
                    {s.place.address && ` · ${s.place.address}`}
                  </p>
                  <p className="text-[15px]">{s.why}</p>

                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <a className="btn btn-sm btn-ghost" href={mapsLink(s.place)} target="_blank" rel="noreferrer">
                      <MapIcon className="size-4" /> Map
                    </a>
                    {s.link && (
                      <a className="btn btn-sm btn-secondary" href={s.link.url} target="_blank" rel="noreferrer">
                        {s.link.label}
                      </a>
                    )}
                    {(s.place.url || s.place.website) && (
                      <a className="btn btn-sm btn-ghost" href={s.place.url ?? s.place.website} target="_blank" rel="noreferrer">
                        {s.place.category === "restaurant" ? "Reserve" : s.place.url ? "Tickets" : "Website"}
                      </a>
                    )}
                    {editable && (
                      <>
                        <button type="button" className="btn btn-sm btn-ghost btn-square" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${s.label} earlier`}>
                          <ArrowUpIcon className="size-4" />
                        </button>
                        <button type="button" className="btn btn-sm btn-ghost btn-square" onClick={() => move(i, 1)} disabled={i === stops.length - 1} aria-label={`Move ${s.label} later`}>
                          <ArrowDownIcon className="size-4" />
                        </button>
                        <button type="button" className="btn btn-sm btn-ghost btn-square" onClick={() => remove(i)} disabled={stops.length < 2} aria-label={`Remove ${s.label}`}>
                          <TrashIcon className="size-4" />
                        </button>
                        <label className="ml-auto flex items-center gap-1 text-sm">
                          <span className="text-base-content/60">Spent $</span>
                          <input
                            className="input input-sm w-20"
                            inputMode="numeric"
                            aria-label={`Actual spend at ${s.place.name}`}
                            value={s.actualCost ?? ""}
                            onChange={(e) => setActual(i, e.target.value.replace(/\D/g, ""))}
                          />
                        </label>
                      </>
                    )}
                  </div>

                  {s.alternatives.length > 0 && (
                    <details className="collapse collapse-arrow mt-1 bg-base-200">
                      <summary className="collapse-title min-h-0 py-2 text-sm font-medium">
                        <ArrowsRightLeftIcon className="mr-1 inline size-4" /> Plan B options
                      </summary>
                      <div className="collapse-content">
                        <ul className="space-y-2">
                          {s.alternatives.map((a) => (
                            <li key={a.id} className="flex items-center justify-between gap-2 text-sm">
                              <span className="min-w-0">
                                <span className="font-medium">{a.name}</span>
                                <span className="text-base-content/60"> · {a.kind} · {estimateCost(a) === 0 ? "Free" : `~$${estimateCost(a)}`}</span>
                              </span>
                              {editable && (
                                <button type="button" className="btn btn-xs btn-outline shrink-0" onClick={() => swap(i, a)}>
                                  Swap in
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </details>
                  )}
                </div>
              </div>
            </div>
          </motion.li>
        );
      })}
    </ol>
  );
}

export function BudgetMeter({ itinerary }: { itinerary: Itinerary }) {
  const est = itinerary.stops.reduce((n, s) => n + s.estCost, 0);
  const actualStops = itinerary.stops.filter((s) => s.actualCost != null);
  const actual = actualStops.reduce((n, s) => n + (s.actualCost ?? 0), 0);
  const budget = itinerary.request.budget;
  const pct = Math.min(100, Math.round((est / Math.max(budget, 1)) * 100));
  const over = est > budget;
  return (
    <div className="rounded-box bg-base-100 p-4 shadow-sm">
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-medium">Estimated spend</span>
        <span className="text-lg font-bold tabular-nums">
          ${est} <span className="text-sm font-normal text-base-content/60">of ${budget}</span>
        </span>
      </div>
      <progress className={`progress mt-2 w-full ${over ? "progress-warning" : "progress-primary"}`} value={pct} max={100} aria-label={`${pct}% of budget`} />
      {over && <p className="mt-1 text-sm text-warning">About ${est - budget} over. Try "Make it cheaper".</p>}
      {actualStops.length > 0 && (
        <p className="mt-1 text-sm text-base-content/70">
          Actual so far: <strong>${actual}</strong>
        </p>
      )}
    </div>
  );
}
