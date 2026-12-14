-- Restore 3 Lovable-era schema objects the UI already expects
-- (schema-gap audit 2026-12-14; same migration-gap family as the
-- orders payment columns fixed earlier today).
--
-- 1. order_tracking_id(_id): Checkout / voice order / reseller / POS
--    call this right after inserting an order to read back the
--    trigger-generated tracking_id. Guests cannot SELECT orders, so
--    it must be SECURITY DEFINER.
-- 2. track_order(_tracking_id): public Track Order page RPC. Returns
--    exactly the fields TrackOrder.tsx + DeliveryInfo + InvoiceButton
--    render, plus items[]; null when not found (page shows
--    "No order found"). Payment secrets (txn id, sender number,
--    proof), user_id, referral/reseller ids and the internal
--    admin_note are deliberately NOT returned.
-- 3. payment_audit_logs: AdminDashboard payments tab inserts an audit
--    row on verify/reject; shape per generated types.ts. RLS mirrors
--    withdrawal_audit_logs ("Admins manage withdrawal audit logs").

CREATE OR REPLACE FUNCTION public.order_tracking_id(_id uuid)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT tracking_id FROM public.orders WHERE id = _id;
$$;

GRANT EXECUTE ON FUNCTION public.order_tracking_id(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.track_order(_tracking_id text)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', o.id,
    'tracking_id', o.tracking_id,
    'created_at', o.created_at,
    'order_status', o.order_status,
    'full_name', o.full_name,
    'phone', o.phone,
    'address', o.address,
    'city', o.city,
    'district', o.district,
    'customer_notes', o.customer_notes,
    'payment_method', o.payment_method,
    'payment_status', o.payment_status,
    'subtotal', o.subtotal,
    'discount', o.discount,
    'delivery_charge', o.delivery_charge,
    'total', o.total,
    'courier_name', o.courier_name,
    'courier_tracking_number', o.courier_tracking_number,
    'estimated_delivery_from', o.estimated_delivery_from,
    'estimated_delivery_to', o.estimated_delivery_to,
    'items', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', i.id,
        'product_id', i.product_id,
        'product_name', i.product_name,
        'selected_size', i.selected_size,
        'selected_image', i.selected_image,
        'quantity', i.quantity,
        'price', i.price
      ) ORDER BY i.created_at, i.id)
      FROM public.order_items i
      WHERE i.order_id = o.id
    ), '[]'::jsonb)
  )
  FROM public.orders o
  WHERE o.tracking_id = upper(btrim(_tracking_id))
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.track_order(text) TO anon, authenticated;

CREATE TABLE IF NOT EXISTS public.payment_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  action text NOT NULL,
  note text,
  admin_id uuid NOT NULL,
  admin_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.payment_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage payment audit logs" ON public.payment_audit_logs;
CREATE POLICY "Admins manage payment audit logs"
  ON public.payment_audit_logs
  FOR ALL
  TO public
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

NOTIFY pgrst, 'reload schema';
