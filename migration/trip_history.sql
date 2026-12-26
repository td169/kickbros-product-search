-- A permanent record of every change to a trip's items, kept by the database itself.
--
-- Run once in Supabase's SQL editor (the app's anon key can't create tables). Safe to run again.
--
-- Every item added to a trip, every edit (price, sale price, quantity, status, client, notes,
-- name) and every removal is written to trip_items_history by a trigger on trip_items, with the
-- whole row before and after. The app can't skip it, and it can't change or delete it: the
-- table only has a read policy, so the history can only grow. Trip Detail → History lists a
-- trip's changes, puts a removed item back and changes an edit back.
--
-- Step 3 also records every item as it is when you run this ('snapshot'), so the history starts
-- with the full state of every trip.

-- ===== Step 1: the table ===================================================================

create table if not exists trip_items_history (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  action text not null check (action in ('snapshot', 'add', 'edit', 'remove')),
  trip_label text,
  item_id uuid,
  old_row jsonb,
  new_row jsonb
);
create index if not exists trip_items_history_trip on trip_items_history (trip_label, at desc);
create index if not exists trip_items_history_item on trip_items_history (item_id, at desc);

alter table trip_items_history enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'trip_items_history' and policyname = 'history read') then
    create policy "history read" on trip_items_history for select using (true);
  end if;
end $$;
-- No insert, update or delete policy on purpose: only the trigger below writes to it.

-- ===== Step 2: the trigger =================================================================

create or replace function log_trip_item_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into trip_items_history (action, trip_label, item_id, new_row)
    values ('add', new.trip_label, new.id, to_jsonb(new));
    return new;
  elsif tg_op = 'UPDATE' then
    -- A save that changed nothing but updated_at isn't a change.
    if (to_jsonb(old) - 'updated_at') is distinct from (to_jsonb(new) - 'updated_at') then
      insert into trip_items_history (action, trip_label, item_id, old_row, new_row)
      values ('edit', new.trip_label, new.id, to_jsonb(old), to_jsonb(new));
    end if;
    return new;
  else
    insert into trip_items_history (action, trip_label, item_id, old_row)
    values ('remove', old.trip_label, old.id, to_jsonb(old));
    return old;
  end if;
end $$;

drop trigger if exists trip_items_history_trg on trip_items;
create trigger trip_items_history_trg
  after insert or update or delete on trip_items
  for each row execute function log_trip_item_change();

-- ===== Step 3: today's state, as the history's starting point ==============================
-- Only the first time: run again, it adds nothing.

insert into trip_items_history (action, trip_label, item_id, new_row)
select 'snapshot', t.trip_label, t.id, to_jsonb(t)
from trip_items t
where not exists (select 1 from trip_items_history where action = 'snapshot');

-- ===== Check ===============================================================================

select action, count(*) from trip_items_history group by action order by action;
