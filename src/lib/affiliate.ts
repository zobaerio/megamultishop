import { supabase } from "@/integrations/supabase/client";

/**
 * Universal affiliate commission (2026-12-15): ANY registered user
 * sharing ANY product link earns ৫% commission (admin-configurable)
 * on sales through their link. Attribution: last click wins, kept
 * 30 days in localStorage; the server resolves the code and guards
 * self-purchase / double-commission at order insert
 * (handle_reseller_commission).
 */

const REF_KEY = "mms_ref";
const REF_AT_KEY = "mms_ref_at";
export const AFFILIATE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export function captureAffiliateRef(ref: string | null | undefined) {
  if (!ref) return;
  try {
    localStorage.setItem(REF_KEY, ref);
    localStorage.setItem(REF_AT_KEY, String(Date.now()));
  } catch {
    /* storage unavailable */
  }
}

/** Stored ref if still inside the 30-day window, else "" (and cleared). */
export function getStoredAffiliateRef(): string {
  try {
    const ref = localStorage.getItem(REF_KEY) || "";
    if (!ref) return "";
    const at = Number(localStorage.getItem(REF_AT_KEY) || 0);
    // Legacy refs saved before timestamps existed: start their window now.
    if (!at) {
      localStorage.setItem(REF_AT_KEY, String(Date.now()));
      return ref;
    }
    if (Date.now() - at > AFFILIATE_WINDOW_MS) {
      localStorage.removeItem(REF_KEY);
      localStorage.removeItem(REF_AT_KEY);
      return "";
    }
    return ref;
  } catch {
    return "";
  }
}

let codeCache: { userId: string; code: string } | null = null;

/** My short affiliate code, created on first use (RPC). */
export async function getMyAffiliateCode(userId: string): Promise<string> {
  if (codeCache?.userId === userId) return codeCache.code;
  const { data, error } = await (supabase as any).rpc("get_or_create_affiliate_code");
  const code = !error && typeof data === "string" && data ? data : userId.slice(0, 8);
  codeCache = { userId, code };
  return code;
}

export type AffiliateConfig = { enabled: boolean; percent: number };

let configCache: AffiliateConfig | null = null;

export async function fetchAffiliateConfig(): Promise<AffiliateConfig> {
  if (configCache) return configCache;
  let cfg: AffiliateConfig = { enabled: true, percent: 5 };
  try {
    const { data } = await supabase
      .from("site_settings")
      .select("key, value")
      .in("key", ["affiliate_enabled", "affiliate_commission_percent"]);
    const m = new Map((data || []).map((r: any) => [r.key, r.value || ""]));
    const pct = Number(m.get("affiliate_commission_percent"));
    cfg = {
      enabled: m.get("affiliate_enabled") !== "false",
      percent: Number.isFinite(pct) && pct >= 0 && pct <= 100 ? pct : 5,
    };
  } catch {
    /* defaults stand */
  }
  configCache = cfg;
  return cfg;
}

export const bnNum = (n: number) => n.toLocaleString("bn-BD");
