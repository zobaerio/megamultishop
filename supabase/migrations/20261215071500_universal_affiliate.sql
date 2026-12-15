-- Universal affiliate commission (owner order 2026-12-15):
-- ANY registered user sharing ANY product link earns commission
-- (default 5% of product subtotal excl. delivery) on sales through
-- their link, credited to the existing wallet balance.
--
-- Reuses the reseller money foundation wholesale:
--   reseller_commissions (pending -> approved on delivery -> reversed
--   on cancel/return), reseller_wallet_transactions ledger,
--   reseller_clicks, request_withdrawal, approve_due_commissions.
-- "reseller_id" columns now simply mean "earner user_id".
--
-- Rules:
-- * Attribution: ?ref=<code> captured client-side, last click wins,
--   30-day window; server resolves the code at order insert.
-- * No self-purchase commission (buyer user_id = earner).
-- * No double commission: reseller own-price orders
--   (orders.reseller_id IS NOT NULL) keep the profit model only.
-- * One affiliate per order (single referral_code column + unique
--   commission row per order).
-- * Admin: site_settings affiliate_enabled (default true),
--   affiliate_commission_percent (default 5).

-- ── Per-user short affiliate code ──
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS affiliate_code text;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_affiliate_code_key
  ON public.profiles (lower(affiliate_code))
  WHERE affiliate_code IS NOT NULL;

-- Settings seed (admin-editable in Program Settings).
INSERT INTO public.site_settings (key, value) VALUES
  ('affiliate_enabled', 'true'),
  ('affiliate_commission_percent', '5')
ON CONFLICT (key) DO NOTHING;

-- ── Resolve any affiliate ref to a user_id ──
-- Order: affiliate_code -> reseller shop username -> legacy
-- first-8-of-uuid (reseller first, then any registered user, so
-- share links generated before this migration keep working).
CREATE OR REPLACE FUNCTION public.resolve_affiliate_ref(p_ref text)
RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_id uuid;
  v_ref text := btrim(COALESCE(p_ref, ''));
BEGIN
  IF v_ref = '' THEN
    RETURN NULL;
  END IF;
  SELECT p.user_id INTO v_id
  FROM public.profiles p
  WHERE lower(p.affiliate_code) = lower(v_ref)
  LIMIT 1;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;
  v_id := public.resolve_reseller_ref(v_ref);
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;
  SELECT ur.user_id INTO v_id
  FROM public.user_roles ur
  WHERE left(ur.user_id::text, 8) = v_ref
  LIMIT 1;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;
  SELECT p.user_id INTO v_id
  FROM public.profiles p
  WHERE left(p.user_id::text, 8) = v_ref
  LIMIT 1;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.resolve_affiliate_ref(text) FROM PUBLIC, anon, authenticated;

-- ── Get-or-create my affiliate code (authenticated) ──
CREATE OR REPLACE FUNCTION public.get_or_create_affiliate_code()
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text;
  v_try integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'login required';
  END IF;
  SELECT affiliate_code INTO v_code
  FROM public.profiles WHERE user_id = v_uid;
  IF v_code IS NOT NULL AND v_code <> '' THEN
    RETURN v_code;
  END IF;
  -- Ensure a profile row exists (some auth users may lack one).
  INSERT INTO public.profiles (user_id) VALUES (v_uid)
  ON CONFLICT (user_id) DO NOTHING;
  LOOP
    v_try := v_try + 1;
    v_code := lower(substr(md5(v_uid::text || ':' || v_try::text || ':' ||
                               clock_timestamp()::text), 1, 8));
    BEGIN
      UPDATE public.profiles SET affiliate_code = v_code
      WHERE user_id = v_uid AND (affiliate_code IS NULL OR affiliate_code = '');
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      IF v_try > 20 THEN RAISE; END IF;
    END;
  END LOOP;
  SELECT affiliate_code INTO v_code
  FROM public.profiles WHERE user_id = v_uid;
  RETURN v_code;
END $$;
REVOKE ALL ON FUNCTION public.get_or_create_affiliate_code() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_or_create_affiliate_code() TO authenticated;

-- ── Click logging: any affiliate, not only resellers ──
CREATE OR REPLACE FUNCTION public.log_reseller_click(
  p_ref text,
  p_product uuid DEFAULT NULL,
  p_source text DEFAULT 'link'
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_earner uuid;
  v_product uuid := p_product;
BEGIN
  v_earner := public.resolve_affiliate_ref(p_ref);
  IF v_earner IS NULL THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles
             WHERE user_id = v_earner AND is_suspended) THEN
    RETURN;
  END IF;
  IF v_product IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.products WHERE id = v_product) THEN
    v_product := NULL;
  END IF;
  INSERT INTO public.reseller_clicks (reseller_id, product_id, source)
  VALUES (v_earner, v_product,
          left(COALESCE(NULLIF(btrim(p_source), ''), 'link'), 32));
