import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useParams, Navigate } from "react-router-dom";
import {
  LayoutDashboard,
  User,
  Package,
  Heart,
  MapPin,
  Star,
  Bell,
  LifeBuoy,
  ShieldCheck,
  Settings2,
  ShoppingCart,
  LogOut,
  Loader2,
  Store,
  Coins,
  BadgeCheck,
  ChevronRight,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import BackButton from "@/components/ui/BackButton";
import ResellerEntryCard from "@/components/account/ResellerEntryCard";
import SEO from "@/components/seo/SEO";
import { fetchLoyaltyBalance, fetchLoyaltyConfig } from "@/lib/marketing";

const DashboardOverview = lazy(() => import("@/components/dashboard/DashboardOverview"));
const DashboardOrders = lazy(() => import("@/components/dashboard/DashboardOrders"));
const DashboardWishlist = lazy(() => import("@/components/dashboard/DashboardWishlist"));
const DashboardAddresses = lazy(() => import("@/components/dashboard/DashboardAddresses"));
const DashboardReviews = lazy(() => import("@/components/dashboard/DashboardReviews"));
const DashboardNotifications = lazy(() => import("@/components/dashboard/DashboardNotifications"));
const SupportTickets = lazy(() => import("@/components/support/SupportTickets"));
const DashboardSecurity = lazy(() => import("@/components/dashboard/DashboardSecurity"));
const DashboardReseller = lazy(() => import("@/components/dashboard/DashboardReseller"));
const DashboardAffiliate = lazy(() => import("@/components/dashboard/DashboardAffiliate"));
const DashboardSettings = lazy(() => import("@/components/dashboard/DashboardSettings"));

const SECTIONS = [
  { id: "", label: "ড্যাশবোর্ড", icon: LayoutDashboard, chip: "from-orange-500 to-rose-500" },
  { id: "orders", label: "আমার অর্ডার", icon: Package, chip: "from-amber-500 to-orange-600" },
  { id: "reseller", label: "রিসেলার ড্যাশবোর্ড", icon: Store, chip: "from-violet-500 to-purple-600" },
  { id: "affiliate", label: "কমিশন আয়", icon: Coins, chip: "from-emerald-500 to-green-600" },
  { id: "wishlist", label: "উইশলিস্ট", icon: Heart, chip: "from-rose-500 to-pink-600" },
  { id: "addresses", label: "সেভড অ্যাড্রেস", icon: MapPin, chip: "from-sky-500 to-blue-600" },
  { id: "reviews", label: "আমার রিভিউ", icon: Star, chip: "from-yellow-500 to-amber-600" },
  { id: "notifications", label: "নোটিফিকেশন", icon: Bell, chip: "from-indigo-500 to-blue-600" },
  { id: "support", label: "সাপোর্ট", icon: LifeBuoy, chip: "from-teal-500 to-emerald-600" },
  { id: "security", label: "সিকিউরিটি", icon: ShieldCheck, chip: "from-emerald-500 to-green-600" },
  { id: "settings", label: "সেটিংস", icon: Settings2, chip: "from-slate-500 to-slate-700" },
] as const;

const VALID = SECTIONS.map((s) => s.id);

export default function Dashboard() {
  const { user, profile, isAdmin, isReseller, signOut } = useAuth();
  const { section = "" } = useParams();
  const [loyalty, setLoyalty] = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    (async () => {
      const cfg = await fetchLoyaltyConfig();
      if (!cfg.enabled) return;
      const bal = await fetchLoyaltyBalance(user.id);
      if (active && bal !== null) setLoyalty(bal);
    })();
    return () => {
      active = false;
    };
  }, [user]);

  if (!user) return null;
  if (section && !VALID.includes(section as any)) {
    return <Navigate to="/dashboard" replace />;
  }

  const name = profile?.full_name || user.email?.split("@")[0] || "গ্রাহক";
  const joined = user.created_at
    ? new Date(user.created_at).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";

  const body = (() => {
    switch (section) {
      case "orders":
        return <DashboardOrders userId={user.id} />;
      case "wishlist":
        return <DashboardWishlist userId={user.id} />;
      case "addresses":
        return <DashboardAddresses userId={user.id} />;
      case "reviews":
        return <DashboardReviews userId={user.id} />;
      case "notifications":
        return <DashboardNotifications userId={user.id} />;
      case "support":
        return <SupportTickets userId={user.id} />;
      case "security":
        return <DashboardSecurity />;
      case "reseller":
        return <DashboardReseller userId={user.id} />;
      case "affiliate":
        return <DashboardAffiliate userId={user.id} />;
      case "settings":
        return <DashboardSettings userId={user.id} />;
      default:
        return <DashboardOverview userId={user.id} isAdmin={isAdmin} isReseller={isReseller} />;
    }
  })();

  const avatar = (size: string, text: string) =>
    profile?.avatar_url ? (
      <img
        src={profile.avatar_url}
        alt={name}
        className={`${size} shrink-0 rounded-full object-cover ring-2 ring-white/70 ring-offset-2 ring-offset-transparent shadow-lg`}
      />
    ) : (
      <div
        className={`${size} flex shrink-0 items-center justify-center rounded-full bg-white/20 font-display ${text} font-bold text-white ring-2 ring-white/70 shadow-lg backdrop-blur`}
        aria-hidden
      >
        {name.trim().charAt(0).toUpperCase() || <User className="h-6 w-6" />}
      </div>
    );

  const extraLinks = [
    { to: "/my-account", label: "প্রোফাইল", icon: User, chip: "from-orange-500 to-rose-500" },
    { to: "/cart", label: "আমার কার্ট", icon: ShoppingCart, chip: "from-cyan-500 to-sky-600" },
  ];

  return (
    <div className="container mx-auto max-w-6xl py-4 sm:py-6">
      <SEO
        title="My Dashboard | Mega Multi Shop"
        description="অর্ডার, উইশলিস্ট, অ্যাড্রেস ও অ্যাকাউন্ট সেটিংস এক জায়গায় ম্যানেজ করুন।"
        noindex
      />
      <div className="mms-account p-3 pb-6 sm:p-5 sm:pb-8">
        <BackButton />

        {/* Premium welcome header */}
        <div className="mms-rise relative mb-4 overflow-hidden rounded-3xl bg-gradient-to-br from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] p-5 text-white shadow-xl shadow-orange-500/30 sm:p-6">
          <div
            className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/15 blur-2xl"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute -bottom-20 left-1/3 h-44 w-44 rounded-full bg-rose-300/25 blur-2xl"
            aria-hidden
          />
          <div className="relative flex flex-wrap items-center gap-4">
            {avatar("h-14 w-14 sm:h-[4.5rem] sm:w-[4.5rem]", "text-xl sm:text-2xl")}
            <div className="min-w-0 flex-1">
              <h1 className="break-words font-display text-lg font-bold leading-tight sm:text-2xl">
                Welcome back, {name} 👋
              </h1>
              <p className="mt-0.5 truncate text-xs text-orange-50/95 sm:text-sm">
                {user.email}
                {joined && ` • যোগ দিয়েছেন ${joined}`}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold backdrop-blur">
                  <BadgeCheck className="h-3.5 w-3.5" /> অ্যাকাউন্ট সক্রিয়
                </span>
                {isReseller && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold backdrop-blur">
                    <Store className="h-3.5 w-3.5" /> রিসেলার
                  </span>
                )}
                {loyalty !== null && (
                  <Link
                    to="/my-account"
                    className="inline-flex items-center gap-1 rounded-full bg-amber-300/90 px-2.5 py-1 text-[11px] font-bold text-amber-900 shadow-sm transition hover:bg-amber-200"
                  >
                    <Coins className="h-3.5 w-3.5" /> {loyalty.toLocaleString("en-US")} লয়্যালটি পয়েন্ট
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>

        {isAdmin && (
          <Link
            to="/admin"
            className="mms-rise mb-4 flex items-center gap-3 rounded-2xl bg-gradient-to-r from-[#241016] to-[#3a1420] p-4 text-white shadow-lg shadow-rose-900/25 transition hover:brightness-125"
            style={{ animationDelay: "60ms" }}
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-500 shadow-md shadow-orange-500/40">
              <LayoutDashboard className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-base font-bold">Admin Panel</span>
              <span className="block text-xs text-rose-100/80">অ্যাডমিন ড্যাশবোর্ড খুলুন</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-rose-100/70" />
          </Link>
        )}

        <ResellerEntryCard />

        {/* Mobile / tablet pill nav */}
        <nav
          className="mms-no-scrollbar -mx-3 mb-4 flex gap-2 overflow-x-auto px-3 pb-1 sm:-mx-5 sm:px-5 lg:hidden"
          aria-label="অ্যাকাউন্ট মেনু"
        >
          {SECTIONS.map((s) => {
            const active = section === s.id;
            return (
              <Link
                key={s.id}
                to={s.id === "reseller" ? "/reseller" : s.id ? `/dashboard/${s.id}` : "/dashboard"}
                aria-current={active ? "page" : undefined}
                className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition ${
                  active
                    ? "bg-gradient-to-r from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] text-white shadow-md shadow-orange-500/35"
                    : "mms-account-card bg-white text-foreground hover:text-[#ff4b12]"
                }`}
              >
                <s.icon className="h-4 w-4" /> {s.label}
              </Link>
            );
          })}
          {extraLinks.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="mms-account-card flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-white px-3.5 py-2 text-sm font-semibold text-foreground transition hover:text-[#ff4b12]"
            >
              <l.icon className="h-4 w-4" /> {l.label}
            </Link>
          ))}
          <button
            onClick={() => signOut()}
            className="mms-account-card flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-white px-3.5 py-2 text-sm font-semibold text-destructive transition hover:bg-rose-50"
          >
            <LogOut className="h-4 w-4" /> লগআউট
          </button>
        </nav>

        <div className="flex items-start gap-5">
          {/* Desktop sidebar */}
          <aside className="mms-account-card mms-rise sticky top-24 hidden w-64 shrink-0 rounded-3xl bg-white p-4 lg:block" style={{ animationDelay: "80ms" }}>
            <div className="mb-4 flex items-center gap-3 border-b border-orange-100 pb-4">
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={name}
                  className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-orange-200"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#ff7a2f] to-[#f32d45] font-display text-lg font-bold text-white shadow-md shadow-orange-500/30">
                  {name.trim().charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold text-foreground">{name}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                {joined && <p className="mt-0.5 text-[11px] text-muted-foreground">যোগ দিয়েছেন {joined}</p>}
              </div>
            </div>
            <nav className="space-y-1" aria-label="অ্যাকাউন্ট মেনু">
              {SECTIONS.map((s) => {
                const active = section === s.id;
                return (
                  <Link
                    key={s.id}
                    to={s.id === "reseller" ? "/reseller" : s.id ? `/dashboard/${s.id}` : "/dashboard"}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold transition ${
                      active
                        ? "bg-gradient-to-r from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] text-white shadow-md shadow-orange-500/35"
                        : "text-foreground hover:bg-orange-50 hover:text-[#ff4b12]"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${
                        active ? "bg-white/25" : `bg-gradient-to-br ${s.chip}`
                      }`}
                    >
                      <s.icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 truncate">{s.label}</span>
                  </Link>
                );
              })}
              {extraLinks.map((l) => (
                <Link
                  key={l.to}
                  to={l.to}
                  className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold text-foreground transition hover:bg-orange-50 hover:text-[#ff4b12]"
                >
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${l.chip} text-white shadow-sm`}>
                    <l.icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 truncate">{l.label}</span>
                </Link>
              ))}
            </nav>
            <button
              onClick={() => signOut()}
              className="mt-4 flex w-full items-center gap-3 rounded-2xl border border-rose-100 bg-rose-50/60 px-3 py-2.5 text-sm font-semibold text-destructive transition hover:bg-rose-50"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-sm">
                <LogOut className="h-4 w-4" />
              </span>
              লগআউট
            </button>
          </aside>

          <section className="min-w-0 flex-1">
            <Suspense
              fallback={
                <div className="flex justify-center py-12">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
              }
            >
              {body}
            </Suspense>
          </section>
        </div>
      </div>
    </div>
  );
}
