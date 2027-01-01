-- MARTATOR Friends: run this once in Supabase SQL Editor.
create table if not exists public.martator_friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  addressee_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  constraint martator_friendships_not_self check (requester_id <> addressee_id),
  constraint martator_friendships_unique_direction unique (requester_id, addressee_id)
);
create index if not exists martator_friendships_requester_idx on public.martator_friendships(requester_id, status);
create index if not exists martator_friendships_addressee_idx on public.martator_friendships(addressee_id, status);
alter table public.martator_friendships enable row level security;
revoke all on table public.martator_friendships from anon, authenticated;
grant select, insert, update, delete on table public.martator_friendships to service_role;

-- The Friends API accesses this table with the server-side service role.
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.martator_friendships to service_role;
grant select on table public.profiles to service_role;
alter table public.profiles add column if not exists banner_url text;

-- Restore banners uploaded before the public-profile feature was added.
update public.profiles p
set banner_url = nullif(u.raw_user_meta_data->>'banner_url', '')
from auth.users u
where u.id = p.id
  and (p.banner_url is null or p.banner_url = '')
  and nullif(u.raw_user_meta_data->>'banner_url', '') is not null;

-- Ensure existing accounts can be discovered by their public display name.
insert into public.profiles (id, display_name, avatar_url)
select u.id,
       coalesce(nullif(u.raw_user_meta_data->>'display_name',''),
                nullif(u.raw_user_meta_data->>'full_name',''),
                split_part(coalesce(u.email,''),'@',1),
                'Игрок'),
       nullif(u.raw_user_meta_data->>'avatar_url','')
from auth.users u
on conflict (id) do nothing;

-- Create a public profile row for new accounts, without exposing email addresses.
create or replace function public.martator_create_profile_for_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'display_name',''),
             nullif(new.raw_user_meta_data->>'full_name',''),
             split_part(coalesce(new.email,''),'@',1),
             'Игрок'),
    nullif(new.raw_user_meta_data->>'avatar_url','')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists martator_create_profile_after_signup on auth.users;
create trigger martator_create_profile_after_signup
after insert on auth.users
for each row execute procedure public.martator_create_profile_for_new_user();

 
-- Unique public MARTATOR IDs for friend requests (safe to share; not an auth UUID).
alter table public.profiles add column if not exists friend_code text;
update public.profiles
set friend_code = 'MTR-' || upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 10))
where friend_code is null or friend_code = '';
alter table public.profiles alter column friend_code set default ('MTR-' || upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 10)));
create unique index if not exists profiles_friend_code_unique on public.profiles(friend_code);


-- Player presence: updated by the authenticated MARTATOR heartbeat endpoint.
alter table public.profiles add column if not exists last_seen_at timestamptz;
create index if not exists profiles_last_seen_at_idx on public.profiles(last_seen_at);
