import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Chip } from "../components/Chip";
import { LocationInput } from "../components/LocationInput";
import { DateMark } from "../components/Logo";
import { DATE_IDEAS } from "../data/ideas";
import { LOADING_LINES } from "../data/seed";
import { createPlan } from "../lib/api";
import { defaultRequest, localDate, STAGES, usePlans, VIBES } from "../lib/plans";
import { readJSON, useStored, KEYS } from "../lib/storage";
import { currentPosition, resolvePlace } from "../lib/geo";
import type { MovieRef, PlanRequest, Profile } from "../lib/types";

const STEPS = ["Who's it with?", "What's the vibe?", "Budget & time", "Where?"];

export default function Plan() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const incoming = (useLocation().state ?? {}) as { movie?: MovieRef; date?: string };
  const [profile] = useStored<Profile | null>(KEYS.profile, null);
  const { upsert } = usePlans();
  const [req, setReq] = useState<PlanRequest>(() => {
    const base = readJSON<PlanRequest | null>(KEYS.draft, null) ?? defaultRequest(profile);
    const idea = DATE_IDEAS.find((i) => i.id === params.get("idea"));
    if (incoming.movie)
      return { ...base, movie: incoming.movie, date: incoming.date ?? (base.date < localDate() ? localDate() : base.date), startTime: base.startTime > "18:30" ? "18:00" : base.startTime };
    if (!idea) return { ...base, movie: undefined, date: base.date < localDate() ? localDate() : base.date };
    return { ...base, movie: undefined, stage: idea.stage, vibes: idea.vibes, budget: idea.budget, notes: idea.notes, firstDateSafe: !!idea.firstDateSafe, date: base.date < localDate() ? localDate() : base.date };
  });
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(LOADING_LINES[0]);
  const [error, setError] = useState<string>();
  // What's in the location box. Empty means "use my current location"; text gets looked up on submit.
  // A location that came from the device last time starts empty, so it's re-detected instead of reused.
  const [placeText, setPlaceText] = useState(() => (req.location?.fromDevice || !req.location?.lat ? "" : req.location.name));
  const [placeLabel, setPlaceLabel] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(KEYS.draft, JSON.stringify(req));
    } catch {
      /* ignore */
    }
  }, [req]);

  useEffect(() => {
    if (!busy) return;
    let i = 0;
    const t = setInterval(() => setStatus(LOADING_LINES[++i % LOADING_LINES.length]), 2200);
    return () => clearInterval(t);
  }, [busy]);

  const set = <K extends keyof PlanRequest>(k: K, v: PlanRequest[K]) => setReq((r) => ({ ...r, [k]: v }));
  const hasLocation = !!req.location?.name && (req.location.lat !== 0 || req.location.lon !== 0);
  // Step 4 can always submit: an empty box uses the current location, typed text gets looked up.
  const canNext = [true, req.vibes.length > 0, req.budget > 0 && !!req.date && !!req.startTime, true][step];

  const go = (d: 1 | -1) => {
    setDir(d);
    setStep((s) => s + d);
  };

  /** Turn the location box into coordinates: picked suggestion > typed text > device location. */
  const resolveLocation = async () => {
    const text = placeText.trim();
    if (!text) {
      setPlaceLabel("your area");
      setStatus("Finding where you are…");
      return currentPosition(); // throws a friendly message if location access is off
    }
    if (hasLocation && req.location.name === text) return req.location; // picked from the list
    setPlaceLabel(text);
    setStatus(`Finding ${text}…`);
    const hit = await resolvePlace(text);
    if (!hit) throw new Error(`We couldn't find "${text}". Try picking one of the suggestions as you type.`);
    return hit;
  };

  const submit = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const location = await resolveLocation();
      setPlaceLabel(location.name);
      const ready = { ...req, location };
      setReq(ready);
      const it = await createPlan(ready, { history: readJSON<string[]>(KEYS.history, []), onStatus: setStatus });
      upsert(it);
      navigate(`/date/${it.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  if (busy) {
    return (
      <div className="grid min-h-[70vh] place-items-center px-4 text-center" role="status" aria-live="polite">
        <div>
          <DateMark size={96} className="mx-auto animate-breathe" />
          <AnimatePresence mode="wait">
            <motion.p key={status} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="mt-6 font-display text-2xl">
              {status}
            </motion.p>
          </AnimatePresence>
          <p className="mt-2 text-sm text-base-content/60">Building your night in {placeLabel || req.location.name}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <div className="mb-6">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium">
            Step {step + 1} of {STEPS.length}
          </span>
          <span className="text-base-content/60">Under a minute</span>
        </div>
        <progress className="progress progress-primary mt-2 w-full" value={step + 1} max={STEPS.length} aria-label={`Step ${step + 1} of ${STEPS.length}`} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!canNext) return;
          if (step < STEPS.length - 1) go(1);
          else submit();
        }}
      >
        <AnimatePresence mode="wait" custom={dir}>
          <motion.section
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: dir * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -24 }}
            transition={{ duration: 0.25 }}
            aria-labelledby="step-title"
          >
            <h1 id="step-title" className="mb-6 text-4xl sm:text-5xl">
              {STEPS[step]}
            </h1>

            {step === 0 && (
              <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-labelledby="step-title">
                {STAGES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    role="radio"
                    aria-checked={req.stage === s.id}
                    onClick={() => {
                      setReq((r) => ({ ...r, stage: s.id, firstDateSafe: s.id === "first-date" ? true : r.firstDateSafe && s.id === r.stage }));
                      setDir(1);
                      setStep(1);
                    }}
                    className={`flex min-h-20 items-center gap-4 rounded-box border-2 p-4 text-left transition-all ${
                      req.stage === s.id ? "border-primary bg-primary/5 shadow-candle" : "border-base-300 bg-base-100 hover:border-caramel"
                    }`}
                  >
                    <span className="text-3xl" aria-hidden="true">{s.emoji}</span>
                    <span>
                      <span className="block text-lg font-semibold">{s.label}</span>
                      <span className="text-sm text-base-content/70">{s.hint}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}

            {step === 1 && (
              <div className="space-y-6">
                {req.movie && (
                  <div className="flex items-center gap-3 rounded-box border border-caramel/40 bg-base-100 p-3">
                    {req.movie.poster && <img src={req.movie.poster} alt="" className="h-16 rounded" />}
                    <div className="flex-1">
                      <p className="text-xs font-medium uppercase tracking-wider text-caramel">Dinner + a movie</p>
                      <p className="font-semibold">{req.movie.title}</p>
                    </div>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => set("movie", undefined)} aria-label={`Remove ${req.movie.title}`}>
                      Remove
                    </button>
                  </div>
                )}
                <div>
                  <p className="mb-3 text-sm text-base-content/70">Pick up to two.</p>
                  <div className="flex flex-wrap gap-2">
                    {VIBES.map((v) => (
                      <Chip
                        key={v.id}
                        selected={req.vibes.includes(v.id)}
                        icon={<span aria-hidden="true">{v.emoji}</span>}
                        onClick={() =>
                          set("vibes", req.vibes.includes(v.id) ? req.vibes.filter((x) => x !== v.id) : [...req.vibes, v.id].slice(-2))
                        }
                      >
                        {v.label}
                      </Chip>
                    ))}
                  </div>
                </div>
                <label className="flex cursor-pointer items-start gap-4 rounded-box border border-base-300 bg-base-100 p-4">
                  <input type="checkbox" className="toggle toggle-primary mt-1" checked={req.firstDateSafe} onChange={(e) => set("firstDateSafe", e.target.checked)} />
                  <span>
                    <span className="block font-semibold">First Date Safe</span>
                    <span className="text-sm text-base-content/70">Public, quiet enough to talk, easy exit, under 2 hours.</span>
                  </span>
                </label>
                <label className="block">
                  <span className="mb-1 block font-medium">Anything they love? (optional)</span>
                  <textarea
                    className="textarea textarea-lg w-full"
                    rows={2}
                    placeholder="e.g. she loves Italian and the ocean · he's into art · no seafood"
                    value={req.notes ?? ""}
                    onChange={(e) => set("notes", e.target.value)}
                  />
                </label>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-6">
                <div>
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="budget" className="font-medium">Budget for two</label>
                    <span className="text-3xl font-bold tabular-nums">${req.budget}</span>
                  </div>
                  <input id="budget" type="range" min={0} max={500} step={10} value={req.budget} onChange={(e) => set("budget", Number(e.target.value))} className="range range-primary mt-3 w-full" />
                  <div className="mt-3 flex flex-wrap gap-2">
                    {[0, 50, 100, 150, 250].map((b) => (
                      <Chip key={b} selected={req.budget === b} onClick={() => set("budget", b)}>
                        {b === 0 ? "Free" : `$${b}`}
                      </Chip>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="mb-1 block font-medium">Date</span>
                    <input type="date" className="input input-lg w-full" min={localDate()} value={req.date} onChange={(e) => set("date", e.target.value)} required />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-medium">Start time</span>
                    <input type="time" className="input input-lg w-full" value={req.startTime} onChange={(e) => set("startTime", e.target.value)} required />
                  </label>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-3">
                <LocationInput
                  value={hasLocation ? req.location : undefined}
                  onChange={(p) => set("location", p)}
                  onTyping={setPlaceText}
                  resolveOnEnter={false}
                  emptyForDevice
                  label="Your city, or where you're traveling"
                  placeholder="City or neighborhood"
                />
                <p className="text-sm text-base-content/60">
                  {placeText.trim()
                    ? "On vacation? Put the city you'll be in. We'll plan with spots there."
                    : "Leave it empty and we'll use your current location (your browser will ask first)."}
                </p>
              </div>
            )}
          </motion.section>
        </AnimatePresence>

        {error && (
          <div className="alert alert-error mt-6" role="alert">
            {error}
          </div>
        )}

        {step > 0 && (
        <div className="safe-bottom fixed inset-x-0 bottom-16 z-30 border-t border-base-300/60 bg-base-100/95 p-3 backdrop-blur md:static md:mt-10 md:border-0 md:bg-transparent md:p-0">
          <div className="mx-auto flex max-w-2xl gap-3">
            {step > 0 && (
              <button type="button" className="btn btn-lg btn-ghost" onClick={() => go(-1)}>
                <ArrowLeftIcon className="size-5" /> Back
              </button>
            )}
            {step > 0 && (
              <button type="submit" className={`btn btn-lg btn-primary flex-1 ${step === STEPS.length - 1 ? "shimmer" : ""}`} disabled={!canNext}>
                {step === STEPS.length - 1 ? "Plan My Date" : "Next"}
              </button>
            )}
          </div>
        </div>
        )}
      </form>
    </div>
  );
}
