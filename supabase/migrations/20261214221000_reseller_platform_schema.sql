-- Reseller Platform upgrade, Unit A (DB + money foundation) — schema.
-- Additive / backward-compatible: no existing balances touched, earning
-- model default 'profit' preserves live behaviour.
--
-- NOTE: public.reseller_shops is a VIEW over public.profiles
-- (security_invoker=true, shop_name IS NOT NULL). The contract columns
-- therefore live on profiles and are exposed through the recreated view,
-- so both `profiles` updates and simple-view updates keep working.
-- profiles.avatar_url already exists and is reused.

-- ── 1. Shop profile columns (on profiles, exposed via reseller_shops) ──
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS username text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS banner_url text,
  ADD COLUMN IF NOT EXISTS is_suspended boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS monthly_target numeric;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_username_format') THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_username_format
      CHECK (username IS NULL OR username ~ '^[a-z0-9][a-z0-9-]{2,29}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_monthly_target_nonneg') THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_monthly_target_nonneg
      CHECK (monthly_target IS NULL OR monthly_target >= 0);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_key
  ON public.profiles (username) WHERE username IS NOT NULL;

-- Backfill username from shop_name slug (dedupe with -2, -3, ... suffix).
DO $$
DECLARE
  r RECORD;
  v_base text;
  v_candidate text;
  v_n integer;
BEGIN
  FOR r IN
    SELECT user_id, shop_name FROM public.profiles
    WHERE username IS NULL AND shop_name IS NOT NULL AND btrim(shop_name) <> ''
    ORDER BY created_at, user_id
  LOOP
    v_base := lower(regexp_replace(btrim(r.shop_name), '[^a-zA-Z0-9]+', '-', 'g'));
    v_base := btrim(v_base, '-');
    v_base := left(v_base, 26);
    v_base := btrim(v_base, '-');
    IF length(v_base) < 3 THEN
      v_base := 'shop-' || left(r.user_id::text, 8);
    END IF;
    v_candidate := v_base;
    v_n := 2;
    WHILE EXISTS (SELECT 1 FROM public.profiles WHERE username = v_candidate) LOOP
      v_candidate := v_base || '-' || v_n;
      v_n := v_n + 1;
    END LOOP;
    UPDATE public.profiles SET username = v_candidate WHERE user_id = r.user_id;
  END LOOP;
END $$;

-- Recreate the view with the contract columns (same filter + invoker).
CREATE OR REPLACE VIEW public.reseller_shops
WITH (security_invoker = true) AS
SELECT user_id, shop_name, username, description, avatar_url, banner_url,
       is_suspended, monthly_target
FROM public.profiles
WHERE shop_name IS NOT NULL AND shop_name <> '';

GRANT SELECT ON public.reseller_shops TO anon, authenticated;

-- ── 2. Registration: payment + terms + duplicate prevention ──
ALTER TABLE public.reseller_registrations
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS payment_details text,
  ADD COLUMN IF NOT EXISTS terms_agreed boolean NOT NULL DEFAULT false;

-- One active (pending/under_review) application per user.
-- Verified 2026-12-14: 2 registrations, different users/statuses, no conflict.
CREATE UNIQUE INDEX IF NOT EXISTS reseller_registrations_one_active_per_user
  ON public.reseller_registrations (user_id)
  WHERE status IN ('pending', 'under_review');

-- ── 3. Click tracking ──
CREATE TABLE IF NOT EXISTS public.reseller_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  source text NOT NULL DEFAULT 'link',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reseller_clicks_reseller_created_idx
  ON public.reseller_clicks (reseller_id, created_at DESC);
ALTER TABLE public.reseller_clicks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Resellers can view own clicks" ON public.reseller_clicks;
CREATE POLICY "Resellers can view own clicks" ON public.reseller_clicks
  FOR SELECT TO authenticated USING (auth.uid() = reseller_id);
DROP POLICY IF EXISTS "Admins can view all clicks" ON public.reseller_clicks;
CREATE POLICY "Admins can view all clicks" ON public.reseller_clicks
  FOR SELECT TO authenticated USING (public.has_admin_access(auth.uid()));
