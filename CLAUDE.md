# Great Date: project memory for Claude Code

Read this first in every session. Product plan: `docs/PLAN.md`. Audience research, brand voice and
design system: `docs/BRAND.md` (source of truth for tone, colors, fonts). Keys and setup:
`docs/API_KEYS.md`.

## Vision
Great Date takes the research out of planning a date. The user gives the relationship stage, vibe,
budget, date/time and city, and gets a complete, timed night (e.g. dinner, then a sunset spot,
then dessert) built from real places, with costs, travel time and a Plan B per stop.
Two target users from the brand file: **Mark** (34, married, two kids, short on time, wants to look
"on it") and **Tyler** (26, single, dates often, wants to stand out without trying too hard).
Voice: confident, warm, plain, specific ("quiet enough to actually talk"), never cheesy.

## Owner and workflow
- The owner (RobLeche) deploys on **Netlify** from the `main` branch of `robleche/great_date`.
  **Pushing to `main` triggers a deploy**, so push to `main` only when the owner asks; otherwise
  use the working branch and ask before merging.
- The owner sets API keys in the Netlify dashboard; never ask them to paste keys into chat.
- The owner isn't a developer: explain steps plainly and give exact dashboard paths.

## Stack and layout
- npm workspaces. Web app: `apps/web` (Vite + React 19 + TypeScript, Tailwind v4 + DaisyUI 5,
  Framer Motion, React Router). Brand tokens and the `greatdate-light`/`greatdate-dark` themes live in
  `apps/web/src/index.css`.
- Server: Netlify Functions in `netlify/functions/` (each declares its own `/api/*` path):
  - `plan-date`: AI planner via OpenRouter. The model may only pick from candidate venues sent by
    the browser, and the function drops any stop whose id isn't a candidate.
  - `places`: Google Places (New) / Foursquare / Geoapify, merged; Google wins duplicates.
    The browser calls each provider separately (`?provider=`) so free ones are edge-cached and Google
    (whose terms forbid storing data) is not. It also filters supermarkets and stores out.
  - `place-photo` (Google photo proxy), `stock-photos` (Pexels, fixed topic list, always labelled
    "Stock"), `events` (Ticketmaster), `movies` (TMDB lists + details), `moderate-review`.
  - Shared OpenRouter client: `netlify/lib/openrouter.ts`.
- Browser data with no key needed: OpenStreetMap/Overpass (venues + scenic spots), Photon (geocoding),
  Open-Meteo (weather, sunset), Wikidata/Wikimedia (photos of well-known places).
- Key client files: `lib/api.ts` (planning pipeline), `lib/planner.ts` (built-in planner, used when AI
  is off/busy), `lib/places.ts` (merging + Date spots ranking), `lib/photos.ts`, `lib/overpass.ts`.
- Location (Plan step 4): an empty box means "use my current location" (browser geolocation); typed text
  wins over any saved location: a picked suggestion is used as-is, otherwise the text is looked up with
  Photon (`resolvePlace` in `lib/geo.ts`) when the user presses Plan. Suggestions are limited to cities,
  towns and neighborhoods and biased toward the user's last known area.
- Storage: plans, favorites, profile and occasions live in localStorage (not synced to accounts yet).
  Supabase (optional) holds shared reviews; schema in `supabase/migrations/`.
- Accounts: Google sign-in through Supabase Auth (PKCE), confirmed working live on 2026-12-12. `/login` page, `/auth/callback` finishes the
  sign-in, `components/Auth.tsx` has `AuthProvider`/`useAuth()` (`account` = real Google user; anonymous
  sessions are still used for reviews by signed-out visitors). Header shows "Sign in" or the avatar;
  Profile has an Account section. Reviews by signed-in users use their Google name (first name + initial).

## AI planner (OpenRouter, not Claude)
- Env: `OPENROUTER_API_KEY` (required), optional `OPENROUTER_MODEL` (default `meta/muse-ember-1.1:free`),
  `OPENROUTER_FALLBACK_MODEL` (default `google/gemma-4-31b-it:free`). Uses the `openai` npm package
  with `baseURL https://openrouter.ai/api/v1`. The key is server-only.
- Netlify sync functions stop at 10 s: both attempts share a 9 s budget, SDK retries are off, and
  reasoning effort is `minimal` (Muse Ember defaults to "max", which would time out).
- Free tier: 20 requests/min, **50/day per account** (1,000/day after $10 of credits), shared by all
  free models. On OpenRouter's own 429 the fallback is skipped and the user gets the built-in plan with
  a friendly notice (`Itinerary.notice`).
- The owner chose OpenRouter over the Claude API on purpose. Don't switch it back unless asked.

## Environment variables (Netlify)
Set: `OPENROUTER_API_KEY`, `TMDB_API_KEY`, `GOOGLE_PLACES_API_KEY`, Supabase
(`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`).
Status as of 2026-12-12: Ticketmaster account awaiting approval (`TICKETMASTER_API_KEY` not set yet).
`GEOAPIFY_API_KEY` and `PEXELS_API_KEY` were recommended; check with the owner before assuming they're set.
Full list: `.env.example`.

## Decisions to keep
- Never invent venues, reviews, numbers or quotes. Homepage quotes are labelled "Sample stories"
  until real reviews exist. Stock photos are always labelled as stock.
- "Date spots" means scenic spots (beaches, viewpoints, piers, marinas, gardens, notable parks only;
  no dog parks or ball fields) plus top-rated venues (4.5+ stars with 150+ ratings, rooftops, wine and
  cocktail bars). Chains are penalized in the planner.
- Copy follows the brand voice and was given an "unslop" pass: no unsupported claims ("best",
  "reviewed by real people"). Brand slogans from `docs/BRAND.md` stay as written.
- Mobile-first web app (PWA) first; the Expo app from the plan comes later.

## Commands
```bash
npm install
npm run dev            # Vite only (no functions; AI/places fall back quietly)
npx netlify-cli dev    # site + functions on :8888, reads .env
npm run typecheck && npm run lint && npm run build
```
Test UI changes in a headless browser (Playwright is available) before pushing. In dev mode, don't
mock routes with patterns like `**/overpass**`: they also match the source file `src/lib/overpass.ts`.

## Open items / ideas
- Time the "Plans in under a minute" claim; replace sample quotes with real reviews when they exist.
- Turn on Ticketmaster events once the key is approved.
- Next for accounts: sync plans/favorites/profile to Supabase so they follow the user across devices.
- Roadmap (docs/PLAN.md): real showtimes, map view (MapLibre), accounts that sync plans, push
  reminders, photos on reviews, community-submitted spots, Expo mobile app.
- Known quirk: when Open-Meteo has no data (more than 16 days out), the backup sunset time uses the
  viewer's timezone, not the destination's.
