-- Courier charge options (owner request 2026-12-15, ShopBase-style
-- reseller order form): three delivery zones replace the old
-- Dhaka ৳100 / outside ৳150 pair —
--   ঢাকা সিটি ৳70 · সাব ঢাকা ৳100 · ঢাকার বাহিরে ৳120.
-- Resellers may edit the courier charge on their order form and mark
-- whether they already collected it in advance; when advance-taken,
-- COD collection is total − courier charge (derived in UI/invoice,
-- orders.total keeps the full amount so commission/profit math,
-- which excludes delivery_charge, is unchanged).
--
-- orders gains:
--   courier_charge_advance BOOLEAN — reseller collected the courier
--     charge from the customer beforehand.
--   delivery_zone TEXT — zone name snapshot at order time.
-- customer_notes already exists and serves as the order comment.
--
-- Server-side totals validation: BEFORE INSERT trigger clamps
-- delivery_charge to [0, 1000] and recomputes total from its parts
-- (subtotal − discount − bundle − loyalty − gift card + delivery)
-- when the client-sent total disagrees by more than ৳1.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS courier_charge_advance BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS delivery_zone TEXT;

-- ── Zones: 70 / 100 / 120 ─────────────────────────────────────────
UPDATE public.delivery_zones
SET name = 'ঢাকা সিটি', name_en = 'Dhaka City', charge = 70,
    eta_min_days = 1, eta_max_days = 3, sort_order = 1, is_active = true
WHERE city_key = 'dhaka' AND sort_order = (
  SELECT MIN(sort_order) FROM public.delivery_zones WHERE city_key = 'dhaka'
);

INSERT INTO public.delivery_zones (name, name_en, city_key, charge, eta_min_days, eta_max_days, sort_order)
SELECT 'সাব ঢাকা', 'Sub Dhaka', 'dhaka', 100, 2, 4, 2
WHERE NOT EXISTS (SELECT 1 FROM public.delivery_zones WHERE name_en = 'Sub Dhaka');

UPDATE public.delivery_zones
SET name = 'ঢাকার বাহিরে', name_en = 'Outside Dhaka', charge = 120,
    eta_min_days = 3, eta_max_days = 5, sort_order = 3, is_active = true
WHERE city_key = 'outside-dhaka';

-- District → zone: Dhaka district = city; ring districts = sub-Dhaka;
-- everything else stays outside.
UPDATE public.delivery_districts d
SET zone_id = z.id
FROM public.delivery_zones z
WHERE z.name_en = 'Dhaka City' AND d.name = 'Dhaka';

UPDATE public.delivery_districts d
SET zone_id = z.id
FROM public.delivery_zones z
WHERE z.name_en = 'Sub Dhaka'
  AND d.name IN ('Gazipur', 'Narayanganj', 'Munshiganj', 'Manikganj', 'Narsingdi');

UPDATE public.delivery_districts d
SET zone_id = z.id
FROM public.delivery_zones z
WHERE z.name_en = 'Outside Dhaka'
  AND d.name NOT IN ('Dhaka', 'Gazipur', 'Narayanganj', 'Munshiganj', 'Manikganj', 'Narsingdi');

-- ── Totals validation trigger ─────────────────────────────────────
CREATE OR REPLACE FUNCTION public.validate_order_totals()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  expected numeric;
BEGIN
  NEW.delivery_charge := LEAST(GREATEST(COALESCE(NEW.delivery_charge, 0), 0), 1000);
  expected := GREATEST(
    COALESCE(NEW.subtotal, 0)
      - COALESCE(NEW.discount, 0)
      - COALESCE(NEW.bundle_discount, 0)
      - COALESCE(NEW.loyalty_discount, 0)
      - COALESCE(NEW.gift_card_amount, 0)
      + NEW.delivery_charge,
    0
  );
  IF NEW.total IS NULL OR ABS(NEW.total - expected) > 1 THEN
    NEW.total := expected;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_order_totals ON public.orders;
CREATE TRIGGER trg_validate_order_totals
BEFORE INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.validate_order_totals();
