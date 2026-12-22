-- KickBros Content: the weekly scout's pitches, the daily options, the slides' edits, our own
-- photos, and a copy of the KickBros Backlog sheet's tabs. See CLAUDE.md, "Content".
--
-- Run once in the Supabase SQL editor (the anon key can't create tables). Safe to run again:
-- everything is "if not exists", and policies are only added when missing.

-- Players and Sources: the sheet is where we edit these; the scout reads them at the start of
-- every run (content-sheets "pull") and only ever adds new Watchlist players back.
create table if not exists content_players (
  name text primary key,
  instagram text,
  frequency text,                 -- Weekly / Monthly / Watchlist
  notes text,
  sightings_count text,           -- the sheet's own count, as read
  in_sheet boolean not null default true,  -- false: a new Watchlist player the scout added, not written to the sheet yet
  sheet_row int,
  updated_at timestamptz default now()
);

create table if not exists content_sources (
  name text primary key,
  type text,
  url text,
  notes text,
  sheet_row int,
  updated_at timestamptz default now()
);

-- Sightings (and the Archive tab: archived = true). Columns follow the sheet's.
create table if not exists content_sightings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  build_it boolean not null default false,
  spotted text,                   -- as the sheet writes it: "12 Dec 2026", "Older photo (reposted 15 Dec 2026)"
  spotted_on date,                -- the publish date, when known
  player text,
  what text,
  where_seen text,
  link text,
  photo_credit text,
  priority text,
  status text,
  used_in_post text,
  notes text,
  logged_on text,                 -- "17 Dec 2026", text like the sheet (Weekly Runs reads it as text)
  archived boolean not null default false,
  pitch_id uuid,
  sort int
);
create index if not exists content_sightings_player on content_sightings (player);
create index if not exists content_sightings_pitch on content_sightings (pitch_id);

create table if not exists content_celebrities (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  spotted text,
  person text,
  who text,
  what text,
  where_seen text,
  link text,
  photo_credit text,
  notes text,
  logged_on text,
  sort int
);

-- Items: built items, one row each (the only place links live in the sheet).
create table if not exists content_items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  player text,
  item text,
  brand text,
  link text,
  uk_price text,
  availability text,              -- the sheet's "Can you buy it?"
  alt_item text,
  alt_link text,
  alt_price text,
  our_price text,
  used_in_post text,
  photo_credit text,
  notes text,
  url_uk text,
  url_fr text,
  status text,                    -- Built / In store only / Can't link / Needs photo / Archive
  fact text,
  fact_source text,
  product_id uuid,                -- the catalog product (products.id) it was priced as
  pitch_id uuid,
  sort int
);
create index if not exists content_items_pitch on content_items (pitch_id);

create table if not exists content_post_ideas (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  post text,
  type text,
  status text,                    -- Idea / Approved / In production / Posted / Dropped
  players_items text,
  hook text,
  photos text,
  notes text,
  pitch_id uuid,
  sort int
);
create index if not exists content_post_ideas_pitch on content_post_ideas (pitch_id);

-- Pitches: one player (usually) + photos + every item identified in them + a hook + a format.
create table if not exists content_pitches (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  run_id uuid,
  player text not null,
  players text[] not null default '{}',
  club text,
  age int,
  format text,                    -- Fit File / Collection / Brand Edit / Colour Issue / Versus / Top 5
  hook text,
  priority int not null default 2,  -- 1 high, 2 medium, 3 low
  spotted_on date,
  status text not null default 'available' check (status in ('available', 'picked', 'posted', 'archived')),
  pinned_date date,
  picked_date date,
  posted_at timestamptz,
  archived_at timestamptz,
  photos jsonb not null default '[]'::jsonb,  -- [{ path, credit, platform, source_url, w, h }]
  items jsonb not null default '[]'::jsonb,   -- see CLAUDE.md, "Content"
  cover jsonb not null default '{}'::jsonb,
  post jsonb not null default '{}'::jsonb,    -- the review screen's edits
  caption text,
  notes text
);
create index if not exists content_pitches_status on content_pitches (status);

-- Each day's three options (so every device shows the same three) and what was picked.
create table if not exists content_days (
  day date primary key,
  option_ids uuid[] not null default '{}',
  picked_id uuid,
  skipped boolean not null default false,
  updated_at timestamptz default now()
);

-- One row per scout run: what it found and what it cost. The Hub shows the newest.
create table if not exists content_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  limit_pitches int,
  pool_before int,
  rolled_over int,
  pitches_added int,
  players int,
  apify_usd numeric,
  serper_searches int,
  summary text,
  details jsonb not null default '{}'::jsonb
);
create index if not exists content_runs_started on content_runs (started_at desc);

-- Instagram posts the scout has already looked at, so a later run doesn't read them again.
create table if not exists content_seen_posts (
  short_code text primary key,
  account text,
  posted_at timestamptz,
  seen_at timestamptz default now()
);

-- Our own photos (KickBros card in shot), for the closing "Sourced & similar" slide.
create table if not exists content_our_photos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  path text not null,
  brand text not null,
  item text,
  w int,
  h int
);

-- What each sheet tab held just before the Hub overwrote it (the newest 20 per tab are kept).
create table if not exists content_sheet_snapshots (
  id bigserial primary key,
  taken_at timestamptz default now(),
  tab text not null,
  rows jsonb not null
);

do $$
declare t text;
begin
  foreach t in array array['content_players', 'content_sources', 'content_sightings', 'content_celebrities',
    'content_items', 'content_post_ideas', 'content_pitches', 'content_days', 'content_runs',
    'content_seen_posts', 'content_our_photos', 'content_sheet_snapshots']
  loop
    execute format('alter table %I enable row level security', t);
    if not exists (select 1 from pg_policies where tablename = t and policyname = 'allow all') then
      execute format('create policy "allow all" on %I for all using (true) with check (true)', t);
    end if;
  end loop;
end $$;

-- Two PRIVATE Storage buckets: nothing in them has a public address. The app reads them with the
-- anon key (download), like the rest of its data.
--   content-photos: the photos the scout saved for each pitch (other people's photos: kept only
--                   for building posts, never in the repo)
--   our-photos:     our own item photos for the closing slide
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('content-photos', 'content-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('our-photos', 'our-photos', false, 10485760, array['image/jpeg'])
on conflict (id) do nothing;

do $$
declare b text; op text;
begin
  foreach b in array array['content-photos', 'our-photos']
  loop
    foreach op in array array['insert', 'select', 'update', 'delete']
    loop
      if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                     and policyname = b || ' anon ' || op) then
        if op = 'insert' then
          execute format('create policy %I on storage.objects for insert to anon with check (bucket_id = %L)', b || ' anon ' || op, b);
        elsif op = 'update' then
          execute format('create policy %I on storage.objects for update to anon using (bucket_id = %L) with check (bucket_id = %L)', b || ' anon ' || op, b, b);
        else
          execute format('create policy %I on storage.objects for %s to anon using (bucket_id = %L)', b || ' anon ' || op, op, b);
        end if;
      end if;
    end loop;
  end loop;
end $$;
