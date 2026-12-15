import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Clock3 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { RESELLER_ICON_URL } from "@/lib/brandAssets";

/**
 * Prominent entry to the full Reseller Dashboard (/reseller).
 * Approved resellers (and admin+reseller owner) get the gradient card;
 * pending applicants see their application status instead.
 */
export default function ResellerEntryCard({ className = "mb-4" }: { className?: string }) {
  const { user, isAdmin, isReseller } = useAuth();
  const [regStatus, setRegStatus] = useState<string | null>(null);

  const canOpen = isReseller || isAdmin;

  useEffect(() => {
    if (!user || canOpen) return;
    let active = true;
    (async () => {
      const { data } = await (supabase.from("reseller_registrations") as any)
        .select("status")
        .eq("user_id", user.id)
        .maybeSingle();
      if (active) setRegStatus((data as { status: string } | null)?.status ?? null);
    })();
    return () => {
      active = false;
    };
  }, [user, canOpen]);

  if (!user) return null;

  if (canOpen) {
    return (
      <Link
        to="/reseller"
        className={`mms-rise flex items-center gap-3 rounded-2xl bg-gradient-to-r from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] p-4 text-white shadow-lg shadow-orange-500/30 transition hover:brightness-110 ${className}`}
        style={{ animationDelay: "90ms" }}
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white shadow-md">
          <img src={RESELLER_ICON_URL} alt="" className="h-11 w-11 object-contain" loading="lazy" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-base font-bold">রিসেলার ড্যাশবোর্ড</span>
          <span className="block text-xs text-orange-50/90">
            প্রোডাক্ট, অর্ডার, আয় ও উত্তোলন — সব এক জায়গায়
          </span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-white/80" />
      </Link>
    );
  }

  if (regStatus === "pending" || regStatus === "under_review") {
    return (
      <Link
        to="/become-reseller"
        className={`mms-rise flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900 shadow-sm transition hover:bg-amber-100/70 ${className}`}
        style={{ animationDelay: "90ms" }}
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white shadow-sm">
          <img src={RESELLER_ICON_URL} alt="" className="h-11 w-11 object-contain" loading="lazy" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 font-display text-base font-bold">
            <Clock3 className="h-4 w-4" /> রিসেলার আবেদন{" "}
            {regStatus === "under_review" ? "রিভিউতে আছে" : "জমা হয়েছে"}
          </span>
          <span className="block text-xs text-amber-800/80">
            অনুমোদন হলেই রিসেলার ড্যাশবোর্ড খুলবে — অবস্থা দেখতে ক্লিক করুন
          </span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-amber-700/70" />
      </Link>
    );
  }

  return null;
}
