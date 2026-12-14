import { supabase } from "@/integrations/supabase/client";

/**
 * Reseller Platform upgrade (Unit A) — shared program helpers.
 *
 * DB contract (migrations 20261214221000 / 20261214222000):
 * - reseller_shops view: user_id, shop_name, username, description,
 *   avatar_url, banner_url, is_suspended, monthly_target
 * - reseller_clicks + RPC log_reseller_click(p_ref, p_product, p_source)
 * - reseller_product_submissions, reseller_pricing_rules, admin_audit_log
 * - reseller_commissions: status pending/approved/reversed, rate_percent,
 *   eligible_amount (excl. delivery charge), earning_model, approved_at
 *   (due time = delivered + delay days), reversed_at
 * - RPC approve_due_commissions() -> count; wallet commission_credit /
 *   commission_reversal ledger rows (reference_type 'commission')
 * - site_settings: reseller_earning_model ('profit' default preserves
 *   live behaviour), reseller_profit_approval_delay_days ('0' default),
 *   referral_commission_percent ('10')
 *
 * Money rule: a commission counts toward available balance exactly once —
 * via the commissions sum until its wallet credit lands, then via the
 * ledger; reversed commissions never count. See resellerBalances.ts.
 */

const db = supabase as any;

export type EarningModel = "profit" | "fixed_percent";
export type CommissionStatus = "pending" | "approved" | "reversed";
export type WithdrawalStatus =
  | "pending"
  | "approved"
  | "processing"
  | "paid"
  | "rejected";
export type SubmissionStatus = "pending" | "approved" | "rejected" | "suspended";
export type PricingRuleScope = "global" | "category" | "product";

export interface ResellerProgramSettings {
  earningModel: EarningModel;
  /** Days after delivery before a commission becomes approvable. */
  approvalDelayDays: number;
  /** Referral commission % of eligible amount (excl. delivery charge). */
  referralCommissionPercent: number;
  withdrawalMinAmount: number;
  withdrawalFeePercent: number;
  withdrawalMethods: string[];
}

export const DEFAULT_PROGRAM_SETTINGS: ResellerProgramSettings = {
  earningModel: "profit",
  approvalDelayDays: 0,
  referralCommissionPercent: 10,
  withdrawalMinAmount: 500,
  withdrawalFeePercent: 0,
  withdrawalMethods: ["bkash", "nagad", "rocket", "bank"],
};

export const PROGRAM_SETTING_KEYS = [
  "reseller_earning_model",
  "reseller_profit_approval_delay_days",
  "referral_commission_percent",
  "reseller_withdrawal_min_amount",
  "reseller_withdrawal_fee_percent",
  "reseller_withdrawal_methods",
] as const;

const num = (v: string | undefined, fallback: number): number => {
  const n = Number((v ?? "").trim());
  return Number.isFinite(n) && (v ?? "").trim() !== "" ? n : fallback;
};

export async function fetchResellerProgramSettings(): Promise<ResellerProgramSettings> {
  try {
    const { data } = await db
      .from("site_settings")
      .select("key, value")
      .in("key", [...PROGRAM_SETTING_KEYS]);
    const map = new Map<string, string>(
      (data || []).map((r: any) => [r.key, r.value ?? ""]),
    );
    const d = DEFAULT_PROGRAM_SETTINGS;
    const model = (map.get("reseller_earning_model") || "").trim();
    const methods = (map.get("reseller_withdrawal_methods") || "")
      .split(",")
      .map((m) => m.trim().toLowerCase())
      .filter(Boolean);
    return {
      earningModel: model === "fixed_percent" ? "fixed_percent" : "profit",
      approvalDelayDays: Math.min(
        365,
        Math.max(0, Math.trunc(num(map.get("reseller_profit_approval_delay_days"), d.approvalDelayDays))),
      ),
      referralCommissionPercent: num(
        map.get("referral_commission_percent"),
        d.referralCommissionPercent,
      ),
      withdrawalMinAmount: num(map.get("reseller_withdrawal_min_amount"), d.withdrawalMinAmount),
      withdrawalFeePercent: num(map.get("reseller_withdrawal_fee_percent"), d.withdrawalFeePercent),
      withdrawalMethods: methods.length ? methods : d.withdrawalMethods,
    };
  } catch {
    return DEFAULT_PROGRAM_SETTINGS;
  }
}

/* ── Shop profile ── */

export interface ResellerShop {
  user_id: string;
  shop_name: string;
  username: string | null;
  description: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  is_suspended: boolean;
  monthly_target: number | null;
}

/** Slugify a shop name into a candidate username (DB check: ^[a-z0-9][a-z0-9-]{2,29}$). */
export function slugifyUsername(shopName: string): string {
  const slug = (shopName || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30)
    .replace(/-+$/g, "");
  return slug.length >= 3 ? slug : "";
}

export async function fetchResellerShopByUsername(
  username: string,
): Promise<ResellerShop | null> {
  const ref = (username || "").trim().toLowerCase();
  if (!ref) return null;
  const { data } = await db
    .from("reseller_shops")
    .select("user_id, shop_name, username, description, avatar_url, banner_url, is_suspended, monthly_target")
    .eq("username", ref)
    .maybeSingle();
  return (data as ResellerShop) || null;
}

/** Legacy referral ref: first 8 chars of the reseller's user_id. */
export function legacyReferralRef(userId: string): string {
  return (userId || "").slice(0, 8);
}

/* ── Click tracking ── */

