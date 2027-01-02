import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from "react";
import { RESELLER_ICON_URL } from "@/lib/brandAssets";
import CampaignBanner from "@/components/CampaignBanner";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  LayoutDashboard, Package, ShoppingCart, Wallet, Megaphone, Users, Trophy,
  Settings, LifeBuoy, Menu, X, Bell, LogOut, Loader2, MousePointerClick,
  TrendingUp, Hourglass, CheckCircle2, ArrowDownCircle, Target, Store,
  ShieldAlert, Clock, CalendarDays, Percent, ChevronRight,
} from "lucide-react";
import { inRange, rangeLabel, resolveRange, type DateRangeSelection } from "@/lib/resellerDateRange";
import { fetchWithdrawalConfig, DEFAULT_WITHDRAWAL_CONFIG, type WithdrawalConfig } from "@/lib/resellerWithdrawal";
import { approveDueCommissions, fetchResellerProgramSettings } from "@/lib/resellerProgram";
import { fetchResellerMoney } from "@/lib/resellerBalances";
import {
  SectionCard, StatCard, StatusPill, IconChip, fmtTk, fmtNum, fmtDate, CHIPS,
} from "@/components/reseller/resellerUi";

const ResellerCharts = lazy(() => import("@/components/reseller/ResellerCharts"));
const ResellerDateFilter = lazy(() => import("@/components/reseller/ResellerDateFilter"));
const ResellerProducts = lazy(() => import("@/components/reseller/ResellerProducts"));
const ResellerCatalog = lazy(() => import("@/components/reseller/ResellerCatalog"));
const ProductSubmission = lazy(() => import("@/components/reseller/ProductSubmission"));
const ResellerCRM = lazy(() => import("@/components/reseller/ResellerCRM"));
const ResellerOrders = lazy(() => import("@/components/reseller/ResellerOrders"));
const FraudChecker = lazy(() => import("@/components/reseller/FraudChecker"));
const ResellerMarketing = lazy(() => import("@/components/reseller/ResellerMarketing"));
const ResellerTeam = lazy(() => import("@/components/reseller/ResellerTeam"));
const MarketingExtras = lazy(() => import("@/components/reseller/MarketingExtras"));
const EarningsCenter = lazy(() => import("@/components/reseller/EarningsCenter"));
const Leaderboard = lazy(() => import("@/components/reseller/Leaderboard"));
const ResellerSettings = lazy(() => import("@/components/reseller/ResellerSettings"));
const DashboardNotifications = lazy(() => import("@/components/dashboard/DashboardNotifications"));
const SupportTickets = lazy(() => import("@/components/support/SupportTickets"));
const WalletLedger = lazy(() => import("@/components/reseller/WalletLedger"));
const ResellerTierCard = lazy(() => import("@/components/reseller/ResellerTierCard"));
const WalletStatement = lazy(() => import("@/components/reseller/WalletStatement"));
const ResellerAISummary = lazy(() => import("@/components/reseller/ResellerAISummary"));
const ExportReport = lazy(() => import("@/components/reseller/ExportReport"));
const ImportProductDialog = lazy(() => import("@/components/import/ImportProductDialog"));

const db = supabase as any;

const Fallback = () => (
  <div className="flex h-48 items-center justify-center rounded-2xl border border-orange-100 bg-white">
    <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
  </div>
);

type Section = "overview" | "products" | "orders" | "fraud" | "earnings" | "marketing" | "team" | "customers" | "leaderboard" | "settings" | "support";

const NAV: { id: Section; label: string; sub: string; icon: any }[] = [
  { id: "overview", label: "আমার দোকান", sub: "শুরু করুন এখান থেকে", icon: LayoutDashboard },
  { id: "products", label: "প্রোডাক্ট যোগ করুন", sub: "প্রোডাক্ট বেছে নিজের দোকানে নিন", icon: Package },
  { id: "orders", label: "আমার অর্ডার", sub: "কাস্টমারের অর্ডার দেখুন", icon: ShoppingCart },
  { id: "fraud", label: "কাস্টমার যাচাই", sub: "ভুয়া অর্ডার চেক করুন", icon: ShieldAlert },
  { id: "earnings", label: "আমার আয় ও টাকা তোলা", sub: "লাভ • ওয়ালেট • টাকা তুলুন", icon: Wallet },
  { id: "marketing", label: "লিংক শেয়ার করুন", sub: "আপনার দোকানের লিংক ছড়িয়ে দিন", icon: Megaphone },
  { id: "team", label: "আমার টিম", sub: "সেলার কোড • টিম কমিশন", icon: Users },
  { id: "customers", label: "আমার কাস্টমার", sub: "কাস্টমারের তালিকা", icon: Users },
  { id: "leaderboard", label: "র‍্যাংক ও পুরস্কার", sub: "আপনার অবস্থান দেখুন", icon: Trophy },
  { id: "settings", label: "আমার প্রোফাইল", sub: "দোকানের নাম ও সেটিংস", icon: Settings },
  { id: "support", label: "সাহায্য", sub: "সমস্যা হলে এখানে জানান", icon: LifeBuoy },
];

interface ShopProfile {
  shop_name: string | null; username: string | null; description: string | null;
  avatar_url: string | null; banner_url: string | null;
  is_suspended: boolean | null; monthly_target: number | null; full_name: string | null;
}

