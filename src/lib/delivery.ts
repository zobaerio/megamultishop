import { supabase } from "@/integrations/supabase/client";

/**
 * Step 12 (delivery & logistics) client helpers: district-based
 * delivery zones, courier tracking display, ETA computation.
 *
 * Everything fails SOFT (step 9/10/11 pattern): if migration
 * 20261208330000 has not been applied, the config fetch returns null
 * and Checkout keeps the legacy two-button Dhaka / Outside Dhaka
 * selector with the flat ৳70 / ৳120 charges. Order displays simply
 * omit district / courier lines whose columns are absent.
 */

const db = supabase as any;

/* ── Zones & districts ───────────────────────────────────────────── */

export type DeliveryZone = {
  id: string;
  name: string;
  nameEn: string | null;
  /** Legacy orders.city value this zone maps to. */
  cityKey: "dhaka" | "outside-dhaka";
  charge: number;
  etaMinDays: number;
  etaMaxDays: number;
  isActive: boolean;
  sortOrder: number;
};

export type DeliveryDistrict = {
  id: string;
  name: string;
  nameBn: string | null;
  zoneId: string | null;
  isActive: boolean;
  sortOrder: number;
};

export type DeliveryConfig = {
  zones: DeliveryZone[];
  districts: DeliveryDistrict[];
};

function mapZone(r: any): DeliveryZone {
  return {
    id: r.id,
    name: r.name,
    nameEn: r.name_en ?? null,
    cityKey: r.city_key === "dhaka" ? "dhaka" : "outside-dhaka",
    charge: Number(r.charge) || 0,
    etaMinDays: Number(r.eta_min_days) || 0,
    etaMaxDays: Number(r.eta_max_days) || 0,
    isActive: r.is_active !== false,
    sortOrder: Number(r.sort_order) || 0,
  };
}

function mapDistrict(r: any): DeliveryDistrict {
  return {
    id: r.id,
    name: r.name,
    nameBn: r.name_bn ?? null,
    zoneId: r.zone_id ?? null,
    isActive: r.is_active !== false,
    sortOrder: Number(r.sort_order) || 0,
  };
}

/**
 * Active zones + districts for the storefront. Returns null when the
 * delivery tables are missing/unreadable (pre-migration) or empty —
 * callers then use the legacy flat-charge behaviour.
 */
export async function fetchDeliveryConfig(): Promise<DeliveryConfig | null> {
  try {
    const [zonesRes, districtsRes] = await Promise.all([
      db.from("delivery_zones").select("*").eq("is_active", true).order("sort_order"),
      db.from("delivery_districts").select("*").eq("is_active", true).order("name"),
    ]);
    if (zonesRes.error || districtsRes.error) return null;
    const zones = (zonesRes.data || []).map(mapZone);
    const districts = (districtsRes.data || []).map(mapDistrict);
    if (!zones.length || !districts.length) return null;
    return { zones, districts };
  } catch {
    return null;
  }
}

/** Admin view: every zone/district including inactive rows. */
export async function fetchDeliveryConfigAdmin(): Promise<DeliveryConfig | null> {
  try {
    const [zonesRes, districtsRes] = await Promise.all([
      db.from("delivery_zones").select("*").order("sort_order"),
      db.from("delivery_districts").select("*").order("name"),
    ]);
    if (zonesRes.error || districtsRes.error) return null;
    return {
      zones: (zonesRes.data || []).map(mapZone),
      districts: (districtsRes.data || []).map(mapDistrict),
    };
  } catch {
    return null;
  }
}

export function zoneOfDistrict(
  config: DeliveryConfig,
  district: DeliveryDistrict | null | undefined
): DeliveryZone | null {
  if (!district?.zoneId) return null;
  return config.zones.find((z) => z.id === district.zoneId) || null;
}

/** Fallback defaults matching the live zones (2026-12-15):
 *  ঢাকা সিটি ৳70 · সাব ঢাকা ৳100 · ঢাকার বাহিরে ৳120. */
export const LEGACY_DELIVERY = {
  dhaka: { charge: 70, etaMinDays: 1, etaMaxDays: 3 },
  subDhaka: { charge: 100, etaMinDays: 2, etaMaxDays: 4 },
  outside: { charge: 120, etaMinDays: 3, etaMaxDays: 5 },
} as const;

/* ── Courier zones (reseller order form) ─────────────────────────── */

export type CourierZoneKey = "dhaka-city" | "sub-dhaka" | "outside-dhaka";

