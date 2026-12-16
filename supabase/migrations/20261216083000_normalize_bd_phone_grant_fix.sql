-- Fix: reseller/customer order insert failed with
-- "permission denied for function normalize_bd_phone".
-- Root cause: 20261215193000 revoked EXECUTE from anon/authenticated
-- but also created expression index orders_normalized_phone_idx on
-- orders(normalize_bd_phone(phone)). Index maintenance evaluates the
-- function as the inserting/updating role, so every order insert by
-- anon/authenticated was denied.
-- normalize_bd_phone is a pure immutable string normalizer (no table
-- access, no data leak), so granting EXECUTE is safe.
grant execute on function public.normalize_bd_phone(text) to anon, authenticated;