/**
 * Fire-and-forget click log. Accepts a shop username or the legacy
 * first-8-of-uuid ref; unknown/suspended refs are ignored server-side.
 * Never throws and never blocks navigation.
 */
export function logResellerClick(
  ref: string | null | undefined,
  productId?: string | null,
  source: string = "link",
): void {
  const clean = (ref || "").trim();
  if (!clean) return;
  try {
    void db
      .rpc("log_reseller_click", {
        p_ref: clean,
        p_product: productId || null,
        p_source: source || "link",
      })
      .then(() => undefined, () => undefined);
  } catch {
    /* ignore */
  }
}

/* ── Pricing rules ── */

export interface ResellerPricingRule {
  id: string;
  scope: PricingRuleScope;
  category_slug: string | null;
  product_id: string | null;
  min_price: number | null;
  max_price: number | null;
  suggested_price: number | null;
  allow_flexible: boolean;
}

export async function fetchPricingRules(): Promise<ResellerPricingRule[]> {
  const { data } = await db
    .from("reseller_pricing_rules")
    .select("id, scope, category_slug, product_id, min_price, max_price, suggested_price, allow_flexible");
  return (data || []) as ResellerPricingRule[];
}

/** Rule resolution order mirrors the DB trigger: product > category > global. */
export function resolvePricingRule(
  rules: ResellerPricingRule[],
  productId: string,
  categorySlug?: string | null,
): ResellerPricingRule | null {
  return (
    rules.find((r) => r.scope === "product" && r.product_id === productId) ||
    (categorySlug
      ? rules.find((r) => r.scope === "category" && r.category_slug === categorySlug)
      : undefined) ||
    rules.find((r) => r.scope === "global") ||
    null
  );
}

export interface PricingBounds {
  /** Shop sell price: coalesce(discount_price, price). */
  shopPrice: number;
  min: number;
  max: number | null;
  suggested: number;
  allowFlexible: boolean;
}

export function pricingBounds(
  rule: ResellerPricingRule | null,
  shopPrice: number,
): PricingBounds {
  return {
    shopPrice,
    min: rule?.min_price ?? shopPrice,
    max: rule?.max_price ?? null,
    suggested: rule?.suggested_price ?? shopPrice,
    allowFlexible: rule ? rule.allow_flexible : true,
  };
}

/** Client-side mirror of the DB validation trigger (same BN messages). */
export function validateCustomPrice(
  bounds: PricingBounds,
  customPrice: number,
): { ok: boolean; error?: string } {
  if (!bounds.allowFlexible) {
    return customPrice === bounds.suggested
      ? { ok: true }
      : { ok: false, error: `এই পণ্যের দাম নির্দিষ্ট — ৳${bounds.suggested} রাখতে হবে` };
  }
  if (customPrice < bounds.min) {
    return { ok: false, error: `দাম সর্বনিম্ন ৳${bounds.min} এর কম রাখা যাবে না` };
  }
  if (bounds.max !== null && customPrice > bounds.max) {
    return { ok: false, error: `দাম সর্বোচ্চ ৳${bounds.max} এর বেশি রাখা যাবে না` };
  }
  return { ok: true };
}

/* ── Commissions ── */

export interface ResellerCommission {
  id: string;
  reseller_id: string;
  order_id: string | null;
  commission_amount: number;
  status: CommissionStatus;
  rate_percent: number | null;
  eligible_amount: number | null;
  earning_model: string;
  approved_at: string | null;
  reversed_at: string | null;
  created_at: string;
}

/**
 * Lazily approve due commissions (own; admin approves all) and post the
 * wallet commission_credit. Idempotent server-side. Call on dashboard /
 * wallet load. Returns how many were approved.
 */
export async function approveDueCommissions(): Promise<number> {
  try {
    const { data, error } = await db.rpc("approve_due_commissions");
    if (error) return 0;
    return Number(data || 0);
  } catch {
    return 0;
  }
}

export const COMMISSION_STATUS_LABELS_BN: Record<CommissionStatus, string> = {
  pending: "অপেক্ষমাণ",
  approved: "অনুমোদিত",
  reversed: "ফেরত নেওয়া হয়েছে",
};

export function commissionStatusLabel(status: string): string {
  return COMMISSION_STATUS_LABELS_BN[status as CommissionStatus] || status;
}

export const WITHDRAWAL_STATUS_LABELS_BN: Record<WithdrawalStatus, string> = {
  pending: "অপেক্ষমাণ",
  approved: "অনুমোদিত",
  processing: "প্রক্রিয়াধীন",
  paid: "পরিশোধিত",
  rejected: "বাতিল",
};

export function withdrawalStatusLabel(status: string): string {
  return WITHDRAWAL_STATUS_LABELS_BN[status as WithdrawalStatus] || status;
}

export const SUBMISSION_STATUS_LABELS_BN: Record<SubmissionStatus, string> = {
  pending: "পর্যালোচনাধীন",
  approved: "অনুমোদিত",
  rejected: "বাতিল",
  suspended: "স্থগিত",
};

export function submissionStatusLabel(status: string): string {
  return SUBMISSION_STATUS_LABELS_BN[status as SubmissionStatus] || status;
}

/* ── Admin audit log ── */

/** Admin-only server-side; failures are swallowed so UI flows never break. */
export async function logAdminAction(
  action: string,
  entity: string,
  entityId?: string | null,
  details: Record<string, unknown> = {},
): Promise<void> {
  try {
    await db.rpc("log_admin_action", {
      p_action: action,
      p_entity: entity,
      p_entity_id: entityId ?? null,
      p_details: details,
    });
  } catch {
    /* ignore */
  }
}
