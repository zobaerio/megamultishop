import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Package, ChevronDown, CheckCircle2 } from "lucide-react";
import InvoiceButton from "@/components/orders/InvoiceButton";
import DeliveryInfo from "@/components/orders/DeliveryInfo";
import { ORDER_STATUS_COLORS, ORDER_STATUS_LABELS } from "@/lib/orderStatus";

const STEPS = [
  { key: "pending", label: "অর্ডার হয়েছে" },
  { key: "confirmed", label: "কনফার্মড" },
  { key: "processing", label: "প্রসেসিং" },
  { key: "packed", label: "প্যাকড" },
  { key: "shipped", label: "শিপড" },
  { key: "out_for_delivery", label: "ডেলিভারির পথে" },
  { key: "delivered", label: "ডেলিভারড" },
];

const STATUS_TONE: Record<string, string> = ORDER_STATUS_COLORS;

function Timeline({ status }: { status: string }) {
  if (status === "cancelled" || status === "returned" || status === "refunded") {
    return (
      <p className="text-sm text-destructive font-medium">
        এই অর্ডারটি {ORDER_STATUS_LABELS[status] || status} হয়েছে।
      </p>
    );
  }
  const effective = status === "completed" ? "delivered" : status;
  const current = Math.max(0, STEPS.findIndex((s) => s.key === effective));
  return (
    <ol className="space-y-3">
      {STEPS.map((step, i) => {
        const done = i <= current;
        return (
          <li key={step.key} className="flex items-start gap-3">
            <span
              className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0 ${
                done ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
              }`}
            >
              {done ? <CheckCircle2 className="w-3.5 h-3.5" /> : i + 1}
            </span>
            <span className={`text-sm ${done ? "text-foreground font-medium" : "text-muted-foreground"}`}>
              {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default function DashboardOrders({ userId }: { userId: string }) {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [items, setItems] = useState<Record<string, any[]>>({});
  const [slugs, setSlugs] = useState<Record<string, string>>({});

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("orders")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      setOrders(data ?? []);
      setLoading(false);
    })();
  }, [userId]);

  const toggle = async (orderId: string) => {
    if (expanded === orderId) return setExpanded(null);
    setExpanded(orderId);
    if (!items[orderId]) {
      const { data } = await supabase.from("order_items").select("*").eq("order_id", orderId);
      setItems((prev) => ({ ...prev, [orderId]: data ?? [] }));
      const pids = [...new Set((data ?? []).map((i: any) => i.product_id).filter(Boolean))];
      if (pids.length) {
        const { data: prods } = await supabase.from("products").select("id, slug").in("id", pids);
        setSlugs((prev) => {
          const next = { ...prev };
          (prods ?? []).forEach((p: any) => { next[p.id] = p.slug; });
          return next;
        });
      }
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="bg-card rounded-xl border border-border p-10 text-center shadow-card">
        <Package className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
        <p className="font-medium text-foreground">এখনো কোনো অর্ডার নেই</p>
        <p className="text-sm text-muted-foreground mt-1">অর্ডার করলে এখানে দেখতে পাবেন</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {orders.map((order) => (
        <div key={order.id} className="bg-card rounded-xl border border-border shadow-card overflow-hidden">
          <button
            onClick={() => toggle(order.id)}
            className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-muted/30 transition-colors"
          >
            <div className="min-w-0">
              <p className="font-mono text-sm font-semibold text-primary truncate">
                {order.tracking_id || order.id.slice(0, 8)}
              </p>
              <p className="text-xs text-muted-foreground">
                {new Date(order.created_at).toLocaleDateString("en-GB")} • ৳{Number(order.total).toLocaleString("en-US")}
              </p>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <span className={`px-2 py-1 rounded-full text-[11px] font-medium ${STATUS_TONE[order.order_status] || "bg-muted"}`}>
                {ORDER_STATUS_LABELS[order.order_status] || order.order_status}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-muted-foreground transition-transform ${expanded === order.id ? "rotate-180" : ""}`}
              />
            </div>
          </button>

          {expanded === order.id && (
            <div className="border-t border-border p-4 space-y-5">
              <section>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">ট্র্যাকিং</h3>
                <Timeline status={order.order_status} />
              </section>

              <section>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">আইটেম</h3>
                <div className="space-y-2">
                  {(items[order.id] ?? []).map((it) => (
                    <div key={it.id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        {it.selected_image && (
                          <img src={it.selected_image} alt="" className="h-9 w-9 shrink-0 rounded border border-border object-cover" />
                        )}
                        <span className="text-foreground truncate">
                          {it.product_name}
                          {it.selected_size ? ` (${it.selected_size})` : ""} × {it.quantity}
                        </span>
                        {["delivered", "completed"].includes(order.order_status) && it.product_id && slugs[it.product_id] && (
                          <Link
                            to={`/product/${slugs[it.product_id]}#reviews`}
                            className="shrink-0 text-xs font-semibold text-accent hover:underline"
                          >
                            ⭐ রিভিউ দিন
                          </Link>
                        )}
                      </span>
                      <span className="text-muted-foreground flex-shrink-0">
                        ৳{Number(it.price * it.quantity).toLocaleString("en-US")}
                      </span>
                    </div>
                  ))}
                  {items[order.id]?.length === 0 && (
                    <p className="text-sm text-muted-foreground">আইটেম পাওয়া যায়নি</p>
                  )}
                </div>
              </section>

              <section className="grid grid-cols-[minmax(0,1fr)] sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">ডেলিভারি</h3>
                  <p className="text-foreground">{order.full_name}</p>
                  <p className="text-muted-foreground">{order.phone}</p>
                  <p className="text-muted-foreground">{order.address}</p>
                  <p className="text-muted-foreground">{order.district || order.city}</p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">পেমেন্ট</h3>
                  <p className="text-muted-foreground">মাধ্যম: {order.payment_method}</p>
                  <p className="text-muted-foreground">স্ট্যাটাস: {order.payment_status}</p>
                  <p className="text-muted-foreground">ডেলিভারি চার্জ: ৳{Number(order.delivery_charge)}</p>
                  <p className="font-semibold text-foreground">মোট: ৳{Number(order.total).toLocaleString("en-US")}</p>
                </div>
              </section>

              <DeliveryInfo order={order} />

              {order.customer_notes && (
                <section>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">আপনার নোট</h3>
                  <p className="text-sm text-foreground break-words">{order.customer_notes}</p>
                </section>
              )}

              <div className="flex flex-wrap gap-2">
                <InvoiceButton order={order} items={items[order.id]} label="Invoice ডাউনলোড / প্রিন্ট" />
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
