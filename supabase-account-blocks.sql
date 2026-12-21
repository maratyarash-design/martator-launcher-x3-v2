-- MARTATOR LAUNCHER X3: account blocking.
-- Run once in Supabase SQL Editor. Only Cloudflare Pages service_role may access this table.
create table if not exists public.martator_account_blocks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  reason text null,
  blocked_at timestamptz not null default now(),
  blocked_by uuid null references auth.users(id) on delete set null
);
create index if not exists martator_account_blocks_email_idx
  on public.martator_account_blocks (lower(email));
alter table public.martator_account_blocks enable row level security;
revoke all on table public.martator_account_blocks from anon, authenticated;
grant all on table public.martator_account_blocks to service_role;
