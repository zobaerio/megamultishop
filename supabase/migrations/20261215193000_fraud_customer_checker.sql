-- Fraud customer checker (owner order 2026-12-15).
-- Authenticated users (resellers/admin) can check a customer phone number
-- and get ONLY aggregate order-history stats — never name/address/order
-- details. Rate limited to 60 checks per user per hour via a log table
-- (phone stored as sha256 hash, not plaintext).

-- Canonical BD mobile: 01XXXXXXXXX. Accepts +880..., 880..., 88...,
-- 01... and 1... forms, with spaces/dashes and Bengali digits.
-- Returns NULL for anything that is not a valid BD mobile.
create or replace function public.normalize_bd_phone(p_phone text)
returns text
language sql
immutable
as $$
  select case
    when d ~ '^01[3-9][0-9]{8}$' then d
    else null
  end
  from (
    select case
      when length(digits) = 13 and digits like '880%' then '0' || substr(digits, 4)
      when length(digits) = 12 and digits like '88%'  then '0' || substr(digits, 3)
      when length(digits) = 11                        then digits
      when length(digits) = 10 and digits like '1%'   then '0' || digits
      else digits
    end as d
    from (
      select regexp_replace(
               translate(coalesce(p_phone, ''), '০১২৩৪৫৬৭৮৯', '0123456789'),
               '[^0-9]', '', 'g'
             ) as digits
    ) s
  ) t
$$;

revoke all on function public.normalize_bd_phone(text) from public, anon, authenticated;

-- Fast aggregate lookup regardless of the format a phone was stored in.
create index if not exists orders_normalized_phone_idx
  on public.orders (public.normalize_bd_phone(phone));

create table if not exists public.fraud_check_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  phone_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists fraud_check_logs_user_time_idx
  on public.fraud_check_logs (user_id, created_at desc);

alter table public.fraud_check_logs enable row level security;
-- No policies: only the SECURITY DEFINER RPC below touches this table.
revoke all on table public.fraud_check_logs from public, anon, authenticated;

-- Aggregate-only fraud/risk check.
-- Risk thresholds:
--   no orders                                   -> new     (নতুন কাস্টমার)
--   returned >= 2                               -> risky   (ঝুঁকিপূর্ণ)
--   no decided orders yet, 3+ active orders     -> caution (সতর্ক)
--   no decided orders yet, <3 active            -> new
--   success rate >= 80%                         -> safe    (নিরাপদ)
--   success rate 50-79%                         -> caution (সতর্ক)
--   success rate < 50%                          -> risky   (ঝুঁকিপূর্ণ)
-- Success rate = delivered+completed / (delivered+completed+cancelled
--                +returned+refunded); active orders are excluded.
create or replace function public.check_customer_fraud(p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_phone text;
  v_total int; v_delivered int; v_cancelled int;
  v_returned int; v_refunded int; v_active int;
  v_decided int; v_rate int;
  v_level text; v_label text;
begin
  if v_uid is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  v_phone := public.normalize_bd_phone(p_phone);
  if v_phone is null then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;

  if (select count(*) from public.fraud_check_logs
      where user_id = v_uid and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'rate_limit_exceeded' using errcode = '54000';
  end if;

  insert into public.fraud_check_logs (user_id, phone_hash)
  values (v_uid, encode(sha256(convert_to(v_phone, 'UTF8')), 'hex'));

  select
    count(*)::int,
    count(*) filter (where order_status in ('delivered', 'completed'))::int,
    count(*) filter (where order_status = 'cancelled')::int,
    count(*) filter (where order_status = 'returned')::int,
    count(*) filter (where order_status = 'refunded')::int,
    count(*) filter (where order_status in
      ('pending', 'confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery'))::int
  into v_total, v_delivered, v_cancelled, v_returned, v_refunded, v_active
  from public.orders
  where public.normalize_bd_phone(phone) = v_phone;

  v_decided := v_delivered + v_cancelled + v_returned + v_refunded;
  v_rate := case when v_decided > 0
                 then round(v_delivered * 100.0 / v_decided)::int
                 else null end;

  if v_total = 0 then
    v_level := 'new';     v_label := 'নতুন কাস্টমার';
  elsif v_returned >= 2 then
    v_level := 'risky';   v_label := 'ঝুঁকিপূর্ণ';
  elsif v_decided = 0 then
    if v_active >= 3 then
      v_level := 'caution'; v_label := 'সতর্ক';
    else
      v_level := 'new';     v_label := 'নতুন কাস্টমার';
    end if;
  elsif v_rate >= 80 then
    v_level := 'safe';    v_label := 'নিরাপদ';
  elsif v_rate >= 50 then
    v_level := 'caution'; v_label := 'সতর্ক';
  else
    v_level := 'risky';   v_label := 'ঝুঁকিপূর্ণ';
  end if;

  return jsonb_build_object(
    'phone', v_phone,
    'total_orders', v_total,
    'delivered_count', v_delivered,
    'cancelled_count', v_cancelled,
    'returned_count', v_returned,
    'refunded_count', v_refunded,
    'pending_processing_count', v_active,
    'success_rate', v_rate,
    'risk_level', v_level,
    'risk_label', v_label
  );
end;
$$;

revoke all on function public.check_customer_fraud(text) from public, anon;
grant execute on function public.check_customer_fraud(text) to authenticated;
