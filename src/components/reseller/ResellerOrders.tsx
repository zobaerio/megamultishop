import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  ShoppingBag, Loader2, Search, Plus, Minus, Trash2,
  CheckCircle2, Copy, Package,
} from "lucide-react";
import CourierChargeFields, { AddressNote } from "@/components/orders/CourierChargeFields";
import ResellerOrderTermsModal, { type AdvancePayment } from "@/components/reseller/ResellerOrderTermsModal";
import { FraudAutoCheck } from "@/components/reseller/FraudChecker";
import { courierZone, type CourierZoneKey } from "@/lib/delivery";

/**
 * Reseller programme phase 6: reseller orders.
 * A reseller places a real order for a customer (walk-in / phone order)
 * at their own selling price — their custom price from reseller_prices
 * (phase 4), or the shop floor price when none is set; the price can be
 * edited per line but never below the floor, and the profit is shown
 * live before submitting. Orders land in the normal orders/order_items
 * tables with orders.reseller_id set and order_items.reseller_profit per
 * line, so admin fulfilment, stock deduction, invoice and tracking all
 * work unchanged. Order creation mirrors Checkout.tsx exactly (client
 * UUID, order_tracking_id RPC, item price = unit price x quantity).
 */

type Product = {
  id: string;
  name: string;
  slug: string;
  price: number;
  discount_price: number | null;
  stock: number;
  images: string[] | null;
  sizes: string[] | null;
};

type Customer = {
  id: string;
  name: string;
  phone: string;
  address: string | null;
  city: string | null;
};

type Line = {
  product: Product;
  size: string | null;
  quantity: number;
  unitPrice: string; // draft text, parsed on use
};

type MyOrder = {
  id: string;
  tracking_id: string | null;
  full_name: string;
  phone: string;
  total: number;
  order_status: string;
  created_at: string;
  profit: number;
};

const floorOf = (p: Product) => Number(p.discount_price ?? p.price);
const fmt = (n: number) => `৳${Math.round(n).toLocaleString()}`;
const parsePrice = (s: string) => {
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
};

/** BD mobile -> 01XXXXXXXXX (same normalisation as the CRM). */
const normalizePhone = (raw: string) => {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 13 && digits.startsWith("880")) return "0" + digits.slice(3);
  if (digits.length === 12 && digits.startsWith("88")) return "0" + digits.slice(2);
  if (digits.length === 10 && digits.startsWith("1")) return "0" + digits;
  return digits;
};

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-warning/10 text-warning",
  confirmed: "bg-info/10 text-info",
  processing: "bg-info/10 text-info",
  packed: "bg-info/10 text-info",
  shipped: "bg-info/10 text-info",
  out_for_delivery: "bg-info/10 text-info",
  delivered: "bg-success/10 text-success",
  completed: "bg-success/10 text-success",
  cancelled: "bg-destructive/10 text-destructive",
  returned: "bg-destructive/10 text-destructive",
  refunded: "bg-destructive/10 text-destructive",
};

const STATUS_LABEL: Record<string, string> = {
  pending: "পেন্ডিং",
  confirmed: "কনফার্মড",
  processing: "প্রসেসিং",
  packed: "প্যাকড",
  shipped: "শিপড",
  out_for_delivery: "ডেলিভারির পথে",
  delivered: "ডেলিভারড",
  completed: "সম্পন্ন",
  cancelled: "বাতিল",
  returned: "রিটার্ন",
  refunded: "রিফান্ড",
};

const DEAD_STATUSES = ["cancelled", "returned", "refunded"];

