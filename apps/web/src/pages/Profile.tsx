import { TrashIcon } from "@heroicons/react/24/outline";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Chip } from "../components/Chip";
import { LocationInput } from "../components/LocationInput";
import { ThemeToggle } from "../components/ThemeToggle";
import { Avatar, displayName, GoogleMark, useAuth } from "../components/Auth";
import { signInWithGoogle, signOut } from "../lib/supabase";
import { useToast } from "../components/Toast";
import { STAGES, VIBES } from "../lib/plans";
import { KEYS, uid, useStored } from "../lib/storage";
import type { Occasion, Profile as P } from "../lib/types";

const EMPTY: P = { name: "", partnerName: "", partnerInterests: "", dietary: "", stage: "dating", defaultBudget: 120, vibes: ["romantic"] };

/** Next date an occasion falls on, and how many days away it is. */
export function nextOccurrence(o: Occasion, from = new Date()): { date: Date; days: number } {
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  let d: Date;
  if (o.kind === "monthly") {
    const firstSat = (y: number, m: number) => {
      const x = new Date(y, m, 1);
      x.setDate(1 + ((6 - x.getDay() + 7) % 7));
      return x;
    };
    d = firstSat(today.getFullYear(), today.getMonth());
    if (d < today) d = firstSat(today.getFullYear(), today.getMonth() + 1);
  } else {
    const [m, day] = o.date.split("-").map(Number);
    d = new Date(today.getFullYear(), m - 1, day);
    if (d < today) d = new Date(today.getFullYear() + 1, m - 1, day);
  }
  return { date: d, days: Math.round((d.getTime() - today.getTime()) / 86400000) };
}

