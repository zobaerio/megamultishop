-- Schema-gap columns found by the 2026-12-14 Lovable-migration audit
-- (same class as the orders.payment_* gap fixed earlier that day:
-- columns present in src/integrations/supabase/types.ts and written by
-- app code, but never created in this database).
--
-- 1. reviews.images — ProductDetail review submit inserts `images`
--    (src/pages/ProductDetail.tsx), so every review submission failed
--    with "Could not find the 'images' column of 'reviews'".
--    types.ts Row: images: string[] (non-null) -> text[] default '{}'.
--
-- 2. site_settings.updated_by — admin payment-settings save upserts
--    `updated_by` (src/pages/AdminDashboard.tsx saveSettings), so
--    saving bKash/Nagad/bank/WhatsApp settings failed.
--    types.ts Row: updated_by: string | null, no FK -> uuid nullable.

ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS images text[] NOT NULL DEFAULT '{}';

ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS updated_by uuid;

NOTIFY pgrst, 'reload schema';
