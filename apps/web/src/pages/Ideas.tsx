import { Link } from "react-router-dom";
import { DATE_IDEAS } from "../data/ideas";
import { STAGES } from "../lib/plans";

export default function Ideas() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="text-4xl sm:text-5xl">Date ideas</h1>
      <p className="mt-1 text-base-content/70">Pick one and we'll build it around real places near you.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {DATE_IDEAS.map((idea) => (
          <article key={idea.id} className="card bg-base-100 shadow-sm transition-shadow hover:shadow-candle">
            <div className="card-body">
              <div className="flex items-center justify-between">
                <span className="text-4xl" aria-hidden="true">{idea.emoji}</span>
                <span className="badge badge-outline">{idea.budget === 0 ? "Free" : `~$${idea.budget}`}</span>
              </div>
              <h2 className="font-sans text-xl font-semibold">{idea.title}</h2>
              <p className="text-base-content/80">{idea.blurb}</p>
              <div className="flex flex-wrap gap-1">
                <span className="badge badge-ghost badge-sm">{STAGES.find((s) => s.id === idea.stage)?.label}</span>
                {idea.tags.map((t) => (
                  <span key={t} className="badge badge-ghost badge-sm">{t}</span>
                ))}
              </div>
              <div className="card-actions mt-2">
                <Link to={`/plan?idea=${idea.id}`} className="btn btn-primary btn-sm">Plan this date</Link>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
