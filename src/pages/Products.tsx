import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, Link, useNavigate } from "react-router-dom";
import { List, type RowComponentProps } from "react-window";
import { Search, X, PackageSearch, ArrowUpDown, SlidersHorizontal, ChevronLeft } from "lucide-react";
import ProductCard from "@/components/product/ProductCard";
import { categories } from "@/data/categories";
import {
  useHomepageData,
  useProductsPage,
  useShopFacets,
  PRODUCTS_PAGE_SIZE,
  type ShopSortKey,
} from "@/hooks/useProducts";
import { useBrands } from "@/lib/brands";
import { useWishlist } from "@/hooks/useWishlist";
import SEO from "@/components/seo/SEO";
import { breadcrumbJsonLd, categoryDisplayName, findCategoryTrail } from "@/lib/seo";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { Product } from "@/types";

function ProductSkeleton() {
  return (
    <div className="bg-card rounded-xl border border-border p-2 space-y-2 animate-pulse">
      <div className="aspect-square rounded-lg bg-muted" />
      <div className="h-3 bg-muted rounded w-3/4" />
      <div className="h-3 bg-muted rounded w-1/2" />
      <div className="h-4 bg-muted rounded w-1/3" />
    </div>
  );
}

const GAP = 12; // matches Tailwind gap-3

// Gradient rotation for sub-category tiles that have no product photo yet.
const SUB_TILE_STYLES = [
  "from-orange-500 to-rose-500",
  "from-amber-500 to-orange-600",
  "from-rose-500 to-pink-600",
  "from-red-500 to-orange-500",
  "from-orange-400 to-amber-600",
  "from-pink-500 to-rose-500",
  "from-orange-600 to-red-500",
  "from-amber-400 to-orange-500",
];

function getColumnsForWidth(_gridWidth: number, compact = false) {
  // Owner layout: 6 products per row on desktop (xl, incl. ~1366px
  // laptops), 5 at lg where the filter sidebar leaves less room,
  // 3 on small tablets, 2 on phones. Compact mode (প্রোডাক্ট tab →
  // subcategory, owner screenshot): 3 across on phones, 4 on small
  // tablets, desktop unchanged.
  const vw = typeof window !== "undefined" ? window.innerWidth : 0;
  if (vw >= 1280) return 6; // xl desktop
  if (vw >= 1024) return 5; // lg
  if (vw >= 640) return compact ? 4 : 3; // sm
  return compact ? 3 : 2; // mobile
}

type RowProps = {
  items: Product[];
  columns: number;
  cellWidth: number;
  compact: boolean;
  isWishlisted: (id: string) => boolean;
  onToggleWishlist: (id: string) => void;
};