-- No direct insert/update/delete: rows come only from log_reseller_click().
REVOKE INSERT, UPDATE, DELETE ON public.reseller_clicks FROM anon, authenticated;
GRANT SELECT ON public.reseller_clicks TO authenticated;

-- ── 4. Reseller own-product submissions ──
CREATE OR REPLACE FUNCTION public.reseller_platform_set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE TABLE IF NOT EXISTS public.reseller_product_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  category text,
  price numeric NOT NULL CHECK (price > 0),
  images text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  admin_note text,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reseller_product_submissions_reseller_idx
  ON public.reseller_product_submissions (reseller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS reseller_product_submissions_status_idx
  ON public.reseller_product_submissions (status, created_at DESC);
DROP TRIGGER IF EXISTS trg_reseller_product_submissions_updated_at
  ON public.reseller_product_submissions;
CREATE TRIGGER trg_reseller_product_submissions_updated_at
  BEFORE UPDATE ON public.reseller_product_submissions
  FOR EACH ROW EXECUTE FUNCTION public.reseller_platform_set_updated_at();
ALTER TABLE public.reseller_product_submissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Resellers view own submissions" ON public.reseller_product_submissions;
CREATE POLICY "Resellers view own submissions" ON public.reseller_product_submissions
  FOR SELECT TO authenticated USING (auth.uid() = reseller_id);
DROP POLICY IF EXISTS "Resellers create own submissions" ON public.reseller_product_submissions;
CREATE POLICY "Resellers create own submissions" ON public.reseller_product_submissions
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = reseller_id AND status = 'pending'
              AND public.has_role(auth.uid(), 'reseller'::app_role));
DROP POLICY IF EXISTS "Resellers edit own pending submissions" ON public.reseller_product_submissions;
CREATE POLICY "Resellers edit own pending submissions" ON public.reseller_product_submissions
  FOR UPDATE TO authenticated
  USING (auth.uid() = reseller_id AND status = 'pending')
  WITH CHECK (auth.uid() = reseller_id AND status = 'pending');
DROP POLICY IF EXISTS "Resellers delete own pending submissions" ON public.reseller_product_submissions;
CREATE POLICY "Resellers delete own pending submissions" ON public.reseller_product_submissions
  FOR DELETE TO authenticated
  USING (auth.uid() = reseller_id AND status = 'pending');
DROP POLICY IF EXISTS "Admins manage submissions" ON public.reseller_product_submissions;
CREATE POLICY "Admins manage submissions" ON public.reseller_product_submissions
  FOR ALL TO authenticated
  USING (public.has_admin_access(auth.uid()))
  WITH CHECK (public.has_admin_access(auth.uid()));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reseller_product_submissions TO authenticated;

