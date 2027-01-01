-- Store the Ed25519 private key separately in Supabase Vault; never commit it.
-- The Cloudflare Pages license endpoint calls this RPC using service_role only.
create or replace function public.martator_get_entitlement_signing_key()
returns text
language sql
security definer
set search_path = ''
as $$
  select decrypted_secret
  from vault.decrypted_secrets
  where name = 'martator_entitlement_ed25519_private_key'
  limit 1;
$$;

revoke all on function public.martator_get_entitlement_signing_key() from public, anon, authenticated;
grant execute on function public.martator_get_entitlement_signing_key() to service_role;

comment on function public.martator_get_entitlement_signing_key() is
  'Returns the MARTATOR Ed25519 entitlement signing key to trusted service_role callers only.';
