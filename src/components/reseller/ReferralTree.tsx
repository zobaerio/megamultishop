import { Fragment, useEffect, useState } from "react";
import {
  Crown, Handshake, Coins, TrendingUp, Star, ShoppingCart, Wallet,
  Users, CheckCircle2, ChevronDown, Plus, Network, ListTree,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { LOGO_192_URL, LOGO_HEADER_URL } from "@/lib/brandAssets";
import { fmtTk, fmtNum } from "@/components/reseller/resellerUi";

/**
 * 4 Generation Referral Tree — owner-supplied reference design
 * (2027-01-02), rebuilt as real components (never the PNG: it carries
 * wrong rates / mock numbers). Rates are the LIVE team rates read from
 * site_settings (team_level1..4_percent), defaults 1.5/1/0.5/0.5 only
 * as fallback — same pattern as TeamCommissionDemo / ResellerTeam.
 * Hero = public /reseller-program top. Dashboard = real own-team data
 * from get_my_team() inside the reseller dashboard "আমার টিম" section.
 */

export const DEFAULT_RATES = [1.5, 1, 0.5, 0.5];
export const fmtRate = (r: number) => `${parseFloat(Number(r).toFixed(2))}%`;

export function useTeamRates() {
  const [rates, setRates] = useState<number[]>(DEFAULT_RATES);
  useEffect(() => {
    (async () => {
      try {
        const { data } = await (supabase as any)
          .from("site_settings").select("key,value")
          .in("key", ["team_level1_percent", "team_level2_percent", "team_level3_percent", "team_level4_percent"]);
        if (Array.isArray(data) && data.length) {
          const r = [...DEFAULT_RATES];
          data.forEach((row: any) => {
            const i = Number(String(row.key).match(/level(\d)/)?.[1]) - 1;
            const v = parseFloat(row.value);
            if (i >= 0 && i < 4 && !Number.isNaN(v) && v >= 0) r[i] = v;
          });
          setRates(r);
        }
      } catch { /* defaults stand */ }
    })();
  }, []);
  return rates;
}

const LEVEL_COLORS = ["#1565c0", "#2e7d32", "#ef6c00", "#7b1fa2"];
const LEVEL_BG = ["#e3f2fd", "#e8f5e9", "#fff3e0", "#f3e5f5"];

/* Illustrated generic person avatar (image-style), variant-driven. */
const PEOPLE = [
  { skin: "#f2c49b", hair: "#263238", shirt: "#1565c0", female: false },
  { skin: "#f7cfa5", hair: "#212121", shirt: "#ec407a", female: true },
  { skin: "#e8b088", hair: "#263238", shirt: "#2e7d32", female: false },
  { skin: "#f7cfa5", hair: "#37474f", shirt: "#f9a825", female: true },
  { skin: "#f2c49b", hair: "#212121", shirt: "#6a1b9a", female: false },
  { skin: "#e8b088", hair: "#4e342e", shirt: "#00838f", female: true },
  { skin: "#f2c49b", hair: "#263238", shirt: "#c62828", female: false },
  { skin: "#f7cfa5", hair: "#212121", shirt: "#283593", female: true },
];

export function PersonAvatar({ variant = 0, size = 56, ring = "#1565c0", label }: {
  variant?: number; size?: number; ring?: string; label?: string;
}) {
  const p = PEOPLE[Math.abs(variant) % PEOPLE.length];
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-b from-sky-100 to-sky-300 shadow-md"
      style={{ width: size, height: size, border: `3px solid ${ring}` }}
      title={label} aria-label={label}
    >
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
        {p.female && <path d="M28 38 Q24 78 34 88 L66 88 Q76 78 72 38 Q70 16 50 14 Q30 16 28 38Z" fill={p.hair} />}
        <path d="M18 100 Q22 72 50 70 Q78 72 82 100Z" fill={p.shirt} />
        <circle cx="50" cy="42" r="19" fill={p.skin} />
        {!p.female && <path d="M31 40 Q30 20 50 19 Q70 20 69 40 Q64 28 50 28 Q36 28 31 40Z" fill={p.hair} />}
        {p.female && <path d="M31 42 Q30 20 50 19 Q70 20 69 42 Q66 27 50 27 Q34 27 31 42Z" fill={p.hair} />}
        <circle cx="43" cy="43" r="2.2" fill="#263238" />
        <circle cx="57" cy="43" r="2.2" fill="#263238" />
        <path d="M43 52 Q50 57 57 52" stroke="#8d5a3b" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <circle cx="37" cy="50" r="3.4" fill="#f4a7a7" opacity="0.55" />
        <circle cx="63" cy="50" r="3.4" fill="#f4a7a7" opacity="0.55" />
      </svg>
    </span>
  );
}

