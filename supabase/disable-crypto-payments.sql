-- Disable legacy TON/USDT checkout in Supabase.
-- Run once in the Supabase SQL Editor after the website deployment.
-- Payment order history is preserved; only the crypto completion RPC is removed.
drop function if exists public.complete_crypto_order(text,text,numeric,text,text,text);
