import { lazy, Suspense, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Users, Copy, Link2, Ticket, Loader2, Wallet, PackageCheck } from "lucide-react";
import { SectionCard, StatCard, fmtTk, fmtNum, fmtDate, CHIPS } from "@/components/reseller/resellerUi";

const TeamCommissionDemo = lazy(() => import("@/components/reseller/TeamCommissionDemo"));
const ReferralTreeDashboard = lazy(() => import("@/components/reseller/ReferralTree").then((m) => ({ default: m.ReferralTreeDashboard })));

/**
 * Team (4-generation) commission dashboard.
 * Joining is free both ways: referral link OR seller code — both set
 * referred_by server-side. Rates (admin-configurable, defaults):
 * L1 1.5%, L2 1%, L3 0.5%, L4 0.5% of product total excl. delivery,
 * credited on delivered orders only. Data: get_my_team() RPC
 * (own downline only, no member phone/email).
 */

type LevelRow = { level: number; members: number; delivered_orders: number; commission_earned: number };
type Member = { level: number; name: string; shop_name: string | null; joined_at: string; delivered_orders: number; joined_count?: number; referrer_name?: string | null };
type TeamData = {
  levels: LevelRow[];
  total_members: number;
  total_delivered_orders: number;
  total_commission_earned: number;
  members: Member[];
  referrers?: Array<{ level: number; referrer_name: string; joined_members: number; commission_amount: number }>;
  my_name?: string | null;
  my_shop_name?: string | null;
};

const BN = ["১", "২", "৩", "৪"];
const DEFAULT_RATES = [1.5, 1, 0.5, 0.5];

