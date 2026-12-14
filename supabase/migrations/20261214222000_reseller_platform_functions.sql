-- Reseller Platform upgrade, Unit A (DB + money foundation) — functions.
-- Depends on 20261214221000_reseller_platform_schema.sql.
--
-- Money rules (default settings preserve live behaviour):
-- * Commission row is still created on order insert in BOTH earning
--   models; reseller_earning_model governs UI/admin + future behaviour.
-- * Eligible amount now EXCLUDES delivery charge (known weakness fix).
-- * Lifecycle: pending -> (delivered: approved_at = now + delay days)
--   -> approve_due_commissions() marks approved + wallet
--   commission_credit. Cancel/return/refund -> reversed (+ ledger
--   commission_reversal if already credited).
-- * Available balance counts a commission exactly once: via the
--   commissions sum until its wallet credit lands, then via the ledger
--   (request_withdrawal + src/lib/resellerBalances.ts share this rule).

-- ── Internal: resolve a referral ref to a reseller user_id ──
-- Legacy first-8-of-uuid wins (preserves live links), then shop username.
CREATE OR REPLACE FUNCTION public.resolve_reseller_ref(p_ref text)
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
  SELECT ur.user_id INTO v_id
  FROM public.user_roles ur
  WHERE ur.role = 'reseller'::app_role
    AND left(ur.user_id::text, 8) = v_ref
  LIMIT 1;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;
  SELECT p.user_id INTO v_id
  FROM public.profiles p
  JOIN public.user_roles ur
    ON ur.user_id = p.user_id AND ur.role = 'reseller'::app_role
  WHERE p.username = lower(v_ref)
  LIMIT 1;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.resolve_reseller_ref(text) FROM PUBLIC, anon, authenticated;

-- ── Click logging RPC (anon + authenticated; silent on unknown/suspended) ──
CREATE OR REPLACE FUNCTION public.log_reseller_click(
  p_ref text,
  p_product uuid DEFAULT NULL,
  p_source text DEFAULT 'link'
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_reseller uuid;
  v_product uuid := p_product;
BEGIN
  v_reseller := public.resolve_reseller_ref(p_ref);
  IF v_reseller IS NULL THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles
             WHERE user_id = v_reseller AND is_suspended) THEN
    RETURN;
  END IF;
  IF v_product IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.products WHERE id = v_product) THEN
    v_product := NULL;
  END IF;
  INSERT INTO public.reseller_clicks (reseller_id, product_id, source)
  VALUES (v_reseller, v_product,
          left(COALESCE(NULLIF(btrim(p_source), ''), 'link'), 32));
EXCEPTION WHEN OTHERS THEN
  -- Click logging must never break the storefront.
  RETURN;
