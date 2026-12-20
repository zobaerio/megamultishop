import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import ProductCard from "@/components/product/ProductCard";
import { useWishlist } from "@/hooks/useWishlist";
import { useReveal } from "@/hooks/useReveal";
import type { Product } from "@/types";

type Props = {
  eyebrow: string;
  title: string;
  products: Product[];
  viewAllHref?: string;
  loading?: boolean;
};

/** Curated homepage product section — airy spacing, consistent heading. */
export default function ProductRail({ eyebrow, title, products, viewAllHref, loading }: Props) {
  const wishlist = useWishlist();
  const headingRef = useReveal<HTMLDivElement>();
  if (!loading && products.length === 0) return null;
  return (
    <section className="container px-2 sm:px-4 py-10 sm:py-14 lg:py-16">
      <div ref={headingRef} className="mb-7 flex items-end justify-between gap-3 sm:mb-9">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">{eyebrow}</p>
          <h2 className="mt-1.5 font-display text-[22px] font-extrabold tracking-tight text-foreground sm:text-3xl">
            {title}
          </h2>
        </div>
        {viewAllHref && (
          <Link
            to={viewAllHref}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 px-1 text-sm font-semibold text-primary transition-colors hover:text-primary/80"
          >
            সব দেখুন <ArrowRight className="h-4 w-4" />
          </Link>
        )}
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
        <div className="grid grid-cols-3 gap-1 sm:grid-cols-4 sm:gap-5 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-6">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isWishlisted={wishlist.isInWishlist(product.id)}
              onToggleWishlist={() => wishlist.toggleWishlist(product.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
