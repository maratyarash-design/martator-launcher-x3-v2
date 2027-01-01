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

-- Serialize device binding per license so concurrent launches cannot exceed the slot cap.
create or replace function public.martator_bind_license_device(
  p_license_id uuid,
  p_user_id uuid,
  p_device_id text,
  p_device_name text,
  p_device_limit integer default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_device public.martator_license_devices%rowtype;
  v_count integer := 0;
begin
  if p_device_id is null or char_length(p_device_id) < 16 or char_length(p_device_id) > 128 then
    raise exception 'Invalid device identifier';
  end if;
  if p_device_limit is not null and (p_device_limit < 1 or p_device_limit > 100) then
    raise exception 'Invalid device limit';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_license_id::text, 0));
  select * into v_device from public.martator_license_devices
  where license_id = p_license_id and user_id = p_user_id and device_id = p_device_id for update;
  select count(*)::integer into v_count from public.martator_license_devices
  where license_id = p_license_id and user_id = p_user_id and revoked_at is null;

  if v_device.id is not null and v_device.revoked_at is null then
    update public.martator_license_devices
    set device_name = left(coalesce(p_device_name, 'MARTATOR device'), 80), last_seen_at = now()
    where id = v_device.id;
    return jsonb_build_object('ok', true, 'activeDevices', v_count);
  end if;
  if p_device_limit is not null and v_count >= p_device_limit then
    return jsonb_build_object('ok', false, 'activeDevices', v_count);
  end if;
  if v_device.id is not null then
    update public.martator_license_devices
    set device_name = left(coalesce(p_device_name, 'MARTATOR device'), 80), last_seen_at = now(), revoked_at = null
    where id = v_device.id;
  else
    insert into public.martator_license_devices
      (license_id, user_id, device_id, device_name, first_seen_at, last_seen_at)
    values
      (p_license_id, p_user_id, p_device_id, left(coalesce(p_device_name, 'MARTATOR device'), 80), now(), now());
  end if;
  return jsonb_build_object('ok', true, 'activeDevices', v_count + 1);
end;
$$;
revoke all on function public.martator_bind_license_device(uuid, uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.martator_bind_license_device(uuid, uuid, text, text, integer) to service_role;
