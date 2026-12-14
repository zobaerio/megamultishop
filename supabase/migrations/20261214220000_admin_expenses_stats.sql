-- Admin modernization Unit A: expenses table + admin_dashboard_stats RPC.
--
-- Status definitions (from src/lib/orderStatus.ts ORDER_STATUSES:
-- pending, confirmed, processing, packed, shipped, out_for_delivery,
-- delivered, completed, cancelled, returned, refunded):
--   revenue / completed_orders : order_status IN ('delivered','completed')
--   pending_orders             : order_status = 'pending'
--   processing_orders          : order_status IN ('confirmed','processing',
--                                'packed','shipped','out_for_delivery')
--                                ('packed' added to the brief's list because
--                                it is a real in-flight status)
--   cancelled_orders           : order_status = 'cancelled'
--                                ('returned'/'refunded' appear only in
--                                orders_by_status)
-- Sales series (daily/weekly/monthly/yearly) count revenue AND orders from
-- delivered/completed orders only, bucketed by created_at in Asia/Dhaka.
-- expenses_month buckets by expense_date within the current Asia/Dhaka month.
-- COGS = SUM(order_items.quantity * COALESCE(products.base_price,0)) over
-- delivered/completed orders; net_profit = total_revenue - cogs - total_expenses.

-- ---------------------------------------------------------------------------
-- 1. expenses
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  category text NOT NULL DEFAULT 'general',
  amount numeric NOT NULL CHECK (amount >= 0),
  expense_date date NOT NULL DEFAULT current_date,
  note text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_expenses_expense_date
  ON public.expenses (expense_date DESC);

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage expenses" ON public.expenses;
CREATE POLICY "Admins manage expenses"
  ON public.expenses FOR ALL
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
  );

REVOKE ALL ON public.expenses FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.expenses TO authenticated;

DROP TRIGGER IF EXISTS trg_expenses_updated_at ON public.expenses;
CREATE TRIGGER trg_expenses_updated_at
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- 2. admin_dashboard_stats
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_dashboard_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
  v_result jsonb;
