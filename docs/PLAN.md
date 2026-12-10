> **Implementation note (Dec 2026):** v0.1 ships as a mobile-first web app (PWA) for Netlify. The API proxies run as Netlify Functions instead of Supabase Edge Functions, and Supabase is optional. See the README for what is built so far. The original plan follows unchanged.

# Great Date — Product & Technical Plan

## Context
"Great Date" takes the research out of planning a date. A user enters city, budget, date type
(first date, anniversary, casual night with a spouse...) and vibe, and gets a well-planned,
multi-stop itinerary: dinner, then an event or movie, then a sunset spot with wine. They can
also browse local events, restaurants and scenic spots, and read community feedback on places.
The repo (`robleche/great_date`) is empty apart from a README, so this is a greenfield build.

**Decisions made:** mobile first (iOS + Android), free-tier data sources first, AI itinerary
planner as a core feature.

---

## 1. Core features

| Feature | What it does |
|---|---|
| **Onboarding profile** | City/location, relationship stage (first date / dating / engaged / married), partner interests, dietary needs, default budget, preferred vibes (romantic, adventurous, chill, foodie, artsy). |
| **AI Date Planner** | A prompt like "$150 anniversary night, she loves Italian and the ocean" returns 2–4 timed stops built from real place and event data, with cost estimates, travel time between stops and a backup option for each stop. |
| **Multi-part itinerary builder** | Add, reorder and swap stops, each with a time, place, estimated cost and notes. Totals show against the budget. Add to the phone calendar, share a link with your partner, or keep it as a surprise. |
| **Budget planner** | Set a total budget, split it across stops, and see estimated vs. actual spend. Uses price levels ($–$$$$), ticket prices and user-reported "what we spent". |
| **Discover tab** | Restaurants, events this week, movies now playing, and **Date Spots** (beaches, viewpoints, parks, picnic spots, gardens, rooftop bars) on a map and list, with filters. |
| **Community feedback** | Ratings tuned for dates ("good for a first date?", romantic vibe 1–5, noise level, "worth the price"), short reviews, photos, and "We went here" check-ins. Includes reporting and moderation. |
| **Date ideas library** | Curated templates by stage and budget: "$0 first date", "rainy day", "anniversary splurge", "beach + wine sunset". |
| **Smart context** | Weather forecast for outdoor stops, sunset time for beach dates, and reminders to reserve or buy tickets. |
| **Saved & history** | Favorite places, past dates with notes and photos, and a "don't repeat" memory so you don't plan the same date twice. |

---

## 2. Recommended tech stack (open source wherever possible)

**Mobile app**
- **Expo (React Native) + TypeScript** — one codebase for iOS and Android, with web possible later.
- **Expo Router** for navigation. **TanStack Query** for API caching. **Zustand** for local state.
- **NativeWind** (Tailwind for React Native) or **Tamagui** for UI.
- **MapLibre React Native** (open source, free) with OpenStreetMap tiles from MapTiler or Stadia
  free tiers. `react-native-maps` is a simpler alternative.
- `expo-location`, `expo-calendar` (add a date to the calendar), `expo-notifications` (reminders),
  `expo-image-picker` (review photos), `expo-sharing` and `expo-linking` (share itineraries,
  deep-link to Uber/Lyft, Maps, OpenTable).
- **SunCalc** (JS library) computes sunset and golden hour offline, which is good for beach dates.

**Backend: Supabase** (open-source Postgres platform; you already have the Supabase connector)
- Auth (Apple, Google, email), Postgres with **PostGIS** for "near me" queries, Storage for
  review photos, Row Level Security.
- **Edge Functions** act as an API proxy, so third-party API keys never ship inside the app.
  They also cache results in Postgres to stay inside free-tier limits.
- Free tier to start; it can be self-hosted later.

**AI planner**
- **Claude API** (Anthropic SDK) called from a Supabase Edge Function, using **tool use**. The
  model calls tools like `search_restaurants`, `search_events`, `find_date_spots`, `get_weather`
  and `get_movies`, then returns a structured JSON itinerary.
