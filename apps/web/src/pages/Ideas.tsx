import { Link, useSearchParams } from "react-router-dom";
import { MoviesSection } from "../components/Movies";
import { DATE_IDEAS } from "../data/ideas";
import { STAGES } from "../lib/plans";

export default function Ideas() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "movies" ? "movies" : "ideas";
  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="text-4xl sm:text-5xl">Date ideas</h1>
      <p className="mt-1 text-base-content/70">Pick one and we'll build it around real places near you.</p>
      <div role="tablist" aria-label="Ideas" className="mt-5 flex gap-2">
        <button type="button" role="tab" aria-selected={tab === "ideas"} className={`btn btn-sm ${tab === "ideas" ? "btn-primary" : "btn-ghost"}`} onClick={() => setParams({})}>
          💡 Date ideas
        </button>
        <button type="button" role="tab" aria-selected={tab === "movies"} className={`btn btn-sm ${tab === "movies" ? "btn-primary" : "btn-ghost"}`} onClick={() => setParams({ tab: "movies" })}>
          🎬 Movie night
        </button>
      </div>
      {tab === "movies" ? (
        <div className="mt-6">
          <MoviesSection />
        </div>
      ) : (
      <>
      <Link to="/ideas?tab=movies" className="bg-gd-gradient-soft mt-6 flex items-center justify-between gap-4 rounded-box p-5 text-cream shadow-candle">
        <span>
          <span className="block font-display text-2xl">Dinner and a movie, upgraded</span>
          <span className="text-sm opacity-90">See what's in theaters, watch trailers, and we'll plan dinner around the showtime.</span>
        </span>
        <span className="text-4xl" aria-hidden="true">🍿</span>
      </Link>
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
      </>
      )}
    </div>
  );
}
