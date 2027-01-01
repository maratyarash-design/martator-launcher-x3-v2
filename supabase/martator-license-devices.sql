-- Device bindings for MARTATOR Launcher X3.
-- Only the server-side service_role may read or mutate these rows.
create table if not exists public.martator_license_devices (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null references public.martator_licenses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null check (char_length(device_id) between 16 and 128),
  device_name text not null default 'MARTATOR device',
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  constraint martator_license_devices_license_device_unique unique (license_id, device_id)
);
create index if not exists martator_license_devices_user_license_idx
  on public.martator_license_devices(user_id, license_id);
create index if not exists martator_license_devices_active_idx
  on public.martator_license_devices(license_id, last_seen_at desc)
  where revoked_at is null;
alter table public.martator_license_devices enable row level security;
revoke all on public.martator_license_devices from anon, authenticated;
grant all on public.martator_license_devices to service_role;
