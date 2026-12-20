import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  User, Package, MapPin, Phone, Mail, Save, Loader2, Lock, Coins, Bell, BellRing,
  LayoutDashboard, Heart, Store, Wallet, Copy, Check, LogOut, Pencil, ChevronRight,
  ShoppingBag, Truck, BadgeCheck, ExternalLink, Camera, CalendarDays, IdCard,
} from "lucide-react";
import LoyaltyTab from "@/components/account/LoyaltyTab";
import SubscriptionsTab from "@/components/account/SubscriptionsTab";
import PushToggle from "@/components/pwa/PushToggle";
import DeliveryInfo from "@/components/orders/DeliveryInfo";
import BackButton from "@/components/ui/BackButton";
import ResellerEntryCard from "@/components/account/ResellerEntryCard";
import AccountUpgrades from "@/components/account/AccountUpgrades";
import { getMyAffiliateCode, bnNum } from "@/lib/affiliate";
import { fetchLoyaltyConfig, fetchLoyaltyBalance } from "@/lib/marketing";
import {
  BD_MOBILE_HINT,
  checkPasswordStrength,
  isStrongPassword,
  isValidBdMobile,
  normalizeBdMobile,
} from "@/lib/authValidation";

type TabId = "profile" | "orders" | "loyalty" | "subscriptions" | "notifications";

const DONE_STATUSES = ["delivered", "completed"];
const BAD_STATUSES = ["cancelled", "returned", "refunded"];

async function copyText(text: string, msg = "কপি হয়েছে!") {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(msg);
  } catch {
    toast.error("কপি হয়নি — লেখাটা ধরে কপি করুন");
  }
}

