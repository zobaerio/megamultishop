import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Info,
  RefreshCw,
  Search,
  ShoppingCart,
  Users,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Admin modernization Unit C — Customers (read-only).
 *
 * Registered customers come from `profiles`; per-customer order count /
 * total spent are aggregated client-side from `orders.user_id` for the
 * visible page only. Guest orders (user_id IS NULL) cannot be attached
 * to a profile, so they are reported separately in the note — never
 * silently merged into a customer. No edit/delete actions: there is no
 * honest admin write for profiles here.
 *
 * Definitions: order count and total spent exclude cancelled /
 * returned / refunded orders.
 */

interface Customer {
  userId: string;
  fullName: string | null;
  phone: string | null;
  district: string | null;
  division: string | null;
  joinedAt: string;
  orderCount: number;
  totalSpent: number;
}

const PAGE_SIZE = 50;
const EXCLUDED_STATUSES = new Set(["cancelled", "returned", "refunded"]);

const fmtMoney = (n: number): string =>
  `${n < 0 ? "−" : ""}৳${Math.round(Math.abs(n)).toLocaleString("en-US")}`;

function fmtDate(value: string): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? value || "—"
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Fetch every row of a query in 1000-row pages (PostgREST cap).
 * `makeQuery` must return a fresh query builder each call.
 */
