# API keys

**The site works with no keys at all.** Places and date spots come from OpenStreetMap (Overpass),
geocoding from Photon, and weather and sunset from Open-Meteo. None of these need keys. Each key
below turns on one extra feature.

Add keys in **Netlify → Site configuration → Environment variables**, then redeploy.
For local development, put them in `.env` at the repo root and run `netlify dev`.

| Variable | Turns on | Where to get it | Cost |
|---|---|---|---|
| `OPENROUTER_API_KEY` | AI Date Planner (`/api/plan-date`) and AI review moderation, via OpenRouter | [openrouter.ai/keys](https://openrouter.ai/keys) | Free models: 20 requests/min and **50/day** (1,000/day once you've bought $10 of credits, ever) |
| `OPENROUTER_MODEL` | Optional primary model (default `meta/muse-ember-1.1:free`) | n/a | n/a |
| `OPENROUTER_FALLBACK_MODEL` | Optional second model, tried if the first fails (default `google/gemma-4-31b-it:free`; `none` disables it) | n/a | n/a |
| `TICKETMASTER_API_KEY` | Local events in Explore and in plans | [developer.ticketmaster.com](https://developer.ticketmaster.com) → My Apps → Consumer Key | Free, 5,000 calls/day |
| `TMDB_API_KEY` (or `TMDB_READ_TOKEN`) | Movie night (Ideas → Movie night): in theaters, coming soon, new on streaming, trailers, "dinner + this movie" plans | [themoviedb.org](https://www.themoviedb.org/settings/api) → API | Free (commercial use needs an agreement) |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Shared community reviews across all users (otherwise reviews stay on the device) | Supabase project → Settings → API | Free tier |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Lets `/api/moderate-review` publish or reject pending reviews (also needs `OPENROUTER_API_KEY`) | Supabase project → Settings → API | n/a |

## Venue data providers (restaurants, bars, photos, ratings)

OpenStreetMap is always used, and it is the only source for scenic date spots. It also adds free
Wikimedia photos for landmarks. Add one or more of these keys for richer restaurant and venue data.
**Every configured provider is used together.** The browser asks each one separately, so free
providers can be cached, then merges the results with OpenStreetMap. When the same venue comes from
several sources, the first in this order wins: Google, then Foursquare, then Geoapify. Use
`PLACES_PROVIDERS` to limit or reorder them.

| Variable | What you get | Free allowance (checked Dec 2026) | Get it |
|---|---|---|---|
| `GOOGLE_PLACES_API_KEY` | Ratings + review counts, real price levels, opening hours, **photos**, Google Maps links | Nearby Search with these fields: **1,000 searches/month free**, then about $35 per 1,000. Photos: **1,000 free/month**, then about $7 per 1,000. A cold area load uses 4 searches. | [Google Cloud console](https://console.cloud.google.com/google/maps-apis) → enable **Places API (New)** → Credentials → API key. Billing account required. |
| `FOURSQUARE_API_KEY` | Free tier: names, categories, website, phone, chain flag (no photos or ratings). With `FOURSQUARE_PREMIUM=true`: ratings, price, hours, photos | Basic calls: a free allowance (500 to 10,000 depending on the plan page). **Premium fields are paid from the first call** (about $18.75 per 1,000). An area load uses 2 calls. | [foursquare.com/developers](https://foursquare.com/developers) → create a project → **Service API key** |
| `GEOAPIFY_API_KEY` | Restaurants, bars, cafés, culture, plus hours, website and cuisine where OpenStreetMap has them. No photos or ratings | **3,000 credits/day free** | [myprojects.geoapify.com](https://myprojects.geoapify.com) → create a project → API key |

**Recommendation:** **Google + Geoapify** together. Google supplies photos and ratings for the top
spots, but it returns at most 20 places per search. Geoapify fills in more venues for free, plus parks,
beaches and viewpoints if the OpenStreetMap server is busy. Protect your Google key: in Google Cloud, restrict it to the **Places API (New)**. It is
only used server-side, so don't add website restrictions. Also set a **budget alert** under Billing.

Cost controls built in:
- Foursquare and Geoapify responses are cached at Netlify's edge (6 and 24 hours) for everyone
  searching the same area (about 1 km grid).
- Google's terms don't allow storing Places content, so Google results are only cached briefly in
  the visitor's browser. Photos load lazily, only when a card or sheet is on screen.
- The planner adds a small bonus for highly rated places and a penalty for chains.

## Photos for places without one

Photos come from several sources, in order:
1. **Google Places** photos, if the venue came from Google.
2. **Wikimedia Commons** via OpenStreetMap and **Wikidata** (free, no key): real photos of well-known
   parks, beaches, piers and landmarks.
3. **Pexels** stock photos (`PEXELS_API_KEY`, free): a photo matched to the kind of place (wine bar,
   sushi, beach at sunset…). These are always labelled **"Stock"** / "Stock photo, not the actual
   place", with photographer credit, as Pexels requires.

| Variable | Get it | Free allowance |
|---|---|---|
| `PEXELS_API_KEY` | [pexels.com/api](https://www.pexels.com/api/) → sign up → **Your API key** | 200 requests/hour, 20,000/month. The site uses a fixed list of about 30 topics, cached for a week, so it needs only a few dozen requests a week |

## Supabase setup (optional)
1. Create a project and enable **Anonymous sign-ins** (Authentication → Sign In / Providers).
   For accounts, also enable **Google** there (Google Cloud OAuth client ID and secret; in Google
   Cloud, the authorized redirect URI is `https://<your-project>.supabase.co/auth/v1/callback`).
   Then in **Authentication → URL Configuration**, set **Site URL** to your Netlify URL and add these
   **Redirect URLs**: `https://<your-site>.netlify.app/auth/callback` and, for local testing,
   `http://localhost:8888/auth/callback`.
2. Run `supabase/migrations/20261210000000_init.sql` in the SQL editor, or run `supabase db push`.
3. Add the four Supabase variables above in Netlify.

New reviews are inserted as `pending` (enforced by RLS). The moderation function publishes or
rejects each one. Anything it is unsure about stays pending for an admin to review in the Supabase
table editor.

## Notes
- The `VITE_*` variables are bundled into the browser, so use only publishable values there.
  **Never** put the service role key or any other secret in a `VITE_` variable.
- The AI planner can only pick venues from real candidates sent by the app. The function also
  drops any stop whose id isn't one of those candidates.
- AI calls go browser → `/api/plan-date` (Netlify Function) → OpenRouter. The OpenRouter key only
  exists on the server (`netlify/lib/openrouter.ts`).
- Each request tries the primary model, then the fallback model, inside a 9-second budget, because
  Netlify functions stop at 10 seconds. Reasoning is set to `minimal` so the replies come back quickly.
- If OpenRouter's free limit is hit (HTTP 429), the visitor still gets a plan from the built-in
  planner, with a friendly note saying the AI planner is busy. Any other failure falls back the same way.
- **OpenRouter privacy settings:** free models may only be served by providers that log prompts. If
  requests fail with "No endpoints found matching your data policy", allow free-model providers in
  OpenRouter → Settings → Privacy. The prompts contain the date request and venue names, not anyone's name or email.
- Usage policies: Overpass, Photon and Open-Meteo are free community services. If traffic grows,
  self-host them or move to Foursquare or Geoapify (see `docs/PLAN.md`).
