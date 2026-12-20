import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useHomepageData } from "@/hooks/useProducts";
import { PRODUCT_COUNT_LABEL } from "@/lib/siteStats";
import { thumbUrl } from "@/lib/imageThumb";

/**
 * Premium airy hero (2026-12-12 redesign): one message, one pill CTA,
 * real catalogue photography in arch/rounded shapes on a soft warm
 * gradient. No search box / chips / badges / marquee — the header owns
 * search, the trust strip below owns reassurance.
 */

// Category groups whose real product photos style the hero composition.
const HERO_PHOTO_GROUPS = ["womens-clothing", "gents-winter", "bag-collection"];

// Static, resized copies of the current hero photos in our own Supabase
// Storage. These render on the very first paint (the main one is also
// preloaded from index.html), so the hero never waits for the
// homepage_data RPC or a full-size ShopBase hotlink. RPC candidates are
// only a fallback if a static photo fails to load.
const HERO_STATIC_PHOTOS = [
  "https://qjcixsiuhxtagrccwjkg.supabase.co/storage/v1/object/public/site-assets/hero/hero-womens-clothing-20261214.webp",
  "https://qjcixsiuhxtagrccwjkg.supabase.co/storage/v1/object/public/site-assets/hero/hero-gents-winter-20261214.webp",
  "https://qjcixsiuhxtagrccwjkg.supabase.co/storage/v1/object/public/site-assets/hero/hero-bag-collection-20261214.webp",
];

export default function HeroBanner() {
  const { data } = useHomepageData();
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());

  // Static photo first per slot, then live RPC candidates for that
  // group (dead-image fallback); emoji only if every candidate fails.
  const photos = useMemo(() => {
    const picked: (string | undefined)[] = [];
    HERO_PHOTO_GROUPS.forEach((slug, index) => {
      const candidates = [HERO_STATIC_PHOTOS[index], ...(data.hero[slug] || [])];
      picked.push(
        candidates.find(
          (candidate) => candidate && !failed.has(candidate) && !picked.includes(candidate)
        )
      );
    });
    return picked;
  }, [data.hero, failed]);

  const markFailed = (img: string) =>
    setFailed((prev) => {
      const next = new Set(prev);
      next.add(img);
      return next;
    });

  return (
    <section className="relative overflow-hidden bg-[linear-gradient(135deg,#fff7ed_0%,#ffedd5_45%,#ffe4e6_100%)]">
      {/* soft ambient blobs, kept pale */}
      <div className="absolute -top-32 right-[-6rem] hidden h-80 w-80 rounded-full bg-orange-200/40 blur-3xl sm:block" aria-hidden />
      <div className="absolute -bottom-40 left-[-4rem] hidden h-72 w-72 rounded-full bg-rose-200/40 blur-3xl sm:block" aria-hidden />

      <div className="relative container py-8 sm:py-12 md:py-16 lg:py-20">
        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-8 md:grid-cols-2 md:gap-10 lg:gap-14">
          {/* Copy */}
          <div className="text-center md:text-left">
            <p className="hero-anim-slide text-[11px] font-bold uppercase tracking-normal text-primary sm:text-xs">
              বাংলাদেশের নিজস্ব মার্কেটপ্লেস
            </p>
            <h1 className="mt-4 font-display text-[2rem] font-extrabold leading-[1.18] tracking-tight text-foreground sm:text-4xl sm:leading-[1.12] md:text-[2.75rem] lg:text-[3.4rem]">
              <span className="hero-anim hero-d1 block">সবকিছু এক জায়গায়,</span>
              <span className="hero-anim hero-d2 block text-primary">সেরা দামে।</span>
            </h1>
            <p className="hero-anim hero-d3 mx-auto mt-4 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base md:mx-0">
              {PRODUCT_COUNT_LABEL} প্রোডাক্ট — পোশাক, উইন্টার কালেকশন, ব্যাগ, হোম ডেকোরসহ
              সবকিছু, ক্যাশ অন ডেলিভারিতে সারা দেশে।
            </p>
            <div className="hero-anim hero-d4 mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 md:justify-start">
              <Link
                to="/products"
                className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-bold text-white shadow-[0_12px_28px_-8px_hsl(16_100%_52%/0.55)] transition-transform hover:-translate-y-0.5"
              >
                এখনই শপ করুন
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/become-reseller"
                className="inline-flex min-h-[44px] items-center text-sm font-semibold text-foreground/80 underline decoration-primary/40 decoration-2 underline-offset-4 transition-colors hover:text-primary"
              >
                রিসেলার হোন — ফ্রি
              </Link>
            </div>
          </div>

          {/* Real catalogue photography composition */}
          <div className="relative mx-auto w-full max-w-[26rem] md:max-w-none" aria-hidden={photos.every((photo) => !photo)}>
            <div className="flex items-end justify-center gap-4 sm:gap-5">
              {/* main arch photo */}
              <div className="relative h-52 w-[58%] overflow-hidden rounded-b-[1.75rem] rounded-t-[9rem] bg-orange-100 shadow-[0_24px_48px_-16px_hsl(20_20%_10%/0.25)] sm:h-[17rem] md:h-[21rem] lg:h-[26rem]">
                {photos[0] ? (
                  <img
                    src={thumbUrl(photos[0], 640, false)}
                    alt="Mega Multi Shop কালেকশন"
                    loading="eager"
                    fetchPriority="high"
                    decoding="async"
                    onError={() => markFailed(photos[0])}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-6xl">👗</div>
                )}
              </div>
              {/* side column: two smaller rounded photos */}
              <div className="flex w-[38%] flex-col gap-4 sm:gap-5">
                <div className="relative h-28 overflow-hidden rounded-[1.75rem] bg-rose-100 shadow-[0_18px_36px_-14px_hsl(20_20%_10%/0.25)] sm:h-36 md:h-44 lg:h-52">
                  {photos[1] ? (
                    <img
                      src={thumbUrl(photos[1], 400, false)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      onError={() => markFailed(photos[1])}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-4xl">🧥</div>
                  )}
                </div>
                <div className="relative h-20 overflow-hidden rounded-[1.75rem] bg-amber-100 shadow-[0_18px_36px_-14px_hsl(20_20%_10%/0.25)] sm:h-28 md:h-36 lg:h-40">
                  {photos[2] ? (
                    <img
                      src={thumbUrl(photos[2], 400, false)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      onError={() => markFailed(photos[2])}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-4xl">👜</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
