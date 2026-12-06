-- Run once in Supabase Dashboard -> SQL Editor.
-- Raises the existing public avatars bucket upload limit to 20 MiB.
update storage.buckets
set file_size_limit = 20971520,
    allowed_mime_types = array['image/jpeg','image/png','image/webp']
where id = 'avatars';

-- If the avatars bucket does not exist yet, create it:
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 20971520, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
