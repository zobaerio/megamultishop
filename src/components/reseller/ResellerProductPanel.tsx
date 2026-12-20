import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  BadgeCheck, CheckCircle2, Copy, Download, Heart, Loader2, Minus, Plus,
  ShoppingBasket, Star, Store, Trash2, X, Zap,
} from "lucide-react";
import type { Product } from "@/types";
import {
  fetchPricingRules, resolvePricingRule, pricingBounds, validateCustomPrice,
  type PricingBounds,
} from "@/lib/resellerProgram";
import CourierChargeFields, { AddressNote } from "@/components/orders/CourierChargeFields";
import ResellerOrderTermsModal, { type AdvancePayment } from "@/components/reseller/ResellerOrderTermsModal";
import { courierZone, type CourierZoneKey } from "@/lib/delivery";

/**
 * Reseller product-page panel (owner request 2026-12-15, layout
 * reference: ShopBase/Dropify reseller product pages; own design/copy).
 *
 * Shown only to approved resellers (role `reseller`, shop not
 * suspended) on the normal product page. The reseller sees the shop
 * price they pay (discount_price/sell price — never base_price), the
 * suggested maximum selling price (the price anchor), sets their own
 * selling price (validated against admin pricing rules, same lib
 * mirror of the DB trigger), sees live profit, and either adds the
 * configured item to a persistent order list (localStorage) or orders
 * immediately. Orders go through the EXISTING reseller order flow:
 * orders row with reseller_id + order_items with reseller_profit per
 * line (same insert pattern as ResellerOrders.tsx), so admin
 * fulfilment, stock, invoice, tracking and the delivery-time profit
 * wallet credit all work unchanged.
 */

type ListItem = {
  productId: string;
  name: string;
  slug: string;
  image: string | null;
  size: string | null;
  quantity: number;
  sellPrice: number;
  shopPrice: number;
};

const fmt = (n: number) => `৳${Math.round(n).toLocaleString("en-IN")}`;
const listKey = (userId: string) => `mms_reseller_order_list_${userId}`;

const normalizePhone = (raw: string) => {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 13 && digits.startsWith("880")) return "0" + digits.slice(3);
  if (digits.length === 12 && digits.startsWith("88")) return "0" + digits.slice(2);
  if (digits.length === 10 && digits.startsWith("1")) return "0" + digits;
  return digits;
};

