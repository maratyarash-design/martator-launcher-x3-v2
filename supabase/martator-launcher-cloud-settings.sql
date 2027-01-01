-- Private cloud backup for MARTATOR Launcher preferences.
-- The Cloudflare API authenticates the user and accesses this table with service_role.
create table if not exists public.martator_launcher_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint martator_launcher_settings_object check (jsonb_typeof(settings) = 'object'),
  constraint martator_launcher_settings_size check (octet_length(settings::text) <= 65536)
);

alter table public.martator_launcher_settings enable row level security;
revoke all on table public.martator_launcher_settings from anon, authenticated;
grant select, insert, update, delete on table public.martator_launcher_settings to service_role;

comment on table public.martator_launcher_settings is
  'Private per-account MARTATOR Launcher settings; accessible only through the authenticated Cloudflare API.';