export default function ResellerTeam({ userId, username }: { userId: string; username?: string | null }) {
  const [loading, setLoading] = useState(true);
  const [team, setTeam] = useState<TeamData | null>(null);
  const [sellerCode, setSellerCode] = useState<string>("");
  const [inviteRef, setInviteRef] = useState<string>(username || userId.slice(0, 8));
  const [rates, setRates] = useState<number[]>(DEFAULT_RATES);
  const [enabled, setEnabled] = useState(true);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const inviteLink = `${origin}/become-reseller?ref=${inviteRef}`;

  useEffect(() => {
    (async () => {
      const db = supabase as any;
      const [teamRes, codeRes, settingsRes] = await Promise.all([
        db.rpc("get_my_team"),
        db.rpc("get_my_seller_code"),
        db.from("site_settings").select("key,value")
          .in("key", ["team_commission_enabled", "team_level1_percent", "team_level2_percent", "team_level3_percent", "team_level4_percent"]),
      ]);
      if (!teamRes.error && teamRes.data) setTeam(teamRes.data as TeamData);
      const codeRow = Array.isArray(codeRes.data) ? codeRes.data[0] : codeRes.data;
      if (codeRow?.seller_code) setSellerCode(codeRow.seller_code);
      if (codeRow?.invite_ref) setInviteRef(codeRow.invite_ref);
      const m = new Map((settingsRes.data || []).map((r: any) => [r.key, r.value]));
      setEnabled(String(m.get("team_commission_enabled") ?? "true") !== "false");
      setRates([1, 2, 3, 4].map((l) => {
        const v = Number(m.get(`team_level${l}_percent`));
        return Number.isFinite(v) && v >= 0 ? v : DEFAULT_RATES[l - 1];
      }));
      setLoading(false);
    })();
  }, [userId]);

  const copy = (text: string, msg: string) => {
    navigator.clipboard.writeText(text);
    toast.success(msg);
  };

  const shareText = `MegaMultiShop-এ ফ্রিতে রিসেলার হয়ে টিম বানিয়ে আয় করুন! আমার লিংক দিয়ে জয়েন করুন: ${inviteLink}${sellerCode ? ` অথবা রেজিস্ট্রেশনের সময় সেলার কোড দিন: ${sellerCode}` : ""}`;
  const levels: LevelRow[] = team?.levels?.length
    ? team.levels
    : [1, 2, 3, 4].map((level) => ({ level, members: 0, delivered_orders: 0, commission_earned: 0 }));

  if (loading) {
    return (
      <div className="flex h-48 items-center justify-center rounded-2xl border border-orange-100 bg-white">
        <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Suspense fallback={null}>
        <ReferralTreeDashboard team={team} rates={rates} />
      </Suspense>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard icon={Users} chip={CHIPS[0]} label="মোট টিম মেম্বার" value={fmtNum(team?.total_members ?? 0)} sub="লেভেল ১–৪ পর্যন্ত" />
        <StatCard icon={PackageCheck} chip={CHIPS[1]} label="টিমের ডেলিভার্ড অর্ডার" value={fmtNum(team?.total_delivered_orders ?? 0)} sub="ডেলিভারি সম্পন্ন অর্ডার" />
        <StatCard icon={Wallet} chip={CHIPS[2]} label="টিম কমিশন আয়" value={fmtTk(team?.total_commission_earned ?? 0)} sub="ওয়ালেটে জমা হয়েছে" />
      </div>

      <SectionCard icon={Ticket} chip={CHIPS[3]} title="আপনার সেলার কোড ও রেফারেল লিংক"
        sub="দুইভাবেই ফ্রিতে জয়েন করা যায় — লিংক দিয়ে, অথবা কোড বসিয়ে">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-orange-100 bg-orange-50/60 p-3">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium text-muted-foreground">সেলার কোড</p>
              <p className="truncate text-lg font-extrabold tracking-wide text-[#FF4B12]">{sellerCode || "—"}</p>
            </div>
            <button onClick={() => copy(sellerCode, "সেলার কোড কপি হয়েছে")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF4B12] px-3 py-2 text-xs font-bold text-white hover:opacity-90">
              <Copy className="h-3.5 w-3.5" /> কোড কপি
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-orange-100 bg-white p-3">
            <Link2 className="h-4 w-4 shrink-0 text-[#FF4B12]" />
            <p className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">{inviteLink}</p>
            <button onClick={() => copy(inviteLink, "রেফারেল লিংক কপি হয়েছে")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 px-3 py-2 text-xs font-bold text-[#FF4B12] hover:bg-orange-50">
              <Copy className="h-3.5 w-3.5" /> লিংক কপি
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noreferrer"
              className="rounded-lg bg-[#25D366] px-3 py-2 text-xs font-bold text-white hover:opacity-90">WhatsApp-এ শেয়ার</a>
            <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(inviteLink)}`} target="_blank" rel="noreferrer"
              className="rounded-lg bg-[#1877F2] px-3 py-2 text-xs font-bold text-white hover:opacity-90">Facebook-এ শেয়ার</a>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            আপনার লিংক দিয়ে জয়েন করলেও টিমে আসবে, রেজিস্ট্রেশনের সময় আপনার সেলার কোড বসালেও টিমে আসবে — দুটোতেই সম্পূর্ণ ফ্রি, মেম্বারের কোনো টাকা লাগবে না।
            টিম মেম্বারের অর্ডার ডেলিভারি হলেই আপনি কমিশন পাবেন: লেভেল ১-এ {rates[0]}%, লেভেল ২-এ {rates[1]}%, লেভেল ৩-এ {rates[2]}%, লেভেল ৪-এ {rates[3]}% (ডেলিভারি চার্জ বাদে)।
            {!enabled && <span className="font-semibold text-red-600"> টিম কমিশন আপাতত বন্ধ আছে।</span>}
          </p>
        </div>
      </SectionCard>

      <SectionCard icon={Users} chip={CHIPS[0]} title="আমার টিম" sub="লেভেল অনুযায়ী মেম্বার, ডেলিভার্ড অর্ডার ও কমিশন">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[340px] text-sm">
            <thead>
              <tr className="border-b border-orange-100 text-left text-xs text-muted-foreground">
                <th className="py-2 pr-2 font-semibold">লেভেল</th>
                <th className="py-2 pr-2 font-semibold">মেম্বার</th>
                <th className="py-2 pr-2 font-semibold">ডেলিভার্ড অর্ডার</th>
                <th className="py-2 font-semibold">কমিশন</th>
              </tr>
            </thead>
            <tbody>
              {levels.map((l) => (
                <tr key={l.level} className="border-b border-orange-50">
                  <td className="py-2.5 pr-2 font-bold text-foreground">লেভেল {BN[l.level - 1]} <span className="text-[11px] font-medium text-muted-foreground">({rates[l.level - 1]}%)</span></td>
                  <td className="py-2.5 pr-2">{fmtNum(l.members)}</td>
                  <td className="py-2.5 pr-2">{fmtNum(l.delivered_orders)}</td>
                  <td className="py-2.5 font-semibold text-[#FF4B12]">{fmtTk(l.commission_earned)}</td>
                </tr>
              ))}
              <tr className="font-extrabold text-foreground">
                <td className="py-2.5 pr-2">টোটাল</td>
                <td className="py-2.5 pr-2">{fmtNum(team?.total_members ?? 0)}</td>
                <td className="py-2.5 pr-2">{fmtNum(team?.total_delivered_orders ?? 0)}</td>
                <td className="py-2.5 text-[#FF4B12]">{fmtTk(team?.total_commission_earned ?? 0)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {team && team.members.length > 0 ? (
          <div className="mt-4 space-y-2">
            <p className="text-xs font-bold text-foreground">টিম মেম্বাররা</p>
            {team.members.map((mem, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-orange-50 bg-orange-50/40 px-3 py-2.5">
                <span className="rounded-full bg-[#FF4B12]/10 px-2 py-0.5 text-[11px] font-bold text-[#FF4B12]">লেভেল {BN[mem.level - 1]}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{mem.shop_name || mem.name}</p>
                  <p className="text-[11px] text-muted-foreground">{mem.name} • যোগ দিয়েছেন {fmtDate(mem.joined_at)}</p>
                </div>
                <span className="text-xs font-semibold text-muted-foreground">ডেলিভার্ড অর্ডার: {fmtNum(mem.delivered_orders)}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-4 rounded-xl bg-orange-50/60 px-3 py-3 text-center text-xs text-muted-foreground">
            এখনো টিমে কেউ যোগ দেয়নি। উপরের লিংক বা সেলার কোড শেয়ার করে প্রথম মেম্বার যোগ করুন — সম্পূর্ণ ফ্রি।
          </p>
        )}
      </SectionCard>

      <Suspense fallback={null}>
        <TeamCommissionDemo compact />
      </Suspense>
    </div>
  );
}