export default function Profile() {
  const toast = useToast();
  const { account, configured, ready } = useAuth();
  const [stored, setStored] = useStored<P | null>(KEYS.profile, null);
  const [p, setP] = useState<P>(stored ?? EMPTY);
  const [occasions, setOccasions] = useStored<Occasion[]>(KEYS.occasions, []);
  const [occ, setOcc] = useState<Occasion>({ id: "", label: "", date: "", kind: "anniversary" });

  const set = <K extends keyof P>(k: K, v: P[K]) => setP((x) => ({ ...x, [k]: v }));
  // Fill in the first name from the Google account if it's still blank.
  const accountFirstName = displayName(account).split(" ")[0];
  useEffect(() => {
    if (accountFirstName) setP((x) => (x.name ? x : { ...x, name: accountFirstName }));
  }, [accountFirstName]);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setStored(p);
    toast("Saved. Your next plan will use this.");
  };

  const addOccasion = (e: React.FormEvent) => {
    e.preventDefault();
    if (occ.kind !== "monthly" && !occ.date) return;
    const label = occ.label || (occ.kind === "monthly" ? "Monthly date night" : occ.kind === "anniversary" ? "Our anniversary" : "Birthday");
    setOccasions((list) => [...list, { ...occ, id: uid("o-"), label, date: occ.kind === "monthly" ? "monthly" : occ.date.slice(5) }]);
    setOcc({ id: "", label: "", date: "", kind: "anniversary" });
  };

  const sorted = [...occasions].sort((a, b) => nextOccurrence(a).days - nextOccurrence(b).days);

  return (
    <div className="mx-auto max-w-2xl space-y-10 px-4 py-6">
      <div className="flex items-center justify-between">
        <h1 className="text-4xl sm:text-5xl">Profile</h1>
        <ThemeToggle />
      </div>

      <section aria-labelledby="acct-h" className="rounded-box bg-base-100 p-5 shadow-sm">
          <h2 id="acct-h" className="font-sans text-lg font-semibold">Account</h2>
          {account ? (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Avatar user={account} size={44} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{displayName(account)}</p>
                <p className="truncate text-sm text-base-content/60">{account.email}</p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={async () => {
                  await signOut();
                  toast("Signed out.", "info");
                }}
              >
                Sign out
              </button>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-base-content/70">
                {ready || !configured ? "Sign in with Google to post reviews under your name." : "Checking your sign-in…"}
              </p>
              {configured ? (
                <button
                  type="button"
                  className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#747775] bg-white px-4 text-sm font-medium text-[#1f1f1f] hover:shadow-md"
                  onClick={() => signInWithGoogle("/profile").catch((e) => toast((e as Error).message, "error"))}
                >
                  <GoogleMark className="size-4" /> Continue with Google
                </button>
              ) : (
                <Link to="/login?next=%2Fprofile" className="btn btn-sm btn-outline rounded-full">
                  Sign in
                </Link>
              )}
            </div>
          )}
        </section>

      <section aria-labelledby="occ-h" className="space-y-3">
        <h2 id="occ-h" className="text-2xl">Never miss a date</h2>
        <p className="text-sm text-base-content/70">Save anniversaries, birthdays or a monthly date night. We'll flag them a week ahead with a plan ready to go.</p>
        {sorted.length > 0 && (
          <ul className="space-y-2">
            {sorted.map((o) => {
              const n = nextOccurrence(o);
              const soon = n.days <= 7;
              return (
                <li key={o.id} className={`flex items-center gap-3 rounded-box p-4 shadow-sm ${soon ? "bg-gd-gradient-soft text-cream" : "bg-base-100"}`}>
                  <div className="flex-1">
                    <p className="font-semibold">{o.label}</p>
                    <p className="text-sm opacity-80">
                      {n.date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} ·{" "}
                      {n.days === 0 ? "today" : n.days === 1 ? "tomorrow" : `in ${n.days} days`}
                    </p>
                  </div>
                  {soon && (
                    <Link to={`/plan?idea=${o.kind === "anniversary" ? "anniversary-splurge" : "date-night-parents"}`} className="btn btn-sm border-0 bg-cream text-deep-date">
                      Plan it
                    </Link>
                  )}
                  <button type="button" className="btn btn-ghost btn-square btn-sm" aria-label={`Remove ${o.label}`} onClick={() => setOccasions((l) => l.filter((x) => x.id !== o.id))}>
                    <TrashIcon className="size-5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <form onSubmit={addOccasion} className="flex flex-wrap items-end gap-2 rounded-box bg-base-100 p-4 shadow-sm">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Type</span>
            <select className="select" value={occ.kind} onChange={(e) => setOcc({ ...occ, kind: e.target.value as Occasion["kind"] })}>
              <option value="anniversary">Anniversary</option>
              <option value="birthday">Birthday</option>
              <option value="monthly">Monthly date night</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="block flex-1">
            <span className="mb-1 block text-sm font-medium">Name (optional)</span>
            <input className="input w-full" value={occ.label} onChange={(e) => setOcc({ ...occ, label: e.target.value })} placeholder="Jess's birthday" />
          </label>
          {occ.kind !== "monthly" && (
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Date</span>
              <input type="date" className="input" value={occ.date} onChange={(e) => setOcc({ ...occ, date: e.target.value })} required />
            </label>
          )}
          <button className="btn btn-secondary">Add</button>
        </form>
      </section>

      <form onSubmit={save} className="space-y-5" aria-labelledby="you-h">
        <h2 id="you-h" className="text-2xl">You two</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Your first name</span>
            <input className="input w-full" value={p.name} onChange={(e) => set("name", e.target.value)} autoComplete="given-name" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Their name</span>
            <input className="input w-full" value={p.partnerName} onChange={(e) => set("partnerName", e.target.value)} />
          </label>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Relationship stage</legend>
          <div className="flex flex-wrap gap-2">
            {STAGES.map((s) => (
              <Chip key={s.id} selected={p.stage === s.id} onClick={() => set("stage", s.id)} icon={<span aria-hidden="true">{s.emoji}</span>}>
                {s.label}
              </Chip>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Favorite vibes</legend>
          <div className="flex flex-wrap gap-2">
            {VIBES.map((v) => (
              <Chip key={v.id} selected={p.vibes.includes(v.id)} onClick={() => set("vibes", p.vibes.includes(v.id) ? p.vibes.filter((x) => x !== v.id) : [...p.vibes, v.id])}>
                {v.emoji} {v.label}
              </Chip>
            ))}
          </div>
        </fieldset>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">What they love</span>
          <textarea className="textarea w-full" rows={2} value={p.partnerInterests} onChange={(e) => set("partnerInterests", e.target.value)} placeholder="Italian food, the ocean, live music, pottery" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Dietary needs</span>
          <input className="input w-full" value={p.dietary} onChange={(e) => set("dietary", e.target.value)} placeholder="Vegetarian, no shellfish…" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Usual budget for two: ${p.defaultBudget}</span>
          <input type="range" className="range range-primary w-full" min={0} max={500} step={10} value={p.defaultBudget} onChange={(e) => set("defaultBudget", Number(e.target.value))} />
        </label>
        <LocationInput value={p.home} onChange={(h) => set("home", h)} label="Home city" />
        <button className="btn btn-primary">Save profile</button>
      </form>

      <section className="rounded-box bg-base-100 p-5 text-sm text-base-content/70 shadow-sm">
        <h2 className="font-sans text-base font-semibold text-base-content">Your data</h2>
        <p className="mt-1">Plans, favorites and your profile are stored on this device. When you use the AI planner, your date details (city, budget and notes) are sent to our AI provider to build the plan.</p>
        <button
          type="button"
          className="btn btn-ghost btn-sm mt-2 text-error"
          onClick={() => {
            if (!confirm("Clear all Great Date data on this device?")) return;
            Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
            location.reload();
          }}
        >
          Clear everything
        </button>
      </section>
    </div>
  );
}
