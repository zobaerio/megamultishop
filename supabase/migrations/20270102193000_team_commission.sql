-- 4-generation team commission (owner approved 2027-01-02).
-- Rates: L1 1.5%, L2 1%, L3 0.5%, L4 0.5% of product total excl.
-- delivery (total - delivery_charge, same eligible base as affiliate),
-- credited only when the selling reseller's order is delivered.
-- Joining a team is free and works BOTH ways: existing referral link
-- (/become-reseller?ref=...) OR manually entering a seller code on the
-- registration form. Both resolve through resolve_reseller_ref into
-- reseller_registrations.referred_by (permanent, set at insert only).
-- Explicit seller-code entry wins over a link ref when both present
-- (frontend sends the code as referral_ref); invalid code resolves to
-- NULL and never blocks registration.

-- ---------- settings ----------
INSERT INTO public.site_settings (key, value) VALUES
  ('team_commission_enabled', 'true'),
  ('team_level1_percent', '1.5'),
  ('team_level2_percent', '1'),
  ('team_level3_percent', '0.5'),
  ('team_level4_percent', '0.5')
ON CONFLICT (key) DO NOTHING;

-- ---------- seller code ----------
-- NOTE: reseller_shops is a VIEW over profiles, so the code lives on profiles.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS seller_code text;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_seller_code_uidx
  ON public.profiles (upper(seller_code))
  WHERE seller_code IS NOT NULL;

-- Backfill approved resellers: username (upper) when present, else MMS-<first8>.
UPDATE public.profiles p
SET seller_code = CASE
  WHEN p.username IS NOT NULL AND btrim(p.username) <> ''
    THEN upper(btrim(p.username))
  ELSE 'MMS-' || upper(left(p.user_id::text, 8))
END
WHERE p.seller_code IS NULL
  AND EXISTS (SELECT 1 FROM public.user_roles ur
              WHERE ur.user_id = p.user_id AND ur.role = 'reseller'::app_role);

-- resolve_reseller_ref now also accepts a seller code (case-insensitive),
-- keeping username + first-8 behaviour identical.
CREATE OR REPLACE FUNCTION public.resolve_reseller_ref(p_ref text)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_id uuid;
  v_ref text := btrim(COALESCE(p_ref, ''));
BEGIN
  IF v_ref = '' THEN RETURN NULL; END IF;
  -- seller code
  SELECT p.user_id INTO v_id
  FROM public.profiles p
  JOIN public.user_roles ur
    ON ur.user_id = p.user_id AND ur.role = 'reseller'::app_role
  WHERE upper(p.seller_code) = upper(v_ref)
  LIMIT 1;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  -- legacy first-8 of user id
  SELECT ur.user_id INTO v_id
  FROM public.user_roles ur
  WHERE ur.role = 'reseller'::app_role
    AND left(ur.user_id::text, 8) = lower(v_ref)
  LIMIT 1;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  -- profile username
  SELECT p.user_id INTO v_id
  FROM public.profiles p
  JOIN public.user_roles ur
    ON ur.user_id = p.user_id AND ur.role = 'reseller'::app_role
  WHERE p.username = lower(v_ref)
  LIMIT 1;
  RETURN v_id;
END $$;

