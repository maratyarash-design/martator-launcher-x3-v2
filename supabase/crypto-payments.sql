-- MARTATOR crypto checkout migration. Run once in Supabase SQL Editor.
alter table public.martator_payment_orders add column if not exists crypto_invoice_id text unique, add column if not exists payment_method text;
create or replace function public.complete_crypto_order(p_label text,p_invoice_id text,p_amount_rub numeric,p_key_hash text,p_key_plaintext text,p_payment_method text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_order public.martator_payment_orders%rowtype;
begin
 select * into v_order from public.martator_payment_orders where label=p_label for update;
 if not found then raise exception 'Unknown payment order'; end if;
 if v_order.status='paid' then
  if v_order.crypto_invoice_id=p_invoice_id then return jsonb_build_object('status','already_paid'); end if;
  raise exception 'Order already paid with another invoice';
 end if;
 if v_order.status<>'pending' then raise exception 'Order is not pending'; end if;
 if p_amount_rub<>v_order.amount_rub then raise exception 'Payment amount mismatch'; end if;
 if p_payment_method not in ('TON','USDT') then raise exception 'Unsupported crypto asset'; end if;
 insert into public.martator_licenses(key_hash,user_id,plan,status,expires_at)
 values(p_key_hash,v_order.user_id,v_order.plan,'active',case when v_order.plan='START' then now()+interval '30 days' when v_order.plan='PRO' then now()+interval '150 days' else null end);
 update public.martator_payment_orders set status='paid',crypto_invoice_id=p_invoice_id,paid_amount=p_amount_rub,currency='643',payment_method=p_payment_method,license_key=p_key_plaintext,paid_at=now() where id=v_order.id;
 return jsonb_build_object('status','paid');
end; $$;
revoke all on function public.complete_crypto_order(text,text,numeric,text,text,text) from public,anon,authenticated;
grant execute on function public.complete_crypto_order(text,text,numeric,text,text,text) to service_role;
