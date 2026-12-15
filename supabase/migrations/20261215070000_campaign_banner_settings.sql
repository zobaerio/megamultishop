-- Monthly reseller campaign banner defaults (owner 2026-12-15).
-- Banner auto-generates monthly in the client from date + these
-- settings; admin edits in Admin -> Resellers -> Program Settings.
INSERT INTO public.site_settings (key, value) VALUES
  ('campaign_banner_enabled', 'true'),
  ('campaign_banner_title', ''),
  ('campaign_top_seller_amount', '5000'),
  ('campaign_top_seller_count', '10'),
  ('campaign_registration_amount', '2000'),
  ('campaign_registration_count', '50'),
  ('campaign_top_leader_amount', '3000'),
  ('campaign_top_leader_count', '5'),
  ('campaign_banner_start_date', ''),
  ('campaign_banner_end_date', '')
ON CONFLICT (key) DO NOTHING;