-- ── 5. Flexible pricing rules ──
CREATE TABLE IF NOT EXISTS public.reseller_pricing_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL CHECK (scope IN ('global', 'category', 'product')),
  category_slug text,
  product_id uuid REFERENCES public.products(id) ON DELETE CASCADE,
  min_price numeric CHECK (min_price IS NULL OR min_price >= 0),
  max_price numeric CHECK (max_price IS NULL OR max_price >= 0),
  suggested_price numeric CHECK (suggested_price IS NULL OR suggested_price >= 0),
  allow_flexible boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (max_price IS NULL OR min_price IS NULL OR max_price >= min_price),
  CHECK ((scope = 'global'   AND category_slug IS NULL AND product_id IS NULL)
      OR (scope = 'category' AND category_slug IS NOT NULL AND product_id IS NULL)
      OR (scope = 'product'  AND product_id IS NOT NULL AND category_slug IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS reseller_pricing_rules_one_global
  ON public.reseller_pricing_rules ((true)) WHERE scope = 'global';
CREATE UNIQUE INDEX IF NOT EXISTS reseller_pricing_rules_one_per_category
  ON public.reseller_pricing_rules (category_slug) WHERE scope = 'category';
CREATE UNIQUE INDEX IF NOT EXISTS reseller_pricing_rules_one_per_product
  ON public.reseller_pricing_rules (product_id) WHERE scope = 'product';
DROP TRIGGER IF EXISTS trg_reseller_pricing_rules_updated_at ON public.reseller_pricing_rules;
CREATE TRIGGER trg_reseller_pricing_rules_updated_at
  BEFORE UPDATE ON public.reseller_pricing_rules
  FOR EACH ROW EXECUTE FUNCTION public.reseller_platform_set_updated_at();
ALTER TABLE public.reseller_pricing_rules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Authenticated can read pricing rules" ON public.reseller_pricing_rules;
CREATE POLICY "Authenticated can read pricing rules" ON public.reseller_pricing_rules
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins manage pricing rules" ON public.reseller_pricing_rules;
CREATE POLICY "Admins manage pricing rules" ON public.reseller_pricing_rules
  FOR ALL TO authenticated
  USING (public.has_admin_access(auth.uid()))
  WITH CHECK (public.has_admin_access(auth.uid()));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reseller_pricing_rules TO authenticated;

-- ── 6. Commission lifecycle columns ──
ALTER TABLE public.reseller_commissions
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS rate_percent numeric,
  ADD COLUMN IF NOT EXISTS eligible_amount numeric,
  ADD COLUMN IF NOT EXISTS earning_model text NOT NULL DEFAULT 'profit',
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS reversed_at timestamptz;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reseller_commissions_status_check') THEN
    ALTER TABLE public.reseller_commissions
      ADD CONSTRAINT reseller_commissions_status_check
      CHECK (status IN ('pending', 'approved', 'reversed'));
  END IF;
END $$;
-- One commission per order (0 rows live at build time, so this cannot fail
-- on existing data; NULL order_id rows remain allowed).
CREATE UNIQUE INDEX IF NOT EXISTS reseller_commissions_order_id_key
  ON public.reseller_commissions (order_id) WHERE order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS reseller_commissions_status_approved_idx
  ON public.reseller_commissions (status, approved_at);

-- ── 7. Wallet ledger: commission credit/reversal types ──
ALTER TABLE public.reseller_wallet_transactions
  DROP CONSTRAINT IF EXISTS reseller_wallet_transactions_type_check;
ALTER TABLE public.reseller_wallet_transactions
  ADD CONSTRAINT reseller_wallet_transactions_type_check
  CHECK (type IN ('profit_credit', 'profit_reversal', 'admin_credit',
                  'admin_debit', 'withdrawal_hold', 'withdrawal_release',
                  'withdrawal_paid', 'commission_credit', 'commission_reversal'));
ALTER TABLE public.reseller_wallet_transactions
  DROP CONSTRAINT IF EXISTS reseller_wallet_transactions_reference_type_check;
ALTER TABLE public.reseller_wallet_transactions
  ADD CONSTRAINT reseller_wallet_transactions_reference_type_check
  CHECK (reference_type IN ('order', 'withdrawal', 'admin', 'commission'));

-- ── 8. Withdrawal 'processing' status ──
ALTER TABLE public.reseller_withdrawals
  DROP CONSTRAINT IF EXISTS reseller_withdrawals_status_check;
ALTER TABLE public.reseller_withdrawals
  ADD CONSTRAINT reseller_withdrawals_status_check
  CHECK (status IN ('pending', 'approved', 'processing', 'paid', 'rejected'));

-- ── 9. Admin audit log ──
CREATE TABLE IF NOT EXISTS public.admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_audit_log_created_idx
  ON public.admin_audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_log_entity_idx
  ON public.admin_audit_log (entity, entity_id);
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins can view audit log" ON public.admin_audit_log;
CREATE POLICY "Admins can view audit log" ON public.admin_audit_log
  FOR SELECT TO authenticated USING (public.has_admin_access(auth.uid()));
-- No direct insert: rows come only from log_admin_action().
REVOKE INSERT, UPDATE, DELETE ON public.admin_audit_log FROM anon, authenticated;
GRANT SELECT ON public.admin_audit_log TO authenticated;

-- ── 10. Program settings seeds (insert-if-absent only) ──
INSERT INTO public.site_settings (key, value) VALUES
  ('reseller_earning_model', 'profit'),
  ('reseller_profit_approval_delay_days', '0')
ON CONFLICT (key) DO NOTHING;

NOTIFY pgrst, 'reload schema';
