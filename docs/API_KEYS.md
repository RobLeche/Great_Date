# API keys

**The site works with no keys at all.** Places and date spots come from OpenStreetMap (Overpass),
geocoding from Photon, and weather and sunset from Open-Meteo. None of these need keys. Each key
below turns on one extra feature.

Add keys in **Netlify → Site configuration → Environment variables**, then redeploy.
For local development, put them in `.env` at the repo root and run `netlify dev`.

| Variable | Turns on | Where to get it | Cost |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | AI Date Planner (`/api/plan-date`) and AI review moderation | [console.anthropic.com](https://console.anthropic.com) → API Keys | Pay per use |
| `CLAUDE_MODEL` | Optional model override (default `claude-opus-5-5`) | n/a | n/a |
| `TICKETMASTER_API_KEY` | Local events in Explore and in plans | [developer.ticketmaster.com](https://developer.ticketmaster.com) → My Apps → Consumer Key | Free, 5,000 calls/day |
| `TMDB_API_KEY` (or `TMDB_READ_TOKEN`) | "Now playing" movies | [themoviedb.org](https://www.themoviedb.org/settings/api) → API | Free (commercial use needs an agreement) |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Shared community reviews across all users (otherwise reviews stay on the device) | Supabase project → Settings → API | Free tier |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Lets `/api/moderate-review` publish or reject pending reviews | Supabase project → Settings → API | n/a |

## Supabase setup (optional)
1. Create a project and enable **Anonymous sign-ins** (Authentication → Providers).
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
- If the AI call fails or times out, the app quietly falls back to the built-in planner.
- Usage policies: Overpass, Photon and Open-Meteo are free community services. If traffic grows,
  self-host them or move to Foursquare or Geoapify (see `docs/PLAN.md`).
