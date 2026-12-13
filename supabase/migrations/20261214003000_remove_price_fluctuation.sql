-- Remove the Lovable-era weekly price-fluctuation job (2026-12-14).
--
-- Migration 20260602003828 created public.fluctuate_prices(), which sets
-- price = base_price +/- 10 at random, and scheduled it via pg_cron
-- ('fluctuate-product-prices', Sundays 03:00 UTC). On the MegaMultiShop
-- catalogue, price is the max-price anchor and discount_price is the
-- sell price (owner pricing rule 2026-12-07), so the job destroyed the
-- anchor on 2026-12-13: cards showed a strikethrough price below the
-- sell price and near the buy price. The job was unscheduled and the
-- function dropped live on 2026-12-14, and price was restored from the
-- ShopBase import extracts (exact max per SKU). This migration makes
-- the removal reproducible so a replay cannot resurrect it.
DO $$
BEGIN
  PERFORM cron.unschedule('fluctuate-product-prices');
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'cron job not present: %', SQLERRM;
END $$;

DROP FUNCTION IF EXISTS public.fluctuate_prices();
