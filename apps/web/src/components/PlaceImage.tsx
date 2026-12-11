import { useState } from "react";
import type { Place } from "../lib/types";
import { placeEmoji } from "./VenueCard";

/** A place's first photo, lazy-loaded, falling back to the brand gradient + emoji. */
export function PlaceImage({ place, className = "", rounded = "rounded-xl" }: { place: Place; className?: string; rounded?: string }) {
  const [failed, setFailed] = useState(false);
  const photo = place.photos?.[0];
  if (!photo || failed) {
    return (
      <div className={`bg-gd-gradient-soft grid shrink-0 place-items-center text-2xl ${rounded} ${className}`} aria-hidden="true">
        {placeEmoji(place)}
      </div>
    );
  }
  return (
    <img
      src={photo.url}
      alt={`Photo of ${place.name}`}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`shrink-0 bg-base-300 object-cover ${rounded} ${className}`}
    />
  );
}

export function RatingBadge({ place, compact }: { place: Place; compact?: boolean }) {
  if (place.rating == null) return null;
  return (
    <span className="inline-flex items-center gap-1 text-sm" aria-label={`Rated ${place.rating} out of 5${place.ratingCount ? ` from ${place.ratingCount} ratings` : ""} on ${place.dataBy ?? "the web"}`}>
      <span className="text-honey" aria-hidden="true">★</span>
      <span className="font-semibold tabular-nums">{place.rating.toFixed(1)}</span>
      {!compact && place.ratingCount != null && <span className="text-base-content/60">({place.ratingCount.toLocaleString()})</span>}
    </span>
  );
}
