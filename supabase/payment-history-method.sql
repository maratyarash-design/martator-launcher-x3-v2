-- MARTATOR LAUNCHER X3: add payment method to payment history.
-- Run once in Supabase SQL Editor. Existing orders and payment records are preserved.
alter table public.martator_payment_orders
  add column if not exists payment_method text;
