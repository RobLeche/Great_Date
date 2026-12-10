-- Great Date: initial schema (Supabase / Postgres + PostGIS + RLS)
-- Apply with `supabase db push` or paste into the Supabase SQL editor.

create extension if not exists postgis;

-- ---------- profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  city text,
  home geography(Point, 4326),
  relationship_stage text check (relationship_stage in ('first-date','dating','committed','married','anniversary')),
  partner_prefs jsonb not null default '{}'::jsonb,
  default_budget integer check (default_budget >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- cached external places ----------
create table if not exists public.places (
  id text primary key,                     -- e.g. osm-n123, tm-abc
  source text not null,                    -- osm | ticketmaster | foursquare | curated
  external_id text not null,
  name text not null,
  category text not null,
  kind text,
  geo geography(Point, 4326) not null,
  price_level smallint check (price_level between 1 and 4),
  raw jsonb,
  fetched_at timestamptz not null default now()
);
create index if not exists places_geo_idx on public.places using gist (geo);

-- ---------- curated + community date spots ----------
create table if not exists public.date_spots (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  geo geography(Point, 4326) not null,
  tags text[] not null default '{}',       -- 'sunset view', 'parking', 'picnic'
  alcohol_allowed boolean,                 -- null = unknown; show disclaimer
  best_time text,
  verified boolean not null default false,
  submitted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists date_spots_geo_idx on public.date_spots using gist (geo);

-- ---------- events cache ----------
create table if not exists public.events_cache (
  id text primary key,
  area_key text not null,                  -- rounded lat/lon + date
  payload jsonb not null,
  expires_at timestamptz not null
);
create index if not exists events_cache_area_idx on public.events_cache (area_key);

-- ---------- itineraries ----------
create table if not exists public.itineraries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  date date not null,
  total_budget integer,
  occasion text,
  status text not null default 'planned' check (status in ('draft','planned','done')),
  share_token text unique,
  request jsonb,
  rating smallint check (rating between 1 and 5),
  memory text,
  created_at timestamptz not null default now()
);

create table if not exists public.itinerary_stops (
  id uuid primary key default gen_random_uuid(),
  itinerary_id uuid not null references public.itineraries (id) on delete cascade,
  "order" smallint not null,
  place_ref text not null,
  place_snapshot jsonb,
  start_time time,
  duration_min smallint,
  est_cost integer,
  actual_cost integer,
  notes text
);

-- ---------- community reviews ----------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  place_ref text not null,
  place_name text not null,
  author_name text not null default 'Great Date member',
  overall smallint not null check (overall between 1 and 5),
  romance_score smallint not null check (romance_score between 1 and 5),
  first_date_friendly boolean not null default false,
  noise text not null check (noise in ('quiet','moderate','loud')),
  value_score smallint not null check (value_score between 1 and 5),
  text text not null check (char_length(text) between 10 and 600),
  photos text[] not null default '{}',
  spent_amount integer check (spent_amount >= 0),
  moderation_status text not null default 'pending' check (moderation_status in ('pending','published','rejected')),
  moderation_reason text,
  created_at timestamptz not null default now()
);
create index if not exists reviews_place_idx on public.reviews (place_ref, moderation_status);

create table if not exists public.favorites (
  user_id uuid not null references auth.users (id) on delete cascade,
  place_ref text not null,
  place_snapshot jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, place_ref)
);

create table if not exists public.date_templates (
  id text primary key,
  title text not null,
  blurb text,
  stage text,
  vibes text[] not null default '{}',
  budget integer,
  notes text
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  review_id uuid references public.reviews (id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default now()
);

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.places enable row level security;
alter table public.date_spots enable row level security;
alter table public.events_cache enable row level security;
alter table public.itineraries enable row level security;
alter table public.itinerary_stops enable row level security;
alter table public.reviews enable row level security;
alter table public.favorites enable row level security;
alter table public.date_templates enable row level security;
alter table public.reports enable row level security;

-- profiles: own row only
create policy "profiles self" on public.profiles for all to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- public read for caches, spots and templates (writes happen server-side with the service role)
create policy "places read" on public.places for select to anon, authenticated using (true);
create policy "events read" on public.events_cache for select to anon, authenticated using (true);
create policy "templates read" on public.date_templates for select to anon, authenticated using (true);
create policy "spots read verified" on public.date_spots for select to anon, authenticated
  using (verified or submitted_by = (select auth.uid()));
create policy "spots submit" on public.date_spots for insert to authenticated
  with check (submitted_by = (select auth.uid()) and verified = false);

-- itineraries: owner only
create policy "itineraries owner" on public.itineraries for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "stops owner" on public.itinerary_stops for all to authenticated
  using (exists (select 1 from public.itineraries i where i.id = itinerary_id and i.user_id = (select auth.uid())))
  with check (exists (select 1 from public.itineraries i where i.id = itinerary_id and i.user_id = (select auth.uid())));

-- reviews: everyone reads published; authors read their own; new reviews must start as pending
create policy "reviews read published" on public.reviews for select to anon, authenticated
  using (moderation_status = 'published' or user_id = (select auth.uid()));
create policy "reviews insert pending" on public.reviews for insert to authenticated
  with check (user_id = (select auth.uid()) and moderation_status = 'pending' and moderation_reason is null);
create policy "reviews delete own" on public.reviews for delete to authenticated
  using (user_id = (select auth.uid()));

-- favorites: owner only
create policy "favorites owner" on public.favorites for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- reports: anyone signed in can file; only admins (service role) read
create policy "reports insert" on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));