function InitialAvatar({ name, size = 40, ring }: { name: string; size?: number; ring: string }) {
  const initial = (name || "?").trim().charAt(0).toUpperCase() || "?";
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-extrabold text-white shadow-md"
      style={{ width: size, height: size, background: ring, border: "3px solid #fff", fontSize: Math.max(11, size * 0.38) }}
      title={name}
    >{initial}</span>
  );
}

/* Tree backdrop: foliage canopy + trunk + grass, drawn as SVG. */
function TreeBackdrop() {
  const blobs: Array<[number, number, number, string]> = [
    [500, 70, 150, "#43a047"], [360, 90, 120, "#388e3c"], [640, 90, 120, "#388e3c"],
    [240, 140, 100, "#43a047"], [760, 140, 100, "#43a047"], [500, 150, 170, "#4caf50"],
    [330, 170, 110, "#66bb6a"], [670, 170, 110, "#66bb6a"], [150, 210, 80, "#388e3c"],
    [850, 210, 80, "#388e3c"], [450, 60, 90, "#66bb6a"], [580, 55, 85, "#81c784"],
    [280, 60, 75, "#81c784"], [720, 60, 75, "#81c784"], [500, 220, 130, "#43a047"],
  ];
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1000 640" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <path d="M470 640 Q480 430 455 320 Q440 250 380 205 L405 185 Q465 235 485 300 Q495 235 545 180 L570 200 Q520 260 515 330 Q530 450 545 640Z" fill="#8d5a2b" />
      <path d="M492 640 Q498 450 488 330 L505 330 Q512 460 518 640Z" fill="#a9713a" opacity="0.7" />
      {blobs.map(([cx, cy, r, fill], i) => <circle key={i} cx={cx} cy={cy} r={r} fill={fill} opacity="0.92" />)}
      {blobs.map(([cx, cy, r], i) => (
        <circle key={`h${i}`} cx={cx - r * 0.3} cy={cy - r * 0.35} r={r * 0.38} fill="#a5d6a7" opacity="0.5" />
      ))}
      <ellipse cx="500" cy="648" rx="560" ry="46" fill="#66bb6a" />
      <ellipse cx="500" cy="640" rx="430" ry="34" fill="#81c784" />
    </svg>
  );
}

function Clouds() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {[
        "left-[4%] top-[6%] h-10 w-32", "right-[6%] top-[10%] h-8 w-24",
        "left-[16%] top-[20%] h-7 w-20", "right-[18%] top-[26%] h-7 w-20",
      ].map((c, i) => (
        <span key={i} className={`absolute rounded-full bg-white/80 blur-[2px] ${c}`} />
      ))}
    </div>
  );
}

function YouBadge({ name, size = 84 }: { name?: string; size?: number }) {
  return (
    <div className="relative z-10 flex flex-col items-center">
      <span className="rounded-full p-1 shadow-xl" style={{ background: "linear-gradient(180deg,#ffd54f,#ffb300)" }}>
        <PersonAvatar variant={0} size={size} ring="#ff8f00" label={name || "You"} />
      </span>
      <span className="-mt-3 rounded-md px-5 py-0.5 text-sm font-extrabold text-[#4e342e] shadow-md sm:text-base"
        style={{ background: "linear-gradient(180deg,#ffe082,#ffc107)" }}>
        {name ? `আপনি` : "You"}
      </span>
      {name && <span className="mt-1 max-w-[180px] truncate rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-[#0d2b52] shadow">{name}</span>}
    </div>
  );
}

function LevelLabel({ level, className = "" }: { level: number; className?: string }) {
  return (
    <div className={`rounded-xl px-2.5 py-1.5 text-center text-white shadow-md ${className}`}
      style={{ background: level === 1 ? "#0d2b52" : LEVEL_COLORS[level - 1] }}>
      <p className="text-[13px] font-extrabold leading-tight sm:text-base">Level {level}</p>
      <p className="text-[9px] font-semibold leading-tight opacity-90 sm:text-[11px]">
        {level === 1 ? "(Your Referrals)" : "(Their Referrals)"}
      </p>
    </div>
  );
}

