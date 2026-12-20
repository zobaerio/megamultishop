import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { Loader2, Package, Tag } from "lucide-react";
import ProductCard from "@/components/product/ProductCard";
import BackButton from "@/components/ui/BackButton";
import SEO from "@/components/seo/SEO";
import { breadcrumbJsonLd } from "@/lib/seo";
import { useBrandBySlug } from "@/lib/brands";
import { useAllProducts } from "@/hooks/useProducts";
import { useWishlist } from "@/hooks/useWishlist";

export default function BrandPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: brand, isLoading: brandLoading } = useBrandBySlug(slug);
  const { products, loading: productsLoading } = useAllProducts();
  const wishlist = useWishlist();

  const brandProducts = useMemo(
    () => (brand ? products.filter((p) => p.brandId === brand.id) : []),
    [products, brand]
  );

  if (brandLoading) {
    return (
      <div className="container py-16 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!brand) {
    return (
      <div className="container py-6">
        <BackButton />
        <div className="text-center py-16 bg-card rounded-lg border border-border">
          <Package className="w-12 h-12 mx-auto text-muted-foreground/50 mb-3" />
          <p className="text-foreground font-medium">এই ব্র্যান্ডটি পাওয়া যায়নি</p>
          <p className="text-sm text-muted-foreground mt-1">ব্র্যান্ডটি সরানো হয়েছে বা নিষ্ক্রিয় করা হয়েছে।</p>
          <Link to="/brands" className="mt-3 inline-block text-primary hover:underline text-sm">
            সব ব্র্যান্ড দেখুন
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container py-6">
      <SEO
        title={`${brand.name} — ব্র্যান্ডের প্রোডাক্ট`}
        description={
          brand.description ||
          `${brand.name} ব্র্যান্ডের সব প্রোডাক্ট কিনুন Mega Multi Shop থেকে সেরা দামে, ক্যাশ অন ডেলিভারিসহ।`
        }
        path={`/brand/${brand.slug}`}
        image={brand.logoUrl || undefined}
        jsonLd={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Brands", path: "/brands" },
          { name: brand.name, path: `/brand/${brand.slug}` },
        ])}
      />
      <BackButton />
      <div className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
        <Link to="/" className="hover:text-primary">Home</Link>
        <span>/</span>
        <Link to="/brands" className="hover:text-primary">Brands</Link>
        <span>/</span>
        <span className="min-w-0 truncate text-foreground">{brand.name}</span>
      </div>

      <div className="relative mb-6 overflow-hidden rounded-3xl bg-gradient-hero px-5 py-6 text-white shadow-elevated sm:px-7">
        <div className="absolute inset-0 bg-dots opacity-40" aria-hidden />
        <div className="relative flex items-center gap-4">
          {brand.logoUrl ? (
            <img
              src={brand.logoUrl}
              alt={brand.name}
              className="h-16 w-16 shrink-0 rounded-2xl bg-white/95 object-contain p-1.5 sm:h-20 sm:w-20"
            />
          ) : (
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/15 font-display text-3xl font-extrabold sm:h-20 sm:w-20">
              {brand.name.charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 font-display text-xl font-extrabold sm:text-2xl">
              <Tag className="h-5 w-5 shrink-0" />
              <span className="min-w-0 truncate">{brand.name}</span>
            </h1>
            <p className="mt-1 text-xs text-white/85 sm:text-sm">
              {productsLoading
                ? "প্রোডাক্ট লোড হচ্ছে..."
                : `${brandProducts.length.toLocaleString("en-IN")}টি প্রোডাক্ট • ক্যাশ অন ডেলিভারি`}
            </p>
            {brand.description && (
              <p className="mt-2 max-w-2xl text-xs leading-relaxed text-white/85 sm:text-sm">
                {brand.description}
              </p>
            )}
          </div>
        </div>
      </div>

      {productsLoading ? (
        <div className="grid grid-cols-3 gap-1 -mx-2 sm:mx-0 sm:gap-3 sm:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="bg-card rounded-xl border border-border p-2 space-y-2 animate-pulse">
              <div className="aspect-square rounded-lg bg-muted" />
              <div className="h-3 bg-muted rounded w-3/4" />
              <div className="h-3 bg-muted rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : brandProducts.length > 0 ? (
        <div className="grid grid-cols-3 gap-1 -mx-2 sm:mx-0 sm:gap-3 sm:grid-cols-4 lg:grid-cols-5">
          {brandProducts.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              isWishlisted={wishlist.isInWishlist(p.id)}
              onToggleWishlist={() => wishlist.toggleWishlist(p.id)}
            />
          ))}
        </div>
      ) : (
        <div className="text-center py-16 bg-card rounded-lg border border-border">
          <Package className="w-12 h-12 mx-auto text-muted-foreground/50 mb-3" />
          <p className="text-muted-foreground">এই ব্র্যান্ডের কোনো প্রোডাক্ট এখনো যোগ করা হয়নি</p>
          <Link to="/products" className="mt-3 inline-block text-primary hover:underline text-sm">
            সব প্রোডাক্ট দেখুন
          </Link>
        </div>
      )}
    </div>
  );
}
