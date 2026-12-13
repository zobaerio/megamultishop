import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, Link, useNavigate } from "react-router-dom";
import { List, type RowComponentProps } from "react-window";
import { Search, X, PackageSearch, ArrowUpDown, SlidersHorizontal, ChevronLeft } from "lucide-react";
import ProductCard from "@/components/product/ProductCard";
import { categories } from "@/data/categories";
import { useAllProducts } from "@/hooks/useProducts";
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

function getColumnsForWidth(_gridWidth: number) {
  // Owner layout: 6 products per row on desktop (xl, incl. ~1366px
  // laptops), 5 at lg where the filter sidebar leaves less room,
  // 3 on small tablets, 2 on phones.
  const vw = typeof window !== "undefined" ? window.innerWidth : 0;
  if (vw >= 1280) return 6; // xl desktop
  if (vw >= 1024) return 5; // lg
  if (vw >= 640) return 3; // sm
  return 2; // mobile: 2 per row — 3-across at ~101px was too cramped to read
}

type RowProps = {
  items: Product[];
  columns: number;
  cellWidth: number;
  isWishlisted: (id: string) => boolean;
  onToggleWishlist: (id: string) => void;
};

function ProductRow({ index, style, items, columns, cellWidth, isWishlisted, onToggleWishlist }: RowComponentProps<RowProps>) {
  const start = index * columns;
  const rowItems = items.slice(start, start + columns);
  return (
    <div style={style} className="flex" >
      <div className="flex gap-3 px-0" style={{ paddingBottom: GAP }}>
        {rowItems.map((p) => (
          <div key={p.id} style={{ width: cellWidth }}>
            <ProductCard
              product={p}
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
  const { products, loading } = useAllProducts();
  const wishlist = useWishlist();

  // Local input mirrors URL; debounced into `debouncedSearch` for filtering
  const [searchInput, setSearchInput] = useState(search);
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [isTyping, setIsTyping] = useState(false);
  type SortKey = "newest" | "price-asc" | "price-desc" | "discount" | "popular" | "best-selling";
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

  // Sizes + price bounds + brand ids available inside the current category scope
  const { availableSizes, priceBounds, brandIdsInScope } = useMemo(() => {
    let scope = products;
    if (category) {
      const cat = categories.find((c) => c.slug === category);
      const slugs = cat?.subcategories?.length
        ? [category, ...cat.subcategories.map((s) => s.slug)]
        : [category];
      scope = scope.filter((p) => slugs.includes(p.category));
    }
    const sizeSet = new Set<string>();
    const brandIdSet = new Set<string>();
    let lo = Infinity;
    let hi = 0;
    for (const p of scope) {
      (p.sizes || []).forEach((s) => sizeSet.add(s));
      if (p.brandId) brandIdSet.add(p.brandId);
      const v = p.discountPrice ?? p.price;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const sizeOrder = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];
    const sizes = [...sizeSet].sort((a, b) => {
      const ia = sizeOrder.indexOf(a.toUpperCase());
      const ib = sizeOrder.indexOf(b.toUpperCase());
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b, undefined, { numeric: true });
    });
    return {
      availableSizes: sizes,
      priceBounds: { min: Number.isFinite(lo) ? lo : 0, max: hi },
      brandIdsInScope: brandIdSet,
    };
  }, [products, category]);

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

  const PAGE_SIZE = 5000; // show all products (react-window virtualizes rows for perf)
  const initialShow = (() => {
    const raw = parseInt(searchParams.get("show") || "", 10);
    return Number.isFinite(raw) && raw > 0 ? Math.min(raw, 5000) : PAGE_SIZE;
  })();
  const [visibleCount, setVisibleCount] = useState(initialShow);
  const didInitRef = useRef(false);

  const filteredProducts = useMemo(() => {
    let result = products;
    const q = debouncedSearch.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          (p.brand || "").toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q)
      );
    }
    if (category) {
      // A top-level category also matches products filed under its sub-categories
      const cat = categories.find((c) => c.slug === category);
      const slugs = cat?.subcategories?.length
        ? [category, ...cat.subcategories.map((s) => s.slug)]
        : [category];
      result = result.filter((p) => slugs.includes(p.category));
    }
    // Step 10: tag filter — /products?tag=<tag> from ProductDetail chips
    if (tag) {
      const t = tag.trim().toLowerCase();
      result = result.filter((p) =>
        (p.tags || []).some((x) => x.trim().toLowerCase() === t)
      );
    }
    const priceOf = (p: Product) => p.discountPrice ?? p.price;
    const discountPct = (p: Product) =>
      p.discountPrice ? (p.price - p.discountPrice) / p.price : 0;
    // Shop filters (roadmap step 2)
    const minV = parseFloat(priceMin);
    const maxV = parseFloat(priceMax);
    if (Number.isFinite(minV)) result = result.filter((p) => priceOf(p) >= minV);
    if (Number.isFinite(maxV)) result = result.filter((p) => priceOf(p) <= maxV);
    if (selectedBrands.length > 0)
      result = result.filter((p) => p.brandId != null && selectedBrands.includes(p.brandId));
    if (selectedSizes.length > 0)
      result = result.filter((p) => (p.sizes || []).some((s) => selectedSizes.includes(s)));
    if (minRating > 0) result = result.filter((p) => p.rating >= minRating);
    if (minDiscount > 0) result = result.filter((p) => discountPct(p) * 100 >= minDiscount);
    if (inStockOnly) result = result.filter((p) => p.stock > 0);
    const sorted = [...result];
    switch (sort) {
      case "price-asc":
        sorted.sort((a, b) => priceOf(a) - priceOf(b));
        break;
      case "price-desc":
        sorted.sort((a, b) => priceOf(b) - priceOf(a));
        break;
      case "discount":
        sorted.sort((a, b) => discountPct(b) - discountPct(a));
        break;
      case "popular":
        sorted.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
        break;
      case "best-selling":
        sorted.sort((a, b) => b.reviewCount - a.reviewCount || b.rating - a.rating);
        break;
      default:
        sorted.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
    }
    return sorted;
  }, [products, debouncedSearch, category, tag, sort, priceMin, priceMax, selectedBrands, selectedSizes, minRating, minDiscount, inStockOnly]);

  // Reset paging when filters/search change (skip first run so URL `show` is honored)
  useEffect(() => {
    if (!didInitRef.current) {
      didInitRef.current = true;
      return;
    }
    setVisibleCount(PAGE_SIZE);
  }, [debouncedSearch, category, tag, priceMin, priceMax, selectedBrands, selectedSizes, minRating, minDiscount, inStockOnly]);

  // Persist visibleCount to URL (?show=) so back/refresh restores position
  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    if (visibleCount > PAGE_SIZE) {
      next.set("show", String(visibleCount));
    } else {
      next.delete("show");
    }
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleCount]);

  const visibleProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount]
  );
  const hasMore = visibleCount < filteredProducts.length;

  // Infinite scroll sentinel
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!hasMore || !sentinelRef.current) return;
    const el = sentinelRef.current;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((c) => Math.min(c + PAGE_SIZE, filteredProducts.length));
        }
      },
      { rootMargin: "600px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, filteredProducts.length]);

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
  }, [loading, filteredProducts.length]);

  const columns = gridWidth > 0 ? getColumnsForWidth(gridWidth) : 2;
  const cellWidth = gridWidth > 0 ? (gridWidth - GAP * (columns - 1)) / columns : 0;
  // Card aspect: square image + ~150px text/price block + 16px padding
  const rowHeight = cellWidth > 0 ? Math.round(cellWidth + 150) + GAP : 360;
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
  const subCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of products) m.set(p.category, (m.get(p.category) || 0) + 1);
    return m;
  }, [products]);
  // Real product photos per subcategory slug (up to 3 candidates each) —
  // photo tiles for the sub-category boxes; slugs without a working photo
  // fall back to a gradient tile. A photo that fails to load is skipped for
  // the next candidate (see failedTileImgs) so tiles never look broken.
  const [failedTileImgs, setFailedTileImgs] = useState<ReadonlySet<string>>(new Set());
  const subImagesBySlug = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const p of products) {
      const img = p.images?.[0];
      if (!img) continue;
      const arr = m.get(p.category) || [];
      if (arr.length < 3 && !arr.includes(img)) {
        arr.push(img);
        m.set(p.category, arr);
      }
    }
    return m;
  }, [products]);

  const seoTitle = search
    ? `Search results for "${search}"`
    : category
    ? `${categoryDisplayName(category) || categories.find((c) => c.slug === category)?.name || category} — Shop online`
    : "All Products — Shop online in Bangladesh";
  const seoDesc = search
    ? `Search results for "${search}" at Mega Multi Shop. Browse ${filteredProducts.length} matching products with Cash on Delivery across Bangladesh.`
    : category
    ? `Shop ${categoryDisplayName(category) || category} online at best prices in Bangladesh. ${filteredProducts.length} products with fast delivery and Cash on Delivery.`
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
              {loading
                ? "প্রোডাক্ট লোড হচ্ছে..."
                : `— ${filteredProducts.length.toLocaleString("bn-BD")}টি প্রোডাক্ট`}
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
                {loading
                  ? "প্রোডাক্ট লোড হচ্ছে..."
                  : `${filteredProducts.length.toLocaleString("bn-BD")}টি প্রোডাক্ট • সেরা দামে, ক্যাশ অন ডেলিভারি`}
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
              const count = subCounts.get(sub.slug) || 0;
              const img = (subImagesBySlug.get(sub.slug) || []).find((u) => !failedTileImgs.has(u));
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
                    {loading ? "Loading..." : isTyping ? "Searching..." : `${filteredProducts.length} products found`}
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

          {loading || (isTyping && filteredProducts.length === 0) ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <ProductSkeleton key={i} />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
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
                    rowProps={{
                      items: visibleProducts,
                      columns,
                      cellWidth,
                      isWishlisted: (id: string) => wishlist.isInWishlist(id),
                      onToggleWishlist: (id: string) => wishlist.toggleWishlist(id),
                    }}
                    style={{ height: Math.min(rowCount * rowHeight, 900), width: "100%" }}
                  />
                )}
              </div>

              {hasMore ? (
                <>
                  <div ref={sentinelRef} aria-hidden className="h-1" />
                  <div className="flex justify-center mt-4">
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleCount((c) => Math.min(c + PAGE_SIZE, filteredProducts.length))
                      }
                      className="px-4 py-2 text-sm rounded-lg border border-border hover:bg-muted transition-colors"
                    >
                      Load more ({filteredProducts.length - visibleCount} left)
                    </button>
                  </div>
                </>
              ) : filteredProducts.length > PAGE_SIZE ? (
                <div className="text-center text-xs text-muted-foreground mt-4">
                  Showing all {filteredProducts.length} products
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
