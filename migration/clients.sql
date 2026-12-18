-- Clients tab: clients, their requests, and the client link on catalog products, trip items
-- and missed orders. See CLAUDE.md, "Clients".
--
-- Run in the Supabase SQL editor. All of it at once is fine, and it's safe to run again: it
-- only adds what isn't there yet and never changes or deletes a row.
--
-- trip_items.sql and trip_missed_orders.sql work without this; whichever is run second adds
-- the client link between them.

-- ===== Clients =============================================================================
create table if not exists clients (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  name text not null,
  whatsapp text,
  email text,
  source text,
  status text default 'active' check (status in ('active', 'inactive', 'prospect')),
  notes text,
  is_vip boolean default false,
  birthday date,
  referred_by uuid references clients(id) on delete set null,
  last_contact_at timestamptz,
  stats jsonb default '{}'::jsonb
);
alter table clients enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'clients' and policyname = 'allow all') then
    create policy "allow all" on clients for all using (true) with check (true);
  end if;
end $$;

-- ===== Client requests (what a client asked for) ==========================================
create table if not exists client_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  client_id uuid references clients(id) not null,
  item_description text,
  brand text,
  budget numeric,
  deposit_status text default 'unpaid' check (deposit_status in ('unpaid', 'deposit_paid', 'paid_in_full')),
  fulfilled boolean default false,
  -- set null, so deleting a product from the catalog never fails because a request points at it
  linked_product_id uuid references products(id) on delete set null
);
create index if not exists client_requests_client_id on client_requests (client_id);
alter table client_requests enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'client_requests' and policyname = 'allow all') then
    create policy "allow all" on client_requests for all using (true) with check (true);
  end if;
end $$;

-- ===== The client link on catalog products ================================================
alter table products add column if not exists client_id uuid;
create index if not exists products_client_id on products (client_id);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'products_client_id_fkey') then
    alter table products add constraint products_client_id_fkey
      foreign key (client_id) references clients(id) on delete set null;
  end if;
end $$;

-- ===== The client link on trip items and missed orders, if those tables are set up already ==
do $$ begin
  if to_regclass('public.trip_items') is not null and not exists (
    select 1 from pg_constraint where conname = 'trip_items_client_id_fkey') then
    alter table trip_items add constraint trip_items_client_id_fkey
      foreign key (client_id) references clients(id) on delete set null;
  end if;
  if to_regclass('public.trip_missed_orders') is not null and not exists (
    select 1 from pg_constraint where conname = 'trip_missed_orders_client_id_fkey') then
    alter table trip_missed_orders add constraint trip_missed_orders_client_id_fkey
      foreign key (client_id) references clients(id) on delete set null;
  end if;
end $$;
