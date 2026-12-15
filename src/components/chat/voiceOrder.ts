import { supabase } from "@/integrations/supabase/client";
import { getStoredAffiliateRef } from "@/lib/affiliate";
import { unitPriceFor, normalizePriceTiers } from "@/lib/pricing";
import { addDays, toISODate } from "@/lib/delivery";
import { trackPurchase } from "@/lib/analytics";

/**
 * Voice-guided ordering helpers for the Mega Assistant (ChatBot).
 *
 * Everything order-related here MIRRORS src/pages/Checkout.tsx:
 * same orders payload, same 3-attempt insert cascade (full payload →
 * step-12 payload → legacy payload, always the same client UUID so a
 * retry can never duplicate an order), same order_tracking_id RPC,
 * same fresh-stock guard, and order_items.price = unit price × qty.
 * Prices are always recomputed from the live products row — never
 * from anything the customer said.
 */

const db = supabase as any;

export type VoiceProduct = {
  id: string;
  name: string;
  slug: string | null;
  price: number;
  discount_price: number | null;
  stock: number;
  images: string[];
  sizes: string[];
  price_tiers: unknown;
};

const PRODUCT_COLS =
  "id,name,slug,price,discount_price,stock,images,sizes,price_tiers";

function mapProduct(r: any): VoiceProduct {
  return {
    id: r.id,
    name: r.name,
    slug: r.slug ?? null,
    price: Number(r.price) || 0,
    discount_price: r.discount_price != null ? Number(r.discount_price) : null,
    stock: Number(r.stock) || 0,
    images: Array.isArray(r.images) ? r.images : [],
    sizes: Array.isArray(r.sizes) ? r.sizes.filter(Boolean) : [],
    price_tiers: r.price_tiers ?? null,
  };
}

/** The live unit selling price (discount_price ?? price, tier-aware — exactly Checkout's unitPriceFor). */
export function unitSellPrice(p: VoiceProduct, qty: number): number {
  return unitPriceFor(
    {
      price: p.price,
      discountPrice: p.discount_price,
      priceTiers: normalizePriceTiers(p.price_tiers),
    },
    qty
  );
}

export async function fetchProductBySlug(slug: string): Promise<VoiceProduct | null> {
  try {
    const { data, error } = await db
      .from("products")
      .select(PRODUCT_COLS)
      .eq("slug", slug)
      .limit(1);
    if (error || !data?.length) return null;
    return mapProduct(data[0]);
  } catch {
    return null;
  }
}

const SEARCH_STOPWORDS = new Set([
  "আমি", "আমার", "একটা", "একটি", "চাই", "কিনতে", "কিনব", "নেবো", "নিবো",
  "নিতে", "অর্ডার", "করুন", "করো", "করতে", "দাও", "দিন", "টা", "টি",
  "order", "buy", "please", "the", "a", "an", "i", "want", "to",
]);

/** Keyword search over product names (in-stock only), best token match first. */
export async function searchProducts(query: string): Promise<VoiceProduct[]> {
  const tokens = query
    .toLowerCase()
    .split(/[\s,।?!]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !SEARCH_STOPWORDS.has(t));
  if (!tokens.length) return [];
  const longest = [...tokens].sort((a, b) => b.length - a.length).slice(0, 3);
  try {
    const { data, error } = await db
      .from("products")
      .select(PRODUCT_COLS)
      .gt("stock", 0)
      .or(longest.map((t) => `name.ilike.%${t.replace(/[%_,()]/g, "")}%`).join(","))
      .limit(12);
    if (error || !data) return [];
    const rows = (data as any[]).map(mapProduct);
    const score = (p: VoiceProduct) => {
      const n = p.name.toLowerCase();
      return tokens.reduce((s, t) => s + (n.includes(t) ? 1 : 0), 0);
    };
    return rows
      .filter((p) => score(p) > 0)
      .sort((a, b) => score(b) - score(a))
      .slice(0, 5);
  } catch {
    return [];
  }
}