export default function ResellerDashboard() {
  const navigate = useNavigate();
  const { user, isReseller, loading, rolesLoaded, signOut } = useAuth();
  const [section, setSection] = useState<Section>(() => {
    const h = typeof window !== "undefined" ? window.location.hash.replace("#", "") : "";
    return (NAV.some((n) => n.id === h) ? h : "overview") as Section;
  });
  const [drawer, setDrawer] = useState(false);
  const [productTab, setProductTab] = useState<"catalog" | "mine" | "submit">("catalog");

  const [shop, setShop] = useState<ShopProfile | null>(null);
  const [commissions, setCommissions] = useState<any[]>([]);
  const [credits, setCredits] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [walletTxns, setWalletTxns] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [salesDetails, setSalesDetails] = useState<any[]>([]);
  const [clicks, setClicks] = useState<any[]>([]);
  const [clickCount, setClickCount] = useState(0);
  const [productCounts, setProductCounts] = useState({ priced: 0, own: 0 });
  const [availableBalance, setAvailableBalance] = useState(0);
  const [withdrawConfig, setWithdrawConfig] = useState<WithdrawalConfig>(DEFAULT_WITHDRAWAL_CONFIG);
  const [savedPayment, setSavedPayment] = useState<{ method: string; details: string } | null>(null);
  const [earningModel, setEarningModel] = useState<string>("profit");
  const [dateRange, setDateRange] = useState<DateRangeSelection>({ preset: "all", from: "", to: "" });
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [dataLoading, setDataLoading] = useState(true);

  useEffect(() => {
    if (!loading && rolesLoaded && (!user || !isReseller)) {
      navigate("/");
      toast.error("এই পেজটি শুধু রিসেলারদের জন্য");
    }
  }, [loading, rolesLoaded, user, isReseller, navigate]);

  const go = (s: Section) => {
    setSection(s);
    setDrawer(false);
    if (typeof window !== "undefined") window.history.replaceState(null, "", `#${s}`);
    window.scrollTo({ top: 0 });
  };

  const loadAll = useCallback(async () => {
    if (!user) return;
    // Lazy commission approval (pending -> approved + wallet credit).
    await approveDueCommissions();
    const { data: profile } = await db.from("profiles")
      .select("shop_name, username, description, avatar_url, banner_url, is_suspended, monthly_target, full_name")
      .eq("user_id", user.id).maybeSingle();
    setShop(profile || null);
    const username = profile?.username as string | undefined;
    const legacy = user.id.slice(0, 8);
    const orderFilter = username
      ? `reseller_id.eq.${user.id},referral_code.eq.${legacy},referral_code.eq.${username}`
      : `reseller_id.eq.${user.id},referral_code.eq.${legacy}`;

    const [c, w, cr, wt, ord, clk, clkCount, priced, own, reg, money] = await Promise.all([
      db.from("reseller_commissions").select("*").eq("reseller_id", user.id).order("created_at", { ascending: false }),
      db.from("reseller_withdrawals").select("*").eq("reseller_id", user.id).order("requested_at", { ascending: false }),
      db.from("reseller_credits").select("*").eq("reseller_id", user.id).order("created_at", { ascending: false }),
      db.from("reseller_wallet_transactions").select("*").eq("reseller_id", user.id).order("created_at", { ascending: false }).limit(200),
      db.from("orders").select("id, created_at, total, order_status").or(orderFilter).order("created_at", { ascending: false }),
      db.from("reseller_clicks").select("source, product_id, created_at").eq("reseller_id", user.id).order("created_at", { ascending: false }).limit(5000),
      db.from("reseller_clicks").select("id", { count: "exact", head: true }).eq("reseller_id", user.id),
      db.from("reseller_prices").select("product_id", { count: "exact", head: true }).eq("reseller_id", user.id),
      db.from("products").select("id", { count: "exact", head: true }).eq("reseller_id", user.id),
      db.from("reseller_registrations").select("payment_method, payment_details").eq("user_id", user.id)
        .order("created_at", { ascending: false }).limit(1).maybeSingle(),
      // ONE balance definition: commission counts exactly once (via the
      // commissions sum until its wallet credit lands, then via the
      // ledger); reversed never counts. See resellerBalances.ts.
      fetchResellerMoney(),
    ]);

    setCommissions(c.data || []);
    setWithdrawals(w.data || []);
    setCredits(cr.data || []);
    setWalletTxns(wt.data || []);
    setClicks(clk.data || []);
    setClickCount(clkCount.count ?? (clk.data || []).length);
    setProductCounts({ priced: priced.count || 0, own: own.count || 0 });
    setAvailableBalance(money.get(user.id)?.available ?? 0);
    if (reg.data?.payment_details) {
      setSavedPayment({ method: reg.data.payment_method || "bkash", details: reg.data.payment_details });
    }
    fetchWithdrawalConfig().then(setWithdrawConfig);
    fetchResellerProgramSettings().then((s) => setEarningModel(s.earningModel));

    const orderRows = ord.data || [];
    setOrders(orderRows);
    if (orderRows.length) {
      const dateMap = new Map(orderRows.map((o: any) => [o.id, o.created_at]));
      const { data: items } = await db.from("order_items")
        .select("order_id, product_name, quantity, price")
        .in("order_id", orderRows.map((o: any) => o.id));
      setSalesDetails((items || []).map((i: any) => ({
        order_id: i.order_id,
        order_date: dateMap.get(i.order_id) || "",
        product_name: i.product_name,
        quantity: i.quantity,
        price: Number(i.price),
        total: Number(i.price) * i.quantity,
      })));
    } else {
      setSalesDetails([]);
    }
    setDataLoading(false);
  }, [user]);

  useEffect(() => { loadAll(); }, [loadAll]);

  // Commission notifications + realtime (existing behaviour preserved).
  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase.from("commission_notifications").select("*")
        .eq("reseller_id", user.id).order("created_at", { ascending: false }).limit(20);
      if (data) {
        setNotifications(data);
        setUnreadCount(data.filter((n: any) => !n.processed).length);
      }
    })();
    const channel = supabase
      .channel("reseller-notifications")
      .on("postgres_changes",
        { event: "INSERT", schema: "public", table: "commission_notifications", filter: `reseller_id=eq.${user.id}` },
        (payload) => {
          const n = payload.new as any;
          setNotifications((prev) => [n, ...prev]);
          setUnreadCount((prev) => prev + 1);
          toast.success(`🎉 নতুন কমিশন: ৳${n.commission_amount}!`);
          loadAll();
        })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, loadAll]);

  const notifRef = useRef<HTMLDivElement>(null);

  const markAllAsRead = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase.from("commission_notifications")
      .update({ processed: true })
      .eq("reseller_id", user.id).eq("processed", false)
      .select("id");
    if (error) {
      toast.error("নোটিফিকেশন পড়া হিসেবে সেভ হয়নি — আবার চেষ্টা করুন");
      return;
    }
    // Persisted (data = rows actually updated); only then clear locally.
    setNotifications((prev) => prev.map((n) => ({ ...n, processed: true })));
    setUnreadCount(0);
    return data?.length ?? 0;
  }, [user]);

  // Opening the panel marks everything read (persisted in DB, so the
  // badge does not come back after refresh).
  const toggleNotifications = () => {
    setShowNotifications((v) => {
      if (!v && unreadCount > 0) void markAllAsRead();
      return !v;
    });
  };

  // Close on outside click / tap / Escape.
  useEffect(() => {
    if (!showNotifications) return;
    const onPointer = (e: Event) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowNotifications(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("touchstart", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("touchstart", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [showNotifications]);

  /* ── derived money / stats (real rows only) ── */
  const money = useMemo(() => {
    const s = { commissionLifetime: 0, pending: 0, approved: 0, reversed: 0 };
    commissions.forEach((c) => {
      const amt = Number(c.commission_amount || 0);
      if (c.status === "reversed") s.reversed += amt;
      else {
        s.commissionLifetime += amt;
        if (c.status === "approved") s.approved += amt; else s.pending += amt;
      }
    });
    const profitNet = walletTxns
      .filter((t) => t.type === "profit_credit" || t.type === "profit_reversal")
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const creditTotal = credits.reduce((sum, c) => sum + Number(c.amount || 0), 0);
    const withdrawnPaid = withdrawals.filter((w) => w.status === "paid").reduce((sum, w) => sum + Number(w.amount || 0), 0);
    return {
      ...s, profitNet, creditTotal, withdrawnPaid,
      earnedTotal: s.commissionLifetime + profitNet + creditTotal,
      ledgerBalance: walletTxns.reduce((sum, t) => sum + Number(t.amount || 0), 0),
    };
  }, [commissions, walletTxns, credits, withdrawals]);

  const totalSales = orders.reduce((s, o) => s + Number(o.total || 0), 0);
  const conversion = clickCount > 0 ? ((orders.length / clickCount) * 100).toFixed(1) : null;

  const monthly = useMemo(() => {
    const now = new Date();
    const inMonth = (iso: string) => {
      const d = new Date(iso);
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    };
    const mOrders = orders.filter((o) => inMonth(o.created_at));
    return {
      sales: mOrders.reduce((s, o) => s + Number(o.total || 0), 0),
      orders: mOrders.length,
      commission: commissions.filter((c) => c.status !== "reversed" && inMonth(c.created_at))
        .reduce((s, c) => s + Number(c.commission_amount || 0), 0),
      clicks: clicks.filter((c) => inMonth(c.created_at)).length,
      label: now.toLocaleDateString("bn-BD", { month: "long", year: "numeric" }),
    };
  }, [orders, commissions, clicks]);

  const range = useMemo(() => resolveRange(dateRange), [dateRange]);
  const rangeText = rangeLabel(dateRange);
  const filteredSales = useMemo(() => salesDetails.filter((s) => inRange(s.order_date, range)), [salesDetails, range]);
  const filteredCommissions = useMemo(() => commissions.filter((c) => inRange(c.created_at, range)), [commissions, range]);
  const filteredOrders = useMemo(() => orders.filter((o) => inRange(o.created_at, range)), [orders, range]);
  const topProducts = useMemo(() => {
    const m = new Map<string, { quantity: number; sales: number }>();
    filteredSales.forEach((i) => {
      const cur = m.get(i.product_name) || { quantity: 0, sales: 0 };
      m.set(i.product_name, { quantity: cur.quantity + i.quantity, sales: cur.sales + i.total });
    });
    return Array.from(m.entries())
      .map(([name, d]) => ({ product_name: name, total_quantity: d.quantity, total_sales: d.sales }))
      .sort((a, b) => b.total_sales - a.total_sales).slice(0, 5);
  }, [filteredSales]);

  const orderStatusCounts = useMemo(() => {
    const counts = { pending: 0, inProgress: 0, delivered: 0, cancelled: 0 };
    orders.forEach((o) => {
      if (o.order_status === "pending") counts.pending += 1;
      else if (["delivered", "completed"].includes(o.order_status)) counts.delivered += 1;
      else if (["cancelled", "returned", "refunded"].includes(o.order_status)) counts.cancelled += 1;
      else counts.inProgress += 1;
    });
    return counts;
  }, [orders]);

  if (loading || !rolesLoaded || !isReseller) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-orange-500" /></div>;
  }

  const target = shop?.monthly_target != null ? Number(shop.monthly_target) : null;
  const targetPct = target && target > 0 ? Math.min(100, Math.round((monthly.sales / target) * 100)) : null;
  const activeNav = NAV.find((n) => n.id === section)!;

  const sidebar = (
    <div className="flex h-full flex-col bg-gradient-to-b from-zinc-950 via-zinc-900 to-[#2a0e04] text-white">
      <div className="flex items-center gap-3 px-5 pb-4 pt-3">
        <img
          src={RESELLER_ICON_URL}
          alt="Mega Multi Shop Reseller"
          className="h-11 w-11 shrink-0 object-contain drop-shadow-lg"
        />
        <div className="min-w-0">
          <p className="truncate font-display text-sm font-bold">{shop?.shop_name || "Reseller Dashboard"}</p>
          <p className="truncate text-[11px] text-orange-200/80">
            {shop?.username ? `@${shop.username} • ` : ""}Mega Multi Shop
          </p>
        </div>
        <button onClick={() => setDrawer(false)} className="ml-auto rounded-lg p-1.5 hover:bg-white/10 lg:hidden" aria-label="বন্ধ করুন">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mx-4 mb-4 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
        <p className="text-[11px] text-orange-200/80">উত্তোলনযোগ্য ব্যালেন্স</p>
        <p className="truncate text-xl font-bold">{fmtTk(availableBalance)}</p>
        <button onClick={() => go("earnings")} className="mt-1 inline-flex items-center gap-0.5 text-[11px] font-semibold text-orange-300 hover:text-orange-200">
          উত্তোলন করুন <ChevronRight className="h-3 w-3" />
        </button>
      </div>

      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {NAV.map((n) => {
          const active = section === n.id;
          return (
            <button key={n.id} onClick={() => go(n.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                active
                  ? "bg-gradient-to-r from-orange-500 to-rose-500 shadow-md shadow-orange-900/40"
                  : "text-zinc-300 hover:bg-white/5 hover:text-white"}`}>
              <n.icon className="h-5 w-5 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{n.label}</span>
                <span className={`block truncate text-[11px] ${active ? "text-orange-100" : "text-zinc-500"}`}>{n.sub}</span>
              </span>
              {n.id === "support" && unreadCount > 0 && (
                <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>
      <div className="px-3 pb-1">
        {shop?.username ? (
          <a href={`/reseller/${shop.username}`} className="flex w-full min-w-0 items-center gap-3 rounded-xl bg-[#ff5722] px-3 py-3 text-sm font-extrabold text-white shadow-md shadow-orange-500/25 transition active:scale-[0.98]">
            <span className="shrink-0 text-base">🏪</span><span className="min-w-0 break-words">আমার স্টোর (My Store)</span>
          </a>
        ) : (
          <button onClick={() => { go("settings"); setDrawer(false); }} className="flex w-full min-w-0 items-center gap-3 rounded-xl border border-dashed border-orange-300/60 px-3 py-3 text-left text-sm font-bold text-orange-200 transition active:scale-[0.98]">
            <span className="shrink-0 text-base">🏪</span><span className="min-w-0 break-words">আমার স্টোর — আগে স্টোরের নাম সেট করুন</span>
          </button>
        )}
      </div>

      <div className="border-t border-white/10 p-3">
        <button onClick={() => { signOut(); navigate("/"); }}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-300 transition hover:bg-white/5 hover:text-white">
          <LogOut className="h-5 w-5" /> লগআউট
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-orange-50 via-white to-rose-50/50">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 lg:block">{sidebar}</aside>
      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl">{sidebar}</div>
        </div>
      )}

      <div className="min-w-0 lg:pl-72">
        {/* Compact header */}
        <header className="sticky top-0 z-30 border-b border-orange-100 bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3">
            <button onClick={() => setDrawer(true)} className="rounded-xl border border-orange-200 p-2 lg:hidden" aria-label="মেনু">
              <Menu className="h-5 w-5 text-orange-600" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-display text-base font-bold text-foreground sm:text-lg">{activeNav.label}</h1>
              <p className="truncate text-[11px] text-muted-foreground">{activeNav.sub}</p>
            </div>
            <div ref={notifRef} className="relative shrink-0">
              <button onClick={toggleNotifications}
                className="relative rounded-xl border border-orange-200 p-2 text-orange-600 hover:bg-orange-50" aria-label="নোটিফিকেশন">
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>
              {showNotifications && (
                <div className="fixed inset-x-2 top-[4.25rem] z-50 rounded-2xl border border-orange-100 bg-white shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-80">
                  <div className="flex items-center justify-between border-b border-orange-50 p-3">
                    <h3 className="text-sm font-semibold text-foreground">নোটিফিকেশন</h3>
                    <span className="ml-auto flex items-center gap-1">
                      {unreadCount > 0 && (
                        <button onClick={() => void markAllAsRead()} className="text-xs font-medium text-orange-600 hover:underline">সব পড়া হয়েছে</button>
                      )}
                      <button onClick={() => setShowNotifications(false)} aria-label="নোটিফিকেশন বন্ধ করুন"
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-orange-50 hover:text-foreground">
                        <X className="h-4 w-4" />
                      </button>
                    </span>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {notifications.length ? notifications.map((n) => (
                      <div key={n.id} className={`border-b border-orange-50 p-3 last:border-0 ${!n.processed ? "bg-orange-50/60" : ""}`}>
                        <p className="text-sm font-medium text-foreground">কমিশন আয়: <span className="text-emerald-600">{fmtTk(Number(n.commission_amount))}</span></p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{new Date(n.created_at).toLocaleString("bn-BD")}</p>
                      </div>
                    )) : (
                      <p className="p-4 text-center text-sm text-muted-foreground">এখনো কোনো নোটিফিকেশন নেই</p>
                    )}
                  </div>
                </div>
              )}
            </div>
            <button onClick={() => go("settings")} className="flex shrink-0 items-center gap-2 rounded-xl border border-orange-200 py-1.5 pl-1.5 pr-3 hover:bg-orange-50">
              {shop?.avatar_url
                ? <img src={shop.avatar_url} alt="" className="h-7 w-7 rounded-lg object-cover" />
                : <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-rose-500 text-xs font-bold text-white">
                    {(shop?.shop_name || shop?.full_name || "R").slice(0, 1)}
                  </span>}
              <span className="hidden max-w-28 truncate text-xs font-semibold text-foreground sm:block">{shop?.shop_name || "আমার শপ"}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-6xl space-y-4 overflow-x-clip px-4 py-3 [&>*]:min-w-0">
          {shop?.is_suspended && (
            <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
              <p><b>আপনার অ্যাকাউন্ট স্থগিত (suspended) আছে।</b> নতুন অর্ডার/কমিশন বন্ধ থাকতে পারে — Support বিভাগ থেকে যোগাযোগ করুন।</p>
            </div>
          )}

          {section === "overview" && (
            <>
              {/* সহজ শুরু — ধাপে ধাপে */}
              <div className="w-full max-w-full overflow-hidden rounded-3xl border-2 border-orange-200 bg-white p-4 shadow-sm sm:p-4">
                <h2 className="font-display text-base font-bold text-foreground sm:text-lg">কীভাবে বিক্রি শুরু করবেন? মাত্র ৪টি ধাপ 👇</h2>
                {productCounts.priced + productCounts.own === 0 && (
                  <p className="mt-1 text-sm font-semibold text-orange-600">আপনি এখনো কোনো প্রোডাক্ট যোগ করেননি — নিচের ১ নম্বর বাটনে চাপ দিন, ১ মিনিটেই হয়ে যাবে।</p>
                )}
                <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2.5 sm:grid-cols-2">
                  <button onClick={() => { setProductTab("catalog"); go("products"); }}
                    className="flex w-full min-w-0 items-center gap-3 rounded-2xl bg-[#ff5722] p-3.5 text-left text-white shadow-md shadow-orange-500/25 transition active:scale-[0.98]">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-base font-extrabold text-[#ff5722]">১</span>
                    <span className="min-w-0 flex-1"><b className="block break-words text-sm">প্রোডাক্ট বেছে নিন</b>
                    <span className="block break-words text-xs leading-relaxed text-orange-100">পছন্দের প্রোডাক্টে "+ আমার দোকানে যোগ করুন" চাপ দিন</span></span>
                  </button>
                  <button onClick={() => { setProductTab("catalog"); go("products"); }}
                    className="flex w-full min-w-0 items-center gap-3 rounded-2xl border border-orange-200 bg-orange-50 p-3.5 text-left transition active:scale-[0.98]">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ff5722] text-base font-extrabold text-white">২</span>
                    <span className="min-w-0 flex-1"><b className="block break-words text-sm text-foreground">নিজের দাম বসান</b>
                    <span className="block break-words text-xs leading-relaxed text-muted-foreground">দাম আগেই বসানো থাকে — চাইলে বাড়াতে/কমাতে পারবেন, লাভ সঙ্গে সঙ্গে দেখাবে</span></span>
                  </button>
                  <button onClick={() => {
                      const link = shop?.username ? `${window.location.origin}/reseller/${shop.username}` : window.location.origin;
                      navigator.clipboard.writeText(link);
                      toast.success("✅ আপনার দোকানের লিংক কপি হয়েছে — Facebook/WhatsApp-এ শেয়ার করুন!");
                    }}
                    className="flex w-full min-w-0 items-center gap-3 rounded-2xl border border-orange-200 bg-orange-50 p-3.5 text-left transition active:scale-[0.98]">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ff5722] text-base font-extrabold text-white">৩</span>
                    <span className="min-w-0 flex-1"><b className="block break-words text-sm text-foreground">আমার দোকানের লিংক কপি করুন</b>
                    <span className="block break-all text-xs leading-relaxed text-muted-foreground">{shop?.username ? `megamultishop.vercel.app/reseller/${shop.username}` : "চাপ দিলেই লিংক কপি হবে"}</span></span>
                  </button>
                  <button onClick={() => go("orders")}
                    className="flex w-full min-w-0 items-center gap-3 rounded-2xl border border-orange-200 bg-orange-50 p-3.5 text-left transition active:scale-[0.98]">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ff5722] text-base font-extrabold text-white">৪</span>
                    <span className="min-w-0 flex-1"><b className="block break-words text-sm text-foreground">অর্ডার এলে লাভ পাবেন</b>
                    <span className="block break-words text-xs leading-relaxed text-muted-foreground">ডেলিভারি আমরাই করব — আপনার লাভ ওয়ালেটে জমা হবে, ৳৫০০ হলেই তুলতে পারবেন</span></span>
                  </button>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">বুঝতে সমস্যা হলে <a href="/reseller-program#guide" className="font-semibold text-orange-600 underline">ভিডিও গাইড দেখুন</a> অথবা WhatsApp করুন: <a href="https://wa.me/8801623334842" target="_blank" rel="noreferrer" className="font-semibold text-orange-600 underline">01623-334842</a></p>
              </div>
              {shop?.username ? (
                <a href={`/reseller/${shop.username}`} className="flex w-full min-w-0 items-center justify-center gap-2 rounded-2xl bg-[#ff5722] px-4 py-3.5 text-center text-base font-extrabold text-white shadow-md shadow-orange-500/25 transition active:scale-[0.98]">
                  🏪 আমার স্টোর দেখুন (My Store)
                </a>
              ) : (
                <button onClick={() => go("settings")} className="flex w-full min-w-0 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-orange-300 bg-orange-50 px-4 py-3.5 text-center text-sm font-bold text-orange-700 transition active:scale-[0.98]">
                  🏪 আমার স্টোর (My Store) — আগে আপনার স্টোরের নাম সেট করুন
                </button>
              )}
              <CampaignBanner />
              <div className="overflow-hidden rounded-3xl bg-gradient-to-r from-orange-500 via-red-500 to-rose-500 p-4 text-white shadow-lg shadow-orange-500/25 sm:p-4">
                <p className="text-xs font-medium text-orange-100">স্বাগতম{shop?.full_name ? `, ${shop.full_name}` : ""} 👋</p>
                <h2 className="mt-1 truncate font-display text-xl font-bold sm:text-2xl">{shop?.shop_name || "আমার রিসেলার শপ"}</h2>
                <p className="mt-1 text-xs text-orange-100">
                  আয়ের মডেল: {earningModel === "fixed_percent" ? "নির্দিষ্ট শতাংশ কমিশন" : "প্রফিট-ভিত্তিক"}
                  {shop?.username && <> • শপ লিংক: /reseller/{shop.username}</>}
                </p>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  <div className="min-w-0 rounded-2xl bg-white/15 p-3 ring-1 ring-white/25">
                    <p className="truncate text-[11px] text-orange-100">উত্তোলনযোগ্য</p>
                    <p className="truncate text-base font-bold sm:text-xl">{fmtTk(availableBalance)}</p>
                  </div>
                  <div className="min-w-0 rounded-2xl bg-white/15 p-3 ring-1 ring-white/25">
                    <p className="truncate text-[11px] text-orange-100">মোট আয়</p>
                    <p className="truncate text-base font-bold sm:text-xl">{fmtTk(money.earnedTotal)}</p>
                  </div>
                  <div className="min-w-0 rounded-2xl bg-white/15 p-3 ring-1 ring-white/25">
                    <p className="truncate text-[11px] text-orange-100">অপেক্ষমাণ কমিশন</p>
                    <p className="truncate text-base font-bold sm:text-xl">{fmtTk(money.pending)}</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <StatCard icon={TrendingUp} chip={CHIPS[0]} label="মোট বিক্রি (Total Sales)" value={fmtTk(totalSales)} sub="রেফারেল + নিজের অর্ডার" />
                <StatCard icon={ShoppingCart} chip={CHIPS[1]} label="মোট অর্ডার (Orders)" value={fmtNum(orders.length)}
                  sub={`ডেলিভারি ${orderStatusCounts.delivered} • প্রক্রিয়াধীন ${orderStatusCounts.inProgress + orderStatusCounts.pending}`} />
                <StatCard icon={Package} chip={CHIPS[2]} label="আমার পণ্য (Products)" value={fmtNum(productCounts.priced + productCounts.own)}
                  sub={`ক্যাটালগ থেকে ${productCounts.priced} • নিজের ${productCounts.own}`} />
                <StatCard icon={MousePointerClick} chip={CHIPS[3]} label="লিংক ক্লিক (Clicks)" value={fmtNum(clickCount)}
                  sub={conversion !== null ? `ক্লিক → অর্ডার রূপান্তর ${conversion}%` : "লিংক শেয়ার করলে ক্লিক জমা হবে"} />
              </div>

              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                <StatCard icon={Wallet} chip={CHIPS[0]} label="লাভ + কমিশন আয়" value={fmtTk(money.earnedTotal)}
                  sub={`লাভ ${fmtTk(money.profitNet)} • কমিশন ${fmtTk(money.commissionLifetime)}`} />
                <StatCard icon={Hourglass} chip={CHIPS[1]} label="অপেক্ষমাণ" value={fmtTk(money.pending)} />
                <StatCard icon={CheckCircle2} chip={CHIPS[2]} label="অনুমোদিত" value={fmtTk(money.approved)} />
                <StatCard icon={Wallet} chip={CHIPS[3]} label="উত্তোলনযোগ্য" value={fmtTk(availableBalance)} />
                <StatCard icon={ArrowDownCircle} chip={CHIPS[4]} label="মোট উত্তোলিত" value={fmtTk(money.withdrawnPaid)} />
              </div>

              <SectionCard icon={CalendarDays} chip={CHIPS[1]} title={`এই মাসের হিসাব — ${monthly.label}`}
                action={<button onClick={() => go("settings")} className="text-xs font-semibold text-orange-600 hover:underline">টার্গেট সেট করুন</button>}>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {[
                    { l: "মাসিক বিক্রি", v: fmtTk(monthly.sales) },
                    { l: "মাসিক অর্ডার", v: fmtNum(monthly.orders) },
                    { l: "মাসিক কমিশন", v: fmtTk(monthly.commission) },
                    { l: "মাসিক ক্লিক", v: fmtNum(monthly.clicks) },
                  ].map((x) => (
                    <div key={x.l} className="rounded-2xl bg-orange-50/70 p-3 text-center">
                      <p className="truncate text-lg font-bold text-foreground">{x.v}</p>
                      <p className="text-[11px] text-muted-foreground">{x.l}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-4">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-foreground">
                      <Target className="h-4 w-4 text-orange-500" /> মাসিক টার্গেট
                    </span>
                    <span className="text-muted-foreground">
                      {target ? <>{fmtTk(monthly.sales)} / {fmtTk(target)} • <b className="text-orange-600">{targetPct}%</b></> : "টার্গেট সেট করা নেই"}
                    </span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-orange-100">
                    <div className="h-full rounded-full bg-gradient-to-r from-orange-500 to-rose-500 transition-all"
                      style={{ width: `${targetPct ?? 0}%` }} />
                  </div>
                  {target && monthly.sales < target && (
                    <p className="mt-1.5 text-[11px] text-muted-foreground">টার্গেট পূরণে আর {fmtTk(target - monthly.sales)} বিক্রি বাকি — লিংক শেয়ার করুন!</p>
                  )}
                  {target && monthly.sales >= target && (
                    <p className="mt-1.5 text-[11px] font-semibold text-emerald-600">🎉 অভিনন্দন! এই মাসের টার্গেট পূরণ হয়েছে।</p>
                  )}
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Percent className="h-4 w-4 text-orange-500" />
                  রূপান্তর হার (ক্লিক → অর্ডার): <b className="text-foreground">{conversion !== null ? `${conversion}%` : "—"}</b>
                  <span>({fmtNum(clickCount)} ক্লিক থেকে {fmtNum(orders.length)} অর্ডার)</span>
                </div>
              </SectionCard>

              <Suspense fallback={<Fallback />}><ResellerTierCard userId={user!.id} /></Suspense>

              <Suspense fallback={<Fallback />}>
                <ResellerDateFilter value={dateRange} onChange={setDateRange} />
              </Suspense>
              <Suspense fallback={<Fallback />}>
                <ResellerCharts salesDetails={filteredSales} commissions={filteredCommissions} rangeLabel={rangeText} />
              </Suspense>

              <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
                <SectionCard icon={TrendingUp} chip={CHIPS[2]} title="সেরা বিক্রিত পণ্য" sub={rangeText}>
                  {topProducts.length === 0 ? (
                    <p className="py-3 text-center text-sm text-muted-foreground">এই সময়ে বিক্রি হয়নি — রেফারেল লিংক শেয়ার করুন!</p>
                  ) : (
                    <div className="space-y-2">
                      {topProducts.map((p, i) => (
                        <div key={p.product_name} className="flex items-center gap-3 rounded-xl bg-orange-50/60 px-3 py-2.5">
                          <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
                            i === 0 ? "bg-amber-500" : i === 1 ? "bg-zinc-400" : i === 2 ? "bg-amber-700" : "bg-orange-300"}`}>{i + 1}</span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-foreground">{p.product_name}</p>
                            <p className="text-xs text-muted-foreground">{p.total_quantity}টি বিক্রি</p>
                          </div>
                          <span className="shrink-0 text-sm font-semibold text-emerald-600">{fmtTk(p.total_sales)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>

                <SectionCard icon={Clock} chip={CHIPS[3]} title="সাম্প্রতিক অর্ডার"
                  action={<button onClick={() => go("orders")} className="text-xs font-semibold text-orange-600 hover:underline">সব অর্ডার</button>}>
                  {orders.length === 0 ? (
                    <p className="py-3 text-center text-sm text-muted-foreground">এখনো কোনো অর্ডার নেই</p>
                  ) : (
                    <div className="space-y-2">
                      {orders.slice(0, 5).map((o) => (
                        <div key={o.id} className="flex items-center justify-between gap-2 rounded-xl bg-orange-50/60 px-3 py-2.5">
                          <div className="min-w-0">
                            <p className="font-mono text-xs font-semibold text-foreground">MMS-{String(o.id).slice(0, 8).toUpperCase()}</p>
                            <p className="text-[11px] text-muted-foreground">{fmtDate(o.created_at)}</p>
                          </div>
                          <span className="shrink-0 text-sm font-semibold text-foreground">{fmtTk(Number(o.total || 0))}</span>
                          <StatusPill tone={["delivered", "completed"].includes(o.order_status) ? "green"
                            : ["cancelled", "returned", "refunded"].includes(o.order_status) ? "red"
                            : o.order_status === "pending" ? "amber" : "blue"}>
                            {o.order_status}
                          </StatusPill>
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>
              </div>

              <SectionCard icon={Wallet} chip={CHIPS[4]} title="সাম্প্রতিক লেনদেন"
                action={<button onClick={() => go("earnings")} className="text-xs font-semibold text-orange-600 hover:underline">ওয়ালেট দেখুন</button>}>
                {walletTxns.length === 0 && commissions.length === 0 ? (
                  <p className="py-3 text-center text-sm text-muted-foreground">এখনো কোনো লেনদেন নেই</p>
                ) : (
                  <div className="space-y-2">
                    {walletTxns.slice(0, 5).map((t) => (
                      <div key={t.id} className="flex items-center justify-between gap-2 rounded-xl bg-orange-50/60 px-3 py-2.5 text-sm">
                        <span className="min-w-0 truncate text-foreground">{t.note || t.type}</span>
                        <span className={`shrink-0 font-semibold ${Number(t.amount) >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                          {Number(t.amount) >= 0 ? "+" : "−"}{fmtTk(Math.abs(Number(t.amount)))}
                        </span>
                        <span className="hidden shrink-0 text-[11px] text-muted-foreground sm:block">{fmtDate(t.created_at)}</span>
                      </div>
                    ))}
                    {walletTxns.length === 0 && commissions.slice(0, 5).map((c) => (
                      <div key={c.id} className="flex items-center justify-between gap-2 rounded-xl bg-orange-50/60 px-3 py-2.5 text-sm">
                        <span className="text-foreground">কমিশন</span>
                        <span className="font-semibold text-emerald-600">+{fmtTk(Number(c.commission_amount || 0))}</span>
                        <span className="text-[11px] text-muted-foreground">{fmtDate(c.created_at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </SectionCard>

              <Suspense fallback={<Fallback />}>
                <ResellerAISummary
                  stats={{
                    totalOrders: filteredOrders.length,
                    totalItemsSold: filteredSales.reduce((s, i) => s + i.quantity, 0),
                    totalSalesAmount: filteredOrders.reduce((s, o) => s + Number(o.total || 0), 0),
                    totalCommission: filteredCommissions.filter((c) => c.status !== "reversed")
                      .reduce((s, c) => s + Number(c.commission_amount || 0), 0),
                    availableBalance,
                  }}
                  topProducts={topProducts}
                  recentSales={filteredSales.slice(0, 10)}
                />
              </Suspense>
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-orange-100 bg-white p-4">
                <IconChip icon={Bell} chip={CHIPS[5]} />
                <p className="min-w-0 flex-1 text-sm text-muted-foreground">
                  <b className="text-foreground">AI অ্যাসিস্ট্যান্ট</b> — অর্ডার, কমিশন ও পারফরম্যান্স নিয়ে বাংলায় প্রশ্ন করুন।
                </p>
                <button onClick={() => window.dispatchEvent(new CustomEvent("open-chatbot", { detail: { prompt: "আমার সাম্প্রতিক অর্ডার ও কমিশনের একটি বিশ্লেষণ দিন এবং পরবর্তী পদক্ষেপ সাজেস্ট করুন।" } }))}
                  className="rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-orange-500/25">
                  ✨ AI ইনসাইট
                </button>
              </div>
            </>
          )}

          {section === "products" && (
            <>
              <div className="flex flex-wrap gap-2">
                {([
                  { id: "catalog", label: "১. প্রোডাক্ট বেছে যোগ করুন" },
                  { id: "mine", label: "২. আমার দোকানের প্রোডাক্ট" },
                  { id: "submit", label: "নিজের প্রোডাক্ট বিক্রি করুন" },
                ] as const).map((t) => (
                  <button key={t.id} onClick={() => setProductTab(t.id)}
                    className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                      productTab === t.id
                        ? "bg-gradient-to-r from-orange-500 to-rose-500 text-white shadow-md shadow-orange-500/25"
                        : "border border-orange-200 bg-white text-foreground hover:bg-orange-50"}`}>
                    {t.label}
                  </button>
                ))}
              </div>
              {productTab === "catalog" && (
                <Suspense fallback={<Fallback />}><ResellerCatalog userId={user!.id} username={shop?.username} /></Suspense>
              )}
              {productTab === "mine" && (
                <>
                  <Suspense fallback={<Fallback />}><ImportProductDialog /></Suspense>
                  <Suspense fallback={<Fallback />}><ResellerProducts userId={user!.id} /></Suspense>
                </>
              )}
              {productTab === "submit" && (
                <Suspense fallback={<Fallback />}><ProductSubmission userId={user!.id} /></Suspense>
              )}
            </>
          )}

          {section === "orders" && (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <StatCard icon={Hourglass} chip={CHIPS[1]} label="মুলতুবি (pending)" value={fmtNum(orderStatusCounts.pending)} />
                <StatCard icon={Clock} chip={CHIPS[3]} label="প্রক্রিয়াধীন" value={fmtNum(orderStatusCounts.inProgress)} />
                <StatCard icon={CheckCircle2} chip={CHIPS[2]} label="ডেলিভার হয়েছে" value={fmtNum(orderStatusCounts.delivered)} />
                <StatCard icon={ShieldAlert} chip={CHIPS[4]} label="বাতিল / ফেরত" value={fmtNum(orderStatusCounts.cancelled)} />
              </div>
              <Suspense fallback={<Fallback />}><ResellerOrders userId={user!.id} /></Suspense>
              <SectionCard icon={ShoppingCart} chip={CHIPS[0]} title="রেফারেল অর্ডারের বিক্রির বিবরণ" sub={rangeText}>
                {filteredSales.length === 0 ? (
                  <p className="py-3 text-center text-sm text-muted-foreground">এই সময়ে কোনো বিক্রি হয়নি</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[520px] text-sm">
                      <thead>
                        <tr className="border-b border-orange-100 text-left text-xs text-muted-foreground">
                          <th className="py-2 pr-3 font-semibold">তারিখ</th>
                          <th className="py-2 pr-3 font-semibold">পণ্য</th>
                          <th className="py-2 pr-3 text-center font-semibold">পরিমাণ</th>
                          <th className="py-2 pr-3 text-right font-semibold">দাম</th>
                          <th className="py-2 text-right font-semibold">মোট</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredSales.slice(0, 50).map((s, i) => (
                          <tr key={`${s.order_id}-${i}`} className="border-b border-orange-50">
                            <td className="py-2 pr-3 text-xs text-muted-foreground">{fmtDate(s.order_date)}</td>
                            <td className="max-w-56 truncate py-2 pr-3 font-medium text-foreground">{s.product_name}</td>
                            <td className="py-2 pr-3 text-center">{s.quantity}</td>
                            <td className="py-2 pr-3 text-right text-muted-foreground">{fmtTk(s.price)}</td>
                            <td className="py-2 text-right font-semibold text-emerald-600">{fmtTk(s.total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </SectionCard>
            </>
          )}

          {section === "fraud" && (
            <Suspense fallback={<Fallback />}><FraudChecker /></Suspense>
          )}

          {section === "earnings" && (
            <>
              <Suspense fallback={<Fallback />}>
                <EarningsCenter
                  commissions={commissions}
                  withdrawals={withdrawals}
                  availableBalance={availableBalance}
                  withdrawConfig={withdrawConfig}
                  savedPayment={savedPayment}
                  onChanged={loadAll}
                />
              </Suspense>
              <Suspense fallback={<Fallback />}>
                <WalletLedger txns={walletTxns} balance={money.ledgerBalance} />
              </Suspense>
              <Suspense fallback={<Fallback />}>
                <WalletStatement userId={user!.id} range={range} rangeLabel={rangeText} />
              </Suspense>
              <Suspense fallback={<Fallback />}>
                <ExportReport
                  stats={{
                    totalOrders: filteredOrders.length,
                    totalItemsSold: filteredSales.reduce((s, i) => s + i.quantity, 0),
                    totalSalesAmount: filteredOrders.reduce((s, o) => s + Number(o.total || 0), 0),
                    totalCommission: filteredCommissions.filter((c) => c.status !== "reversed")
                      .reduce((s, c) => s + Number(c.commission_amount || 0), 0),
                    availableBalance,
                  }}
                  topProducts={topProducts}
                  salesDetails={filteredSales}
                  rangeLabel={rangeText}
                />
              </Suspense>
            </>
          )}

          {section === "marketing" && (
            <>
              <Suspense fallback={<Fallback />}>
                <MarketingExtras userId={user!.id} username={shop?.username || null} shopName={shop?.shop_name || null} />
              </Suspense>
              <Suspense fallback={<Fallback />}>
                <ResellerMarketing userId={user!.id} username={shop?.username} />
              </Suspense>
            </>
          )}

          {section === "team" && (
            <Suspense fallback={<Fallback />}>
              <ResellerTeam userId={user!.id} username={shop?.username} />
            </Suspense>
          )}

          {section === "customers" && (
            <Suspense fallback={<Fallback />}><ResellerCRM userId={user!.id} /></Suspense>
          )}

          {section === "leaderboard" && (
            <Suspense fallback={<Fallback />}>
              <Leaderboard userId={user!.id} clicks={clicks} ordersCount={orders.length} />
            </Suspense>
          )}

          {section === "settings" && (
            <Suspense fallback={<Fallback />}>
              <ResellerSettings userId={user!.id} email={user!.email || ""} onSaved={loadAll} />
            </Suspense>
          )}

          {section === "support" && (
            <>
              <SectionCard icon={Bell} chip={CHIPS[5]} title="নোটিফিকেশন">
                <Suspense fallback={<Fallback />}><DashboardNotifications userId={user!.id} /></Suspense>
              </SectionCard>
              <Suspense fallback={<Fallback />}>
                <SupportTickets userId={user!.id} defaultCategory="reseller" />
              </Suspense>
            </>
          )}

          {dataLoading && section === "overview" && (
            <p className="flex items-center justify-center gap-2 py-2 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> তথ্য লোড হচ্ছে...
            </p>
          )}
        </main>
      </div>
    </div>
  );
}