export default function ResellerOrders({ userId }: { userId: string }) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [zone, setZone] = useState<CourierZoneKey>("dhaka-city");
  const [chargeDraft, setChargeDraft] = useState("70");
  const [advance, setAdvance] = useState(false);
  const [note, setNote] = useState("");

  const [search, setSearch] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [customPrices, setCustomPrices] = useState<Map<string, number>>(new Map());
  const [lines, setLines] = useState<Line[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [lastTrackingId, setLastTrackingId] = useState<string | null>(null);
  const [myOrders, setMyOrders] = useState<MyOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);

  const deliveryCharge = Math.min(1000, Math.max(0, Number(chargeDraft) || 0));
  const changeZone = (z: CourierZoneKey) => {
    setZone(z);
    setChargeDraft(String(courierZone(z).charge));
  };

  const loadBase = useCallback(async () => {
    const [{ data: custRows }, { data: priceRows }] = await Promise.all([
      (supabase as any)
        .from("reseller_customers")
        .select("id, name, phone, address, city")
        .eq("reseller_id", userId)
        .order("created_at", { ascending: false }),
      (supabase as any)
        .from("reseller_prices")
        .select("product_id, custom_price")
        .eq("reseller_id", userId),
    ]);
    setCustomers(custRows || []);
    setCustomPrices(
      new Map((priceRows || []).map((r: any) => [r.product_id, Number(r.custom_price)]))
    );
  }, [userId]);

  const loadOrders = useCallback(async () => {
    setLoadingOrders(true);
    const { data: orderRows } = await (supabase as any)
      .from("orders")
      .select("id, tracking_id, full_name, phone, total, order_status, created_at")
      .eq("reseller_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);
    const orders = orderRows || [];
    let profitByOrder = new Map<string, number>();
    if (orders.length > 0) {
      const { data: itemRows } = await (supabase as any)
        .from("order_items")
        .select("order_id, reseller_profit")
        .in("order_id", orders.map((o: any) => o.id));
      for (const r of itemRows || []) {
        profitByOrder.set(r.order_id, (profitByOrder.get(r.order_id) || 0) + Number(r.reseller_profit || 0));
      }
    }
    setMyOrders(
      orders.map((o: any) => ({ ...o, total: Number(o.total), profit: profitByOrder.get(o.id) || 0 }))
    );
    setLoadingOrders(false);
  }, [userId]);

  useEffect(() => {
    loadBase();
    loadOrders();
  }, [loadBase, loadOrders]);

  // Debounced product search over the shop catalog.
  useEffect(() => {
    const q = search.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      const { data } = await (supabase.from("products") as any)
        .select("id, name, slug, price, discount_price, stock, images, sizes")
        .ilike("name", `%${q}%`)
        .order("created_at", { ascending: false })
        .limit(20);
      setResults(data || []);
      setSearching(false);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const pickCustomer = (id: string) => {
    setCustomerId(id);
    const c = customers.find((x) => x.id === id);
    if (!c) return;
    setName(c.name);
    setPhone(c.phone);
    setAddress(c.address || "");
    changeZone(c.city && c.city.toLowerCase().includes("dhaka") ? "dhaka-city" : "outside-dhaka");
  };

  const addProduct = (p: Product) => {
    const size = p.sizes && p.sizes.length > 0 ? p.sizes[0] : null;
    setLines((prev) => {
      const existing = prev.findIndex((l) => l.product.id === p.id && l.size === size);
      if (existing >= 0) {
        const next = [...prev];
        next[existing] = { ...next[existing], quantity: next[existing].quantity + 1 };
        return next;
      }
      const unit = customPrices.get(p.id) ?? floorOf(p);
      return [...prev, { product: p, size, quantity: 1, unitPrice: String(unit) }];
    });
    setSearch("");
    setResults([]);
  };

  const updateLine = (idx: number, patch: Partial<Line>) =>
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));

  const removeLine = (idx: number) => setLines((prev) => prev.filter((_, i) => i !== idx));

  const lineFloor = (l: Line) => floorOf(l.product);
  const lineProfit = (l: Line) => (parsePrice(l.unitPrice) - lineFloor(l)) * l.quantity;
  const lineTotal = (l: Line) => parsePrice(l.unitPrice) * l.quantity;

  const subtotal = useMemo(() => lines.reduce((s, l) => s + lineTotal(l), 0), [lines]);
  const totalProfit = useMemo(() => lines.reduce((s, l) => s + lineProfit(l), 0), [lines]);
  const total = subtotal + (lines.length > 0 ? deliveryCharge : 0);
  const hasBelowFloor = lines.some((l) => parsePrice(l.unitPrice) < lineFloor(l));

  const handleSubmit = async () => {
    if (!name.trim() || !phone.trim() || !address.trim()) {
      toast.error("কাস্টমারের নাম, ফোন ও ঠিকানা দিন");
      return;
    }
    const cleanPhone = normalizePhone(phone);
    if (!/^01\d{9}$/.test(cleanPhone)) {
      toast.error("সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন");
      return;
    }
    if (lines.length === 0) {
      toast.error("কমপক্ষে একটা প্রোডাক্ট যোগ করুন");
      return;
    }
    if (hasBelowFloor) {
      toast.error("কোনো প্রোডাক্টের দাম সর্বনিম্ন দামের নিচে রাখা যাবে না");
      return;
    }
    setShowTerms(true);
  };

  const placeOrder = async (advancePay: AdvancePayment | null) => {
    const cleanPhone = normalizePhone(phone);
    setSubmitting(true);
    try {
      // Same fresh-stock re-check as customer checkout (step 5).
      const { data: stockRows } = await supabase
        .from("products")
        .select("id,name,stock")
        .in("id", lines.map((l) => l.product.id));
      const stockById = new Map((stockRows || []).map((r: any) => [r.id, r]));
      for (const l of lines) {
        const row: any = stockById.get(l.product.id);
        const available = row ? Number(row.stock) || 0 : 0;
        if (l.quantity > available) {
          toast.error(`"${l.product.name}" — স্টকে আছে ${available}টি, আপনি ${l.quantity}টি চেয়েছেন`);
          setSubmitting(false);
          return;
        }
      }

      const newOrderId = crypto.randomUUID();
      const { error: orderError } = await (supabase as any)
        .from("orders")
        .insert({
          id: newOrderId,
          full_name: name.trim().slice(0, 100),
          phone: cleanPhone.slice(0, 11),
          address: address.trim().slice(0, 500),
          city: courierZone(zone).cityKey,
          delivery_zone: courierZone(zone).name,
          courier_charge_advance: advance || !!advancePay,
          terms_accepted_at: new Date().toISOString(),
          advance_payment_status: advancePay ? "pending_verification" : null,
          advance_payment_method: advancePay?.method ?? null,
          advance_payment_txn_id: advancePay?.txnId ?? null,
          advance_payment_sender: advancePay?.sender ?? null,
          advance_payment_amount: advancePay ? deliveryCharge : null,
          payment_method: "cod",
          payment_status: "pending",
          subtotal,
          discount: 0,
          delivery_charge: deliveryCharge,
          total,
          user_id: null,
          reseller_id: userId,
          referral_code: null,
          customer_notes: note.trim().slice(0, 500) || null,
        });

      if (orderError) throw orderError;
      const { data: tid } = await supabase.rpc("order_tracking_id" as any, { _id: newOrderId });
      const trackingId = (tid as string) || "";

      const orderItems = lines.map((l) => {
        const unit = parsePrice(l.unitPrice);
        return {
          order_id: newOrderId,
          product_id: l.product.id,
          product_name: l.product.name + (l.size ? ` (${l.size})` : ""),
          quantity: l.quantity,
          price: unit * l.quantity,
          selected_size: l.size || null,
          selected_image: l.product.images?.[0] || null,
          reseller_profit: (unit - lineFloor(l)) * l.quantity,
        };
      });

      const { error: itemsError } = await (supabase as any).from("order_items").insert(orderItems);
      if (itemsError) throw itemsError;

      setShowTerms(false);
      setLastTrackingId(trackingId);
      toast.success(`অর্ডার তৈরি হয়েছে! Tracking ID: ${trackingId}`);
      setLines([]);
      setNote("");
      setCustomerId("");
      setName("");
      setPhone("");
      setAddress("");
      loadOrders();
    } catch (err: any) {
      console.error("Reseller order error:", err);
      toast.error(err.message || "অর্ডার তৈরি করা যায়নি, আবার চেষ্টা করুন");
    } finally {
      setSubmitting(false);
    }
  };

  const copyTracking = async (tid: string) => {
    try {
      await navigator.clipboard.writeText(tid);
      toast.success("Tracking ID কপি হয়েছে");
    } catch {
      toast.error("কপি করা যায়নি");
    }
  };

  const lifetimeProfit = myOrders
    .filter((o) => !DEAD_STATUSES.includes(o.order_status))
    .reduce((s, o) => s + o.profit, 0);

  const inputCls =
    "w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring";

  return (
    <div className="bg-card rounded-lg border border-border p-4 sm:p-5">
      <h2 className="font-display font-bold text-foreground mb-1 flex items-center gap-2">
        <ShoppingBag className="w-5 h-5 text-primary" /> রিসেলার অর্ডার
      </h2>
      <p className="text-xs text-muted-foreground mb-4">
        কাস্টমারের হয়ে নিজের দামে অর্ডার করুন — প্রতি অর্ডারে আপনার লাভ আলাদা করে হিসাব থাকবে।
      </p>

      {/* ---------- New order form ---------- */}
      <div className="rounded-lg border border-border p-3 sm:p-4 mb-6">
        <h3 className="text-sm font-semibold text-foreground mb-3">নতুন অর্ডার</h3>

        {customers.length > 0 && (
          <div className="mb-3">
            <label className="text-xs text-muted-foreground block mb-1">CRM থেকে কাস্টমার বেছে নিন (ঐচ্ছিক)</label>
            <select value={customerId} onChange={(e) => pickCustomer(e.target.value)} className={inputCls}>
              <option value="">— নতুন / হাতে লিখুন —</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.phone})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
          <div>
            <label className="text-xs text-muted-foreground block mb-1">কাস্টমারের নাম *</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="নাম লিখুন" />
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">মোবাইল নম্বর *</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} placeholder="01XXXXXXXXX" inputMode="tel" />
            <FraudAutoCheck phone={phone} />
          </div>
        </div>
        <div className="mb-3">
          <label className="text-sm font-semibold text-foreground block mb-1">ডেলিভারির ঠিকানা <span className="text-pink-600">*</span></label>
          <textarea value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} rows={3} placeholder="বাসা/হোল্ডিং, রোড, এলাকা" />
          <AddressNote />
        </div>
        <div className="mb-4">
          <CourierChargeFields
            zone={zone}
            onZoneChange={changeZone}
            chargeDraft={chargeDraft}
            onChargeChange={setChargeDraft}
            advance={advance}
            onAdvanceChange={setAdvance}
            inputCls={inputCls}
          />
          <div className="mt-3">
            <label className="text-sm font-semibold text-foreground block mb-1">কমেন্টস (অপশনাল)</label>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} rows={2} placeholder="বিশেষ নির্দেশনা থাকলে লিখুন" />
          </div>
        </div>

        {/* Product search */}
        <label className="text-xs text-muted-foreground block mb-1">প্রোডাক্ট যোগ করুন</label>
        <div className="relative mb-3">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${inputCls} pl-9`}
            placeholder="প্রোডাক্টের নাম লিখে খুঁজুন…"
          />
          {searching && <Loader2 className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-muted-foreground" />}
        </div>
        {results.length > 0 && (
          <div className="border border-border rounded-lg divide-y divide-border mb-3 max-h-64 overflow-y-auto">
            {results.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => addProduct(p)}
                className="w-full flex items-center gap-3 p-2 text-left hover:bg-muted/50"
              >
                {p.images?.[0] ? (
                  <img src={p.images[0]} alt="" className="w-10 h-10 rounded object-cover shrink-0" />
                ) : (
                  <span className="w-10 h-10 rounded bg-muted shrink-0 flex items-center justify-center">
                    <Package className="w-4 h-4 text-muted-foreground" />
                  </span>
                )}
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium text-foreground truncate">{p.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    সর্বনিম্ন {fmt(floorOf(p))}
                    {customPrices.has(p.id) && <> · আপনার দাম {fmt(customPrices.get(p.id)!)} </>}
                    · স্টক {p.stock}
                  </span>
                </span>
                <Plus className="w-4 h-4 text-primary shrink-0" />
              </button>
            ))}
          </div>
        )}

        {/* Order lines */}
        {lines.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4 border border-dashed border-border rounded-lg">
            এখনো কোনো প্রোডাক্ট যোগ হয়নি — উপরে খুঁজে যোগ করুন।
          </p>
        ) : (
          <div className="space-y-3">
            {lines.map((l, idx) => {
              const floor = lineFloor(l);
              const below = parsePrice(l.unitPrice) < floor;
              return (
                <div key={`${l.product.id}-${l.size || ""}`} className="border border-border rounded-lg p-3">
                  <div className="flex items-start gap-3">
                    {l.product.images?.[0] ? (
                      <img src={l.product.images[0]} alt="" className="w-12 h-12 rounded object-cover shrink-0" />
                    ) : (
                      <span className="w-12 h-12 rounded bg-muted shrink-0 flex items-center justify-center">
                        <Package className="w-5 h-5 text-muted-foreground" />
                      </span>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground leading-snug">{l.product.name}</p>
                      <p className="text-xs text-muted-foreground">সর্বনিম্ন দাম {fmt(floor)} · স্টক {l.product.stock}</p>
                    </div>
                    <button type="button" onClick={() => removeLine(idx)} className="text-destructive p-1" title="সরান">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
                    {l.product.sizes && l.product.sizes.length > 0 ? (
                      <div>
                        <label className="text-[11px] text-muted-foreground block mb-1">সাইজ</label>
                        <select value={l.size || ""} onChange={(e) => updateLine(idx, { size: e.target.value })} className={inputCls}>
                          {l.product.sizes.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="hidden sm:block" />
                    )}
                    <div>
                      <label className="text-[11px] text-muted-foreground block mb-1">পরিমাণ</label>
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => updateLine(idx, { quantity: Math.max(1, l.quantity - 1) })} className="p-2 rounded-lg border border-input">
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-sm font-medium">{l.quantity}</span>
                        <button type="button" onClick={() => updateLine(idx, { quantity: l.quantity + 1 })} className="p-2 rounded-lg border border-input">
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="text-[11px] text-muted-foreground block mb-1">আপনার দাম (প্রতি পিস)</label>
                      <input
                        value={l.unitPrice}
                        onChange={(e) => updateLine(idx, { unitPrice: e.target.value.replace(/[^\d.]/g, "") })}
                        className={`${inputCls} ${below ? "border-destructive" : ""}`}
                        inputMode="decimal"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-muted-foreground block mb-1">মোট / লাভ</label>
                      <p className="text-sm font-semibold text-foreground">{fmt(lineTotal(l))}</p>
                      <p className={`text-xs ${lineProfit(l) > 0 ? "text-success" : "text-muted-foreground"}`}>
                        লাভ {fmt(lineProfit(l))}
                      </p>
                    </div>
                  </div>
                  {below && (
                    <p className="text-xs text-destructive mt-2">সর্বনিম্ন দাম {fmt(floor)}-এর নিচে দেওয়া যাবে না।</p>
                  )}
                </div>
              );
            })}

            <div className="rounded-lg bg-muted/50 p-3 space-y-1 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">সাবটোটাল</span><span>{fmt(subtotal)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">ডেলিভারি চার্জ</span><span>{fmt(deliveryCharge)}</span></div>
              <div className="flex justify-between font-semibold text-foreground"><span>সর্বমোট (COD)</span><span>{fmt(total)}</span></div>
              {advance && (
                <div className="flex justify-between font-medium text-pink-600"><span>কাস্টমারের কাছ থেকে কালেক্ট (চার্জ অগ্রিম নেওয়া)</span><span>{fmt(Math.max(0, total - deliveryCharge))}</span></div>
              )}
              <div className="flex justify-between text-success font-medium"><span>আপনার মোট লাভ</span><span>{fmt(totalProfit)}</span></div>
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting || hasBelowFloor}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              অর্ডার কনফার্ম করুন (ক্যাশ অন ডেলিভারি)
            </button>
          </div>
        )}

        {lastTrackingId && (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-lg bg-success/10 border border-success/20 px-3 py-2">
            <p className="text-sm text-success">
              সর্বশেষ অর্ডার: <strong>{lastTrackingId}</strong>
            </p>
            <button type="button" onClick={() => copyTracking(lastTrackingId)} className="flex items-center gap-1 text-xs text-success font-medium">
              <Copy className="w-3.5 h-3.5" /> কপি
            </button>
          </div>
        )}
      </div>

      {/* ---------- My reseller orders ---------- */}
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-foreground">আমার অর্ডারসমূহ</h3>
        <p className="text-xs text-muted-foreground">
          মোট অর্ডার {myOrders.length} · মোট লাভ <span className="text-success font-semibold">{fmt(lifetimeProfit)}</span>
        </p>
      </div>
      {loadingOrders ? (
        <div className="flex justify-center py-6">
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        </div>
      ) : myOrders.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-6 border border-dashed border-border rounded-lg">
          এখনো কোনো রিসেলার অর্ডার করেননি।
        </p>
      ) : (
        <div className="space-y-2">
          {myOrders.map((o) => (
            <div key={o.id} className="border border-border rounded-lg p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{o.full_name}</p>
                  <p className="text-xs text-muted-foreground">{o.phone}</p>
                </div>
                <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0 ${STATUS_STYLE[o.order_status] || "bg-muted text-muted-foreground"}`}>
                  {STATUS_LABEL[o.order_status] || o.order_status}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs text-muted-foreground">
                <span>{new Date(o.created_at).toLocaleDateString("bn-BD", { day: "numeric", month: "short", year: "numeric" })}</span>
                {o.tracking_id && <span>Tracking: {o.tracking_id}</span>}
                <span className="text-foreground font-medium">মোট {fmt(o.total)}</span>
                <span className={o.profit > 0 ? "text-success font-medium" : ""}>লাভ {fmt(o.profit)}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="text-[11px] text-muted-foreground mt-4">
        অর্ডার অ্যাডমিন প্যানেল থেকে প্রসেস হবে — স্ট্যাটাস বদলালে এখানে আপডেট দেখা যাবে।
      </p>
      {showTerms && (
        <ResellerOrderTermsModal
          userId={userId}
          deliveryCharge={deliveryCharge}
          submitting={submitting}
          onCancel={() => setShowTerms(false)}
          onConfirm={placeOrder}
        />
      )}
    </div>
  );
}