- It never invents venues: every stop must come from a tool result.

---

## 3. Data sources and APIs

### Restaurants & bars
| Source | Cost | Notes |
|---|---|---|
| **Foursquare Places API** | Generous free tier | **Start here.** Categories, price, hours, ratings and photos. Foursquare also released **FSQ OS Places**, an open dataset of more than 100M places. |
| **Geoapify Places** | Free, about 3k requests/day | Built on OpenStreetMap. Good fallback. |
| **Google Places API (New)** | Free monthly usage caps, then paid | Best data quality (photos, reviews, hours). Add once there are users. |
| **Yelp Fusion** | Now mostly paid plans, trial available | Strong reviews. Optional later. |
| **OpenTable / Resy** | No public API (partner programs only) | Use **deep links** to the booking page for now and apply to partner programs later. |

### Local events
| Source | Cost | Notes |
|---|---|---|
| **Ticketmaster Discovery API** | Free, 5,000 calls/day | **Start here.** Concerts, sports, theater and comedy, searchable by location and date. |
| **SeatGeek Platform API** | Free with a client ID | Events with price ranges. |
| **PredictHQ** | Paid, free trial | Broad local events. Consider later. |
| **Eventbrite** | Public search API was retired | Only events from organizers you're connected to. Not useful for discovery. |
| **Community-submitted events** | Free | Users and local venues submit events (trivia nights, wine tastings), moderated. |

### Movies
| Source | Cost | Notes |
|---|---|---|
| **TMDB API** | Free (commercial use needs an agreement) | "Now playing" by region, posters, trailers and ratings. |
| **Showtimes** (Gracenote/TMS OnConnect, International Showtimes API) | Paid | No good free showtimes API exists. Launch with "Now Playing", deep-link to Fandango/Atom for tickets, and add showtimes later. |

### Scenic & outdoor date spots (beach + champagne, picnics, viewpoints)
| Source | Cost | Notes |
|---|---|---|
| **OpenStreetMap via Overpass API** | Free | **Key source.** Query tags such as `natural=beach`, `tourism=viewpoint`, `leisure=park`, `leisure=garden`, `tourism=picnic_site`, `amenity=bench` with ocean view, `waterway`, and `natural=peak`. |
| **NPS API** (US National Park Service) | Free | Parks, hiking and scenic spots. |
| **Curated "Date Spots" table** | Free | Your own data plus community submissions. Tags include "sunset view", "alcohol allowed?" and "parking". |
| **Open-Meteo** | Free, no key | Weather forecast, so the app can suggest a backup plan when rain is likely. |

> Note: many beaches and parks ban open alcohol. Store an `alcohol_allowed` flag on Date Spots
> (crowd-sourced and verified) and show a disclaimer.

### Maps, geocoding, travel
- **MapLibre** with **MapTiler** or **Stadia Maps** free tiers for map tiles.
- **Photon** or **Nominatim** (OpenStreetMap) for geocoding. Respect their usage policies or self-host.
- **OSRM** or **OpenRouteService** (free) for travel time between stops.
- Deep links to Google Maps, Apple Maps and Uber/Lyft for directions and rides.

### Community feedback tooling
- Supabase tables plus RLS for reviews.
- **AI moderation:** run a Claude classification pass in an Edge Function to flag
  abusive or spam reviews, then let an admin approve or reject.
- Rate limiting and "verified visit" badges, based on being near the place when checking in.

---

## 4. Data model (Supabase / Postgres)
- `profiles`: user, city, relationship_stage, partner_prefs (jsonb), default_budget
- `places`: cached external places (source, external_id, name, category, geo `geography(Point)`,
  price_level, raw jsonb, fetched_at)
