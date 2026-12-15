import { useMemo, useState } from "react";
import { thumbUrl } from "@/lib/imageThumb";
import { Link } from "react-router-dom";
import { Check, Loader2, ShoppingCart } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { mapDbProduct, useRelatedProducts } from "@/hooks/useProducts";
import { useCart } from "@/context/CartContext";
import {
  FBT_MIN_SHARED_ORDERS,
  effectivePrice,
  fetchProductsByIds,
  useFrequentlyBought,
} from "@/lib/productExtras";
import type { Product } from "@/types";
import { toast } from "sonner";

// Roadmap step 10: Frequently Bought Together.
//
// HONESTY RULE: the "একসাথে প্রায়ই কেনা হয়" heading is used ONLY
// when the frequently_bought_together RPC returns real co-purchase
// data — a companion product that shared at least
// FBT_MIN_SHARED_ORDERS real (non-cancelled) orders with this one.
// When the data is too sparse (the normal case for a young shop), the
// section falls back to popular products from the same category and
// is labelled exactly that — জনপ্রিয় পণ্য — never as bought-together.

interface BoughtTogetherProps {
  product: Product;
  /** Size currently selected on the detail page (for the main product). */
  mainSize?: string;
}

interface Companion {
  product: Product;
  coOrders?: number;
}