export default function MyAccount() {
  const { user, profile, isAdmin, isReseller, loading: authLoading, signOut, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<TabId>("profile");
  const tabsRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const [photoSaving, setPhotoSaving] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) navigate("/login");
  }, [authLoading, user, navigate]);

  if (authLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }
  if (!user) return null;

  const name = profile?.full_name || user.email?.split("@")[0] || "গ্রাহক";
  const joined = user.created_at
    ? new Date(user.created_at).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" })
    : "";

  const openTab = (tab: TabId) => {
    setActiveTab(tab);
    requestAnimationFrame(() =>
      tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    );
  };

  const handleHeaderPhoto = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("শুধু ছবি আপলোড করুন");
    if (file.size > 400 * 1024) return toast.error("ছবির সাইজ ৪০০KB এর কম হতে হবে");
    const reader = new FileReader();
    reader.onload = async () => {
      setPhotoSaving(true);
      const { error } = await supabase
        .from("profiles")
        .update({ avatar_url: String(reader.result) })
        .eq("user_id", user.id);
      setPhotoSaving(false);
      if (error) toast.error(error.message);
      else {
        toast.success("প্রোফাইল ছবি আপডেট হয়েছে!");
        await refreshProfile();
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLogout = async () => {
    await signOut();
    navigate("/");
  };

  const badges = [
    "কাস্টমার",
    ...(isReseller ? ["রিসেলার"] : []),
    ...(isAdmin ? ["অ্যাডমিন"] : []),
  ];

  return (
    <div className="container py-4 sm:py-6 max-w-4xl mx-auto">
     <div className="mms-account p-3 pb-6 sm:p-5 sm:pb-8">
      <BackButton />
      {/* Premium header card */}
      <div className="mms-rise relative mb-4 overflow-hidden rounded-3xl bg-gradient-to-br from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] p-5 text-white shadow-xl shadow-orange-500/30 sm:p-6">
        <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/15 blur-2xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-44 w-44 rounded-full bg-rose-300/25 blur-2xl" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => photoRef.current?.click()}
            className="relative shrink-0 rounded-full"
            aria-label="প্রোফাইল ছবি পরিবর্তন করুন"
            title="ছবি বদলাতে ক্লিক করুন"
          >
            {profile?.avatar_url ? (
              <img src={profile.avatar_url} alt={name} className="h-16 w-16 rounded-full object-cover ring-2 ring-white/70 shadow-lg sm:h-20 sm:w-20" />
            ) : (
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/20 font-display text-2xl font-bold ring-2 ring-white/70 shadow-lg backdrop-blur sm:h-20 sm:w-20 sm:text-3xl" aria-hidden>
                {name.trim().charAt(0).toUpperCase()}
              </span>
            )}
            <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#ff4b12] shadow-md">
              {photoSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
            </span>
          </button>
          <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleHeaderPhoto(e.target.files?.[0])} />
          <div className="min-w-[10rem] flex-1">
            <h1 className="font-display text-xl font-extrabold leading-tight sm:text-2xl">{name}</h1>
            <p className="mt-0.5 break-all text-xs text-orange-50/95 sm:text-sm">{user.email}</p>
            {joined && (
              <p className="mt-1 flex items-center gap-1 text-xs text-orange-50/90">
                <CalendarDays className="h-3.5 w-3.5 shrink-0" /> সদস্য হয়েছেন {joined}
              </p>
            )}
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {badges.map((b) => (
                <span key={b} className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-bold backdrop-blur">
                  <BadgeCheck className="h-3 w-3" /> {b}
                </span>
              ))}
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/25 px-2.5 py-1 text-[11px] font-bold backdrop-blur">
                অ্যাকাউন্ট সক্রিয়
              </span>
              {profile?.phone_verified_at && (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-400/30 px-2.5 py-1 text-[11px] font-bold backdrop-blur">
                  <BadgeCheck className="h-3 w-3" /> মোবাইল ভেরিফাইড
                </span>
              )}
              <button
                type="button"
                onClick={() => copyText(user.id, "ইউজার আইডি কপি হয়েছে!")}
                className="inline-flex items-center gap-1 rounded-full bg-black/20 px-2.5 py-1 font-mono text-[11px] font-semibold backdrop-blur transition hover:bg-black/30"
                title="পুরো আইডি কপি করুন"
              >
                <IdCard className="h-3 w-3" /> ID: {user.id.slice(0, 8)}… <Copy className="h-3 w-3" />
              </button>
            </div>
          </div>
          <button onClick={() => navigate("/dashboard")}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-bold text-[#ff4b12] shadow-md transition hover:bg-orange-50 max-sm:w-full max-sm:justify-center">
            <LayoutDashboard className="h-4 w-4" /> ড্যাশবোর্ড
          </button>
        </div>
      </div>

      {isAdmin && (
        <button onClick={() => navigate("/admin")}
          className="mms-rise mb-4 flex w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-[#241016] to-[#3a1420] p-4 text-left text-white shadow-lg shadow-rose-900/25 transition hover:brightness-125">
          <LayoutDashboard className="h-6 w-6 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block font-display text-base font-bold">অ্যাডমিন প্যানেল</span>
            <span className="block text-xs text-orange-100">অ্যাডমিন ড্যাশবোর্ড খুলুন — অর্ডার, প্রোডাক্ট, রিসেলার ব্যবস্থাপনা</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-white/70" />
        </button>
      )}

      {/* Quick links */}
      <div className="mms-rise mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4" style={{ animationDelay: "40ms" }}>
        {[
          { to: "/dashboard", label: "ড্যাশবোর্ড", icon: LayoutDashboard, chip: "from-orange-500 to-rose-500" },
          { to: "/dashboard/orders", label: "আমার অর্ডার", icon: Package, chip: "from-amber-500 to-orange-600" },
          { to: "/wishlist", label: "উইশলিস্ট", icon: Heart, chip: "from-rose-500 to-pink-600" },
          isReseller || isAdmin
            ? { to: "/reseller", label: "রিসেলার ড্যাশবোর্ড", icon: Store, chip: "from-violet-500 to-purple-600" }
            : { to: "/become-reseller", label: "রিসেলার হোন", icon: Store, chip: "from-violet-500 to-purple-600" },
        ].map((q) => (
          <Link key={q.label} to={q.to}
            className="mms-account-card flex min-h-[64px] items-center gap-2.5 rounded-2xl bg-white p-3 transition hover:-translate-y-0.5">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${q.chip} text-white shadow-md`}>
              <q.icon className="h-5 w-5" />
            </span>
            <span className="min-w-0 text-sm font-bold leading-tight text-foreground">{q.label}</span>
          </Link>
        ))}
      </div>

      {!isReseller && !isAdmin && <ResellerEntryCard />}

      <AccountOverview
        user={user}
        profile={profile}
        isReseller={isReseller}
        onEdit={() => openTab("profile")}
        onNotifications={() => openTab("notifications")}
      />

      <AccountUpgrades
        user={user}
        profile={profile}
        onEdit={() => openTab("profile")}
        refreshProfile={refreshProfile}
      />

      <div ref={tabsRef} className="scroll-mt-24">
        <h2 className="mb-3 mt-6 font-display text-base font-extrabold text-foreground">সেটিংস ও ইতিহাস</h2>
        <div className="mms-no-scrollbar -mx-3 mb-5 flex gap-2 overflow-x-auto px-3 pb-1 sm:-mx-5 sm:px-5">
          {[
            { id: "profile" as const, label: "প্রোফাইল সম্পাদনা", icon: User },
            { id: "orders" as const, label: "অর্ডারের ইতিহাস", icon: Package },
            { id: "loyalty" as const, label: "লয়্যালটি পয়েন্ট", icon: Coins },
            { id: "subscriptions" as const, label: "সাবস্ক্রিপশন", icon: BellRing },
            { id: "notifications" as const, label: "নোটিফিকেশন", icon: Bell },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-semibold transition ${
                activeTab === tab.id
                  ? "bg-gradient-to-r from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] text-white shadow-md shadow-orange-500/35"
                  : "mms-account-card bg-white text-foreground hover:text-[#ff4b12]"
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "profile" && <ProfileTab user={user} profile={profile} />}
        {activeTab === "orders" && <OrdersTab userId={user.id} />}
        {activeTab === "loyalty" && <LoyaltyTab userId={user.id} />}
        {activeTab === "subscriptions" && <SubscriptionsTab userId={user.id} />}
        {activeTab === "notifications" && <PushToggle userId={user.id} />}
      </div>

      <button
        onClick={handleLogout}
        className="mt-6 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-extrabold text-rose-600 shadow-sm transition hover:bg-rose-100"
      >
        <LogOut className="h-4 w-4" /> লগআউট করুন
      </button>
     </div>
    </div>
  );
}

function SectionCard({ title, icon: Icon, action, children }: {
  title: string;
  icon: any;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="mms-account-card mms-rise mb-4 rounded-3xl border border-orange-100 bg-white p-4 sm:p-5">
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff7a2f] to-[#f32d45] text-white shadow-md shadow-orange-500/30">
          <Icon className="h-4 w-4" />
        </span>
        <h2 className="min-w-0 flex-1 font-display text-base font-extrabold text-foreground">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function AccountOverview({ user, profile, isReseller, onEdit, onNotifications }: {
  user: any;
  profile: any;
  isReseller: boolean;
  onEdit: () => void;
  onNotifications: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<any[]>([]);
  const [wishlistCount, setWishlistCount] = useState<number | null>(null);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [shop, setShop] = useState<any>(null);
  const [regStatus, setRegStatus] = useState<string | null>(null);
  const [affCode, setAffCode] = useState("");
  const [wallet, setWallet] = useState<number | null>(null);
  const [affEarned, setAffEarned] = useState(0);
  const [affPending, setAffPending] = useState(0);
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(false);
  const [loyalty, setLoyalty] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const db = supabase as any;
      try { await db.rpc("approve_due_commissions"); } catch { /* best effort */ }
      const [ordRes, wishRes, addrRes, shopRes, regRes, code, commRes, credRes, ledgerRes, wdRes, commTxRes, loyCfg] =
        await Promise.all([
          db.from("orders").select("order_status, total").eq("user_id", user.id),
          db.from("wishlists").select("id", { count: "exact", head: true }).eq("user_id", user.id),
          db.from("saved_addresses").select("*").eq("user_id", user.id)
            .order("is_default", { ascending: false }).order("created_at", { ascending: false }),
          db.from("profiles")
            .select("shop_name, username, description, avatar_url, banner_url, is_suspended, monthly_target, full_name")
            .eq("user_id", user.id).maybeSingle(),
          db.from("reseller_registrations").select("status").eq("user_id", user.id).maybeSingle(),
          getMyAffiliateCode(user.id),
          db.from("reseller_commissions").select("id, status, commission_amount").eq("reseller_id", user.id),
          db.from("reseller_credits").select("amount").eq("reseller_id", user.id),
          db.from("reseller_wallet_transactions").select("amount").eq("reseller_id", user.id),
          db.from("reseller_withdrawals").select("amount, status, has_ledger_hold").eq("reseller_id", user.id),
          db.from("reseller_wallet_transactions").select("reference_id, amount")
            .eq("reseller_id", user.id).eq("reference_type", "commission")
            .in("type", ["commission_credit", "commission_reversal"]),
          fetchLoyaltyConfig(),
        ]);
      if (!active) return;
      setOrders(ordRes.data || []);
      setWishlistCount(wishRes.count ?? 0);
      setAddresses(addrRes.data || []);
      setShop(shopRes.data || null);
      setRegStatus(regRes.data?.status ?? null);
      setAffCode(code);
      const comms = (commRes.data || []).filter((c: any) => c.status !== "reversed");
      setAffPending(comms.filter((c: any) => c.status === "pending")
        .reduce((s: number, c: any) => s + Number(c.commission_amount || 0), 0));
      setAffEarned(comms.filter((c: any) => c.status === "approved")
        .reduce((s: number, c: any) => s + Number(c.commission_amount || 0), 0));
      // Wallet balance — same definition as DashboardAffiliate /
      // request_withdrawal: uncredited commissions + credits + ledger
      // − legacy withdrawals.
      const netByComm = new Map<string, number>();
      (commTxRes.data || []).forEach((t: any) =>
        netByComm.set(t.reference_id, (netByComm.get(t.reference_id) || 0) + Number(t.amount || 0)));
      const creditedIds = new Set<string>();
      netByComm.forEach((net, id) => { if (net !== 0) creditedIds.add(id); });
      const uncredited = comms.filter((c: any) => !creditedIds.has(c.id))
        .reduce((s: number, c: any) => s + Number(c.commission_amount || 0), 0);
      const credits = (credRes.data || []).reduce((s: number, r: any) => s + Number(r.amount || 0), 0);
      const ledger = (ledgerRes.data || []).reduce((s: number, r: any) => s + Number(r.amount || 0), 0);
      const legacyWd = (wdRes.data || [])
        .filter((w: any) => !w.has_ledger_hold && ["paid", "pending", "approved", "processing"].includes(w.status))
        .reduce((s: number, w: any) => s + Number(w.amount || 0), 0);
      setWallet(Math.max(0, uncredited + credits + ledger - legacyWd));
      setLoyaltyEnabled(!!loyCfg.enabled);
      if (loyCfg.enabled) {
        const bal = await fetchLoyaltyBalance(user.id);
        if (active) setLoyalty(bal);
      }
      if (active) setLoading(false);
    })();
    return () => { active = false; };
  }, [user.id]);

  const totalOrders = orders.length;
  const deliveredOrders = orders.filter((o) => DONE_STATUSES.includes(o.order_status)).length;
  const runningOrders = orders.filter(
    (o) => !DONE_STATUSES.includes(o.order_status) && !BAD_STATUSES.includes(o.order_status)
  ).length;
  const totalSpent = orders
    .filter((o) => DONE_STATUSES.includes(o.order_status))
    .reduce((s, o) => s + Number(o.total || 0), 0);

  const num = (v: number | null) => (loading || v === null ? "…" : bnNum(Math.round(v)));
  const stats = [
    { label: "মোট অর্ডার", value: num(totalOrders), icon: ShoppingBag, chip: "from-amber-500 to-orange-600", to: "/dashboard/orders" },
    { label: "চলমান অর্ডার", value: num(runningOrders), icon: Truck, chip: "from-sky-500 to-blue-600", to: "/dashboard/orders" },
    { label: "ডেলিভারি সম্পন্ন", value: num(deliveredOrders), icon: BadgeCheck, chip: "from-emerald-500 to-green-600", to: "/dashboard/orders" },
    { label: "উইশলিস্ট", value: num(wishlistCount), icon: Heart, chip: "from-rose-500 to-pink-600", to: "/wishlist" },
    { label: "ওয়ালেট ব্যালেন্স", value: loading || wallet === null ? "…" : `৳${bnNum(Math.round(wallet))}`, icon: Wallet, chip: "from-violet-500 to-purple-600", to: "/dashboard/affiliate" },
    ...(loyaltyEnabled
      ? [{ label: "লয়্যালটি পয়েন্ট", value: num(loyalty), icon: Coins, chip: "from-yellow-500 to-amber-600", to: "/dashboard" }]
      : []),
    { label: "মোট খরচ (ডেলিভারি সম্পন্ন)", value: loading ? "…" : `৳${bnNum(Math.round(totalSpent))}`, icon: Coins, chip: "from-orange-500 to-rose-500", to: "/dashboard/orders" },
  ];

  const genderBn: Record<string, string> = { male: "পুরুষ", female: "মহিলা", other: "অন্যান্য" };
  const dob = profile?.date_of_birth
    ? new Date(profile.date_of_birth).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" })
    : "";
  const info: Array<[string, string]> = [
    ["নাম", profile?.full_name || ""],
    ["ইমেইল", user.email || ""],
    ["মোবাইল", profile?.phone || ""],
    ["জন্ম তারিখ", dob],
    ["লিঙ্গ", genderBn[profile?.gender] || profile?.gender || ""],
    ["ঠিকানা", profile?.address || ""],
    ["এলাকা / শহর", profile?.area || ""],
    ["জেলা", profile?.district || ""],
    ["বিভাগ", profile?.division || ""],
    ["পোস্টাল কোড", profile?.postal_code || ""],
  ];

  const addrLabel: Record<string, string> = { home: "বাসা", office: "অফিস", other: "অন্যান্য" };
  const affLink = affCode ? `${window.location.origin}/products?ref=${affCode}` : "";
  const shopLink = shop?.username ? `${window.location.origin}/reseller/${shop.username}` : "";
  const inviteLink = shop?.username ? `${window.location.origin}/become-reseller?ref=${shop.username}` : "";
  const regBn: Record<string, string> = {
    pending: "আবেদন জমা হয়েছে — অনুমোদনের অপেক্ষায়",
    under_review: "আবেদন রিভিউতে আছে",
    approved: "অনুমোদিত",
    rejected: "আবেদন বাতিল হয়েছে",
  };

  return (
    <>
      {/* Stats */}
      <div className="mms-rise mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3" style={{ animationDelay: "70ms" }}>
        {stats.map((s) => (
          <Link key={s.label} to={s.to} className="mms-account-card rounded-3xl bg-white p-4 transition hover:-translate-y-0.5">
            <span className={`mb-2 flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br ${s.chip} text-white shadow-md`}>
              <s.icon className="h-5 w-5" />
            </span>
            <p className="font-display text-xl font-extrabold leading-tight text-foreground">{s.value}</p>
            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{s.label}</p>
          </Link>
        ))}
      </div>

      {/* My information */}
      <SectionCard
        title="আমার তথ্য"
        icon={IdCard}
        action={
          <button onClick={onEdit}
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] px-3.5 py-2 text-xs font-extrabold text-white shadow-md shadow-orange-500/30 transition hover:brightness-110">
            <Pencil className="h-3.5 w-3.5" /> তথ্য বদলান
          </button>
        }
      >
        <dl className="grid grid-cols-1 gap-x-4 gap-y-3 min-[420px]:grid-cols-2">
          {info.map(([label, value]) => (
            <div key={label} className={label === "ঠিকানা" || label === "ইমেইল" ? "min-[420px]:col-span-2" : ""}>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt>
              <dd className={`mt-0.5 break-words text-sm font-semibold ${value ? "text-foreground" : "text-muted-foreground/70"}`}>
                {value || "তথ্য নেই"}
              </dd>
            </div>
          ))}
        </dl>
      </SectionCard>

      {/* Saved addresses */}
      <SectionCard
        title="সেভ করা ঠিকানা"
        icon={MapPin}
        action={
          <Link to="/dashboard/addresses"
            className="flex shrink-0 items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-3.5 py-2 text-xs font-extrabold text-[#ff4b12] transition hover:bg-orange-100">
            পরিচালনা করুন <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        }
      >
        {loading ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> লোড হচ্ছে…</p>
        ) : addresses.length === 0 ? (
          <p className="text-sm text-muted-foreground">কোনো সেভ করা ঠিকানা নেই — পরিচালনা করুন থেকে যোগ করুন।</p>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5 sm:grid-cols-2">
            {addresses.map((a) => (
              <div key={a.id} className="rounded-2xl border border-orange-100 bg-orange-50/50 p-3.5">
                <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-[#ff4b12]/10 px-2 py-0.5 text-[11px] font-bold text-[#ff4b12]">
                    {addrLabel[a.label] || a.label || "ঠিকানা"}
                  </span>
                  {a.is_default && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                      <Check className="h-3 w-3" /> ডিফল্ট
                    </span>
                  )}
                </div>
                <p className="text-sm font-bold text-foreground">{a.full_name}</p>
                <p className="mt-0.5 break-words text-xs leading-relaxed text-muted-foreground">
                  {[a.address, a.area, a.district, a.division, a.postal_code].filter(Boolean).join(", ")}
                </p>
                {a.phone && <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-foreground"><Phone className="h-3 w-3" /> {a.phone}</p>}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Reseller shop */}
      {(isReseller || shop?.shop_name || shop?.username || (regStatus && regStatus !== "approved")) && (
        <SectionCard title="আমার রিসেলার শপ" icon={Store}>
          {isReseller || shop?.shop_name || shop?.username ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 font-display text-base font-extrabold text-foreground">
                  {shop?.shop_name || profile?.shop_name || "আমার শপ"}
                </p>
                {shop?.username && <span className="text-sm font-semibold text-muted-foreground">@{shop.username}</span>}
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${shop?.is_suspended ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"}`}>
                  {shop?.is_suspended ? "স্থগিত" : "সক্রিয়"}
                </span>
              </div>
              {shop?.description && <p className="break-words text-sm text-muted-foreground">{shop.description}</p>}
              {shopLink ? (
                <>
                  <div className="flex items-center gap-2 rounded-xl bg-orange-50 px-3 py-2.5">
                    <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground sm:text-sm">{shopLink}</span>
                    <button onClick={() => copyText(shopLink, "শপ লিংক কপি হয়েছে!")}
                      className="flex shrink-0 items-center gap-1 rounded-lg bg-gradient-to-r from-[#ff7a2f] to-[#f32d45] px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:brightness-110">
                      <Copy className="h-3.5 w-3.5" /> কপি
                    </button>
                    <Link to={`/reseller/${shop.username}`}
                      className="flex shrink-0 items-center gap-1 rounded-lg border border-orange-200 bg-white px-3 py-1.5 text-xs font-bold text-[#ff4b12] hover:bg-orange-50">
                      <ExternalLink className="h-3.5 w-3.5" /> খুলুন
                    </Link>
                  </div>
                  <button onClick={() => copyText(inviteLink, "রিসেলার আমন্ত্রণ লিংক কপি হয়েছে!")}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-sm font-bold text-violet-700 transition hover:bg-violet-100">
                    <Copy className="h-4 w-4" /> বন্ধুকে রিসেলার হতে আমন্ত্রণ লিংক কপি করুন
                  </button>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">শপের ইউজারনেম এখনো সেট হয়নি — রিসেলার ড্যাশবোর্ড থেকে সেট করুন।</p>
              )}
              <Link to="/reseller"
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-purple-600 px-3 py-2.5 text-sm font-extrabold text-white shadow-md shadow-violet-500/30 transition hover:brightness-110">
                <Store className="h-4 w-4" /> রিসেলার ড্যাশবোর্ড খুলুন
              </Link>
            </div>
          ) : (
            <p className="text-sm font-semibold text-amber-700">{regBn[regStatus || ""] || `আবেদনের অবস্থা: ${regStatus}`}</p>
          )}
        </SectionCard>
      )}

      {/* Affiliate */}
      <SectionCard
        title="কমিশন আয় (লিংক শেয়ার)"
        icon={Coins}
        action={
          <Link to="/dashboard/affiliate"
            className="flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-extrabold text-emerald-700 transition hover:bg-emerald-100">
            বিস্তারিত <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        }
      >
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-2xl bg-emerald-50 p-3">
            <p className="font-display text-base font-extrabold text-emerald-700 sm:text-lg">
              {loading || wallet === null ? "…" : `৳${bnNum(Math.round(wallet))}`}
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">ওয়ালেট ব্যালেন্স</p>
          </div>
          <div className="rounded-2xl bg-orange-50 p-3">
            <p className="font-display text-base font-extrabold text-[#ff4b12] sm:text-lg">
              {loading ? "…" : `৳${bnNum(Math.round(affEarned))}`}
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">মোট আয় (অনুমোদিত)</p>
          </div>
          <div className="rounded-2xl bg-amber-50 p-3">
            <p className="font-display text-base font-extrabold text-amber-700 sm:text-lg">
              {loading ? "…" : `৳${bnNum(Math.round(affPending))}`}
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">অপেক্ষমাণ কমিশন</p>
          </div>
        </div>
        {affCode && (
          <>
            <p className="mt-3 text-xs text-muted-foreground">
              আপনার কোড: <span className="font-mono font-bold text-foreground">{affCode}</span>
            </p>
            <div className="mt-1.5 flex items-center gap-2 rounded-xl bg-orange-50 px-3 py-2.5">
              <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground sm:text-sm">{affLink}</span>
              <button onClick={() => copyText(affLink, "আপনার লিংক কপি হয়েছে!")}
                className="flex shrink-0 items-center gap-1 rounded-lg bg-gradient-to-r from-[#ff7a2f] to-[#f32d45] px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:brightness-110">
                <Copy className="h-3.5 w-3.5" /> কপি
              </button>
            </div>
          </>
        )}
      </SectionCard>

      {/* Notification preferences summary */}
      <button onClick={onNotifications}
        className="mms-account-card mms-rise mb-4 flex w-full items-center gap-3 rounded-3xl border border-orange-100 bg-white p-4 text-left transition hover:-translate-y-0.5 sm:p-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-md">
          <Bell className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-base font-extrabold text-foreground">নোটিফিকেশন পছন্দ</span>
          <span className="block text-xs text-muted-foreground">অর্ডার আপডেট ও অফারের পুশ নোটিফিকেশন চালু/বন্ধ করুন</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
      </button>
    </>
  );
}