async function fetchAllRows(makeQuery: () => any): Promise<any[]> {
  const rows: any[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await makeQuery().range(from, from + pageSize - 1);
    if (error) throw error;
    const batch = data || [];
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}

const cardClass = "min-w-0 rounded-xl border border-neutral-200 bg-white shadow-sm";

export default function CustomersTab() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [guestOrders, setGuestOrders] = useState<{ count: number; total: number } | null>(null);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Server-side search + pagination over profiles (50/page).
      let query = supabase
        .from("profiles")
        .select("user_id, full_name, phone, district, division, created_at", {
          count: "exact",
        })
        .order("created_at", { ascending: false });
      const q = search.trim();
      if (q) {
        // Strip PostgREST or() syntax characters from the search term.
        const safe = q.replace(/[%_,()\\]/g, " ").trim();
        if (safe) {
          query = query.or(`full_name.ilike.%${safe}%,phone.ilike.%${safe}%`);
        }
      }
      const from = (page - 1) * PAGE_SIZE;
      const { data: profiles, count, error: profileError } = await query.range(
        from,
        from + PAGE_SIZE - 1,
      );
      if (profileError) throw profileError;
      setTotalCount(count ?? 0);

      const rows = profiles || [];
      const ids = rows.map((p: any) => p.user_id).filter(Boolean);

      // Aggregate orders for just this page of customers.
      const agg = new Map<string, { count: number; spent: number }>();
      if (ids.length > 0) {
        const orderRows = await fetchAllRows(() =>
          supabase
            .from("orders")
            .select("user_id, total, order_status")
            .in("user_id", ids)
            .order("created_at", { ascending: true }),
        );
        for (const o of orderRows) {
          if (!o.user_id || EXCLUDED_STATUSES.has(String(o.order_status))) continue;
          const cur = agg.get(o.user_id) || { count: 0, spent: 0 };
          cur.count += 1;
          cur.spent += Number(o.total) || 0;
          agg.set(o.user_id, cur);
        }
      }

      setCustomers(
        rows.map((p: any) => ({
          userId: p.user_id,
          fullName: p.full_name ?? null,
          phone: p.phone ?? null,
          district: p.district ?? null,
          division: p.division ?? null,
          joinedAt: p.created_at,
          orderCount: agg.get(p.user_id)?.count ?? 0,
          totalSpent: agg.get(p.user_id)?.spent ?? 0,
        })),
      );

      // Guest orders (no account) — counted honestly, shown in the note.
      const guestRows = await fetchAllRows(() =>
        supabase
          .from("orders")
          .select("total, order_status")
          .is("user_id", null)
          .order("created_at", { ascending: true }),
      );
      let guestCount = 0;
      let guestTotal = 0;
      for (const o of guestRows) {
        if (EXCLUDED_STATUSES.has(String(o.order_status))) continue;
        guestCount += 1;
        guestTotal += Number(o.total) || 0;
      }
      setGuestOrders({ count: guestCount, total: guestTotal });
    } catch (e: any) {
      setCustomers([]);
      setError(e?.message || "কাস্টমার তালিকা লোড করা যায়নি");
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    load();
  }, [load]);

  // Debounce search; a new search always returns to page 1.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const summaryCards = [
    {
      label: "Total Customers",
      sub: search ? "খোঁজে পাওয়া কাস্টমার" : "রেজিস্টার্ড কাস্টমার",
      value: totalCount.toLocaleString("en-US"),
      icon: Users,
      color: "#FF4B12",
    },
    {
      label: "Guest Orders",
      sub: "অ্যাকাউন্ট ছাড়া অর্ডার",
      value: guestOrders ? guestOrders.count.toLocaleString("en-US") : "—",
      icon: ShoppingCart,
      color: "#F32D45",
    },
    {
      label: "Guest Order Value",
      sub: "গেস্ট অর্ডারের মোট মূল্য",
      value: guestOrders ? fmtMoney(guestOrders.total) : "—",
      icon: ShoppingCart,
      color: "#F32D45",
    },
  ];

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      {/* ── Summary ── */}
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3 sm:gap-4">
        {summaryCards.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className={`${cardClass} p-4 sm:p-5`}>
              <span
                className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-lg"
                style={{ backgroundColor: `${s.color}1A`, color: s.color }}
              >
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              {loading ? (
                <Skeleton className="h-7 w-20" />
              ) : (
                <p className="break-words text-lg font-bold leading-tight text-neutral-900 sm:text-2xl">
                  {s.value}
                </p>
              )}
              <p className="text-xs font-medium text-neutral-500 sm:text-sm">{s.label}</p>
              <p className="text-[11px] text-neutral-500">{s.sub}</p>
            </div>
          );
        })}
      </div>

      {/* ── Search ── */}
      <div className="relative min-w-0">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500"
          aria-hidden
        />
        <input
          className="w-full min-w-0 rounded-lg border border-neutral-200 bg-white py-2 pl-9 pr-3 text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-[#FF4B12]/50"
          placeholder="নাম বা মোবাইল নম্বর দিয়ে কাস্টমার খুঁজুন…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          aria-label="Search customers by name or phone"
        />
      </div>

      {/* ── List ── */}
      <section className={`${cardClass} p-4 sm:p-5`}>
        <div className="mb-3 flex flex-wrap items-baseline gap-2">
          <h3 className="font-display text-sm font-bold text-neutral-900 sm:text-base">
            কাস্টমার তালিকা (Customers)
          </h3>
          {!loading && !error && (
            <p className="text-[11px] text-neutral-500 sm:text-xs">
              {totalCount.toLocaleString("en-US")} জন কাস্টমার
              {totalPages > 1 ? ` · পেজ ${page} / ${totalPages}` : ""}
            </p>
          )}
        </div>

        {loading ? (
          <div className="space-y-2" aria-label="কাস্টমার লোড হচ্ছে">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-14 rounded-lg" />
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <AlertTriangle className="h-6 w-6 text-[#F32D45]" aria-hidden />
            <p className="text-sm font-semibold text-neutral-900">কাস্টমার তালিকা লোড করা যায়নি</p>
            <p className="max-w-md break-words text-xs text-neutral-500">{error}</p>
            <button
              onClick={load}
              className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-[#FF4B12] px-3.5 py-2 text-xs font-bold text-white transition-opacity hover:opacity-85"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> আবার চেষ্টা করুন (Retry)
            </button>
          </div>
        ) : customers.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 rounded-lg border border-dashed border-neutral-200 px-4 py-8 text-center">
            <Users className="h-5 w-5 text-neutral-400" aria-hidden />
            <p className="text-sm text-neutral-500">
              {search
                ? "এই নাম / নম্বরে কোনো কাস্টমার পাওয়া যায়নি।"
                : "এখনো কোনো রেজিস্টার্ড কাস্টমার নেই।"}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[680px] text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-left text-[11px] uppercase tracking-wide text-neutral-500">
                    <th className="py-2 pr-3 font-semibold">Customer</th>
                    <th className="py-2 pr-3 font-semibold">Phone</th>
                    <th className="py-2 pr-3 font-semibold">District</th>
                    <th className="py-2 pr-3 font-semibold">Joined</th>
                    <th className="py-2 pr-3 text-right font-semibold">Orders</th>
                    <th className="py-2 text-right font-semibold">Total Spent</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.userId} className="border-b border-neutral-200/70 last:border-0">
                      <td className="max-w-[220px] py-2.5 pr-3">
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FF4B12]/10 text-xs font-bold text-[#FF4B12]">
                            {(c.fullName || "?").trim().charAt(0).toUpperCase() || "?"}
                          </span>
                          <span className="min-w-0 truncate font-medium text-neutral-900">
                            {c.fullName || "নাম দেওয়া হয়নি"}
                          </span>
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-3 text-neutral-900">
                        {c.phone || "—"}
                      </td>
                      <td className="max-w-[160px] truncate py-2.5 pr-3 text-neutral-500">
                        {c.district || c.division || "—"}
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-3 text-xs text-neutral-500">
                        {fmtDate(c.joinedAt)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-neutral-900">
                        {c.orderCount.toLocaleString("en-US")}
                      </td>
                      <td className="whitespace-nowrap py-2.5 text-right font-bold text-neutral-900">
                        {fmtMoney(c.totalSpent)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked rows — no horizontal overflow */}
            <ul className="divide-y divide-neutral-200/70 md:hidden">
              {customers.map((c) => (
                <li key={c.userId} className="min-w-0 py-3">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FF4B12]/10 text-sm font-bold text-[#FF4B12]">
                      {(c.fullName || "?").trim().charAt(0).toUpperCase() || "?"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-neutral-900">
                        {c.fullName || "নাম দেওয়া হয়নি"}
                      </p>
                      <p className="truncate text-[11px] text-neutral-500">
                        {c.phone || "মোবাইল দেওয়া হয়নি"}
                        {c.district || c.division ? ` · ${c.district || c.division}` : ""}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-bold text-neutral-900">{fmtMoney(c.totalSpent)}</p>
                      <p className="text-[11px] text-neutral-500">
                        {c.orderCount.toLocaleString("en-US")}টি অর্ডার
                      </p>
                    </div>
                  </div>
                  <p className="ml-[46px] mt-0.5 text-[11px] text-neutral-500">
                    যোগ দিয়েছেন: {fmtDate(c.joinedAt)}
                  </p>
                </li>
              ))}
            </ul>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-semibold text-neutral-500 transition-colors hover:text-neutral-900 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden /> আগের পেজ
                </button>
                <span className="text-xs text-neutral-500">
                  পেজ {page} / {totalPages} · প্রতি পেজে {PAGE_SIZE} জন
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-semibold text-neutral-500 transition-colors hover:text-neutral-900 disabled:opacity-40"
                >
                  পরের পেজ <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                </button>
              </div>
            )}
          </>
        )}
      </section>

      <p className="flex items-start gap-1.5 text-[11px] leading-snug text-neutral-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          এই তালিকায় শুধু রেজিস্টার্ড কাস্টমার (profiles) দেখানো হয়। অ্যাকাউন্ট ছাড়া করা গেস্ট
          অর্ডার কোনো কাস্টমারের নামে যোগ হয় না — সেগুলোর হিসাব উপরের কার্ডে আলাদাভাবে দেওয়া আছে।
          Orders ও Total Spent-এর হিসাব থেকে বাতিল (cancelled), ফেরত (returned) ও রিফান্ড (refunded)
          অর্ডার বাদ দেওয়া হয়েছে। এই পেজটি read-only।
        </span>
      </p>
    </div>
  );
}