BEGIN
  IF NOT (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
  ) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  WITH done AS (
    SELECT * FROM public.orders
    WHERE order_status IN ('delivered', 'completed')
  ),
  totals AS (
    SELECT
      COALESCE((SELECT SUM(total) FROM done), 0) AS total_revenue,
      COALESCE((SELECT SUM(total) FROM done
                WHERE (created_at AT TIME ZONE 'Asia/Dhaka')::date = v_today), 0) AS revenue_today,
      COALESCE((SELECT SUM(total) FROM done
                WHERE date_trunc('month', created_at AT TIME ZONE 'Asia/Dhaka')
                    = date_trunc('month', v_today::timestamp)), 0) AS revenue_month,
      (SELECT COUNT(*) FROM public.orders) AS total_orders,
      (SELECT COUNT(*) FROM public.orders WHERE order_status = 'pending') AS pending_orders,
      (SELECT COUNT(*) FROM public.orders
       WHERE order_status IN ('confirmed','processing','packed','shipped','out_for_delivery')) AS processing_orders,
      (SELECT COUNT(*) FROM done) AS completed_orders,
      (SELECT COUNT(*) FROM public.orders WHERE order_status = 'cancelled') AS cancelled_orders,
      (SELECT COUNT(*) FROM public.profiles) AS total_customers,
      (SELECT COUNT(*) FROM public.products) AS total_products,
      (SELECT COUNT(*) FROM public.products WHERE stock > 0 AND stock <= 5) AS low_stock_products,
      (SELECT COUNT(*) FROM public.products WHERE stock = 0) AS out_of_stock,
      COALESCE((SELECT SUM(amount) FROM public.expenses), 0) AS total_expenses,
      COALESCE((SELECT SUM(amount) FROM public.expenses
                WHERE date_trunc('month', expense_date::timestamp)
                    = date_trunc('month', v_today::timestamp)), 0) AS expenses_month,
      COALESCE((SELECT SUM(oi.quantity * COALESCE(p.base_price, 0))
                FROM public.order_items oi
                JOIN done d ON d.id = oi.order_id
                LEFT JOIN public.products p ON p.id = oi.product_id), 0) AS cogs
  ),
  daily AS (
    SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
           COALESCE(SUM(o.total), 0) AS revenue,
           COUNT(o.id) AS orders
    FROM generate_series(v_today - 13, v_today, interval '1 day') AS d(day)
    LEFT JOIN done o
      ON (o.created_at AT TIME ZONE 'Asia/Dhaka')::date = d.day::date
    GROUP BY d.day ORDER BY d.day
  ),
  weekly AS (
    SELECT to_char(w.week_start, 'YYYY-MM-DD') AS week_start,
           COALESCE(SUM(o.total), 0) AS revenue,
           COUNT(o.id) AS orders
    FROM generate_series(
           date_trunc('week', v_today::timestamp) - interval '11 weeks',
           date_trunc('week', v_today::timestamp),
           interval '1 week') AS w(week_start)
    LEFT JOIN done o
      ON date_trunc('week', o.created_at AT TIME ZONE 'Asia/Dhaka') = w.week_start
    GROUP BY w.week_start ORDER BY w.week_start
  ),
  monthly AS (
    SELECT to_char(m.month_start, 'YYYY-MM') AS month,
           COALESCE(SUM(o.total), 0) AS revenue,
           COUNT(o.id) AS orders
    FROM generate_series(
           date_trunc('month', v_today::timestamp) - interval '11 months',
           date_trunc('month', v_today::timestamp),
           interval '1 month') AS m(month_start)
    LEFT JOIN done o
      ON date_trunc('month', o.created_at AT TIME ZONE 'Asia/Dhaka') = m.month_start
    GROUP BY m.month_start ORDER BY m.month_start
  ),
  yearly AS (
    SELECT EXTRACT(YEAR FROM y.year_start)::int AS year,
           COALESCE(SUM(o.total), 0) AS revenue,
           COUNT(o.id) AS orders
    FROM generate_series(
           date_trunc('year', LEAST(
             COALESCE((SELECT MIN(created_at AT TIME ZONE 'Asia/Dhaka') FROM done),
                      v_today::timestamp),
             v_today::timestamp)),
           date_trunc('year', v_today::timestamp),
           interval '1 year') AS y(year_start)
    LEFT JOIN done o
      ON date_trunc('year', o.created_at AT TIME ZONE 'Asia/Dhaka') = y.year_start
    GROUP BY y.year_start ORDER BY y.year_start
  ),
  by_status AS (
    SELECT s.status, COUNT(o.id) AS count, s.ord
    FROM unnest(ARRAY['pending','confirmed','processing','packed','shipped',
                      'out_for_delivery','delivered','completed','cancelled',
                      'returned','refunded']) WITH ORDINALITY AS s(status, ord)
    LEFT JOIN public.orders o ON o.order_status = s.status
    GROUP BY s.status, s.ord
  ),
  rev_vs_exp AS (
    SELECT to_char(m.month_start, 'YYYY-MM') AS month,
           COALESCE((SELECT SUM(total) FROM done
                     WHERE date_trunc('month', created_at AT TIME ZONE 'Asia/Dhaka')
                         = m.month_start), 0) AS revenue,
           COALESCE((SELECT SUM(amount) FROM public.expenses
                     WHERE date_trunc('month', expense_date::timestamp)
                         = m.month_start), 0) AS expenses
    FROM generate_series(
           date_trunc('month', v_today::timestamp) - interval '11 months',
           date_trunc('month', v_today::timestamp),
           interval '1 month') AS m(month_start)
    ORDER BY m.month_start
  ),
  best AS (
    SELECT oi.product_name,
           SUM(oi.quantity) AS quantity,
           COALESCE(SUM(oi.quantity * oi.price), 0) AS revenue
    FROM public.order_items oi
    JOIN done d ON d.id = oi.order_id
    GROUP BY oi.product_name
    ORDER BY quantity DESC, revenue DESC
    LIMIT 8
  ),
  recent AS (
    SELECT id, tracking_id, full_name, phone, total, order_status,
           payment_status, created_at
    FROM public.orders
    ORDER BY created_at DESC
    LIMIT 8
  ),
  activities AS (
    SELECT type, title, subtitle, created_at FROM (
      (SELECT 'order' AS type,
              'New order' || COALESCE(' ' || tracking_id, '') AS title,
              full_name || ' · ৳' || total::text AS subtitle,
              created_at
       FROM public.orders ORDER BY created_at DESC LIMIT 10)
      UNION ALL
      (SELECT 'customer',
              'New customer',
              COALESCE(NULLIF(full_name, ''), 'Customer'),
              created_at
       FROM public.profiles ORDER BY created_at DESC LIMIT 10)
      UNION ALL
      (SELECT 'review',
              'New review (' || rating::text || '★)',
              user_name,
              created_at
       FROM public.reviews ORDER BY created_at DESC LIMIT 10)
      UNION ALL
      (SELECT 'reseller_application',
              'Reseller application',
              COALESCE(NULLIF(full_name, ''), 'Applicant') || ' · ' || status,
              created_at
       FROM public.reseller_registrations ORDER BY created_at DESC LIMIT 10)
    ) u
    ORDER BY created_at DESC
    LIMIT 10
  )
  SELECT jsonb_build_object(
    'total_revenue', t.total_revenue,
    'revenue_today', t.revenue_today,
    'revenue_month', t.revenue_month,
    'total_orders', t.total_orders,
    'pending_orders', t.pending_orders,
    'processing_orders', t.processing_orders,
    'completed_orders', t.completed_orders,
    'cancelled_orders', t.cancelled_orders,
    'total_customers', t.total_customers,
    'total_products', t.total_products,
    'low_stock_products', t.low_stock_products,
    'out_of_stock', t.out_of_stock,
    'total_expenses', t.total_expenses,
    'expenses_month', t.expenses_month,
    'cogs', t.cogs,
    'net_profit', t.total_revenue - t.cogs - t.total_expenses,
    'sales_daily', COALESCE((SELECT jsonb_agg(to_jsonb(daily) ORDER BY date) FROM daily), '[]'::jsonb),
    'sales_weekly', COALESCE((SELECT jsonb_agg(to_jsonb(weekly) ORDER BY week_start) FROM weekly), '[]'::jsonb),
    'sales_monthly', COALESCE((SELECT jsonb_agg(to_jsonb(monthly) ORDER BY month) FROM monthly), '[]'::jsonb),
    'sales_yearly', COALESCE((SELECT jsonb_agg(to_jsonb(yearly) ORDER BY year) FROM yearly), '[]'::jsonb),
    'orders_by_status', COALESCE((SELECT jsonb_agg(jsonb_build_object('status', status, 'count', count) ORDER BY ord) FROM by_status), '[]'::jsonb),
    'revenue_vs_expenses_monthly', COALESCE((SELECT jsonb_agg(to_jsonb(rev_vs_exp) ORDER BY month) FROM rev_vs_exp), '[]'::jsonb),
    'best_sellers', COALESCE((SELECT jsonb_agg(to_jsonb(best) ORDER BY quantity DESC, revenue DESC) FROM best), '[]'::jsonb),
    'recent_orders', COALESCE((SELECT jsonb_agg(to_jsonb(recent) ORDER BY created_at DESC) FROM recent), '[]'::jsonb),
    'recent_activities', COALESCE((SELECT jsonb_agg(to_jsonb(activities) ORDER BY created_at DESC) FROM activities), '[]'::jsonb)
  )
  INTO v_result
  FROM totals t;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_dashboard_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_dashboard_stats() TO authenticated;

NOTIFY pgrst, 'reload schema';
