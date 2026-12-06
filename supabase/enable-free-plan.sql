-- Allow FREE licenses and prevent multiple FREE entitlements per account.
alter table public.martator_licenses
  drop constraint if exists martator_licenses_plan_check;

alter table public.martator_licenses
  add constraint martator_licenses_plan_check
  check (plan in ('FREE', 'START', 'PRO', 'ULTRA', 'LIFETIME'));

create unique index if not exists martator_licenses_one_free_per_user_idx
  on public.martator_licenses(user_id)
  where plan = 'FREE' and user_id is not null;
