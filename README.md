# Great Date

**Tonight, handled.** Great Date takes the research out of planning a date. Tell it the vibe, the
budget and where you are in your relationship, and it builds a complete, timed night from real
places: dinner, then a sunset spot, then dessert. Each stop comes with a cost estimate, travel time
and a Plan B.

- Product plan: [`docs/PLAN.md`](docs/PLAN.md)
- Brand, audience research and design system: [`docs/BRAND.md`](docs/BRAND.md)
- API keys (all optional): [`docs/API_KEYS.md`](docs/API_KEYS.md)

## What's built (v0.1)

| Feature | Status |
|---|---|
| Landing page (hero, pain-point hooks, how it works, review marquee, ideas bento) | ✅ |
| **Date Builder Wizard**: stage → vibe (+ First Date Safe, partner interests) → budget, date and time → location | ✅ |
| **Planner**: real OpenStreetMap venues, weather and sunset aware, budget aware, "don't repeat" memory | ✅ works with no keys |
| **AI planner** (OpenRouter free models via a Netlify Function) that only picks from real candidates. Has a fallback model, handles 429s, and falls back to the built-in planner | ✅ needs `OPENROUTER_API_KEY` |
| **Itinerary timeline**: travel times, Plan B swaps, reorder or remove, budget meter, actual spend | ✅ |
| Make it cheaper · Surprise me (regenerate) · Add to calendar (.ics) · Share link · Full route | ✅ |
| **Explore**: restaurants, bars, dessert, culture, activities and date spots with filters | ✅ |
| **Richer venues**: Google Places / Foursquare / Geoapify (photos, ratings, prices, hours), merged with OSM | ✅ needs one key |
| Photos everywhere: Google → Wikimedia/Wikidata (free) → labelled Pexels stock photos | ✅ Pexels needs a free key |
| **Date spots**: beaches, views, piers, marinas, gardens and well-known parks, plus the most-loved restaurants and bars (no dog parks or ball fields) | ✅ |
| Events (Ticketmaster) | ✅ needs key |
| **Movie night** (Ideas tab): in theaters, coming soon, streaming, moods, trailers, "dinner + this movie" plans | ✅ needs TMDB key |
| **Community reviews** built for dates (romance, noise, first-date friendly, worth it, spend) | ✅ on-device; shared with Supabase |
| AI moderation of reviews | ✅ needs Supabase + OpenRouter |
| Date ideas library · Saved and past dates · "How was it?" · Favorites | ✅ |
| Profile, occasion reminders (anniversary, birthday, monthly date night) | ✅ |
| Light and dark themes (`greatdate-light` / `greatdate-dark`), reduced motion, a11y focus rings | ✅ |

**Next up** (see the roadmap in `docs/PLAN.md`): real showtimes, map view (MapLibre), accounts that sync plans
across devices, push reminders, photos on reviews, community-submitted spots, and the Expo mobile app.

## Stack
- **Web app:** Vite + React 19 + TypeScript, Tailwind CSS v4 + DaisyUI 5 (brand tokens and themes in
  `apps/web/src/index.css`), Framer Motion, React Router, Heroicons, Inter + DM Serif Display (self-hosted)
- **API:** Netlify Functions in `netlify/functions/`: `plan-date`, `places`, `place-photo`, `stock-photos`, `events`, `movies`, `moderate-review`
- **Data:** OpenStreetMap/Overpass, Wikimedia Commons, Wikidata, Photon, Open-Meteo, SunCalc. Optional: Google Places (New), Foursquare, Geoapify, Pexels, Ticketmaster, TMDB
- **Backend (optional):** Supabase (Postgres + PostGIS + RLS); schema in `supabase/migrations/`

## Run it locally
```bash
npm install
npm run dev          # http://localhost:5173 (no AI or events; uses the built-in planner)
```
To run the functions too (AI planner, places, movies…), copy `.env.example` to `.env`, fill in the
keys you have, then:

```bash
npx netlify-cli dev      # http://localhost:8888 — site + functions, reads .env
```

```bash
npm run typecheck && npm run lint && npm run build
```

## Deploy to Netlify
1. Netlify → **Add new site → Import an existing project** → pick this repo.
2. The build settings come from `netlify.toml`: build command `npm run build`, publish directory
   `apps/web/dist`, functions in `netlify/functions`. Leave them as detected.
3. Optional: add keys under **Environment variables** (see `docs/API_KEYS.md`) and redeploy.

## Repo layout
```
apps/web/              React app (pages, components, lib, data)
netlify/functions/     plan-date · places · place-photo · stock-photos · events · movies · moderate-review
supabase/migrations/   SQL schema + PostGIS + RLS
docs/                  PLAN.md · BRAND.md · API_KEYS.md
```

Place data © OpenStreetMap contributors. Weather by Open-Meteo. This product uses the TMDB API
but is not endorsed or certified by TMDB.
