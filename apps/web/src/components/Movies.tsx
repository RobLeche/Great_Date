import { CalendarDaysIcon, FilmIcon, PlayIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchMovie, fetchMovies, type Movie, type MovieDetails, type MovieList } from "../lib/api";
import { localDate } from "../lib/plans";
import type { MovieRef } from "../lib/types";
import { firstDateNote, GENRES, MOODS } from "../data/movies";
import { Chip } from "./Chip";

const LISTS: { id: MovieList; label: string; blurb: string }[] = [
  { id: "now_playing", label: "In theaters now", blurb: "Dinner and a movie, planned around what's actually showing." },
  { id: "upcoming", label: "Coming soon", blurb: "Lock in a date for opening weekend." },
  { id: "streaming", label: "Stay in", blurb: "New on streaming, for a night on the couch." },
];

function fmtDate(d: string) {
  return d ? new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "";
}

/** The Friday on or after a date (or today if it's already passed). */
function openingFriday(release: string) {
  const d = new Date(`${(release > localDate() ? release : localDate())}T12:00:00`);
  while (d.getDay() !== 5 && d.getDay() !== 6) d.setDate(d.getDate() + 1);
  return localDate(d);
}

export function MoviesSection() {
  const [list, setList] = useState<MovieList>("now_playing");
  const [mood, setMood] = useState<string | null>(null);
  const [data, setData] = useState<Record<string, { configured: boolean; movies: Movie[] }>>({});
  const [open, setOpen] = useState<Movie | null>(null);

  useEffect(() => {
    if (data[list]) return;
    fetchMovies(list).then((d) => setData((x) => ({ ...x, [list]: d })));
  }, [list, data]);

  const current = data[list];
  const movies = useMemo(() => {
    const m = MOODS.find((x) => x.id === mood);
    return (current?.movies ?? []).filter((mv) => !m || mv.genreIds.some((g) => m.genres.includes(g)));
  }, [current, mood]);

  return (
    <section aria-labelledby="movies-h" className="space-y-4">
      <div>
        <h2 id="movies-h" className="flex items-center gap-2 text-3xl sm:text-4xl">
          <FilmIcon className="size-8 text-caramel" /> Movie night
        </h2>
        <p className="mt-1 text-base-content/70">{LISTS.find((l) => l.id === list)?.blurb}</p>
      </div>

      <div role="tablist" aria-label="Movie lists" className="tabs tabs-box w-fit">
        {LISTS.map((l) => (
          <button key={l.id} role="tab" type="button" aria-selected={list === l.id} className={`tab ${list === l.id ? "tab-active" : ""}`} onClick={() => setList(l.id)}>
            {l.label}
          </button>
        ))}
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="Mood">
        <Chip selected={mood === null} onClick={() => setMood(null)}>All moods</Chip>
        {MOODS.map((m) => (
          <Chip key={m.id} selected={mood === m.id} onClick={() => setMood(mood === m.id ? null : m.id)} icon={<span aria-hidden="true">{m.emoji}</span>}>
            {m.label}
          </Chip>
        ))}
      </div>

      {!current && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="skeleton aspect-[2/3] w-full" />
          ))}
        </div>
      )}

      {current && !current.configured && (
        <div className="rounded-box bg-base-100 p-6 shadow-sm">
          <p className="font-display text-2xl">Movies are coming soon</p>
          <p className="mt-1 text-sm text-base-content/70">
            Site owner: add <code className="rounded bg-base-200 px-1">TMDB_API_KEY</code> in Netlify to turn this on.
          </p>
        </div>
      )}

      {current?.configured && movies.length === 0 && (
        <p className="rounded-box bg-base-100 p-6 text-center shadow-sm">Nothing in that mood right now. Try another one.</p>
      )}

      {current?.configured && movies.length > 0 && (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {movies.map((m, i) => (
            <motion.li
              key={m.id}
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: Math.min(i, 12) * 0.03 }}
            >
              <button type="button" onClick={() => setOpen(m)} className="group block w-full text-left">
                <div className="relative overflow-hidden rounded-box bg-base-300 shadow-sm transition-shadow group-hover:shadow-candle">
                  {m.poster ? (
                    <img src={m.poster} alt="" loading="lazy" className="aspect-[2/3] w-full object-cover" />
                  ) : (
                    <div className="bg-gd-gradient-soft grid aspect-[2/3] place-items-center p-3 text-center font-display text-lg text-cream">{m.title}</div>
                  )}
                  {m.rating > 0 && (
                    <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-xs font-semibold text-white">★ {m.rating.toFixed(1)}</span>
                  )}
                  {list === "upcoming" && (
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-2 pt-6 text-xs font-semibold text-white">
                      Opens {fmtDate(m.releaseDate)}
                    </span>
                  )}
                </div>
                <p className="mt-2 line-clamp-2 font-semibold leading-tight">{m.title}</p>
                <p className="text-xs text-base-content/60">
                  {m.genreIds.slice(0, 2).map((g) => GENRES[g]).filter(Boolean).join(" · ")}
                </p>
              </button>
            </motion.li>
          ))}
        </ul>
      )}

      {current?.configured && (
        <p className="text-xs text-base-content/50">
          Movie data from <a className="link" href="https://www.themoviedb.org" target="_blank" rel="noreferrer">TMDB</a>
          {list === "streaming" && (
            <>
              {" "}· Streaming availability by <a className="link" href="https://www.justwatch.com" target="_blank" rel="noreferrer">JustWatch</a>
            </>
          )}
          . This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      )}

      <MovieSheet movie={open} list={list} onClose={() => setOpen(null)} />
    </section>
  );
}

