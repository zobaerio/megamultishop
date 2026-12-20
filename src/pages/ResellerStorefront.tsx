import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Store,
  Package,
  Loader2,
  Share2,
  Link2,
  MessageCircle,
  Facebook,
  Ban,
  SearchX,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import SEO from "@/components/seo/SEO";
import BackButton from "@/components/ui/BackButton";
import { categories } from "@/data/categories";
import { logResellerClick } from "@/hooks/useReferralClick";

/**
 * Public reseller storefront — /reseller/:username (Unit B, 2026-12-14).
 * Also serves the legacy /shop/:shopname route (ShopPage re-exports this).
 *
 * Shop lookup (DB contract, Unit A): reseller_shops by username, falling
 * back to a shop_name slug match so pre-username shops keep working.
 * Products: the reseller's own products (products.reseller_id) plus every
 * product they priced in reseller_prices; legacy shops without a user row
 * fall back to products.shop_name. Display price = reseller custom price
 * when set, else the shop price (discount_price ?? price).
 * Product click → /product/<slug>?ref=<username> + log_reseller_click.
 */

type Shop = {
  user_id: string | null;
  shop_name: string | null;
  username?: string | null;
  description?: string | null;
  avatar_url?: string | null;
  banner_url?: string | null;
  is_suspended?: boolean | null;
};

type StoreProduct = {
  id: string;
  name: string;
  slug: string;
  price: number;
  discount_price: number | null;
  stock: number;
  category: string;
  images: string[] | null;
  rating: number | null;
  review_count: number | null;
  customPrice: number | null;
};

const PRODUCT_COLS =
  "id,name,slug,price,discount_price,stock,category,images,rating,review_count,created_at";

export function slugifyShopName(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u0980-\u09FF]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const categoryLabels = new Map<string, string>();
for (const c of categories) {
  categoryLabels.set(c.slug, c.name);
  for (const sub of c.subcategories || []) categoryLabels.set(sub.slug, sub.name);
}
function categoryLabel(slug: string): string {
  return (
    categoryLabels.get(slug) ||
    slug.replace(/-/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase())
  );
}

const fmt = (n: number) => `৳${Math.round(n).toLocaleString("bn-BD")}`;

async function fetchShop(param: string): Promise<Shop | null> {
  // 1) Contract lookup: by username. Errors (column not live yet) fall through.
  try {
    const { data, error } = await (supabase.from("reseller_shops") as any)
      .select("*")
      .eq("username", param)
      .maybeSingle();
    if (!error && data) return data as Shop;
  } catch {
    /* fall through to slug match */
  }
  // 2) Fallback: shop_name slug match (covers legacy /shop/:shopname links).
  const { data: shops } = await (supabase.from("reseller_shops") as any)
    .select("*")
    .limit(500);
  const list = (shops || []) as Shop[];
  const wanted = slugifyShopName(param);
  return (
    list.find(
      (s) =>
        (s.username && slugifyShopName(s.username) === wanted) ||
        (s.shop_name && slugifyShopName(s.shop_name) === wanted) ||
        s.shop_name === param,
    ) ?? null
  );
}

async function fetchProducts(shop: Shop | null, param: string) {
  const byId = new Map<string, StoreProduct>();
  const add = (rows: any[], custom?: Map<string, number>) => {
    for (const p of rows || []) {
      const existing = byId.get(p.id);
      byId.set(p.id, {
        ...p,
        customPrice:
          custom?.get(p.id) ?? existing?.customPrice ?? null,
      } as StoreProduct);
    }
  };

  if (shop?.user_id) {
    // Products the reseller priced themselves (their storefront catalogue).
    const { data: priceRows } = await (supabase as any).from("reseller_prices")
      .select("product_id, custom_price")
      .eq("reseller_id", shop.user_id);
    const custom = new Map<string, number>(
      (priceRows || []).map((r: any) => [r.product_id, Number(r.custom_price)]),
    );
    if (custom.size > 0) {
      const { data } = await supabase
        .from("products")
        .select(PRODUCT_COLS)
        .in("id", Array.from(custom.keys()))
        .order("created_at", { ascending: false });
      add(data || [], custom);
    }
    // The reseller's own submitted products.
    const { data: own } = await supabase
      .from("products")
      .select(PRODUCT_COLS)
      .eq("reseller_id", shop.user_id)
      .order("created_at", { ascending: false });
    add(own || [], custom);
  }

  // Legacy path: no user row (or nothing priced yet) — match by shop_name,
  // which is how /shop/:shopname sourced products before this page existed.
  if (byId.size === 0) {
    const name = shop?.shop_name || param;
    const { data } = await supabase
      .from("products")
      .select(PRODUCT_COLS)
      .eq("shop_name", name)
      .order("created_at", { ascending: false });
    add(data || []);
  }

  return Array.from(byId.values());
}

