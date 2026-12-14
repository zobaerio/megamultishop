-- Restore orders payment-verification columns missing after the
-- Lovable -> own-Supabase migration (found 2026-12-14 when owner's COD
-- checkout failed: "Could not find the 'payment_amount' column of
-- 'orders' in the schema cache"). Checkout.tsx, voiceOrder.ts,
-- enterprise.ts (POS) and AdminDashboard payments tab all read/write
-- these columns; they existed in the Lovable project (see generated
-- types.ts) but no migration in this repo creates them, so every order
-- insert failed and orders stayed empty.
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_amount numeric,
  ADD COLUMN IF NOT EXISTS payment_note text,
  ADD COLUMN IF NOT EXISTS payment_proof text,
  ADD COLUMN IF NOT EXISTS payment_rejected_reason text,
  ADD COLUMN IF NOT EXISTS payment_sender_number text,
  ADD COLUMN IF NOT EXISTS payment_txn_id text,
  ADD COLUMN IF NOT EXISTS payment_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_verified_by uuid;

NOTIFY pgrst, 'reload schema';
