-- MARTATOR LAUNCHER X3: secure license storage for Cloudflare Pages Functions.
-- Run once in Supabase SQL Editor before using SUPER ADMIN or license activation.

create table if not exists public.martator_licenses (
  id uuid primary key default gen_random_uuid(),
  key_hash text not null unique check (key_hash ~ '^[a-f0-9]{64}$'),
  user_id uuid null references auth.users(id) on delete set null,
  plan text not null check (plan in ('START', 'PRO', 'ULTRA', 'LIFETIME')),
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_at timestamptz not null default now(),
  activated_at timestamptz null,
  expires_at timestamptz null
);

create index if not exists martator_licenses_user_id_idx
  on public.martator_licenses(user_id);
create index if not exists martator_licenses_status_idx
  on public.martator_licenses(status);

alter table public.martator_licenses enable row level security;
revoke all on table public.martator_licenses from anon, authenticated;
grant all on table public.martator_licenses to service_role;
