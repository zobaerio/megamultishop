import { useEffect, useState } from "react";
import {
  Coins, Copy, MousePointerClick, ShoppingBag, Wallet, Hourglass,
  BadgeCheck, Loader2, MessageCircle, Share2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { getMyAffiliateCode, fetchAffiliateConfig, bnNum } from "@/lib/affiliate";

/**
 * Universal affiliate section in the customer dashboard: my share
 * link, clicks, sales, commission balance and withdrawal — reusing
 * the reseller wallet/commission tables + request_withdrawal RPC
 * (now open to any user with a balance).
 */
export default function DashboardAffiliate({ userId }: { userId: string }) {
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState("");
  const [percent, setPercent] = useState(5);
  const [enabled, setEnabled] = useState(true);
  const [clicks, setClicks] = useState(0);
  const [sales, setSales] = useState(0);
  const [pending, setPending] = useState(0);
  const [earned, setEarned] = useState(0);
  const [balance, setBalance] = useState(0);
  const [commissions, setCommissions] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("bkash");
  const [account, setAccount] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const link = code ? `${window.location.origin}/products?ref=${code}` : "";

  const load = async () => {
    const db = supabase as any;
    // Credit any due commissions first (delivery + delay passed).
    try { await db.rpc("approve_due_commissions"); } catch { /* best effort */ }
    const [cfg, myCode, clickRes, commRes, credRes, ledgerRes, wdRes, commTxRes] =
      await Promise.all([
        fetchAffiliateConfig(),
        getMyAffiliateCode(userId),
        db.from("reseller_clicks").select("id", { count: "exact", head: true }).eq("reseller_id", userId),
        db.from("reseller_commissions").select("*").eq("reseller_id", userId).order("created_at", { ascending: false }).limit(50),
        db.from("reseller_credits").select("amount").eq("reseller_id", userId),
        db.from("reseller_wallet_transactions").select("amount").eq("reseller_id", userId),
        db.from("reseller_withdrawals").select("*").eq("reseller_id", userId).order("requested_at", { ascending: false }).limit(20),
        db.from("reseller_wallet_transactions").select("reference_id, amount").eq("reseller_id", userId).eq("reference_type", "commission").in("type", ["commission_credit", "commission_reversal"]),
      ]);
    setPercent(cfg.percent);
    setEnabled(cfg.enabled);
    setCode(myCode);
    setClicks(clickRes.count || 0);
    const comms = commRes.data || [];
    setCommissions(comms);
    const live = comms.filter((c: any) => c.status !== "reversed");
    setSales(live.length);
    setPending(live.filter((c: any) => c.status === "pending").reduce((s: number, c: any) => s + Number(c.commission_amount || 0), 0));
    setEarned(live.filter((c: any) => c.status === "approved").reduce((s: number, c: any) => s + Number(c.commission_amount || 0), 0));
    // Available balance — same definition request_withdrawal enforces:
    // uncredited commissions + credits + ledger − legacy withdrawals.
    const creditedIds = new Set<string>();
    const netByComm = new Map<string, number>();
    (commTxRes.data || []).forEach((t: any) => {
      netByComm.set(t.reference_id, (netByComm.get(t.reference_id) || 0) + Number(t.amount || 0));
    });
    netByComm.forEach((net, id) => { if (net !== 0) creditedIds.add(id); });
    const uncredited = live
      .filter((c: any) => !creditedIds.has(c.id))
      .reduce((s: number, c: any) => s + Number(c.commission_amount || 0), 0);
    const credits = (credRes.data || []).reduce((s: number, r: any) => s + Number(r.amount || 0), 0);
    const ledger = (ledgerRes.data || []).reduce((s: number, r: any) => s + Number(r.amount || 0), 0);
    const wds = wdRes.data || [];
    setWithdrawals(wds);
    const legacyWd = wds
      .filter((w: any) => !w.has_ledger_hold && ["paid", "pending", "approved", "processing"].includes(w.status))
      .reduce((s: number, w: any) => s + Number(w.amount || 0), 0);
    setBalance(Math.max(0, uncredited + credits + ledger - legacyWd));
    setLoading(false);
  };

  useEffect(() => { load(); }, [userId]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("আপনার লিংক কপি হয়েছে!");
    } catch {
      toast.error("কপি হয়নি — লিংকটা ধরে কপি করুন");
    }
  };

  const withdraw = async () => {
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) return toast.error("সঠিক পরিমাণ লিখুন");
    if (account.trim().length < 3) return toast.error("অ্যাকাউন্ট নম্বর দিন");
    setSubmitting(true);
    const { error } = await (supabase as any).rpc("request_withdrawal", {
      p_amount: amt, p_method: method, p_account_number: account.trim(),
    });
    setSubmitting(false);
    if (error) return toast.error(error.message);
    toast.success("উত্তোলনের আবেদন জমা হয়েছে!");
    setAmount("");
    load();
  };

  if (loading) {
    return <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }

  const stats = [
    { label: "লিংক ক্লিক", value: bnNum(clicks), icon: MousePointerClick, chip: "from-sky-500 to-blue-600" },
    { label: "বিক্রি (অর্ডার)", value: bnNum(sales), icon: ShoppingBag, chip: "from-violet-500 to-purple-600" },
    { label: "অপেক্ষমাণ কমিশন", value: `৳${bnNum(Math.round(pending))}`, icon: Hourglass, chip: "from-amber-500 to-orange-600" },
    { label: "মোট আয় (অনুমোদিত)", value: `৳${bnNum(Math.round(earned))}`, icon: BadgeCheck, chip: "from-emerald-500 to-green-600" },
  ];
  const statusBn: Record<string, string> = {
    pending: "অপেক্ষমাণ", approved: "অনুমোদিত", reversed: "ফেরত",
    processing: "প্রক্রিয়াধীন", paid: "পরিশোধিত", rejected: "বাতিল",
  };

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] p-5 text-white shadow-xl shadow-orange-500/25">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
            <Coins className="h-7 w-7" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-extrabold leading-tight">
              লিংক শেয়ার করে {bnNum(percent)}% কমিশন পান
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-orange-50/95">
              যেকোনো প্রোডাক্টের পেজ থেকে আপনার লিংক শেয়ার করুন — কেউ কিনলেই
              কমিশন ব্যালেন্সে যোগ হবে। ডেলিভারি সম্পন্ন হলে টাকা উত্তোলন করা যাবে।
            </p>
          </div>
        </div>
        {!enabled && (
          <p className="mt-3 rounded-xl bg-black/25 px-3 py-2 text-xs font-semibold">
            কমিশন প্রোগ্রাম আপাতত বন্ধ আছে।
          </p>
        )}
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2.5 backdrop-blur">
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{link}</span>
          <button onClick={copy} className="flex shrink-0 items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-[#ff4b12] hover:bg-orange-50">
            <Copy className="h-3.5 w-3.5" /> কপি
          </button>
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <button
            onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`🛒 MegaMultiShop-এ সেরা দামে কেনাকাটা করুন!\n${link}`)}`, "_blank")}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#25d366] px-3 py-2.5 text-sm font-bold text-white hover:brightness-110"
          >
            <MessageCircle className="h-4 w-4" /> WhatsApp
          </button>
          <button
            onClick={() => window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`, "_blank")}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#1877f2] px-3 py-2.5 text-sm font-bold text-white hover:brightness-110"
          >
            <Share2 className="h-4 w-4" /> Facebook
          </button>
        </div>
        <div className="mt-4 flex items-center justify-between rounded-2xl bg-white/15 px-4 py-3 backdrop-blur">
          <span className="flex items-center gap-2 text-sm font-semibold"><Wallet className="h-5 w-5" /> উত্তোলনযোগ্য ব্যালেন্স</span>
          <span className="font-display text-2xl font-extrabold">৳{bnNum(Math.round(balance))}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="mms-account-card rounded-3xl bg-white p-4">
            <span className={`mb-2 flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br ${s.chip} text-white shadow-md`}>
              <s.icon className="h-5 w-5" />
            </span>
            <p className="font-display text-xl font-extrabold text-foreground">{s.value}</p>
            <p className="text-xs text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="mms-account-card rounded-3xl bg-white p-5">
        <h3 className="mb-1 font-display text-base font-bold text-foreground">টাকা উত্তোলন</h3>
        <p className="mb-3 text-xs text-muted-foreground">সর্বনিম্ন ৳৫০০ থেকে বিকাশ/নগদে উত্তোলন করা যাবে।</p>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <input
            type="number" min="0" inputMode="numeric" placeholder="পরিমাণ (৳)"
            value={amount} onChange={(e) => setAmount(e.target.value)}
            className="min-h-[44px] rounded-xl border border-border bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <select
            value={method} onChange={(e) => setMethod(e.target.value)}
            className="min-h-[44px] rounded-xl border border-border bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="bkash">বিকাশ</option>
            <option value="nagad">নগদ</option>
            <option value="rocket">রকেট</option>
            <option value="bank">ব্যাংক</option>
          </select>
          <input
            type="text" placeholder="অ্যাকাউন্ট নম্বর"
            value={account} onChange={(e) => setAccount(e.target.value)}
            className="min-h-[44px] rounded-xl border border-border bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <button
          onClick={withdraw} disabled={submitting}
          className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] px-4 py-2.5 text-sm font-extrabold text-white shadow-md shadow-orange-500/30 transition hover:brightness-110 disabled:opacity-60 sm:w-auto sm:px-8"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />} উত্তোলনের আবেদন করুন
        </button>
        {withdrawals.length > 0 && (
          <ul className="mt-4 divide-y divide-border/60 text-sm">
            {withdrawals.map((w: any) => (
              <li key={w.id} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0 truncate text-muted-foreground">
                  {new Date(w.requested_at).toLocaleDateString("bn-BD")} • {w.payment_method}
                </span>
                <span className="shrink-0 font-semibold">৳{bnNum(Math.round(Number(w.amount)))}</span>
                <span className="shrink-0 rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-[#ff4b12]">
                  {statusBn[w.status] || w.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mms-account-card rounded-3xl bg-white p-5">
        <h3 className="mb-3 font-display text-base font-bold text-foreground">কমিশনের ইতিহাস</h3>
        {commissions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            এখনো কোনো কমিশন আসেনি। প্রোডাক্টের লিংক শেয়ার করুন — বিক্রি হলেই এখানে দেখা যাবে।
          </p>
        ) : (
          <ul className="divide-y divide-border/60 text-sm">
            {commissions.map((c: any) => (
              <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0 truncate text-muted-foreground">
                  {new Date(c.created_at).toLocaleDateString("bn-BD")} • বিক্রি ৳{bnNum(Math.round(Number(c.eligible_amount || 0)))}
                </span>
                <span className="shrink-0 font-semibold text-emerald-600">
                  +৳{bnNum(Math.round(Number(c.commission_amount || 0)))}
                </span>
                <span className="shrink-0 rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-[#ff4b12]">
                  {statusBn[c.status] || c.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
