-- MARTATOR Minecraft playtime. Run once in Supabase SQL Editor.
alter table public.profiles
  add column if not exists playtime_seconds bigint not null default 0,
  add column if not exists last_game_seen_at timestamptz;

create index if not exists profiles_playtime_seconds_idx
  on public.profiles(playtime_seconds desc);

grant select (playtime_seconds) on public.profiles to anon, authenticated;
