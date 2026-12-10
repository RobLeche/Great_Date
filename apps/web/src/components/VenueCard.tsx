import { HeartIcon as HeartOutline } from "@heroicons/react/24/outline";
import { HeartIcon } from "@heroicons/react/24/solid";
import { motion } from "framer-motion";
import type { Place } from "../lib/types";
import { formatKm } from "../lib/geo";
import { estimateCost } from "../lib/overpass";
import { useStored, KEYS } from "../lib/storage";
import { Price } from "./Price";

const EMOJI: Record<string, string> = {
  restaurant: "🍝",
  bar: "🍷",
  cafe: "☕",
  dessert: "🍰",
  culture: "🎨",
  activity: "🎳",
  cinema: "🎬",
  scenic: "🌅",
  event: "🎟️",
};

export function placeEmoji(p: Place) {
  if (p.kind === "Beach") return "🏖️";
  if (p.kind === "Viewpoint" || p.kind === "Scenic lookout") return "🌇";
  if (p.kind === "Park" || p.kind === "Garden") return "🌳";
  return EMOJI[p.category] ?? "📍";
}

export function useFavorites() {
  const [favs, setFavs] = useStored<Place[]>(KEYS.favorites, []);
  const isFav = (id: string) => favs.some((f) => f.id === id);
  const toggle = (p: Place) => setFavs((list) => (list.some((f) => f.id === p.id) ? list.filter((f) => f.id !== p.id) : [p, ...list]));
  return { favs, isFav, toggle };
}

export function FavoriteButton({ place }: { place: Place }) {
  const { isFav, toggle } = useFavorites();
  const on = isFav(place.id);
  return (
    <button
      type="button"
      className="btn btn-ghost btn-circle"
      aria-pressed={on}
      aria-label={on ? `Remove ${place.name} from favorites` : `Save ${place.name} to favorites`}
      onClick={(e) => {
        e.stopPropagation();
        toggle(place);
      }}
    >
      {on ? <HeartIcon className="size-6 text-coral" /> : <HeartOutline className="size-6" />}
    </button>
  );
}

export function VenueCard({ place, onOpen, index = 0 }: { place: Place; onOpen: (p: Place) => void; index?: number }) {
  const cost = estimateCost(place);
  return (
    <motion.article
      initial={{ opacity: 0, y: 8, filter: "blur(6px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.3, delay: Math.min(index, 8) * 0.06 }}
      className="card group cursor-pointer bg-base-100 shadow-sm transition-shadow hover:shadow-candle"
      onClick={() => onOpen(place)}
    >
      <div className="card-body gap-2 p-4">
        <div className="flex items-start gap-3">
          <div className="bg-gd-gradient-soft grid size-12 shrink-0 place-items-center rounded-xl text-2xl" aria-hidden="true">
            {placeEmoji(place)}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-sans text-lg font-semibold">
              <button type="button" className="text-left hover:underline" onClick={() => onOpen(place)}>
                {place.name}
              </button>
            </h3>
            <p className="text-sm text-base-content/70">
              {place.kind}
              {place.distanceKm != null && <> · {formatKm(place.distanceKm)}</>}
            </p>
          </div>
          <FavoriteButton place={place} />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {place.category !== "scenic" && <Price level={place.priceLevel} estimated={place.priceEstimated} />}
          <span className="text-base-content/70">{cost === 0 ? "Free" : `~$${cost} for two`}</span>
          {place.startsAt && <span className="badge badge-info badge-sm">{new Date(place.startsAt).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}</span>}
          {place.tags.slice(0, 3).map((t) => (
            <span key={t} className="badge badge-ghost badge-sm">
              {t}
            </span>
          ))}
        </div>
      </div>
    </motion.article>
  );
}
