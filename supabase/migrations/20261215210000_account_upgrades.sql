-- Account page upgrades (2026-12-15): phone OTP verification, login
-- history, account deletion requests, coupon wallet RPC.
-- NOTE: site_settings has public SELECT — SMS API secrets must NEVER go
-- there. SMS sending reads edge-function secrets SMS_API_URL /
-- SMS_API_KEY / SMS_SENDER_ID (owner sets them in Supabase dashboard).

-- 1) Phone verification state on profile
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS phone_verified_number TEXT;

-- OTP codes: hashed only, no client access at all (RPC/edge only).
CREATE TABLE IF NOT EXISTS public.phone_otps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  phone TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.phone_otps ENABLE ROW LEVEL SECURITY;
-- No policies: anon/authenticated get nothing; service_role + definer RPCs only.
CREATE INDEX IF NOT EXISTS phone_otps_user_idx ON public.phone_otps (user_id, created_at DESC);

-- Verify an OTP code for the signed-in user. Max 5 attempts, 10-min expiry.
CREATE OR REPLACE FUNCTION public.verify_phone_otp(_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _uid UUID := auth.uid();
  _otp public.phone_otps%ROWTYPE;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  SELECT * INTO _otp FROM public.phone_otps
   WHERE user_id = _uid AND consumed_at IS NULL
   ORDER BY created_at DESC LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'no_code'); END IF;
  IF _otp.expires_at < now() THEN RETURN jsonb_build_object('ok', false, 'error', 'expired'); END IF;
  IF _otp.attempts >= 5 THEN RETURN jsonb_build_object('ok', false, 'error', 'too_many_attempts'); END IF;
  IF encode(sha256(convert_to(_otp.phone || ':' || _code, 'UTF8')), 'hex') <> _otp.code_hash THEN
    UPDATE public.phone_otps SET attempts = attempts + 1 WHERE id = _otp.id;
    RETURN jsonb_build_object('ok', false, 'error', 'wrong_code',
      'attempts_left', GREATEST(0, 5 - (_otp.attempts + 1)));
  END IF;
  UPDATE public.phone_otps SET consumed_at = now() WHERE id = _otp.id;
  UPDATE public.profiles
     SET phone = _otp.phone, phone_verified_at = now(), phone_verified_number = _otp.phone
   WHERE user_id = _uid;
  RETURN jsonb_build_object('ok', true, 'phone', _otp.phone);
END $$;
REVOKE EXECUTE ON FUNCTION public.verify_phone_otp(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_phone_otp(TEXT) TO authenticated, service_role;

-- 2) Login history (recorded going forward from the client on SIGNED_IN)
CREATE TABLE IF NOT EXISTS public.login_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  device_label TEXT,
  browser TEXT,
  os TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.login_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS login_events_own_select ON public.login_events;
CREATE POLICY login_events_own_select ON public.login_events
  FOR SELECT USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS login_events_own_insert ON public.login_events;
CREATE POLICY login_events_own_insert ON public.login_events
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE INDEX IF NOT EXISTS login_events_user_idx ON public.login_events (user_id, created_at DESC);

-- 3) Account deletion requests (7-day cooling-off, cancellable)
CREATE TABLE IF NOT EXISTS public.account_deletion_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  email TEXT,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- pending|cancelled|processed
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  scheduled_for TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  cancelled_at TIMESTAMPTZ,
  processed_at TIMESTAMPTZ,
  processed_by UUID
);
ALTER TABLE public.account_deletion_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deletion_own_select ON public.account_deletion_requests;
CREATE POLICY deletion_own_select ON public.account_deletion_requests
  FOR SELECT USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE UNIQUE INDEX IF NOT EXISTS deletion_one_pending
  ON public.account_deletion_requests (user_id) WHERE status = 'pending';