const DIVISIONS = [
  "Dhaka", "Chattogram", "Khulna", "Rajshahi", "Barishal", "Sylhet", "Rangpur", "Mymensingh",
];

function ProfileTab({ user, profile }: { user: any; profile: any }) {
  const { refreshProfile, updatePassword } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    address: "",
    avatar_url: "",
    date_of_birth: "",
    gender: "",
    area: "",
    district: "",
    division: "",
    postal_code: "",
  });
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ next: "", confirm: "" });
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setForm({
        full_name: profile.full_name || "",
        phone: profile.phone || "",
        address: profile.address || "",
        avatar_url: profile.avatar_url || "",
        date_of_birth: profile.date_of_birth || "",
        gender: profile.gender || "",
        area: profile.area || "",
        district: profile.district || "",
        division: profile.division || "",
        postal_code: profile.postal_code || "",
      });
    }
  }, [profile]);

  const handlePhoto = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("শুধু ছবি আপলোড করুন");
      return;
    }
    if (file.size > 400 * 1024) {
      toast.error("ছবির সাইজ ৪০০KB এর কম হতে হবে");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, avatar_url: String(reader.result) }));
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    if (!form.full_name.trim()) {
      toast.error("নাম দিতে হবে");
      return;
    }
    if (form.phone && !isValidBdMobile(form.phone)) {
      toast.error(`সঠিক মোবাইল নম্বর দিন — ${BD_MOBILE_HINT}`);
      return;
    }
    setSaving(true);
    const payload = {
      user_id: user.id,
      full_name: form.full_name.trim().slice(0, 100),
      phone: form.phone ? normalizeBdMobile(form.phone) : null,
      address: form.address.trim().slice(0, 500) || null,
      avatar_url: form.avatar_url || null,
      date_of_birth: form.date_of_birth || null,
      gender: form.gender || null,
      area: form.area.trim().slice(0, 100) || null,
      district: form.district.trim().slice(0, 100) || null,
      division: form.division || null,
      postal_code: form.postal_code.trim().slice(0, 10) || null,
    };

    const { error, count } = await supabase
      .from("profiles")
      .update(payload, { count: "exact" })
      .eq("user_id", user.id);

    if (error) {
      toast.error(error.message);
    } else if (!count) {
      const { error: insertError } = await supabase.from("profiles").insert(payload);
      if (insertError) toast.error(insertError.message);
      else {
        toast.success("প্রোফাইল সেভ হয়েছে!");
        await refreshProfile();
      }
    } else {
      toast.success("প্রোফাইল আপডেট হয়েছে!");
      await refreshProfile();
    }
    setSaving(false);
  };

  const handlePasswordChange = async () => {
    if (!isStrongPassword(pw.next)) {
      toast.error(checkPasswordStrength(pw.next).problems[0]);
      return;
    }
    if (pw.next !== pw.confirm) {
      toast.error("পাসওয়ার্ড দুটি মিলছে না");
      return;
    }
    setPwSaving(true);
    const { error } = await updatePassword(pw.next);
    setPwSaving(false);
    if (error) toast.error(error.message);
    else {
      toast.success("পাসওয়ার্ড পরিবর্তন হয়েছে!");
      setPw({ next: "", confirm: "" });
    }
  };

  const field = "w-full px-3.5 py-2.5 rounded-xl border border-orange-100 bg-white text-foreground shadow-sm focus:outline-none text-sm";

  return (
    <div className="space-y-6">
      <div className="mms-account-card mms-rise bg-white rounded-3xl border border-orange-100 p-4 sm:p-6 space-y-5">
        <div className="flex items-center gap-3 pb-4 border-b border-border">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="relative w-16 h-16 shrink-0 rounded-full overflow-hidden ring-2 ring-orange-200 shadow-md flex items-center justify-center bg-gradient-to-br from-orange-100 to-rose-100"
            aria-label="প্রোফাইল ছবি পরিবর্তন করুন"
          >
            {form.avatar_url ? (
              <img src={form.avatar_url} alt="আপনার প্রোফাইল ছবি" className="w-full h-full object-cover" />
            ) : (
              <User className="w-6 h-6 text-primary" />
            )}
            <span className="absolute bottom-0 inset-x-0 bg-foreground/60 text-[9px] text-background py-0.5">
              বদলান
            </span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => handlePhoto(e.target.files?.[0])} />
          <div className="min-w-0">
            <p className="font-medium text-foreground truncate">{form.full_name || "User"}</p>
            <p className="text-sm text-muted-foreground flex items-center gap-1 truncate">
              <Mail className="w-3.5 h-3.5 flex-shrink-0" /> {user.email}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="flex items-center gap-1.5 text-sm font-medium text-foreground mb-1">
              <User className="w-3.5 h-3.5" /> পূর্ণ নাম
            </label>
            <input
              type="text"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className={field}
              placeholder="আপনার নাম"
              maxLength={100}
            />
          </div>
          <div>
            <label className="flex items-center gap-1.5 text-sm font-medium text-foreground mb-1">
              <Phone className="w-3.5 h-3.5" /> মোবাইল নম্বর
            </label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className={field}
              placeholder={BD_MOBILE_HINT}
              maxLength={20}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">ইমেইল (পরিবর্তনযোগ্য নয়)</label>
            <input type="email" value={user.email} readOnly className={`${field} opacity-70 cursor-not-allowed`} />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">জন্ম তারিখ</label>
            <input
              type="date"
              value={form.date_of_birth}
              onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
              className={field}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">লিঙ্গ</label>
            <select
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
              className={field}
            >
              <option value="">নির্বাচন করুন</option>
              <option value="male">পুরুষ</option>
              <option value="female">মহিলা</option>
              <option value="other">অন্যান্য</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="flex items-center gap-1.5 text-sm font-medium text-foreground mb-1">
              <MapPin className="w-3.5 h-3.5" /> ঠিকানা
            </label>
            <textarea
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className={field}
              placeholder="বাসা, রোড, এলাকা"
              rows={3}
              maxLength={500}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">এলাকা / শহর</label>
            <input
              type="text"
              value={form.area}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
              className={field}
              placeholder="যেমন: মিরপুর"
              maxLength={100}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">জেলা</label>
            <input
              type="text"
              value={form.district}
              onChange={(e) => setForm({ ...form, district: e.target.value })}
              className={field}
              placeholder="যেমন: ঢাকা"
              maxLength={100}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">বিভাগ</label>
            <select
              value={form.division}
              onChange={(e) => setForm({ ...form, division: e.target.value })}
              className={field}
            >
              <option value="">নির্বাচন করুন</option>
              {DIVISIONS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">পোস্টাল কোড</label>
            <input
              type="text"
              value={form.postal_code}
              onChange={(e) => setForm({ ...form, postal_code: e.target.value })}
              className={field}
              placeholder="যেমন: 1216"
              maxLength={10}
            />
          </div>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] text-white font-bold text-sm shadow-md shadow-orange-500/35 transition hover:brightness-105 disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saving ? "সেভ হচ্ছে..." : "পরিবর্তন সেভ করুন"}
        </button>
      </div>

      <div className="mms-account-card mms-rise bg-white rounded-3xl border border-orange-100 p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-primary" />
          <h2 className="font-display font-bold text-foreground">পাসওয়ার্ড পরিবর্তন</h2>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">নতুন পাসওয়ার্ড</label>
            <input
              type="password"
              value={pw.next}
              onChange={(e) => setPw({ ...pw, next: e.target.value })}
              className={field}
              placeholder="নতুন পাসওয়ার্ড"
              maxLength={100}
              autoComplete="new-password"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">নিশ্চিত করুন</label>
            <input
              type="password"
              value={pw.confirm}
              onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
              className={field}
              placeholder="আবার লিখুন"
              maxLength={100}
              autoComplete="new-password"
            />
          </div>
        </div>
        <button
          onClick={handlePasswordChange}
          disabled={pwSaving || !pw.next}
          className="flex items-center gap-2 px-6 py-3 rounded-full border border-orange-200 bg-white font-bold text-sm text-foreground shadow-sm transition hover:bg-orange-50 hover:text-[#ff4b12] disabled:opacity-50"
        >
          {pwSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
          {pwSaving ? "আপডেট হচ্ছে..." : "পাসওয়ার্ড আপডেট করুন"}
        </button>
      </div>
    </div>
  );
}


