import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Trophy, Gift, Crown, CalendarDays, Sparkles, ArrowRight } from "lucide-react";
import {
  computeCampaign,
  fetchCampaignSettings,
  fmtBnTk,
  toBn,
  type Campaign,
} from "@/lib/campaignBanner";

/**
 * Monthly offer-campaign banner — auto-generated each month from the
 * date + admin settings (see lib/campaignBanner.ts). Premium
 * orange-red gradient design in MegaMultiShop brand colours.
 * variant "full": dashboard / reseller-program. "compact": homepage
 * slim strip linking to /reseller-program.
 */

const BOX_STYLES = [
  {
    icon: Trophy,
    head: "bg-gradient-to-r from-amber-500 to-orange-600",
    amount: "text-orange-600",
    ring: "ring-amber-200",
  },
  {
    icon: Gift,
    head: "bg-gradient-to-r from-fuchsia-600 to-purple-600",
    amount: "text-purple-700",
    ring: "ring-purple-200",
  },
  {
    icon: Crown,
    head: "bg-gradient-to-r from-sky-600 to-blue-700",
    amount: "text-blue-700",
    ring: "ring-sky-200",
  },
];

function useCampaign(): Campaign | null {
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  useEffect(() => {
    let alive = true;
    fetchCampaignSettings().then((s) => {
      if (alive) setCampaign(computeCampaign(new Date(), s));
    });
    return () => {
      alive = false;
    };
  }, []);
  return campaign;
}

export default function CampaignBanner({
  variant = "full",
}: {
  variant?: "full" | "compact";
}) {
  const campaign = useCampaign();
  if (!campaign || !campaign.enabled || campaign.totalPool <= 0) return null;

  if (variant === "compact") {
    return (
      <Link
        to="/reseller-program"
        className="group relative block overflow-hidden rounded-3xl bg-[linear-gradient(115deg,#ff7a18,#f32d45_60%,#c2185b)] px-4 py-3.5 text-white shadow-lg shadow-orange-500/25 sm:px-6 sm:py-4"
      >
        <Sparkles className="pointer-events-none absolute -right-2 -top-2 h-16 w-16 text-white/15" />
        <span className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20 ring-1 ring-white/40">
            <Trophy className="h-6 w-6 text-amber-200" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[11px] font-semibold text-orange-100">
              {campaign.title}
            </span>
            <span className="block text-base font-extrabold leading-tight sm:text-lg">
              রিসেলারদের জন্য {fmtBnTk(campaign.totalPool)} বোনাস অফার!
            </span>
            <span className="mt-0.5 flex items-center gap-1 text-[11px] text-orange-100">
              <CalendarDays className="h-3.5 w-3.5" /> ক্যাম্পেইন চলবে: {campaign.dateLabel}
            </span>
          </span>
          <ArrowRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1" />
        </span>
      </Link>
    );
  }

  return (
    <section
      aria-label={campaign.title}
      className="relative w-full max-w-full overflow-hidden rounded-3xl bg-[linear-gradient(160deg,#ffb03a_0%,#ff5722_45%,#f32d45_100%)] p-4 text-white shadow-xl shadow-orange-500/30 sm:p-6"
    >
      {/* decorative glows / confetti dots */}
      <div className="pointer-events-none absolute -left-10 -top-14 h-44 w-44 rounded-full bg-white/20 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-16 -right-8 h-48 w-48 rounded-full bg-yellow-300/30 blur-2xl" />
      <Sparkles className="pointer-events-none absolute right-4 top-4 h-8 w-8 text-white/40" />
      <Sparkles className="pointer-events-none absolute left-5 top-16 h-5 w-5 text-white/30" />

      <div className="relative text-center">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold ring-1 ring-white/40 sm:text-xs">
          <Sparkles className="h-3.5 w-3.5 text-amber-200" />
          {campaign.title} 🎉
        </p>
        <h2 className="mt-2.5 break-words font-display text-[22px] font-extrabold leading-tight drop-shadow-sm sm:text-4xl">
          {fmtBnTk(campaign.totalPool)} বোনাস অফার!
        </h2>
        <p className="mt-1 text-xs font-medium text-orange-50 sm:text-sm">
          রিসেলার ক্যাম্পেইনে অংশ নিন, বেশি বিক্রি করে বোনাস জিতুন
        </p>
      </div>

      <div className="relative mt-4 grid grid-cols-[repeat(3,minmax(0,1fr))] gap-2 sm:gap-3">
        {campaign.boxes.map((box, i) => {
          const style = BOX_STYLES[i];
          const Icon = style.icon;
          return (
            <div
              key={box.key}
              className={`min-w-0 overflow-hidden rounded-2xl bg-white text-center shadow-lg ring-2 ${style.ring}`}
            >
              <div
                className={`${style.head} flex min-h-9 items-center justify-center gap-1 px-1 py-1.5 text-[10px] font-extrabold leading-tight text-white sm:min-h-0 sm:gap-1.5 sm:py-2 sm:text-sm`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span className="min-w-0 break-words">{box.label}</span>
              </div>
              <div className="px-1.5 py-2 sm:px-3 sm:py-3">
                <p className="text-[9px] leading-snug text-slate-500 sm:text-[11px]">
                  {box.sub}
                </p>
                <p
                  className={`mt-0.5 truncate font-display text-base font-extrabold sm:text-2xl ${style.amount}`}
                >
                  {fmtBnTk(box.amount)}
                </p>
                <p className="text-[9px] font-semibold text-slate-400 sm:text-[11px]">
                  টপ {toBn(box.count)} জনের মধ্যে ভাগ হবে
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <p className="relative mx-auto mt-4 flex w-fit max-w-full items-center gap-1.5 rounded-full bg-[#7a1f1f]/85 px-4 py-1.5 text-[11px] font-bold text-amber-100 sm:text-xs">
        <CalendarDays className="h-4 w-4 shrink-0" />
        <span className="truncate">ক্যাম্পেইন চলবে: {campaign.dateLabel}</span>
      </p>
    </section>
  );
}
