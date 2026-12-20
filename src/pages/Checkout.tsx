import { useState, useEffect } from "react";
import { captureAffiliateRef, getStoredAffiliateRef } from "@/lib/affiliate";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import BackButton from "@/components/ui/BackButton";
import { getWhatsAppNumber, getPaymentSettings, type PaymentSettings } from "@/lib/siteSettings";
import { trackPurchase } from "@/lib/analytics";
import {
  ACTIVE_BUNDLE_KEY,
  fetchActiveBundles,
  fetchBundleDiscount,
  fetchLoyaltyBalance,
  fetchLoyaltyConfig,
  fetchLoyaltyQuote,
  type LoyaltyConfig,
} from "@/lib/marketing";
import {
  LEGACY_DELIVERY,
  addDays,
  fetchDeliveryConfig,
  toISODate,
  zoneOfDistrict,
  type DeliveryConfig,
} from "@/lib/delivery";
import { unitPriceFor } from "@/lib/pricing";
import { AddressNote, COURIER_CHARGE_NOTE_BN } from "@/components/orders/CourierChargeFields";
import { quoteGiftCard } from "@/lib/enterprise";

type City = "dhaka" | "outside-dhaka";
type PaymentMethod = "bkash" | "nagad" | "bank" | "cod";

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cod: "💵 Cash on Delivery",
  bkash: "📱 bKash (Send Money)",
  nagad: "📱 Nagad (Send Money)",
  bank: "🏦 Bank Transfer",
};

// Shrinks an uploaded screenshot to a small JPEG data URL (stored in the database).
const compressImage = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 900 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = img.width * scale;
      c.height = img.height * scale;
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/jpeg", 0.7));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });

