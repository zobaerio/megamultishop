-- Notify every admin the moment a new reseller application arrives
-- (2026-12-14).
--
-- Before this, a pending application was silent: no notification row,
-- and the admin UI buried it under Resellers -> Registrations with no
-- pending indicator, so the owner could not find an application he had
-- just submitted himself. The UI half of the fix (tab badge, alert
-- banner, Registrations-first default) ships in AdminDashboard.tsx;
-- this migration is the data half.
--
-- Pattern follows 20261208260000_support_tickets.sql: SECURITY DEFINER,
-- search_path pinned, and the notifications insert is exception-wrapped
-- so a notification failure can NEVER block the application insert.

CREATE OR REPLACE FUNCTION public.notify_admins_new_reseller_application()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_shop TEXT := NULLIF(btrim(COALESCE(NEW.shop_name, '')), '');
  v_name TEXT := NULLIF(btrim(COALESCE(NEW.full_name, '')), '');
  v_who  TEXT;
BEGIN
  v_who := CASE
    WHEN v_shop IS NOT NULL AND v_name IS NOT NULL
      THEN 'দোকান: ' || v_shop || ' • আবেদনকারী: ' || v_name
    WHEN v_shop IS NOT NULL THEN 'দোকান: ' || v_shop
    WHEN v_name IS NOT NULL THEN 'আবেদনকারী: ' || v_name
    ELSE 'নতুন একজন আবেদনকারী'
  END;

  BEGIN
    INSERT INTO public.notifications (user_id, title, message, type, link)
    SELECT DISTINCT
      ur.user_id,
      '🆕 নতুন রিসেলার আবেদন',
      v_who || ' — Admin Panel-এর Resellers ট্যাব থেকে অনুমোদন বা বাতিল করুন।',
      'reseller',
      '/admin'
    FROM public.user_roles ur
    WHERE ur.role IN ('admin'::public.app_role, 'super_admin'::public.app_role);
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_admins_new_reseller_application
  ON public.reseller_registrations;
CREATE TRIGGER trg_notify_admins_new_reseller_application
AFTER INSERT ON public.reseller_registrations
FOR EACH ROW
WHEN (NEW.status = 'pending')
EXECUTE FUNCTION public.notify_admins_new_reseller_application();
