-- The private bucket the nightly backup (.github/workflows/backup.yml) writes to.
-- Run once in the Supabase SQL editor. See CLAUDE.md, "Backups".
--
-- Private (public = false) and with NO policies, on purpose: the app's anon key can't list,
-- read or write it. Only the service key, kept as the GitHub Actions secret
-- SUPABASE_SERVICE_KEY, can (it bypasses row-level security). 50 MB per file is the free
-- plan's upload limit.

insert into storage.buckets (id, name, public, file_size_limit)
values ('backups', 'backups', false, 52428800)
on conflict (id) do update set public = false;

-- Check: every storage policy should name its own bucket (lookup-images, marketplace-images).
-- One that doesn't (no bucket_id in qual / with_check) would also open "backups" to anon.
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'storage' and tablename = 'objects';
