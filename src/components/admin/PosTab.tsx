import { useState } from "react";
import { Loader2, Minus, Plus, Search, Store, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { mapDbProduct } from "@/hooks/useProducts";
import type { Product } from "@/types";
import { unitPriceFor } from "@/lib/pricing";
import { createPosOrder, type PosLine } from "@/lib/enterprise";

const db = supabase as any;

interface PosCartLine extends PosLine {
  product: Product;
}

/**
 * Step 16 POS — the honest minimum: a counter quick-order form for
 * walk-in sales. It creates an ORDINARY order (source='pos',
 * payment_status='paid', order_status='completed') through the same
 * tables as checkout, so stock deduction (step 5 triggers), invoices,
 * tracking IDs and sales reporting all work unchanged. It is not a
 * register system: no shifts, no cash-drawer, no barcode hardware.
 */
export default function PosTab() {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Product[]>([]);
  const [lines, setLines] = useState<PosCartLine[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "bkash" | "nagad">("cod");
  const [txnId, setTxnId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [lastTrackingId, setLastTrackingId] = useState<string | null>(null);

  const total = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);

  const search = async () => {
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    const { data, error } = await db
      .from("products")
      .select("*")
      .ilike("name", `%${q}%`)
      .order("created_at", { ascending: false })
      .limit(20);
    setSearching(false);
    if (error) return toast.error("খুঁজে পাওয়া যায়নি — আবার চেষ্টা করুন");
    setResults((data || []).map(mapDbProduct));
  };

  const addLine = (product: Product) => {
    setLines((prev) => {
      const existing = prev.find((l) => l.productId === product.id && !l.selectedSize);
      if (existing) {
        return prev.map((l) =>
          l === existing
            ? { ...l, quantity: l.quantity + 1, unitPrice: unitPriceFor(product, l.quantity + 1) }
            : l
        );
      }
      return [
        ...prev,
        {
          product,
          productId: product.id,
          productName: product.name,
          quantity: 1,
          unitPrice: unitPriceFor(product, 1),
          selectedImage: product.images?.[0],
        },
      ];
    });
  };

  const setQty = (line: PosCartLine, qty: number) => {
    if (qty <= 0) {
      setLines((prev) => prev.filter((l) => l !== line));
      return;
    }
    setLines((prev) =>
      prev.map((l) => (l === line ? { ...l, quantity: qty, unitPrice: unitPriceFor(l.product, qty) } : l))
    );
  };

  const submit = async () => {
    if (lines.length === 0) return toast.error("আগে পণ্য যোগ করুন");
    if (paymentMethod !== "cod" && txnId.trim().length < 6) {
      return toast.error("bKash/Nagad পেমেন্টের TrxID দিন");
    }
    setSubmitting(true);
    const result = await createPosOrder({
      customerName,
      phone,
      paymentMethod,
      txnId: paymentMethod === "cod" ? undefined : txnId,
      lines: lines.map(({ product: _p, ...rest }) => rest),
    });
    setSubmitting(false);
    if ("error" in result) return toast.error(`অর্ডার তৈরি হয়নি: ${result.error}`);
    setLastTrackingId(result.trackingId || null);
    toast.success(`বিক্রি সম্পন্ন! মোট ৳${total.toLocaleString("en-IN")}${result.trackingId ? ` • ট্র্যাকিং: ${result.trackingId}` : ""}`);
    setLines([]);
    setCustomerName("");
    setPhone("");
    setTxnId("");
    setResults([]);
    setQuery("");
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
          <Store className="h-5 w-5 text-primary" /> POS — দোকানের বিক্রি (Walk-in)
        </h2>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
          কাউন্টারে সরাসরি বিক্রির জন্য দ্রুত অর্ডার। এটি একটি সাধারণ অর্ডার হিসেবেই সেভ হয়
          (পেমেন্ট: Paid, স্ট্যাটাস: Completed) — স্টক অটো-কমবে, ইনভয়েস ও রিপোর্টে দেখা যাবে।
          এটি পূর্ণাঙ্গ ক্যাশ-রেজিস্টার সিস্টেম নয়।
        </p>
      </div>

      {lastTrackingId && (
        <p className="rounded-lg bg-success/10 px-4 py-2.5 text-sm font-medium text-success">
          ✓ শেষ বিক্রি সম্পন্ন — Tracking ID: {lastTrackingId}
        </p>
      )}

      {/* Product search */}
      <section className="rounded-xl border border-border bg-card p-4">
        <div className="flex gap-2">
          <input
            type="text" value={query} onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); search(); } }}
            placeholder="পণ্যের নাম লিখে খুঁজুন…" maxLength={80}
            className="flex-1 rounded-lg border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <button type="button" onClick={search} disabled={searching}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50">
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} খুঁজুন
          </button>
        </div>
        {results.length > 0 && (
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
            {results.map((p) => (
              <button
                key={p.id} type="button" onClick={() => addLine(p)} disabled={p.stock <= 0}
                className="flex items-center gap-3 rounded-lg border border-border p-2.5 text-left transition-colors hover:border-primary disabled:opacity-50"
              >
                {p.images?.[0] ? (
                  <img src={p.images[0]} alt="" className="h-11 w-11 shrink-0 rounded object-cover" />
                ) : (
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded bg-muted text-xs text-muted-foreground">ছবি নেই</span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{p.name}</span>
                  <span className="text-xs text-muted-foreground">
                    ৳{(p.discountPrice || p.price).toLocaleString("en-IN")} • স্টক {p.stock}
                  </span>
                </span>
                <Plus className="h-4 w-4 shrink-0 text-primary" />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Sale lines */}
      <section className="rounded-xl border border-border bg-card p-4">
        <h3 className="mb-3 text-sm font-bold text-foreground">বিক্রির তালিকা</h3>
        {lines.length === 0 ? (
          <p className="text-sm text-muted-foreground">কোনো পণ্য যোগ করা হয়নি।</p>
        ) : (
          <div className="space-y-2">
            {lines.map((line) => (
              <div key={line.productId} className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-2">
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{line.productName}</span>
                <span className="text-sm text-muted-foreground">৳{line.unitPrice.toLocaleString("en-IN")} × </span>
                <span className="flex items-center rounded border border-border">
                  <button type="button" onClick={() => setQty(line, line.quantity - 1)} className="p-1.5 hover:bg-muted"><Minus className="h-3.5 w-3.5" /></button>
                  <span className="px-2 text-sm font-medium">{line.quantity}</span>
                  <button type="button" onClick={() => setQty(line, line.quantity + 1)} className="p-1.5 hover:bg-muted"><Plus className="h-3.5 w-3.5" /></button>
                </span>
                <span className="w-20 text-right text-sm font-bold">= ৳{(line.unitPrice * line.quantity).toLocaleString("en-IN")}</span>
                <button type="button" onClick={() => setLines((prev) => prev.filter((l) => l !== line))}
                  className="p-1.5 text-destructive hover:opacity-80"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          <input type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)}
            placeholder="ক্রেতার নাম (ঐচ্ছিক)" maxLength={100}
            className="rounded-lg border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)}
            placeholder="ক্রেতার মোবাইল (ঐচ্ছিক)" maxLength={11}
            className="rounded-lg border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
          <div className="flex gap-2">
            {(["cod", "bkash", "nagad"] as const).map((m) => (
              <button key={m} type="button" onClick={() => setPaymentMethod(m)}
                className={`flex-1 rounded-lg border px-3 py-2.5 text-sm font-medium ${
                  paymentMethod === m ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary"
                }`}>
                {m === "cod" ? "💵 নগদ ক্যাশ" : m === "bkash" ? "📱 bKash" : "📱 Nagad"}
              </button>
            ))}
          </div>
          {paymentMethod !== "cod" ? (
            <input type="text" value={txnId} onChange={(e) => setTxnId(e.target.value)}
              placeholder="TrxID *" maxLength={60}
              className="rounded-lg border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
          ) : <span />}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <span className="text-lg font-bold">মোট: <span className="text-primary">৳{total.toLocaleString("en-IN")}</span></span>
          <button type="button" onClick={submit} disabled={submitting || lines.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-primary px-6 py-3 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Store className="h-4 w-4" />}
            বিক্রি সম্পন্ন করুন
          </button>
        </div>
      </section>
    </div>
  );
}
