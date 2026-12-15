import { supabase } from "@/integrations/supabase/client";

/**
 * Fraud customer checker — client side of the check_customer_fraud RPC.
 * The server returns ONLY aggregate stats for a phone number (no name,
 * address or order details) and rate-limits to 60 checks/user/hour.
 */

export type FraudRiskLevel = "new" | "safe" | "caution" | "risky";

export interface FraudCheckResult {
  phone: string;
  total_orders: number;
  delivered_count: number;
  cancelled_count: number;
  returned_count: number;
  refunded_count: number;
  pending_processing_count: number;
  /** null when no order has reached a final outcome yet */
  success_rate: number | null;
  risk_level: FraudRiskLevel;
  risk_label: string;
}

/** Mirror of the server normalize_bd_phone(): canonical 01XXXXXXXXX or null. */
export function normalizeBdPhone(raw: string): string | null {
  const digits = (raw || "")
    .replace(/[০-৯]/g, (ch) => String("০১২৩৪৫৬৭৮৯".indexOf(ch)))
    .replace(/\D/g, "");
  let d = digits;
  if (digits.length === 13 && digits.startsWith("880")) d = "0" + digits.slice(3);
  else if (digits.length === 12 && digits.startsWith("88")) d = "0" + digits.slice(2);
  else if (digits.length === 10 && digits.startsWith("1")) d = "0" + digits;
  return /^01[3-9]\d{8}$/.test(d) ? d : null;
}

export async function checkCustomerFraud(rawPhone: string): Promise<FraudCheckResult> {
  const phone = normalizeBdPhone(rawPhone);
  if (!phone) throw new Error("invalid_phone");
  const { data, error } = await (supabase as any).rpc("check_customer_fraud", {
    p_phone: phone,
  });
  if (error) throw new Error(error.message || "check_failed");
  return data as FraudCheckResult;
}

/** Friendly Bangla message for the errors the RPC / client can raise. */
export function fraudErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  if (msg.includes("invalid_phone")) return "সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (01XXXXXXXXX)";
  if (msg.includes("rate_limit_exceeded"))
    return "ঘণ্টায় সর্বোচ্চ ৬০ বার চেক করা যায় — কিছুক্ষণ পরে আবার চেষ্টা করুন";
  if (msg.includes("unauthorized")) return "চেক করতে আগে লগইন করুন";
  return "চেক করা যায়নি, আবার চেষ্টা করুন";
}

export const RISK_META: Record<
  FraudRiskLevel,
  { badge: string; banner: string; advice: string }
> = {
  safe: {
    badge: "bg-emerald-100 text-emerald-700 border-emerald-200",
    banner: "bg-emerald-50 border-emerald-200 text-emerald-800",
    advice: "আগের অর্ডারগুলো বেশিরভাগই সফলভাবে ডেলিভার হয়েছে — নিশ্চিন্তে অর্ডার নিতে পারেন।",
  },
  caution: {
    badge: "bg-amber-100 text-amber-700 border-amber-200",
    banner: "bg-amber-50 border-amber-200 text-amber-800",
    advice: "কিছু অর্ডার বাতিল/ফেরত হয়েছে — কাস্টমারকে ফোন করে নিশ্চিত হয়ে অর্ডার নিন, সম্ভব হলে ডেলিভারি চার্জ অগ্রিম নিন।",
  },
  risky: {
    badge: "bg-rose-100 text-rose-700 border-rose-200",
    banner: "bg-rose-50 border-rose-200 text-rose-800",
    advice: "এই নম্বরে বারবার বাতিল/রিটার্ন হয়েছে — ডেলিভারি চার্জ অগ্রিম ছাড়া অর্ডার না নেওয়াই ভালো।",
  },
  new: {
    badge: "bg-slate-100 text-slate-600 border-slate-200",
    banner: "bg-slate-50 border-slate-200 text-slate-600",
    advice: "এই নম্বরে আগের কোনো সম্পন্ন অর্ডারের ইতিহাস নেই — সাধারণ নিয়মে অর্ডার নিন।",
  },
};
