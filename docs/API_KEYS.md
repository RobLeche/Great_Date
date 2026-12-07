# API Keys

All keys are free to start. Keep them in Supabase secrets (`supabase secrets set ...`) or a local
`.env.local` file, and **never commit them**. The mobile app only talks to our Supabase Edge
Functions, so third-party keys never ship inside the app.

| Service | Used for | Get a key |
|---|---|---|
| Supabase | Auth, database, storage, edge functions | https://supabase.com/dashboard |
| Anthropic (Claude) | AI date planner, review moderation | https://console.anthropic.com |
| Foursquare Places | Restaurants, bars, cafes | https://foursquare.com/developers |
| Ticketmaster Discovery | Local events (5,000 calls/day free) | https://developer.ticketmaster.com |
| SeatGeek | Events with price ranges | https://seatgeek.com/account/develop |
| TMDB | Movies now playing | https://www.themoviedb.org/settings/api |
| MapTiler (or Stadia Maps) | Map tiles for MapLibre | https://cloud.maptiler.com |
| NPS | National parks & scenic spots | https://www.nps.gov/subjects/developer/get-started.htm |

**No key needed:** Open-Meteo (weather), Overpass API (OpenStreetMap date spots), Photon/Nominatim
(geocoding; follow their usage policies), OSRM/OpenRouteService public demo (travel times).
