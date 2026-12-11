-- MARTATOR game playtime tracking.
-- Run once in Supabase SQL Editor.
alter table public.profiles
  add column if not exists playtime_seconds bigint not null default 0,
  add column if not exists last_game_seen_at timestamptz;

alter table public.profiles
  alter column playtime_seconds set default 0;

update public.profiles
set playtime_seconds = 0
where playtime_seconds is null;

alter table public.profiles
  alter column playtime_seconds set not null;

grant select, update on table public.profiles to service_role;