export const COURIER_ZONES: {
  key: CourierZoneKey;
  name: string;
  cityKey: "dhaka" | "outside-dhaka";
  charge: number;
}[] = [
  { key: "dhaka-city", name: "ঢাকা সিটি", cityKey: "dhaka", charge: 70 },
  { key: "sub-dhaka", name: "সাব ঢাকা", cityKey: "dhaka", charge: 100 },
  { key: "outside-dhaka", name: "ঢাকার বাহিরে", cityKey: "outside-dhaka", charge: 120 },
];

export function courierZone(key: CourierZoneKey) {
  return COURIER_ZONES.find((z) => z.key === key) || COURIER_ZONES[2];
}

/** COD amount to collect from the customer: when the reseller took
 *  the courier charge in advance, only the product price is collected. */
export function codCollectAmount(order: {
  total?: number | null;
  delivery_charge?: number | null;
  courier_charge_advance?: boolean | null;
}): number {
  const total = Number(order.total) || 0;
  if (!order.courier_charge_advance) return total;
  return Math.max(0, total - (Number(order.delivery_charge) || 0));
}

/* ── Couriers ────────────────────────────────────────────────────── */

/** Couriers the admin can pick when handing over a parcel. */
export const COURIERS = ["Steadfast", "Pathao", "RedX", "Sundarban", "অন্যান্য"] as const;

/**
 * Public courier tracking deep-link for a tracking number.
 *
 * Deliberately returns null for every courier: no deep-link URL
 * pattern has been verified for Steadfast / Pathao / RedX /
 * Sundarban, and an invented link that 404s is worse than none.
 * The UI shows the number as copyable text instead — the customer
 * pastes it on the courier's own tracking page. When a pattern is
 * verified (or the step-12 courier API integration lands), fill it
 * in here and every display surface gains the link at once.
 */
export function courierTrackingUrl(
  _courierName: string | null | undefined,
  _trackingNumber: string | null | undefined
): string | null {
  return null;
}

/* ── ETA ─────────────────────────────────────────────────────────── */

export function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

/** ISO date (YYYY-MM-DD) for a Date, local time. */
export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

type OrderEtaFields = {
  created_at?: string | null;
  city?: string | null;
  estimated_delivery_from?: string | null;
  estimated_delivery_to?: string | null;
  order_status?: string | null;
};

/**
 * The estimated delivery window for an order. Prefers the snapshot
 * stored at checkout (estimated_delivery_from/to); for legacy orders
 * without a snapshot it computes the window from created_at + the
 * default zone days for the order's city key — the same defaults the
 * Shipping Policy states. Always an estimate, never a promise.
 */
export function etaDatesForOrder(
  order: OrderEtaFields
): { from: Date; to: Date } | null {
  if (order.estimated_delivery_from && order.estimated_delivery_to) {
    const from = new Date(`${order.estimated_delivery_from}T00:00:00`);
    const to = new Date(`${order.estimated_delivery_to}T00:00:00`);
    if (!isNaN(from.getTime()) && !isNaN(to.getTime())) return { from, to };
  }
  if (!order.created_at) return null;
  const created = new Date(order.created_at);
  if (isNaN(created.getTime())) return null;
  const win = order.city === "dhaka" ? LEGACY_DELIVERY.dhaka : LEGACY_DELIVERY.outside;
  return { from: addDays(created, win.etaMinDays), to: addDays(created, win.etaMaxDays) };
}

const TERMINAL_STATUSES = ["delivered", "completed", "cancelled", "returned", "refunded"];

/** ETA is only meaningful while the parcel is still on its way. */
export function shouldShowEta(order: OrderEtaFields): boolean {
  return !TERMINAL_STATUSES.includes(order.order_status || "");
}

function fmtBnDate(d: Date): string {
  return d.toLocaleDateString("bn-BD", { day: "numeric", month: "short" });
}

/**
 * "আনুমানিক ডেলিভারি: ১৪ – ১৬ ডিসেম্বর" style label, or null when no
 * ETA applies (terminal status / no dates).
 */
export function formatEtaBn(order: OrderEtaFields): string | null {
  if (!shouldShowEta(order)) return null;
  const eta = etaDatesForOrder(order);
  if (!eta) return null;
  const sameDay = eta.from.toDateString() === eta.to.toDateString();
  const label = sameDay
    ? fmtBnDate(eta.from)
    : `${fmtBnDate(eta.from)} – ${fmtBnDate(eta.to)}`;
  return `আনুমানিক ডেলিভারি: ${label}`;
}

/** English short form for the printable invoice. */
export function formatEtaEn(order: OrderEtaFields): string | null {
  if (!shouldShowEta(order)) return null;
  const eta = etaDatesForOrder(order);
  if (!eta) return null;
  const f = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return eta.from.toDateString() === eta.to.toDateString()
    ? f(eta.from)
    : `${f(eta.from)} – ${f(eta.to)}`;
}
