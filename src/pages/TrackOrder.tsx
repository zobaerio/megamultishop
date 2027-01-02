import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import {
  Search,
  Package,
  PackageCheck,
  Truck,
  Navigation,
  CheckCircle,
  Clock,
  XCircle,
  Share2,
  User,
  MapPin,
  CreditCard,
  ShoppingBag,
  ExternalLink,
} from "lucide-react";
import BackButton from "@/components/ui/BackButton";
import InvoiceButton from "@/components/orders/InvoiceButton";
import DeliveryInfo from "@/components/orders/DeliveryInfo";
import { ORDER_STATUS_LABELS } from "@/lib/orderStatus";
import {
  MIN_SEARCH_CHARS,
  SUGGESTION_LIMIT,
  DEBOUNCE_MS,
  shouldQuery,
  isTrackingPattern as isTrackingPatternFn,
  mapSuggestions,
  type Suggestion as TOSuggestion,
} from "@/lib/trackOrderSearch";

const STATUS_STEPS = [
  { key: "pending", label: "Order Placed", icon: Clock },
  { key: "confirmed", label: "Confirmed", icon: CheckCircle },
  { key: "processing", label: "Processing", icon: Package },
  { key: "packed", label: "Packed", icon: PackageCheck },
  { key: "shipped", label: "Shipped", icon: Truck },
  { key: "out_for_delivery", label: "Out for Delivery", icon: Navigation },
  { key: "delivered", label: "Delivered", icon: Package },
];

type Suggestion = TOSuggestion;

type OrderItem = {
  id: string;
  product_id: string | null;
  product_name: string;
  selected_size: string | null;
  selected_image?: string | null;
  quantity: number;
  price: number;
  slug?: string | null;
};