function ProductRow({ index, style, items, columns, cellWidth, compact, isWishlisted, onToggleWishlist }: RowComponentProps<RowProps>) {
  const start = index * columns;
  const rowItems = items.slice(start, start + columns);
  const gap = compact ? 8 : GAP;
  return (
    <div style={style} className="flex" >
      <div className="flex px-0" style={{ gap, paddingBottom: gap }}>
        {rowItems.map((p) => (
          <div key={p.id} style={{ width: cellWidth }}>
            <ProductCard
              product={p}
              compact={compact}
              isWishlisted={isWishlisted(p.id)}
              onToggleWishlist={() => onToggleWishlist(p.id)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Products() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("search") || "";
  const category = searchParams.get("category") || "";
  const tag = searchParams.get("tag") || "";
  const view = searchParams.get("view") || "";
  const wishlist = useWishlist();
  // Subcategory tile counts/photos come from the homepage RPC payload
  // (SWR-cached in localStorage) — instant, no catalogue download.
  const { data: homepageData } = useHomepageData();

  // Local input mirrors URL; debounced into `debouncedSearch` for filtering
  const [searchInput, setSearchInput] = useState(search);
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [isTyping, setIsTyping] = useState(false);
  type SortKey = ShopSortKey;
  const [sort, setSort] = useState<SortKey>("newest");
  const sortOptions: { value: SortKey; label: string }[] = [
    { value: "newest", label: "Newest first" },
    { value: "best-selling", label: "Best Selling" },
    { value: "price-asc", label: "Price: Low to High" },
    { value: "price-desc", label: "Price: High to Low" },
    { value: "discount", label: "Biggest Discount" },
    { value: "popular", label: "Most Popular" },
  ];

  // Shop filters (roadmap step 2)
  const [priceMin, setPriceMin] = useState("");
  const [priceMax, setPriceMax] = useState("");
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [minRating, setMinRating] = useState(0);
  const [minDiscount, setMinDiscount] = useState(0);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const activeFilterCount =
    (priceMin ? 1 : 0) +
    (priceMax ? 1 : 0) +
    selectedBrands.length +
    selectedSizes.length +
    (minRating > 0 ? 1 : 0) +
    (minDiscount > 0 ? 1 : 0) +
    (inStockOnly ? 1 : 0);
  const clearFilters = () => {
    setPriceMin("");
    setPriceMax("");
    setSelectedBrands([]);
    setSelectedSizes([]);
    setMinRating(0);
    setMinDiscount(0);
    setInStockOnly(false);
  };
  const toggleBrand = (id: string) =>
    setSelectedBrands((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleSize = (s: string) =>
    setSelectedSizes((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));

  // Category scope slugs: a top-level category also matches products
  // filed under its sub-categories; a subcategory matches only itself.
  const categorySlugs = useMemo<string[] | null>(() => {
    if (!category) return null;
    const cat = categories.find((c) => c.slug === category);
    return cat?.subcategories?.length
      ? [category, ...cat.subcategories.map((s) => s.slug)]
      : [category];
  }, [category]);

  // Sizes + price bounds + brand ids available inside the current
  // category scope — one tiny shop_facets RPC, not the full catalogue.
  const {
    sizes: availableSizes,
    priceBounds,
    brandIds: brandIdsInScope,
  } = useShopFacets(categorySlugs);

  // Step 9: brand filter options = active brands that actually have
  // products in the current scope (never an empty/dead filter option).
  const { data: allBrands = [] } = useBrands(true);
  const availableBrands = useMemo(
    () => allBrands.filter((b) => brandIdsInScope.has(b.id)),
    [allBrands, brandIdsInScope]
  );

  // Sync when URL changes externally (e.g. nav from header)
  useEffect(() => {
    setSearchInput(search);
    setDebouncedSearch(search);
  }, [search]);

  // Debounce input -> debouncedSearch + URL sync
  useEffect(() => {
    if (searchInput === debouncedSearch) return;
    setIsTyping(true);
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput);
      const next = new URLSearchParams(searchParams);
      if (searchInput.trim()) next.set("search", searchInput.trim());
      else next.delete("search");
      setSearchParams(next, { replace: true });
      setIsTyping(false);
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  // Server-side pagination (2026-12-14): one 48-product page at a
  // time, filtered/sorted in Postgres — the shop no longer downloads
  // all 9,521 products before rendering. ?show=N restores roughly N
  // loaded products on back/refresh (capped at 20 pages = 960).
  const [initialPages] = useState(() => {
    const raw = parseInt(searchParams.get("show") || "", 10);
    if (!Number.isFinite(raw) || raw <= PRODUCTS_PAGE_SIZE) return 1;
    return Math.min(Math.ceil(raw / PRODUCTS_PAGE_SIZE), 20);
  });
  const priceMinValue = parseFloat(priceMin);
  const priceMaxValue = parseFloat(priceMax);
  const {
    products: visibleProducts,
    total,
    loading,
    hasMore,
    loadMore,
    loadingMore,
  } = useProductsPage({
    categorySlugs,
    search: debouncedSearch,
    tag,
    sort,
    priceMin: Number.isFinite(priceMinValue) ? priceMinValue : null,
    priceMax: Number.isFinite(priceMaxValue) ? priceMaxValue : null,
    brandIds: selectedBrands,
    sizes: selectedSizes,
    minRating,
    minDiscount,
    inStockOnly,
    initialPages,
  });
  // Instant count for a category from the homepage payload while the
  // first page is in flight; exact total once it lands.
  const categoryCountHint = useMemo(() => {
    if (!categorySlugs) return homepageData.totalProducts || null;
    if (homepageData.totalProducts <= 0) return null;
    return categorySlugs.reduce(
      (n, slug) => n + (homepageData.categories[slug]?.count || 0),
      0
    );
  }, [categorySlugs, homepageData]);
  const totalCount = total ?? categoryCountHint;

  // Persist loaded count to URL (?show=) so back/refresh restores position
  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    if (visibleProducts.length > PRODUCTS_PAGE_SIZE) {
      next.set("show", String(visibleProducts.length));
    } else {
      next.delete("show");
    }
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleProducts.length]);

  // Next server page loads when the virtual grid renders near its
  // last rows (see onRowsRendered below) or via the Load more button.
  // A page-level sentinel cannot be used: the grid height is capped
  // with internal scroll, so the sentinel would stay intersecting and
  // page through the whole catalogue on its own.

  // Track grid container width for responsive virtualization
  const gridWrapperRef = useRef<HTMLDivElement | null>(null);
  const [gridWidth, setGridWidth] = useState(0);

  useEffect(() => {
    if (!gridWrapperRef.current) return;
    const el = gridWrapperRef.current;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      setGridWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading, visibleProducts.length]);

  // Compact 3-across grid only from the প্রোডাক্ট tab into a subcategory.
  const compact =
    view === "compact" && !!category && findCategoryTrail(category).length === 2 && !search && !tag;
  const gap = compact ? 8 : GAP;
  const columns = gridWidth > 0 ? getColumnsForWidth(gridWidth, compact) : compact ? 3 : 2;
  const cellWidth = gridWidth > 0 ? (gridWidth - gap * (columns - 1)) / columns : 0;
  // Card aspect: square image + text/price block (~150px normal, ~94px compact)
  const rowHeight = cellWidth > 0 ? Math.round(cellWidth + (compact ? 94 : 150)) + gap : 360;
  const rowCount = Math.ceil(visibleProducts.length / columns);

  // Category trail (Home > Group > Subcategory) from the real category tree —
  // Bengali names everywhere, never the raw slug.
  const categoryTrail = category ? findCategoryTrail(category) : [];
  // Subcategory view (owner flow: homepage → category → subcategory → products):
  // the customer already chose category + subcategory to get here, so this view
  // drops the hero box / chips row / list-search and opens straight on products.
  const isSubcategoryView = categoryTrail.length === 2 && !search && !tag;
  const parentGroup = isSubcategoryView ? categoryTrail[0] : undefined;

  const title = tag
    ? `Tag: #${tag}`
    : search
    ? `Search: "${search}"`
    : category
    ? categoryDisplayName(category) || category
    : "All Products";

  // When a top-level category is open, show its sub-categories as boxes first
  // (owner's flow: category → sub-category boxes → that sub-category's products).
  const activeGroup = !search ? categories.find((c) => c.slug === category) : undefined;
  // Tile counts/photos from the homepage RPC payload (SWR-cached) —
  // real numbers immediately, "শীঘই আসছে" only when a subcategory
  // truly has no products. While the payload is still in flight on a
  // cold open, fall back to the static counts in the category data.
  const homepageReady = homepageData.totalProducts > 0;
  const subCountFor = (slug: string, staticCount?: number) =>
    homepageReady
      ? homepageData.categories[slug]?.count || 0
      : staticCount || 0;
  const [failedTileImgs, setFailedTileImgs] = useState<ReadonlySet<string>>(new Set());
  const subImageFor = (slug: string) =>
    (homepageData.categories[slug]?.images || []).find((u) => !failedTileImgs.has(u));

  const seoTitle = search
    ? `Search results for "${search}"`
    : category
    ? `${categoryDisplayName(category) || categories.find((c) => c.slug === category)?.name || category} — Shop online`
    : "All Products — Shop online in Bangladesh";
  const seoDesc = search
    ? `Search results for "${search}" at Mega Multi Shop. Browse ${totalCount ?? 0} matching products with Cash on Delivery across Bangladesh.`
    : category
    ? `Shop ${categoryDisplayName(category) || category} online at best prices in Bangladesh. ${totalCount ?? 0} products with fast delivery and Cash on Delivery.`
    : "Shop thousands of products at best prices in Bangladesh. Electronics, Fashion, Beauty & more with fast delivery and Cash on Delivery.";
  const seoPath = search
    ? `/products?search=${encodeURIComponent(search)}`
    : category
    ? `/products?category=${category}`
    : "/products";

  // Step 14: BreadcrumbList schema for category listings
  // (Home > Group > Subcategory), from the real category tree.
  const listingJsonLd =
    !search && categoryTrail.length
      ? breadcrumbJsonLd([
          { name: "Home", path: "/" },
          ...categoryTrail.map((c) => ({
            name: c.name,
            path: `/products?category=${c.slug}`,
          })),
        ])
      : undefined;

  const chipCls = (active: boolean) =>
    `px-2.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
      active
        ? "bg-primary text-primary-foreground border-transparent"
        : "bg-background text-foreground border-border hover:border-primary/50"
    }`;
  const filterPanel = (
    <div className="space-y-4">
      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">Price range (৳)</p>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            inputMode="numeric"
            placeholder={String(priceBounds.min)}
            value={priceMin}
            onChange={(e) => setPriceMin(e.target.value)}
            className="w-full min-w-0 rounded-lg border border-border bg-background px-2 py-1.5 text-sm focus:border-primary focus:outline-none"
            aria-label="Minimum price"
          />
          <span className="text-muted-foreground">–</span>
          <input
            type="number"
            min={0}
            inputMode="numeric"
            placeholder={String(priceBounds.max)}
            value={priceMax}
            onChange={(e) => setPriceMax(e.target.value)}
            className="w-full min-w-0 rounded-lg border border-border bg-background px-2 py-1.5 text-sm focus:border-primary focus:outline-none"
            aria-label="Maximum price"
          />
        </div>
      </div>
      {availableBrands.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">Brand (ব্র্যান্ড)</p>
          <div className="flex flex-wrap gap-1.5">
            {availableBrands.map((b) => (
              <button key={b.id} type="button" onClick={() => toggleBrand(b.id)} className={chipCls(selectedBrands.includes(b.id))}>
                {b.name}
              </button>
            ))}
          </div>
        </div>
      )}
      {availableSizes.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">Size</p>
          <div className="flex flex-wrap gap-1.5">
            {availableSizes.map((s) => (
              <button key={s} type="button" onClick={() => toggleSize(s)} className={chipCls(selectedSizes.includes(s))}>
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">Rating</p>
        <div className="flex flex-wrap gap-1.5">
          {[0, 3, 4, 4.5].map((r) => (
            <button key={r} type="button" onClick={() => setMinRating(r)} className={chipCls(minRating === r)}>
              {r === 0 ? "Any" : `${r}★ & up`}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">Discount</p>
        <div className="flex flex-wrap gap-1.5">
          {[0, 10, 25, 40].map((d) => (
            <button key={d} type="button" onClick={() => setMinDiscount(d)} className={chipCls(minDiscount === d)}>
              {d === 0 ? "Any" : `${d}%+ off`}
            </button>
          ))}
        </div>
      </div>
      <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
        <input
          type="checkbox"
          checked={inStockOnly}
          onChange={(e) => setInStockOnly(e.target.checked)}
          className="h-4 w-4 rounded accent-[#ff5722]"
        />
        In stock only
      </label>
      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={clearFilters}
          className="w-full rounded-lg border border-border px-3 py-2 text-sm font-semibold hover:bg-muted transition-colors"
        >
          Clear all filters ({activeFilterCount})
        </button>
      )}
    </div>
  );

  return (
    <div className={isSubcategoryView ? "container py-3 sm:py-4" : "container py-3 sm:py-4 lg:py-6"}>
      <SEO
        title={seoTitle}
        description={seoDesc}
        path={seoPath}
        noindex={!!search}
        jsonLd={listingJsonLd}
      />
      {isSubcategoryView ? (
        <>
          {/* Compact back + breadcrumb on one line */}
          <div className="mb-1.5 flex items-center gap-1.5 text-[13px] text-muted-foreground">
            <button
              type="button"
              onClick={() =>
                window.history.length > 1
                  ? navigate(-1)
                  : navigate(parentGroup ? `/products?category=${parentGroup.slug}` : "/")
              }
              className="-ml-1 flex shrink-0 items-center gap-0.5 rounded-full py-1 pl-1 pr-2 font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4" />
              Back
            </button>
            <span aria-hidden className="text-border">|</span>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5">
              <Link to="/" className="shrink-0 hover:text-primary">Home</Link>
              <span aria-hidden>/</span>
              {parentGroup && (
                <>
                  <Link
                    to={`/products?category=${parentGroup.slug}`}
                    className="truncate hover:text-primary"
                  >
                    {parentGroup.name}
                  </Link>
                  <span aria-hidden>/</span>
                </>
              )}
              <span className="truncate font-semibold text-foreground">{title}</span>
            </nav>
          </div>
          {/* One compact title line — name + live count, no hero box */}
          <h1 className="mb-2.5 font-display text-lg font-extrabold leading-tight text-foreground sm:text-xl">
            {title}
            <span className="ml-2 align-middle text-[13px] font-semibold text-primary sm:text-sm">
              {totalCount === null
                ? "প্রোডাক্ট লোড হচ্ছে..."
                : `— ${totalCount.toLocaleString("bn-BD")}টি প্রোডাক্ট`}
            </span>
          </h1>
        </>
      ) : (
        <>
          {/* Compact back + breadcrumb on one line (same as subcategory view) */}
          <div className="mb-1.5 flex items-center gap-1.5 text-[13px] text-muted-foreground">
            <button
              type="button"
              onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/"))}
              className="-ml-1 flex shrink-0 items-center gap-0.5 rounded-full py-1 pl-1 pr-2 font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4" />
              Back
            </button>
            <span aria-hidden className="text-border">|</span>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5">
              <Link to="/" className="shrink-0 hover:text-primary">Home</Link>
              {categoryTrail.length > 0 && !search ? (
                categoryTrail.map((c, i) => (
                  <span key={c.slug} className="flex min-w-0 items-center gap-1.5">
                    <span aria-hidden>/</span>
                    {i === categoryTrail.length - 1 ? (
                      <span className="truncate font-semibold text-foreground">{c.name}</span>
                    ) : (
                      <Link to={`/products?category=${c.slug}`} className="truncate hover:text-primary">
                        {c.name}
                      </Link>
                    )}
                  </span>
                ))
              ) : (
                <>
                  <span aria-hidden>/</span>
                  <span className="truncate font-semibold text-foreground">{title}</span>
                </>
              )}
            </nav>
          </div>

          {/* Page title: compact line below lg (products first), gradient
              hero box only on desktop where there is room for it. */}
          <div className="relative mb-3 lg:mb-5 lg:overflow-hidden lg:rounded-3xl lg:bg-gradient-hero lg:px-7 lg:py-6 lg:text-white lg:shadow-elevated">
            <div className="absolute inset-0 hidden bg-dots opacity-40 lg:block" aria-hidden />
            <div className="relative">
              <h1 className="font-display text-lg font-extrabold leading-tight text-foreground sm:text-xl lg:text-2xl lg:text-white">{title}</h1>
              <p className="mt-0.5 text-[13px] font-semibold text-primary sm:text-sm lg:mt-1 lg:font-normal lg:text-white/85">
                {totalCount === null
                  ? "প্রোডাক্ট লোড হচ্ছে..."
                  : `${totalCount.toLocaleString("bn-BD")}টি প্রোডাক্ট • সেরা দামে, ক্যাশ অন ডেলিভারি`}
              </p>
            </div>
          </div>
        </>
      )}

      {/* Step 10: active tag filter chip (from ProductDetail tag links) */}
      {tag && (
        <div className="mb-4 flex items-center gap-2">
          <span className="text-sm text-muted-foreground">ট্যাগ:</span>
          <span className="flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground">
            #{tag}
            <button
              type="button"
              aria-label="ট্যাগ ফিল্টার সরান"
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                next.delete("tag");
                setSearchParams(next, { replace: true });
              }}
              className="rounded-full hover:bg-white/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        </div>
      )}

      {/* Sub-category boxes for a top-level category */}
      {activeGroup?.subcategories && activeGroup.subcategories.length > 0 && (
        <section className="mb-5">
          <h2 className="mb-3 font-display text-base font-extrabold text-foreground sm:text-lg">
            সাব-ক্যাটাগরি বেছে নিন
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {activeGroup.subcategories.map((sub, i) => {
              const count = subCountFor(sub.slug, sub.productCount);
              const img = subImageFor(sub.slug);
              return (
                <Link
                  key={sub.id}
                  to={`/products?category=${sub.slug}`}
                  className="group relative block h-24 overflow-hidden rounded-2xl shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:shadow-hover hover:ring-2 hover:ring-primary/50 sm:h-28"
                >
                  {img ? (
                    <>
                      <img
                        src={img}
                        alt={sub.name}
                        loading="lazy"
                        onError={() =>
                          setFailedTileImgs((prev) => {
                            const next = new Set(prev);
                            next.add(img);
                            return next;
                          })
                        }
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div
                        className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent"
                        aria-hidden
                      />
                    </>
                  ) : (
                    <div
                      className={`absolute inset-0 bg-gradient-to-br ${SUB_TILE_STYLES[i % SUB_TILE_STYLES.length]}`}
                      aria-hidden
                    />
                  )}
                  <span className="absolute right-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-bold text-foreground shadow backdrop-blur">
                    {count > 0 ? `${count.toLocaleString("bn-BD")}টি` : "শীঘ্রই আসছে"}
                  </span>
                  <h3 className="absolute bottom-2 left-3 right-3 font-display text-sm font-bold leading-snug text-white drop-shadow">
                    {sub.name}
                  </h3>
                </Link>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            নিচে এই ক্যাটাগরির সব প্রোডাক্ট আছে — কোনো সাব-ক্যাটাগরিতে ক্লিক করলে শুধু ওই সাব-ক্যাটাগরির প্রোডাক্ট দেখাবে।
          </p>
        </section>
      )}

      {/* Mobile: compact category chips instead of a tall sidebar.
          Hidden in the subcategory view — the customer already picked the
          category + subcategory to get here (owner's flow). */}
      {!isSubcategoryView && (
      <div className="lg:hidden -mx-4 px-4 mb-3">
        <div className="flex gap-2 overflow-x-auto pb-1">
          <Link
            to="/products"
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition-colors ${
              !category
                ? "bg-primary text-primary-foreground border-transparent"
                : "bg-card text-foreground border-border"
            }`}
          >
            All Products
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/products?category=${cat.slug}`}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition-colors ${
                category === cat.slug
                  ? "bg-primary text-primary-foreground border-transparent"
                  : "bg-card text-foreground border-border"
              }`}
            >
              <span className="mr-1">{cat.icon}</span>
              {cat.name}
            </Link>
          ))}
        </div>
      </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6">
        <aside className="hidden lg:block lg:w-56 flex-shrink-0">

          <div className="rounded-2xl border border-border bg-card p-4 shadow-card sticky top-36">
            <h3 className="font-display font-bold text-foreground mb-3">Categories</h3>
            <ul className="space-y-1">
              <li>
                <Link
                  to="/products"
                  className={`block px-3 py-2 rounded text-sm transition-colors ${
                    !category ? "bg-primary text-primary-foreground" : "hover:bg-muted"
                  }`}
                >
                  All Products
                </Link>
              </li>
              {categories.map((cat) => (
                <li key={cat.id}>
                  <Collapsible>
                    <div className="space-y-1">
                      <Link
                        to={`/products?category=${cat.slug}`}
                        className={`block px-3 py-2 rounded text-sm transition-colors ${
                          category === cat.slug ? "bg-primary text-primary-foreground" : "hover:bg-muted"
                        }`}
                      >
                        {cat.icon} {cat.name}
                      </Link>
                      {cat.subcategories && cat.subcategories.length > 0 && (
                        <CollapsibleTrigger className="w-full text-left">
                          <div className="ml-2 px-3 py-1 rounded text-xs text-muted-foreground hover:text-foreground transition-colors">
                            + Show subcategories
                          </div>
                        </CollapsibleTrigger>
                      )}
                      {cat.subcategories && (
                        <CollapsibleContent>
                          <div className="ml-6 space-y-1">
                            {cat.subcategories.map((subcat) => (
                              <Link
                                key={subcat.id}
                                to={`/products?category=${subcat.slug}`}
                                className={`block px-3 py-2 rounded text-xs transition-colors ${
                                  category === subcat.slug ? "bg-primary/80 text-primary-foreground" : "hover:bg-muted text-muted-foreground"
                                }`}
                              >
                                {subcat.name}
                              </Link>
                            ))}
                          </div>
                        </CollapsibleContent>
                      )}
                    </div>
                  </Collapsible>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-4 rounded-2xl border border-border bg-card p-4 shadow-card">
            <h3 className="font-display font-bold text-foreground mb-3 flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-primary" /> Filters
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">
                  {activeFilterCount}
                </span>
              )}
            </h3>
            {filterPanel}
          </div>
        </aside>

        <div className="flex-1 min-w-0">
          {isSubcategoryView ? (
            /* Slim one-row toolbar: Filters (mobile) + Sort — products start
               right below. Desktop keeps the filter sidebar, so no duplicate
               Filters button there. */
            <div className="mb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen((o) => !o)}
                  className="flex h-10 items-center gap-1.5 rounded-full border-2 border-primary/25 bg-card px-3.5 text-sm font-semibold text-foreground lg:hidden"
                >
                  <SlidersHorizontal className="h-4 w-4 text-primary" />
                  Filters
                  {activeFilterCount > 0 && (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">
                      {activeFilterCount}
                    </span>
                  )}
                  <span className="text-xs text-muted-foreground">{mobileFiltersOpen ? "▲" : "▼"}</span>
                </button>
                <label className="ml-auto flex items-center gap-1.5 text-xs font-semibold text-muted-foreground sm:text-sm">
                  <ArrowUpDown className="h-4 w-4 shrink-0 text-primary" />
                  <span className="hidden sm:inline">Sort by</span>
                  <select
                    value={sort}
                    onChange={(e) => setSort(e.target.value as SortKey)}
                    aria-label="Sort products"
                    className="h-10 max-w-[168px] rounded-full border-2 border-primary/25 bg-card px-3 text-xs font-semibold text-foreground focus:border-primary focus:outline-none sm:max-w-none sm:text-sm"
                  >
                    {sortOptions.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {mobileFiltersOpen && (
                <div className="mt-2 rounded-2xl border border-border bg-card p-4 shadow-card lg:hidden">{filterPanel}</div>
              )}
            </div>
          ) : (
            <>
              {/* One-row toolbar: Filters pill (below lg) + count + Sort */}
              <div className="mb-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen((o) => !o)}
                    className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border-2 border-primary/25 bg-card px-3.5 text-sm font-semibold text-foreground lg:hidden"
                  >
                    <SlidersHorizontal className="h-4 w-4 text-primary" />
                    Filters
                    {activeFilterCount > 0 && (
                      <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">
                        {activeFilterCount}
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground">{mobileFiltersOpen ? "▲" : "▼"}</span>
                  </button>
                  <span className="hidden min-w-0 truncate text-xs text-muted-foreground md:inline lg:text-sm">
                    {totalCount === null ? "Loading..." : isTyping ? "Searching..." : `${totalCount} products found`}
                  </span>
                  <label className="ml-auto flex shrink-0 items-center gap-1.5 text-xs font-semibold text-muted-foreground sm:text-sm">
                    <ArrowUpDown className="h-4 w-4 shrink-0 text-primary" />
                    <span className="hidden sm:inline">Sort by</span>
                    <select
                      value={sort}
                      onChange={(e) => setSort(e.target.value as SortKey)}
                      aria-label="Sort products"
                      className="h-10 max-w-[168px] rounded-full border-2 border-primary/25 bg-card px-3 text-xs font-semibold text-foreground focus:border-primary focus:outline-none sm:max-w-none sm:text-sm"
                    >
                      {sortOptions.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {mobileFiltersOpen && (
                  <div className="mt-2 rounded-2xl border border-border bg-card p-4 shadow-card lg:hidden">{filterPanel}</div>
                )}
              </div>

              {/* In-page search (especially handy on mobile) */}
              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                <input
                  type="search"
                  inputMode="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  placeholder="Search products in this list..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="w-full pl-9 pr-9 py-2.5 text-sm rounded-lg border-2 border-primary/20 bg-background text-foreground focus:outline-none focus:border-primary transition-colors"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => setSearchInput("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-muted text-muted-foreground"
                    aria-label="Clear search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </>
          )}

          {(loading && visibleProducts.length === 0) || (isTyping && visibleProducts.length === 0) ? (
            <div className={compact ? "grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6" : "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-3"}>
              {Array.from({ length: 8 }).map((_, i) => (
                <ProductSkeleton key={i} />
              ))}
            </div>
          ) : visibleProducts.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border bg-card px-4 py-16 text-center shadow-card">
              <PackageSearch className="w-12 h-12 mx-auto mb-3 text-muted-foreground/60" />
              <p className="text-base sm:text-lg font-medium text-foreground">No products found</p>
              <p className="text-sm text-muted-foreground mt-1">
                {debouncedSearch ? `No matches for "${debouncedSearch}"` : "Try a different category or search."}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                {debouncedSearch && (
                  <button
                    onClick={() => setSearchInput("")}
                    className="px-4 py-2 text-sm rounded-lg border border-border hover:bg-muted transition-colors"
                  >
                    Clear search
                  </button>
                )}
                {activeFilterCount > 0 && (
                  <button
                    onClick={clearFilters}
                    className="px-4 py-2 text-sm rounded-lg border border-border hover:bg-muted transition-colors"
                  >
                    Clear filters ({activeFilterCount})
                  </button>
                )}
                <Link to="/products" className="px-4 py-2 text-sm rounded-lg bg-gradient-primary text-primary-foreground">
                  View all products
                </Link>
              </div>
            </div>
          ) : (
            <div>
              <div ref={gridWrapperRef}>
                {cellWidth > 0 && (
                  <List
                    rowComponent={ProductRow}
                    rowCount={rowCount}
                    rowHeight={rowHeight}
                    defaultHeight={Math.min(rowCount * rowHeight, 900)}
                    overscanCount={2}
                    onRowsRendered={({ stopIndex }) => {
                      if (hasMore && stopIndex >= rowCount - 4) loadMore();
                    }}
                    rowProps={{
                      items: visibleProducts,
                      columns,
                      cellWidth,
                      compact,
                      isWishlisted: (id: string) => wishlist.isInWishlist(id),
                      onToggleWishlist: (id: string) => wishlist.toggleWishlist(id),
                    }}
                    style={{ height: Math.min(rowCount * rowHeight, 900), width: "100%" }}
                  />
                )}
              </div>

              {hasMore ? (
                <>
                  <div className="flex justify-center mt-4">
                    <button
                      type="button"
                      onClick={loadMore}
                      disabled={loadingMore}
                      className="px-4 py-2 text-sm rounded-lg border border-border hover:bg-muted transition-colors disabled:opacity-50"
                    >
                      {loadingMore
                        ? "Loading..."
                        : `Load more (${(totalCount ?? visibleProducts.length) - visibleProducts.length} left)`}
                    </button>
                  </div>
                </>
              ) : totalCount !== null && totalCount > PRODUCTS_PAGE_SIZE ? (
                <div className="text-center text-xs text-muted-foreground mt-4">
                  Showing all {totalCount} products
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
