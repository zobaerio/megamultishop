import { supabase } from "@/integrations/supabase/client";

export const DEFAULT_WHATSAPP_NUMBER = "8801623334842";

/** Normalize a Bangladeshi/international number into wa.me digit form. */
export function normalizeWhatsAppNumber(input: string): string {
  const digits = (input || "").replace(/\D/g, "");
  if (!digits) return DEFAULT_WHATSAPP_NUMBER;
  if (digits.startsWith("880")) return digits;
  if (digits.startsWith("0")) return `880${digits.slice(1)}`;
  if (digits.startsWith("1") && digits.length === 10) return `880${digits}`;
  return digits;
}

export async function getWhatsAppNumber(): Promise<string> {
  try {
    const { data } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", "whatsapp_number")
      .maybeSingle();
    return normalizeWhatsAppNumber(data?.value || DEFAULT_WHATSAPP_NUMBER);
  } catch {
    return DEFAULT_WHATSAPP_NUMBER;
  }
}

/* ── Manual payment settings ── */

export type PaymentSettings = {
  bkashNumber: string;
  nagadNumber: string;
  bankDetails: string;
};

export const PAYMENT_SETTING_KEYS = [
  "payment_bkash_number",
  "payment_nagad_number",
  "payment_bank_details",
] as const;

export async function getPaymentSettings(): Promise<PaymentSettings> {
  try {
    const { data } = await supabase
      .from("site_settings")
      .select("key, value")
      .in("key", PAYMENT_SETTING_KEYS as unknown as string[]);
    const map = new Map((data || []).map((r) => [r.key, r.value || ""]));
    return {
      bkashNumber: map.get("payment_bkash_number") || "",
      nagadNumber: map.get("payment_nagad_number") || "",
      bankDetails: map.get("payment_bank_details") || "",
    };
  } catch {
    return { bkashNumber: "", nagadNumber: "", bankDetails: "" };
  }
}

/* ── Analytics settings (Step 14) ── */

export type AnalyticsSettings = {
  ga4MeasurementId: string;
  metaPixelId: string;
};

export const ANALYTICS_SETTING_KEYS = [
  "ga4_measurement_id",
  "meta_pixel_id",
] as const;

/**
 * GA4 / Meta Pixel IDs are owner-supplied configuration, never
 * hardcoded. Empty string = not configured = nothing is loaded.
 * Fails soft to empty settings on any error.
 */
export async function getAnalyticsSettings(): Promise<AnalyticsSettings> {
  try {
    const { data } = await supabase
      .from("site_settings")
      .select("key, value")
      .in("key", ANALYTICS_SETTING_KEYS as unknown as string[]);
    const map = new Map((data || []).map((r) => [r.key, r.value || ""]));
    return {
      ga4MeasurementId: (map.get("ga4_measurement_id") || "").trim(),
      metaPixelId: (map.get("meta_pixel_id") || "").trim(),
    };
  } catch {
    return { ga4MeasurementId: "", metaPixelId: "" };
  }
}