export default function Checkout() {
  const { items, subtotal, clearCart } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [customerNote, setCustomerNote] = useState("");
  const [city, setCity] = useState<City>("dhaka");
  // Step 12: district-based delivery config (zones + districts).
  // null = not loaded / migration not applied → legacy behaviour.
  const [deliveryConfig, setDeliveryConfig] = useState<DeliveryConfig | null>(null);
  const [districtName, setDistrictName] = useState("");
  // Dhaka district customers choose city (৳70) or sub-Dhaka (৳100).
  const [dhakaArea, setDhakaArea] = useState<"city" | "sub">("city");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  const [txnId, setTxnId] = useState("");
  const [senderNumber, setSenderNumber] = useState("");
  const [paySettings, setPaySettings] = useState<PaymentSettings | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [proof, setProof] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<{ code: string; amount: number; deliveryDiscount: number; kind: string } | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  // Step 11: bundle offer selected on the homepage (id kept in
  // localStorage); the discount itself is quoted server-side.
  const [bundleId, setBundleId] = useState<string | null>(null);
  const [bundleName, setBundleName] = useState("");
  const [bundleDiscount, setBundleDiscount] = useState(0);
  // Step 11: loyalty redemption. The points the customer asks to use
  // are re-clamped server-side at order insert — this state is only
  // the quote shown in the summary.
  const [loyaltyConfig, setLoyaltyConfig] = useState<LoyaltyConfig | null>(null);
  const [loyaltyBalance, setLoyaltyBalance] = useState<number | null>(null);
  const [loyaltyInput, setLoyaltyInput] = useState("");
  const [loyalty, setLoyalty] = useState<{ points: number; discount: number } | null>(null);
  const [loyaltyLoading, setLoyaltyLoading] = useState(false);
  // Step 16: gift card. The applied amount here is only a QUOTE from
  // the gift_card_quote RPC — at order insert the
  // trg_clamp_gift_card_redemption trigger re-clamps it to the card's
  // real balance, so a tampered client can never spend more than the
  // card holds.
  const [giftCardInput, setGiftCardInput] = useState("");
  const [giftCard, setGiftCard] = useState<{ code: string; amount: number; balance: number } | null>(null);
  const [giftCardLoading, setGiftCardLoading] = useState(false);

  // Capture referral code from URL or localStorage
  const [referralCode, setReferralCode] = useState("");

  useEffect(() => {
    const urlRef = searchParams.get("ref");
    if (urlRef) captureAffiliateRef(urlRef);
    const ref = urlRef || getStoredAffiliateRef();
    if (ref) setReferralCode(ref);
  }, [searchParams]);

  useEffect(() => {
    getPaymentSettings().then(setPaySettings);
  }, []);

  // Step 12: load delivery zones/districts (fails soft to null).
  useEffect(() => {
    fetchDeliveryConfig().then(setDeliveryConfig);
  }, []);

  // Step 11: pick up a bundle chosen on the homepage.
  useEffect(() => {
    try {
      const id = localStorage.getItem(ACTIVE_BUNDLE_KEY);
      if (id) {
        setBundleId(id);
        fetchActiveBundles().then((all) => {
          const found = all.find((b) => b.id === id);
          if (found) setBundleName(found.name);
        });
      }
    } catch { /* ignore */ }
  }, []);

  // Step 11: quote the bundle discount from the server whenever the
  // cart changes; 0 (silently) when the set is incomplete.
  useEffect(() => {
    if (!bundleId) { setBundleDiscount(0); return; }
    let alive = true;
    fetchBundleDiscount(bundleId, items.map((i) => ({ productId: i.product.id, quantity: i.quantity })))
      .then((d) => { if (alive) setBundleDiscount(d); });
    return () => { alive = false; };
  }, [bundleId, items]);

  // Step 11: loyalty config + balance for signed-in customers.
  useEffect(() => {
    if (!user) { setLoyaltyBalance(null); setLoyaltyConfig(null); return; }
    fetchLoyaltyConfig().then(setLoyaltyConfig);
    fetchLoyaltyBalance(user.id).then(setLoyaltyBalance);
  }, [user]);

  // Step 12: when a district is picked, its zone sets the charge and
  // ETA window; orders.city still stores the zone's legacy key
  // ('dhaka' / 'outside-dhaka') so the invoice label, admin views and
  // reseller flow keep working unchanged. No district (or no config)
  // → the legacy buttons decide, exactly the pre-step-12 behaviour.
  const selectedDistrict =
    deliveryConfig?.districts.find((d) => d.name === districtName) || null;
  const districtZone =
    deliveryConfig && selectedDistrict
      ? zoneOfDistrict(deliveryConfig, selectedDistrict)
      : null;
  const selectedZone =
    selectedDistrict?.name === "Dhaka" && dhakaArea === "sub" && deliveryConfig
      ? deliveryConfig.zones.find((z) => z.nameEn === "Sub Dhaka") || districtZone
      : districtZone;
  const effectiveCity: City = selectedZone ? selectedZone.cityKey : city;
  const deliveryCharge = selectedZone
    ? selectedZone.charge
    : city === "dhaka"
      ? LEGACY_DELIVERY.dhaka.charge
      : LEGACY_DELIVERY.outside.charge;
  const etaWindow = selectedZone
    ? { min: selectedZone.etaMinDays, max: selectedZone.etaMaxDays }
    : effectiveCity === "dhaka"
      ? { min: LEGACY_DELIVERY.dhaka.etaMinDays, max: LEGACY_DELIVERY.dhaka.etaMaxDays }
      : { min: LEGACY_DELIVERY.outside.etaMinDays, max: LEGACY_DELIVERY.outside.etaMaxDays };
  // orders.discount stays coupon-only (P9 funding semantics); bundle
  // and loyalty discounts live in their own order columns.
  const discount = coupon ? coupon.amount : 0;
  const deliveryDiscount = coupon ? coupon.deliveryDiscount : 0;
  const loyaltyDiscount = loyalty ? loyalty.discount : 0;
  const giftCardDiscount = giftCard ? giftCard.amount : 0;
  const total = Math.max(
    0,
    subtotal - discount - bundleDiscount - loyaltyDiscount - giftCardDiscount + (deliveryCharge - deliveryDiscount)
  );

  const applyCoupon = async () => {
    const code = couponInput.trim();
    if (!code) return;
    setCouponLoading(true);
    // Step 11: validate_coupon_v2 prices every type (percent/fixed
    // exactly like the original RPC, plus bogo from the cart lines
    // and free_shipping against the delivery charge).
    const { data, error } = await (supabase as any).rpc("validate_coupon_v2", {
      _code: code,
      _subtotal: subtotal,
      _delivery_charge: deliveryCharge,
      _items: items.map((i) => ({
        product_id: i.product.id,
        category: i.product.category,
        unit_price: unitPriceFor(i.product, i.quantity),
        quantity: i.quantity,
      })),
    });
    if (!error && data) {
      setCouponLoading(false);
      const amount = Number(data.discount) || 0;
      const dDisc = Number(data.delivery_discount) || 0;
      if (amount <= 0 && dDisc <= 0) {
        toast.error("এই কুপনে এই কার্টে কোনো ছাড় প্রযোজ্য নয়");
        setCoupon(null);
        return;
      }
      setCoupon({ code: code.toUpperCase(), amount, deliveryDiscount: dDisc, kind: String(data.kind || "") });
      toast.success(
        dDisc > 0 ? "কুপন প্রয়োগ হয়েছে — ডেলিভারি ফ্রি!" : `কুপন প্রয়োগ হয়েছে — ৳${amount} ছাড়!`
      );
      return;
    }
    // Fallback: the marketing migration is not live yet — use the
    // original validator (percent/fixed only), exactly as before.
    const msg = (error as any)?.message || "";
    const v2Missing = msg.includes("validate_coupon_v2") || (error as any)?.code === "PGRST202";
    if (!v2Missing) {
      setCouponLoading(false);
      const m = msg.match(/min_order:(\d+)/);
      toast.error(m ? `এই কুপনের জন্য কমপক্ষে ৳${m[1]} কেনাকাটা করতে হবে` : "কুপন কোডটি সঠিক নয় বা মেয়াদ শেষ");
      setCoupon(null);
      return;
    }
    const { data: legacy, error: legacyError } = await supabase.rpc("validate_coupon" as any, { _code: code, _subtotal: subtotal } as any);
    setCouponLoading(false);
    if (legacyError) {
      const m = legacyError.message.match(/min_order:(\d+)/);
      toast.error(m ? `এই কুপনের জন্য কমপক্ষে ৳${m[1]} কেনাকাটা করতে হবে` : "কুপন কোডটি সঠিক নয় বা মেয়াদ শেষ");
      setCoupon(null);
      return;
    }
    setCoupon({ code: code.toUpperCase(), amount: Number(legacy), deliveryDiscount: 0, kind: "" });
    toast.success(`কুপন প্রয়োগ হয়েছে — ৳${Number(legacy)} ছাড়!`);
  };

  const applyLoyalty = async () => {
    const points = Math.floor(Number(loyaltyInput));
    if (!(points > 0)) return toast.error("কত পয়েন্ট ব্যবহার করবেন লিখুন");
    setLoyaltyLoading(true);
    const quote = await fetchLoyaltyQuote(points);
    setLoyaltyLoading(false);
    if (!quote) return toast.error("পয়েন্ট এখন ব্যবহার করা যাচ্ছে না");
    if (quote.points <= 0) {
      return toast.error(
        quote.balance < quote.minPoints
          ? `পয়েন্ট ব্যবহার করতে কমপক্ষে ${quote.minPoints} পয়েন্ট লাগবে — আপনার আছে ${quote.balance}`
          : "এই পরিমাণ পয়েন্ট ব্যবহার করা যাবে না"
      );
    }
    setLoyalty({ points: quote.points, discount: quote.discount });
    toast.success(`${quote.points} পয়েন্ট প্রয়োগ হয়েছে — ৳${quote.discount} ছাড়!`);
  };

  const applyGiftCard = async () => {
    const code = giftCardInput.trim().toUpperCase();
    if (!code) return;
    setGiftCardLoading(true);
    const quote = await quoteGiftCard(code);
    setGiftCardLoading(false);
    if (!quote) {
      toast.error("গিফট কার্ড এখন ব্যবহার করা যাচ্ছে না");
      return;
    }
    if (quote.status === "pending") return toast.error("এই কার্ডের পেমেন্ট এখনো যাচাই হয়নি — কার্ড চালু হলে ব্যবহার করা যাবে");
    if (quote.status === "expired") return toast.error("এই গিফট কার্ডের মেয়াদ শেষ হয়ে গেছে");
    if (quote.status === "deactivated") return toast.error("এই গিফট কার্ডটি বন্ধ আছে");
    if (quote.status !== "active" || quote.balance <= 0) {
      return toast.error("গিফট কার্ড কোডটি সঠিক নয় অথবা ব্যালেন্স নেই");
    }
    // Quote only: cap at what's left to pay right now. The server
    // re-clamps against the live balance at order insert.
    const payable = Math.max(
      0,
      subtotal - discount - bundleDiscount - loyaltyDiscount + (deliveryCharge - deliveryDiscount)
    );
    const amount = Math.min(quote.balance, payable);
    if (amount <= 0) return toast.error("এই অর্ডারে গিফট কার্ড ব্যবহারের সুযোগ নেই");
    setGiftCard({ code, amount, balance: quote.balance });
    toast.success(`গিফট কার্ড প্রয়োগ হয়েছে — ৳${amount} কাটা হবে!`);
  };

  const removeBundle = () => {
    try { localStorage.removeItem(ACTIVE_BUNDLE_KEY); } catch { /* ignore */ }
    setBundleId(null);
    setBundleName("");
    setBundleDiscount(0);
  };
  const isPrepaid = paymentMethod !== "cod";


  if (items.length === 0) {
    return (
      <div className="container py-16 text-center">
        <h1 className="text-2xl font-display font-bold mb-4">No items to checkout</h1>
        <Link to="/products" className="text-primary hover:underline">Browse products</Link>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!fullName.trim() || !phone.trim() || !address.trim()) {
      toast.error("Please fill in all required fields");
      return;
    }

    if (!/^01\d{9}$/.test(phone.replace(/\s/g, ""))) {
      toast.error("Please enter a valid Bangladesh phone number");
      return;
    }

    if (isPrepaid) {
      if (txnId.trim().length < 6) {
        toast.error("সঠিক Transaction ID / TrxID দিন");
        return;
      }
      if (paymentMethod !== "bank" && !/^01\d{9}$/.test(senderNumber.replace(/\s/g, ""))) {
        toast.error("যে নম্বর থেকে টাকা পাঠিয়েছেন সেটি দিন");
        return;
      }
    }

    setSubmitting(true);

    try {
      // Step 5: re-check fresh stock before placing the order, so a customer
      // cannot order more than what is actually in stock (cart data may be stale).
      const { data: stockRows } = await supabase
        .from("products")
        .select("id,name,stock")
        .in("id", items.map((i) => i.product.id));
      const stockById = new Map((stockRows || []).map((r: any) => [r.id, r]));
      for (const item of items) {
        const row: any = stockById.get(item.product.id);
        const available = row ? Number(row.stock) || 0 : 0;
        if (item.quantity > available) {
          toast.error(`"${item.product.name}" — স্টকে আছে ${available}টি, আপনি ${item.quantity}টি চেয়েছেন`);
          return;
        }
      }

      const newOrderId = crypto.randomUUID();
      const orderPayload = {
        full_name: fullName.trim().slice(0, 100),
        phone: phone.trim().slice(0, 11),
        address: address.trim().slice(0, 500),
        // Step 12: city keeps the legacy zone key; the district name
        // itself travels in its own column (step12Payload below).
        city: effectiveCity,
        payment_method: paymentMethod,
        payment_status: "pending",
        payment_txn_id: isPrepaid ? txnId.trim().slice(0, 60) : null,
        payment_sender_number: isPrepaid ? senderNumber.trim().slice(0, 20) || null : null,
        payment_amount: isPrepaid ? total : null,
        payment_proof: isPrepaid ? proof : null,
        subtotal,
        discount,
        // P9: record WHICH coupon produced the discount (column added
        // by migration 20261208250000) — the commission trigger counts
        // reseller-coupon usage and funds it from the reseller's margin.
        coupon_code: coupon?.code || null,
        // Step 11: bundle + loyalty discounts in their own columns.
        // loyalty_* are re-clamped server-side by the
        // trg_clamp_loyalty_redemption trigger — the values sent
        // here are the customer's request, never the final word.
        bundle_id: bundleDiscount > 0 ? bundleId : null,
        bundle_discount: bundleDiscount > 0 ? bundleDiscount : 0,
        loyalty_points_redeemed: loyalty ? loyalty.points : 0,
        loyalty_discount: loyalty ? loyalty.discount : 0,
        delivery_charge: deliveryCharge - deliveryDiscount,
        total,
        user_id: user?.id || null,
        referral_code: referralCode || null,
        // customer_notes is newer than the generated DB types (step 4)
        customer_notes: customerNote.trim().slice(0, 500) || null,
      };
      // Step 12 columns (migration 20261208330000): district + the ETA
      // snapshot from the zone window in force right now. Sent in the
      // first insert attempt; if the columns do not exist yet the
      // insert is retried with the legacy payload — same client id,
      // so no duplicate order — and checkout never breaks.
      const now = new Date();
      const step12Payload = {
        district: selectedDistrict ? selectedDistrict.name : null,
        delivery_zone: selectedZone
          ? selectedZone.name
          : effectiveCity === "dhaka"
            ? "ঢাকা সিটি"
            : "ঢাকার বাহিরে",
        estimated_delivery_from: toISODate(addDays(now, etaWindow.min)),
        estimated_delivery_to: toISODate(addDays(now, etaWindow.max)),
      };
      // Step 16 columns (migration 20261208350000): the gift-card
      // request. gift_card_amount is re-clamped server-side by
      // trg_clamp_gift_card_redemption — what is sent here is the
      // customer's claim, never the final word.
      const step16Payload = {
        gift_card_code: giftCard ? giftCard.code : null,
        gift_card_amount: giftCard ? giftCard.amount : 0,
      };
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
      const order = { id: newOrderId, tracking_id: (tid as string) || "" };


      const orderItems = items.map((item) => ({
        order_id: order.id,
        product_id: item.product.id,
        product_name: item.product.name + (item.selectedSize ? ` (${item.selectedSize})` : ''),
        quantity: item.quantity,
        // Step 16: order_items.price stays unit × quantity, with the
        // unit price tier-aware (wholesale price breaks).
        price: unitPriceFor(item.product, item.quantity) * item.quantity,
        selected_size: item.selectedSize || null,
        // The exact gallery image the customer picked — admin packs this variant.
        selected_image: item.selectedImage || item.product.images?.[0] || null,
      }));

      const { error: itemsError } = await supabase.from("order_items").insert(orderItems);
      if (itemsError) throw itemsError;

      // Step 14: GA4 `purchase` + Meta `Purchase` with the real order
      // total. Fire-and-forget; a complete no-op unless the owner has
      // configured analytics IDs (see lib/analytics).
      void trackPurchase({
        orderId: order.id,
        total,
        items: items.map((i) => ({
          id: i.product.id,
          name: i.product.name,
          price: unitPriceFor(i.product, i.quantity),
          quantity: i.quantity,
        })),
      });

      // Affiliate attribution stays for its 30-day window (last click).
      // Step 11: the bundle was consumed by this order.
      try { localStorage.removeItem(ACTIVE_BUNDLE_KEY); } catch { /* ignore */ }

      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const orderItemsText = items
        .map((i) => {
          const line = `• ${i.product.name}${i.selectedSize ? ` (${i.selectedSize})` : ''} x${i.quantity} = ৳${unitPriceFor(i.product, i.quantity) * i.quantity}`;
          const chosenImage = i.selectedImage || i.product.images?.[0];
          const img = chosenImage ? `\n  🖼️ ছবি (এই ডিজাইনটাই দিতে হবে): ${chosenImage}` : "";
          const imgIndex = chosenImage ? (i.product.images || []).indexOf(chosenImage) : -1;
          const link = i.product.slug
            ? `\n  🔗 ${origin}/product/${i.product.slug}${imgIndex > 0 ? `?img=${imgIndex}` : ""}`
            : "";
          return line + img + link;
        })
        .join("\n");

      const message = `🛒 *New Order - Mega Multi Shop*\n\n` +
        `🔖 *Tracking ID:* ${order.tracking_id}\n` +
        `👤 *Name:* ${fullName}\n` +
        `📞 *Phone:* ${phone}\n` +
        `📍 *Address:* ${address}\n` +
        (customerNote.trim() ? `📝 *Note:* ${customerNote.trim()}\n` : "") +
        `🏙️ *City:* ${effectiveCity === "dhaka" ? "Dhaka" : "Outside Dhaka"}\n` +
        (selectedDistrict ? `📍 *District:* ${selectedDistrict.name}\n` : "") +
        `💳 *Payment:* ${paymentMethod.toUpperCase()}\n` +
        (isPrepaid ? `🧾 *TrxID:* ${txnId}\n` : "") +
        (isPrepaid && senderNumber ? `📲 *Sender:* ${senderNumber}\n` : "") +
        (isPrepaid ? `⏳ *Payment Status:* Pending verification\n` : "") +
        (referralCode ? `🔗 *Referral:* ${referralCode}\n` : "") +

        `\n📦 *Order Items:*\n${orderItemsText}\n\n` +
        `💰 Subtotal: ৳${subtotal}\n` +
        (discount > 0 ? `🎟️ Coupon ${coupon?.code}: -৳${discount}\n` : "") +
        (bundleDiscount > 0 ? `📦 Bundle${bundleName ? ` (${bundleName})` : ""}: -৳${bundleDiscount}\n` : "") +
        (loyaltyDiscount > 0 ? `🪙 Loyalty points (${loyalty?.points}): -৳${loyaltyDiscount}\n` : "") +
        (giftCardDiscount > 0 ? `🎁 Gift Card (${giftCard?.code}): -৳${giftCardDiscount}\n` : "") +
        `🚚 Delivery: ৳${deliveryCharge - deliveryDiscount}${deliveryDiscount > 0 ? " (ফ্রি ডেলিভারি কুপন)" : ""}\n` +
        `🗓️ *আনুমানিক ডেলিভারি:* ${etaWindow.min}–${etaWindow.max} দিন\n` +
        `✅ *Total: ৳${total}*`;

      const encodedMsg = encodeURIComponent(message);
      const waNumber = await getWhatsAppNumber();
      const whatsappUrl = `https://wa.me/${waNumber}?text=${encodedMsg}`;

      window.open(whatsappUrl, "_blank");
      toast.success(`Order placed! Tracking ID: ${order.tracking_id}`);
      clearCart();
      navigate("/");
    } catch (err: any) {
      console.error("Order error:", err);
      toast.error(err.message || "Failed to place order. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const legacyCityButtons = (
    <div className="flex gap-3">
      {[
        { value: "dhaka" as City, label: "ঢাকা সিটি (৳৭০)" },
        { value: "outside-dhaka" as City, label: "ঢাকার বাহিরে (৳১২০)" },
      ].map((opt) => (
        <button key={opt.value} type="button" onClick={() => setCity(opt.value)}
          className={`flex-1 py-2.5 px-3 rounded-lg text-sm font-medium border transition-colors ${
            city === opt.value ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary"
          }`}>{opt.label}</button>
      ))}
    </div>
  );

  return (
    <div className="container py-6 max-w-3xl">
      <BackButton />
      <h1 className="text-xl sm:text-2xl font-display font-bold text-foreground mb-6">Checkout</h1>

      {referralCode && (
        <div className="mb-4 px-4 py-2 rounded-lg bg-success/10 border border-success/20 text-success text-sm">
          🔗 Referral code applied: <strong>{referralCode}</strong>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-2 gap-6">
        <div className="space-y-4">
          <h2 className="font-display font-bold text-foreground">Delivery Information</h2>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Full Name *</label>
            <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring text-sm"
              placeholder="Enter your full name" required maxLength={100} />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Phone Number *</label>
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring text-sm"
              placeholder="01XXXXXXXXX" required maxLength={11} />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">ডেলিভারির ঠিকানা *</label>
            <textarea value={address} onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring text-sm"
              rows={3} placeholder="বাসা/হোল্ডিং, রোড, এলাকা" required maxLength={500} />
            <AddressNote />
          </div>
          {deliveryConfig ? (
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">জেলা (District) *</label>
              <select
                value={districtName}
                onChange={(e) => setDistrictName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring text-sm"
              >
                <option value="">— আপনার জেলা বেছে নিন —</option>
                {deliveryConfig.zones.map((zone) => (
                  <optgroup key={zone.id} label={`${zone.name} — ডেলিভারি ৳${zone.charge}`}>
                    {deliveryConfig.districts
                      .filter((d) => d.zoneId === zone.id)
                      .map((d) => (
                        <option key={d.id} value={d.name}>
                          {d.nameBn ? `${d.nameBn} (${d.name})` : d.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
              {selectedDistrict?.name === "Dhaka" && (
                <div className="mt-2 flex gap-3" role="radiogroup" aria-label="ঢাকার এলাকা">
                  {[
                    { value: "city" as const, label: "ঢাকা সিটি (৳৭০)" },
                    { value: "sub" as const, label: "সাব ঢাকা (৳১০০)" },
                  ].map((opt) => (
                    <button key={opt.value} type="button" role="radio" aria-checked={dhakaArea === opt.value}
                      onClick={() => setDhakaArea(opt.value)}
                      className={`flex-1 py-2.5 px-3 rounded-lg text-sm font-medium border transition-colors ${
                        dhakaArea === opt.value ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary"
                      }`}>{opt.label}</button>
                  ))}
                </div>
              )}
              {selectedZone ? (
                <>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    🚚 কুরিয়ার চার্জ ৳{selectedZone.charge} ({selectedZone.name}) • আনুমানিক ডেলিভারি: {selectedZone.etaMinDays}–{selectedZone.etaMaxDays} দিন
                  </p>
                  <p className="mt-1 text-[13px] font-medium text-pink-600">{COURIER_CHARGE_NOTE_BN}</p>
                </>
              ) : (
                <div className="mt-2">
                  <p className="mb-1.5 text-xs text-muted-foreground">অথবা এলাকা বেছে নিন:</p>
                  {legacyCityButtons}
                </div>
              )}
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">City *</label>
              {legacyCityButtons}
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">কমেন্টস (অপশনাল)</label>
            <textarea value={customerNote} onChange={(e) => setCustomerNote(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring text-sm"
              rows={2} placeholder="যেমন: সন্ধ্যার পর ডেলিভারি দিবেন, গিফট প্যাক করবেন" maxLength={500} />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Payment Method *</label>
            <div className="space-y-2">
              {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((value) => (
                <button key={value} type="button" onClick={() => setPaymentMethod(value)}
                  className={`w-full py-2.5 px-3 rounded-lg text-sm font-medium border text-left transition-colors ${
                    paymentMethod === value ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary"
                  }`}>{PAYMENT_LABELS[value]}</button>
              ))}
            </div>

            {isPrepaid && (
              <div className="mt-3 rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-3">
                <div className="text-sm text-foreground">
                  <p className="font-semibold mb-1">টাকা পাঠানোর তথ্য</p>
                  {paymentMethod === "bkash" && (
                    <p>bKash (Send Money): <strong>{paySettings?.bkashNumber || "…"}</strong></p>
                  )}
                  {paymentMethod === "nagad" && (
                    <p>Nagad (Send Money): <strong>{paySettings?.nagadNumber || "…"}</strong></p>
                  )}
                  {paymentMethod === "bank" && (
                    <pre className="whitespace-pre-wrap font-sans text-xs text-muted-foreground">{paySettings?.bankDetails || "…"}</pre>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    পাঠানোর পরিমাণ: <strong className="text-foreground">৳{total}</strong> — টাকা পাঠিয়ে নিচে Transaction ID দিন। অ্যাডমিন ভেরিফাই করার পর পেমেন্ট স্ট্যাটাস "Paid" হবে।
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">
                    {paymentMethod === "bank" ? "Bank Reference / TrxID *" : "TrxID *"}
                  </label>
                  <input type="text" value={txnId} onChange={(e) => setTxnId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring text-sm"
                    placeholder="যেমন: 9F7HJ2K1LM" required maxLength={60} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">পেমেন্টের স্ক্রিনশট (ঐচ্ছিক)</label>
                  <input type="file" accept="image/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return setProof(null);
                      try { setProof(await compressImage(f)); } catch { toast.error("ছবি পড়া যায়নি"); }
                    }}
                    className="w-full text-sm text-foreground file:mr-3 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-primary file:text-primary-foreground" />
                  {proof && <img src={proof} alt="Payment proof" className="mt-2 w-24 h-24 object-cover rounded border border-border" />}
                </div>
                {paymentMethod !== "bank" && (
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1">যে নম্বর থেকে পাঠিয়েছেন *</label>
                    <input type="tel" value={senderNumber} onChange={(e) => setSenderNumber(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring text-sm"
                      placeholder="01XXXXXXXXX" required maxLength={11} />
                  </div>
                )}
              </div>
            )}

          </div>
        </div>

        <div>
          <div className="bg-card rounded-lg border border-border p-5 sticky top-[98px]">
            <h2 className="font-display font-bold text-foreground mb-4">Order Summary</h2>
            <div className="space-y-2 max-h-60 overflow-y-auto mb-4">
              {items.map(({ product, quantity, selectedSize }) => (
                <div key={`${product.id}-${selectedSize || ''}`} className="flex justify-between text-sm">
                  <span className="text-muted-foreground truncate mr-2">{product.name}{selectedSize ? ` (${selectedSize})` : ''} x{quantity}</span>
                  <span className="font-medium whitespace-nowrap">৳{unitPriceFor(product, quantity) * quantity}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-2 mb-4">
              <input type="text" value={couponInput} onChange={(e) => setCouponInput(e.target.value)}
                placeholder="কুপন কোড" maxLength={30}
                className="flex-1 px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm uppercase focus:outline-none focus:ring-2 focus:ring-ring" />
              {coupon ? (
                <button type="button" onClick={() => { setCoupon(null); setCouponInput(""); }}
                  className="px-3 py-2 rounded-lg border border-border text-sm font-medium">বাতিল</button>
              ) : (
                <button type="button" onClick={applyCoupon} disabled={couponLoading}
                  className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold disabled:opacity-50">
                  {couponLoading ? "..." : "প্রয়োগ"}
                </button>
              )}
            </div>
            <div className="flex gap-2 mb-4">
              <input type="text" value={giftCardInput} onChange={(e) => setGiftCardInput(e.target.value)}
                placeholder="গিফট কার্ড কোড" maxLength={20}
                className="flex-1 px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm uppercase focus:outline-none focus:ring-2 focus:ring-ring" />
              {giftCard ? (
                <button type="button" onClick={() => { setGiftCard(null); setGiftCardInput(""); }}
                  className="px-3 py-2 rounded-lg border border-border text-sm font-medium">বাতিল</button>
              ) : (
                <button type="button" onClick={applyGiftCard} disabled={giftCardLoading}
                  className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold disabled:opacity-50">
                  {giftCardLoading ? "..." : "প্রয়োগ"}
                </button>
              )}
            </div>
            {giftCard && (
              <p className="-mt-2 mb-4 text-xs text-muted-foreground">
                🎁 কার্ড ব্যালেন্স ৳{giftCard.balance} — এই অর্ডারে ৳{giftCard.amount} ব্যবহার হবে
              </p>
            )}
            {bundleId && (
              <div className="mb-4 rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">📦 বান্ডল{bundleName ? `: ${bundleName}` : ""}</span>
                  <button type="button" onClick={removeBundle} className="text-xs text-muted-foreground underline">সরান</button>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {bundleDiscount > 0
                    ? `বান্ডল মূল্য প্রযোজ্য — ৳${bundleDiscount} ছাড় পেয়েছেন`
                    : "কার্টে বান্ডলের সব পণ্য থাকলেই বান্ডল মূল্য প্রযোজ্য হবে"}
                </p>
              </div>
            )}
            {user && loyaltyConfig?.enabled && loyaltyBalance !== null && loyaltyBalance > 0 && (
              <div className="mb-4">
                <p className="mb-1.5 text-xs text-muted-foreground">
                  🪙 আপনার লয়্যালটি পয়েন্ট: <strong className="text-foreground">{loyaltyBalance}</strong>
                  {loyaltyConfig && ` (প্রতি পয়েন্ট ৳${loyaltyConfig.pointValueTaka} ছাড়)`}
                </p>
                <div className="flex gap-2">
                  <input type="number" min="0" value={loyaltyInput} onChange={(e) => setLoyaltyInput(e.target.value)}
                    placeholder="কত পয়েন্ট ব্যবহার করবেন" maxLength={10}
                    className="flex-1 px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
                  {loyalty ? (
                    <button type="button" onClick={() => { setLoyalty(null); setLoyaltyInput(""); }}
                      className="px-3 py-2 rounded-lg border border-border text-sm font-medium">বাতিল</button>
                  ) : (
                    <button type="button" onClick={applyLoyalty} disabled={loyaltyLoading}
                      className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold disabled:opacity-50">
                      {loyaltyLoading ? "..." : "ব্যবহার"}
                    </button>
                  )}
                </div>
              </div>
            )}
            <div className="border-t border-border pt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span><span>৳{subtotal}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-primary font-medium">
                  <span>Coupon ({coupon?.code})</span><span>-৳{discount}</span>
                </div>
              )}
              {bundleDiscount > 0 && (
                <div className="flex justify-between text-primary font-medium">
                  <span>Bundle{bundleName ? ` (${bundleName})` : ""}</span><span>-৳{bundleDiscount}</span>
                </div>
              )}
              {loyaltyDiscount > 0 && (
                <div className="flex justify-between text-primary font-medium">
                  <span>Loyalty Points ({loyalty?.points})</span><span>-৳{loyaltyDiscount}</span>
                </div>
              )}
              {giftCardDiscount > 0 && (
                <div className="flex justify-between text-primary font-medium">
                  <span>Gift Card ({giftCard?.code})</span><span>-৳{giftCardDiscount}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Delivery</span>
                <span>
                  {deliveryDiscount > 0 && <span className="mr-1.5 text-muted-foreground line-through">৳{deliveryCharge}</span>}
                  ৳{deliveryCharge - deliveryDiscount}
                </span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">আনুমানিক ডেলিভারি</span>
                <span className="text-muted-foreground">{etaWindow.min}–{etaWindow.max} দিন</span>
              </div>
              <div className="border-t border-border pt-2 flex justify-between font-bold text-lg">
                <span>Total</span><span className="text-primary">৳{total}</span>
              </div>
            </div>
            <button type="submit" disabled={submitting}
              className="w-full mt-4 px-6 py-3 rounded-lg bg-gradient-primary text-primary-foreground font-bold text-sm hover:opacity-90 transition-opacity disabled:opacity-50">
              {submitting ? "Placing Order..." : "Place Order via WhatsApp"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
