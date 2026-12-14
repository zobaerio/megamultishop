-- commission_notifications had only an admin SELECT policy: resellers could
-- neither read their own notifications nor mark them read (update matched
-- 0 rows silently, so the unread badge returned after every refresh).
DROP POLICY IF EXISTS "Resellers view own commission notifications" ON public.commission_notifications;
CREATE POLICY "Resellers view own commission notifications"
  ON public.commission_notifications FOR SELECT TO authenticated
  USING (reseller_id = auth.uid());

DROP POLICY IF EXISTS "Resellers update own commission notifications" ON public.commission_notifications;
CREATE POLICY "Resellers update own commission notifications"
  ON public.commission_notifications FOR UPDATE TO authenticated
  USING (reseller_id = auth.uid())
  WITH CHECK (reseller_id = auth.uid());
