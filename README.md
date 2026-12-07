# Great Date 💘

**Plan the perfect date without the research.** Great Date helps people in every stage of a
relationship plan dates, from first dates to anniversaries with a spouse. Tell it your city,
budget and vibe, and it builds a multi-stop plan from real local data: dinner, a show or movie,
then a sunset spot on the beach.

## Key features
- **AI Date Planner** builds multi-part itineraries from real restaurants, events and scenic spots
- **Budget planner** tracks estimated vs. actual spend for each part of the date
- **Discover** shows local events, movies now playing, restaurants and "Date Spots" (beaches, viewpoints, parks)
- **Community feedback** has date-specific ratings ("good first date?", romance, noise, value)
- **Smart context** adds weather, sunset times and reservation reminders

## Planned stack
- **Mobile:** Expo (React Native) + TypeScript, Expo Router, TanStack Query, MapLibre
- **Backend:** Supabase (Postgres + PostGIS, Auth, Storage, Edge Functions)
- **AI:** Claude API with tool use (every suggested venue comes from real API data)
- **Data:** Foursquare Places, Ticketmaster, SeatGeek, TMDB, OpenStreetMap/Overpass, Open-Meteo, NPS

See [`docs/PLAN.md`](docs/PLAN.md) for the full plan and [`docs/API_KEYS.md`](docs/API_KEYS.md)
for setting up API keys.