function loadList(userId: string): ListItem[] {
  try {
    const raw = localStorage.getItem(listKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function ResellerProductPanel({
  product,
  userId,
  selectedImage,
  onDownloadImage,
}: {
  product: Product;
  userId: string;
  selectedImage: number;
  onDownloadImage: () => void;
}) {
  const shopPrice = Number(product.discountPrice ?? product.price);
  const anchor = Number(product.price);
  const inStock = product.stock > 0;

  const [suspended, setSuspended] = useState(false);
  const [bounds, setBounds] = useState<PricingBounds | null>(null);
  const [sellDraft, setSellDraft] = useState("");
  const [size, setSize] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [isFav, setIsFav] = useState(false);
  const [savedShopPrice, setSavedShopPrice] = useState<number | null>(null);
  const [addingToShop, setAddingToShop] = useState(false);
  const [list, setList] = useState<ListItem[]>(() => loadList(userId));
  const [formItems, setFormItems] = useState<ListItem[] | null>(null);
  const [clearListOnSuccess, setClearListOnSuccess] = useState(false);

  // Suspended shops don't get the panel (they also earn no commission).
  useEffect(() => {
    let alive = true;
    (supabase as any)
      .from("profiles")
      .select("is_suspended")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data }: any) => {
        if (alive && data?.is_suspended) setSuspended(true);
      });
    return () => {
      alive = false;
    };
  }, [userId]);

  // Pricing bounds + the reseller's saved custom price + favourite state.
  useEffect(() => {
    let alive = true;
    (async () => {
      const [rules, priceRes, favRes] = await Promise.all([
        fetchPricingRules().catch(() => []),
        (supabase as any)
          .from("reseller_prices")
          .select("custom_price")
          .eq("reseller_id", userId)
          .eq("product_id", product.id)
          .maybeSingle(),
        (supabase as any)
          .from("reseller_favorites")
          .select("product_id")
          .eq("reseller_id", userId)
          .eq("product_id", product.id)
          .maybeSingle(),
      ]);
      if (!alive) return;
      const rule = resolvePricingRule(rules, product.id, product.category);
      const b = pricingBounds(rule, shopPrice);
      // Suggested selling price defaults to the price anchor (the
      // maximum the owner shows resellers), unless an admin pricing
      // rule sets its own suggested price.
      const suggested = rule?.suggested_price ?? anchor;
      const clamped =
        b.max !== null ? Math.min(suggested, b.max) : suggested;
      setBounds({ ...b, suggested });
      const custom = priceRes?.data?.custom_price;
      setSavedShopPrice(custom != null ? Number(custom) : null);
      setSellDraft(String(custom != null ? Number(custom) : Math.max(clamped, b.min)));
      setIsFav(!!favRes?.data);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id, userId]);

  const persistList = useCallback(
    (next: ListItem[]) => {
      setList(next);
      try {
        localStorage.setItem(listKey(userId), JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
    },
    [userId]
  );

  const sellPrice = Number(sellDraft);
  const sellValid = sellDraft.trim() !== "" && Number.isFinite(sellPrice) && sellPrice > 0;
  const priceCheck = useMemo(() => {
    if (!bounds || !sellValid) return null;
    return validateCustomPrice(bounds, sellPrice);
  }, [bounds, sellPrice, sellValid]);
  const profit = sellValid ? (sellPrice - shopPrice) * qty : 0;

  const toggleFav = async () => {
    const next = !isFav;
    setIsFav(next);
    const { error } = next
      ? await (supabase as any)
          .from("reseller_favorites")
          .insert({ reseller_id: userId, product_id: product.id })
      : await (supabase as any)
          .from("reseller_favorites")
          .delete()
          .eq("reseller_id", userId)
          .eq("product_id", product.id);
    if (error) {
      setIsFav(!next);
      toast.error(error.message);
    } else {
      toast.success(next ? "ফেভারিটে যোগ হয়েছে" : "ফেভারিট থেকে সরানো হয়েছে");
    }
  };

  const currentItem = (): ListItem | null => {
    if (!inStock) {
      toast.error("স্টক নেই — এই প্রোডাক্ট এখন অর্ডার করা যাবে না");
      return null;
    }
    if (product.sizes && product.sizes.length > 0 && !size) {
      toast.error("সাইজ সিলেক্ট করুন");
      return null;
    }
    if (!sellValid) {
      toast.error("বিক্রয়-মূল্য লিখুন");
      return null;
    }
    if (priceCheck && !priceCheck.ok) {
      toast.error(priceCheck.error);
      return null;
    }
    const imgIndex = Math.min(selectedImage, Math.max((product.images?.length ?? 1) - 1, 0));
    return {
      productId: product.id,
      name: product.name,
      slug: product.slug,
      image: product.images?.[imgIndex] || product.images?.[0] || null,
      size,
      quantity: qty,
      sellPrice,
      shopPrice,
    };
  };

  const addToList = () => {
    const item = currentItem();
    if (!item) return;
    const idx = list.findIndex(
      (l) => l.productId === item.productId && l.size === item.size && l.sellPrice === item.sellPrice
    );
    const next =
      idx >= 0
        ? list.map((l, i) => (i === idx ? { ...l, quantity: l.quantity + item.quantity } : l))
        : [...list, item];
    persistList(next);
    toast.success("অর্ডার তালিকায় যোগ হয়েছে");
  };

  const inMyShop = savedShopPrice !== null && sellValid && sellPrice === savedShopPrice;

  const addToMyShop = async () => {
    if (addingToShop || inMyShop) return;
    if (!sellValid) {
      toast.error("বিক্রয়-মূল্য লিখুন");
      return;
    }
    if (priceCheck && !priceCheck.ok) {
      toast.error(priceCheck.error);
      return;
    }
    setAddingToShop(true);
    const { error } = await (supabase as any).from("reseller_prices").upsert(
      { reseller_id: userId, product_id: product.id, custom_price: sellPrice },
      { onConflict: "reseller_id,product_id" }
    );
    setAddingToShop(false);
    if (error) {
      toast.error("যোগ করা যায়নি — আবার চেষ্টা করুন");
      return;
    }
    setSavedShopPrice(sellPrice);
    toast.success(
      `✅ আপনার স্টোরে যোগ হয়েছে! আপনার দাম ${fmt(sellPrice)}, বিক্রি হলে লাভ ${fmt(Math.max(sellPrice - shopPrice, 0))}`
    );
  };

  const orderNow = () => {
    const item = currentItem();
    if (!item) return;
    setClearListOnSuccess(false);
    setFormItems([item]);
  };

  const orderList = () => {
    if (list.length === 0) return;
    setClearListOnSuccess(true);
    setFormItems(list);
  };

  const copyDescription = async () => {
    const text = [
      product.name,
      product.description?.trim(),
      sellValid ? `দাম: ${fmt(sellPrice)}` : null,
    ]
      .filter(Boolean)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success("বিবরণ কপি হয়েছে — ফেসবুক পোস্টে ব্যবহার করুন");
    } catch {
      toast.error("কপি করা যায়নি");
    }
  };

  if (suspended) return null;

  const listProfit = list.reduce((s, l) => s + (l.sellPrice - l.shopPrice) * l.quantity, 0);
  const listTotal = list.reduce((s, l) => s + l.sellPrice * l.quantity, 0);

  return (
    <section
      aria-label="রিসেলার প্যানেল"
      className="mb-4 overflow-hidden rounded-2xl border-2 border-green-500/60 bg-white shadow-sm"
    >
      <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-green-600 to-emerald-500 px-4 py-2.5">
        <p className="flex items-center gap-1.5 text-sm font-extrabold text-white">
          <BadgeCheck className="h-4 w-4" /> রিসেলার প্যানেল
        </p>
        <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-semibold text-white">
          শুধু অনুমোদিত রিসেলারদের জন্য
        </span>
      </div>

      <div className="p-4">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={onDownloadImage}
            className="flex items-center gap-1.5 rounded-lg border border-green-500 bg-white px-4 py-2 text-sm font-semibold text-green-700 transition-colors hover:bg-green-50 active:scale-95"
          >
            <Download className="h-4 w-4 text-green-600" /> ছবি ডাউনলোড
          </button>
          <button
            onClick={toggleFav}
            className="flex items-center gap-1.5 rounded-lg border border-green-500 bg-white px-4 py-2 text-sm font-semibold text-green-700 transition-colors hover:bg-green-50 active:scale-95"
          >
            <Heart className={`h-4 w-4 ${isFav ? "fill-green-600 text-green-600" : "text-green-600"}`} />
            ফেভারিট
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-muted/60 px-2 py-2.5">
            <p className="text-[11px] font-medium text-muted-foreground">প্রাইস</p>
            <p className="font-display text-lg font-extrabold leading-tight text-pink-600">{fmt(shopPrice)}</p>
          </div>
          <div className="rounded-lg bg-muted/60 px-2 py-2.5">
            <p className="text-[11px] font-medium text-muted-foreground">স্টক</p>
            <p className={`text-lg font-extrabold leading-tight ${inStock ? "text-green-600" : "text-destructive"}`}>
              {inStock ? "আছে" : "নেই"}
            </p>
          </div>
          <div className="rounded-lg bg-muted/60 px-2 py-2.5">
            <p className="text-[11px] font-medium text-muted-foreground">রেটিং</p>
            {product.reviewCount > 0 ? (
              <p className="flex items-center justify-center gap-1 text-lg font-extrabold leading-tight text-foreground">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                {Number(product.rating).toFixed(1)}
                <span className="text-[11px] font-medium text-muted-foreground">({product.reviewCount})</span>
              </p>
            ) : (
              <p className="text-sm font-semibold leading-tight text-muted-foreground">রিভিউ নেই</p>
            )}
          </div>
        </div>

        <p className="mt-3 text-sm text-foreground">
          প্রোডাক্টির সাজেস্টেড বিক্রয় মূল্য সর্বোচ্চ{" "}
          <span className="font-display font-extrabold text-pink-600">{fmt(bounds?.suggested ?? anchor)}</span> টাকা।
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          SKU: <span className="font-mono font-semibold text-foreground">{product.sku || product.id.slice(0, 8).toUpperCase()}</span>
          {bounds && (
            <>
              {" "}· সর্বনিম্ন {fmt(bounds.min)}
              {bounds.max !== null && <> · সর্বোচ্চ {fmt(bounds.max)}</>}
              {!bounds.allowFlexible && <span className="font-semibold text-orange-600"> · নির্দিষ্ট দাম</span>}
            </>
          )}
        </p>

        {product.sizes && product.sizes.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-foreground">সাইজ:</span>
            {product.sizes.map((s) => (
              <button
                key={s}
                onClick={() => setSize(s)}
                aria-pressed={size === s}
                className={`flex min-h-[44px] items-center gap-2 rounded-full border-2 py-1.5 pl-2 pr-3.5 text-sm font-semibold transition-colors ${
                  size === s
                    ? "border-green-600 bg-green-50 text-green-800"
                    : "border-border bg-white text-foreground hover:border-green-400"
                }`}
              >
                <span
                  className={`grid h-5 w-5 place-items-center rounded-full border-2 ${
                    size === s ? "border-green-600" : "border-muted-foreground/50"
                  }`}
                >
                  {size === s && <span className="h-2.5 w-2.5 rounded-full bg-green-600" />}
                </span>
                {s}
              </button>
            ))}
          </div>
        )}

        <div className="mt-4 flex items-center gap-3">
          <span className="text-sm font-semibold text-foreground">পরিমাণ/পিস</span>
          <div className="flex flex-1 items-center justify-between rounded-xl bg-muted/60 px-1.5 py-1">
            <button
              onClick={() => setQty(Math.max(1, qty - 1))}
              aria-label="পরিমাণ কমান"
              className="grid h-10 w-10 place-items-center rounded-lg bg-white shadow-sm transition-colors hover:bg-muted"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="font-display text-base font-extrabold">{qty}</span>
            <button
              onClick={() => setQty(Math.min(Math.max(product.stock, 1), qty + 1))}
              aria-label="পরিমাণ বাড়ান"
              className="grid h-10 w-10 place-items-center rounded-lg bg-white shadow-sm transition-colors hover:bg-muted"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="reseller-sell-price" className="mb-1 block text-sm font-semibold text-foreground">
              বিক্রয়-মূল্য
            </label>
            <div
              className={`flex items-center rounded-xl border-2 bg-white px-3 ${
                priceCheck && !priceCheck.ok ? "border-destructive" : "border-green-500/70"
              }`}
            >
              <span className="font-display font-extrabold text-muted-foreground">৳</span>
              <input
                id="reseller-sell-price"
                value={sellDraft}
                onChange={(e) => setSellDraft(e.target.value.replace(/[^\d.]/g, ""))}
                inputMode="decimal"
                placeholder={String(bounds?.suggested ?? anchor)}
                className="w-full min-w-0 bg-transparent px-1.5 py-2.5 font-display text-base font-extrabold text-foreground focus:outline-none"
              />
            </div>
          </div>
          <div>
            <span className="mb-1 block text-sm font-semibold text-foreground">প্রফিট</span>
            <div className="rounded-xl bg-green-50 px-3 py-2.5 text-center">
              <span className={`font-display text-base font-extrabold ${profit > 0 ? "text-green-700" : "text-muted-foreground"}`}>
                {fmt(Math.max(profit, 0))}
              </span>
            </div>
          </div>
        </div>
        {priceCheck && !priceCheck.ok && (
          <p className="mt-1.5 text-xs font-semibold text-destructive">{priceCheck.error}</p>
        )}
        <p className="mt-2 text-[13px] font-medium leading-relaxed text-pink-600">
          বিক্রয় মূল্যের জায়গায় শুধু প্রোডাক্টের প্রাইস লিখুন, কুরিয়ার চার্জের অপশন পরবর্তী পেজে পাবেন।
        </p>

        {/* Owner layout 2026-12-20: two half-width buttons side by
            side (order list | add to my store), order-now full width
            below. Extra bottom padding keeps the floating Mega
            Assistant button off these controls on phones. */}
        <div className="mt-4 grid grid-cols-2 items-stretch gap-2.5 pb-2">
          <button
            onClick={addToList}
            disabled={!inStock}
            className="flex min-h-[52px] min-w-0 items-center justify-center gap-1.5 rounded-xl border-2 border-green-600 px-2 py-2.5 text-center text-[13px] font-extrabold leading-tight text-green-700 transition-colors hover:bg-green-50 active:scale-[0.98] disabled:opacity-50 sm:gap-2 sm:px-3 sm:text-sm"
          >
            <ShoppingBasket className="h-5 w-5 shrink-0" />
            <span className="min-w-0 break-words">অর্ডার তালিকায় অ্যাড করুন</span>
          </button>
          <button
            onClick={addToMyShop}
            disabled={addingToShop || inMyShop}
            className={`flex min-h-[52px] min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-center text-[13px] font-extrabold leading-tight text-white shadow-sm transition active:scale-[0.98] disabled:opacity-90 sm:gap-2 sm:px-3 sm:text-sm ${inMyShop ? "bg-emerald-600" : "bg-[#ff5722] hover:opacity-90"}`}
          >
            <Store className="h-5 w-5 shrink-0" />
            <span className="min-w-0 break-words">
              {addingToShop ? "যোগ হচ্ছে…" : inMyShop ? "✓ আপনার স্টোরে আছে" : "আপনার স্টোরে অ্যাড করুন"}
            </span>
          </button>
        </div>
        <button
          onClick={orderNow}
          disabled={!inStock}
          className="mt-2.5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF4B12] to-[#F32D45] px-3 py-2.5 text-sm font-extrabold text-white shadow-hover transition-opacity hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
        >
          <Zap className="h-5 w-5" /> অর্ডার করুন
        </button>

        {list.length > 0 && (
          <div className="mt-4 rounded-xl border border-green-200 bg-green-50/60 p-3">
            <p className="mb-2 flex items-center gap-1.5 text-sm font-extrabold text-green-900">
              <ShoppingBasket className="h-4 w-4" /> আমার অর্ডার তালিকা ({list.length}টি আইটেম)
            </p>
            <ul className="space-y-2">
              {list.map((l, i) => (
                <li key={`${l.productId}-${l.size || ""}-${l.sellPrice}`} className="flex items-center gap-2.5">
                  {l.image ? (
                    <img src={l.image} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
                  ) : (
                    <span className="h-11 w-11 shrink-0 rounded-lg bg-muted" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-foreground">
                      {l.name}
                      {l.size ? ` (${l.size})` : ""}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {fmt(l.sellPrice)} × {l.quantity} = {fmt(l.sellPrice * l.quantity)} · লাভ{" "}
                      <span className="font-semibold text-green-700">
                        {fmt((l.sellPrice - l.shopPrice) * l.quantity)}
                      </span>
                    </p>
                  </div>
                  <button
                    onClick={() => persistList(list.filter((_, k) => k !== i))}
                    aria-label="তালিকা থেকে সরান"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-destructive hover:bg-white"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center justify-between border-t border-green-200 pt-2.5 text-sm">
              <span className="text-muted-foreground">
                মোট {fmt(listTotal)} · লাভ <span className="font-bold text-green-700">{fmt(listProfit)}</span>
              </span>
              <button
                onClick={orderList}
                className="rounded-lg bg-green-600 px-3.5 py-2 text-[13px] font-extrabold text-white transition-colors hover:bg-green-700 active:scale-95"
              >
                তালিকার অর্ডার করুন
              </button>
            </div>
          </div>
        )}

        <div className="mt-5 border-t border-border pt-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-extrabold text-foreground">পণ্যের বিবরণ</h2>
            <button
              onClick={copyDescription}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-green-500 px-3 py-1.5 text-[13px] font-semibold text-green-700 transition-colors hover:bg-green-50 active:scale-95"
            >
              <Copy className="h-3.5 w-3.5" /> কপি করুন
            </button>
          </div>
          <p className="whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
            {product.description?.trim() || product.name}
          </p>
        </div>
      </div>

      {formItems && (
        <ResellerOrderForm
          userId={userId}
          items={formItems}
          onClose={() => setFormItems(null)}
          onSuccess={() => {
            if (clearListOnSuccess) persistList([]);
            setFormItems(null);
          }}
        />
      )}
    </section>
  );
}

/* ── Customer details + order placement (existing reseller flow) ── */
function ResellerOrderForm({
  userId,
  items,
  onClose,
  onSuccess,
}: {
  userId: string;
  items: ListItem[];
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [zone, setZone] = useState<CourierZoneKey>("dhaka-city");
  const [chargeDraft, setChargeDraft] = useState("70");
  const [advance, setAdvance] = useState(false);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [trackingId, setTrackingId] = useState<string | null>(null);
  const [showTerms, setShowTerms] = useState(false);

  const deliveryCharge = Math.min(1000, Math.max(0, Number(chargeDraft) || 0));
  const subtotal = items.reduce((s, l) => s + l.sellPrice * l.quantity, 0);
  const totalProfit = items.reduce((s, l) => s + (l.sellPrice - l.shopPrice) * l.quantity, 0);
  const total = subtotal + deliveryCharge;
  const collect = advance ? Math.max(0, total - deliveryCharge) : total;

  const changeZone = (z: CourierZoneKey) => {
    setZone(z);
    setChargeDraft(String(courierZone(z).charge));
  };

  const inputCls =
    "w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-green-500/50";

  const submit = () => {
    if (!name.trim() || !phone.trim() || !address.trim()) {
      toast.error("কাস্টমারের নাম, ফোন ও ঠিকানা দিন");
      return;
    }
    if (!/^01\d{9}$/.test(normalizePhone(phone))) {
      toast.error("সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন");
      return;
    }
    setShowTerms(true);
  };

  const placeOrder = async (advancePay: AdvancePayment | null) => {
    const cleanPhone = normalizePhone(phone);
    setSubmitting(true);
    try {
      // Fresh stock + shop-price re-check, same as ResellerOrders:
      // profit is recomputed from the live shop price, never trusted
      // from the (possibly stale) list entry.
      const { data: rows } = await (supabase.from("products") as any)
        .select("id,name,stock,price,discount_price")
        .in("id", items.map((l) => l.productId));
      const byId = new Map((rows || []).map((r: any) => [r.id, r]));
      const lines = items.map((l) => {
        const row: any = byId.get(l.productId);
        return { ...l, liveShopPrice: row ? Number(row.discount_price ?? row.price) : l.shopPrice, stock: row ? Number(row.stock) || 0 : 0 };
      });
      for (const l of lines) {
        if (l.quantity > l.stock) {
          toast.error(`"${l.name}" — স্টকে আছে ${l.stock}টি, আপনি ${l.quantity}টি চেয়েছেন`);
          setSubmitting(false);
          return;
        }
        if (l.sellPrice < l.liveShopPrice) {
          toast.error(`"${l.name}" — বিক্রয়-মূল্য শপ প্রাইস ${fmt(l.liveShopPrice)}-এর নিচে রাখা যাবে না`);
          setSubmitting(false);
          return;
        }
      }

      const newOrderId = crypto.randomUUID();
      const { error: orderError } = await (supabase as any).from("orders").insert({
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

      const { error: itemsError } = await (supabase as any).from("order_items").insert(
        lines.map((l) => ({
          order_id: newOrderId,
          product_id: l.productId,
          product_name: l.name + (l.size ? ` (${l.size})` : ""),
          quantity: l.quantity,
          price: l.sellPrice * l.quantity,
          selected_size: l.size || null,
          selected_image: l.image || null,
          reseller_profit: (l.sellPrice - l.liveShopPrice) * l.quantity,
        }))
      );
      if (itemsError) throw itemsError;

      setShowTerms(false);
      setTrackingId((tid as string) || "");
      toast.success("অর্ডার তৈরি হয়েছে!");
    } catch (err: any) {
      console.error("Reseller product-page order error:", err);
      toast.error(err.message || "অর্ডার তৈরি করা যায়নি, আবার চেষ্টা করুন");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label="রিসেলার অর্ডার">
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-4 pb-6 shadow-elevated sm:rounded-3xl sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-base font-extrabold text-foreground">কাস্টমারের তথ্য দিয়ে অর্ডার করুন</h3>
          <button
            onClick={trackingId ? onSuccess : onClose}
            aria-label="বন্ধ করুন"
            className="grid h-9 w-9 place-items-center rounded-full bg-muted text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {trackingId !== null ? (
          <div className="py-4 text-center">
            <CheckCircle2 className="mx-auto mb-2 h-12 w-12 text-green-600" />
            <p className="font-display text-lg font-extrabold text-foreground">অর্ডার তৈরি হয়েছে!</p>
            {trackingId && (
              <p className="mt-1 text-sm text-muted-foreground">
                Tracking ID: <span className="font-mono font-bold text-foreground">{trackingId}</span>
              </p>
            )}
            <p className="mt-2 text-[13px] text-muted-foreground">
              ডেলিভারি সম্পন্ন হলে আপনার লাভ {fmt(totalProfit)} ওয়ালেটে যোগ হবে।
            </p>
            <button
              onClick={onSuccess}
              className="mt-4 w-full rounded-xl bg-green-600 py-3 text-sm font-extrabold text-white transition-colors hover:bg-green-700"
            >
              ঠিক আছে
            </button>
          </div>
        ) : (
          <>
            <ul className="mb-3 space-y-2 rounded-xl bg-muted/50 p-3">
              {items.map((l, i) => (
                <li key={i} className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="min-w-0 truncate font-medium text-foreground">
                    {l.name}
                    {l.size ? ` (${l.size})` : ""} × {l.quantity}
                  </span>
                  <span className="shrink-0 font-semibold">{fmt(l.sellPrice * l.quantity)}</span>
                </li>
              ))}
              <li className="flex justify-between border-t border-border pt-2 text-[13px] text-muted-foreground">
                <span>ডেলিভারি চার্জ</span>
                <span>{fmt(deliveryCharge)}</span>
              </li>
              <li className="flex justify-between text-sm font-extrabold text-foreground">
                <span>সর্বমোট (ক্যাশ অন ডেলিভারি)</span>
                <span>{fmt(total)}</span>
              </li>
              {advance && (
                <li className="flex justify-between text-[13px] font-semibold text-pink-600">
                  <span>কাস্টমারের কাছ থেকে কালেক্ট (চার্জ অগ্রিম নেওয়া)</span>
                  <span>{fmt(collect)}</span>
                </li>
              )}
              <li className="flex justify-between text-[13px] font-semibold text-green-700">
                <span>আপনার লাভ</span>
                <span>{fmt(totalProfit)}</span>
              </li>
            </ul>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">কাস্টমারের নাম *</label>
                <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="নাম লিখুন" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">মোবাইল নম্বর *</label>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} placeholder="01XXXXXXXXX" inputMode="tel" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold text-foreground">ডেলিভারির ঠিকানা <span className="text-pink-600">*</span></label>
                <textarea value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} rows={3} placeholder="বাসা/হোল্ডিং, রোড, এলাকা" />
                <AddressNote />
              </div>
              <CourierChargeFields
                zone={zone}
                onZoneChange={changeZone}
                chargeDraft={chargeDraft}
                onChargeChange={setChargeDraft}
                advance={advance}
                onAdvanceChange={setAdvance}
                inputCls={inputCls}
              />
              <div>
                <label className="mb-1 block text-sm font-semibold text-foreground">কমেন্টস (অপশনাল)</label>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} rows={2} placeholder="বিশেষ নির্দেশনা থাকলে লিখুন" />
              </div>
              <button
                onClick={submit}
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF4B12] to-[#F32D45] py-3 text-sm font-extrabold text-white shadow-hover transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                অর্ডার কনফার্ম করুন (ক্যাশ অন ডেলিভারি)
              </button>
            </div>
          </>
        )}
      </div>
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
