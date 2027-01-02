-- Referral Tree Dashboard data (owner reference design, 2027-01-02).
-- Additive extension of get_my_team(): same levels/totals/members as
-- before (backward compatible), plus per-member joined_count +
-- referrer_name, a referrers[] breakdown for the Detailed Referral
-- Tree table, and the caller's own display name. Own downline only,
-- approved members only, no phone/email. Commission engine, rates
-- and seller-code/referral logic are untouched.

CREATE OR REPLACE FUNCTION public.get_my_team()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_uid uuid := auth.uid(); v_result jsonb;
BEGIN
  IF v_uid IS NULL THEN RETURN NULL; END IF;
  WITH RECURSIVE downline AS (
    SELECT r.user_id AS member_id, 1 AS level, v_uid AS parent_id,
           ARRAY[v_uid, r.user_id] AS path
    FROM public.reseller_registrations r
    WHERE r.referred_by = v_uid AND r.status = 'approved'
      AND r.user_id <> v_uid
    UNION ALL
    SELECT r.user_id, d.level + 1, d.member_id, d.path || r.user_id
    FROM public.reseller_registrations r
    JOIN downline d ON r.referred_by = d.member_id
    WHERE d.level < 4 AND r.status = 'approved'
      AND NOT (r.user_id = ANY(d.path))
  ),
  named AS (
    -- Display name for me + every downline member (shop name first).
    SELECT x.user_id,
      COALESCE(NULLIF(btrim(p.shop_name), ''),
               NULLIF(btrim(reg.shop_name), ''),
               NULLIF(btrim(reg.full_name), ''),
               NULLIF(btrim(p.full_name), ''), 'রিসেলার') AS display_name,
      COALESCE(NULLIF(btrim(reg.full_name), ''),
               NULLIF(btrim(p.full_name), ''), 'রিসেলার') AS person_name,
      COALESCE(p.shop_name, reg.shop_name) AS shop_name,
      reg.created_at AS joined_at
    FROM (SELECT v_uid AS user_id
          UNION SELECT member_id FROM downline) x
    LEFT JOIN public.profiles p ON p.user_id = x.user_id
    LEFT JOIN LATERAL (
      SELECT * FROM public.reseller_registrations rr
      WHERE rr.user_id = x.user_id AND rr.status = 'approved'
      ORDER BY rr.created_at DESC LIMIT 1
    ) reg ON true
  ),
  members AS (
    SELECT d.member_id, d.parent_id, d.level,
      n.person_name AS name,
      n.shop_name,
      n.joined_at,
      (SELECT count(*) FROM public.orders o
        WHERE o.reseller_id = d.member_id
          AND o.order_status IN ('delivered','completed')) AS delivered_orders,
      (SELECT count(DISTINCT r2.user_id) FROM public.reseller_registrations r2
        WHERE r2.referred_by = d.member_id AND r2.status = 'approved'
          AND r2.user_id <> d.member_id) AS joined_count,
      (SELECT pn.display_name FROM named pn WHERE pn.user_id = d.parent_id) AS referrer_name
    FROM downline d
    JOIN named n ON n.user_id = d.member_id
  ),
  levels AS (
    SELECT l.level,
      (SELECT count(*) FROM members m WHERE m.level = l.level) AS member_count,
      (SELECT COALESCE(SUM(m.delivered_orders),0) FROM members m
        WHERE m.level = l.level) AS delivered_orders,
      (SELECT COALESCE(SUM(tc.amount),0) FROM public.team_commissions tc
        WHERE tc.beneficiary_id = v_uid AND tc.level = l.level
          AND tc.status = 'credited') AS commission_earned
    FROM generate_series(1,4) AS l(level)
  ),
  referrers AS (
    -- Me as referrer of Level 1, then each member (level < 4) who
    -- actually brought people in, plus every Level 1 member so the
    -- tree table mirrors the dashboard picture.
    SELECT 1 AS level, (SELECT display_name FROM named WHERE user_id = v_uid) AS referrer_name,
      (SELECT count(*) FROM members m WHERE m.level = 1) AS joined_members,
      (SELECT COALESCE(SUM(tc.amount),0) FROM public.team_commissions tc
        WHERE tc.beneficiary_id = v_uid AND tc.level = 1
          AND tc.status = 'credited') AS commission_amount,
      0 AS sort_level, ''::text AS sort_name
    UNION ALL
    SELECT m.level + 1,
      COALESCE(m.shop_name, m.name),
      m.joined_count,
      (SELECT COALESCE(SUM(tc.amount),0) FROM public.team_commissions tc
        WHERE tc.beneficiary_id = v_uid AND tc.level = m.level + 1
          AND tc.status = 'credited'
          AND tc.seller_id IN (
            SELECT r3.user_id FROM public.reseller_registrations r3
            WHERE r3.referred_by = m.member_id AND r3.status = 'approved')),
      m.level, COALESCE(m.shop_name, m.name)
    FROM members m
    WHERE m.level < 4 AND (m.level = 1 OR m.joined_count > 0)
  )
  SELECT jsonb_build_object(
    'levels', (SELECT jsonb_agg(jsonb_build_object(
        'level', level, 'members', member_count,
        'delivered_orders', delivered_orders,
        'commission_earned', commission_earned) ORDER BY level) FROM levels),
    'total_members', (SELECT count(*) FROM members),
    'total_delivered_orders', (SELECT COALESCE(SUM(delivered_orders),0) FROM members),
    'total_commission_earned', (SELECT COALESCE(SUM(amount),0)
        FROM public.team_commissions
        WHERE beneficiary_id = v_uid AND status = 'credited'),
    'members', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'level', level, 'name', name, 'shop_name', shop_name,
        'joined_at', joined_at, 'delivered_orders', delivered_orders,
        'joined_count', joined_count, 'referrer_name', referrer_name)
        ORDER BY level, joined_at) FROM members), '[]'::jsonb),
    'referrers', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'level', level, 'referrer_name', referrer_name,
        'joined_members', joined_members,
        'commission_amount', commission_amount)
        ORDER BY sort_level, sort_name) FROM referrers), '[]'::jsonb),
    'my_name', (SELECT person_name FROM named WHERE user_id = v_uid),
    'my_shop_name', (SELECT shop_name FROM named WHERE user_id = v_uid)
  ) INTO v_result;
  RETURN v_result;
END $$;
GRANT EXECUTE ON FUNCTION public.get_my_team() TO authenticated;
