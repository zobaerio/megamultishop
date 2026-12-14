import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Product } from "@/types";
import { normalizeSpecs } from "@/lib/productExtras";
import { normalizePriceTiers } from "@/lib/pricing";

// ShopBase serves product images from /public/uploads/shop/products/ — the
// /images/product/ variant 404s, so normalize any legacy URL to the live path.
export function fixImageUrl(u: string): string {
  return u.replace("shopbasebd.com/images/product/", "shopbasebd.com/public/uploads/shop/products/");
}

export function mapDbProduct(p: any): Product {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    price: p.price,
    discountPrice: p.discount_price ?? undefined,
    stock: p.stock,
    category: p.category,
    description: p.description || "",
    images: (p.images || []).map((u: string) => fixImageUrl(u)),
    rating: p.rating ?? 4.0,
    reviewCount: p.review_count ?? 0,
    sizes: p.sizes || [],
    brand: p.brand ?? null,
    brandId: p.brand_id ?? null,
    shopName: p.shop_name ?? null,
    resellerId: p.reseller_id ?? null,
    createdAt: p.created_at,
    productType: p.product_type ?? "own",
    sourcePlatform: p.source_platform ?? null,
    sourceUrl: p.source_url ?? null,
    affiliateUrl: p.affiliate_url ?? null,
    buttonText: p.button_text ?? null,
    // Step 10 extras — absent (undefined) before migration 20261208310000,
    // in which case the detail page simply renders without those sections.
    videoUrl: p.video_url ?? null,
    specifications: normalizeSpecs(p.specifications),
    tags: Array.isArray(p.tags) ? p.tags.filter((t: unknown) => typeof t === "string" && t.trim()) : [],
    warrantyInfo: p.warranty_info ?? null,
    returnInfo: p.return_info ?? null,
    // Step 16 wholesale tiers — absent before migration
    // 20261208350000, in which case the product has no tiers.
    priceTiers: normalizePriceTiers(p.price_tiers),
  };
}

export function useProductsByReseller(resellerId: string | null) {
  const { data, isLoading } = useQuery({
    queryKey: ["products", "reseller", resellerId],
    queryFn: async () => {
      if (!resellerId) return [];
      const { data } = await supabase
        .from("products")
        .select("*")
        .eq("reseller_id", resellerId)
        .order("created_at", { ascending: false });
      return (data || []).map(mapDbProduct);
    },
    enabled: !!resellerId,
    staleTime: 5 * 60 * 1000,
  });
  return { products: data || [], loading: isLoading };
}

// Light column set for list views: everything a card/grid needs, without the
// long description text (the detail page fetches its own full row by slug).
const LIST_COLUMNS =
  "id,name,slug,price,discount_price,stock,category,images,rating,review_count,sizes,brand,brand_id,shop_name,reseller_id,created_at,product_type,source_platform,source_url,affiliate_url,button_text,tags,price_tiers";
// Pre-step-9 column set: if the brands migration has not been applied
// yet, selecting brand/brand_id would error and empty the whole shop —
// fetchAllProducts falls back to this set in that case. (tags, added in
// step 10, rides the same fallback: pre-migration the tag filter just
// finds nothing.)
const LEGACY_LIST_COLUMNS =
  "id,name,slug,price,discount_price,stock,category,images,rating,review_count,sizes,shop_name,reseller_id,created_at,product_type,source_platform,source_url,affiliate_url,button_text";

