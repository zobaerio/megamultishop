import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  Loader2,
  MousePointerClick,
  Package,
  PackageCheck,
  ReceiptText,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
  UserPlus,
  Users,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { ORDER_STATUS_COLORS, ORDER_STATUS_LABELS } from "@/lib/orderStatus";

/**
 * Admin modernization Unit C — dashboard overview.
 *
 * All figures come from the `admin_dashboard_stats()` RPC (built by the
 * DB unit in parallel). The shop currently has 0 orders, so every
 * section renders honest zeros / empty states instead of placeholder
 * numbers. Nothing here invents data: if the RPC is missing or errors,
 * the tab shows an error card with a retry button.
 *
 * Tab ids passed to `onNavigate` (the layout unit owns the tab bar and
 * must recognise these): "orders", "customers", "products",
 * "inventory", "expenses".
 */

export interface DashboardOverviewProps {
  pendingResellerCount: number;
  onOpenResellers: () => void;
  onNavigate: (tab: string) => void;
}

interface SalesPoint {
  label: string;
  revenue: number;
  orders: number;
}

interface DashboardStats {
  totalRevenue: number;
  revenueToday: number;
  revenueMonth: number;
  totalOrders: number;
  pendingOrders: number;
  processingOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  totalCustomers: number;
  totalProducts: number;
  lowStockProducts: number;
  outOfStock: number;
  totalExpenses: number;
  expensesMonth: number;
  cogs: number;
  netProfit: number;
  salesDaily: SalesPoint[];
  salesWeekly: SalesPoint[];
  salesMonthly: SalesPoint[];
  salesYearly: SalesPoint[];
  ordersByStatus: { status: string; count: number }[];
  revenueVsExpensesMonthly: { label: string; revenue: number; expenses: number }[];
  bestSellers: { productName: string; quantity: number; revenue: number }[];
  recentOrders: {
    id: string;
    trackingId: string | null;
    fullName: string;
    phone: string;
    total: number;
    orderStatus: string;
    paymentStatus: string;
    createdAt: string;
  }[];
  recentActivities: {
    type: string;
    title: string;
    subtitle: string;
    createdAt: string;
  }[];
}

const PRIMARY = "#FF4B12";
const SECONDARY = "#F32D45";

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const str = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);

/** ৳ with lakh-style grouping off — matches the existing admin fmt. */
const fmtMoney = (n: number): string =>
  `${n < 0 ? "−" : ""}৳${Math.round(Math.abs(n)).toLocaleString("en-US")}`;

const fmtCount = (n: number): string => Math.round(n).toLocaleString("en-US");

const fmtAxisMoney = (n: number): string => {
  if (Math.abs(n) >= 100000) return `৳${(n / 100000).toFixed(n % 100000 === 0 ? 0 : 1)}L`;
  if (Math.abs(n) >= 1000) return `৳${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`;
  return `৳${n}`;
};