CREATE OR REPLACE FUNCTION public.request_account_deletion(_reason TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE _uid UUID := auth.uid(); _row public.account_deletion_requests%ROWTYPE;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  SELECT * INTO _row FROM public.account_deletion_requests
   WHERE user_id = _uid AND status = 'pending' LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object('ok', true, 'already', true, 'scheduled_for', _row.scheduled_for);
  END IF;
  INSERT INTO public.account_deletion_requests (user_id, email, reason)
  VALUES (_uid, (SELECT email FROM auth.users WHERE id = _uid), NULLIF(btrim(COALESCE(_reason,'')), ''))
  RETURNING * INTO _row;
  RETURN jsonb_build_object('ok', true, 'scheduled_for', _row.scheduled_for);
END $$;
REVOKE EXECUTE ON FUNCTION public.request_account_deletion(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_account_deletion(TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.cancel_account_deletion()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE _uid UUID := auth.uid(); _n INTEGER;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  UPDATE public.account_deletion_requests
     SET status = 'cancelled', cancelled_at = now()
   WHERE user_id = _uid AND status = 'pending';
  GET DIAGNOSTICS _n = ROW_COUNT;
  RETURN jsonb_build_object('ok', _n > 0);
END $$;
REVOKE EXECUTE ON FUNCTION public.cancel_account_deletion() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_account_deletion() TO authenticated, service_role;

-- Admin processes a due deletion: anonymize personal data, keep order
-- amounts/statuses for accounting, remove addresses/wishlist, anonymize
-- reviews/questions, clear profile. Auth user removal is attempted last
-- and reported honestly if it fails.
CREATE OR REPLACE FUNCTION public.admin_process_account_deletion(_request_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE _req public.account_deletion_requests%ROWTYPE; _auth_deleted BOOLEAN := false;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'admin only'; END IF;
  SELECT * INTO _req FROM public.account_deletion_requests WHERE id = _request_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'not_found'); END IF;
  IF _req.status <> 'pending' THEN RETURN jsonb_build_object('ok', false, 'error', 'not_pending'); END IF;

  UPDATE public.orders SET full_name = 'মুছে ফেলা ব্যবহারকারী', phone = '', address = '',
         city = NULL, district = NULL, customer_notes = NULL,
         payment_sender_number = NULL, advance_payment_sender = NULL
   WHERE user_id = _req.user_id;
  DELETE FROM public.saved_addresses WHERE user_id = _req.user_id;
  DELETE FROM public.wishlists WHERE user_id = _req.user_id;
  UPDATE public.reviews SET user_name = 'মুছে ফেলা ব্যবহারকারী' WHERE user_id = _req.user_id;
  UPDATE public.product_questions SET user_name = 'মুছে ফেলা ব্যবহারকারী' WHERE user_id = _req.user_id;
  UPDATE public.profiles SET full_name = NULL, phone = NULL, address = NULL, area = NULL,
         district = NULL, division = NULL, postal_code = NULL, date_of_birth = NULL,
         gender = NULL, avatar_url = NULL, phone_verified_at = NULL, phone_verified_number = NULL
   WHERE user_id = _req.user_id;
  UPDATE public.account_deletion_requests
     SET status = 'processed', processed_at = now(), processed_by = auth.uid(), email = NULL
   WHERE id = _request_id;
  BEGIN
    DELETE FROM auth.users WHERE id = _req.user_id;
    _auth_deleted := true;
  EXCEPTION WHEN OTHERS THEN _auth_deleted := false;
  END;
  RETURN jsonb_build_object('ok', true, 'auth_user_deleted', _auth_deleted);
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_process_account_deletion(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_process_account_deletion(UUID) TO authenticated, service_role;

-- 4) Coupon wallet: active public coupons + my reseller coupons + my gift cards
CREATE OR REPLACE FUNCTION public.get_my_coupon_wallet()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE _uid UUID := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  RETURN jsonb_build_object(
    'coupons', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'code', c.code, 'discount_type', c.discount_type, 'value', c.value,
        'min_order', c.min_order, 'expires_at', c.expires_at,
        'mine', c.reseller_id = _uid,
        'uses_left', CASE WHEN c.max_uses IS NULL THEN NULL
                          ELSE GREATEST(0, c.max_uses - COALESCE(c.used_count,0)) END)
        ORDER BY c.expires_at NULLS LAST)
      FROM public.coupons c
      WHERE c.is_active AND (c.expires_at IS NULL OR c.expires_at > now())
        AND (c.reseller_id IS NULL OR c.reseller_id = _uid)
        AND (c.max_uses IS NULL OR COALESCE(c.used_count,0) < c.max_uses)
    ), '[]'::jsonb),
    'gift_cards', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'code', g.code, 'balance', g.balance, 'initial_value', g.initial_value,
        'status', g.status, 'expires_at', g.expires_at)
        ORDER BY g.created_at DESC)
      FROM public.gift_cards g WHERE g.buyer_user_id = _uid
    ), '[]'::jsonb)
  );
END $$;
REVOKE EXECUTE ON FUNCTION public.get_my_coupon_wallet() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_coupon_wallet() TO authenticated, service_role;
