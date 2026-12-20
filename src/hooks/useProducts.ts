import { useState } from "react";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Product } from "@/types";
import { normalizeSpecs } from "@/lib/productExtras";
import { normalizePriceTiers } from "@/lib/pricing";

/**
 * Homepage rotation seed (owner request 2026-12-15: homepage
 * products must keep changing every visit/refresh, cycling through
 * the whole catalogue). One seed per page load, reused for load-more
 * pagination so pages never duplicate/skip within a session; the
 * Home button rotates it for a fresh selection on soft refresh.
 * Passed to mixed_products()/homepage_data() as p_seed.
 */
let homepageSeed = Math.random().toString(36).slice(2) + Date.now().toString(36);

export function getHomepageSeed(): string {
  return homepageSeed;
}

export function rotateHomepageSeed(): string {
  homepageSeed = Math.random().toString(36).slice(2) + Date.now().toString(36);
  return homepageSeed;
}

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
    sku: p.sku ?? null,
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
        .select(LIST_COLUMNS as typeof LIST_COLUMNS)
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
 * hero/categories/rails can render. The shop page uses server-side
 * pagination (useProductsPage) plus these category counts/photos for
 * its subcategory tiles. On RPC error this resolves to empty
 * data so sections degrade to skeletons/placeholders — it must never
 * fall back to fetching every product.
 */
