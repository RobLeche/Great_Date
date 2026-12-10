import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DateMark } from "../components/Logo";
import { Timeline } from "../components/Timeline";
import { decodePlan } from "../lib/share";
import { downloadICS } from "../lib/share";
import type { Itinerary } from "../lib/types";
import { PlanHeader } from "./Itinerary";

export default function Shared() {
  const [it, setIt] = useState<Itinerary | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    const code = location.hash.slice(1);
    if (!code) return setErr(true);
    decodePlan(code).then(setIt).catch(() => setErr(true));
  }, []);

  if (err)
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <DateMark size={64} className="mx-auto" />
        <h1 className="mt-4 text-4xl">This link looks incomplete</h1>
        <p className="mt-2 text-base-content/70">Ask for the link again, or plan your own night.</p>
        <Link to="/plan" className="btn btn-primary mt-6">Plan a date</Link>
      </div>
    );
  if (!it) return <div className="grid min-h-[50vh] place-items-center"><span className="loading loading-dots loading-lg" /></div>;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
      <p className="text-center text-sm text-base-content/70">Someone planned a night for you 💛</p>
      <PlanHeader it={it} />
      <button type="button" className="btn btn-primary" onClick={() => downloadICS(it)}>Add to my calendar</button>
      <Timeline itinerary={it} />
      <div className="rounded-box bg-base-100 p-6 text-center shadow-sm">
        <p className="font-display text-2xl">Want a night like this?</p>
        <Link to="/plan" className="btn btn-primary mt-4">Plan My Date</Link>
      </div>
    </div>
  );
}
