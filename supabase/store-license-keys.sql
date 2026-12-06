-- MARTATOR LAUNCHER X3: store issued key text for the authenticated owner's My Keys list.
-- The API reads this column only with the server-side service role.
alter table public.martator_licenses
  add column if not exists license_key text;

comment on column public.martator_licenses.license_key is
  'Issued license key; returned only by authenticated server API to its owning account.';
