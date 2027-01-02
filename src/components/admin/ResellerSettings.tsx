import { useEffect, useState } from "react";
import { Settings2, Loader2, Trophy, Coins } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import ResellerPricingRules from "@/components/admin/ResellerPricingRules";
import { logAdminAction } from "@/lib/resellerProgram";

/**
 * Reseller programme phase 11: reseller configuration panel.
 *
 * Sits directly under the P8 WithdrawalSettings editor (same sub-tab,
 * same site_settings upsert pattern) and covers the remaining
 * reseller-wide knobs:
 *
 *   - reseller_coupon_max_percent — the cap create_reseller_coupon
 *     enforces (P9). Until now it could only be changed by SQL.
 *   - referral_commission_percent — the rate handle_reseller_commission
 *     reads live on every order (P11 migration; seeded 10, so saving
 *     the default changes nothing).
 *
 * Withdrawal min/fee/daily-limit/methods are NOT duplicated here —
 * they live in the WithdrawalSettings editor right above this panel.
 */
export default function ResellerSettings() {
  const [couponMax, setCouponMax] = useState("");
  const [commissionPct, setCommissionPct] = useState("");
  const [earningModel, setEarningModel] = useState<"profit" | "fixed_percent">("profit");
  const [approvalDelay, setApprovalDelay] = useState("0");
  const [joinBonus, setJoinBonus] = useState("5");
  const [affiliateEnabled, setAffiliateEnabled] = useState(true);
  const [affiliatePct, setAffiliatePct] = useState("5");
  const [teamEnabled, setTeamEnabled] = useState(true);
  const [teamRates, setTeamRates] = useState<string[]>(["1.5", "1", "0.5", "0.5"]);
  // Monthly campaign banner (auto-generated each month)
  const [campaignEnabled, setCampaignEnabled] = useState(true);
  const [campaignTitle, setCampaignTitle] = useState("");
  const [campTopSeller, setCampTopSeller] = useState("5000");
  const [campTopSellerCount, setCampTopSellerCount] = useState("10");
  const [campReg, setCampReg] = useState("2000");
  const [campRegCount, setCampRegCount] = useState("50");
  const [campLeader, setCampLeader] = useState("3000");
  const [campLeaderCount, setCampLeaderCount] = useState("5");
  const [campStart, setCampStart] = useState("");
  const [campEnd, setCampEnd] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("site_settings")
        .select("key, value")
        .in("key", ["reseller_coupon_max_percent", "referral_commission_percent", "reseller_earning_model", "reseller_profit_approval_delay_days", "referral_join_bonus_amount", "affiliate_enabled", "affiliate_commission_percent", "team_commission_enabled", "team_level1_percent", "team_level2_percent", "team_level3_percent", "team_level4_percent", "campaign_banner_enabled", "campaign_banner_title", "campaign_top_seller_amount", "campaign_top_seller_count", "campaign_registration_amount", "campaign_registration_count", "campaign_top_leader_amount", "campaign_top_leader_count", "campaign_banner_start_date", "campaign_banner_end_date"]);
      const m = new Map((data || []).map((r: any) => [r.key, r.value || ""]));
      setCouponMax(m.get("reseller_coupon_max_percent") || "10");
      setCommissionPct(m.get("referral_commission_percent") || "10");
      setEarningModel(m.get("reseller_earning_model") === "fixed_percent" ? "fixed_percent" : "profit");
      setApprovalDelay(m.get("reseller_profit_approval_delay_days") || "0");
      setJoinBonus(m.get("referral_join_bonus_amount") || "5");
      setAffiliateEnabled(m.get("affiliate_enabled") !== "false");
      setAffiliatePct(m.get("affiliate_commission_percent") || "5");
      setTeamEnabled(m.get("team_commission_enabled") !== "false");
      setTeamRates([1, 2, 3, 4].map((l) => m.get(`team_level${l}_percent`) || ["1.5", "1", "0.5", "0.5"][l - 1]));
      setCampaignEnabled(m.get("campaign_banner_enabled") !== "false");
      setCampaignTitle(m.get("campaign_banner_title") || "");
      setCampTopSeller(m.get("campaign_top_seller_amount") || "5000");
      setCampTopSellerCount(m.get("campaign_top_seller_count") || "10");
      setCampReg(m.get("campaign_registration_amount") || "2000");
      setCampRegCount(m.get("campaign_registration_count") || "50");
      setCampLeader(m.get("campaign_top_leader_amount") || "3000");
      setCampLeaderCount(m.get("campaign_top_leader_count") || "5");
      setCampStart(m.get("campaign_banner_start_date") || "");
      setCampEnd(m.get("campaign_banner_end_date") || "");
      setLoaded(true);
    })();
  }, []);

  const handleSave = async () => {
    const cap = Number(couponMax);
    const rate = Number(commissionPct);
    if (!Number.isFinite(cap) || cap <= 0 || cap > 100) return toast.error("কুপন ছাড়ের সীমা ১–১০০% এর মধ্যে হতে হবে");
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) return toast.error("কমিশন হার ০–১০০% এর মধ্যে হতে হবে");
    const bonus = Number(joinBonus);
    if (!Number.isFinite(bonus) || bonus < 0 || bonus > 10000) return toast.error("রেফারেল জয়েন বোনাস ০–১০,০০০ টাকার মধ্যে হতে হবে");
    const affRate = Number(affiliatePct);
    if (!Number.isFinite(affRate) || affRate < 0 || affRate > 100) return toast.error("অ্যাফিলিয়েট কমিশন হার ০–১০০% এর মধ্যে হতে হবে");
    const teamNums = teamRates.map(Number);
    if (teamNums.some((n) => !Number.isFinite(n) || n < 0 || n > 100)) return toast.error("টিম কমিশনের হার ০–১০০% এর মধ্যে হতে হবে");
    const delay = Number(approvalDelay);
    if (!Number.isInteger(delay) || delay < 0 || delay > 365) return toast.error("অনুমোদনের বিলম্ব ০–৩৬৫ দিনের মধ্যে পূর্ণসংখ্যা হতে হবে");
    const campNums = [campTopSeller, campTopSellerCount, campReg, campRegCount, campLeader, campLeaderCount].map(Number);
    if (campNums.some((n) => !Number.isFinite(n) || n < 0)) return toast.error("ক্যাম্পেইন বোনাসের পরিমাণ/সংখ্যা ০ বা তার বেশি হতে হবে");
    if ((campStart && !campEnd) || (!campStart && campEnd)) return toast.error("ক্যাম্পেইনের কাস্টম তারিখ দিলে শুরু ও শেষ দুটোই দিন");
    if (campStart && campEnd && campEnd < campStart) return toast.error("ক্যাম্পেইনের শেষ তারিখ শুরুর তারিখের পরে হতে হবে");
    setSaving(true);
    const rows = [
      { key: "reseller_coupon_max_percent", value: String(cap) },
      { key: "referral_commission_percent", value: String(rate) },
      { key: "reseller_earning_model", value: earningModel },
      { key: "reseller_profit_approval_delay_days", value: String(delay) },
      { key: "referral_join_bonus_amount", value: String(bonus) },
      { key: "affiliate_enabled", value: affiliateEnabled ? "true" : "false" },
      { key: "affiliate_commission_percent", value: String(affRate) },
      { key: "team_commission_enabled", value: teamEnabled ? "true" : "false" },
      ...teamNums.map((n, i) => ({ key: `team_level${i + 1}_percent`, value: String(n) })),
      { key: "campaign_banner_enabled", value: campaignEnabled ? "true" : "false" },
      { key: "campaign_banner_title", value: campaignTitle.trim() },
      { key: "campaign_top_seller_amount", value: String(Number(campTopSeller)) },
      { key: "campaign_top_seller_count", value: String(Number(campTopSellerCount)) },
      { key: "campaign_registration_amount", value: String(Number(campReg)) },
      { key: "campaign_registration_count", value: String(Number(campRegCount)) },
      { key: "campaign_top_leader_amount", value: String(Number(campLeader)) },
      { key: "campaign_top_leader_count", value: String(Number(campLeaderCount)) },
      { key: "campaign_banner_start_date", value: campStart },
      { key: "campaign_banner_end_date", value: campEnd },
    ];
    const { error } = await supabase.from("site_settings").upsert(rows, { onConflict: "key" });
    setSaving(false);
    if (error) return toast.error(error.message);
    void logAdminAction("reseller_settings_change", "site_settings", null, {
      reseller_coupon_max_percent: cap, referral_commission_percent: rate,
      reseller_earning_model: earningModel, reseller_profit_approval_delay_days: delay, referral_join_bonus_amount: bonus,
    });
    toast.success("রিসেলার সেটিংস সংরক্ষিত হয়েছে");
  };

  const input = "mt-1 w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring";

  return (
    <div className="space-y-4"><div className="mms-admin-card bg-card border border-border rounded-xl p-4 space-y-3">
      <h3 className="font-bold text-foreground text-sm flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-primary text-primary-foreground shadow-md shadow-orange-500/25"><Settings2 className="h-4 w-4" /></span>
        প্রোগ্রাম সেটিংস (Program Settings)
      </h3>
      {!loaded ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
          <Loader2 className="w-4 h-4 animate-spin" /> লোড হচ্ছে…
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-muted-foreground">রিসেলার কুপনে সর্বোচ্চ ছাড় (%)</span>
              <input type="number" min="1" max="100" step="0.5" value={couponMax} onChange={(e) => setCouponMax(e.target.value)} className={input} />
              <span className="text-[11px] text-muted-foreground">রিসেলার নিজের কুপনে এর বেশি ছাড় দিতে পারবে না (P9)</span>
            </label>
            <label className="block">
              <span className="text-xs text-muted-foreground">রেফারেল কমিশন হার (%)</span>
              <input type="number" min="0" max="100" step="0.5" value={commissionPct} onChange={(e) => setCommissionPct(e.target.value)} className={input} />
              <span className="text-[11px] text-muted-foreground">নতুন অর্ডার থেকেই কার্যকর — আগের কমিশন বদলাবে না</span>
            </label>
            <label className="block">
              <span className="text-xs text-muted-foreground">রেফারেল জয়েন বোনাস (৳)</span>
              <input type="number" min="0" max="10000" step="1" value={joinBonus} onChange={(e) => setJoinBonus(e.target.value)} className={input} />
              <span className="text-[11px] text-muted-foreground">রেফারেল লিংকে বন্ধু রিসেলার হিসেবে অনুমোদিত হলে রেফারার এই বোনাস ব্যালেন্সে পাবেন (প্রতি বন্ধু একবার)। ০ = বন্ধ।</span>
            </label>
            <label className="block">
              <span className="text-xs text-muted-foreground">আয়ের মডেল (Earning Model)</span>
              <select value={earningModel} onChange={(e) => setEarningModel(e.target.value as "profit" | "fixed_percent")} className={input}>
                <option value="profit">লাভের মডেল — নিজের দাম − দোকানের দাম (বর্তমান)</option>
                <option value="fixed_percent">নির্দিষ্ট কমিশন % — যোগ্য পরিমাণের উপর</option>
              </select>
              <span className="text-[11px] text-muted-foreground">
                ⚠️ মডেল বদলালে শুধু <b>ভবিষ্যতের নতুন অর্ডার</b> থেকে কার্যকর হবে — আগের অর্ডার/কমিশন/ব্যালেন্স একদম বদলাবে না।
                নির্দিষ্ট % মডেলে কমিশন = (ডেলিভারি চার্জ বাদে যোগ্য পরিমাণ) × উপরের কমিশন হার।
              </span>
            </label>
            <label className="block">
              <span className="text-xs text-muted-foreground">কমিশন অনুমোদনের বিলম্ব (দিন)</span>
              <input type="number" min="0" max="365" step="1" value={approvalDelay} onChange={(e) => setApprovalDelay(e.target.value)} className={input} />
              <span className="text-[11px] text-muted-foreground">ডেলিভারির এত দিন পর কমিশন অনুমোদিত হয়ে ওয়ালেটে যাবে। ০ = ডেলিভারিতেই অনুমোদন (বর্তমান আচরণ)।</span>
            </label>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-3">
            <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
              <Coins className="h-4 w-4 text-emerald-600" /> লিংক কমিশন — সবার জন্য (Universal Affiliate)
            </h4>
            <p className="text-[11px] text-muted-foreground">
              যেকোনো রেজিস্টার্ড ব্যবহারকারী যেকোনো প্রোডাক্টের লিংক শেয়ার করলে বিক্রিতে এই হারে কমিশন পাবেন
              (ডেলিভারি চার্জ বাদে)। নিজের কেনাকাটায় কমিশন নেই; রিসেলারের নিজের দামের অর্ডারে লাভের মডেলই চলবে, ডাবল কমিশন হবে না।
            </p>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input type="checkbox" checked={affiliateEnabled} onChange={(e) => setAffiliateEnabled(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
              লিংক কমিশন চালু রাখুন
            </label>
            <label className="block max-w-xs">
              <span className="text-xs text-muted-foreground">কমিশন হার (%)</span>
              <input type="number" min="0" max="100" step="0.5" value={affiliatePct} onChange={(e) => setAffiliatePct(e.target.value)} className={input} />
              <span className="text-[11px] text-muted-foreground">নতুন অর্ডার থেকেই কার্যকর — আগের কমিশন বদলাবে না</span>
            </label>
          </div>
          <div className="rounded-xl border border-[#FF4B12]/30 bg-orange-50/60 p-3 space-y-3">
            <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
              <Coins className="h-4 w-4 text-[#FF4B12]" /> টিম কমিশন — ৪ জেনারেশন (Team Commission)
            </h4>
            <p className="text-[11px] text-muted-foreground">
              রেফারেল লিংক বা সেলার কোড দিয়ে ফ্রিতে টিমে যোগ দেওয়া যায়। টিম মেম্বারের অর্ডার ডেলিভারি হলেই
              উপরের ৪ লেভেল পর্যন্ত এই হারে কমিশন ওয়ালেটে যাবে (ডেলিভারি চার্জ বাদে)। বাতিল/রিটার্নে ফেরত যাবে।
              হার বদলালে নতুন ডেলিভারি থেকেই কার্যকর — আগের কমিশন বদলাবে না।
            </p>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input type="checkbox" checked={teamEnabled} onChange={(e) => setTeamEnabled(e.target.checked)} className="h-4 w-4 accent-orange-600" />
              টিম কমিশন চালু রাখুন
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {teamRates.map((v, i) => (
                <label key={i} className="block">
                  <span className="text-xs text-muted-foreground">লেভেল {["১", "২", "৩", "৪"][i]} হার (%)</span>
                  <input type="number" min="0" max="100" step="0.1" value={v}
                    onChange={(e) => setTeamRates((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))}
                    className={input} />
                </label>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-orange-200 bg-orange-50/60 p-3 space-y-3">
            <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
              <Trophy className="h-4 w-4 text-orange-500" /> মাসিক ক্যাম্পেইন ব্যানার (Monthly Campaign)
            </h4>
            <p className="text-[11px] text-muted-foreground">
              ব্যানার প্রতি মাসে নিজে নিজে তৈরি হয় — মাসের নাম, ঋতু আর তারিখ (১ তারিখ – মাসের শেষ দিন) অটো বসে।
              নতুন মাস এলেই নতুন ব্যানার দেখাবে, কিছু করতে হবে না। নিচে শুধু টাকার পরিমাণ বদলাতে পারবেন।
              ব্যানার দেখায়: রিসেলার ড্যাশবোর্ড, Reseller Program পেজ ও হোমপেজে।
            </p>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input type="checkbox" checked={campaignEnabled} onChange={(e) => setCampaignEnabled(e.target.checked)} className="h-4 w-4 accent-orange-500" />
              ক্যাম্পেইন ব্যানার চালু রাখুন
            </label>
            <label className="block">
              <span className="text-xs text-muted-foreground">ক্যাম্পেইনের নাম (খালি রাখলে অটো: ঋতু + মাস + সাল)</span>
              <input type="text" value={campaignTitle} onChange={(e) => setCampaignTitle(e.target.value)} placeholder="যেমন: উইন্টার সেলস ক্যাম্পেইন — ডিসেম্বর ২০২৬" className={input} />
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <label className="block"><span className="text-xs text-muted-foreground">টপ সেলার বোনাস (৳)</span>
                <input type="number" min="0" value={campTopSeller} onChange={(e) => setCampTopSeller(e.target.value)} className={input} /></label>
              <label className="block"><span className="text-xs text-muted-foreground">টপ সেলার কতজন</span>
                <input type="number" min="0" value={campTopSellerCount} onChange={(e) => setCampTopSellerCount(e.target.value)} className={input} /></label>
              <label className="block"><span className="text-xs text-muted-foreground">রেজিস্ট্রেশন বোনাস (৳)</span>
                <input type="number" min="0" value={campReg} onChange={(e) => setCampReg(e.target.value)} className={input} /></label>
              <label className="block"><span className="text-xs text-muted-foreground">রেজিস্ট্রেশন কতজন</span>
                <input type="number" min="0" value={campRegCount} onChange={(e) => setCampRegCount(e.target.value)} className={input} /></label>
              <label className="block"><span className="text-xs text-muted-foreground">টপ লিডার বোনাস (৳)</span>
                <input type="number" min="0" value={campLeader} onChange={(e) => setCampLeader(e.target.value)} className={input} /></label>
              <label className="block"><span className="text-xs text-muted-foreground">টপ লিডার কতজন</span>
                <input type="number" min="0" value={campLeaderCount} onChange={(e) => setCampLeaderCount(e.target.value)} className={input} /></label>
              <label className="block"><span className="text-xs text-muted-foreground">কাস্টম শুরুর তারিখ (ঐচ্ছিক)</span>
                <input type="date" value={campStart} onChange={(e) => setCampStart(e.target.value)} className={input} /></label>
              <label className="block"><span className="text-xs text-muted-foreground">কাস্টম শেষের তারিখ (ঐচ্ছিক)</span>
                <input type="date" value={campEnd} onChange={(e) => setCampEnd(e.target.value)} className={input} /></label>
            </div>
            <p className="text-[11px] text-muted-foreground">তারিখ খালি রাখলে প্রতি মাসের ১ তারিখ থেকে মাসের শেষ দিন পর্যন্ত অটো চলবে।</p>
          </div>
          <button onClick={handleSave} disabled={saving}
            className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50 flex items-center gap-2">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} সংরক্ষণ করুন
          </button>
          <p className="text-[11px] text-muted-foreground">উত্তোলনের সর্বনিম্ন/ফি/দৈনিক সীমা/মাধ্যম — উপরের "উত্তোলন সেটিংস" প্যানেলেই আছে (একই পেজে)।</p>
        </>
      )}
    </div>
    <ResellerPricingRules />
    </div>
  );
}