function fmtDateLabel(value: unknown): string {
  const s = str(value);
  if (!s) return "—";
  // "2026-12" (month bucket) or "2026" (year bucket)
  if (/^\d{4}$/.test(s)) return s;
  if (/^\d{4}-\d{2}$/.test(s)) {
    const d = new Date(`${s}-01T00:00:00`);
    return Number.isNaN(d.getTime())
      ? s
      : d.toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
  }
  const d = new Date(s.length <= 10 ? `${s}T00:00:00` : s);
  return Number.isNaN(d.getTime())
    ? s
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function fmtDateTime(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value || "—";
  return d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function normalizeStats(raw: any): DashboardStats {
  const sales = (rows: unknown, key: string): SalesPoint[] =>
    arr(rows).map((r) => ({
      label: fmtDateLabel(r?.[key]),
      revenue: num(r?.revenue),
      orders: num(r?.orders),
    }));
  return {
    totalRevenue: num(raw?.total_revenue),
    revenueToday: num(raw?.revenue_today),
    revenueMonth: num(raw?.revenue_month),
    totalOrders: num(raw?.total_orders),
    pendingOrders: num(raw?.pending_orders),
    processingOrders: num(raw?.processing_orders),
    completedOrders: num(raw?.completed_orders),
    cancelledOrders: num(raw?.cancelled_orders),
    totalCustomers: num(raw?.total_customers),
    totalProducts: num(raw?.total_products),
    lowStockProducts: num(raw?.low_stock_products),
    outOfStock: num(raw?.out_of_stock),
    totalExpenses: num(raw?.total_expenses),
    expensesMonth: num(raw?.expenses_month),
    cogs: num(raw?.cogs),
    netProfit: num(raw?.net_profit),
    salesDaily: sales(raw?.sales_daily, "date"),
    salesWeekly: sales(raw?.sales_weekly, "week_start"),
    salesMonthly: sales(raw?.sales_monthly, "month"),
    salesYearly: sales(raw?.sales_yearly, "year"),
    ordersByStatus: arr(raw?.orders_by_status).map((r) => ({
      status: str(r?.status) || "unknown",
      count: num(r?.count),
    })),
    revenueVsExpensesMonthly: arr(raw?.revenue_vs_expenses_monthly).map((r) => ({
      label: fmtDateLabel(r?.month),
      revenue: num(r?.revenue),
      expenses: num(r?.expenses),
    })),
    bestSellers: arr(raw?.best_sellers).map((r) => ({
      productName: str(r?.product_name) || "—",
      quantity: num(r?.quantity),
      revenue: num(r?.revenue),
    })),
    recentOrders: arr(raw?.recent_orders).map((r) => ({
      id: str(r?.id),
      trackingId: r?.tracking_id ? str(r.tracking_id) : null,
      fullName: str(r?.full_name) || "—",
      phone: str(r?.phone),
      total: num(r?.total),
      orderStatus: str(r?.order_status) || "pending",
      paymentStatus: str(r?.payment_status),
      createdAt: str(r?.created_at),
    })),
    recentActivities: arr(raw?.recent_activities).map((r) => ({
      type: str(r?.type) || "activity",
      title: str(r?.title) || "—",
      subtitle: str(r?.subtitle),
      createdAt: str(r?.created_at),
    })),
  };
}

const STATUS_CHART_COLORS: Record<string, string> = {
  pending: "#F59E0B",
  confirmed: PRIMARY,
  processing: "#0EA5E9",
  packed: "#38BDF8",
  shipped: "#8B5CF6",
  out_for_delivery: "#F97316",
  delivered: "#22C55E",
  completed: "#16A34A",
  cancelled: SECONDARY,
  returned: "#EF4444",
  refunded: "#DC2626",
};

const cardClass =
  "min-w-0 rounded-xl border border-neutral-200 bg-white shadow-sm";

function SectionCard({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`${cardClass} p-4 sm:p-5 ${className}`}>
      <div className="mb-3 flex flex-wrap items-start gap-2">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-bold text-neutral-900 sm:text-base">{title}</h3>
          {subtitle && <p className="text-[11px] text-neutral-500 sm:text-xs">{subtitle}</p>}
        </div>
        {action && <div className="ml-auto shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex min-h-[140px] flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-neutral-200 px-4 py-6 text-center">
      <Activity className="h-5 w-5 text-neutral-400" aria-hidden />
      <p className="text-sm text-neutral-500">{message}</p>
    </div>
  );
}

interface StatCardDef {
  label: string;
  value: string;
  sub?: string;
  icon: LucideIcon;
  /** hex accent for the icon chip */
  color: string;
  tab?: string;
  valueClassName?: string;
}

type RevenueRange = "daily" | "weekly" | "monthly" | "yearly";

const REVENUE_RANGES: { id: RevenueRange; label: string }[] = [
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "yearly", label: "Yearly" },
];

function activityIcon(type: string): LucideIcon {
  const t = type.toLowerCase();
  if (t.includes("order")) return ShoppingCart;
  if (t.includes("customer") || t.includes("user") || t.includes("signup") || t.includes("register"))
    return UserPlus;
  if (t.includes("expense")) return ReceiptText;
  if (t.includes("product") || t.includes("stock")) return Package;
  if (t.includes("payment") || t.includes("revenue")) return Banknote;
  return Activity;
}

export default function DashboardOverview({
  pendingResellerCount,
  onOpenResellers,
  onNavigate,
}: DashboardOverviewProps) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<RevenueRange>("daily");
  const [externalClicks, setExternalClicks] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: rpcError } = await (supabase as any).rpc("admin_dashboard_stats");
      if (rpcError) throw rpcError;
      if (!data) throw new Error("admin_dashboard_stats returned no data");
      setStats(normalizeStats(data));
      const { count } = await (supabase as any)
        .from("external_clicks")
        .select("*", { count: "exact", head: true });
      setExternalClicks(count ?? 0);
    } catch (e: any) {
      setStats(null);
      setError(e?.message || "ড্যাশবোর্ডের ডেটা লোড করা যায়নি");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const revenueSeries = useMemo<SalesPoint[]>(() => {
    if (!stats) return [];
    switch (range) {
      case "weekly":
        return stats.salesWeekly;
      case "monthly":
        return stats.salesMonthly;
      case "yearly":
        return stats.salesYearly;
      default:
        return stats.salesDaily;
    }
  }, [stats, range]);

  const revenueHasData = revenueSeries.some((p) => p.revenue !== 0 || p.orders !== 0);
  const donutData = useMemo(
    () =>
      (stats?.ordersByStatus ?? [])
        .filter((s) => s.count > 0)
        .map((s) => ({
          ...s,
          name: ORDER_STATUS_LABELS[s.status] || s.status,
          fill: STATUS_CHART_COLORS[s.status] || "#94A3B8",
        })),
    [stats],
  );
  const revExpHasData = (stats?.revenueVsExpensesMonthly ?? []).some(
    (m) => m.revenue !== 0 || m.expenses !== 0,
  );
  const bestSellerMax = Math.max(0, ...(stats?.bestSellers ?? []).map((b) => b.quantity));

  const statCards: StatCardDef[] = stats
    ? [
        {
          label: "Total Revenue",
          value: fmtMoney(stats.totalRevenue),
          sub: `আজ ${fmtMoney(stats.revenueToday)} · এই মাসে ${fmtMoney(stats.revenueMonth)}`,
          icon: Banknote,
          color: PRIMARY,
          tab: "orders",
        },
        {
          label: "Total Orders",
          value: fmtCount(stats.totalOrders),
          sub: "সব অর্ডার",
          icon: ShoppingCart,
          color: PRIMARY,
          tab: "orders",
        },
        {
          label: "Pending Orders",
          value: fmtCount(stats.pendingOrders),
          sub: "অপেক্ষমাণ",
          icon: Clock,
          color: "#F59E0B",
          tab: "orders",
        },
        {
          label: "Processing Orders",
          value: fmtCount(stats.processingOrders),
          sub: "প্রসেসিং চলছে",
          icon: Loader2,
          color: "#0EA5E9",
          tab: "orders",
        },
        {
          label: "Completed Orders",
          value: fmtCount(stats.completedOrders),
          sub: "সম্পন্ন / ডেলিভারড",
          icon: CheckCircle2,
          color: "#16A34A",
          tab: "orders",
        },
        {
          label: "Cancelled Orders",
          value: fmtCount(stats.cancelledOrders),
          sub: "বাতিল",
          icon: XCircle,
          color: SECONDARY,
          tab: "orders",
        },
        {
          label: "Total Customers",
          value: fmtCount(stats.totalCustomers),
          sub: "রেজিস্টার্ড কাস্টমার",
          icon: Users,
          color: "#8B5CF6",
          tab: "customers",
        },
        {
          label: "Total Products",
          value: fmtCount(stats.totalProducts),
          sub: `স্টক শেষ (Out of stock): ${fmtCount(stats.outOfStock)}টি`,
          icon: Package,
          color: PRIMARY,
          tab: "products",
        },
        {
          label: "Low Stock",
          value: fmtCount(stats.lowStockProducts),
          sub: "স্টক ≤ ৫টি আছে এমন প্রোডাক্ট",
          icon: AlertTriangle,
          color: "#F59E0B",
          tab: "inventory",
        },
        {
          label: "Total Expenses",
          value: fmtMoney(stats.totalExpenses),
          sub: `এই মাসে ${fmtMoney(stats.expensesMonth)}`,
          icon: ReceiptText,
          color: SECONDARY,
          tab: "expenses",
        },
        {
          label: "Net Profit",
          value: fmtMoney(stats.netProfit),
          sub: `Revenue − পণ্যের খরচ (${fmtMoney(stats.cogs)}) − Expenses`,
          icon: TrendingUp,
          color: stats.netProfit < 0 ? SECONDARY : "#16A34A",
          tab: "expenses",
          valueClassName: stats.netProfit < 0 ? "text-[#F32D45]" : undefined,
        },
        {
          label: "External Clicks",
          value: externalClicks === null ? "—" : fmtCount(externalClicks),
          sub: "বাইরের লিংক থেকে ক্লিক",
          icon: MousePointerClick,
          color: PRIMARY,
          tab: "analytics",
        },
      ]
    : [];

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      {/* Pending reseller applications surface on the FIRST admin
          screen — preserved verbatim from the old DashboardTab (the
          Resellers tab can sit off-screen on phones; owner could not
          find the application 2026-12-14). Shown even while the stats
          RPC loads or fails. */}
      {pendingResellerCount > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3">
          <p className="text-sm font-bold text-destructive">
            ⚠️ {pendingResellerCount.toLocaleString("bn-BD")}টি রিসেলার আবেদন অনুমোদনের অপেক্ষায় আছে
          </p>
          <button
            onClick={onOpenResellers}
            className="ml-auto rounded-lg bg-destructive px-3 py-1.5 text-xs font-bold text-destructive-foreground transition-opacity hover:opacity-85"
          >
            আবেদন দেখুন
          </button>
        </div>
      )}

      {loading && (
        <div className="space-y-3 sm:space-y-4" aria-label="ড্যাশবোর্ড লোড হচ্ছে">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-xl" />
            ))}
          </div>
          <div className="grid gap-3 sm:gap-4 lg:grid-cols-3">
            <Skeleton className="h-72 rounded-xl lg:col-span-2" />
            <Skeleton className="h-72 rounded-xl" />
          </div>
          <Skeleton className="h-64 rounded-xl" />
        </div>
      )}

      {!loading && error && (
        <div className={`${cardClass} flex flex-col items-center gap-2 px-4 py-10 text-center`}>
          <AlertTriangle className="h-6 w-6 text-[#F32D45]" aria-hidden />
          <p className="text-sm font-semibold text-neutral-900">ড্যাশবোর্ডের ডেটা লোড করা যায়নি</p>
          <p className="max-w-md break-words text-xs text-neutral-500">{error}</p>
          <button
            onClick={load}
            className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-[#FF4B12] px-3.5 py-2 text-xs font-bold text-white transition-opacity hover:opacity-85"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden /> আবার চেষ্টা করুন (Retry)
          </button>
        </div>
      )}

      {!loading && !error && stats && (
        <>
          {/* ── 11 stat cards ── */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
            {statCards.map((s) => {
              const Icon = s.icon;
              const inner = (
                <>
                  <span
                    className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-lg"
                    style={{ backgroundColor: `${s.color}1A`, color: s.color }}
                  >
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <p
                    className={`break-words text-lg font-bold leading-tight text-neutral-900 sm:text-2xl ${
                      s.valueClassName ?? ""
                    }`}
                  >
                    {s.value}
                  </p>
                  <p className="text-xs font-medium text-neutral-500 sm:text-sm">{s.label}</p>
                  {s.sub && (
                    <p className="mt-0.5 break-words text-[11px] leading-snug text-neutral-500">
                      {s.sub}
                    </p>
                  )}
                </>
              );
              return s.tab ? (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => onNavigate(s.tab as string)}
                  className={`${cardClass} p-4 text-left transition-shadow hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#FF4B12]/50 sm:p-5`}
                >
                  {inner}
                </button>
              ) : (
                <div key={s.label} className={`${cardClass} p-4 sm:p-5`}>
                  {inner}
                </div>
              );
            })}
          </div>

          {/* ── Revenue overview + order statistics ── */}
          <div className="grid gap-3 sm:gap-4 lg:grid-cols-3">
            <SectionCard
              title="Revenue Overview"
              subtitle="বিক্রির ধারা (Revenue)"
              className="lg:col-span-2"
              action={
                <div
                  className="flex rounded-lg border border-neutral-200 bg-neutral-100 p-0.5"
                  role="tablist"
                  aria-label="Revenue range"
                >
                  {REVENUE_RANGES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      role="tab"
                      aria-selected={range === r.id}
                      onClick={() => setRange(r.id)}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors sm:px-2.5 sm:text-xs ${
                        range === r.id
                          ? "bg-[#FF4B12] text-white"
                          : "text-neutral-500 hover:text-neutral-900"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              }
            >
              {revenueHasData ? (
                <div className="h-60 w-full min-w-0 sm:h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={revenueSeries} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                      <defs>
                        <linearGradient id="mmsRevenueFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={PRIMARY} stopOpacity={0.35} />
                          <stop offset="100%" stopColor={SECONDARY} stopOpacity={0.04} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: "#6B7280" }}
                        tickLine={false}
                        axisLine={false}
                        minTickGap={24}
                      />
                      <YAxis
                        tickFormatter={fmtAxisMoney}
                        tick={{ fontSize: 11, fill: "#6B7280" }}
                        tickLine={false}
                        axisLine={false}
                        width={52}
                      />
                      <Tooltip
                        formatter={(value: any, name: any) =>
                          name === "revenue"
                            ? [fmtMoney(num(value)), "Revenue"]
                            : [`${fmtCount(num(value))}টি`, "Orders"]
                        }
                        labelFormatter={(label: any) => str(label)}
                      />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke={PRIMARY}
                        strokeWidth={2}
                        fill="url(#mmsRevenueFill)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState message="এখনো কোনো বিক্রি নেই — প্রথম অর্ডার এলেই এখানে Revenue গ্রাফ দেখা যাবে।" />
              )}
            </SectionCard>

            <SectionCard title="Order Statistics" subtitle="স্ট্যাটাস অনুযায়ী অর্ডার">
              {donutData.length > 0 ? (
                <>
                  <div className="relative h-48 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Tooltip
                          formatter={(value: any, name: any) => [
                            `${fmtCount(num(value))}টি অর্ডার`,
                            str(name),
                          ]}
                        />
                        <Pie
                          data={donutData}
                          dataKey="count"
                          nameKey="name"
                          innerRadius="62%"
                          outerRadius="92%"
                          paddingAngle={2}
                          strokeWidth={0}
                        >
                          {donutData.map((d) => (
                            <Cell key={d.status} fill={d.fill} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <p className="text-xl font-bold leading-none text-neutral-900">
                        {fmtCount(stats.totalOrders)}
                      </p>
                      <p className="text-[11px] text-neutral-500">মোট অর্ডার</p>
                    </div>
                  </div>
                  <ul className="mt-2 space-y-1.5">
                    {donutData.map((d) => (
                      <li key={d.status} className="flex items-center gap-2 text-xs sm:text-sm">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: d.fill }}
                          aria-hidden
                        />
                        <span className="min-w-0 flex-1 truncate text-neutral-900">{d.name}</span>
                        <span className="font-semibold text-neutral-900">{fmtCount(d.count)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <EmptyState message="এখনো কোনো অর্ডার নেই — অর্ডার এলে স্ট্যাটাসের হিসাব এখানে দেখা যাবে।" />
              )}
            </SectionCard>
          </div>

          {/* ── Revenue vs expenses + best sellers ── */}
          <div className="grid gap-3 sm:gap-4 lg:grid-cols-3">
            <SectionCard
              title="Revenue vs Expenses"
              subtitle="মাস অনুযায়ী আয় ও খরচ"
              className="lg:col-span-2"
            >
              {revExpHasData ? (
                <div className="h-60 w-full min-w-0 sm:h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={stats.revenueVsExpensesMonthly}
                      margin={{ top: 4, right: 8, bottom: 0, left: 0 }}
                      barGap={2}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: "#6B7280" }}
                        tickLine={false}
                        axisLine={false}
                        minTickGap={16}
                      />
                      <YAxis
                        tickFormatter={fmtAxisMoney}
                        tick={{ fontSize: 11, fill: "#6B7280" }}
                        tickLine={false}
                        axisLine={false}
                        width={52}
                      />
                      <Tooltip
                        formatter={(value: any, name: any) => [
                          fmtMoney(num(value)),
                          name === "revenue" ? "Revenue" : "Expenses",
                        ]}
                      />
                      <Bar dataKey="revenue" fill={PRIMARY} radius={[4, 4, 0, 0]} maxBarSize={22} />
                      <Bar dataKey="expenses" fill={SECONDARY} radius={[4, 4, 0, 0]} maxBarSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState message="এখনো Revenue বা Expenses-এর কোনো হিসাব নেই।" />
              )}
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-neutral-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: PRIMARY }} aria-hidden />
                  Revenue
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: SECONDARY }} aria-hidden />
                  Expenses
                </span>
              </div>
            </SectionCard>

            <SectionCard title="Best-Selling Products" subtitle="সবচেয়ে বেশি বিক্রিত পণ্য">
              {stats.bestSellers.length > 0 ? (
                <ol className="space-y-3">
                  {stats.bestSellers.slice(0, 8).map((b, i) => (
                    <li key={`${b.productName}-${i}`} className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="w-5 shrink-0 text-xs font-bold text-[#FF4B12]">{i + 1}.</span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-neutral-900">
                          {b.productName}
                        </span>
                        <span className="shrink-0 text-xs font-semibold text-neutral-900">
                          {fmtCount(b.quantity)}টি
                        </span>
                      </div>
                      <div className="ml-7 mt-1 flex items-center gap-2">
                        <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-neutral-100">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${bestSellerMax > 0 ? Math.max(4, (b.quantity / bestSellerMax) * 100) : 0}%`,
                              background: `linear-gradient(90deg, ${PRIMARY}, ${SECONDARY})`,
                            }}
                          />
                        </div>
                        <span className="shrink-0 text-[11px] text-neutral-500">
                          {fmtMoney(b.revenue)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <EmptyState message="এখনো কোনো পণ্য বিক্রি হয়নি।" />
              )}
            </SectionCard>
          </div>

          {/* ── Recent orders + recent activities ── */}
          <div className="grid gap-3 sm:gap-4 lg:grid-cols-3">
            <SectionCard
              title="Recent Orders"
              subtitle="সাম্প্রতিক অর্ডার"
              className="lg:col-span-2"
              action={
                <button
                  type="button"
                  onClick={() => onNavigate("orders")}
                  className="text-xs font-semibold text-[#FF4B12] hover:underline"
                >
                  সব অর্ডার দেখুন
                </button>
              }
            >
              {stats.recentOrders.length === 0 ? (
                <EmptyState message="এখনো কোনো অর্ডার আসেনি।" />
              ) : (
                <>
                  {/* Desktop table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[560px] text-sm">
                      <thead>
                        <tr className="border-b border-neutral-200 text-left text-[11px] uppercase tracking-wide text-neutral-500">
                          <th className="py-2 pr-3 font-semibold">Order</th>
                          <th className="py-2 pr-3 font-semibold">Customer</th>
                          <th className="py-2 pr-3 font-semibold">Total</th>
                          <th className="py-2 pr-3 font-semibold">Status</th>
                          <th className="py-2 font-semibold">Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.recentOrders.map((o) => (
                          <tr key={o.id || o.trackingId} className="border-b border-neutral-200/70 last:border-0">
                            <td className="max-w-[140px] truncate py-2.5 pr-3 font-medium text-neutral-900">
                              {o.trackingId || o.id.slice(0, 8) || "—"}
                            </td>
                            <td className="max-w-[180px] py-2.5 pr-3">
                              <span className="block truncate text-neutral-900">{o.fullName}</span>
                              {o.phone && (
                                <span className="block truncate text-[11px] text-neutral-500">{o.phone}</span>
                              )}
                            </td>
                            <td className="whitespace-nowrap py-2.5 pr-3 font-semibold text-neutral-900">
                              {fmtMoney(o.total)}
                            </td>
                            <td className="py-2.5 pr-3">
                              <span
                                className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  ORDER_STATUS_COLORS[o.orderStatus] || "bg-neutral-100 text-neutral-500"
                                }`}
                              >
                                {ORDER_STATUS_LABELS[o.orderStatus] || o.orderStatus}
                              </span>
                              {o.paymentStatus && (
                                <span className="mt-0.5 block text-[11px] capitalize text-neutral-500">
                                  {o.paymentStatus}
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap py-2.5 text-xs text-neutral-500">
                              {fmtDateTime(o.createdAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {/* Mobile stacked rows — no horizontal overflow */}
                  <ul className="divide-y divide-neutral-200/70 md:hidden">
                    {stats.recentOrders.map((o) => (
                      <li key={o.id || o.trackingId} className="min-w-0 py-2.5">
                        <div className="flex items-baseline gap-2">
                          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-neutral-900">
                            {o.fullName}
                          </span>
                          <span className="shrink-0 text-sm font-bold text-neutral-900">
                            {fmtMoney(o.total)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-neutral-500">
                          <span className="max-w-full truncate">{o.trackingId || o.id.slice(0, 8)}</span>
                          {o.phone && <span>{o.phone}</span>}
                          <span>{fmtDateTime(o.createdAt)}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 font-semibold ${
                              ORDER_STATUS_COLORS[o.orderStatus] || "bg-neutral-100 text-neutral-500"
                            }`}
                          >
                            {ORDER_STATUS_LABELS[o.orderStatus] || o.orderStatus}
                          </span>
                          {o.paymentStatus && <span className="capitalize">{o.paymentStatus}</span>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </SectionCard>

            <SectionCard title="Recent Customer Activities" subtitle="সাম্প্রতিক কার্যক্রম">
              {stats.recentActivities.length === 0 ? (
                <EmptyState message="এখনো কোনো কার্যক্রম নেই।" />
              ) : (
                <ul className="space-y-3">
                  {stats.recentActivities.slice(0, 10).map((a, i) => {
                    const Icon = activityIcon(a.type);
                    return (
                      <li key={`${a.createdAt}-${i}`} className="flex min-w-0 gap-2.5">
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FF4B12]/10 text-[#FF4B12]">
                          <Icon className="h-4 w-4" aria-hidden />
                        </span>
                        <div className="min-w-0">
                          <p className="break-words text-sm font-medium leading-snug text-neutral-900">
                            {a.title}
                          </p>
                          {a.subtitle && (
                            <p className="break-words text-xs leading-snug text-neutral-500">
                              {a.subtitle}
                            </p>
                          )}
                          <p className="text-[11px] text-neutral-500">{fmtDateTime(a.createdAt)}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </SectionCard>
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-neutral-500">
            <PackageCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
            Net Profit = Revenue − পণ্যের খরচ (COGS {fmtMoney(stats.cogs)}) − মোট Expenses (
            {fmtMoney(stats.totalExpenses)})। সব হিসাব লাইভ ডেটাবেস থেকে আসছে।
          </p>
        </>
      )}
    </div>
  );
}
