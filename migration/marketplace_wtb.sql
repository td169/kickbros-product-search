-- WTB quotes (Marketplace → WTB → To quote): one row per wanted item in a WTB post, with the
-- seller you'd buy it from (someone WTS in your groups), your quote, its status and your reply.
-- Run in the Supabase SQL editor; safe to run again. See CLAUDE.md, "WTB: to quote".
--
-- Already ran an earlier version? Run all of this again: the last lines add the seller columns.

create table if not exists marketplace_wtb (
  id uuid primary key default gen_random_uuid(),
  key text unique not null,          -- <post id>|<the want, folded>
  post_id uuid,
  want text,
  brand text,
  status text not null default 'new' check (status in ('new', 'quoted', 'won', 'lost', 'ignored')),
  link text,                         -- unused since 2026-12-18 (was the brand's own page)
  product_name text,                 -- unused since 2026-12-18
  fr_price numeric,                  -- unused since 2026-12-18
  uk_price numeric,                  -- unused since 2026-12-18
  quote_price numeric,               -- your quote: typed (price_source 'quote') or as it was when the status was set
  profit numeric,                    -- quote less the seller's price
  price_source text,                 -- quote = typed, seller = seller's price + your markup (older rows: catalog | google | typed | none)
  check_reasons text,                -- unused since 2026-12-18
  reply text,
  client_request_id uuid,            -- the client request made from it when won
  checked_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table marketplace_wtb enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'marketplace_wtb' and policyname = 'allow all') then
    create policy "allow all" on marketplace_wtb for all using (true) with check (true);
  end if;
end $$;

-- The seller you'd buy from (added 2026-12-18, when WTB stopped pricing from brand websites).
alter table marketplace_wtb add column if not exists seller_listing_id uuid;  -- the WTS listing (marketplace_posts.id)
alter table marketplace_wtb add column if not exists seller_key text;         -- which of its sellers
alter table marketplace_wtb add column if not exists seller_name text;
alter table marketplace_wtb add column if not exists seller_price numeric;    -- in £, typed; empty = the listing's price
