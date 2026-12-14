import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import {
  Package,
  Truck,
  CheckCircle2,
  Heart,
  Wallet,
  Coins,
  Loader2,
  MapPin,
  User,
  Search,
  ShoppingBag,
  Store,
  LayoutDashboard,
  ChevronRight,
  PackageSearch,
} from "lucide-react";
import { fetchLoyaltyBalance, fetchLoyaltyConfig } from "@/lib/marketing";
import { ORDER_STATUS_COLORS, ORDER_STATUS_LABELS } from "@/lib/orderStatus";

interface Stats {
  total: number;
  pending: number;
  delivered: number;
  wishlist: number;
  spent: number;
}

interface RecentOrder {
  id: string;
  tracking_id: string | null;
  created_at: string;
  total: number;
  order_status: string;
  thumb: string | null;
  itemName: string | null;
}

export default function DashboardOverview({
  userId,
  isAdmin = false,
  isReseller = false,
}: {
  userId: string;
  isAdmin?: boolean;
  isReseller?: boolean;
}) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recent, setRecent] = useState<RecentOrder[]>([]);
  const [loyalty, setLoyalty] = useState<number | null>(null);
  const [loyaltyOn, setLoyaltyOn] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const [orders, wishlist, cfg] = await Promise.all([
        supabase
          .from("orders")
          .select("id, tracking_id, created_at, order_status, total")
          .eq("user_id", userId)
          .order("created_at", { ascending: false }),
        supabase.from("wishlists").select("id", { count: "exact", head: true }).eq("user_id", userId),
        fetchLoyaltyConfig(),
      ]);
      if (!active) return;
      const rows = orders.data ?? [];
      setStats({
        total: rows.length,
        pending: rows.filter(
          (o: any) => !["delivered", "completed", "cancelled", "returned", "refunded"].includes(o.order_status)
        ).length,
        delivered: rows.filter((o: any) => ["delivered", "completed"].includes(o.order_status)).length,
        wishlist: wishlist.count ?? 0,
        spent: rows
          .filter((o: any) => !["cancelled", "returned", "refunded"].includes(o.order_status))
          .reduce((sum: number, o: any) => sum + Number(o.total || 0), 0),
      });

      const top = rows.slice(0, 5);
      let thumbs: Record<string, { img: string | null; name: string | null }> = {};
      if (top.length) {
        const { data: items } = await supabase
          .from("order_items")
          .select("order_id, product_name, selected_image")
          .in("order_id", top.map((o: any) => o.id));
        (items ?? []).forEach((it: any) => {
          if (!thumbs[it.order_id]) {
            thumbs[it.order_id] = { img: it.selected_image || null, name: it.product_name || null };
          } else if (!thumbs[it.order_id].img && it.selected_image) {
            thumbs[it.order_id].img = it.selected_image;
          }
        });
      }
      if (!active) return;
      setRecent(
        top.map((o: any) => ({
          ...o,
          thumb: thumbs[o.id]?.img ?? null,
          itemName: thumbs[o.id]?.name ?? null,
        }))
      );

      if (cfg.enabled) {
        setLoyaltyOn(true);
        const bal = await fetchLoyaltyBalance(userId);
        if (active) setLoyalty(bal);
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  if (!stats) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  const cards = [
    { label: "মোট অর্ডার", value: stats.total.toLocaleString("en-US"), icon: Package, chip: "from-orange-500 to-rose-500", to: "/dashboard/orders" },
    { label: "চলমান অর্ডার", value: stats.pending.toLocaleString("en-US"), icon: Truck, chip: "from-sky-500 to-blue-600", to: "/dashboard/orders" },
    { label: "ডেলিভারি হয়েছে", value: stats.delivered.toLocaleString("en-US"), icon: CheckCircle2, chip: "from-teal-500 to-emerald-600", to: "/dashboard/orders" },
    { label: "উইশলিস্ট", value: stats.wishlist.toLocaleString("en-US"), icon: Heart, chip: "from-rose-500 to-pink-600", to: "/dashboard/wishlist" },
    { label: "মোট খরচ", value: `৳${stats.spent.toLocaleString("en-US")}`, icon: Wallet, chip: "from-emerald-500 to-green-600", to: "/dashboard/orders" },
    ...(loyaltyOn
      ? [
          {
            label: "লয়্যালটি পয়েন্ট",
            value: loyalty === null ? "—" : loyalty.toLocaleString("en-US"),
            icon: Coins,
            chip: "from-amber-500 to-yellow-600",
            to: "/my-account",
          },
        ]
      : []),
  ];

  const quick = [
    { label: "আমার অর্ডার", desc: "অর্ডারের অবস্থা দেখুন", icon: Package, chip: "from-orange-500 to-rose-500", to: "/dashboard/orders" },
    { label: "উইশলিস্ট", desc: "পছন্দের প্রোডাক্ট", icon: Heart, chip: "from-rose-500 to-pink-600", to: "/dashboard/wishlist" },
    { label: "সেভড অ্যাড্রেস", desc: "ডেলিভারি ঠিকানা", icon: MapPin, chip: "from-sky-500 to-blue-600", to: "/dashboard/addresses" },
    { label: "প্রোফাইল সেটিংস", desc: "নাম, ছবি, পাসওয়ার্ড", icon: User, chip: "from-violet-500 to-purple-600", to: "/my-account" },
    { label: "অর্ডার ট্র্যাক করুন", desc: "ট্র্যাকিং আইডি দিয়ে খুঁজুন", icon: Search, chip: "from-teal-500 to-emerald-600", to: "/track-order" },
    { label: "নতুন কিছু কিনুন", desc: "সব প্রোডাক্ট দেখুন", icon: ShoppingBag, chip: "from-amber-500 to-orange-600", to: "/products" },
    ...(isReseller
      ? [{ label: "রিসেলার ড্যাশবোর্ড", desc: "শপ ও আয় ব্যবস্থাপনা", icon: Store, chip: "from-fuchsia-500 to-purple-600", to: "/dashboard/reseller" }]
      : []),
    ...(isAdmin
      ? [{ label: "Admin Panel", desc: "অ্যাডমিন ড্যাশবোর্ড খুলুন", icon: LayoutDashboard, chip: "from-slate-700 to-slate-900", to: "/admin" }]
      : []),
  ];

  return (
    <div className="space-y-4">
      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {cards.map((c, i) => (
          <Link
            key={c.label}
            to={c.to}
            className="mms-account-card mms-stat-card mms-rise rounded-3xl bg-white p-4"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <span
              className={`mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br ${c.chip} text-white shadow-md`}
            >
              <c.icon className="h-5 w-5" />
            </span>
            <p className="truncate font-display text-2xl font-bold text-foreground">{c.value}</p>
            <p className="mt-0.5 text-xs font-medium text-muted-foreground">{c.label}</p>
          </Link>
        ))}
      </div>

      {/* Recent orders */}
      <div className="mms-account-card mms-rise rounded-3xl bg-white p-4 sm:p-5" style={{ animationDelay: "180ms" }}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold text-foreground">সাম্প্রতিক অর্ডার</h2>
          {recent.length > 0 && (
            <Link
              to="/dashboard/orders"
              className="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold text-[#ff4b12] hover:underline"
            >
              সব দেখুন <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
        {recent.length === 0 ? (
          <div className="py-8 text-center">
            <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-100 to-rose-100 text-[#ff4b12]">
              <PackageSearch className="h-7 w-7" />
            </span>
            <p className="font-medium text-foreground">এখনো কোনো অর্ডার নেই</p>
            <p className="mt-1 text-sm text-muted-foreground">অর্ডার করলে এখানে দেখতে পাবেন</p>
            <Link
              to="/products"
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-500/35 transition hover:brightness-105"
            >
              <ShoppingBag className="h-4 w-4" /> কেনাকাটা শুরু করুন
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-orange-50">
            {recent.map((o) => (
              <li key={o.id} className="flex items-center gap-3 py-3 first:pt-1 last:pb-1">
                {o.thumb ? (
                  <img
                    src={o.thumb}
                    alt=""
                    loading="lazy"
                    className="h-12 w-12 shrink-0 rounded-2xl border border-orange-100 object-cover"
                  />
                ) : (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-100 to-rose-100 text-[#ff4b12]">
                    <Package className="h-5 w-5" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-sm font-semibold text-foreground">
                    {o.tracking_id || o.id.slice(0, 8)}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {o.itemName ? `${o.itemName} • ` : ""}
                    {new Date(o.created_at).toLocaleDateString("en-GB")}
                  </p>
                  <span
                    className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      ORDER_STATUS_COLORS[o.order_status] || "bg-muted text-muted-foreground"
                    }`}
                  >
                    {ORDER_STATUS_LABELS[o.order_status] || o.order_status}
                  </span>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-display text-sm font-bold text-foreground">
                    ৳{Number(o.total).toLocaleString("en-US")}
                  </p>
                  <Link
                    to="/dashboard/orders"
                    className="mt-1 inline-block rounded-full bg-orange-50 px-3 py-1 text-[11px] font-bold text-[#ff4b12] transition hover:bg-orange-100"
                  >
                    ট্র্যাক / দেখুন
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Quick actions */}
      <div className="mms-rise" style={{ animationDelay: "240ms" }}>
        <h2 className="mb-3 font-display text-base font-bold text-foreground">দ্রুত অ্যাকশন</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {quick.map((q) => (
            <Link
              key={q.label}
              to={q.to}
              className="mms-account-card mms-stat-card group rounded-3xl bg-white p-4"
            >
              <span
                className={`mb-2.5 flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br ${q.chip} text-white shadow-md`}
              >
                <q.icon className="h-5 w-5" />
              </span>
              <p className="text-sm font-bold text-foreground group-hover:text-[#ff4b12]">{q.label}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{q.desc}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