export function useHomepageData() {
  // Read once per mounted hook. React Query receives the cached payload
  // as initialData with its real timestamp: repeat opens render real
  // categories/rails immediately, then stale data revalidates in the
  // background without blanking the page.
  const [cached] = useState<HomepageCacheEntry | undefined>(() => readHomepageCache());
  const seed = getHomepageSeed();
  const { data, isLoading } = useQuery({
    queryKey: ["homepage-data", seed],
    initialData: cached?.data,
    // 0 = always revalidate in the background on first mount of a
    // page load, so the deals/popular rails rotate per visit; the
    // cached snapshot still paints categories/hero instantly.
    initialDataUpdatedAt: 0,
    queryFn: async (): Promise<HomepageData> => {
      const { data, error } = await (supabase as any).rpc("homepage_data", {
        p_seed: seed,
      });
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
        .select(LIST_COLUMNS as typeof LIST_COLUMNS)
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
        .select(LIST_COLUMNS as typeof LIST_COLUMNS)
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
        .select(LIST_COLUMNS as typeof LIST_COLUMNS)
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

/**
 * Shop grid: server-side filtered/sorted pagination (2026-12-14).
 * Replaces downloading all 9,521 products before the shop/category
 * page could render. Every filter the old client-side code applied is
 * translated to PostgREST here, using the generated sell_price /
 * discount_pct columns (migration 20261214210000):
 *   sell price = discount_price ?? price; discount % likewise.
 * Search matches name/category/brand (the old code also tested
 * description, but LIST_COLUMNS never fetched it, so it never matched;
 * product-id substring search only applies to a full UUID now).
 */
export type ShopSortKey =
  | "newest"
  | "price-asc"
  | "price-desc"
  | "discount"
  | "popular"
  | "best-selling";

export interface ProductsPageParams {
  /** Group slug + subcategory slugs, or [subcategory]; null = whole shop. */
  categorySlugs: string[] | null;
  search: string;
  tag: string;
  sort: ShopSortKey;
  priceMin: number | null;
  priceMax: number | null;
  brandIds: string[];
  sizes: string[];
  minRating: number;
  minDiscount: number;
  inStockOnly: boolean;
  /** Pages to fetch in the first request (?show= restore), capped by caller. */
  initialPages: number;
}

export const PRODUCTS_PAGE_SIZE = 48;

interface ProductsPage {
  items: Product[];
  total: number;
  nextOffset: number | null;
  /** Fuzzy search: corrected term when the typed spelling matched nothing. */
  suggestion?: string | null;
  fuzzy?: boolean;
}

/**
 * Fuzzy search page (owner 2026-12-15): misspelled names still find the
 * product. search_products_page RPC (pg_trgm + synonym normalizer:
 * hudi/hodie/হুডি -> hoodie) returns ranked ids with all shop filters
 * applied; rows are then fetched by id and restored to rank order.
 * Returns null on RPC error so the caller falls back to plain ilike.
 */
async function fetchFuzzySearchPage(
  params: ProductsPageParams,
  offset: number,
  limit: number
): Promise<ProductsPage | null> {
  const { data, error } = await (supabase as any).rpc("search_products_page", {
    _q: params.search.trim(),
    _slugs:
      params.categorySlugs && params.categorySlugs.length > 0
        ? params.categorySlugs
        : null,
    _tag: params.tag.trim() || null,
    _sort: params.sort,
    _price_min: params.priceMin,
    _price_max: params.priceMax,
    _brand_ids: params.brandIds.length > 0 ? params.brandIds : null,
    _sizes: params.sizes.length > 0 ? params.sizes : null,
    _min_rating: params.minRating,
    _min_discount: params.minDiscount,
    _in_stock_only: params.inStockOnly,
    _offset: offset,
    _limit: limit,
  });
  if (error || !data) return null;
  const ids: string[] = Array.isArray(data.ids) ? data.ids : [];
  const total = Number(data.total) || 0;
  let items: Product[] = [];
  if (ids.length > 0) {
    const { data: rows, error: rowError } = await supabase
      .from("products")
      .select(LIST_COLUMNS as typeof LIST_COLUMNS)
      .in("id", ids);
    if (rowError) return null;
    const byId = new Map((rows || []).map((r: any) => [r.id, r]));
    items = ids
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map(mapDbProduct);
  }
  return {
    items,
    total,
    nextOffset: offset + ids.length < total ? offset + ids.length : null,
    suggestion: data.suggestion || null,
    fuzzy: !!data.fuzzy,
  };
}

function escapeIlike(q: string): string {
  // Strip PostgREST or() delimiters and ilike wildcards from user input.
  return q.replace(/[%_\\,()"]/g, " ").replace(/\s+/g, " ").trim();
}

async function fetchProductsPage(
  params: ProductsPageParams,
  offset: number,
  limit: number
): Promise<ProductsPage> {
  // Any typed search goes through the fuzzy RPC (exact matches rank
  // first inside it); plain ilike below is only an error fallback.
  if (params.search.trim()) {
    const fuzzy = await fetchFuzzySearchPage(params, offset, limit);
    if (fuzzy) return fuzzy;
  }
  let query: any = supabase
    .from("products")
    .select(LIST_COLUMNS as typeof LIST_COLUMNS, { count: "exact" });

  if (params.categorySlugs && params.categorySlugs.length > 0) {
    query = query.in("category", params.categorySlugs);
  }
  const q = escapeIlike(params.search.trim().toLowerCase());
  if (q) {
    const pattern = `%${q}%`;
    const clauses = [
      `name.ilike.${pattern}`,
      `category.ilike.${pattern}`,
      `brand.ilike.${pattern}`,
    ];
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(q)) {
      clauses.push(`id.eq.${q}`);
    }
    query = query.or(clauses.join(","));
  }
  const tag = params.tag.trim();
  if (tag) {
    const variants = [...new Set([tag, tag.toLowerCase(), tag.toUpperCase()])];
    query = query.overlaps("tags", variants);
  }
  if (params.priceMin !== null) query = query.gte("sell_price", params.priceMin);
  if (params.priceMax !== null) query = query.lte("sell_price", params.priceMax);
  if (params.brandIds.length > 0) query = query.in("brand_id", params.brandIds);
  if (params.sizes.length > 0) query = query.overlaps("sizes", params.sizes);
  if (params.minRating > 0) query = query.gte("rating", params.minRating);
  if (params.minDiscount > 0) query = query.gte("discount_pct", params.minDiscount);
  if (params.inStockOnly) query = query.gt("stock", 0);

  switch (params.sort) {
    case "price-asc":
      query = query.order("sell_price", { ascending: true });
      break;
    case "price-desc":
      query = query.order("sell_price", { ascending: false });
      break;
    case "discount":
      query = query.order("discount_pct", { ascending: false });
      break;
    case "popular":
      query = query
        .order("rating", { ascending: false })
        .order("review_count", { ascending: false });
      break;
    case "best-selling":
      query = query
        .order("review_count", { ascending: false })
        .order("rating", { ascending: false });
      break;
    default:
      query = query.order("created_at", { ascending: false });
  }
  query = query.order("id", { ascending: true }).range(offset, offset + limit - 1);

  const { data, count, error } = await query;
  if (error) throw error;
  const items = (data || []).map(mapDbProduct);
  const total = count ?? items.length;
  const nextOffset = offset + items.length < total ? offset + items.length : null;
  return { items, total, nextOffset };
}

export function useProductsPage(params: ProductsPageParams) {
  const initialLimit = PRODUCTS_PAGE_SIZE * Math.max(1, params.initialPages);
  const query = useInfiniteQuery({
    queryKey: [
      "products-page",
      params.categorySlugs,
      params.search,
      params.tag,
      params.sort,
      params.priceMin,
      params.priceMax,
      params.brandIds,
      params.sizes,
      params.minRating,
      params.minDiscount,
      params.inStockOnly,
    ],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      fetchProductsPage(
        params,
        pageParam,
        pageParam === 0 ? initialLimit : PRODUCTS_PAGE_SIZE
      ),
    getNextPageParam: (lastPage) => lastPage.nextOffset,
    placeholderData: keepPreviousData,
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
  const products = query.data?.pages.flatMap((p) => p.items) ?? [];
  const total = query.data?.pages[0]?.total ?? null;
  return {
    products,
    total,
    suggestion: query.data?.pages[0]?.suggestion ?? null,
    fuzzy: query.data?.pages[0]?.fuzzy ?? false,
    loading: query.isLoading,
    fetching: query.isFetching,
    hasMore: !!query.hasNextPage,
    loadMore: () => {
      if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage();
    },
    loadingMore: query.isFetchingNextPage,
  };
}

export interface ShopFacets {
  sizes: string[];
  priceBounds: { min: number; max: number };
  brandIds: Set<string>;
}

const EMPTY_FACETS: ShopFacets = {
  sizes: [],
  priceBounds: { min: 0, max: 0 },
  brandIds: new Set(),
};

/** Filter-panel options for the current category scope (shop_facets RPC). */
export function useShopFacets(categorySlugs: string[] | null) {
  const { data } = useQuery({
    queryKey: ["shop-facets", categorySlugs],
    queryFn: async (): Promise<ShopFacets> => {
      const { data, error } = await (supabase as any).rpc("shop_facets", {
        _slugs: categorySlugs && categorySlugs.length > 0 ? categorySlugs : null,
      });
      if (error || !data) return EMPTY_FACETS;
      const sizeOrder = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];
      const sizes = (Array.isArray(data.sizes) ? data.sizes : [])
        .filter((s: unknown): s is string => typeof s === "string" && !!s)
        .sort((a: string, b: string) => {
          const ia = sizeOrder.indexOf(a.toUpperCase());
          const ib = sizeOrder.indexOf(b.toUpperCase());
          if (ia !== -1 && ib !== -1) return ia - ib;
          if (ia !== -1) return -1;
          if (ib !== -1) return 1;
          return a.localeCompare(b, undefined, { numeric: true });
        });
      return {
        sizes,
        priceBounds: {
          min: Number(data.min_price) || 0,
          max: Number(data.max_price) || 0,
        },
        brandIds: new Set(
          Array.isArray(data.brand_ids)
            ? data.brand_ids.filter((x: unknown): x is string => typeof x === "string")
            : []
        ),
      };
    },
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });
  return data || EMPTY_FACETS;
}

/**
 * Mixed-category homepage feed (owner request 2026-12-14): products
 * interleaved across ALL categories via the mixed_products() RPC —
 * one product per category per round, newest first within category.
 * Powers both the জনপ্রিয় rail (first 12) and the "সব ক্যাটাগরির
 * প্রোডাক্ট" grid below it (the rest, load-more pages of 24), so the
 * homepage never shows one category's products only. One small RPC
 * per page; separate from the homepage_data SWR cache.
 */
export const MIXED_PAGE_SIZE = 24;

export function useMixedProducts() {
  const seed = getHomepageSeed();
  const query = useInfiniteQuery({
    queryKey: ["mixed-products", seed],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await (supabase as any).rpc("mixed_products", {
        p_page: pageParam,
        p_page_size: MIXED_PAGE_SIZE,
        p_seed: seed,
      });
      if (error || !data) throw error || new Error("mixed_products returned no data");
      return {
        items: (Array.isArray(data.items) ? data.items : []).map(mapDbProduct) as Product[],
        total: Number(data.total) || 0,
        page: pageParam,
      };
    },
    getNextPageParam: (lastPage) =>
      (lastPage.page + 1) * MIXED_PAGE_SIZE < lastPage.total ? lastPage.page + 1 : undefined,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });
  const products = query.data?.pages.flatMap((p) => p.items) ?? [];
  return {
    products,
    total: query.data?.pages[0]?.total ?? null,
    loading: query.isLoading,
    hasMore: !!query.hasNextPage,
    loadMore: () => {
      if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage();
    },
    loadingMore: query.isFetchingNextPage,
  };
}
