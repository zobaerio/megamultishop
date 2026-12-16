import { useMemo, useState } from "react";
import { thumbUrl } from "@/lib/imageThumb";
import { Link } from "react-router-dom";
import { Search, X } from "lucide-react";
import { categories } from "@/data/categories";
import { useHomepageData } from "@/hooks/useProducts";
import { useReveal } from "@/hooks/useReveal";
import SEO from "@/components/seo/SEO";
import type { Category } from "@/types";

/**
 * "প্রোডাক্ট" tab — owner order 2026-12-17: match the ShopBase BD
 * category page he screenshotted, under our own brand. Pastel
 * gradient group bars (Bengali name + live total in Bangla
 * numerals, orange ray marks), 4-across subcategory cards on
 * phones: white card, pastel gradient border, product photo
 * contained on white, lavender count badge top-right, purple
 * Bengali name below. Counts/photos come from the SWR-cached
 * homepage_data payload (real DB numbers, instant open).
 * Tapping a tile opens that subcategory straight onto products
 * (compact 3-column grid) — standing owner rule.
 */

const bn = (n: number) => n.toLocaleString("bn-BD");

/** Small orange ray marks flanking the group title, like the
 *  reference screenshot. */
function SparkleRays({ flip }: { flip?: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 14 20"
      className={`h-[18px] w-3 shrink-0 text-orange-400 ${flip ? "-scale-x-100" : ""}`}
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
  query,
  countFor,
  imageFor,
  onImgError,
}: {
  group: Category;
  query: string;
  countFor: (slug: string, staticCount?: number) => number;
  imageFor: (slug: string) => string | undefined;
  onImgError: (url: string) => void;
}) {
  const headingRef = useReveal<HTMLDivElement>();
  const allSubs = group.subcategories || [];
  const subs = query
    ? allSubs.filter(
        (s) =>
          s.name.includes(query) ||
          group.name.includes(query) ||
          s.slug.includes(query.toLowerCase()),
      )
    : allSubs;
  const groupTotal = allSubs.reduce(
    (n, s) => n + countFor(s.slug, s.productCount),
    0,
  );

  if (query && subs.length === 0) return null;

  return (
    <section id={`cat-${group.slug}`} className="mb-7 scroll-mt-32 sm:mb-9">
      <div ref={headingRef}>
        <Link
          to={`/products?category=${group.slug}`}
          className="flex items-center justify-center gap-2.5 rounded-2xl border border-pink-300/90 bg-gradient-to-r from-pink-100 via-purple-50 to-sky-100 px-4 py-3 shadow-[0_2px_10px_rgba(219,39,119,0.08)] transition-shadow hover:shadow-md sm:py-3.5"
        >
          <SparkleRays flip />
          <h2 className="text-center font-display text-[17px] font-extrabold tracking-tight text-purple-800 sm:text-[22px]">
            {group.name} ({bn(groupTotal)})
          </h2>
          <SparkleRays />
        </Link>
      </div>

      <div className="mt-2.5 grid grid-cols-4 gap-2 sm:mt-3.5 sm:grid-cols-6 sm:gap-3 md:grid-cols-7 lg:grid-cols-8 xl:grid-cols-10">
        {subs.map((sub) => {
          const count = countFor(sub.slug, sub.productCount);
          const img = imageFor(sub.slug);
          return (
            <Link
              key={sub.id}
              to={`/products?category=${sub.slug}&view=compact`}
              aria-label={`${sub.name} — ${bn(count)}টি প্রোডাক্ট`}
              className="group relative rounded-2xl bg-gradient-to-br from-pink-300/80 via-purple-200/70 to-sky-300/80 p-[1.5px] shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-hover active:scale-[0.98]"
            >
              <span className="relative flex h-full flex-col overflow-hidden rounded-[14px] bg-white">
                <span className="absolute right-1 top-1 z-10 min-w-[22px] rounded-full bg-purple-100/95 px-1.5 py-[3px] text-center text-[10px] font-extrabold leading-none text-purple-700 shadow-sm ring-1 ring-purple-200/70 sm:text-[11px]">
                  {bn(count)}
                </span>
                <span className="relative block aspect-[4/5] w-full overflow-hidden bg-white">
                  {img ? (
                    <img
                      src={thumbUrl(img, 240)}
                      alt={sub.name}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        if (!e.currentTarget.dataset.fbk) {
                          e.currentTarget.dataset.fbk = "1";
                          e.currentTarget.src = img;
                          return;
                        }
                        onImgError(img);
                      }}
                      className="h-full w-full object-contain p-1 transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-pink-50 via-purple-50 to-sky-50 text-3xl sm:text-4xl">
                      {group.icon}
                    </span>
                  )}
                </span>
                <span className="flex min-h-[2.5rem] flex-1 items-start justify-center px-1 pb-2 pt-0.5 text-center text-[12px] font-bold leading-snug text-purple-900 sm:min-h-[2.7rem] sm:text-[13px]">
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
  const [query, setQuery] = useState("");
  const q = query.trim();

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

  const matchCount = useMemo(() => {
    if (!q) return 0;
    return categories.reduce(
      (n, g) =>
        n +
        (g.subcategories || []).filter(
          (s) =>
            s.name.includes(q) ||
            g.name.includes(q) ||
            s.slug.includes(q.toLowerCase()),
        ).length,
      0,
    );
  }, [q]);

  const jumpTo = (slug: string) => {
    document
      .getElementById(`cat-${slug}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="bg-gradient-to-b from-pink-50/60 via-white to-sky-50/50">
      <div className="container px-3 py-4 sm:px-4 sm:py-8">
        <SEO
          title="প্রোডাক্ট — সব ক্যাটাগরি"
          description="Mega Multi Shop-এর সব ক্যাটাগরি ও সাব-ক্যাটাগরি এক জায়গায় — পছন্দের ক্যাটাগরি বেছে নিয়ে সেরা দামে কিনুন, ক্যাশ অন ডেলিভারিসহ সারা বাংলাদেশে।"
          path="/categories"
        />
        <div className="mb-4 text-center sm:mb-6">
          <h1 className="font-display text-[22px] font-extrabold tracking-tight text-purple-800 sm:text-3xl">
            প্রোডাক্ট
          </h1>
          <p className="mt-1 text-[12.5px] text-muted-foreground sm:text-sm">
            ১৩টি ক্যাটাগরি • ১০৭টি সাব-ক্যাটাগরি
            {liveReady ? ` • ${bn(data.totalProducts)}টি প্রোডাক্ট` : ""}
          </p>
        </div>

        {/* Subcategory search — filters tiles live, no page reload */}
        <div className="relative mx-auto mb-3 max-w-xl">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-purple-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            type="search"
            inputMode="search"
            placeholder="ক্যাটাগরি খুঁজুন… যেমন: হুডি, শাড়ি, ঘড়ি"
            aria-label="ক্যাটাগরি খুঁজুন"
            className="w-full rounded-full border border-purple-200 bg-white py-2.5 pl-10 pr-10 text-[14px] shadow-sm outline-none transition-shadow placeholder:text-muted-foreground/70 focus:border-purple-400 focus:shadow-md"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="খোঁজা মুছুন"
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-purple-100 text-purple-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Group jump chips */}
        {!q && (
          <div className="-mx-3 mb-5 flex gap-1.5 overflow-x-auto px-3 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0">
            {categories.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => jumpTo(g.slug)}
                className="shrink-0 rounded-full border border-purple-200 bg-white/90 px-3 py-1.5 text-[12px] font-semibold text-purple-800 shadow-sm transition-colors hover:bg-purple-50 active:bg-purple-100"
              >
                {g.icon} {g.name}
              </button>
            ))}
          </div>
        )}

        {q && matchCount === 0 ? (
          <div className="py-16 text-center">
            <p className="text-4xl">🔍</p>
            <p className="mt-3 font-semibold text-purple-900">
              “{q}” নামে কোনো ক্যাটাগরি পাওয়া যায়নি
            </p>
            <button
              type="button"
              onClick={() => setQuery("")}
              className="mt-4 rounded-full bg-purple-700 px-5 py-2 text-sm font-bold text-white"
            >
              সব ক্যাটাগরি দেখুন
            </button>
          </div>
        ) : (
          categories.map((group) => (
            <GroupSection
              key={group.id}
              group={group}
              query={q}
              countFor={countFor}
              imageFor={imageFor}
              onImgError={onImgError}
            />
          ))
        )}
      </div>
    </div>
  );
}
