import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { categories } from "@/data/categories";
import { useHomepageData } from "@/hooks/useProducts";
import { PRODUCT_COUNT_FLOOR } from "@/lib/siteStats";

/**
 * Homepage category strip (2026-12-12 redesign): circular real-photo
 * tiles with Bengali labels — light and scannable, replacing the heavy
 * photo-tile grid on the homepage only. Category → subcategory tile
 * pages are unchanged. Counts are live from the catalogue.
 */
export default function CategoryGrid() {
  const { data } = useHomepageData();
  const liveReady = data.totalProducts > 0;
  const [failedImgs, setFailedImgs] = useState<ReadonlySet<string>>(new Set());

  const countFor = (slug: string, subs?: { slug: string }[]) => {
    if (!liveReady) return undefined;
    return [slug, ...(subs || []).map((s) => s.slug)].reduce(
      (n, s) => n + (data.categories[s]?.count || 0),
      0
    );
  };
  const totalLive = liveReady ? data.totalProducts : PRODUCT_COUNT_FLOOR;

  const imageFor = (slug: string, subs?: { slug: string }[]) => {
    for (const s of [slug, ...(subs || []).map((x) => x.slug)]) {
      for (const img of data.categories[s]?.images || []) {
        if (!failedImgs.has(img)) return img;
      }
    }
    return undefined;
  };

  return (
    <section className="container py-10 sm:py-14 lg:py-16">
      <div className="mb-7 flex items-end justify-between gap-3 sm:mb-9">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
            Shop by Category
          </p>
          <h2 className="mt-1.5 font-display text-[22px] font-extrabold tracking-tight text-foreground sm:text-3xl">
            আপনার পছন্দের ক্যাটাগরি
          </h2>
          <p className="mt-1.5 text-[13px] text-muted-foreground sm:text-sm">
            ১৩টি ক্যাটাগরি • ১০৭টি সাব-ক্যাটাগরি • {totalLive.toLocaleString("bn-BD")}টি প্রোডাক্ট
          </p>
        </div>
        <Link
          to="/products"
          className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary transition-colors hover:text-primary/80"
        >
          সব দেখুন <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Mobile: one swipeable row. Desktop: wrapped grid. */}
      <div className="-mx-4 flex gap-5 overflow-x-auto px-4 pb-2 scrollbar-hide sm:mx-0 sm:grid sm:grid-cols-5 sm:gap-x-4 sm:gap-y-8 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-7">
        {categories.map((cat) => {
          const img = imageFor(cat.slug, cat.subcategories);
          const count = countFor(cat.slug, cat.subcategories) ?? cat.productCount;
          return (
            <Link
              key={cat.id}
              to={`/products?category=${cat.slug}`}
              className="group flex w-[5.25rem] shrink-0 flex-col items-center text-center sm:w-auto"
            >
              <span className="relative block h-[4.5rem] w-[4.5rem] overflow-hidden rounded-full bg-orange-50 ring-1 ring-orange-100 transition-all duration-300 group-hover:ring-2 group-hover:ring-primary/50 sm:h-24 sm:w-24 lg:h-28 lg:w-28">
                {img ? (
                  <img
                    src={img}
                    alt={cat.name}
                    loading="lazy"
                    decoding="async"
                    onError={() =>
                      setFailedImgs((prev) => {
                        const next = new Set(prev);
                        next.add(img);
                        return next;
                      })
                    }
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-3xl sm:text-4xl">
                    {cat.icon}
                  </span>
                )}
              </span>
              <span className="mt-2.5 text-[13px] font-semibold leading-snug text-foreground transition-colors group-hover:text-primary sm:text-sm">
                {cat.name}
              </span>
              <span className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                {count > 0 ? `${count.toLocaleString("bn-BD")}টি প্রোডাক্ট` : "শীঘ্রই আসছে"}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
