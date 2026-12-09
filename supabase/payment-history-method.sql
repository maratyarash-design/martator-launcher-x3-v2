-- MARTATOR LAUNCHER X3: persist payment method for paid orders.
-- Run once in Supabase SQL Editor. Existing orders are preserved.

alter table public.martator_payment_orders
  add column if not exists payment_method text;

drop function if exists public.complete_yoomoney_order(text,text,numeric,text,text,text);

create or replace function public.complete_yoomoney_order(
  p_label text,
  p_operation_id text,
  p_amount numeric,
  p_currency text,
  p_key_hash text,
  p_key_plaintext text,
  p_payment_method text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.martator_payment_orders%rowtype;
begin
  select * into v_order
  from public.martator_payment_orders
  where label = p_label
  for update;

  if not found then
    raise exception 'Unknown payment order';
  end if;

  if v_order.status = 'paid' then
    if v_order.operation_id = p_operation_id then
      return jsonb_build_object('status', 'already_paid');
    end if;
    raise exception 'Order already paid with another operation';
  end if;

  if v_order.status <> 'pending' then
    raise exception 'Order is not pending';
  end if;

  if p_currency <> '643' or p_amount <> v_order.amount_rub then
    raise exception 'Payment amount or currency mismatch';
  end if;

  if p_payment_method not in ('ЮMoney', 'Банковская карта') then
    raise exception 'Unknown payment method';
  end if;

  insert into public.martator_licenses
    (key_hash, user_id, plan, status, expires_at)
  values (
    p_key_hash,
    v_order.user_id,
    v_order.plan,
    'active',
    case
      when v_order.plan = 'START' then now() + interval '30 days'
      when v_order.plan = 'PRO' then now() + interval '150 days'
      else null
    end
  );

  update public.martator_payment_orders
  set status = 'paid',
      operation_id = p_operation_id,
      paid_amount = p_amount,
      currency = p_currency,
      payment_method = p_payment_method,
      license_key = p_key_plaintext,
      paid_at = now()
  where id = v_order.id;

  return jsonb_build_object('status', 'paid');
end;
$$;

revoke all on function public.complete_yoomoney_order(text,text,numeric,text,text,text,text)
  from public, anon, authenticated;
grant execute on function public.complete_yoomoney_order(text,text,numeric,text,text,text,text)
  to service_role;