export default function TrackOrder() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [showSuggest, setShowSuggest] = useState(false);
  const [order, setOrder] = useState<any>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const debounceRef = useRef<number | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const isTrackingPattern = isTrackingPatternFn;

  const fetchOrderItems = async (orderId: string) => {
    const { data: rows } = await supabase
      .from("order_items")
      .select("id, product_id, product_name, selected_size, selected_image, quantity, price")
      .eq("order_id", orderId);
    const list = (rows || []) as unknown as OrderItem[];
    const ids = list.map((r) => r.product_id).filter(Boolean) as string[];
    if (ids.length) {
      const { data: prods } = await supabase
        .from("products")
        .select("id, slug")
        .in("id", ids);
      const slugMap = new Map((prods || []).map((p: any) => [p.id, p.slug]));
      list.forEach((it) => {
        if (it.product_id) it.slug = slugMap.get(it.product_id) || null;
      });
    }
    setItems(list);
  };

  const runSearch = async (idRaw: string) => {
    const q = idRaw.trim().toUpperCase();
    if (!q) return;
    setLoading(true);
    setError("");
    setOrder(null);
    setItems([]);
    setShowSuggest(false);
    const { data, error: err } = await supabase.rpc("track_order" as any, { _tracking_id: q });
    if (err) setError("Something went wrong. Please try again.");
    else if (!data) setError("No order found with this tracking ID. Please check and try again.");
    else {
      const d = data as any;
      // Step 12: the track_order RPC predates the district / courier /
      // ETA columns, so fill any it did not return with a best-effort
      // direct read. Wrapped so a failure (columns missing, RLS)
      // changes nothing — the page renders exactly as before.
      if (d && d.id && (d.district === undefined || d.courier_name === undefined)) {
        try {
          const { data: extra } = await (supabase as any)
            .from("orders")
            .select("district, courier_name, courier_tracking_number, estimated_delivery_from, estimated_delivery_to")
            .eq("id", d.id)
            .maybeSingle();
          if (extra) {
            for (const k of Object.keys(extra)) {
              if (d[k] === undefined || d[k] === null) d[k] = extra[k];
            }
          }
        } catch { /* ignore — pre-migration */ }
      }
      setOrder(d);
      const list = (d.items || []) as OrderItem[];
      const ids = list.map((r) => r.product_id).filter(Boolean) as string[];
      if (ids.length) {
        const { data: prods } = await supabase.from("products").select("id, slug").in("id", ids);
        const slugMap = new Map((prods || []).map((p: any) => [p.id, p.slug]));
        list.forEach((it) => { if (it.product_id) it.slug = slugMap.get(it.product_id) || null; });
      }
      setItems(list);
    }
    setLoading(false);
  };

  // Autocomplete: debounce queries against orders + products
  useEffect(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    const term = query.trim();
    if (!shouldQuery(term)) {
      setSuggestions([]);
      return;
    }
    debounceRef.current = window.setTimeout(async () => {
      try {
        const isTid = isTrackingPattern(term);
        const ordersP = supabase
          .from("orders")
          .select("tracking_id, full_name, total")
          .ilike("tracking_id", `%${term}%`)
          .limit(SUGGESTION_LIMIT);
        const productsP = !isTid
          ? supabase
              .from("products")
              .select("name, slug")
              .ilike("name", `%${term}%`)
              .limit(SUGGESTION_LIMIT)
          : null;
        const results = await Promise.all([
          Promise.resolve(ordersP),
          productsP ? Promise.resolve(productsP) : Promise.resolve({ data: [] as any[] }),
        ]);
        const orderRows = (results[0]?.data || []) as any[];
        const productRows = (results[1]?.data || []) as any[];
        const out = mapSuggestions(orderRows, productRows, {
          includeProducts: !isTid,
        });
        setSuggestions(out);
        setShowSuggest(out.length > 0);
      } catch {
        /* ignore */
      }
    }, DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [query]);

  // Auto-search when ?tid= present
  useEffect(() => {
    const tid = searchParams.get("tid");
    if (tid) {
      setQuery(tid);
      runSearch(tid);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Click-away
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setShowSuggest(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const term = query.trim();
    if (!term) return;
    if (isTrackingPattern(term)) {
      setSearchParams({ tid: term.toUpperCase() });
      await runSearch(term);
    } else {
      // No tracking pattern → try first product suggestion or run as tracking anyway
      await runSearch(term);
    }
  };

  const pickSuggestion = (s: Suggestion) => {
    if (s.type === "order") {
      setQuery(s.value);
      setSearchParams({ tid: s.value });
      runSearch(s.value);
    } else if (s.type === "product" && s.slug) {
      window.location.href = `/product/${s.slug}`;
    }
  };

  const effectiveStatus = order?.order_status === "completed" ? "delivered" : order?.order_status;
  const currentStep = order ? STATUS_STEPS.findIndex((s) => s.key === effectiveStatus) : -1;
  const isCancelled = order?.order_status === "cancelled";
  const isReturned = order?.order_status === "returned";
  const isRefunded = order?.order_status === "refunded";
  const isTerminalBad = isCancelled || isReturned || isRefunded;

  const whatsappShareUrl = useMemo(() => {
    if (!order) return "";
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const lines: string[] = [];
    lines.push(`🛒 *Mega Multi Shop — Order Tracking*`);
    lines.push(`🔖 *Tracking ID:* ${order.tracking_id}`);
    lines.push(`👤 *Name:* ${order.full_name}`);
    lines.push(`📞 *Phone:* ${order.phone}`);
    lines.push(`📍 *Address:* ${order.address}, ${order.district || order.city}`);
    lines.push(`📦 *Status:* ${String(order.order_status).toUpperCase()}`);
    lines.push("");
    lines.push(`📦 *Items:*`);
    items.forEach((i) => {
      const size = i.selected_size ? ` (${i.selected_size})` : "";
      lines.push(`• ${i.product_name}${size} x${i.quantity} = ৳${i.price * i.quantity}`);
      if (i.slug) lines.push(`🔗 ${origin}/product/${i.slug}`);
    });
    lines.push("");
    lines.push(`💰 *Total:* ৳${order.total}`);
    lines.push(`🔎 Track: ${origin}/track-order?tid=${order.tracking_id}`);
    return `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
  }, [order, items]);

  return (
    <div className="container py-3 sm:py-3 max-w-3xl">
      <BackButton />
      <div className="text-center mb-3">
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-foreground mb-2">
          📦 Track Your Order
        </h1>
        <p className="text-muted-foreground text-sm">
          Tracking ID বা প্রডাক্টের নাম লিখে সার্চ করুন
        </p>
      </div>

      {/* Smart search with autocomplete */}
      <div ref={wrapRef} className="relative mb-3">
        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => suggestions.length && setShowSuggest(true)}
            placeholder="MMS-XXXXXXXX অথবা প্রডাক্ট নাম..."
            className="flex-1 px-4 py-3 rounded-lg border-2 border-primary/30 bg-background text-foreground focus:outline-none focus:border-primary text-sm"
            autoComplete="off"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-3 rounded-lg bg-gradient-primary text-primary-foreground font-medium text-sm hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            <Search className="w-5 h-5" />
          </button>
        </form>

        {showSuggest && suggestions.length > 0 && (
          <div className="absolute z-20 mt-1 w-full bg-card border border-border rounded-lg shadow-elevated overflow-hidden">
            {suggestions.map((s, idx) => (
              <button
                key={`${s.type}-${s.value}-${idx}`}
                type="button"
                onClick={() => pickSuggestion(s)}
                className="w-full text-left px-4 py-2.5 hover:bg-muted transition-colors flex items-center gap-3 border-b border-border last:border-0"
              >
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    s.type === "order"
                      ? "bg-primary/10 text-primary"
                      : "bg-secondary/10 text-secondary"
                  }`}
                >
                  {s.type === "order" ? "ORDER" : "PRODUCT"}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{s.label}</p>
                  {s.sub && <p className="text-xs text-muted-foreground truncate">{s.sub}</p>}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {loading && (
        <div className="text-center py-3 text-muted-foreground text-sm">Loading...</div>
      )}

      {error && !loading && (
        <div className="text-center py-3 text-muted-foreground">
          <XCircle className="w-12 h-12 mx-auto mb-3 text-destructive/50" />
          <p>{error}</p>
        </div>
      )}

      {order && (
        <div className="space-y-4">
          {/* Section 1: Order header + WhatsApp share */}
          <section className="bg-card border border-border rounded-xl p-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <p className="text-xs text-muted-foreground">Tracking ID</p>
                <p className="font-bold text-foreground font-mono text-lg">{order.tracking_id}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Placed on{" "}
                  {new Date(order.created_at).toLocaleDateString("en-BD", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <InvoiceButton order={order} items={items} label="Invoice / Print" />
                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-success text-success-foreground text-sm font-medium hover:opacity-90 transition-opacity"
                >
                  <Share2 className="w-4 h-4" /> Share on WhatsApp
                </a>
              </div>
            </div>
          </section>

          {/* Section 2: Status tracker */}
          <section className="bg-card border border-border rounded-xl p-4">
            <h2 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
              <Truck className="w-4 h-4 text-primary" /> Delivery Status
            </h2>
            {isTerminalBad ? (
              <div className="text-center py-4">
                <XCircle className="w-12 h-12 mx-auto mb-2 text-destructive" />
                <p className="font-bold text-destructive">
                  Order {ORDER_STATUS_LABELS[order.order_status] || order.order_status}
                </p>
                {isRefunded && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    আপনার টাকা ফেরত দেওয়া হয়েছে। কোনো সমস্যা থাকলে আমাদের সাথে যোগাযোগ করুন।
                  </p>
                )}
              </div>
            ) : (
              <div className="flex items-start justify-between relative">
                <div className="absolute top-5 left-8 right-8 h-0.5 bg-border" />
                <div
                  className="absolute top-5 left-8 h-0.5 bg-primary transition-all"
                  style={{ width: `${(Math.max(0, currentStep) / (STATUS_STEPS.length - 1)) * 100}%` }}
                />
                {STATUS_STEPS.map((step, i) => {
                  const isActive = i <= currentStep;
                  return (
                    <div key={step.key} className="flex flex-col items-center gap-1 z-10 flex-1">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          isActive
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        <step.icon className="w-5 h-5" />
                      </div>
                      <p
                        className={`text-[11px] font-medium text-center ${
                          isActive ? "text-primary" : "text-muted-foreground"
                        }`}
                      >
                        {step.label}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
            <DeliveryInfo order={order} className="mt-4" />
          </section>

          {/* Section 3: Customer details */}
          <section className="bg-card border border-border rounded-xl p-4">
            <h2 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
              <User className="w-4 h-4 text-primary" /> Customer Details
            </h2>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Name</p>
                <p className="font-medium text-foreground">{order.full_name}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Phone</p>
                <p className="font-medium text-foreground">{order.phone}</p>
              </div>
              <div className="col-span-2">
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> Address
                </p>
                <p className="font-medium text-foreground">
                  {order.address}, {order.district || order.city}
                </p>
              </div>
              {order.customer_notes && (
                <div className="col-span-2">
                  <p className="text-xs text-muted-foreground">Your Note</p>
                  <p className="font-medium text-foreground break-words">{order.customer_notes}</p>
                </div>
              )}
            </div>
          </section>

          {/* Section 4: Items with product links */}
          <section className="bg-card border border-border rounded-xl p-4">
            <h2 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-primary" /> Items ({items.length})
            </h2>
            <div className="divide-y divide-border">
              {items.length === 0 && (
                <p className="text-sm text-muted-foreground py-2">No items found.</p>
              )}
              {items.map((it) => (
                <div key={it.id} className="py-3 flex items-center justify-between gap-3">
                  {it.selected_image && (
                    <img
                      src={it.selected_image}
                      alt="Picked design"
                      className="w-11 h-11 rounded object-cover border border-border shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground truncate">
                      {it.product_name}
                      {it.selected_size ? (
                        <span className="text-muted-foreground"> ({it.selected_size})</span>
                      ) : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Qty {it.quantity} • ৳{it.price} each
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-primary">৳{it.price * it.quantity}</p>
                    {it.slug && (
                      <Link
                        to={`/product/${it.slug}`}
                        className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-1"
                      >
                        View <ExternalLink className="w-3 h-3" />
                      </Link>
                    )}
                    {effectiveStatus === "delivered" && it.slug && (
                      <Link
                        to={`/product/${it.slug}#reviews`}
                        className="mt-1 block text-xs font-semibold text-accent hover:underline"
                      >
                        ⭐ রিভিউ দিন
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Section 5: Payment & delivery summary */}
          <section className="bg-card border border-border rounded-xl p-4">
            <h2 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-primary" /> Payment & Delivery
            </h2>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Payment Method</p>
                <p className="font-medium text-foreground capitalize">{order.payment_method}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Payment Status</p>
                <span
                  className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
                    order.payment_status === "paid"
                      ? "bg-success/10 text-success"
                      : "bg-warning/10 text-warning"
                  }`}
                >
                  {order.payment_status}
                </span>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Subtotal</p>
                <p className="font-medium text-foreground">৳{order.subtotal}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Delivery</p>
                <p className="font-medium text-foreground">৳{order.delivery_charge}</p>
              </div>
              <div className="col-span-2 pt-2 border-t border-border flex items-center justify-between">
                <p className="text-sm font-semibold text-foreground">Total</p>
                <p className="font-bold text-primary text-lg">৳{order.total}</p>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
