import { useState } from "react";
import { thumbUrl } from "@/lib/imageThumb";
import { Link } from "react-router-dom";
import { categories } from "@/data/categories";
import { useHomepageData } from "@/hooks/useProducts";
import { useReveal } from "@/hooks/useReveal";
import SEO from "@/components/seo/SEO";
import type { Category } from "@/types";

/**
 * "প্রোডাক্ট" tab (owner request 2026-12-14, layout modelled on the
 * ShopBase BD product tab he screenshotted): every category group as a
 * gradient header pill (Bengali name + live total) followed by a
 * 4-across grid of subcategory tiles (photo, count badge, Bengali
 * name). Counts/photos come from the SWR-cached homepage_data payload,
 * so the page opens instantly with real numbers — no catalogue
 * download. Tapping a tile opens that subcategory in the compact
 * 3-column grid. Design language matched to the reference screenshots on owner order (2026-12-14 evening); our name/counts throughout.
 */

const bn = (n: number) => n.toLocaleString("bn-BD");

/** Small orange ray marks flanking the group title, like the
 *  reference screenshots. */
function SparkleRays({ flip }: { flip?: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 14 20"
      className={`h-4 w-3 shrink-0 text-orange-400 ${flip ? "-scale-x-100" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
    >
      <path d="M12 2 L7 7" />
      <path d="M13 10 L6 10" />
      <path d="M12 18 L7 13" />
    </svg>
  );
}

function GroupSection({
  group,
  countFor,
  imageFor,
  onImgError,
}: {
  group: Category;
  countFor: (slug: string, staticCount?: number) => number;
  imageFor: (slug: string) => string | undefined;
  onImgError: (url: string) => void;
}) {
  const headingRef = useReveal<HTMLDivElement>();
  const subs = group.subcategories || [];
  const groupTotal = subs.reduce((n, s) => n + countFor(s.slug, s.productCount), 0);

  return (
    <section className="mb-8 sm:mb-10">
      <div ref={headingRef}>
        <Link
          to={`/products?category=${group.slug}`}
          className="flex items-center justify-center gap-2.5 rounded-full border border-pink-300/80 bg-gradient-to-r from-pink-100 via-purple-50 to-sky-100 px-4 py-2.5 shadow-sm transition-shadow hover:shadow"
        >
          <SparkleRays flip />
          <h2 className="text-center font-display text-base font-extrabold tracking-tight text-purple-800 sm:text-xl">
            {group.name} ({bn(groupTotal)})
          </h2>
          <SparkleRays />
        </Link>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-2 sm:mt-4 sm:grid-cols-6 sm:gap-3 md:grid-cols-7 lg:grid-cols-8">
        {subs.map((sub) => {
          const count = countFor(sub.slug, sub.productCount);
          const img = imageFor(sub.slug);
          return (
            <Link
              key={sub.id}
              to={`/products?category=${sub.slug}&view=compact`}
              className="group relative rounded-2xl bg-gradient-to-br from-pink-300/70 via-purple-200/60 to-sky-300/70 p-[1.5px] shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-hover"
            >
              <span className="relative flex h-full flex-col overflow-hidden rounded-[14px] bg-white">
              <span className="absolute right-1.5 top-1.5 z-10 rounded-full bg-purple-100/95 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-purple-700 shadow-sm sm:text-[11px]">
                {bn(count)}
              </span>
              <span className="relative block aspect-square w-full overflow-hidden bg-white">
                {img ? (
                  <img
                    src={thumbUrl(img, 240)}
                    alt={sub.name}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => { if (!e.currentTarget.dataset.fbk) { e.currentTarget.dataset.fbk = "1"; e.currentTarget.src = img; return; } onImgError(img); }}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-pink-50 via-purple-50 to-sky-50 text-3xl sm:text-4xl">
                    {group.icon}
                  </span>
                )}
              </span>
              <span className="flex min-h-[2.4rem] items-center justify-center px-1 py-1.5 text-center text-[11px] font-semibold leading-snug text-purple-800 sm:min-h-[2.6rem] sm:text-[13px]">
                <span className="line-clamp-2">{sub.name}</span>
              </span>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export default function Categories() {
  const { data } = useHomepageData();
  const liveReady = data.totalProducts > 0;
  const [failedImgs, setFailedImgs] = useState<ReadonlySet<string>>(new Set());

  // Live counts once the homepage payload lands; static category-tree
  // counts as the cold-open fallback so tiles never show fake zeros.
  const countFor = (slug: string, staticCount?: number) =>
    liveReady ? data.categories[slug]?.count || 0 : staticCount || 0;

  const imageFor = (slug: string) =>
    (data.categories[slug]?.images || []).find((u) => !failedImgs.has(u));

  const onImgError = (url: string) =>
    setFailedImgs((prev) => {
      const next = new Set(prev);
      next.add(url);
      return next;
    });

  return (
    <div className="bg-gradient-to-b from-purple-50/80 via-[#faf8ff] to-sky-50/60">
    <div className="container py-6 sm:py-10">
      <SEO
        title="প্রোডাক্ট — সব ক্যাটাগরি"
        description="Mega Multi Shop-এর সব ক্যাটাগরি ও সাব-ক্যাটাগরি এক জায়গায় — পছন্দের ক্যাটাগরি বেছে নিয়ে সেরা দামে কিনুন, ক্যাশ অন ডেলিভারিসহ সারা বাংলাদেশে।"
        path="/categories"
      />
      <div className="mb-6 text-center sm:mb-8">
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-purple-800 sm:text-3xl">
          প্রোডাক্ট
        </h1>
        <p className="mt-1.5 text-[13px] text-muted-foreground sm:text-sm">
          ১৩টি ক্যাটাগরি • ১০৭টি সাব-ক্যাটাগরি
          {liveReady ? ` • ${bn(data.totalProducts)}টি প্রোডাক্ট` : ""}
        </p>
      </div>

      {categories.map((group) => (
        <GroupSection
          key={group.id}
          group={group}
          countFor={countFor}
          imageFor={imageFor}
          onImgError={onImgError}
        />
      ))}
    </div>
    </div>
  );
}
