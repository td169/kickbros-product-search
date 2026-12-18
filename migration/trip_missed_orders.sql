-- Missed orders for "Perfect conditions" on each trip: orders that should have happened, with
-- why they didn't. Trip-only: never in the catalog, stock counts or the trip's real totals.
-- Run once in the Supabase SQL editor. See CLAUDE.md, "Perfect conditions".

create table if not exists trip_missed_orders (
  id uuid primary key default gen_random_uuid(),
  trip_label text not null,
  product_id uuid references products(id) on delete set null,   -- when picked from the catalog or a known link
  item_name text,
  item_url text,
  brand text,
  client_id uuid,   -- linked to clients(id) below, once the clients table exists
  fr_price numeric,
  uk_price numeric,
  expected_sale_price numeric,   -- each
  expected_profit numeric,       -- each
  quantity int not null default 1,
  reason text not null default 'other' check (reason in (
    'out_of_stock', 'price_too_high', 'client_dropped', 'not_found',
    'detaxe_refused', 'no_time', 'budget', 'other')),
  note text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index if not exists trip_missed_orders_trip_label on trip_missed_orders (trip_label);
alter table trip_missed_orders enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'trip_missed_orders' and policyname = 'allow all') then
    create policy "allow all" on trip_missed_orders for all using (true) with check (true);
  end if;
end $$;
-- The client link: only possible once the Clients tables exist (migration/clients.sql). If
-- they don't yet, this does nothing, and clients.sql adds it when it's run.
do $$ begin
  if to_regclass('public.clients') is not null and not exists (
    select 1 from pg_constraint where conname = 'trip_missed_orders_client_id_fkey') then
    alter table trip_missed_orders add constraint trip_missed_orders_client_id_fkey
      foreign key (client_id) references clients(id) on delete set null;
  end if;
end $$;
