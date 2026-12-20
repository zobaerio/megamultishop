import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search, Loader2 } from "lucide-react";
import ProductCard from "@/components/product/ProductCard";
import { useAllProducts } from "@/hooks/useProducts";
import { useWishlist } from "@/hooks/useWishlist";
import { categories } from "@/data/categories";

type SortKey = "newest" | "price-asc" | "price-desc" | "popular";

const PAGE_SIZE = 12;

const sortOptions: { value: SortKey; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "popular", label: "Most Popular" },
];

export default function AllProductsSection() {
  const { products, loading } = useAllProducts();
  const wishlist = useWishlist();
  const [category, setCategory] = useState<string>("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("newest");
  const [visible, setVisible] = useState(PAGE_SIZE);

  const usedCategories = useMemo(() => {
    const present = new Set(products.map((p) => p.category));
    return categories.filter(
      (c) =>
        present.has(c.slug) ||
        (c.subcategories || []).some((s) => present.has(s.slug))
    );
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let result = products;
    if (category) {
      const cat = categories.find((c) => c.slug === category);
      const slugs = cat?.subcategories?.length
        ? [category, ...cat.subcategories.map((s) => s.slug)]
        : [category];
      result = result.filter((p) => slugs.includes(p.category));
    }
    if (q) {
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.shopName || "").toLowerCase().includes(q)
      );
    }
    const priceOf = (p: typeof result[number]) => p.discountPrice ?? p.price;
    const sorted = [...result];
    switch (sort) {
      case "price-asc":
        sorted.sort((a, b) => priceOf(a) - priceOf(b));
        break;
      case "price-desc":
        sorted.sort((a, b) => priceOf(b) - priceOf(a));
        break;
      case "popular":
        sorted.sort(
          (a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount
        );
        break;
      default:
        sorted.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
    }
    return sorted;
  }, [products, category, search, sort]);

  const shown = filtered.slice(0, visible);

  const resetPaging = () => setVisible(PAGE_SIZE);

  return (
    <section className="container px-2 sm:px-4 py-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="mb-1 text-xs font-bold uppercase tracking-wider text-primary">Browse Everything</p>
          <h2 className="font-display text-xl font-extrabold text-foreground sm:text-2xl">
            সব প্রোডাক্ট
          </h2>
        </div>
        <Link to="/products" className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold shadow-card transition-all hover:border-primary hover:text-primary">
          View All Products →
        </Link>
      </div>

      {/* Search + sort */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              resetPaging();
            }}
            placeholder="Search products..."
            className="w-full pl-9 pr-3 py-2.5 rounded-lg border-2 border-primary/25 bg-background text-foreground text-sm focus:outline-none focus:border-primary transition-colors"
          />
        </div>
        <select
          value={sort}
          onChange={(e) => {
            setSort(e.target.value as SortKey);
            resetPaging();
          }}
          className="px-3 py-2.5 rounded-lg border-2 border-primary/25 bg-background text-foreground text-sm focus:outline-none focus:border-primary sm:w-56"
        >
          {sortOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      {/* Category filters */}
      <div className="flex gap-2 overflow-x-auto pb-3 mb-2 -mx-2 px-2 sm:mx-0 sm:px-0 sm:flex-wrap sm:overflow-visible">
        <button
          onClick={() => {
            setCategory("");
            resetPaging();
          }}
          className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold border whitespace-nowrap transition-colors ${
            !category
              ? "bg-gradient-primary text-primary-foreground border-transparent"
              : "bg-card text-foreground border-border hover:bg-muted"
          }`}
        >
          All
        </button>
        {usedCategories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => {
              setCategory(cat.slug);
              resetPaging();
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold border whitespace-nowrap transition-colors ${
              category === cat.slug
                ? "bg-gradient-primary text-primary-foreground border-transparent"
                : "bg-card text-foreground border-border hover:bg-muted"
            }`}
          >
            <span className="mr-1">{cat.icon}</span>
            {cat.name}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-1 sm:gap-3">
          {Array.from({ length: PAGE_SIZE }).map((_, i) => (
            <div key={i} className="bg-card rounded-xl border border-border p-2 space-y-2 animate-pulse">
              <div className="aspect-square rounded-lg bg-muted" />
              <div className="h-3 bg-muted rounded w-3/4" />
              <div className="h-3 bg-muted rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : shown.length > 0 ? (
        <>
          <p className="text-xs text-muted-foreground mb-3">
            {filtered.length} products
          </p>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-1 sm:gap-3">
            {shown.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isWishlisted={wishlist.isInWishlist(product.id)}
                onToggleWishlist={() => wishlist.toggleWishlist(product.id)}
              />
            ))}
          </div>
          {visible < filtered.length && (
            <div className="flex justify-center mt-6">
              <button
                onClick={() => setVisible((v) => v + PAGE_SIZE)}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-gradient-primary text-primary-foreground font-bold text-sm hover:opacity-90 transition-opacity"
              >
                <Loader2 className="w-4 h-4 hidden" />
                Load More
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-12 bg-card rounded-lg border border-border">
          <p className="text-muted-foreground text-sm">
            {search ? `No matches for "${search}"` : "No products found."}
          </p>
        </div>
      )}
    </section>
  );
}