function OrdersTab({ userId }: { userId: string }) {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const [orderItems, setOrderItems] = useState<Record<string, any[]>>({});

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("orders")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      if (data) setOrders(data);
      setLoading(false);
    })();
  }, [userId]);

  const loadItems = async (orderId: string) => {
    if (orderItems[orderId]) {
      setExpandedOrder(expandedOrder === orderId ? null : orderId);
      return;
    }
    const { data } = await supabase
      .from("order_items")
      .select("*")
      .eq("order_id", orderId);
    if (data) {
      setOrderItems((prev) => ({ ...prev, [orderId]: data }));
    }
    setExpandedOrder(orderId);
  };

  const statusColors: Record<string, string> = {
    pending: "bg-warning/10 text-warning",
    confirmed: "bg-primary/10 text-primary",
    shipped: "bg-info/10 text-info",
    delivered: "bg-success/10 text-success",
    cancelled: "bg-destructive/10 text-destructive",
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="mms-account-card bg-white rounded-3xl border border-orange-100 p-12 text-center">
        <Package className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
        <p className="text-foreground font-medium">No orders yet</p>
        <p className="text-sm text-muted-foreground mt-1">Your order history will appear here</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {orders.map((order) => (
        <div key={order.id} className="mms-account-card bg-white rounded-3xl border border-orange-100 overflow-hidden">
          <button
            onClick={() => loadItems(order.id)}
            className="w-full p-4 flex items-center justify-between hover:bg-muted/30 transition-colors text-left"
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6">
              <div>
                <p className="text-xs text-muted-foreground">Tracking ID</p>
                <p className="font-mono text-sm font-medium text-primary">{order.tracking_id || "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Date</p>
                <p className="text-sm text-foreground">{new Date(order.created_at).toLocaleDateString("en-GB")}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Total</p>
                <p className="text-sm font-bold text-foreground">৳{order.total}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${statusColors[order.order_status] || ""}`}>
                {order.order_status}
              </span>
              <span className="text-muted-foreground text-xs">{expandedOrder === order.id ? "▲" : "▼"}</span>
            </div>
          </button>

          {expandedOrder === order.id && (
            <div className="border-t border-border p-4 bg-muted/20">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm mb-4">
                <div>
                  <p className="text-xs text-muted-foreground">Payment</p>
                  <p className="text-foreground">{order.payment_method}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Payment Status</p>
                  <p className="text-foreground">{order.payment_status}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">City</p>
                  <p className="text-foreground">{order.city}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Address</p>
                  <p className="text-foreground">{order.address}</p>
                </div>
                {order.district && (
                  <div>
                    <p className="text-xs text-muted-foreground">District (জেলা)</p>
                    <p className="text-foreground">{order.district}</p>
                  </div>
                )}
              </div>

              <DeliveryInfo order={order} className="mb-4" />

              {orderItems[order.id] && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-2">Items</p>
                  <div className="space-y-2">
                    {orderItems[order.id].map((item: any) => (
                      <div key={item.id} className="flex items-center justify-between text-sm bg-background rounded-lg p-3 border border-border">
                        <div>
                          <p className="font-medium text-foreground">{item.product_name}</p>
                          <p className="text-xs text-muted-foreground">Qty: {item.quantity}</p>
                        </div>
                        <p className="font-medium text-foreground">৳{item.price * item.quantity}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