/* ── Speech-text parsing ─────────────────────────────────────────── */

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/** Bengali digits ০-৯ → ASCII 0-9. */
export function bnToEnDigits(s: string): string {
  return s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

const NUMBER_WORDS: Record<string, number> = {
  এক: 1, একটা: 1, একটি: 1, দুই: 2, দুটি: 2, দুইটা: 2, দুটো: 2,
  তিন: 3, তিনটা: 3, তিনটি: 3, চার: 4, চারটা: 4, পাঁচ: 5, পাঁচটা: 5,
  ছয়: 6, ছয়টা: 6, সাত: 7, সাতটা: 7, আট: 8, আটটা: 8, নয়: 9, নয়টা: 9,
  দশ: 10, এগারো: 11, বারো: 12, তেরো: 13, চৌদ্দ: 14, পনেরো: 15,
  ষোলো: 16, সতেরো: 17, আঠারো: 18, উনিশ: 19, বিশ: 20, ত্রিশ: 30, পঞ্চাশ: 50,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20,
};

/** Parse a quantity from spoken Bengali/English: digits (either script) or number words. */
export function parseQuantity(text: string): number | null {
  const t = bnToEnDigits(text);
  const digitMatch = t.match(/\d+/);
  if (digitMatch) {
    const n = parseInt(digitMatch[0], 10);
    return n >= 1 && n <= 99 ? n : null;
  }
  for (const raw of t.toLowerCase().split(/[\s,।]+/)) {
    const w = raw.replace(/(টা|টি|খানা)$/u, "");
    if (NUMBER_WORDS[w] != null) return NUMBER_WORDS[w];
    if (NUMBER_WORDS[raw] != null) return NUMBER_WORDS[raw];
  }
  return null;
}

/** Ordinal pick from a spoken list answer: প্রথম/দ্বিতীয়/তৃতীয় or a bare 1/2/3. 0-based, -1 = none. */
export function parseOrdinal(text: string): number {
  const t = bnToEnDigits(text).trim();
  if (/প্রথম|১ম|first/.test(t)) return 0;
  if (/দ্বিতীয়|২য়|second/.test(t)) return 1;
  if (/তৃতীয়|৩য়|third/.test(t)) return 2;
  if (t === "1" || t === "এক") return 0;
  if (t === "2" || t === "দুই") return 1;
  if (t === "3" || t === "তিন") return 2;
  return -1;
}

/**
 * Normalize a spoken phone number: Bengali digits → ASCII, strip
 * spaces/dashes, fold a leading +880/880 into the local 01… form.
 * Returns the number only when it matches /^01[3-9]\d{8}$/.
 */
export function normalizePhone(text: string): string | null {
  let d = bnToEnDigits(text).replace(/[^\d]/g, "");
  if (d.startsWith("880") && d.length === 13) d = "0" + d.slice(3);
  return /^01[3-9]\d{8}$/.test(d) ? d : null;
}

/** "01712345678" → "01712 345 678" for spoken read-back. */
export function groupPhone(phone: string): string {
  return phone.replace(/(\d{5})(\d{3})(\d{3})/, "$1 $2 $3");
}

const YES_WORDS = ["হ্যাঁ", "জি", "জ্বি", "ঠিক আছে", "ওকে", "হবে", "অবশ্যই", "আচ্ছা ঠিক", "yes", "ok", "okay", "confirm", "কনফার্ম"];

export function isYes(text: string): boolean {
  const t = text.trim().toLowerCase();
  if (isNo(text)) return false;
  return YES_WORDS.some((w) => t === w || t.startsWith(w + " ") || t.startsWith(w + "।") || t.includes(w));
}

export function isNo(text: string): boolean {
  const t = text.trim().toLowerCase();
  return (
    t === "না" ||
    t.startsWith("না ") ||
    t.startsWith("না।") ||
    t.includes("চাই না") ||
    t.includes("ঠিক না") ||
    t.includes("ভুল") ||
    t === "no" ||
    t.startsWith("no ")
  );
}

export function isCancel(text: string): boolean {
  const t = text.trim().toLowerCase();
  return t.includes("বাতিল") || t.includes("cancel") || t.includes("লাগবে না") || t.includes("থাক বাদ");
}

export function isStop(text: string): boolean {
  const t = text.trim().toLowerCase();
  return t.includes("থামো") || t.includes("বন্ধ করো") || t.includes("স্টপ") || t.includes("stop");
}

export function hasOrderIntent(text: string): boolean {
  const t = text.toLowerCase();
  return (
    t.includes("অর্ডার") ||
    t.includes("কিনব") ||
    t.includes("কিনতে চাই") ||
    t.includes("কিনতে") ||
    t.includes("নেবো") ||
    t.includes("নিবো") ||
    t.includes("নিতে চাই") ||
    t.includes("order") ||
    t.includes("buy")
  );
}

/* ── Order placement — mirrors Checkout.tsx handleSubmit ────────── */

export type VoiceOrderInput = {
  product: VoiceProduct;
  size: string | null;
  quantity: number;
  fullName: string;
  phone: string;
  address: string;
  /** delivery_districts.name (English key, as Checkout stores it), or null for the legacy zone fallback. */
  districtName: string | null;
  cityKey: "dhaka" | "outside-dhaka";
  deliveryCharge: number;
  etaMinDays: number;
  etaMaxDays: number;
  paymentMethod: "cod" | "bkash" | "nagad";
  userId: string | null;
};

export async function placeVoiceOrder(
  input: VoiceOrderInput
): Promise<{ trackingId: string; total: number; unitPrice: number }> {
  const { product, quantity } = input;

  // Fresh-stock guard — identical to Checkout (re-read the live row).
  const { data: stockRows } = await supabase
    .from("products")
    .select("id,name,stock")
    .eq("id", product.id);
  const row: any = (stockRows || [])[0];
  const available = row ? Number(row.stock) || 0 : 0;
  if (quantity > available) {
    throw new Error(`"${product.name}" — স্টকে আছে ${available}টি, আপনি ${quantity}টি চেয়েছেন`);
  }

  const unitPrice = unitSellPrice(product, quantity);
  const subtotal = unitPrice * quantity;
  const discount = 0;
  const deliveryCharge = input.deliveryCharge;
  const total = Math.max(0, subtotal - discount + deliveryCharge);
  const isPrepaid = input.paymentMethod !== "cod";

  let referralCode = "";
  try {
    referralCode = getStoredAffiliateRef();
  } catch {
    /* ignore */
  }

  const newOrderId = crypto.randomUUID();
  const orderPayload = {
    full_name: input.fullName.trim().slice(0, 100),
    phone: input.phone.trim().slice(0, 11),
    address: input.address.trim().slice(0, 500),
    city: input.cityKey,
    payment_method: input.paymentMethod,
    payment_status: "pending",
    // Voice flow cannot collect a TrxID/screenshot mid-conversation;
    // prepaid voice orders stay 'pending' for admin verification,
    // exactly the state Checkout creates before verification.
    payment_txn_id: null,
    payment_sender_number: null,
    payment_amount: isPrepaid ? total : null,
    payment_proof: null,
    subtotal,
    discount,
    coupon_code: null,
    bundle_id: null,
    bundle_discount: 0,
    loyalty_points_redeemed: 0,
    loyalty_discount: 0,
    delivery_charge: deliveryCharge,
    total,
    user_id: input.userId || null,
    referral_code: referralCode || null,
    customer_notes: null,
  };
  const now = new Date();
  const step12Payload = {
    district: input.districtName,
    estimated_delivery_from: toISODate(addDays(now, input.etaMinDays)),
    estimated_delivery_to: toISODate(addDays(now, input.etaMaxDays)),
  };
  const step16Payload = {
    gift_card_code: null,
    gift_card_amount: 0,
  };

  // Same insert cascade as Checkout: full → step-12 → legacy payload,
  // same client id throughout, so a retry never duplicates the order.
  let { error: orderError } = await supabase
    .from("orders")
    .insert({ id: newOrderId, ...orderPayload, ...step12Payload, ...step16Payload } as any);
  if (orderError) {
    ({ error: orderError } = await supabase
      .from("orders")
      .insert({ id: newOrderId, ...orderPayload, ...step12Payload } as any));
  }
  if (orderError) {
    ({ error: orderError } = await supabase
      .from("orders")
      .insert({ id: newOrderId, ...orderPayload } as any));
  }
  if (orderError) throw orderError;

  const { data: tid } = await supabase.rpc("order_tracking_id" as any, { _id: newOrderId });
  const trackingId = (tid as string) || "";

  const orderItems = [
    {
      order_id: newOrderId,
      product_id: product.id,
      product_name: product.name + (input.size ? ` (${input.size})` : ""),
      quantity,
      // House convention (Checkout): price = line total = unit × qty.
      price: unitPrice * quantity,
      selected_size: input.size || null,
      selected_image: product.images?.[0] || null,
    },
  ];
  const { error: itemsError } = await supabase.from("order_items").insert(orderItems);
  if (itemsError) throw itemsError;

  void trackPurchase({
    orderId: newOrderId,
    total,
    items: [{ id: product.id, name: product.name, price: unitPrice, quantity }],
  });

  // Affiliate attribution stays for its 30-day window.

  return { trackingId, total, unitPrice };
}
