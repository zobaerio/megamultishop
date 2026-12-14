import { lazy, Suspense } from "react";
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
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import BackButton from "@/components/ui/BackButton";
import SEO from "@/components/seo/SEO";

const DashboardOverview = lazy(() => import("@/components/dashboard/DashboardOverview"));
const DashboardOrders = lazy(() => import("@/components/dashboard/DashboardOrders"));
const DashboardWishlist = lazy(() => import("@/components/dashboard/DashboardWishlist"));
const DashboardAddresses = lazy(() => import("@/components/dashboard/DashboardAddresses"));
const DashboardReviews = lazy(() => import("@/components/dashboard/DashboardReviews"));
const DashboardNotifications = lazy(() => import("@/components/dashboard/DashboardNotifications"));
const SupportTickets = lazy(() => import("@/components/support/SupportTickets"));
const DashboardSecurity = lazy(() => import("@/components/dashboard/DashboardSecurity"));
const DashboardReseller = lazy(() => import("@/components/dashboard/DashboardReseller"));
const DashboardSettings = lazy(() => import("@/components/dashboard/DashboardSettings"));

const SECTIONS = [
  { id: "", label: "ড্যাশবোর্ড", icon: LayoutDashboard },
  { id: "orders", label: "আমার অর্ডার", icon: Package },
  { id: "reseller", label: "রিসেলার ড্যাশবোর্ড", icon: Store },
  { id: "wishlist", label: "উইশলিস্ট", icon: Heart },
  { id: "addresses", label: "সেভড অ্যাড্রেস", icon: MapPin },
  { id: "reviews", label: "আমার রিভিউ", icon: Star },
  { id: "notifications", label: "নোটিফিকেশন", icon: Bell },
  { id: "support", label: "সাপোর্ট", icon: LifeBuoy },
  { id: "security", label: "সিকিউরিটি", icon: ShieldCheck },
  { id: "settings", label: "সেটিংস", icon: Settings2 },
] as const;

const VALID = SECTIONS.map((s) => s.id);

export default function Dashboard() {
  const { user, profile, isAdmin, signOut } = useAuth();
  const { section = "" } = useParams();

  if (!user) return null;
  if (section && !VALID.includes(section as any)) {
    return <Navigate to="/dashboard" replace />;
  }

  const name = profile?.full_name || user.email?.split("@")[0] || "গ্রাহক";
  const joined = user.created_at
    ? new Date(user.created_at).toLocaleDateString("en-GB")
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
      case "settings":
        return <DashboardSettings userId={user.id} />;
      default:
        return <DashboardOverview userId={user.id} />;
    }
  })();

  return (
    <div className="container py-6 max-w-6xl mx-auto">
      <SEO
        title="My Dashboard | Mega Multi Shop"
        description="অর্ডার, উইশলিস্ট, অ্যাড্রেস ও অ্যাকাউন্ট সেটিংস এক জায়গায় ম্যানেজ করুন।"
        noindex
      />
      <BackButton />
      {isAdmin && (
        <Link to="/admin" className="mb-4 flex items-center gap-3 rounded-2xl bg-gradient-to-r from-orange-500 to-rose-500 p-4 text-white shadow-md shadow-orange-500/25">
          <LayoutDashboard className="h-6 w-6 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block font-display text-base font-bold">Admin Panel</span>
            <span className="block text-xs text-orange-100">অ্যাডমিন ড্যাশবোর্ড খুলুন</span>
          </span>
        </Link>
      )}

      {/* Welcome */}
      <div className="bg-gradient-primary rounded-xl p-4 sm:p-5 text-primary-foreground shadow-elevated flex items-center gap-3 mb-4">
        {profile?.avatar_url ? (
          <img
            src={profile.avatar_url}
            alt={name}
            className="w-14 h-14 rounded-full object-cover border-2 border-primary-foreground/40"
          />
        ) : (
          <div className="w-14 h-14 rounded-full bg-primary-foreground/20 flex items-center justify-center">
            <User className="w-6 h-6" />
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-display font-bold truncate">
            Welcome back, {name} 👋
          </h1>
          <p className="text-xs opacity-90">
            অ্যাকাউন্ট সক্রিয় {joined && `• যোগ দিয়েছেন ${joined}`}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {/* Top navigation chips — full width, no sidebar */}
        <div>
          <nav className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
            {SECTIONS.map((s) => {
              const active = section === s.id;
              return (
                <Link
                  key={s.id}
                  to={s.id ? `/dashboard/${s.id}` : "/dashboard"}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap border transition-colors ${
                    active
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-foreground border-border hover:border-primary"
                  }`}
                >
                  <s.icon className="w-4 h-4" /> {s.label}
                </Link>
              );
            })}
            <Link
              to="/my-account"
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap border border-border bg-card text-foreground hover:border-primary"
            >
              <User className="w-4 h-4" /> প্রোফাইল
            </Link>
            <Link
              to="/cart"
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap border border-border bg-card text-foreground hover:border-primary"
            >
              <ShoppingCart className="w-4 h-4" /> আমার কার্ট
            </Link>
            <button
              onClick={() => signOut()}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap border border-border bg-card text-destructive hover:border-destructive"
            >
              <LogOut className="w-4 h-4" /> লগআউট
            </button>
          </nav>
        </div>

        <section className="min-w-0">
          <Suspense
            fallback={
              <div className="flex justify-center py-12">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
              </div>
            }
          >
            {body}
          </Suspense>
        </section>
      </div>
    </div>
  );
}
