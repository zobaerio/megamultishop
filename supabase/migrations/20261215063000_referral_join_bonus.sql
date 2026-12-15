-- Referral join bonus (owner, 2026-12-15): a friend who joins as a
-- reseller through a reseller's referral link earns the REFERRER a ৳5
-- bonus (admin-configurable) credited to their wallet balance when the
-- referred application is APPROVED.
--
-- Attribution: application carries referral_ref (raw ?ref= value);
-- BEFORE INSERT trigger resolves it to referred_by via
-- resolve_reseller_ref (username or legacy first-8). Self-referral is
-- nulled. Bonus trigger fires on status -> 'approved' (insert or
-- update); a unique partial index on the ledger makes it exactly-once
-- per referred account ever (re-approve/reactivate cannot double-pay).
-- Referrer must be an approved, non-suspended reseller at credit time.

ALTER TABLE public.reseller_registrations
  ADD COLUMN IF NOT EXISTS referral_ref text,
  ADD COLUMN IF NOT EXISTS referred_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS reseller_registrations_referred_by_idx
  ON public.reseller_registrations (referred_by)
  WHERE referred_by IS NOT NULL;

-- Wallet ledger: new type + reference kind.
ALTER TABLE public.reseller_wallet_transactions
  DROP CONSTRAINT IF EXISTS reseller_wallet_transactions_type_check;
ALTER TABLE public.reseller_wallet_transactions
  ADD CONSTRAINT reseller_wallet_transactions_type_check CHECK (type IN (
    'profit_credit', 'profit_reversal', 'admin_credit', 'admin_debit',
    'withdrawal_hold', 'withdrawal_release', 'withdrawal_paid',
    'commission_credit', 'commission_reversal', 'referral_bonus'
  ));
ALTER TABLE public.reseller_wallet_transactions
  DROP CONSTRAINT IF EXISTS reseller_wallet_transactions_reference_type_check;
ALTER TABLE public.reseller_wallet_transactions
  ADD CONSTRAINT reseller_wallet_transactions_reference_type_check
  CHECK (reference_type IN ('order', 'withdrawal', 'admin', 'commission', 'referral'));

-- Exactly one join bonus per referred account, ever.
CREATE UNIQUE INDEX IF NOT EXISTS reseller_wallet_referral_bonus_once
  ON public.reseller_wallet_transactions (reference_id)
  WHERE type = 'referral_bonus';

-- Admin-configurable amount (default ৳5).
INSERT INTO public.site_settings (key, value)
VALUES ('referral_join_bonus_amount', '5')
ON CONFLICT (key) DO NOTHING;

-- Resolve attribution at application time; never trust a client-sent
-- referred_by, and never allow self-referral.
CREATE OR REPLACE FUNCTION public.resolve_registration_referral()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  NEW.referred_by := NULL;
  IF NEW.referral_ref IS NOT NULL AND btrim(NEW.referral_ref) <> '' THEN
    NEW.referred_by := public.resolve_reseller_ref(NEW.referral_ref);
    IF NEW.referred_by = NEW.user_id THEN
      NEW.referred_by := NULL;
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_registration_referral ON public.reseller_registrations;
CREATE TRIGGER trg_registration_referral
BEFORE INSERT ON public.reseller_registrations
FOR EACH ROW EXECUTE FUNCTION public.resolve_registration_referral();

-- Credit the bonus on approval.
CREATE OR REPLACE FUNCTION public.credit_referral_join_bonus()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_amount numeric;
  v_balance numeric;
  v_inserted uuid;
  v_name text;
BEGIN
  IF NEW.status <> 'approved' OR NEW.referred_by IS NULL
     OR NEW.referred_by = NEW.user_id THEN
    RETURN NEW;
  END IF;
  -- Referrer must currently be an approved, non-suspended reseller.
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = NEW.referred_by AND role = 'reseller'::app_role
  ) OR EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = NEW.referred_by AND is_suspended
  ) THEN
    RETURN NEW;
  END IF;

  SELECT NULLIF(btrim(value), '')::numeric INTO v_amount
  FROM public.site_settings WHERE key = 'referral_join_bonus_amount';
  v_amount := COALESCE(v_amount, 5);
  IF v_amount <= 0 THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(SUM(amount), 0) INTO v_balance
  FROM public.reseller_wallet_transactions
  WHERE reseller_id = NEW.referred_by;

  INSERT INTO public.reseller_wallet_transactions
    (reseller_id, type, amount, balance_after, reference_type, reference_id, note)
  VALUES (
    NEW.referred_by, 'referral_bonus', v_amount, v_balance + v_amount,
    'referral', NEW.user_id,
    'রেফারেল বোনাস — আপনার লিংকে নতুন রিসেলার যোগ দিয়েছেন'
  )
  ON CONFLICT (reference_id) WHERE type = 'referral_bonus' DO NOTHING
  RETURNING id INTO v_inserted;

  IF v_inserted IS NOT NULL THEN
    v_name := COALESCE(NULLIF(btrim(NEW.full_name), ''), 'নতুন রিসেলার');
    INSERT INTO public.commission_notifications
      (reseller_id, reseller_name, commission_amount)
    VALUES (NEW.referred_by, v_name, v_amount);
    INSERT INTO public.notifications (user_id, title, message, type, link)
    VALUES (
      NEW.referred_by,
      '🎁 রেফারেল বোনাস ৳' || trim(to_char(v_amount, 'FM999999990.##')) || ' যোগ হয়েছে',
      'আপনার রেফারেল লিংকে ' || v_name || ' রিসেলার হিসেবে যোগ দিয়েছেন। বোনাস ৳'
        || trim(to_char(v_amount, 'FM999999990.##')) || ' আপনার ব্যালেন্সে যোগ হয়েছে।',
      'reseller', '/reseller'
    );
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_referral_join_bonus ON public.reseller_registrations;
CREATE TRIGGER trg_referral_join_bonus
AFTER INSERT OR UPDATE OF status ON public.reseller_registrations
FOR EACH ROW EXECUTE FUNCTION public.credit_referral_join_bonus();