function MovieSheet({ movie, list, onClose }: { movie: Movie | null; list: MovieList; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const navigate = useNavigate();
  const [details, setDetails] = useState<MovieDetails | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (movie) {
      if (!d.open) d.showModal();
      setDetails(null);
      setPlaying(false);
      fetchMovie(movie.id).then(setDetails);
    } else if (d.open) d.close();
  }, [movie]);

  if (!movie) return <dialog ref={ref} className="modal" />;
  const m = details ?? movie;
  const note = firstDateNote(m.genreIds, details?.certification);
  const inTheaters = list === "now_playing" || (list === "upcoming" && !!m.releaseDate);

  const plan = () => {
    const movieRef: MovieRef = { id: m.id, title: m.title, runtime: details?.runtime ?? undefined, poster: m.poster };
    const date = list === "upcoming" ? openingFriday(m.releaseDate) : undefined;
    onClose();
    navigate("/plan", { state: { movie: movieRef, date } });
  };

  return (
    <dialog ref={ref} className="modal modal-bottom sm:modal-middle" onClose={onClose} aria-labelledby="movie-title">
      <div className="modal-box max-h-[92vh] p-0 sm:max-w-2xl">
        <div className="relative">
          {playing && details?.trailerKey ? (
            <iframe
              className="aspect-video w-full"
              src={`https://www.youtube-nocookie.com/embed/${details.trailerKey}?autoplay=1&rel=0`}
              title={`${m.title} trailer`}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          ) : m.backdrop ? (
            <img src={m.backdrop} alt="" className="aspect-video w-full object-cover" />
          ) : (
            <div className="bg-gd-gradient-soft aspect-video w-full" />
          )}
          <button type="button" className="btn btn-circle btn-sm absolute right-3 top-3 border-0 bg-black/50 text-white" onClick={onClose} aria-label="Close">
            <XMarkIcon className="size-5" />
          </button>
          {!playing && details?.trailerKey && (
            <button type="button" className="btn absolute bottom-3 left-3 border-0 bg-black/60 text-white" onClick={() => setPlaying(true)}>
              <PlayIcon className="size-5" /> Watch trailer
            </button>
          )}
        </div>

        <div className="space-y-4 p-5">
          <div className="flex gap-4">
            {m.poster && <img src={m.poster} alt="" className="-mt-16 hidden w-24 rounded-lg shadow-lg sm:block" />}
            <div>
              <h2 id="movie-title" className="text-3xl leading-tight">{m.title}</h2>
              <p className="mt-1 text-sm text-base-content/70">
                {[
                  m.releaseDate?.slice(0, 4),
                  details?.certification,
                  details?.runtime ? `${Math.floor(details.runtime / 60)}h ${details.runtime % 60}m` : null,
                  m.rating > 0 ? `★ ${m.rating.toFixed(1)} (${m.voteCount.toLocaleString()})` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <div className="mt-2 flex flex-wrap gap-1">
                {(details?.genres ?? m.genreIds.map((g) => GENRES[g]).filter(Boolean)).map((g) => (
                  <span key={g} className="badge badge-ghost badge-sm">{g}</span>
                ))}
              </div>
            </div>
          </div>

          {details?.tagline && <p className="font-display text-lg italic text-caramel">“{details.tagline}”</p>}
          <p className="text-[15px] leading-relaxed">{m.overview || "No description yet."}</p>
          {note && <div className="alert alert-info text-sm">{note}</div>}

          {list === "upcoming" && m.releaseDate && (
            <p className="flex items-center gap-2 text-sm font-medium">
              <CalendarDaysIcon className="size-5 text-caramel" /> Opens in theaters {fmtDate(m.releaseDate)}
            </p>
          )}

          {details?.watch && (details.watch.stream.length > 0 || details.watch.rent.length > 0) && (
            <div>
              <p className="mb-2 text-sm font-semibold">{details.watch.stream.length ? "Streaming on" : "Rent it on"}</p>
              <div className="flex flex-wrap items-center gap-2">
                {(details.watch.stream.length ? details.watch.stream : details.watch.rent).map((p) => (
                  <a key={p.name} href={details.watch!.link} target="_blank" rel="noreferrer" title={p.name}>
                    <img src={p.logo} alt={p.name} className="size-10 rounded-lg" loading="lazy" />
                  </a>
                ))}
              </div>
              <p className="mt-1 text-xs text-base-content/50">Availability by JustWatch</p>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            {inTheaters && (
              <button type="button" className="btn btn-primary shimmer" onClick={plan}>
                {list === "upcoming" ? "Plan opening weekend" : "Plan dinner + this movie"}
              </button>
            )}
            {list === "now_playing" && (
              <a className="btn btn-outline" href={`https://www.fandango.com/search?q=${encodeURIComponent(m.title)}`} target="_blank" rel="noreferrer">
                Showtimes
              </a>
            )}
            <a className="btn btn-ghost" href={`https://www.themoviedb.org/movie/${m.id}`} target="_blank" rel="noreferrer">
              More on TMDB
            </a>
          </div>
        </div>
      </div>
      <form method="dialog" className="modal-backdrop">
        <button aria-label="Close">close</button>
      </form>
    </dialog>
  );
}