- `date_spots`: curated and OSM spots (tags, alcohol_allowed, best_time, verified)
- `events_cache`: Ticketmaster/SeatGeek events by area and date (TTL)
- `itineraries`: user_id, title, date, total_budget, occasion, status, share_token
- `itinerary_stops`: itinerary_id, order, place_ref, start_time, est_cost, actual_cost, notes
- `reviews`: user_id, place_ref, overall, romance_score, first_date_friendly, noise,
  value_score, text, photos, spent_amount, moderation_status
- `favorites`, `date_templates`, `reports`

---

## 5. Proposed repo structure
```
great_date/
  apps/mobile/            # Expo app (expo-router screens: (tabs)/plan, discover, saved, profile)
  supabase/
    migrations/           # SQL schema + PostGIS + RLS
    functions/
      plan-date/          # Claude tool-use itinerary planner
      places-search/      # Foursquare/Geoapify proxy + cache
      events-search/      # Ticketmaster/SeatGeek proxy + cache
      movies/             # TMDB proxy
      spots-search/       # Overpass + curated spots
      moderate-review/
  packages/shared/        # TS types, zod schemas shared by app + functions
  docs/                   # PRODUCT.md, API_KEYS.md, this plan
```
The monorepo uses pnpm workspaces. Secrets live in Supabase secrets and `.env.local`, never in git.

---

## 6. Roadmap

**Phase 0: Foundation (week 1)**
Repo scaffold, Expo app, Supabase project, auth, profile onboarding, CI (lint, typecheck)
through GitHub Actions, and `docs/` containing this plan.

**Phase 1: Discover (weeks 2–3)**
- Places proxy using Foursquare.
- Events proxy using Ticketmaster.
- Movies using TMDB.
- Date Spots using Overpass plus a seed list.
- Map and list UI with filters (price, distance, vibe), and favorites.

**Phase 2: Itinerary builder + budget (weeks 4–5)**
- Build and edit multi-stop dates manually.
- Budget tracking.
- Weather and sunset context.
- Calendar export and share link.

**Phase 3: AI planner (weeks 5–6)**
- `plan-date` Edge Function using Claude tool use.
- "Regenerate this stop", "make it cheaper" and "surprise me" actions.
- Templates by relationship stage.

**Phase 4: Community (weeks 7–8)**
- Date-specific reviews, photos and check-ins.
- Moderation and reporting.
- Community-submitted spots and events.

**Phase 5: Polish & launch**
- Push reminders and post-date "how was it?" prompts.
- Analytics with PostHog (open source).
- Crash reporting with Sentry.
- TestFlight and Play internal testing, then store submission.

**Later ideas**
- Partner collaboration (both partners vote on options).
- Google Places/Yelp upgrade.
- Showtimes API.
- OpenTable/Resy partner booking.
- Affiliate revenue (tickets, reservations).
- Premium tier (unlimited AI plans).
- Gift and flower add-ons.

---

## 7. API keys needed (all free to start)
Foursquare, Ticketmaster, SeatGeek, TMDB, MapTiler (or Stadia), NPS, Anthropic (Claude), and
Supabase. Open-Meteo, Overpass, Photon and OSRM need no keys.

---

## 8. First implementation step (after approval)
Push the plan and scaffold to branch `claude/cool-cerf-npyabu`:
1. Add `docs/PLAN.md` (this document) and update `README.md` with the vision and stack.
2. Scaffold a pnpm monorepo: Expo app (`apps/mobile`), `supabase/` with an initial migration
   (profiles, places, date_spots, itineraries, itinerary_stops, reviews, PostGIS + RLS), and
   `packages/shared` types.
3. Add `.env.example` and `docs/API_KEYS.md` explaining how to get each key.

## Verification
- `pnpm install && pnpm -r typecheck && pnpm -r lint` pass.
- `npx expo start --web` (or an iOS/Android simulator) boots the app to the onboarding screen.
- `supabase db reset` (local) applies migrations cleanly. Calling an Edge Function such as
  `places-search` with a test lat/lng returns cached results.
- Commit and push to `claude/cool-cerf-npyabu`. No PR unless requested.