-- Validate a seller code for the registration form (shop name only, no PII).
CREATE OR REPLACE FUNCTION public.validate_seller_code(p_code text)
RETURNS TABLE(valid boolean, shop_name text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_id uuid := public.resolve_reseller_ref(p_code);
BEGIN
  IF v_id IS NULL THEN
    RETURN QUERY SELECT false, NULL::text; RETURN;
  END IF;
  RETURN QUERY
    SELECT true, (SELECT p.shop_name FROM public.profiles p WHERE p.user_id = v_id);
END $$;
GRANT EXECUTE ON FUNCTION public.validate_seller_code(text) TO anon, authenticated;

-- Ensure + return my seller code (approved resellers).
CREATE OR REPLACE FUNCTION public.get_my_seller_code()
RETURNS TABLE(seller_code text, invite_ref text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_uid uuid := auth.uid(); v_code text; v_ref text;
BEGIN
  IF v_uid IS NULL THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_roles
                 WHERE user_id = v_uid AND role = 'reseller'::app_role) THEN
    RETURN;
  END IF;
  INSERT INTO public.profiles (user_id) VALUES (v_uid)
  ON CONFLICT (user_id) DO NOTHING;
  UPDATE public.profiles
  SET seller_code = CASE
        WHEN username IS NOT NULL AND btrim(username) <> ''
          THEN upper(btrim(username))
        ELSE 'MMS-' || upper(left(user_id::text, 8)) END
  WHERE user_id = v_uid AND (seller_code IS NULL OR btrim(seller_code) = '');
  SELECT p.seller_code,
         COALESCE(NULLIF(btrim(p.username), ''), left(v_uid::text, 8))
    INTO v_code, v_ref
  FROM public.profiles p WHERE p.user_id = v_uid;
  RETURN QUERY SELECT v_code, v_ref;
END $$;
GRANT EXECUTE ON FUNCTION public.get_my_seller_code() TO authenticated;

-- ---------- team commission ledger ----------
CREATE TABLE IF NOT EXISTS public.team_commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL,
  beneficiary_id uuid NOT NULL,
  level integer NOT NULL CHECK (level BETWEEN 1 AND 4),
  rate_percent numeric NOT NULL,
  eligible_amount numeric NOT NULL,
  amount numeric NOT NULL,
  status text NOT NULL DEFAULT 'credited' CHECK (status IN ('credited','reversed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reversed_at timestamptz,
  UNIQUE (order_id, level, beneficiary_id)
);
CREATE INDEX IF NOT EXISTS team_commissions_beneficiary_idx
  ON public.team_commissions (beneficiary_id, level);
CREATE INDEX IF NOT EXISTS team_commissions_order_idx
  ON public.team_commissions (order_id);
ALTER TABLE public.team_commissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Resellers can view own team commissions" ON public.team_commissions;
CREATE POLICY "Resellers can view own team commissions"
  ON public.team_commissions FOR SELECT
  USING (auth.uid() = beneficiary_id);
DROP POLICY IF EXISTS "Admins can manage team commissions" ON public.team_commissions;
CREATE POLICY "Admins can manage team commissions"
  ON public.team_commissions FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Wallet ledger: new types + reference kind.
ALTER TABLE public.reseller_wallet_transactions
  DROP CONSTRAINT IF EXISTS reseller_wallet_transactions_type_check;
ALTER TABLE public.reseller_wallet_transactions
  ADD CONSTRAINT reseller_wallet_transactions_type_check CHECK (type IN (
    'profit_credit', 'profit_reversal', 'admin_credit', 'admin_debit',
    'withdrawal_hold', 'withdrawal_release', 'withdrawal_paid',
    'commission_credit', 'commission_reversal', 'referral_bonus',
    'team_commission_credit', 'team_commission_reversal'
  ));
ALTER TABLE public.reseller_wallet_transactions
  DROP CONSTRAINT IF EXISTS reseller_wallet_transactions_reference_type_check;
ALTER TABLE public.reseller_wallet_transactions
  ADD CONSTRAINT reseller_wallet_transactions_reference_type_check
  CHECK (reference_type IN ('order', 'withdrawal', 'admin', 'commission',
                            'referral', 'team_commission'));

-- ---------- engine ----------
CREATE OR REPLACE FUNCTION public.team_handle_order_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_enabled boolean;
  v_rates numeric[];
  v_eligible numeric;
  v_current uuid;
  v_upline uuid;
  v_seen uuid[];
  v_level integer;
  v_amount numeric;
  v_tc_id uuid;
  v_net numeric;
  v_balance numeric;
  v_bn text[] := ARRAY['১','২','৩','৪'];
  r RECORD;
BEGIN
  IF NEW.reseller_id IS NULL THEN RETURN NEW; END IF;

  -- Reversal: credited order cancelled/returned/refunded.
  IF NEW.order_status IN ('cancelled','returned','refunded') THEN
    FOR r IN
      SELECT * FROM public.team_commissions
      WHERE order_id = NEW.id AND status = 'credited' FOR UPDATE
    LOOP
      SELECT COALESCE(SUM(amount),0) INTO v_net
      FROM public.reseller_wallet_transactions
      WHERE reference_type = 'team_commission' AND reference_id = r.id
        AND type IN ('team_commission_credit','team_commission_reversal');
      UPDATE public.team_commissions
      SET status = 'reversed', reversed_at = now() WHERE id = r.id;
      IF v_net > 0 THEN
        SELECT COALESCE(SUM(amount),0) INTO v_balance
        FROM public.reseller_wallet_transactions
        WHERE reseller_id = r.beneficiary_id;
        INSERT INTO public.reseller_wallet_transactions
          (reseller_id, type, amount, balance_after, reference_type, reference_id, note)
        VALUES (r.beneficiary_id, 'team_commission_reversal', -v_net,
          v_balance - v_net, 'team_commission', r.id,
          'টিম কমিশন ফেরত (লেভেল ' || v_bn[r.level] || ') — অর্ডার ' || NEW.order_status ||
          CASE WHEN NEW.tracking_id IS NOT NULL
               THEN ' (ট্র্যাকিং: ' || NEW.tracking_id || ')' ELSE '' END);
      END IF;
    END LOOP;
    RETURN NEW;
  END IF;

  -- Credit only on arrival at delivered/completed.
  IF NEW.order_status NOT IN ('delivered','completed') THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE'
     AND COALESCE(OLD.order_status,'') IN ('delivered','completed') THEN
    RETURN NEW;
  END IF;

  SELECT lower(COALESCE(value,'true')) IN ('true','1','yes') INTO v_enabled
  FROM public.site_settings WHERE key = 'team_commission_enabled';
  IF NOT COALESCE(v_enabled, true) THEN RETURN NEW; END IF;

  v_rates := ARRAY[
    COALESCE((SELECT NULLIF(btrim(value),'')::numeric FROM public.site_settings
              WHERE key='team_level1_percent'), 1.5),
    COALESCE((SELECT NULLIF(btrim(value),'')::numeric FROM public.site_settings
              WHERE key='team_level2_percent'), 1),
    COALESCE((SELECT NULLIF(btrim(value),'')::numeric FROM public.site_settings
              WHERE key='team_level3_percent'), 0.5),
    COALESCE((SELECT NULLIF(btrim(value),'')::numeric FROM public.site_settings
              WHERE key='team_level4_percent'), 0.5)
  ];
  v_eligible := GREATEST(0, COALESCE(NEW.total,0) - COALESCE(NEW.delivery_charge,0));
  IF v_eligible <= 0 THEN RETURN NEW; END IF;

  v_current := NEW.reseller_id;
  v_seen := ARRAY[NEW.reseller_id];
  FOR v_level IN 1..4 LOOP
    SELECT referred_by INTO v_upline
    FROM public.reseller_registrations
    WHERE user_id = v_current
    ORDER BY (status = 'approved') DESC, created_at DESC
    LIMIT 1;
    IF v_upline IS NULL OR v_upline = ANY(v_seen) THEN EXIT; END IF;
    v_seen := v_seen || v_upline;
    v_current := v_upline;

    -- Only approved/active resellers receive; a suspended upline is
    -- skipped for this level but the chain continues upward.
    IF NOT EXISTS (SELECT 1 FROM public.user_roles
                   WHERE user_id = v_upline AND role = 'reseller'::app_role)
       OR EXISTS (SELECT 1 FROM public.profiles
                  WHERE user_id = v_upline AND is_suspended)
       OR EXISTS (SELECT 1 FROM public.reseller_shops
                  WHERE user_id = v_upline AND is_suspended) THEN
      CONTINUE;
    END IF;
    IF v_rates[v_level] IS NULL OR v_rates[v_level] <= 0 THEN CONTINUE; END IF;
    v_amount := ROUND(v_eligible * v_rates[v_level] / 100, 2);
    IF v_amount <= 0 THEN CONTINUE; END IF;

    INSERT INTO public.team_commissions
      (order_id, seller_id, beneficiary_id, level, rate_percent,
       eligible_amount, amount, status)
    VALUES (NEW.id, NEW.reseller_id, v_upline, v_level, v_rates[v_level],
            v_eligible, v_amount, 'credited')
    ON CONFLICT (order_id, level, beneficiary_id)
    DO UPDATE SET status = 'credited', reversed_at = NULL
    RETURNING id INTO v_tc_id;

    -- Wallet credit only if net for this row is currently 0 (idempotent,
    -- and re-delivery after a reversal credits exactly once more).
    SELECT COALESCE(SUM(amount),0) INTO v_net
    FROM public.reseller_wallet_transactions
    WHERE reference_type = 'team_commission' AND reference_id = v_tc_id
      AND type IN ('team_commission_credit','team_commission_reversal');
    IF v_net = 0 THEN
      SELECT COALESCE(SUM(amount),0) INTO v_balance
      FROM public.reseller_wallet_transactions
      WHERE reseller_id = v_upline;
      INSERT INTO public.reseller_wallet_transactions
        (reseller_id, type, amount, balance_after, reference_type, reference_id, note)
      VALUES (v_upline, 'team_commission_credit', v_amount,
        v_balance + v_amount, 'team_commission', v_tc_id,
        'টিম কমিশন (লেভেল ' || v_bn[v_level] || ') — টিম মেম্বারের অর্ডার ডেলিভারি সম্পন্ন' ||
        CASE WHEN NEW.tracking_id IS NOT NULL
             THEN ' (ট্র্যাকিং: ' || NEW.tracking_id || ')' ELSE '' END);
      BEGIN
        INSERT INTO public.notifications (user_id, title, message, type, link)
        VALUES (v_upline, '👥 টিম কমিশন জমা হয়েছে',
          'আপনার টিমের (লেভেল ' || v_bn[v_level] || ') অর্ডার ডেলিভারি সম্পন্ন — ওয়ালেটে ৳'
          || trim(to_char(v_amount,'FM999999990.##')) || ' টিম কমিশন জমা হয়েছে।',
          'wallet', '/reseller#team');
      EXCEPTION WHEN OTHERS THEN NULL;
      END;
    END IF;
  END LOOP;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_team_commission_on_order_status ON public.orders;
CREATE TRIGGER trg_team_commission_on_order_status
AFTER INSERT OR UPDATE OF order_status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.team_handle_order_status();

-- ---------- team dashboard RPC (own downline only, no member PII) ----------
CREATE OR REPLACE FUNCTION public.get_my_team()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_uid uuid := auth.uid(); v_result jsonb;
BEGIN
  IF v_uid IS NULL THEN RETURN NULL; END IF;
  WITH RECURSIVE downline AS (
    SELECT r.user_id AS member_id, 1 AS level, ARRAY[v_uid, r.user_id] AS path
    FROM public.reseller_registrations r
    WHERE r.referred_by = v_uid AND r.status = 'approved'
      AND r.user_id <> v_uid
    UNION ALL
    SELECT r.user_id, d.level + 1, d.path || r.user_id
    FROM public.reseller_registrations r
    JOIN downline d ON r.referred_by = d.member_id
    WHERE d.level < 4 AND r.status = 'approved'
      AND NOT (r.user_id = ANY(d.path))
  ),
  members AS (
    SELECT d.member_id, d.level,
      COALESCE(NULLIF(btrim(reg.full_name),''), 'রিসেলার') AS name,
      COALESCE(s.shop_name, reg.shop_name) AS shop_name,
      reg.created_at AS joined_at,
      (SELECT count(*) FROM public.orders o
        WHERE o.reseller_id = d.member_id
          AND o.order_status IN ('delivered','completed')) AS delivered_orders
    FROM downline d
    JOIN LATERAL (
      SELECT * FROM public.reseller_registrations rr
      WHERE rr.user_id = d.member_id AND rr.status = 'approved'
      ORDER BY rr.created_at DESC LIMIT 1
    ) reg ON true
    LEFT JOIN public.profiles s ON s.user_id = d.member_id
  ),
  levels AS (
    SELECT l.level,
      (SELECT count(*) FROM members m WHERE m.level = l.level) AS member_count,
      (SELECT COALESCE(SUM(m.delivered_orders),0) FROM members m
        WHERE m.level = l.level) AS delivered_orders,
      (SELECT COALESCE(SUM(tc.amount),0) FROM public.team_commissions tc
        WHERE tc.beneficiary_id = v_uid AND tc.level = l.level
          AND tc.status = 'credited') AS commission_earned
    FROM generate_series(1,4) AS l(level)
  )
  SELECT jsonb_build_object(
    'levels', (SELECT jsonb_agg(jsonb_build_object(
        'level', level, 'members', member_count,
        'delivered_orders', delivered_orders,
        'commission_earned', commission_earned) ORDER BY level) FROM levels),
    'total_members', (SELECT count(*) FROM members),
    'total_delivered_orders', (SELECT COALESCE(SUM(delivered_orders),0) FROM members),
    'total_commission_earned', (SELECT COALESCE(SUM(amount),0)
        FROM public.team_commissions
        WHERE beneficiary_id = v_uid AND status = 'credited'),
    'members', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'level', level, 'name', name, 'shop_name', shop_name,
        'joined_at', joined_at, 'delivered_orders', delivered_orders)
        ORDER BY level, joined_at) FROM members), '[]'::jsonb)
  ) INTO v_result;
  RETURN v_result;
END $$;
GRANT EXECUTE ON FUNCTION public.get_my_team() TO authenticated;
