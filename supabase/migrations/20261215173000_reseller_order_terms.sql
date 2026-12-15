-- Reseller order terms + new-seller advance rule (owner request
-- 2026-12-15, ShopBase-style terms screen, own wording/design):
-- before a reseller-placed order confirms, the reseller must accept
-- the শর্ত সমূহ; a reseller with fewer than 2 delivered/completed
-- orders ("new seller") must pay the delivery charge in advance
-- (bKash/Nagad) and submit method + TrxID + sender number. The order
-- is saved advance_payment_status='pending_verification' for admin
-- verification; courier_charge_advance is set so COD collection is
-- total − delivery charge (charge already paid to the shop).
--
-- Enforcement is server-side: a BEFORE INSERT trigger fires when the
-- authenticated user is the order's reseller (reseller-placed order).
-- Customer/storefront orders (reseller_id set but placed by someone
-- else) and admin/service inserts are untouched.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS advance_payment_status TEXT,
  ADD COLUMN IF NOT EXISTS advance_payment_method TEXT,
  ADD COLUMN IF NOT EXISTS advance_payment_txn_id TEXT,
  ADD COLUMN IF NOT EXISTS advance_payment_sender TEXT,
  ADD COLUMN IF NOT EXISTS advance_payment_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS advance_payment_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS advance_payment_verified_by UUID;

-- Admin-configurable extra terms line (rule 4 category list in the
-- reference screenshot was empty — shown only when set).
INSERT INTO public.site_settings (key, value)
VALUES ('reseller_terms_extra_categories', '')
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.enforce_reseller_order_terms()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  delivered_count integer;
BEGIN
  -- Only reseller-placed orders: the signed-in user is the reseller.
  IF NEW.reseller_id IS NULL OR auth.uid() IS NULL OR auth.uid() <> NEW.reseller_id THEN
    RETURN NEW;
  END IF;

  IF NEW.terms_accepted_at IS NULL THEN
    RAISE EXCEPTION 'অর্ডার কনফার্মের আগে শর্তসমূহে রাজি হতে হবে।';
  END IF;

  SELECT count(*) INTO delivered_count
  FROM public.orders
  WHERE reseller_id = NEW.reseller_id
    AND order_status IN ('delivered', 'completed');

  IF delivered_count < 2 THEN
    -- New seller: advance delivery-charge payment is mandatory.
    IF NEW.advance_payment_method IS NULL
       OR NEW.advance_payment_method NOT IN ('bkash', 'nagad')
       OR coalesce(trim(NEW.advance_payment_txn_id), '') = ''
       OR coalesce(trim(NEW.advance_payment_sender), '') = '' THEN
      RAISE EXCEPTION 'নতুন সেলারদের প্রথম ২টি অর্ডারের ডেলিভারি চার্জ অগ্রিম পেমেন্ট করে TrxID দিতে হবে।';
    END IF;
    NEW.advance_payment_status := 'pending_verification';
    NEW.advance_payment_amount := NEW.delivery_charge;
    NEW.courier_charge_advance := true;
    NEW.advance_payment_verified_at := NULL;
    NEW.advance_payment_verified_by := NULL;
  ELSE
    -- Established seller: no advance claim may ride along.
    NEW.advance_payment_status := NULL;
    NEW.advance_payment_method := NULL;
    NEW.advance_payment_txn_id := NULL;
    NEW.advance_payment_sender := NULL;
    NEW.advance_payment_amount := NULL;
    NEW.advance_payment_verified_at := NULL;
    NEW.advance_payment_verified_by := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_reseller_order_terms ON public.orders;
CREATE TRIGGER trg_enforce_reseller_order_terms
BEFORE INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.enforce_reseller_order_terms();