async function fetchAllProducts(): Promise<Product[]> {
  // PostgREST caps each response at 1000 rows. Fetch page 1 with an exact
  // count, then pull the remaining pages IN PARALLEL — the old sequential
  // loop made the shop sit on a spinner for 5 slow round trips.
  const pageSize = 1000;
  const makeBase = (columns: string) => () =>
    supabase
      .from("products")
      .select(columns as typeof LIST_COLUMNS, { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id", { ascending: true });
  let base = makeBase(LIST_COLUMNS);
  let first = await base().range(0, pageSize - 1);
  if (first.error) {
    base = makeBase(LEGACY_LIST_COLUMNS);
    first = await base().range(0, pageSize - 1);
  }
  if (first.error || !first.data) return [];
  const rows: any[] = [...first.data];
  const total = first.count ?? rows.length;
  if (total > pageSize) {
    const ranges: Array<[number, number]> = [];
    for (let from = pageSize; from < total; from += pageSize) {
      ranges.push([from, Math.min(from + pageSize, total) - 1]);
    }
    const pages = await Promise.all(ranges.map(([a, b]) => base().range(a, b)));
    for (const pg of pages) {
      if (pg.data) rows.push(...pg.data);
    }
  }
  return rows.map(mapDbProduct);
}

export function useAllProducts() {
  const { data, isLoading } = useQuery({
    queryKey: ["products"],
    queryFn: fetchAllProducts,
    staleTime: 10 * 60 * 1000, // 10 min cache
    gcTime: 30 * 60 * 1000, // keep in memory so back-navigation is instant
  });
  return { products: data || [], loading: isLoading };
}

export interface HomepageCategoryData {
  count: number;
  images: string[];
}

export interface HomepageData {
  totalProducts: number;
  categories: Record<string, HomepageCategoryData>;
  popular: Product[];
  deals: Product[];
  hero: Record<string, string[]>;
  winter: {
    maxDiscountPct: number;
    image: string | null;
  };
}

const EMPTY_HOMEPAGE_DATA: HomepageData = {
  totalProducts: 0,
  categories: {},
  popular: [],
  deals: [],
  hero: {},
  winter: { maxDiscountPct: 0, image: null },
};

const HOMEPAGE_CACHE_KEY = "mms_homepage_cache_v1";
const HOMEPAGE_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const HOMEPAGE_CACHE_MAX_BYTES = 250_000;

interface HomepageCacheEntry {
  savedAt: number;
  data: HomepageData;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function readHomepageCache(): HomepageCacheEntry | undefined {
  try {
    const raw = localStorage.getItem(HOMEPAGE_CACHE_KEY);
    if (!raw || raw.length > HOMEPAGE_CACHE_MAX_BYTES) return undefined;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !isRecord(parsed.data)) return undefined;

    const savedAt = Number(parsed.savedAt);
    const now = Date.now();
    if (
      !Number.isFinite(savedAt) ||
      savedAt > now + 5 * 60 * 1000 ||
      now - savedAt > HOMEPAGE_CACHE_MAX_AGE_MS
    ) {
      return undefined;
    }

    const data = parsed.data;
    if (
      typeof data.totalProducts !== "number" ||
      !Number.isFinite(data.totalProducts) ||
      data.totalProducts <= 0 ||
      !isRecord(data.categories) ||
      !Array.isArray(data.popular) ||
      !Array.isArray(data.deals) ||
      !isRecord(data.hero) ||
      !isRecord(data.winter)
    ) {
      return undefined;
    }

    return { savedAt, data: data as unknown as HomepageData };
  } catch {
    return undefined;
  }
}

function writeHomepageCache(data: HomepageData) {
  if (data.totalProducts <= 0) return;
  try {
    const raw = JSON.stringify({ savedAt: Date.now(), data });
    if (raw.length <= HOMEPAGE_CACHE_MAX_BYTES) {
      localStorage.setItem(HOMEPAGE_CACHE_KEY, raw);
    }
  } catch {
    // Storage can be unavailable/full; the network result still renders.
  }
}

/**
 * Homepage-only data: one homepage_data() RPC (~10 KB on the wire)
 * instead of downloading the full 9,521-product catalogue before the
 * hero/categories/rails can render. The shop page keeps useAllProducts
 * for its client-side filtering. On RPC error this resolves to empty
 * data so sections degrade to skeletons/placeholders — it must never
 * fall back to fetching every product.
 */
export function useHomepageData() {
  // Read once per mounted hook. React Query receives the cached payload
  // as initialData with its real timestamp: repeat opens render real
  // categories/rails immediately, then stale data revalidates in the
  // background without blanking the page.
  const [cached] = useState<HomepageCacheEntry | undefined>(() => readHomepageCache());
  const { data, isLoading } = useQuery({
    queryKey: ["homepage-data"],
    initialData: cached?.data,
    initialDataUpdatedAt: cached?.savedAt,
    queryFn: async (): Promise<HomepageData> => {
      const { data, error } = await (supabase as any).rpc("homepage_data");
      // Throwing preserves cached initialData on a failed revalidation;
      // with no cache the hook below still resolves to EMPTY_HOMEPAGE_DATA.
      if (error || !data) throw error || new Error("homepage_data returned no data");

      const categories: Record<string, HomepageCategoryData> = {};
      for (const [slug, value] of Object.entries<any>(data.categories || {})) {
        categories[slug] = {
          count: Number(value?.count) || 0,
          images: Array.isArray(value?.images)
            ? value.images.filter((u: unknown) => typeof u === "string" && u).map(fixImageUrl)
            : [],
        };
      }

      const hero: Record<string, string[]> = {};
      for (const [slug, value] of Object.entries<any>(data.hero || {})) {
        hero[slug] = Array.isArray(value)
          ? value.filter((u: unknown) => typeof u === "string" && u).map(fixImageUrl)
          : [];
      }

      const homepageData: HomepageData = {
        totalProducts: Number(data.total_products) || 0,
        categories,
        popular: Array.isArray(data.popular) ? data.popular.map(mapDbProduct) : [],
        deals: Array.isArray(data.deals) ? data.deals.map(mapDbProduct) : [],
        hero,
        winter: {
          maxDiscountPct: Number(data.winter?.max_discount_pct) || 0,
          image: data.winter?.image ? fixImageUrl(data.winter.image) : null,
        },
      };
      writeHomepageCache(homepageData);
      return homepageData;
    },
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });
  return { data: data || EMPTY_HOMEPAGE_DATA, loading: isLoading };
}

/** Recently-viewed rail: fetch only the stored product IDs. */
export function useProductsByIds(ids: string[]) {
  const { data, isLoading } = useQuery({
    queryKey: ["products", "by-ids", ids],
    queryFn: async () => {
      if (ids.length === 0) return [];
      const { data, error } = await supabase
        .from("products")
        .select(LIST_COLUMNS as typeof LIST_COLUMNS)
        .in("id", ids);
      if (error || !data) return [];
      const byId = new Map(data.map((p: any) => [p.id, mapDbProduct(p)]));
      return ids
        .map((id) => byId.get(id))
        .filter((p): p is Product => !!p);
    },
    enabled: ids.length > 0,
    staleTime: 5 * 60 * 1000,
  });
  return { products: data || [], loading: ids.length > 0 && isLoading };
}

export function useFeaturedProducts(limit = 12) {
  const { data, isLoading } = useQuery({
    queryKey: ["products", "featured", limit],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("*")
        .not("discount_price", "is", null)
        .order("created_at", { ascending: false })
        .limit(limit);
      return (data || []).map(mapDbProduct).filter(p => p.discountPrice && p.discountPrice < p.price);
    },
    staleTime: 5 * 60 * 1000,
  });
  return { products: data || [], loading: isLoading };
}

export function useNewArrivals(limit = 6) {
  const { data, isLoading } = useQuery({
    queryKey: ["products", "new-arrivals", limit],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);
      return (data || []).map(mapDbProduct);
    },
    staleTime: 5 * 60 * 1000,
  });
  return { products: data || [], loading: isLoading };
}

export function useProductBySlug(slug: string) {
  const { data, isLoading } = useQuery({
    queryKey: ["product", slug],
    queryFn: async () => {
      if (!slug) return null;
      const { data } = await supabase
        .from("products")
        .select("*")
        .eq("slug", slug)
        .single();
      return data ? mapDbProduct(data) : null;
    },
    enabled: !!slug,
    staleTime: 5 * 60 * 1000,
  });
  return { product: data ?? null, loading: isLoading };
}

export function useRelatedProducts(category: string, excludeId: string) {
  const { data } = useQuery({
    queryKey: ["products", "related", category, excludeId],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("*")
        .eq("category", category)
        .neq("id", excludeId)
        .limit(6);
      return (data || []).map(mapDbProduct);
    },
    enabled: !!category,
    staleTime: 5 * 60 * 1000,
  });
  return data || [];
}
