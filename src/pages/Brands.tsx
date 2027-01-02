import { Link } from "react-router-dom";
import { Tag, PackageSearch } from "lucide-react";
import BackButton from "@/components/ui/BackButton";
import SEO from "@/components/seo/SEO";
import { breadcrumbJsonLd } from "@/lib/seo";
import { useBrands, useBrandProductCounts } from "@/lib/brands";

function BrandSkeleton() {
  return (
    <div className="bg-card rounded-2xl border border-border p-4 space-y-3 animate-pulse">
      <div className="h-16 w-16 rounded-xl bg-muted" />
      <div className="h-4 bg-muted rounded w-2/3" />
      <div className="h-3 bg-muted rounded w-1/3" />
    </div>
  );
}

export default function Brands() {
  const { data: brands = [], isLoading } = useBrands(true);
  const { data: counts, isLoading: countsLoading } = useBrandProductCounts();

  // Public grid hides brands with no products yet — a brand only
  // becomes a real shopping destination once products are assigned.
  const visible = brands.filter((b) => (counts?.get(b.id) || 0) > 0);
  const loading = isLoading || countsLoading;

  return (
    <div className="container py-3">
      <SEO
        title="সব ব্র্যান্ড — Brands"
        description="Mega Multi Shop-এ পাওয়া যাচ্ছে এমন সব ব্র্যান্ডের প্রোডাক্ট কিনুন সেরা দামে, ক্যাশ অন ডেলিভারিসহ সারা বাংলাদেশে।"
        path="/brands"
        jsonLd={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Brands", path: "/brands" },
        ])}
      />
      <BackButton />
      <div className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
        <Link to="/" className="hover:text-primary">Home</Link>
        <span>/</span>
        <span className="text-foreground">Brands</span>
      </div>

      <div className="relative mb-3 overflow-hidden rounded-3xl bg-gradient-hero px-5 py-3 text-white shadow-elevated sm:px-7">
        <div className="absolute inset-0 bg-dots opacity-40" aria-hidden />
        <div className="relative">
          <h1 className="font-display text-xl font-extrabold sm:text-2xl">সব ব্র্যান্ড</h1>
          <p className="mt-1 text-xs text-white/85 sm:text-sm">
            {loading
              ? "ব্র্যান্ড লোড হচ্ছে..."
              : `${visible.length.toLocaleString("en-IN")}টি ব্র্যান্ড • পছন্দের ব্র্যান্ডের প্রোডাক্ট কিনুন`}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <BrandSkeleton key={i} />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card px-4 py-6 text-center shadow-card">
          <PackageSearch className="w-12 h-12 mx-auto mb-3 text-muted-foreground/60" />
          <p className="text-base sm:text-lg font-medium text-foreground">এখনো কোনো ব্র্যান্ডের প্রোডাক্ট যোগ করা হয়নি</p>
          <p className="text-sm text-muted-foreground mt-1">
            ব্র্যান্ড অনুযায়ী প্রোডাক্ট যোগ হলেই এখানে দেখা যাবে।
          </p>
          <Link
            to="/products"
            className="mt-4 inline-block px-4 py-2 text-sm rounded-lg bg-gradient-primary text-primary-foreground"
          >
            সব প্রোডাক্ট দেখুন
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {visible.map((brand) => (
            <Link
              key={brand.id}
              to={`/brand/${brand.slug}`}
              className="group rounded-2xl border border-border bg-card p-4 shadow-card transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-hover"
            >
              {brand.logoUrl ? (
                <img
                  src={brand.logoUrl}
                  alt={brand.name}
                  loading="lazy"
                  className="h-16 w-16 rounded-xl object-contain bg-muted/40 p-1.5"
                />
              ) : (
                <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-primary/10 font-display text-2xl font-extrabold text-primary">
                  {brand.name.charAt(0).toUpperCase()}
                </span>
              )}
              <h2 className="mt-3 flex items-center gap-1.5 font-display text-sm font-bold leading-snug text-foreground group-hover:text-primary sm:text-base">
                <Tag className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="min-w-0 truncate">{brand.name}</span>
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {(counts?.get(brand.id) || 0).toLocaleString("en-IN")}টি প্রোডাক্ট
              </p>
              {brand.description && (
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                  {brand.description}
                </p>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
