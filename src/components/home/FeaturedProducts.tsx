import { Link } from "react-router-dom";
import { ArrowRight, Flame } from "lucide-react";
import ProductCard from "@/components/product/ProductCard";
import { useFeaturedProducts } from "@/hooks/useProducts";
import { useWishlist } from "@/hooks/useWishlist";

export default function FeaturedProducts() {
  const { products: featured, loading } = useFeaturedProducts(12);
  const wishlist = useWishlist();

  if (!loading && featured.length === 0) return null;

  return (
    <section className="container px-2 sm:px-4 py-8">
      <div className="mb-5 flex items-end justify-between gap-3">
        <div>
          <p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
            <Flame className="h-3.5 w-3.5" />
            Best Discounts
          </p>
          <h2 className="font-display text-xl font-extrabold text-foreground sm:text-2xl">
            ফিচার্ড ডিল — ছাড়ের সেরা অফার
          </h2>
        </div>
        <Link to="/products" className="hidden shrink-0 items-center gap-1 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold shadow-card transition-all hover:border-primary hover:text-primary sm:inline-flex">
          সব দেখুন <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      {loading ? (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-1 sm:gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-card rounded-xl border border-border p-2 space-y-2 animate-pulse">
              <div className="aspect-square rounded-lg bg-muted" />
              <div className="h-3 bg-muted rounded w-3/4" />
              <div className="h-3 bg-muted rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-1 sm:gap-3">
          {featured.map((product) => (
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