export default function BoughtTogether({ product, mainSize }: BoughtTogetherProps) {
  const { addToCart } = useCart();
  const { data: coPurchases, isLoading: coLoading } = useFrequentlyBought(product.id, 6);

  const realIds = useMemo(
    () =>
      (coPurchases || [])
        .filter((c) => c.coOrders >= FBT_MIN_SHARED_ORDERS)
        .map((c) => c.productId),
    [coPurchases]
  );

  const { data: realProducts } = useQuery({
    queryKey: ["fbt-products", realIds.join(",")],
    queryFn: async () => (await fetchProductsByIds(realIds)).map(mapDbProduct),
    enabled: realIds.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  // Fallback pool: same category, most-reviewed first (the shop's
  // existing "best selling" proxy), in stock only.
  const related = useRelatedProducts(product.category || "", product.id || "");
  const fallbackCompanions: Companion[] = useMemo(
    () =>
      [...related]
        .filter((p) => p.stock > 0)
        .sort((a, b) => b.reviewCount - a.reviewCount || b.rating - a.rating)
        .slice(0, 3)
        .map((p) => ({ product: p })),
    [related]
  );

  const realCompanions: Companion[] = useMemo(() => {
    if (!realProducts || realIds.length === 0) return [];
    const byId = new Map(realProducts.map((p) => [p.id, p]));
    const out: Companion[] = [];
    for (const c of coPurchases || []) {
      if (c.coOrders < FBT_MIN_SHARED_ORDERS) continue;
      const p = byId.get(c.productId);
      if (p && p.stock > 0) out.push({ product: p, coOrders: c.coOrders });
      if (out.length >= 3) break;
    }
    return out;
  }, [realProducts, realIds, coPurchases]);

  const isReal = realCompanions.length > 0;
  const companions = isReal ? realCompanions : fallbackCompanions;

  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [sizes, setSizes] = useState<Record<string, string>>({});
  // Default: every companion checked. Derived once companions settle.
  const [initializedFor, setInitializedFor] = useState<string>("");
  if (companions.length > 0 && initializedFor !== product.id + (isReal ? ":real" : ":pop")) {
    setInitializedFor(product.id + (isReal ? ":real" : ":pop"));
    setChecked(new Set(companions.map((c) => c.product.id)));
    const sz: Record<string, string> = {};
    for (const c of companions) {
      if (c.product.sizes?.length) sz[c.product.id] = c.product.sizes[0];
    }
    setSizes(sz);
  }

  if (coLoading) {
    return (
      <section className="mb-12 flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> লোড হচ্ছে…
      </section>
    );
  }
  if (companions.length === 0) return null;

  const toggle = (id: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const chosen = companions.filter((c) => checked.has(c.product.id));
  const total = effectivePrice(product) + chosen.reduce((s, c) => s + effectivePrice(c.product), 0);

  const handleAddAll = () => {
    if (product.sizes && product.sizes.length > 0 && !mainSize) {
      toast.error("Please select a size");
      return;
    }
    addToCart(product, 1, mainSize, product.images?.[0]);
    for (const c of chosen) {
      addToCart(c.product, 1, sizes[c.product.id], c.product.images?.[0]);
    }
    toast.success(`মোট ${1 + chosen.length}টি পণ্য কার্টে যোগ হয়েছে!`);
  };

  const renderRow = (p: Product, opts: { fixed?: boolean; coOrders?: number }) => (
    <div key={p.id} className="flex items-center gap-3 rounded-xl border border-border bg-card p-2.5">
      {!opts.fixed ? (
        <button
          onClick={() => toggle(p.id)}
          aria-label={checked.has(p.id) ? "বাদ দিন" : "যোগ করুন"}
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors ${
            checked.has(p.id) ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background"
          }`}
        >
          {checked.has(p.id) && <Check className="h-3.5 w-3.5" />}
        </button>
      ) : (
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 border-primary bg-primary text-primary-foreground">
          <Check className="h-3.5 w-3.5" />
        </span>
      )}
      <Link to={`/product/${p.slug}`} className="shrink-0">
        {p.images?.[0] ? (
          <img src={thumbUrl(p.images[0], 200)} alt={p.name} loading="lazy" className="h-12 w-12 rounded-lg border border-border object-cover" />
        ) : (
          <span className="flex h-12 w-12 items-center justify-center rounded-lg border border-border bg-muted px-1 text-center text-[8px] text-muted-foreground line-clamp-2">{p.name}</span>
        )}
      </Link>
      <div className="min-w-0 flex-1">
        <Link to={`/product/${p.slug}`} className="line-clamp-1 text-sm font-medium text-foreground hover:text-primary">
          {p.name}
        </Link>
        <p className="text-xs text-muted-foreground">
          ৳{effectivePrice(p).toLocaleString("en-IN")}
          {p.discountPrice && (
            <span className="ml-1.5 line-through">৳{p.price.toLocaleString("en-IN")}</span>
          )}
          {opts.coOrders != null && (
            <span className="ml-1.5 text-success">• {opts.coOrders}টি অর্ডারে একসাথে কেনা</span>
          )}
        </p>
      </div>
      {!opts.fixed && p.sizes && p.sizes.length > 0 && (
        <select
          value={sizes[p.id] || p.sizes[0]}
          onChange={(e) => setSizes((prev) => ({ ...prev, [p.id]: e.target.value }))}
          className="shrink-0 rounded-lg border border-input bg-background px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          aria-label={`${p.name} এর সাইজ`}
        >
          {p.sizes.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      )}
    </div>
  );

  return (
    <section className="mb-12">
      <h2 className="mb-1 font-display text-lg font-bold text-foreground">
        {isReal ? "একসাথে প্রায়ই কেনা হয় — Frequently Bought Together" : "একই ক্যাটাগরির জনপ্রিয় পণ্য"}
      </h2>
      <p className="mb-4 text-xs text-muted-foreground">
        {isReal
          ? "আমাদের আসল অর্ডারের তথ্য অনুযায়ী এই পণ্যগুলো একসাথে কেনা হয়েছে।"
          : "এই ক্যাটাগরির সবচেয়ে জনপ্রিয় পণ্যগুলো — চাইলে একসাথে কার্টে যোগ করুন।"}
      </p>
      <div className="space-y-2">
        {renderRow(product, { fixed: true })}
        {companions.map((c) => renderRow(c.product, { coOrders: c.coOrders }))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted-foreground">
          মোট ({1 + chosen.length}টি পণ্য):{" "}
          <span className="font-display text-xl font-extrabold text-primary">৳{total.toLocaleString("en-IN")}</span>
        </p>
        <button
          onClick={handleAddAll}
          className="flex flex-1 items-center justify-center gap-2 rounded-full bg-gradient-primary px-4 py-3 text-sm font-bold text-white shadow-hover sm:flex-none sm:px-6"
        >
          <ShoppingCart className="h-4 w-4" />
          সব একসাথে কার্টে যোগ করুন
        </button>
      </div>
    </section>
  );
}
