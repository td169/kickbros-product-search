-- Trip items: each trip keeps its own copy of each product (prices, sale price, quantity,
-- status, client), so the same product can be on several trips and editing one trip never
-- changes another trip or the catalog. See CLAUDE.md, "Trip items".
--
-- Run in the Supabase SQL editor, ONE STEP AT A TIME (select a step's text, then Run): the
-- editor only shows the last result of whatever you run.
--
--   Step 1  creates the empty table. Copies nothing.
--   Step 2  is the dry run: read-only, it changes nothing.
--   Step 3  copies every product that has a trip_label into trip_items.
--   Step 4  checks the copy: the same figures as step 2, read back from trip_items.
--
-- products.trip_label is NOT dropped or changed. Keep it until you've checked the trips.
-- Safe to run again: step 3 skips anything already copied.


-- ===== Step 1: the table ==================================================================

create table if not exists trip_items (
  id uuid primary key default gen_random_uuid(),
  trip_label text not null,
  product_id uuid references products(id) on delete set null,
  -- The product's name and brand when it was added, so a trip still shows what was bought
  -- even if the product is later deleted from the catalog.
  product_name text,
  brand text,
  fr_price numeric,
  uk_price numeric,
  sale_price numeric,
  quantity int not null default 1,
  status text not null default 'stock' check (status in ('stock', 'sold')),
  client_id uuid,   -- linked to clients(id) below, once the clients table exists
  notes text,
  profit numeric,
  total_profit numeric,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index if not exists trip_items_trip_label on trip_items (trip_label);
create index if not exists trip_items_product_id on trip_items (product_id);
create index if not exists trip_items_client_id on trip_items (client_id);
alter table trip_items enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'trip_items' and policyname = 'allow all') then
    create policy "allow all" on trip_items for all using (true) with check (true);
  end if;
end $$;
-- The client link: only possible once the Clients tables exist (migration/clients.sql). If
-- they don't yet, this does nothing, and clients.sql adds it when it's run.
do $$ begin
  if to_regclass('public.clients') is not null and not exists (
    select 1 from pg_constraint where conname = 'trip_items_client_id_fkey') then
    alter table trip_items add constraint trip_items_client_id_fkey
      foreign key (client_id) references clients(id) on delete set null;
  end if;
end $$;


-- ===== Step 2a (dry run): how many products there are =====================================
-- The app used to load only the newest 300 products, so anything older never showed on its
-- trip. hidden_from_app is how many that was.

select count(*) as products_total, greatest(count(*) - 300, 0) as hidden_from_app
from products;


-- ===== Step 2b (dry run): each trip now, and after the copy ===============================
-- items_now / revenue_now / profit_now: what products.trip_label says today (every row, not
-- just the 300 the app loaded). *_after: what trip_items will hold once step 3 has run.
-- They should match. hidden_by_old_limit: that trip's items the app wasn't showing.
-- Revenue and profit count sold items only, as the app does.

with src as (
  select p.id, p.trip_label, greatest(1, round(coalesce(p.quantity, 1)::numeric))::int as qty,
         case when p.status = 'sold' then 'sold' else 'stock' end as status,
         p.sale_price, p.profit, p.total_profit
  from products p
  where p.trip_label is not null and btrim(p.trip_label) <> ''
),
would_copy as (
  select s.trip_label, s.qty, s.status, s.sale_price, s.profit, s.total_profit
  from src s
  where not exists (select 1 from trip_items t where t.product_id = s.id and t.trip_label = s.trip_label)
),
after_copy as (
  select trip_label, quantity as qty, status, sale_price, profit, total_profit from trip_items
  union all
  select * from would_copy
),
now_agg as (
  select trip_label, count(*) as items, count(*) filter (where status = 'sold') as sold,
         round(coalesce(sum(sale_price * qty) filter (where status = 'sold'), 0)::numeric, 2) as revenue,
         round(coalesce(sum(coalesce(total_profit, profit * qty)) filter (where status = 'sold'), 0)::numeric, 2) as profit
  from src group by trip_label
),
after_agg as (
  select trip_label, count(*) as items, count(*) filter (where status = 'sold') as sold,
         round(coalesce(sum(sale_price * qty) filter (where status = 'sold'), 0)::numeric, 2) as revenue,
         round(coalesce(sum(coalesce(total_profit, profit * qty)) filter (where status = 'sold'), 0)::numeric, 2) as profit
  from after_copy group by trip_label
),
ranked as (
  select trip_label, row_number() over (order by created_at desc, id asc) as rn from products
),
hidden as (
  select trip_label, count(*) filter (where rn > 300) as hidden
  from ranked where trip_label is not null group by trip_label
)
select coalesce(n.trip_label, a.trip_label) as trip,
       n.items as items_now, a.items as items_after,
       n.sold as sold_now, a.sold as sold_after,
       n.revenue as revenue_now, a.revenue as revenue_after,
       n.profit as profit_now, a.profit as profit_after,
       coalesce(h.hidden, 0) as hidden_by_old_limit
from now_agg n
full join after_agg a on a.trip_label = n.trip_label
left join hidden h on h.trip_label = coalesce(n.trip_label, a.trip_label)
order by 1;


-- ===== Step 3: copy ======================================================================
-- One trip_items row per product with a trip_label, with that product's prices as they are
-- now. created_at is kept, so trips still sort by when items were added. The product's client
-- is read through to_jsonb so this also works when products has no client_id column (the
-- Clients tables not set up yet): it's just left empty then.

insert into trip_items (trip_label, product_id, product_name, brand, fr_price, uk_price, sale_price,
                        quantity, status, client_id, profit, total_profit, created_at, updated_at)
select p.trip_label, p.id, p.product_name, p.brand, p.eu_retail, p.uk_retail, p.sale_price,
       greatest(1, round(coalesce(p.quantity, 1)::numeric))::int,
       case when p.status = 'sold' then 'sold' else 'stock' end,
       (to_jsonb(p) ->> 'client_id')::uuid, p.profit, p.total_profit, coalesce(p.created_at, now()), now()
from products p
where p.trip_label is not null and btrim(p.trip_label) <> ''
  and not exists (select 1 from trip_items t where t.product_id = p.id and t.trip_label = p.trip_label);


-- ===== Step 4: check =====================================================================
-- Every trip should show the same numbers on both sides (now = products.trip_label,
-- in_trip_items = what the app reads from now on). A trip you've added items to since the
-- copy will have more on the trip_items side; that's expected.

with now_agg as (
  select trip_label, count(*) as items,
         round(coalesce(sum(sale_price * greatest(1, round(coalesce(quantity, 1)::numeric))::int) filter (where status = 'sold'), 0)::numeric, 2) as revenue,
         round(coalesce(sum(coalesce(total_profit, profit * greatest(1, round(coalesce(quantity, 1)::numeric))::int)) filter (where status = 'sold'), 0)::numeric, 2) as profit
  from products where trip_label is not null and btrim(trip_label) <> '' group by trip_label
),
items_agg as (
  select trip_label, count(*) as items,
         round(coalesce(sum(sale_price * quantity) filter (where status = 'sold'), 0)::numeric, 2) as revenue,
         round(coalesce(sum(coalesce(total_profit, profit * quantity)) filter (where status = 'sold'), 0)::numeric, 2) as profit
  from trip_items group by trip_label
)
select coalesce(n.trip_label, i.trip_label) as trip,
       n.items as items_now, i.items as in_trip_items,
       n.revenue as revenue_now, i.revenue as revenue_in_trip_items,
       n.profit as profit_now, i.profit as profit_in_trip_items
from now_agg n full join items_agg i on i.trip_label = n.trip_label
order by 1;
