import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import ProductCard from "@/components/product/ProductCard";
import { useMixedProducts, MIXED_PAGE_SIZE } from "@/hooks/useProducts";
import { useWishlist } from "@/hooks/useWishlist";
import { useReveal } from "@/hooks/useReveal";

/**
 * "সব ক্যাটাগরির প্রোডাক্ট" — maximum mixed products on the homepage
 * (owner request 2026-12-14). Feed comes from mixed_products():
 * interleaved across all categories, newest first within each.
 * The জনপ্রিয় rail above shows the first 12 of the same feed, so
 * this grid starts after them and load-more appends 24 at a time —
 * the whole catalogue is reachable from the homepage without ever
 * downloading it at once.
 */
const RAIL_COUNT = 12;

export default function MixedSection() {
  const { products, total, loading, hasMore, loadMore, loadingMore } = useMixedProducts();
  const wishlist = useWishlist();
  const headingRef = useReveal<HTMLDivElement>();
  const [shown, setShown] = useState(MIXED_PAGE_SIZE);

  const gridProducts = products.slice(RAIL_COUNT, RAIL_COUNT + shown);
  const exhausted = !hasMore && RAIL_COUNT + shown >= products.length;

  // The grid needs RAIL_COUNT + shown items; fetch ahead when the
  // already-loaded pages do not cover what should be visible.
  useEffect(() => {
    if (!loading && hasMore && products.length < RAIL_COUNT + shown) loadMore();
  }, [loading, hasMore, products.length, shown, loadMore]);

  if (!loading && products.length <= RAIL_COUNT) return null;

  return (
    <section className="container px-2 sm:px-4 py-10 sm:py-14 lg:py-16">
      <div ref={headingRef} className="mb-7 flex items-end justify-between gap-3 sm:mb-9">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
            Mixed Collection
          </p>
          <h2 className="mt-1.5 font-display text-[22px] font-extrabold tracking-tight text-foreground sm:text-3xl">
            সব ক্যাটাগরির প্রোডাক্ট
          </h2>
          {total !== null && total > 0 && (
            <p className="mt-1.5 text-[13px] text-muted-foreground sm:text-sm">
              সব ক্যাটাগরি মিলিয়ে {total.toLocaleString("bn-BD")}টি প্রোডাক্ট
            </p>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-3 gap-1 sm:grid-cols-4 sm:gap-5 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="animate-pulse space-y-2.5 rounded-3xl bg-card p-2.5">
              <div className="aspect-square rounded-2xl bg-muted" />
              <div className="h-3 w-3/4 rounded bg-muted" />
              <div className="h-3 w-1/2 rounded bg-muted" />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-1 sm:grid-cols-4 sm:gap-5 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-6">
            {gridProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isWishlisted={wishlist.isInWishlist(product.id)}
                onToggleWishlist={() => wishlist.toggleWishlist(product.id)}
              />
            ))}
          </div>

          <div className="mt-8 flex flex-col items-center gap-2">
            {exhausted ? (
              <p className="text-sm text-muted-foreground">সব প্রোডাক্ট দেখা হয়ে গেছে 🎉</p>
            ) : (
              <button
                onClick={() => setShown((s) => s + MIXED_PAGE_SIZE)}
                disabled={loadingMore}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-8 py-3 text-sm font-bold text-primary-foreground shadow-hover transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
                আরো প্রোডাক্ট দেখুন
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
