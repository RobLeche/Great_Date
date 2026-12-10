import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { DateMark } from "../components/Logo";
import { SEED_REVIEWS } from "../data/seed";
import { DATE_IDEAS } from "../data/ideas";

const fade = (i: number) => ({
  initial: { opacity: 0, y: 16, filter: "blur(8px)" },
  animate: { opacity: 1, y: 0, filter: "blur(0px)" },
  transition: { duration: 0.5, delay: 0.1 + i * 0.12 },
});

export default function Home() {
  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="bg-gd-gradient-soft absolute inset-0" aria-hidden="true" />
        <div className="absolute -left-24 top-10 size-96 rounded-full bg-coral/35 blur-3xl motion-safe:animate-pulse" aria-hidden="true" />
        <div className="absolute -right-24 -bottom-24 size-[28rem] rounded-full bg-honey/30 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-14 text-cream sm:pt-20">
          <motion.div {...fade(0)} className="mb-6 inline-flex items-center gap-2 rounded-full bg-black/20 px-3 py-1 text-sm backdrop-blur">
            <DateMark size={20} /> Free · Plans in under a minute
          </motion.div>
          <motion.h1 {...fade(1)} className="max-w-3xl text-5xl leading-[1.05] sm:text-7xl">
            Tonight, handled.
          </motion.h1>
          <motion.p {...fade(2)} className="mt-5 max-w-xl text-lg text-cream/90 sm:text-xl">
            Tell us the vibe, the budget and where you are in your relationship. Get a complete night, step by step, from places real couples
            actually like.
          </motion.p>
          <motion.div {...fade(3)} className="mt-8 flex flex-wrap gap-3">
            <Link to="/plan" className="btn btn-lg shimmer border-0 bg-wine text-white shadow-candle hover:bg-wine">
              Plan My Date
            </Link>
            <Link to="/ideas" className="btn btn-lg btn-ghost text-cream hover:bg-white/10">
              Browse date ideas
            </Link>
          </motion.div>
          <motion.p {...fade(4)} className="mt-6 text-sm text-cream/80">
            One plan. Tonight. Done.
          </motion.p>
        </div>
      </section>

      {/* Pain → plan */}
      <section className="mx-auto grid max-w-6xl gap-4 px-4 py-14 md:grid-cols-2">
        <div className="card bg-base-100 shadow-sm">
          <div className="card-body">
            <p className="text-xs font-medium uppercase tracking-wider text-caramel">Married, kids, sitter booked</p>
            <h2 className="text-3xl">She doesn't need a fancier dinner. She needs you to have a plan.</h2>
            <p className="text-base-content/80">
              Skip the seventeen tabs and the "what do you want to do?" standoff. Get dinner, a walk and dessert lined up in minutes, close to home and back
              before the sitter leaves.
            </p>
          </div>
        </div>
        <div className="card bg-base-100 shadow-sm">
          <div className="card-body">
            <p className="text-xs font-medium uppercase tracking-wider text-caramel">Hinge date Thursday</p>
            <h2 className="text-3xl">Stop taking every first date to the same bar.</h2>
            <p className="text-base-content/80">
              Turn on <strong>First Date Safe</strong> for public, quiet-enough-to-talk spots with an easy exit, plus a "if it's going well" stop that makes
              it look like you listened.
            </p>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 pb-14">
        <h2 className="text-center text-4xl">How it works</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            ["1", "Tell us about the night", "Relationship stage, vibe, budget, time and city. Four quick taps."],
            ["2", "Get the whole plan", "2–4 timed stops with travel time, costs, sunset and weather, and a Plan B for each."],
            ["3", "Show up and enjoy it", "Add it to your calendar, share it (or keep it a surprise) and swap anything you like."],
          ].map(([n, t, d], i) => (
            <motion.li
              key={n}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.08 }}
              className="card bg-base-100 shadow-sm"
            >
              <div className="card-body">
                <span className="bg-gd-gradient-soft grid size-10 place-items-center rounded-full font-bold text-white">{n}</span>
                <h3 className="font-sans text-xl font-semibold">{t}</h3>
                <p className="text-base-content/80">{d}</p>
              </div>
            </motion.li>
          ))}
        </ol>
      </section>

      {/* Marquee */}
      <section className="overflow-hidden border-y border-base-300/60 bg-base-100 py-8" aria-labelledby="voices">
        <h2 id="voices" className="sr-only">What people say</h2>
        <div className="marquee-track flex w-max gap-4 motion-safe:animate-marquee hover:[animation-play-state:paused]">
          {[...SEED_REVIEWS, ...SEED_REVIEWS].map((r, i) => (
            <figure key={i} className="w-80 shrink-0 rounded-box bg-base-200 p-5" aria-hidden={i >= SEED_REVIEWS.length}>
              <blockquote className="font-display text-xl leading-snug">“{r.quote}”</blockquote>
              <figcaption className="mt-2 text-sm text-base-content/60">{r.who}</figcaption>
            </figure>
          ))}
        </div>
        <p className="mt-3 text-center text-xs text-base-content/50">Sample stories. Real reviews appear on each place as couples post them.</p>
      </section>

      {/* Ideas bento */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <div className="flex items-end justify-between">
          <h2 className="text-4xl">Date ideas to steal</h2>
          <Link to="/ideas" className="link link-primary">See all</Link>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {DATE_IDEAS.slice(0, 4).map((idea, i) => (
            <Link
              key={idea.id}
              to={`/plan?idea=${idea.id}`}
              className={`card bg-base-100 shadow-sm transition-shadow hover:shadow-candle ${i === 0 ? "lg:col-span-2" : ""}`}
            >
              <div className="card-body">
                <div className="text-4xl" aria-hidden="true">{idea.emoji}</div>
                <h3 className="font-sans text-xl font-semibold">{idea.title}</h3>
                <p className="text-sm text-base-content/80">{idea.blurb}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {idea.tags.map((t) => (
                    <span key={t} className="badge badge-ghost badge-sm">{t}</span>
                  ))}
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16">
        <div className="bg-gd-gradient-soft rounded-3xl p-10 text-center text-cream">
          <h2 className="text-4xl">You're one minute from a great night.</h2>
          <Link to="/plan" className="btn btn-lg mt-6 border-0 bg-cream text-deep-date hover:bg-cream">
            Plan My Date
          </Link>
        </div>
      </section>
    </div>
  );
}
