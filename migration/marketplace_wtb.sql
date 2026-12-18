-- WTB quotes (Marketplace → WTB → To quote): one row per wanted item in a WTB post, with the
-- brand page and prices found for it, your quote, its status and your reply. Run once in the
-- Supabase SQL editor. See CLAUDE.md, "WTB: to quote".

create table if not exists marketplace_wtb (
  id uuid primary key default gen_random_uuid(),
  key text unique not null,          -- <post id>|<the want, folded>
  post_id uuid,
  want text,
  brand text,
  status text not null default 'new' check (status in ('new', 'quoted', 'won', 'lost', 'ignored')),
  link text,                         -- the brand's own page found for it
  product_name text,
  fr_price numeric,
  uk_price numeric,
  quote_price numeric,               -- what you'd quote (normal pricing, or typed)
  profit numeric,
  price_source text,                 -- catalog | google | typed | none
  check_reasons text,                -- why to check it before quoting, '; '-separated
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
