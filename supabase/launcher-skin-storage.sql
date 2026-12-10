-- MARTATOR Launcher cloud skin sync.
-- Run once in Supabase SQL Editor. The bucket is private; users can only access
-- objects stored under their own Auth UUID folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('martator-skins', 'martator-skins', false, 2097152, array['image/png'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "MARTATOR skins read own" on storage.objects;
create policy "MARTATOR skins read own"
on storage.objects for select to authenticated
using (
  bucket_id = 'martator-skins'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "MARTATOR skins upload own" on storage.objects;
create policy "MARTATOR skins upload own"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'martator-skins'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "MARTATOR skins update own" on storage.objects;
create policy "MARTATOR skins update own"
on storage.objects for update to authenticated
using (
  bucket_id = 'martator-skins'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
)
with check (
  bucket_id = 'martator-skins'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "MARTATOR skins delete own" on storage.objects;
create policy "MARTATOR skins delete own"
on storage.objects for delete to authenticated
using (
  bucket_id = 'martator-skins'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);
