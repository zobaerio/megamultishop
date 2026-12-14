import { useEffect, useRef, useState } from "react";
import { Loader2, Package, Search, ShoppingCart, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { AdminTab } from "./adminNav";

interface SearchResults {
  products: { id: string; name: string; price: number | null; stock: number | null }[];
  orders: { id: string; tracking_id: string | null; full_name: string; phone: string; total: number | null }[];
  customers: { user_id: string; full_name: string | null; phone: string | null }[];
}

const EMPTY: SearchResults = { products: [], orders: [], customers: [] };

/** Escape PostgREST `or()` syntax + LIKE wildcards in user input. */
function sanitize(raw: string): string {
  return raw.replace(/[%_,()\\"]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Admin global search: products by name, orders by tracking id / phone,
 * customers (profiles) by name / phone — 5 each, debounced, real rows
 * only. Selecting a result jumps to the relevant admin tab.
 */
export default function GlobalSearch({
  onNavigate,
  autoFocus = false,
}: {
  onNavigate: (tab: AdminTab) => void;
  autoFocus?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResults>(EMPTY);
  const [searched, setSearched] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    const q = sanitize(query);
    if (q.length < 2) {
      setResults(EMPTY);
      setSearched(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    const seq = ++seqRef.current;
    const timer = setTimeout(async () => {
      const pattern = `%${q}%`;
      const [products, orders, customers] = await Promise.all([
        supabase
          .from("products")
          .select("id, name, price, stock")
          .ilike("name", pattern)
          .limit(5),
        supabase
          .from("orders")
          .select("id, tracking_id, full_name, phone, total")
          .or(`tracking_id.ilike.${pattern},phone.ilike.${pattern}`)
          .order("created_at", { ascending: false })
          .limit(5),
        supabase
          .from("profiles")
          .select("user_id, full_name, phone")
          .or(`full_name.ilike.${pattern},phone.ilike.${pattern}`)
          .limit(5),
      ]);
      if (seq !== seqRef.current) return; // a newer keystroke won
      setResults({
        products: (products.data as SearchResults["products"]) ?? [],
        orders: (orders.data as SearchResults["orders"]) ?? [],
        customers: (customers.data as SearchResults["customers"]) ?? [],
      });
      setSearched(true);
      setLoading(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const go = (tab: AdminTab) => {
    setOpen(false);
    setQuery("");
    onNavigate(tab);
  };

  const total =
    results.products.length + results.orders.length + results.customers.length;
  const showDropdown = open && sanitize(query).length >= 2;

  const rowClass =
    "flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-orange-50";

  return (
    <div ref={rootRef} className="relative w-full min-w-0">
      <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#FF4B12]" />
      <input
        value={query}
        autoFocus={autoFocus}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
        placeholder="Search products, orders, customers…"
        aria-label="Search products, orders and customers"
        className="h-11 w-full rounded-full border border-orange-100 bg-white/90 pl-11 pr-10 text-sm text-neutral-900 shadow-md shadow-orange-900/5 outline-none transition-all placeholder:text-neutral-400 focus:border-[#FF4B12] focus:bg-white focus:shadow-lg focus:shadow-orange-500/15 focus:ring-4 focus:ring-[#FF4B12]/15"
      />
      {loading && (
        <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-neutral-400" />
      )}

      {showDropdown && (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border border-orange-100 bg-white py-2 shadow-2xl shadow-orange-900/20">
          {loading && total === 0 ? (
            <p className="px-4 py-3 text-sm text-neutral-500">Searching…</p>
          ) : searched && total === 0 ? (
            <p className="px-4 py-3 text-sm text-neutral-500">
              No matches for “{query.trim()}”.
            </p>
          ) : (
            <>
              {results.products.length > 0 && (
                <div>
                  <p className="px-4 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-400">
                    Products
                  </p>
                  {results.products.map((p) => (
                    <button key={p.id} type="button" onClick={() => go("products")} className={rowClass}>
                      <Package className="h-4 w-4 shrink-0 text-[#FF4B12]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-neutral-900">{p.name}</span>
                        <span className="block text-xs text-neutral-500">
                          ৳{Number(p.price ?? 0).toLocaleString("en-US")}
                          {p.stock != null ? ` · Stock ${p.stock}` : ""}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {results.orders.length > 0 && (
                <div>
                  <p className="px-4 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-400">
                    Orders
                  </p>
                  {results.orders.map((o) => (
                    <button key={o.id} type="button" onClick={() => go("orders")} className={rowClass}>
                      <ShoppingCart className="h-4 w-4 shrink-0 text-[#FF4B12]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-neutral-900">
                          {o.tracking_id || o.id.slice(0, 8)} · {o.full_name}
                        </span>
                        <span className="block text-xs text-neutral-500">
                          {o.phone} · ৳{Number(o.total ?? 0).toLocaleString("en-US")}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {results.customers.length > 0 && (
                <div>
                  <p className="px-4 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-400">
                    Customers
                  </p>
                  {results.customers.map((c) => (
                    <button key={c.user_id} type="button" onClick={() => go("customers")} className={rowClass}>
                      <Users className="h-4 w-4 shrink-0 text-[#FF4B12]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-neutral-900">
                          {c.full_name || "Unnamed customer"}
                        </span>
                        {c.phone && (
                          <span className="block text-xs text-neutral-500">{c.phone}</span>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
