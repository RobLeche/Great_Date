import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Chip } from "../components/Chip";
import { LocationInput } from "../components/LocationInput";
import { PlaceSheet } from "../components/PlaceSheet";
import { VenueCard } from "../components/VenueCard";
import { fetchEvents, fetchMovies, type Movie } from "../lib/api";
import { formatKm } from "../lib/geo";
import { CATEGORY_LABEL, estimateCost } from "../lib/overpass";
import { dateSpotScore, isDateSpot, loadPlaces } from "../lib/places";
import { localDate } from "../lib/plans";
import { useStored, KEYS } from "../lib/storage";
import type { GeoPoint, Place, PlaceCategory, Profile } from "../lib/types";

type Tab = "all" | PlaceCategory | "movies";
const TABS: Tab[] = ["all", "scenic", "restaurant", "bar", "dessert", "culture", "activity", "event", "movies"];

export default function Explore() {
  const [profile] = useStored<Profile | null>(KEYS.profile, null);
  const [loc, setLoc] = useStored<GeoPoint | null>("gd-explore-loc", profile?.home ?? null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [provider, setProvider] = useState<string | null>(null);
  const [events, setEvents] = useState<{ configured: boolean; events: Place[] }>({ configured: false, events: [] });
  const [movies, setMovies] = useState<{ configured: boolean; movies: Movie[] }>({ configured: false, movies: [] });
  const [tab, setTab] = useState<Tab>("all");
  const [maxPrice, setMaxPrice] = useState(4);
  const [maxMi, setMaxMi] = useState(10);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string>();
  const [open, setOpen] = useState<Place | null>(null);

  useEffect(() => {
    if (!loc) return;
    const ctl = new AbortController();
    setLoading(true);
    setErr(undefined);
    loadPlaces(loc.lat, loc.lon, ctl.signal)
      .then((set) => {
        setPlaces(set.places);
        setProvider(set.provider);
      })
      .catch((e) => !ctl.signal.aborted && setErr(e.message))
      .finally(() => !ctl.signal.aborted && setLoading(false));
    fetchEvents(loc.lat, loc.lon, localDate(), 7).then(setEvents);
    return () => ctl.abort();
  }, [loc]);

  useEffect(() => {
    if (tab === "movies" && !movies.movies.length) fetchMovies().then(setMovies);
  }, [tab, movies.movies.length]);

  const list = useMemo(() => {
    const all = [...places, ...events.events];
    return all
      .filter((p) => (tab === "all" ? p.category !== "event" : tab === "scenic" ? isDateSpot(p) : p.category === tab))
      .filter((p) => p.priceLevel <= maxPrice)
      .filter((p) => (p.distanceKm ?? 0) * 0.621371 <= maxMi)
      .sort((a, b) =>
        tab === "event"
          ? (a.startsAt ?? "").localeCompare(b.startsAt ?? "")
          : tab === "scenic"
            ? dateSpotScore(b) - dateSpotScore(a)
            : (a.distanceKm ?? 0) - (b.distanceKm ?? 0),
      )
      .slice(0, 60);
  }, [places, events.events, tab, maxPrice, maxMi]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="text-4xl sm:text-5xl">Explore</h1>
      <p className="mt-1 text-base-content/70">Restaurants, date spots, things to do and what's on this week.</p>

      <div className="mt-5 max-w-xl">
        <LocationInput value={loc ?? undefined} onChange={setLoc} label="Exploring near" />
      </div>

      {loc && (
        <>
          <div className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-2" role="tablist" aria-label="Categories">
            {TABS.map((t) => (
              <Chip key={t} selected={tab === t} onClick={() => setTab(t)}>
                {t === "all" ? "Everything" : t === "movies" ? "Now playing" : CATEGORY_LABEL[t]}
              </Chip>
            ))}
          </div>

          {tab !== "movies" && (
            <div className="mt-3 flex flex-wrap items-center gap-6 text-sm">
              <label className="flex items-center gap-2">
                <span className="font-medium">Price up to</span>
                <select className="select select-sm w-24" value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))}>
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>{"$".repeat(n)}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2">
                <span className="font-medium">Within {maxMi} mi</span>
                <input type="range" className="range range-xs range-primary w-40" min={1} max={20} value={maxMi} onChange={(e) => setMaxMi(Number(e.target.value))} />
              </label>
            </div>
          )}
        </>
      )}

      {loc && tab === "scenic" && (
        <p className="mt-4 text-sm text-base-content/70">Beaches, views, waterfronts and gardens, plus the most-loved restaurants and bars around you.</p>
      )}

      <div className="mt-6">
        {!loc && (
          <div className="rounded-box bg-base-100 p-8 text-center shadow-sm">
            <p className="font-display text-2xl">Where should we look?</p>
            <p className="mt-1 text-base-content/70">Pick a city above, or tap the pin to use your location.</p>
          </div>
        )}
        {loc && loading && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="skeleton h-32 w-full" />
            ))}
          </div>
        )}
        {err && <div className="alert alert-warning">{err}</div>}

        {tab === "movies" ? (
          movies.configured ? (
            <>
            <Link to="/ideas?tab=movies" className="link link-primary mb-4 inline-block">Trailers, coming soon and dinner + movie plans →</Link>
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {movies.movies.map((m) => (
                <li key={m.id} className="card overflow-hidden bg-base-100 shadow-sm">
                  {m.poster && <img src={m.poster} alt={`${m.title} poster`} loading="lazy" className="aspect-[2/3] w-full object-cover" />}
                  <div className="card-body gap-1 p-3">
                    <h3 className="font-sans font-semibold leading-tight">{m.title}</h3>
                    <p className="text-xs text-base-content/60">★ {m.rating} · {m.releaseDate?.slice(0, 4)}</p>
                    <a className="link link-primary text-sm" target="_blank" rel="noreferrer" href={`https://www.fandango.com/search?q=${encodeURIComponent(m.title)}`}>
                      Showtimes
                    </a>
                  </div>
                </li>
              ))}
            </ul>
            </>
          ) : (
            <Unconfigured what="Now Playing movies" keyName="TMDB_API_KEY" extra={places.filter((p) => p.category === "cinema")} onOpen={setOpen} />
          )
        ) : tab === "event" && !events.configured ? (
          <Unconfigured what="Local events" keyName="TICKETMASTER_API_KEY" />
        ) : (
          !loading &&
          loc && (
            <>
              {list.length === 0 && !err && (
                <p className="rounded-box bg-base-100 p-6 text-center shadow-sm">Nothing matches that yet. Try widening the radius or loosening the budget.</p>
              )}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((p, i) => (
                  <VenueCard key={p.id} place={p} index={i} onOpen={setOpen} />
                ))}
              </div>
              {list.length > 0 && (
                <p className="mt-6 text-center text-xs text-base-content/50">
                  Showing {list.length} nearby · Venue data from {[...(provider?.split("+") ?? []).map((p) => ({ google: "Google Maps", foursquare: "Foursquare", geoapify: "Geoapify" })[p] ?? p), "OpenStreetMap"].join(", ")}{" "}
                  · Prices marked as estimates until couples report what they spent.
                  {list.some((p) => p.photos?.[0]?.stock) && (
                    <>
                      {" "}· Stock photos from <a className="link" href="https://www.pexels.com" target="_blank" rel="noreferrer">Pexels</a>
                    </>
                  )}
                </p>
              )}
            </>
          )
        )}
      </div>

      <PlaceSheet place={open} onClose={() => setOpen(null)} />
    </div>
  );
}

function Unconfigured({ what, keyName, extra, onOpen }: { what: string; keyName: string; extra?: Place[]; onOpen?: (p: Place) => void }) {
  return (
    <div className="space-y-4">
      <div className="rounded-box bg-base-100 p-6 shadow-sm">
        <p className="font-display text-2xl">{what} are coming soon</p>
        <p className="mt-1 text-sm text-base-content/70">
          Site owner: add <code className="rounded bg-base-200 px-1">{keyName}</code> in Netlify environment variables to turn this on. See docs/API_KEYS.md.
        </p>
      </div>
      {extra && extra.length > 0 && (
        <>
          <h2 className="font-sans text-lg font-semibold">Movie theaters nearby</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {extra.map((p) => (
              <li key={p.id}>
                <button type="button" className="w-full rounded-box bg-base-100 p-4 text-left shadow-sm hover:shadow-candle" onClick={() => onOpen?.(p)}>
                  <span className="font-semibold">{p.name}</span>
                  <span className="text-sm text-base-content/60"> · {formatKm(p.distanceKm ?? 0)} · ~${estimateCost(p)} for two</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