export default function ResellerStorefront() {
  const params = useParams<{ username?: string; shopname?: string }>();
  const param = decodeURIComponent(params.username || params.shopname || "");
  const [activeCategory, setActiveCategory] = useState<string>("all");

  const { data, isLoading } = useQuery({
    queryKey: ["reseller-storefront", param],
    queryFn: async () => {
      const shop = await fetchShop(param);
      if (shop?.is_suspended) return { shop, products: [] as StoreProduct[] };
      const products = await fetchProducts(shop, param);
      return { shop, products };
    },
    enabled: !!param,
    staleTime: 2 * 60 * 1000,
  });

  const shop = data?.shop ?? null;
  const products = useMemo(() => data?.products ?? [], [data]);
  const shopName = shop?.shop_name || param;
  const ref = shop?.username || slugifyShopName(shopName) || param;
  const shopUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/reseller/${encodeURIComponent(ref)}`
      : `/reseller/${encodeURIComponent(ref)}`;

  const categoryChips = useMemo(() => {
    const seen = new Map<string, number>();
    for (const p of products) {
      if (p.category) seen.set(p.category, (seen.get(p.category) || 0) + 1);
    }
    return Array.from(seen.entries()).sort((a, b) => b[1] - a[1]);
  }, [products]);

  const visible =
    activeCategory === "all"
      ? products
      : products.filter((p) => p.category === activeCategory);

  const shareText = `${shopName} — Mega Multi Shop-এ আমার শপ থেকে কিনুন: ${shopUrl}`;
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shopUrl);
      toast.success("শপের লিংক কপি হয়েছে!");
    } catch {
      toast.error("লিংক কপি করা যায়নি — লিংকটি ম্যানুয়ালি কপি করুন");
    }
  };

  if (isLoading) {
    return (
      <div className="container py-16 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  // Suspended shop: honest unavailable message, no products, no share.
  if (shop?.is_suspended) {
    return (
      <div className="container py-10 overflow-x-clip">
        <BackButton />
        <div className="mx-auto mt-6 max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-card">
          <Ban className="mx-auto h-12 w-12 text-muted-foreground/50" />
          <h1 className="mt-4 font-display text-xl font-bold text-foreground">
            এই শপটি সাময়িকভাবে বন্ধ আছে
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {shopName} শপটি এই মুহূর্তে চালু নেই। অন্য প্রোডাক্ট দেখতে Mega
            Multi Shop-এর মূল ক্যাটালগ ঘুরে দেখুন।
          </p>
          <Link
            to="/products"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#FF5722] px-6 py-2.5 text-sm font-bold text-white hover:opacity-90"
          >
            সব প্রোডাক্ট দেখুন
          </Link>
        </div>
      </div>
    );
  }

  // Unknown shop with no products: not-found state (not a fake shop).
  if (!shop && products.length === 0) {
    return (
      <div className="container py-10 overflow-x-clip">
        <BackButton />
        <div className="mx-auto mt-6 max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-card">
          <SearchX className="mx-auto h-12 w-12 text-muted-foreground/50" />
          <h1 className="mt-4 font-display text-xl font-bold text-foreground">
            শপটি খুঁজে পাওয়া যায়নি
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            এই নামে কোনো রিসেলার শপ নেই, অথবা লিংকটি ভুল। লিংকটি যাচাই করে
            আবার চেষ্টা করুন।
          </p>
          <Link
            to="/products"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#FF5722] px-6 py-2.5 text-sm font-bold text-white hover:opacity-90"
          >
            সব প্রোডাক্ট দেখুন
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-x-clip">
      <SEO
        title={`${shopName} — রিসেলার শপ`}
        description={
          shop?.description ||
          `${shopName} শপের প্রোডাক্ট Mega Multi Shop-এ — ক্যাশ অন ডেলিভারিসহ সারাদেশে ডেলিভারি।`
        }
        path={`/reseller/${encodeURIComponent(ref)}`}
        image={shop?.banner_url || shop?.avatar_url || undefined}
      />
      <div className="container pt-6">
        <BackButton />
      </div>

      {/* Profile header */}
      <section className="container pt-4">
        <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-card">
          {shop?.banner_url ? (
            <img
              src={shop.banner_url}
              alt={`${shopName} ব্যানার`}
              className="h-28 w-full object-cover sm:h-44"
            />
          ) : (
            <div className="h-20 w-full bg-[linear-gradient(120deg,#FF5722,#e53935)] sm:h-28" />
          )}
          <div className="px-5 pb-5 sm:px-7 sm:pb-6">
            <div className="flex items-start gap-4">
              {shop?.avatar_url ? (
                <img
                  src={shop.avatar_url}
                  alt={shopName}
                  className="-mt-9 h-[4.5rem] w-[4.5rem] shrink-0 rounded-full border-4 border-card object-cover sm:-mt-11 sm:h-24 sm:w-24"
                />
              ) : (
                <span className="-mt-9 flex h-[4.5rem] w-[4.5rem] shrink-0 items-center justify-center rounded-full border-4 border-card bg-[#FF5722] text-white sm:-mt-11 sm:h-24 sm:w-24">
                  <Store className="h-8 w-8 sm:h-10 sm:w-10" />
                </span>
              )}
              <div className="min-w-0 pt-2.5">
                <h1 className="truncate font-display text-xl font-extrabold text-foreground sm:text-2xl">
                  {shopName}
                </h1>
                <p className="truncate text-sm text-muted-foreground">
                  @{ref} • {products.length.toLocaleString("bn-BD")}টি প্রোডাক্ট
                </p>
              </div>
            </div>
            {shop?.description && (
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">
                {shop.description}
              </p>
            )}

            {/* Share */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <Share2 className="h-3.5 w-3.5" /> শপ শেয়ার করুন:
              </span>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366]/15 px-3.5 py-1.5 text-xs font-bold text-[#128C4B] hover:bg-[#25D366]/25"
              >
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </a>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shopUrl)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1877F2]/10 px-3.5 py-1.5 text-xs font-bold text-[#1877F2] hover:bg-[#1877F2]/20"
              >
                <Facebook className="h-3.5 w-3.5" /> Facebook
              </a>
              <a
                href={`fb-messenger://share/?link=${encodeURIComponent(shopUrl)}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0084FF]/10 px-3.5 py-1.5 text-xs font-bold text-[#0084FF] hover:bg-[#0084FF]/20"
              >
                <MessageCircle className="h-3.5 w-3.5" /> Messenger
              </a>
              <button
                onClick={copyLink}
                className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3.5 py-1.5 text-xs font-bold text-foreground hover:bg-muted/70"
              >
                <Link2 className="h-3.5 w-3.5" /> লিংক কপি
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Category chips */}
      {categoryChips.length > 1 && (
        <section className="container pt-5">
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
            <button
              onClick={() => setActiveCategory("all")}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                activeCategory === "all"
                  ? "bg-[#FF5722] text-white"
                  : "border border-border bg-card text-foreground hover:border-[#FF5722]/50"
              }`}
            >
              সব প্রোডাক্ট
            </button>
            {categoryChips.map(([slug, count]) => (
              <button
                key={slug}
                onClick={() => setActiveCategory(slug)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                  activeCategory === slug
                    ? "bg-[#FF5722] text-white"
                    : "border border-border bg-card text-foreground hover:border-[#FF5722]/50"
                }`}
              >
                {categoryLabel(slug)} ({count.toLocaleString("bn-BD")})
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Product grid: 3-col phone → 6-col desktop */}
      <section className="container px-2 sm:px-4 py-6 pb-12">
        {visible.length > 0 ? (
          <div className="grid grid-cols-3 gap-1 sm:gap-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {visible.map((p) => {
              const shopPrice = p.discount_price ?? p.price;
              const displayPrice = p.customPrice ?? shopPrice;
              const strike =
                p.customPrice == null && p.discount_price != null
                  ? p.price
                  : null;
              const img = (p.images || []).filter(Boolean)[0];
              return (
                <Link
                  key={p.id}
                  to={`/product/${p.slug}?ref=${encodeURIComponent(ref)}`}
                  onClick={() => logResellerClick(ref, p.id, "storefront")}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-card transition-all hover:-translate-y-1 hover:border-[#FF5722]/40"
                >
                  <div className="relative aspect-square overflow-hidden bg-muted">
                    {img ? (
                      <img
                        src={img}
                        alt={p.name}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-muted-foreground">
                        <Package className="h-10 w-10 opacity-40" />
                        <span className="line-clamp-2 text-center text-xs opacity-60">
                          {p.name}
                        </span>
                      </div>
                    )}
                    {p.stock === 0 && (
                      <div className="absolute inset-0 flex items-center justify-center bg-foreground/50">
                        <span className="rounded-full bg-card px-3 py-1 text-sm font-bold text-foreground">
                          স্টক শেষ
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-2 sm:p-3">
                    <h3 className="line-clamp-2 min-h-[1.9rem] text-[11px] font-medium leading-snug text-foreground group-hover:text-[#e64a19] sm:min-h-[2.5rem] sm:text-sm">
                      {p.name}
                    </h3>
                    <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
                      <span className="whitespace-nowrap text-[13px] font-extrabold text-[#e64a19] sm:text-base">
                        {fmt(displayPrice)}
                      </span>
                      {strike != null && strike > displayPrice && (
                        <span className="whitespace-nowrap text-[10px] text-muted-foreground line-through sm:text-xs">
                          {fmt(strike)}
                        </span>
                      )}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-border bg-card py-16 text-center">
            <Package className="mx-auto mb-3 h-12 w-12 text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">
              {products.length === 0
                ? "এই শপে এখনো কোনো প্রোডাক্ট যোগ হয়নি"
                : "এই ক্যাটেগরিতে কোনো প্রোডাক্ট নেই"}
            </p>
            <Link
              to="/products"
              className="mt-3 inline-block text-sm font-semibold text-primary hover:underline"
            >
              সব প্রোডাক্ট দেখুন
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