END $$;
REVOKE ALL ON FUNCTION public.log_reseller_click(text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_reseller_click(text, uuid, text) TO anon, authenticated;

-- ── Pricing validation: rules product > category > global ──
-- Replaces the old floor-only body; trigger trg_reseller_price_floor stays.
-- Default (no rule): min = shop sell price, no max — exactly as before.
CREATE OR REPLACE FUNCTION public.enforce_reseller_price_floor()
RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public'
AS $$
DECLARE
  v_shop_price numeric;
  v_category text;
  v_rule public.reseller_pricing_rules%ROWTYPE;
  v_min numeric;
  v_max numeric;
  v_required numeric;
BEGIN
  SELECT COALESCE(discount_price, price), category
    INTO v_shop_price, v_category
  FROM public.products WHERE id = NEW.product_id;
  IF v_shop_price IS NULL THEN
    RAISE EXCEPTION 'product not found';
  END IF;

  SELECT * INTO v_rule FROM public.reseller_pricing_rules
  WHERE scope = 'product' AND product_id = NEW.product_id LIMIT 1;
  IF NOT FOUND THEN
    SELECT * INTO v_rule FROM public.reseller_pricing_rules
    WHERE scope = 'category' AND category_slug = v_category LIMIT 1;
  END IF;
  IF NOT FOUND THEN
    SELECT * INTO v_rule FROM public.reseller_pricing_rules
    WHERE scope = 'global' LIMIT 1;
  END IF;

  IF v_rule.id IS NOT NULL AND NOT v_rule.allow_flexible THEN
    v_required := COALESCE(v_rule.suggested_price, v_shop_price);
    IF NEW.custom_price <> v_required THEN
      RAISE EXCEPTION 'এই পণ্যের দাম নির্দিষ্ট — ৳% রাখতে হবে (fixed price: %)',
        v_required, v_required;
    END IF;
  ELSE
    v_min := COALESCE(v_rule.min_price, v_shop_price);
    v_max := v_rule.max_price;
    IF NEW.custom_price < v_min THEN
      RAISE EXCEPTION 'দাম সর্বনিম্ন ৳% এর কম রাখা যাবে না (custom price % is below the minimum %)',
        v_min, NEW.custom_price, v_min;
    END IF;
    IF v_max IS NOT NULL AND NEW.custom_price > v_max THEN
      RAISE EXCEPTION 'দাম সর্বোচ্চ ৳% এর বেশি রাখা যাবে না (custom price % is above the maximum %)',
        v_max, NEW.custom_price, v_max;
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- ── Commission creation on order insert ──
-- Coupon bookkeeping is EXACTLY as before. Referral part: suspended
-- shops earn nothing; eligible excludes delivery charge; username refs
-- resolve as well as legacy first-8 refs; row starts life 'pending'.
CREATE OR REPLACE FUNCTION public.handle_reseller_commission()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  reseller_user_id UUID;
  commission NUMERIC;
  v_coupon public.coupons%ROWTYPE;
  v_reseller_coupon BOOLEAN := false;
  v_rate NUMERIC;
  v_eligible NUMERIC;
  v_model TEXT;
BEGIN
  -- P9: coupon bookkeeping runs for EVERY order, even without a
  -- referral code (a customer may type a reseller's code manually).
  IF NEW.coupon_code IS NOT NULL AND NEW.coupon_code <> '' THEN
    SELECT * INTO v_coupon
    FROM public.coupons
    WHERE upper(code) = upper(NEW.coupon_code)
    LIMIT 1;

    IF FOUND AND v_coupon.reseller_id IS NOT NULL THEN
      v_reseller_coupon := true;
      UPDATE public.coupons
      SET used_count = used_count + 1,
          -- max_uses enforcement by auto-deactivation (see header).
          is_active = CASE
            WHEN max_uses IS NOT NULL AND used_count + 1 >= max_uses
            THEN false ELSE is_active END
      WHERE id = v_coupon.id;
    END IF;
  END IF;

  -- Only process if there's a referral_code
  IF NEW.referral_code IS NULL OR NEW.referral_code = '' THEN
    RETURN NEW;
  END IF;

  -- Legacy first-8-of-uuid, then shop username.
  reseller_user_id := public.resolve_reseller_ref(NEW.referral_code);
  IF reseller_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Suspended shop earns no new commission.
  IF EXISTS (SELECT 1 FROM public.profiles
             WHERE user_id = reseller_user_id AND is_suspended) THEN
    RETURN NEW;
  END IF;

  -- P11: commission rate is admin-configurable (site_settings
  -- 'referral_commission_percent', seeded 10). Read it live; any
  -- missing/invalid/out-of-range value falls back to 10 so order
  -- placement can never fail on a config problem.
  BEGIN
    SELECT NULLIF(btrim(value), '')::NUMERIC INTO v_rate
    FROM public.site_settings
    WHERE key = 'referral_commission_percent';
  EXCEPTION WHEN OTHERS THEN
    v_rate := NULL;
  END;
  v_rate := COALESCE(v_rate, 10);
  IF v_rate < 0 OR v_rate > 100 THEN
    v_rate := 10;
  END IF;

  SELECT NULLIF(btrim(value), '') INTO v_model
  FROM public.site_settings
  WHERE key = 'reseller_earning_model';
  IF v_model IS NULL OR v_model NOT IN ('profit', 'fixed_percent') THEN
    v_model := 'profit';
  END IF;

  -- Eligible amount excludes the delivery charge.
  v_eligible := GREATEST(0, NEW.total - COALESCE(NEW.delivery_charge, 0));
  commission := v_eligible * v_rate / 100;

  -- P9: the reseller funds their own coupon from their margin —
  -- if THIS order used THIS reseller's coupon, the discount comes
  -- out of the commission (never below zero). A different reseller's
  -- coupon never touches the earner's commission.
  IF v_reseller_coupon
     AND v_coupon.reseller_id = reseller_user_id
     AND COALESCE(NEW.discount, 0) > 0 THEN
    commission := GREATEST(0, commission - NEW.discount);
  END IF;

  INSERT INTO public.reseller_commissions
    (reseller_id, order_id, commission_amount, status, rate_percent,
     eligible_amount, earning_model)
  VALUES
    (reseller_user_id, NEW.id, commission, 'pending', v_rate,
     v_eligible, v_model)
  ON CONFLICT (order_id) WHERE order_id IS NOT NULL DO NOTHING;

  RETURN NEW;
END $$;

-- ── Commission lifecycle on order status change ──
-- Separate trigger from wallet_handle_order_status (which early-returns
-- when orders.reseller_id IS NULL and owns the profit ledger); this one
-- keys off reseller_commissions.order_id and never touches profit rows.
CREATE OR REPLACE FUNCTION public.commission_handle_order_status()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_delay integer;
  v_comm RECORD;
  v_net numeric;
  v_balance numeric;
BEGIN
  IF NEW.order_status IN ('delivered', 'completed')
     AND COALESCE(OLD.order_status, '') NOT IN ('delivered', 'completed') THEN
    BEGIN
      SELECT NULLIF(btrim(value), '')::integer INTO v_delay
      FROM public.site_settings
      WHERE key = 'reseller_profit_approval_delay_days';
    EXCEPTION WHEN OTHERS THEN
      v_delay := NULL;
    END;
    v_delay := LEAST(GREATEST(COALESCE(v_delay, 0), 0), 365);

    UPDATE public.reseller_commissions
    SET approved_at = now() + make_interval(days => v_delay)
    WHERE order_id = NEW.id
      AND status = 'pending'
      AND approved_at IS NULL;
  END IF;

  IF NEW.order_status IN ('cancelled', 'returned', 'refunded') THEN
    FOR v_comm IN
      SELECT * FROM public.reseller_commissions
      WHERE order_id = NEW.id AND status <> 'reversed'
      FOR UPDATE
    LOOP
      UPDATE public.reseller_commissions
      SET status = 'reversed', reversed_at = now()
      WHERE id = v_comm.id;

      SELECT COALESCE(SUM(amount), 0) INTO v_net
      FROM public.reseller_wallet_transactions
      WHERE reference_type = 'commission'
        AND reference_id = v_comm.id
        AND type IN ('commission_credit', 'commission_reversal');

      IF v_net > 0 THEN
        SELECT COALESCE(SUM(amount), 0) INTO v_balance
        FROM public.reseller_wallet_transactions
        WHERE reseller_id = v_comm.reseller_id;

        INSERT INTO public.reseller_wallet_transactions
          (reseller_id, type, amount, balance_after, reference_type,
           reference_id, note)
        VALUES (
          v_comm.reseller_id, 'commission_reversal', -v_net,
          v_balance - v_net, 'commission', v_comm.id,
          'কমিশন ফেরত — অর্ডার ' || NEW.order_status ||
            CASE WHEN NEW.tracking_id IS NOT NULL
                 THEN ' (ট্র্যাকিং: ' || NEW.tracking_id || ')' ELSE '' END
        );
      END IF;
    END LOOP;
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_commission_on_order_status ON public.orders;
CREATE TRIGGER trg_commission_on_order_status
  AFTER UPDATE OF order_status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.commission_handle_order_status();

-- ── Lazy approval: due pending commissions -> approved + wallet credit ──
-- Caller scope: own commissions; admin or service context (no uid,
-- authenticated grant only so anon cannot reach this) approves all.
-- Idempotent: net-credit guard, same pattern as the profit ledger.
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
        'রেফারেল কমিশন অনুমোদিত — ওয়ালেটে জমা হয়েছে'
      );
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

-- ── Admin audit log RPC ──
CREATE OR REPLACE FUNCTION public.log_admin_action(
  p_action text,
  p_entity text,
  p_entity_id text DEFAULT NULL,
  p_details jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NOT public.has_admin_access(auth.uid()) THEN
    RAISE EXCEPTION 'admin only';
  END IF;
  INSERT INTO public.admin_audit_log (admin_id, action, entity, entity_id, details)
  VALUES (auth.uid(), p_action, p_entity, p_entity_id,
          COALESCE(p_details, '{}'::jsonb))
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.log_admin_action(text, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_admin_action(text, text, text, jsonb) TO authenticated;

-- ── request_withdrawal: count each commission exactly once ──
-- Patched in place from the live definition so every other line
-- (limits, hold ledger, messages) stays byte-identical.
DO $patch$
DECLARE
  v_def text;
  v_anchor text := '  SELECT COALESCE(SUM(commission_amount), 0) INTO v_earned
  FROM public.reseller_commissions WHERE reseller_id = v_uid;';
  v_replacement text := '  -- Unit A: a commission counts toward available exactly ONCE — via
  -- this sum until its wallet commission_credit lands, then via the
  -- ledger. Reversed commissions never count (cancelled-order fix).
  SELECT COALESCE(SUM(c.commission_amount), 0) INTO v_earned
  FROM public.reseller_commissions c
  WHERE c.reseller_id = v_uid
    AND c.status <> ''reversed''
    AND COALESCE((
      SELECT SUM(t.amount) FROM public.reseller_wallet_transactions t
      WHERE t.reference_type = ''commission'' AND t.reference_id = c.id
        AND t.type IN (''commission_credit'', ''commission_reversal'')
    ), 0) = 0;';
BEGIN
  SELECT pg_get_functiondef(oid) INTO v_def
  FROM pg_proc
  WHERE pronamespace = 'public'::regnamespace AND proname = 'request_withdrawal';
  IF v_def IS NULL THEN
    RAISE EXCEPTION 'request_withdrawal not found';
  END IF;
  IF position('commission_credit' IN v_def) > 0 THEN
    RETURN; -- already patched
  END IF;
  IF position(v_anchor IN v_def) = 0 THEN
    RAISE EXCEPTION 'request_withdrawal anchor not found — patch manually';
  END IF;
  v_def := replace(v_def, v_anchor, v_replacement);
  v_def := replace(v_def,
    'status IN (''pending'', ''approved'') AND NOT has_ledger_hold',
    'status IN (''pending'', ''approved'', ''processing'') AND NOT has_ledger_hold');
  EXECUTE v_def;
END $patch$;

-- ── review_withdrawal: 'processing' step (approved -> processing -> paid),
--    reject also from processing. Same in-place patch approach. ──
DO $patch$
DECLARE
  v_def text;
  v_branch text := '  ELSIF p_action = ''processing'' THEN
    IF v_w.status <> ''approved'' THEN
      RAISE EXCEPTION ''only approved withdrawals can move to processing (current: %)'', v_w.status;
    END IF;
    -- No ledger movement: the request-time hold already reserves it.
    UPDATE public.reseller_withdrawals
    SET status = ''processing''
    WHERE id = v_w.id;
    BEGIN
      INSERT INTO public.notifications (user_id, title, message, type, link)
      VALUES (
        v_w.reseller_id,
        ''⏳ উত্তোলন প্রক্রিয়াধীন'',
        ''আপনার ৳'' || v_w.amount || '' উত্তোলনের টাকা পাঠানো হচ্ছে। শীঘ্রই পেয়ে যাবেন।'',
        ''wallet'',
        ''/reseller''
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
    RETURN ''processing'';

';
BEGIN
  SELECT pg_get_functiondef(oid) INTO v_def
  FROM pg_proc
  WHERE pronamespace = 'public'::regnamespace AND proname = 'review_withdrawal';
  IF v_def IS NULL THEN
    RAISE EXCEPTION 'review_withdrawal not found';
  END IF;
  IF position('''processing''' IN v_def) > 0 THEN
    RETURN; -- already patched
  END IF;
  IF position('IF v_w.status NOT IN (''pending'', ''approved'') THEN' IN v_def) = 0
     OR position('IF v_w.status <> ''approved'' THEN' IN v_def) = 0
     OR position('    RETURN ''paid'';
  END IF;

  RAISE EXCEPTION ''unknown action: %'', p_action;' IN v_def) = 0 THEN
    RAISE EXCEPTION 'review_withdrawal anchor not found — patch manually';
  END IF;
  v_def := replace(v_def,
    'IF v_w.status NOT IN (''pending'', ''approved'') THEN',
    'IF v_w.status NOT IN (''pending'', ''approved'', ''processing'') THEN');
  v_def := replace(v_def,
    'IF v_w.status <> ''approved'' THEN',
    'IF v_w.status NOT IN (''approved'', ''processing'') THEN');
  v_def := replace(v_def,
    '    RETURN ''paid'';
  END IF;

  RAISE EXCEPTION ''unknown action: %'', p_action;',
    '    RETURN ''paid'';
' || v_branch || '  END IF;

  RAISE EXCEPTION ''unknown action: %'', p_action;');
  EXECUTE v_def;
END $patch$;

NOTIFY pgrst, 'reload schema';