function CommissionCard({ level, rate, compact = false }: { level: number; rate: number; compact?: boolean }) {
  const heads = [
    "Get Commission from Your Direct Referrals",
    `Get ${fmtRate(rate)} Commission from 2nd Level`,
    `Get ${fmtRate(rate)} Commission from 3rd Level`,
    `Get ${fmtRate(rate)} Commission from 4th Level`,
  ];
  return (
    <div className="overflow-hidden rounded-xl border-2 bg-white shadow-md" style={{ borderColor: LEVEL_COLORS[level - 1] }}>
      <p className={`px-2 text-center font-bold leading-snug text-white ${compact ? "py-1.5 text-[11px]" : "py-2 text-[13px]"}`}
        style={{ background: LEVEL_COLORS[level - 1] }}>{heads[level - 1]}</p>
      <p className={`text-center font-extrabold leading-none text-red-600 ${compact ? "py-1.5 text-2xl" : "py-1.5 text-[34px]"}`}>
        {fmtRate(rate)}
      </p>
    </div>
  );
}

/* Generic illustrated tree rows for the public hero. */
function HeroTree({ avatarSize = 64, clusterSize = 34 }: { avatarSize?: number; clusterSize?: number }) {
  const cols = [0, 1, 2, 3, 4];
  return (
    <div className="relative z-10 flex flex-col items-center">
      <YouBadge size={avatarSize + 22} />
      {/* branch lines */}
      <svg viewBox="0 0 500 34" className="w-full max-w-[560px]" aria-hidden="true">
        <path d="M250 0 V10 M50 34 V16 Q50 10 58 10 H442 Q450 10 450 16 V34 M150 34 V10 M250 34 V10 M350 34 V10"
          stroke="#f9a825" strokeWidth="5" fill="none" strokeLinecap="round" />
      </svg>
      <div className="grid w-full max-w-[560px] justify-items-center" style={{ gridTemplateColumns: "repeat(5,minmax(0,1fr))" }}>
        {cols.map((i) => <PersonAvatar key={i} variant={i} size={avatarSize} ring="#1565c0" />)}
      </div>
      {([2, 3, 4] as const).map((level) => (
        <div key={level} className="w-full max-w-[560px]">
          <svg viewBox="0 0 500 26" className="w-full" aria-hidden="true">
            {cols.map((i) => (
              <path key={i} d={`M${50 + i * 100} 0 V8 M${50 + i * 100} 8 L${34 + i * 100} 24 M${50 + i * 100} 8 V24 M${50 + i * 100} 8 L${66 + i * 100} 24`}
                stroke="#f9a825" strokeWidth="3.5" fill="none" strokeLinecap="round" />
            ))}
          </svg>
          <div className="grid grid-cols-5 justify-items-center">
            {cols.map((i) => (
              <span key={i} className="flex -space-x-2 rounded-full px-1 py-0.5"
                style={{ background: "rgba(255,255,255,.55)", border: `2px solid ${LEVEL_COLORS[level - 1]}` }}>
                {[0, 1, 2].map((j) => (
                  <PersonAvatar key={j} variant={i + j + level} size={level === 4 ? clusterSize - 8 : clusterSize}
                    ring={LEVEL_COLORS[level - 1]} />
                ))}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function WoodenSign() {
  return (
    <div className="relative z-10 mx-auto mt-4 flex w-fit max-w-full items-center gap-2.5 rounded-2xl border-4 border-[#8d5a2b] px-4 py-2.5 shadow-xl sm:gap-3 sm:px-7 sm:py-3"
      style={{ background: "linear-gradient(180deg,#ffe0b2,#ffcc80)" }}>
      <TrendingUp className="h-8 w-8 shrink-0 text-red-600 sm:h-10 sm:w-10" />
      <p className="text-center font-extrabold leading-tight text-[#263238]">
        <span className="block text-base sm:text-2xl">Grow Your Network</span>
        <span className="block text-lg text-red-600 sm:text-3xl">Earn More!</span>
      </p>
    </div>
  );
}

function BottomStrip() {
  const items = [
    { icon: Handshake, text: "Build Your Team" },
    { icon: Coins, text: "Earn Commission" },
    { icon: TrendingUp, text: "Grow Together" },
    { icon: Star, text: "Be Successful" },
  ];
  return (
    <div className="relative z-10 mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
      <div className="grid flex-1 grid-cols-2 overflow-hidden rounded-2xl bg-white/95 shadow-lg lg:grid-cols-4">
        {items.map((it, i) => (
          <div key={it.text} className={`flex items-center justify-center gap-2 px-2 py-2.5 text-[12px] font-extrabold text-[#0d2b52] sm:text-sm ${i > 0 ? "border-l border-slate-200" : ""}`}>
            <it.icon className={`h-5 w-5 shrink-0 ${i === 3 ? "fill-amber-400 text-amber-500" : "text-[#1565c0]"}`} />
            {it.text}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-center gap-2.5 rounded-2xl bg-[#0d2b52] px-4 py-2.5 text-white shadow-lg">
        <ShoppingCart className="h-7 w-7 shrink-0" />
        <p className="leading-tight">
          <span className="block text-sm font-extrabold">Mega Multi Shop</span>
          <span className="block text-[11px] font-bold text-amber-300">Your Growth Partner</span>
        </p>
      </div>
    </div>
  );
}

/** Public hero — top of /reseller-program (reference image 1). */
export function ReferralTreeHero() {
  const rates = useTeamRates();
  return (
    <section aria-label="4 Generation Referral Tree"
      className="relative overflow-hidden rounded-3xl shadow-xl ring-1 ring-sky-200"
      style={{ background: "linear-gradient(180deg,#b3e5fc 0%,#e1f5fe 45%,#c8e6c9 100%)" }}>
      <Clouds />
      <div className="relative px-3 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6">
        {/* Header: logo left, crown badge right */}
        <div className="relative z-20 flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <img src={LOGO_192_URL} alt="Mega Multi Shop" width={56} height={56} loading="eager" decoding="async"
              onError={(e) => { const img = e.currentTarget; if (!img.dataset.fallback) { img.dataset.fallback = "1"; img.src = LOGO_HEADER_URL; } }}
              className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl bg-white/90 object-contain p-1 text-transparent shadow sm:h-16 sm:w-16" />
            <div>
              <p className="text-xl font-extrabold leading-none sm:text-3xl">
                <span className="text-[#0d47a1]">Mega </span>
                <span className="text-[#ef6c00]">Multi </span>
                <span className="text-[#0d47a1]">Shop</span>
              </p>
              <p className="mt-1 text-[11px] font-bold tracking-wide text-[#37474f] sm:text-sm">— Shop • Refer • Earn —</p>
            </div>
          </div>
          <div className="w-full min-w-0 max-w-full sm:ml-auto sm:w-auto sm:max-w-[430px]">
            <div className="flex items-center gap-2 rounded-xl bg-[#0d2b52] px-3 py-2 text-white shadow-lg sm:px-4">
              <Crown className="h-6 w-6 shrink-0 fill-amber-400 text-amber-400 sm:h-8 sm:w-8" />
              <p className="min-w-0 break-words text-sm font-extrabold leading-tight sm:text-xl">
                <span className="text-amber-400">4</span> Generation Referral Tree
              </p>
            </div>
            <p className="mt-1.5 whitespace-normal break-words rounded-lg bg-amber-300 px-2 py-1 text-center text-[11px] font-extrabold leading-snug text-[#4e342e] shadow sm:px-3 sm:text-[13px]">
              Invite Friends / Earn Commission for 4 Levels!
            </p>
            <p className="mt-1.5 whitespace-normal break-words px-1 text-center text-[11px] font-bold leading-snug text-[#0d2b52]">
              বন্ধুদের যোগ করুন — ৪ লেভেল পর্যন্ত কমিশন পান, সম্পূর্ণ ফ্রি
            </p>
          </div>
        </div>

        {/* Desktop: labels | tree | commission cards */}
        <div className="relative mt-2 hidden lg:grid lg:grid-cols-[150px_minmax(0,1fr)_215px] lg:items-start lg:gap-3">
          <div className="relative z-10">
            {[1, 2, 3, 4].map((l, i) => (
              <div key={l} className="absolute left-0 right-0" style={{ top: [218, 330, 402, 468][i] }}>
                <LevelLabel level={l} />
              </div>
            ))}
          </div>
          <div className="relative">
            <TreeBackdrop />
            <div className="relative px-2 pb-2 pt-1"><HeroTree avatarSize={76} clusterSize={40} /></div>
          </div>
          <div className="relative z-10 flex flex-col gap-2 pt-[196px]">
            {[1, 2, 3, 4].map((l) => <CommissionCard key={l} level={l} rate={rates[l - 1]} />)}
          </div>
        </div>

        {/* Phone / tablet: tree full width, cards 2×2 below */}
        <div className="relative mt-1 lg:hidden">
          <TreeBackdrop />
          <div className="relative px-1 pb-1 pt-1">
            <HeroTree avatarSize={52} clusterSize={27} />
          </div>
          <div className="relative z-10 mt-3 grid grid-cols-4 gap-1.5">
            {[1, 2, 3, 4].map((l) => <LevelLabel key={l} level={l} />)}
          </div>
          <div className="relative z-10 mt-2 grid grid-cols-2 gap-2">
            {[1, 2, 3, 4].map((l) => <CommissionCard key={l} level={l} rate={rates[l - 1]} compact />)}
          </div>
        </div>

        <WoodenSign />
        <BottomStrip />
        <p className="relative z-10 mt-3 text-center text-[11px] font-semibold leading-relaxed text-[#37474f]">
          টিম মেম্বারের অর্ডার ডেলিভারি সম্পন্ন হলে ডেলিভারি চার্জ বাদে প্রোডাক্টের দামের উপর
          Level 1-এ {fmtRate(rates[0])}, Level 2-এ {fmtRate(rates[1])}, Level 3-এ {fmtRate(rates[2])},
          Level 4-এ {fmtRate(rates[3])} কমিশন ওয়ালেটে জমা হয়। আয় আসল বিক্রির উপর নির্ভর করে।
        </p>
      </div>
    </section>
  );
}

/* ---------------- Dashboard (reference image 2, real data) ---------------- */

export type TreeMember = {
  level: number; name: string; shop_name: string | null;
  joined_at: string; delivered_orders: number;
  joined_count?: number; referrer_name?: string | null;
};
export type ReferrerRow = {
  level: number; referrer_name: string; joined_members: number; commission_amount: number;
};
export type TreeTeamData = {
  levels: Array<{ level: number; members: number; delivered_orders: number; commission_earned: number }>;
  total_members: number; total_delivered_orders: number; total_commission_earned: number;
  members: TreeMember[]; referrers?: ReferrerRow[]; my_name?: string | null; my_shop_name?: string | null;
};

export function ReferralTreeDashboard({ team, rates }: { team: TreeTeamData | null; rates: number[] }) {
  const [openRow, setOpenRow] = useState<number | null>(null);
  const members = team?.members ?? [];
  const byLevel = (l: number) => members.filter((m) => m.level === l);
  const levelRow = (l: number) =>
    team?.levels?.find((x) => x.level === l) ?? { level: l, members: byLevel(l).length, delivered_orders: 0, commission_earned: 0 };
  const direct = levelRow(1).members;
  const myName = team?.my_shop_name || team?.my_name || "আপনি";
  const l1Shown = byLevel(1).slice(0, 5);
  const emptySlots = Math.max(0, 5 - l1Shown.length);

  const referrers: ReferrerRow[] = team?.referrers?.length
    ? team.referrers
    : [{ level: 1, referrer_name: myName, joined_members: direct, commission_amount: levelRow(1).commission_earned }];

  return (
    <section aria-label="Referral Tree Dashboard" className="overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-3 border-b border-sky-100 bg-gradient-to-r from-sky-50 to-white px-4 py-3.5 sm:px-5">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#1565c0] text-white shadow">
          <Network className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-base font-extrabold text-[#0d2b52] sm:text-xl">Referral Tree Dashboard</h2>
          <p className="text-[11px] text-muted-foreground sm:text-xs">আপনার রেফারেল নেটওয়ার্ক ও কমিশন — আসল তথ্য, লাইভ</p>
        </div>
        <span className="ml-auto hidden items-center gap-2 rounded-full bg-sky-50 px-3 py-1.5 text-xs font-bold text-[#0d2b52] ring-1 ring-sky-100 sm:inline-flex">
          <PersonAvatar variant={0} size={26} ring="#ff8f00" /> {myName}
        </span>
      </div>

      <div className="grid gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* Tree panel */}
        <div className="relative overflow-hidden rounded-2xl ring-1 ring-sky-100"
          style={{ background: "linear-gradient(180deg,#b3e5fc 0%,#e1f5fe 50%,#c8e6c9 100%)" }}>
          <Clouds />
          <div className="relative px-2.5 pb-4 pt-3 sm:px-4">
            <div className="relative z-20 flex items-start justify-between gap-2">
              <div className="rounded-xl bg-[#0d47a1] px-3 py-2 text-white shadow-lg">
                <p className="flex items-center gap-1.5 text-[10px] font-bold leading-tight sm:text-[11px]">
                  <Users className="h-4 w-4 shrink-0" /> Total Direct Referrals (Level 1)
                </p>
                <p className="mt-0.5 text-center text-2xl font-extrabold leading-none text-amber-300 sm:text-3xl">{fmtNum(direct)}</p>
              </div>
              <p className="rounded-lg bg-white/85 px-2 py-1 text-right text-[10px] font-bold leading-snug text-[#0d2b52] shadow sm:text-[11px]">
                মোট নেটওয়ার্ক: {fmtNum(team?.total_members ?? 0)} জন
              </p>
            </div>

            <div className="relative mt-1">
              <TreeBackdrop />
              <div className="relative z-10 flex flex-col items-center px-1 pb-1 pt-1">
                <YouBadge name={myName} size={72} />
                <svg viewBox="0 0 500 30" className="w-full max-w-[540px]" aria-hidden="true">
                  <path d="M250 0 V8 M50 30 V14 Q50 8 58 8 H442 Q450 8 450 14 V30 M150 30 V8 M250 30 V8 M350 30 V8"
                    stroke="#f9a825" strokeWidth="5" fill="none" strokeLinecap="round" />
                </svg>
                {/* Level 1 real members + inviting empty slots */}
                <div className="grid w-full max-w-[540px] justify-items-center gap-1" style={{ gridTemplateColumns: "repeat(5,minmax(0,1fr))" }}>
                  {l1Shown.map((m, i) => (
                    <div key={i} className="flex w-full min-w-0 flex-col items-center">
                      <InitialAvatar name={m.shop_name || m.name} size={52} ring={LEVEL_COLORS[0]} />
                      <p className="mt-1 w-full self-stretch truncate text-center text-[10px] font-bold text-[#0d2b52]">{m.shop_name || m.name}</p>
                      <span className="mt-0.5 rounded-md border border-green-600 bg-white px-1.5 py-0.5 text-center text-[10px] font-extrabold leading-tight text-green-800 shadow-sm">
                        {fmtNum(m.joined_count ?? 0)}<span className="block text-[8px] font-bold">Joined</span>
                      </span>
                    </div>
                  ))}
                  {Array.from({ length: emptySlots }).map((_, i) => (
                    <div key={`e${i}`} className="flex w-full min-w-0 flex-col items-center">
                      <span className="inline-flex items-center justify-center rounded-full border-[3px] border-dashed border-[#1565c0]/60 bg-white/70 text-[#1565c0]"
                        style={{ width: 52, height: 52 }} title="খালি জায়গা — বন্ধুকে যোগ করুন">
                        <Plus className="h-5 w-5" />
                      </span>
                      <p className="mt-1 w-full self-stretch truncate text-center text-[10px] font-semibold text-[#37474f]">খালি</p>
                      <span className="mt-0.5 rounded-md border border-dashed border-slate-400 bg-white/80 px-1.5 py-0.5 text-center text-[9px] font-bold leading-tight text-slate-500">
                        যোগ করুন
                      </span>
                    </div>
                  ))}
                </div>
                {direct > 5 && (
                  <p className="mt-1.5 rounded-full bg-[#0d2b52] px-3 py-0.5 text-[11px] font-bold text-white shadow">
                    আরও {fmtNum(direct - 5)} জন Level 1 মেম্বার
                  </p>
                )}

                {/* Levels 2–4 real clusters */}
                {([2, 3, 4] as const).map((level) => {
                  const list = byLevel(level);
                  const shown = list.slice(0, 15);
                  return (
                    <div key={level} className="mt-2.5 w-full max-w-[540px]">
                      <div className="flex items-center gap-2">
                        <LevelLabel level={level} className="w-[86px] shrink-0 sm:w-[104px]" />
                        <span className="h-0 flex-1 border-t-2 border-dashed" style={{ borderColor: LEVEL_COLORS[level - 1] }} />
                        <span className="shrink-0 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-extrabold shadow" style={{ color: LEVEL_COLORS[level - 1] }}>
                          {fmtNum(levelRow(level).members)} জন
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5 pl-[94px] sm:pl-[112px]">
                        {shown.length ? shown.map((m, i) => (
                          <InitialAvatar key={i} name={m.shop_name || m.name} size={level === 4 ? 30 : 36} ring={LEVEL_COLORS[level - 1]} />
                        )) : (
                          <span className="rounded-full bg-white/80 px-3 py-1 text-[11px] font-semibold text-slate-500 shadow-sm">
                            এখনো কেউ নেই — টিম বাড়লেই এখানে দেখা যাবে
                          </span>
                        )}
                        {list.length > shown.length && (
                          <span className="rounded-full px-2 py-1 text-[11px] font-extrabold text-white shadow" style={{ background: LEVEL_COLORS[level - 1] }}>
                            +{fmtNum(list.length - shown.length)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            {direct === 0 && (
              <p className="relative z-10 mx-auto mt-3 max-w-md rounded-xl bg-white/90 px-3 py-2 text-center text-xs font-semibold leading-relaxed text-[#37474f] shadow">
                আপনার টিম এখনো খালি। উপরের রেফারেল লিংক বা সেলার কোড শেয়ার করে প্রথম মেম্বার যোগ করুন — সম্পূর্ণ ফ্রি।
              </p>
            )}
          </div>
        </div>

        {/* Commission summary */}
        <div className="flex flex-col gap-3">
          <div className="overflow-hidden rounded-2xl ring-1 ring-sky-100">
            <p className="flex items-center gap-2 bg-[#0d2b52] px-4 py-2.5 text-sm font-extrabold text-white">
              <Star className="h-5 w-5 fill-amber-400 text-amber-400" /> Commission Summary
            </p>
            <div className="bg-white px-4 py-3 text-center">
              <p className="text-xs font-bold text-slate-600">Total Commission Earned</p>
              <p className="mt-1 flex items-center justify-center gap-2 text-3xl font-extrabold text-green-700">
                <Wallet className="h-8 w-8 text-amber-500" /> {fmtTk(team?.total_commission_earned ?? 0)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">ডেলিভারি সম্পন্ন অর্ডার থেকে ওয়ালেটে জমা</p>
            </div>
          </div>

          <div className="rounded-2xl border border-sky-100 bg-white px-4 py-3">
            <p className="text-sm font-extrabold text-[#0d2b52]">Level-wise Commission</p>
            <ul className="mt-2 space-y-2">
              {[1, 2, 3, 4].map((l) => (
                <li key={l} className="flex items-center gap-2 text-sm">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: LEVEL_COLORS[l - 1] }} />
                  <span className="min-w-0 flex-1 font-semibold text-slate-700">
                    Level {l} ({fmtRate(rates[l - 1])})
                    <span className="block text-[10px] font-medium text-muted-foreground">{fmtNum(levelRow(l).members)} জন মেম্বার</span>
                  </span>
                  <span className="font-extrabold" style={{ color: LEVEL_COLORS[l - 1] }}>{fmtTk(levelRow(l).commission_earned)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-center">
            <p className="flex items-center justify-center gap-1.5 text-xs font-extrabold text-green-900">
              <CheckCircle2 className="h-4 w-4 text-green-600" /> Total Network Members
            </p>
            <p className="mt-1 flex items-center justify-center gap-2 text-3xl font-extrabold text-green-700">
              <Users className="h-7 w-7 text-[#1565c0]" /> {fmtNum(team?.total_members ?? 0)}
            </p>
          </div>
        </div>
      </div>

      {/* Detailed referral tree table */}
      <div className="px-3 pb-4 sm:px-4">
        <div className="overflow-hidden rounded-2xl border border-sky-100">
          <p className="flex items-center gap-2 bg-sky-50 px-3 py-2.5 text-sm font-extrabold text-[#0d2b52] sm:px-4">
            <ListTree className="h-5 w-5 text-[#1565c0]" /> Detailed Referral Tree
            <span className="ml-auto text-[10px] font-semibold text-muted-foreground">সব সময়ের আসল হিসাব</span>
          </p>
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-left text-[10px] sm:min-w-[520px] sm:text-sm">
              <colgroup><col style={{width:"15%"}}/><col style={{width:"20%"}}/><col style={{width:"14%"}}/><col style={{width:"11%"}}/><col style={{width:"16%"}}/><col style={{width:"24%"}}/></colgroup>
              <thead>
                <tr className="border-b border-sky-100 text-[9px] uppercase tracking-normal text-slate-500 sm:text-[11px] sm:tracking-wide">
                  <th className="px-1 py-2 font-bold sm:px-3">Level</th>
                  <th className="px-1 py-2 font-bold sm:px-2">Referrer</th>
                  <th className="px-1 py-2 font-bold sm:px-2">Joined<span className="hidden sm:inline"> Members</span></th>
                  <th className="px-1 py-2 font-bold sm:px-2"><span className="hidden sm:inline">Commission </span>Rate</th>
                  <th className="px-1 py-2 font-bold sm:px-2"><span className="hidden sm:inline">Commission </span>Amount</th>
                  <th className="px-1 py-2 text-right font-bold sm:px-3">Details</th>
                </tr>
              </thead>
              <tbody>
                {referrers.map((r, i) => (
                  <Fragment key={i}>
                    <tr className="border-b border-sky-50">
                      <td className="px-1 py-2.5 sm:px-3">
                        <span className="flex items-center gap-1 font-bold leading-tight text-slate-700 sm:gap-1.5">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: LEVEL_COLORS[r.level - 1] }} />
                          Level {r.level}
                          <span className="hidden font-medium text-muted-foreground sm:inline">
                            {r.level === 1 ? "(Your Referrals)" : `(From Level ${r.level - 1})`}
                          </span>
                        </span>
                      </td>
                      <td className="truncate px-1 py-2.5 font-semibold text-slate-700 sm:px-2">
                        {r.level === 1 ? `You (${r.referrer_name})` : r.referrer_name}
                      </td>
                      <td className="px-1 py-2.5 font-semibold sm:px-2">{fmtNum(r.joined_members)}<span className="hidden sm:inline"> {r.joined_members === 1 ? "Member" : "Members"}</span></td>
                      <td className="px-1 py-2.5 font-semibold sm:px-2">{fmtRate(rates[r.level - 1])}</td>
                      <td className="px-1 py-2.5 font-extrabold text-green-700 sm:px-2">{fmtTk(r.commission_amount)}</td>
                      <td className="px-1 py-2.5 text-right sm:px-3">
                        <button type="button" onClick={() => setOpenRow(openRow === i ? null : i)}
                          className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-lg bg-[#1565c0] px-1.5 py-1.5 text-[10px] sm:text-[11px] font-bold text-white shadow-sm hover:opacity-90 sm:px-2.5">
                          <span className="hidden sm:inline">View&nbsp;</span>Details <ChevronDown className={`h-3 w-3 shrink-0 transition-transform sm:h-3.5 sm:w-3.5 ${openRow === i ? "rotate-180" : ""}`} />
                        </button>
                      </td>
                    </tr>
                    {openRow === i && (
                      <tr className="border-b border-sky-50 bg-sky-50/60">
                        <td colSpan={6} className="px-3 py-2.5">
                          {byLevel(r.level).length ? (
                            <span className="flex flex-wrap gap-1.5">
                              {byLevel(r.level).slice(0, 30).map((m, j) => (
                                <span key={j} className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-sky-100">
                                  {m.shop_name || m.name} • ডেলিভার্ড {fmtNum(m.delivered_orders)}
                                </span>
                              ))}
                              {byLevel(r.level).length > 30 && (
                                <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-slate-500 ring-1 ring-sky-100">
                                  +{fmtNum(byLevel(r.level).length - 30)} জন আরও
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-500">
                              এই লেভেলে এখনো কোনো মেম্বার নেই।
                            </span>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <p className="bg-white px-3 py-2 text-[10px] leading-relaxed text-muted-foreground sm:px-4">
            কমিশন শুধু ডেলিভারি সম্পন্ন অর্ডারে, ডেলিভারি চার্জ বাদে হিসাব হয়। বাতিল/রিটার্ন হলে সমন্বয় হয়ে যায়।
          </p>
        </div>
      </div>
    </section>
  );
}
