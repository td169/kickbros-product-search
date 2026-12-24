-- Lookbooks (Clients tab): PDFs of products and prices to send to clients.
-- Run once in the Supabase SQL editor (the app's anon key can't create tables).
-- Safe to run again: nothing is created twice and no data is touched.
--
-- Until this exists the app keeps lookbooks on the device that made them (localStorage) and
-- moves them in here by itself the next time the Clients tab loads.

create table if not exists lookbooks (
  id uuid primary key default gen_random_uuid(),   -- made by the app, so a device copy keeps its id
  title text,                                       -- on the cover
  subtitle text,                                    -- under the title (optional)
  footer text,                                      -- bottom of every page (optional)
  currency text default 'GBP' check (currency in ('GBP', 'EUR', 'USD', 'AED')),
  -- The pages in order. Each is a snapshot, so editing it never changes the catalog:
  --   { id, type: 'product', src: 'catalog' | 'custom', product_id, brand, name,
  --     price (GBP, whole pounds, null = "Price on request"), price_from, image_url,
  --     market_price, market_from (Goyard with client pricing: where its market price came from) }
  --   { id, type: 'section', title }
  items jsonb default '[]'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Added 2026-12-24: the lookbook's own settings, { per: products per page (1 to 6),
-- client: client pricing on }. Until this column exists the app keeps them on the device.
alter table lookbooks add column if not exists settings jsonb not null default '{}'::jsonb;

alter table lookbooks enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'lookbooks' and policyname = 'allow all') then
    create policy "allow all" on lookbooks for all using (true) with check (true);
  end if;
end $$;
