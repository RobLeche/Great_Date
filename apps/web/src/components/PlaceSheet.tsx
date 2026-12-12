import { ArrowTopRightOnSquareIcon, GlobeAltIcon, MapIcon, PhoneIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useEffect, useRef, useState } from "react";
import type { Place, Review } from "../lib/types";
import { mapsLink, formatKm } from "../lib/geo";
import { estimateCost } from "../lib/overpass";
import { addReview, listReviews, scoreOf } from "../lib/reviews";
import { readJSON, KEYS } from "../lib/storage";
import type { Profile } from "../lib/types";
import { Price } from "./Price";
import { StarInput, Stars } from "./Stars";
import { FavoriteButton, placeEmoji } from "./VenueCard";
import { useToast } from "./Toast";
import { displayName, useAuth } from "./Auth";

/** Venue details + date-specific community reviews, as a bottom sheet on mobile. */
export function PlaceSheet({ place, onClose }: { place: Place | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [writing, setWriting] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (place) {
      if (!d.open) d.showModal();
      setWriting(false);
      listReviews(place.id).then(setReviews);
    } else if (d.open) d.close();
  }, [place]);

  const score = scoreOf(reviews);

  return (
    <dialog ref={ref} className="modal modal-bottom sm:modal-middle" onClose={onClose} aria-labelledby="place-title">
      {place && (
        <div className="modal-box max-h-[90vh] p-0 sm:max-w-xl">
          {place.photos && place.photos.length > 0 && <Gallery place={place} />}
          <div className="bg-gd-gradient-soft relative px-5 pb-5 pt-6 text-cream">
            <button type="button" className="btn btn-circle btn-ghost btn-sm absolute right-3 top-3 text-cream" onClick={onClose} aria-label="Close">
              <XMarkIcon className="size-5" />
            </button>
            {!place.photos?.length && <div className="text-4xl" aria-hidden="true">{placeEmoji(place)}</div>}
            <h2 id="place-title" className="mt-2 text-3xl">{place.name}</h2>
            {place.rating != null && (
              <p className="mt-1 text-sm">
                <span className="text-honey">★</span> <strong>{place.rating.toFixed(1)}</strong>
                {place.ratingCount != null && ` (${place.ratingCount.toLocaleString()} ratings)`} on {place.dataBy}
              </p>
            )}
            <p className="text-sm opacity-90">
              {place.kind}
              {place.distanceKm != null && ` · ${formatKm(place.distanceKm)} away`}
              {place.address && ` · ${place.address}`}
            </p>
          </div>

          <div className="space-y-5 p-5">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-box bg-base-200 p-3">
                <div className="text-xs uppercase tracking-wide text-base-content/60">Date-Worthy</div>
                <div className="text-2xl font-bold">{score ? score.dateWorthy.toFixed(1) : "–"}</div>
                <div className="text-xs text-base-content/60">{score ? `${score.count} review${score.count > 1 ? "s" : ""}` : "No reviews yet"}</div>
              </div>
              <div className="rounded-box bg-base-200 p-3">
                <div className="text-xs uppercase tracking-wide text-base-content/60">Noise</div>
                <div className="text-lg font-semibold capitalize">{score?.noise ?? "–"}</div>
              </div>
              <div className="rounded-box bg-base-200 p-3">
                <div className="text-xs uppercase tracking-wide text-base-content/60">Spend for two</div>
                <div className="text-lg font-semibold">{estimateCost(place) === 0 ? "Free" : `~$${estimateCost(place)}`}</div>
                {place.category !== "scenic" && <Price level={place.priceLevel} estimated={place.priceEstimated} />}
              </div>
            </div>

            {score && (
              <p className="text-sm">
                <strong>{score.firstDatePct}%</strong> say it's good for a first date · <strong>{score.worthItPct}%</strong> say it's worth the price
              </p>
            )}

            {place.openingHours && (
              <p className="text-sm">
                <span className="font-medium">Hours:</span> <span className="text-base-content/80">{place.openingHours}</span>
              </p>
            )}
            {place.tags.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {place.tags.map((t) => (
                  <span key={t} className="badge badge-outline">{t}</span>
                ))}
              </div>
            )}
            {(place.kind === "Beach" || place.kind === "Park" || place.kind === "Picnic spot") && (
              <div className="alert alert-info text-sm">Bringing wine? Many beaches and parks ban open alcohol. Check local rules first.</div>
            )}

            <div className="flex flex-wrap gap-2">
              <a className="btn btn-primary" href={place.mapsUrl ?? mapsLink(place)} target="_blank" rel="noreferrer">
                <MapIcon className="size-5" /> Directions
              </a>
              {place.url && (
                <a className="btn btn-outline" href={place.url} target="_blank" rel="noreferrer">
                  <ArrowTopRightOnSquareIcon className="size-5" /> Tickets
                </a>
              )}
              {place.website && (
                <a className="btn btn-outline" href={place.website} target="_blank" rel="noreferrer">
                  <GlobeAltIcon className="size-5" /> Website
                </a>
              )}
              {place.phone && (
                <a className="btn btn-outline" href={`tel:${place.phone}`}>
                  <PhoneIcon className="size-5" /> Call
                </a>
              )}
              <FavoriteButton place={place} />
            </div>

            {place.dataBy && <p className="text-xs text-base-content/50">Place details from {place.dataBy}{place.source !== "osm" && " and OpenStreetMap"}.</p>}

            <section aria-labelledby="reviews-h">
              <div className="mb-2 flex items-center justify-between">
                <h3 id="reviews-h" className="font-sans text-lg font-semibold">From people who've been</h3>
                {!writing && (
                  <button type="button" className="btn btn-sm btn-secondary" onClick={() => setWriting(true)}>
                    We went here
                  </button>
                )}
              </div>
              {writing && (
                <ReviewForm
                  place={place}
                  onDone={(r) => {
                    setReviews((list) => [r, ...list]);
                    setWriting(false);
                  }}
                />
              )}
              {reviews.length === 0 && !writing && (
                <p className="text-sm text-base-content/70">No date reviews yet. Be the first to say whether it's worth it.</p>
              )}
              <ul className="space-y-3">
                {reviews.map((r) => (
                  <li key={r.id} className="rounded-box bg-base-200 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <Stars value={r.overall} label={`Overall ${r.overall} out of 5`} />
                      <span className="text-xs text-base-content/60">{new Date(r.createdAt).toLocaleDateString()}</span>
                    </div>
                    <p className="mt-1">{r.text}</p>
                    <p className="mt-1 text-xs text-base-content/60">
                      {r.author} · Romance {r.romance}/5 · {r.noise} · {r.firstDateFriendly ? "Good for a first date" : "Better once you know each other"}
                      {r.spent ? ` · Spent $${r.spent}` : ""}
                      {r.status === "pending" && " · Pending review"}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}
      <form method="dialog" className="modal-backdrop">
        <button aria-label="Close">close</button>
      </form>
    </dialog>
  );
}

function Gallery({ place }: { place: Place }) {
  const photos = place.photos ?? [];
  return (
    <div className="relative">
      <div className="flex snap-x snap-mandatory overflow-x-auto" aria-label={`Photos of ${place.name}`}>
        {photos.map((ph, i) => (
          <figure key={ph.url} className="relative w-full shrink-0 snap-center">
            <img
              src={ph.url}
              alt={ph.stock ? `Stock photo representing ${place.kind.toLowerCase()}` : `${place.name}, photo ${i + 1} of ${photos.length}`}
              loading={i === 0 ? "eager" : "lazy"}
              referrerPolicy="no-referrer"
              className="h-56 w-full bg-base-300 object-cover sm:h-64"
              onError={(e) => ((e.currentTarget.parentElement as HTMLElement).style.display = "none")}
            />
            {ph.stock && (
              <span className="absolute left-2 bottom-1 rounded bg-black/60 px-1.5 text-[11px] font-medium text-white">Stock photo, not the actual place</span>
            )}
            {ph.credit && (
              <figcaption className="absolute bottom-1 right-2 rounded bg-black/50 px-1.5 text-[11px] text-white">
                {ph.creditUrl ? (
                  <a href={ph.creditUrl} target="_blank" rel="noreferrer" className="underline">{ph.credit}</a>
                ) : (
                  ph.credit
                )}
              </figcaption>
            )}
          </figure>
        ))}
      </div>
      {photos.length > 1 && (
        <span className="absolute left-2 top-2 rounded-full bg-black/50 px-2 py-0.5 text-xs text-white">{photos.length} photos · swipe</span>
      )}
    </div>
  );
}

function ReviewForm({ place, onDone }: { place: Place; onDone: (r: Review) => void }) {
  const toast = useToast();
  const { account } = useAuth();
  const [overall, setOverall] = useState(0);
  const [romance, setRomance] = useState(0);
  const [first, setFirst] = useState(true);
  const [noise, setNoise] = useState<Review["noise"]>("moderate");
  const [worth, setWorth] = useState(true);
  const [spent, setSpent] = useState("");
  const [text, setText] = useState("");
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overall || !romance) return setErr("Add both ratings so others know what to expect.");
    if (text.trim().length < 10) return setErr("Add a sentence or two. What should the next couple know?");
    setBusy(true);
    const name = (displayName(account) || readJSON<Profile | null>(KEYS.profile, null)?.name || "").trim();
    const r = await addReview({
      placeId: place.id,
      placeName: place.name,
      author: name ? `${name.split(" ")[0]} ${name.split(" ")[1]?.[0] ?? ""}`.trim() : "Great Date member",
      overall,
      romance,
      firstDateFriendly: first,
      noise,
      worthIt: worth,
      spent: spent ? Number(spent) : undefined,
      text: text.trim(),
    });
    setBusy(false);
    toast(r.status === "pending" ? "Thanks! Your review is waiting on a quick check." : "Thanks! That helps the next couple.");
    onDone(r);
  };

  return (
    <form onSubmit={submit} className="mb-4 space-y-3 rounded-box border border-base-300 p-4" noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        <StarInput label="Overall" value={overall} onChange={setOverall} />
        <StarInput label="Romantic vibe" value={romance} onChange={setRomance} />
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Noise level</legend>
        <div className="join">
          {(["quiet", "moderate", "loud"] as const).map((n) => (
            <input key={n} className="btn join-item btn-sm capitalize" type="radio" name="noise" aria-label={n} checked={noise === n} onChange={() => setNoise(n)} />
          ))}
        </div>
      </fieldset>
      <label className="flex items-center gap-3">
        <input type="checkbox" className="toggle toggle-primary" checked={first} onChange={(e) => setFirst(e.target.checked)} />
        <span>Good for a first date</span>
      </label>
      <label className="flex items-center gap-3">
        <input type="checkbox" className="toggle toggle-primary" checked={worth} onChange={(e) => setWorth(e.target.checked)} />
        <span>Worth the price</span>
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">What you spent for two (optional)</span>
        <input className="input w-40" inputMode="numeric" placeholder="$" value={spent} onChange={(e) => setSpent(e.target.value.replace(/\D/g, ""))} />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Your take</span>
        <textarea className="textarea w-full" rows={3} maxLength={600} placeholder="Quiet enough to talk? Long wait? Best table?" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {err && <p className="text-sm text-error" role="alert">{err}</p>}
      <button className="btn btn-primary" disabled={busy}>
        {busy && <span className="loading loading-spinner" />} Post review
      </button>
    </form>
  );
}
