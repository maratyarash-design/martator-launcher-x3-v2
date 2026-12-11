-- MARTATOR private singleplayer-world invitations.
-- All reads/writes go through the authenticated Cloudflare API using the Supabase service role.
create table if not exists public.martator_game_sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete cascade,
  join_address text,
  minecraft_version text not null default '1.21.1',
  loader text not null default 'fabric',
  status text not null default 'active' check (status in ('active','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists martator_game_sessions_host_active_idx
  on public.martator_game_sessions(host_id, expires_at desc)
  where status = 'active';

create table if not exists public.martator_game_invites (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.martator_game_sessions(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint martator_game_invites_not_self check (sender_id <> recipient_id)
);

create index if not exists martator_game_invites_recipient_pending_idx
  on public.martator_game_invites(recipient_id, created_at desc)
  where status = 'pending';

create index if not exists martator_game_invites_session_idx
  on public.martator_game_invites(session_id);

alter table public.martator_game_sessions enable row level security;
alter table public.martator_game_invites enable row level security;

-- No client-side policies are granted: service-role API access only.
revoke all on public.martator_game_sessions from anon, authenticated;
revoke all on public.martator_game_invites from anon, authenticated;
grant all on public.martator_game_sessions to service_role;
grant all on public.martator_game_invites to service_role;
