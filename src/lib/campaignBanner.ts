import { supabase } from "@/integrations/supabase/client";

/**
 * Monthly reseller offer-campaign banner (owner request 2026-12-15).
 *
 * The campaign auto-generates every month from the current date — no
 * cron, no manual banner making. Month name (Bangla) + seasonal label
 * + 1st–last-day date range are computed; amounts/counts come from
 * site_settings (Admin → Resellers → প্রোগ্রাম সেটিংস → মাসিক
 * ক্যাম্পেইন ব্যানার) with modest defaults. Admin can override the
 * title, set a custom date range, or disable the banner entirely.
 */

export const CAMPAIGN_SETTING_KEYS = [
  "campaign_banner_enabled",
  "campaign_banner_title",
  "campaign_top_seller_amount",
  "campaign_top_seller_count",
  "campaign_registration_amount",
  "campaign_registration_count",
  "campaign_top_leader_amount",
  "campaign_top_leader_count",
  "campaign_banner_start_date",
  "campaign_banner_end_date",
] as const;

export interface CampaignSettings {
  enabled: boolean;
  titleOverride: string;
  topSellerAmount: number;
  topSellerCount: number;
  registrationAmount: number;
  registrationCount: number;
  topLeaderAmount: number;
  topLeaderCount: number;
  startDate: string; // yyyy-mm-dd or ""
  endDate: string;
}

export const CAMPAIGN_DEFAULTS: CampaignSettings = {
  enabled: true,
  titleOverride: "",
  topSellerAmount: 5000,
  topSellerCount: 10,
  registrationAmount: 2000,
  registrationCount: 50,
  topLeaderAmount: 3000,
  topLeaderCount: 5,
  startDate: "",
  endDate: "",
};

const BN_MONTHS = [
  "জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন",
  "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর",
];

/** Seasonal campaign label per month (0-based). */
const SEASON_BY_MONTH = [
  "উইন্টার", // Jan
  "বসন্ত", // Feb
  "বসন্ত", // Mar
  "গ্রীষ্মকালীন", // Apr
  "গ্রীষ্মকালীন", // May
  "বর্ষা", // Jun
  "বর্ষা", // Jul
  "বর্ষা", // Aug
  "শরৎ", // Sep
  "শরৎ", // Oct
  "উইন্টার", // Nov
  "উইন্টার", // Dec
];

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
export const toBn = (n: number | string): string =>
  String(n).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);

export const fmtBnTk = (n: number): string =>
  `৳${toBn(n.toLocaleString("en-IN"))}`;

function parseDateOnly(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export interface Campaign {
  enabled: boolean;
  title: string;
  totalPool: number;
  start: Date;
  end: Date;
  dateLabel: string;
  boxes: {
    key: "topSeller" | "registration" | "topLeader";
    label: string;
    amount: number;
    count: number;
    sub: string;
  }[];
}

/** Pure computation — pass any date to preview/verify month rollover. */
export function computeCampaign(
  now: Date,
  settings: CampaignSettings = CAMPAIGN_DEFAULTS,
): Campaign {
  const month = now.getMonth();
  const year = now.getFullYear();
  const autoStart = new Date(year, month, 1);
  const autoEnd = new Date(year, month + 1, 0); // last day of month

  const customStart = settings.startDate ? parseDateOnly(settings.startDate) : null;
  const customEnd = settings.endDate ? parseDateOnly(settings.endDate) : null;
  const start = customStart ?? autoStart;
  const end = customEnd ?? autoEnd;

  const title =
    settings.titleOverride.trim() ||
    `${SEASON_BY_MONTH[month]} সেলস ক্যাম্পেইন — ${BN_MONTHS[month]} ${toBn(year)}`;

  const sameMonth =
    start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  const dateLabel = sameMonth
    ? `${toBn(start.getDate())} – ${toBn(end.getDate())} ${BN_MONTHS[end.getMonth()]} ${toBn(end.getFullYear())}`
    : `${toBn(start.getDate())} ${BN_MONTHS[start.getMonth()]} – ${toBn(end.getDate())} ${BN_MONTHS[end.getMonth()]} ${toBn(end.getFullYear())}`;

  return {
    enabled: settings.enabled,
    title,
    totalPool:
      settings.topSellerAmount +
      settings.registrationAmount +
      settings.topLeaderAmount,
    start,
    end,
    dateLabel,
    boxes: [
      {
        key: "topSeller",
        label: "টপ সেলার বোনাস",
        amount: settings.topSellerAmount,
        count: settings.topSellerCount,
        sub: `টপ ${toBn(settings.topSellerCount)} জন সেলার পাবেন সর্বমোট`,
      },
      {
        key: "registration",
        label: "রেজিস্ট্রেশন বোনাস",
        amount: settings.registrationAmount,
        count: settings.registrationCount,
        sub: `টপ ${toBn(settings.registrationCount)} জন লিডার পাবেন সর্বমোট`,
      },
      {
        key: "topLeader",
        label: "টপ লিডার বোনাস",
        amount: settings.topLeaderAmount,
        count: settings.topLeaderCount,
        sub: `টপ ${toBn(settings.topLeaderCount)} জন লিডার সেলার পাবেন সর্বমোট`,
      },
    ],
  };
}

const num = (v: string | undefined, fallback: number): number => {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isFinite(n) && n >= 0 ? n : fallback;
};

export function settingsFromRows(
  rows: { key: string; value: string | null }[],
): CampaignSettings {
  const m = new Map(rows.map((r) => [r.key, r.value ?? ""]));
  const d = CAMPAIGN_DEFAULTS;
  return {
    enabled: m.get("campaign_banner_enabled") !== "false",
    titleOverride: m.get("campaign_banner_title") || "",
    topSellerAmount: num(m.get("campaign_top_seller_amount"), d.topSellerAmount),
    topSellerCount: num(m.get("campaign_top_seller_count"), d.topSellerCount),
    registrationAmount: num(m.get("campaign_registration_amount"), d.registrationAmount),
    registrationCount: num(m.get("campaign_registration_count"), d.registrationCount),
    topLeaderAmount: num(m.get("campaign_top_leader_amount"), d.topLeaderAmount),
    topLeaderCount: num(m.get("campaign_top_leader_count"), d.topLeaderCount),
    startDate: m.get("campaign_banner_start_date") || "",
    endDate: m.get("campaign_banner_end_date") || "",
  };
}

let cache: { at: number; settings: CampaignSettings } | null = null;

/** Fetch campaign settings (60s in-memory cache; defaults on failure). */
export async function fetchCampaignSettings(): Promise<CampaignSettings> {
  if (cache && Date.now() - cache.at < 60_000) return cache.settings;
  try {
    const { data } = await supabase
      .from("site_settings")
      .select("key, value")
      .in("key", [...CAMPAIGN_SETTING_KEYS]);
    const settings = settingsFromRows((data as any[]) || []);
    cache = { at: Date.now(), settings };
    return settings;
  } catch {
    return CAMPAIGN_DEFAULTS;
  }
}