EXCEPTION WHEN OTHERS THEN
  RETURN;
END $$;
REVOKE ALL ON FUNCTION public.log_reseller_click(text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_reseller_click(text, uuid, text) TO anon, authenticated;

-- ── Commission creation: universal affiliate ──
-- Coupon bookkeeping unchanged. Changes vs previous body:
-- resolve_affiliate_ref (any user), affiliate_enabled gate,
-- self-purchase skip, reseller-profit-order skip (no double),
-- rate from affiliate_commission_percent (fallback referral rate, else 5),
-- earning_model 'affiliate' for non-resellers.
CREATE OR REPLACE FUNCTION public.handle_reseller_commission()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  earner_user_id UUID;
  commission NUMERIC;
  v_coupon public.coupons%ROWTYPE;
  v_reseller_coupon BOOLEAN := false;
  v_rate NUMERIC;
  v_eligible NUMERIC;
  v_model TEXT;
  v_enabled TEXT;
BEGIN
  IF NEW.coupon_code IS NOT NULL AND NEW.coupon_code <> '' THEN
    SELECT * INTO v_coupon
    FROM public.coupons
    WHERE upper(code) = upper(NEW.coupon_code)
    LIMIT 1;
    IF FOUND AND v_coupon.reseller_id IS NOT NULL THEN
      v_reseller_coupon := true;
      UPDATE public.coupons
      SET used_count = used_count + 1,
          is_active = CASE
            WHEN max_uses IS NOT NULL AND used_count + 1 >= max_uses
            THEN false ELSE is_active END
      WHERE id = v_coupon.id;
    END IF;
  END IF;

  IF NEW.referral_code IS NULL OR NEW.referral_code = '' THEN
    RETURN NEW;
  END IF;

  -- Reseller own-price order: profit model already pays the reseller;
  -- never stack affiliate commission on top.
  IF NEW.reseller_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  SELECT NULLIF(btrim(value), '') INTO v_enabled
  FROM public.site_settings WHERE key = 'affiliate_enabled';
  IF lower(COALESCE(v_enabled, 'true')) = 'false' THEN
    RETURN NEW;
  END IF;

  earner_user_id := public.resolve_affiliate_ref(NEW.referral_code);
  IF earner_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- No self-purchase commission.
  IF NEW.user_id IS NOT NULL AND NEW.user_id = earner_user_id THEN
    RETURN NEW;
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles
             WHERE user_id = earner_user_id AND is_suspended) THEN
    RETURN NEW;
  END IF;

  BEGIN
    SELECT NULLIF(btrim(value), '')::NUMERIC INTO v_rate
    FROM public.site_settings
    WHERE key = 'affiliate_commission_percent';
    IF v_rate IS NULL THEN
      SELECT NULLIF(btrim(value), '')::NUMERIC INTO v_rate
      FROM public.site_settings
      WHERE key = 'referral_commission_percent';
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_rate := NULL;
  END;
  v_rate := COALESCE(v_rate, 5);
  IF v_rate < 0 OR v_rate > 100 THEN
    v_rate := 5;
  END IF;

  IF public.has_role(earner_user_id, 'reseller'::app_role) THEN
    SELECT NULLIF(btrim(value), '') INTO v_model
    FROM public.site_settings
    WHERE key = 'reseller_earning_model';
    IF v_model IS NULL OR v_model NOT IN ('profit', 'fixed_percent') THEN
      v_model := 'profit';
    END IF;
  ELSE
    v_model := 'affiliate';
  END IF;

  v_eligible := GREATEST(0, NEW.total - COALESCE(NEW.delivery_charge, 0));
  commission := ROUND(v_eligible * v_rate / 100, 2);

  IF v_reseller_coupon
     AND v_coupon.reseller_id = earner_user_id
     AND COALESCE(NEW.discount, 0) > 0 THEN
    commission := GREATEST(0, commission - NEW.discount);
  END IF;

  INSERT INTO public.reseller_commissions
    (reseller_id, order_id, commission_amount, status, rate_percent,
     eligible_amount, earning_model)
  VALUES
    (earner_user_id, NEW.id, commission, 'pending', v_rate,
     v_eligible, v_model)
  ON CONFLICT (order_id) WHERE order_id IS NOT NULL DO NOTHING;

  -- Notify earner a commission is pending (best-effort).
  BEGIN
    INSERT INTO public.notifications (user_id, title, message, type, link)
    VALUES (
      earner_user_id,
      '🎉 লিংক থেকে বিক্রি হয়েছে!',
      'আপনার শেয়ার করা লিংক থেকে একটি অর্ডার এসেছে। ডেলিভারি সম্পন্ন হলে ৳' ||
        commission || ' কমিশন আপনার ব্যালেন্সে যোগ হবে।',
      'commission',
      '/dashboard/affiliate'
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN NEW;
END $$;

-- ── Approval: wallet credit + notification ──
CREATE OR REPLACE FUNCTION public.approve_due_commissions()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_all boolean;
  v_comm RECORD;
  v_net numeric;
  v_balance numeric;
  v_count integer := 0;
BEGIN
  v_all := v_uid IS NULL OR public.has_admin_access(v_uid);

  FOR v_comm IN
    SELECT * FROM public.reseller_commissions
    WHERE status = 'pending'
      AND approved_at IS NOT NULL
      AND approved_at <= now()
      AND (v_all OR reseller_id = v_uid)
    ORDER BY approved_at
    FOR UPDATE SKIP LOCKED
  LOOP
    SELECT COALESCE(SUM(amount), 0) INTO v_net
    FROM public.reseller_wallet_transactions
    WHERE reference_type = 'commission'
      AND reference_id = v_comm.id
      AND type IN ('commission_credit', 'commission_reversal');

    IF v_net = 0 AND v_comm.commission_amount <> 0 THEN
      SELECT COALESCE(SUM(amount), 0) INTO v_balance
      FROM public.reseller_wallet_transactions
      WHERE reseller_id = v_comm.reseller_id;

      INSERT INTO public.reseller_wallet_transactions
        (reseller_id, type, amount, balance_after, reference_type,
         reference_id, note)
      VALUES (
        v_comm.reseller_id, 'commission_credit', v_comm.commission_amount,
        v_balance + v_comm.commission_amount, 'commission', v_comm.id,
        'লিংক কমিশন অনুমোদিত — ওয়ালেটে জমা হয়েছে'
      );

      BEGIN
        INSERT INTO public.notifications (user_id, title, message, type, link)
        VALUES (
          v_comm.reseller_id,
          '💰 কমিশন ব্যালেন্সে যোগ হয়েছে',
          '৳' || v_comm.commission_amount ||
            ' কমিশন আপনার ব্যালেন্সে যোগ হয়েছে। ড্যাশবোর্ড থেকে উত্তোলন করতে পারবেন।',
          'commission',
          '/dashboard/affiliate'
        );
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END IF;

    UPDATE public.reseller_commissions
    SET status = 'approved'
    WHERE id = v_comm.id;
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END $$;
REVOKE ALL ON FUNCTION public.approve_due_commissions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_due_commissions() TO authenticated;

-- ── Withdrawal: any user with a balance (not only resellers) ──
-- In-place patch: drop the reseller-role gate, keep suspended check
-- and every limit/balance rule byte-identical.
DO $patch$
DECLARE
  v_def text;
  v_gate text;
BEGIN
  SELECT pg_get_functiondef(oid) INTO v_def
  FROM pg_proc
  WHERE pronamespace = 'public'::regnamespace AND proname = 'request_withdrawal';
  IF v_def IS NULL THEN
    RAISE EXCEPTION 'request_withdrawal not found';
  END IF;
  IF position('affiliate: any registered user' IN v_def) > 0 THEN
    RETURN;
  END IF;
  -- Replace from the reseller-gate comment through the registration
  -- check with a suspended-only check. Anchors are stable lines.
  v_gate := substring(v_def FROM '  -- Caller must be an active reseller.*?  -- Config \(with the documented defaults');
  IF v_gate IS NULL THEN
    RAISE EXCEPTION 'request_withdrawal gate anchor not found — patch manually';
  END IF;
  v_def := replace(v_def, v_gate,
'  -- affiliate: any registered user with a balance may withdraw
  -- (universal affiliate commission); suspended accounts may not.
  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = v_uid AND is_suspended
  ) THEN
    RAISE EXCEPTION ''আপনার অ্যাকাউন্ট বর্তমানে স্থগিত আছে'';
  END IF;

  -- Config (with the documented defaults');
  EXECUTE v_def;
END $patch$;

NOTIFY pgrst, 'reload schema';
