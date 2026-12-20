import { useMemo, useState } from "react";
import { ExternalLink, FolderTree, Info, Layers, Package, Search } from "lucide-react";
import { categories } from "@/data/categories";
import { useHomepageData } from "@/hooks/useProducts";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Admin modernization Unit C — Categories (read-only).
 *
 * The category tree (13 groups / 107 subcategories) is code-defined in
 * src/data/categories.ts; there is no categories table to edit, and
 * this tab says so instead of faking CRUD. Live product counts come
 * from the SWR-cached homepage_data() RPC via useHomepageData (counts
 * keyed by products.category slug). Group totals include products
 * filed directly under the group slug plus all its subcategories.
 *
 * Clicking a category calls onOpenCategory(slug) when the layout unit
 * provides it; otherwise it opens the storefront listing
 * (/products?category=<slug>) in a new tab so the admin stays open.
 * (Replaces the layout unit's fallback CategoriesTab.)
 */

export interface CategoriesTabProps {
  onOpenCategory?: (slug: string) => void;
}

const cardClass = "min-w-0 rounded-xl border border-neutral-200 bg-white shadow-sm";

export default function CategoriesTab({ onOpenCategory }: CategoriesTabProps) {
  const { data, loading } = useHomepageData();
  const [search, setSearch] = useState("");

  const liveReady = data.totalProducts > 0;
  const countFor = (slug: string): number | null =>
    liveReady ? data.categories[slug]?.count || 0 : null;

  const totalSubs = useMemo(
    () => categories.reduce((n, g) => n + (g.subcategories?.length || 0), 0),
    [],
  );

  const groupTotal = (group: (typeof categories)[number]): number | null => {
    if (!liveReady) return null;
    const own = data.categories[group.slug]?.count || 0;
    const subs = (group.subcategories || []).reduce(
      (n, s) => n + (data.categories[s.slug]?.count || 0),
      0,
    );
    return own + subs;
  };

  // Products whose category slug is outside the known tree — reported,
  // never hidden, so the group totals can be reconciled with the total.
  const uncategorised = useMemo(() => {
    if (!liveReady) return null;
    const known = new Set<string>();
    categories.forEach((g) => {
      known.add(g.slug);
      (g.subcategories || []).forEach((s) => known.add(s.slug));
    });
    let inTree = 0;
    for (const [slug, value] of Object.entries(data.categories)) {
      if (known.has(slug)) inTree += value.count || 0;
    }
    return Math.max(0, data.totalProducts - inTree);
  }, [data, liveReady]);

  const emptySubs = useMemo(() => {
    if (!liveReady) return null;
    let n = 0;
    categories.forEach((g) =>
      (g.subcategories || []).forEach((s) => {
        if (!data.categories[s.slug]?.count) n += 1;
      }),
    );
    return n;
  }, [data, liveReady]);

  const visibleGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q)
      return categories.map((g) => ({ group: g, subs: g.subcategories || [], groupMatches: true }));
    return categories
      .map((g) => {
        const groupMatches =
          g.name.toLowerCase().includes(q) || g.slug.toLowerCase().includes(q);
        const subs = (g.subcategories || []).filter(
          (s) => s.name.toLowerCase().includes(q) || s.slug.toLowerCase().includes(q),
        );
        return { group: g, subs: groupMatches ? g.subcategories || [] : subs, groupMatches };
      })
      .filter(({ subs, groupMatches }) => groupMatches || subs.length > 0);
  }, [search]);

  const fmtCount = (n: number | null): string =>
    n === null ? "—" : n.toLocaleString("en-US");

  const categoryLink = (
    slug: string,
    content: React.ReactNode,
    className: string,
  ) =>
    onOpenCategory ? (
      <button type="button" onClick={() => onOpenCategory(slug)} className={className}>
        {content}
      </button>
    ) : (
      <a
        href={`/category/${encodeURIComponent(slug)}`}
        target="_blank"
        rel="noreferrer"
        className={className}
      >
        {content}
      </a>
    );

  const summaryCards = [
    {
      label: "Category Groups",
      sub: "ক্যাটাগরি গ্রুপ",
      value: categories.length.toLocaleString("en-US"),
      icon: FolderTree,
      color: "#FF4B12",
    },
    {
      label: "Subcategories",
      sub: "সাব-ক্যাটাগরি",
      value: totalSubs.toLocaleString("en-US"),
      icon: Layers,
      color: "#FF4B12",
    },
    {
      label: "Total Products",
      sub: liveReady ? "লাইভ প্রোডাক্ট সংখ্যা" : "লাইভ সংখ্যা পাওয়া যায়নি",
      value: liveReady ? data.totalProducts.toLocaleString("en-US") : "—",
      icon: Package,
      color: "#F32D45",
    },
    {
      label: "Empty Subcategories",
      sub: "প্রোডাক্ট নেই এমন সাব-ক্যাটাগরি",
      value: fmtCount(emptySubs),
      icon: Layers,
      color: "#F59E0B",
    },
  ];

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      {/* ── Summary ── */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {summaryCards.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className={`${cardClass} p-4 sm:p-5`}>
              <span
                className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-lg"
                style={{ backgroundColor: `${s.color}1A`, color: s.color }}
              >
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              {loading && !liveReady ? (
                <Skeleton className="h-7 w-20" />
              ) : (
                <p className="break-words text-lg font-bold leading-tight text-neutral-900 sm:text-2xl">
                  {s.value}
                </p>
              )}
              <p className="text-xs font-medium text-neutral-500 sm:text-sm">{s.label}</p>
              <p className="text-[11px] text-neutral-500">{s.sub}</p>
            </div>
          );
        })}
      </div>

      <p className="flex items-start gap-1.5 text-[11px] leading-snug text-neutral-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          ক্যাটাগরির কাঠামো কোডে নির্ধারিত (src/data/categories.ts) — ডেটাবেসে আলাদা categories
          টেবিল নেই, তাই এই পেজটি read-only; এখানে ক্যাটাগরি যোগ/এডিট করা যায় না। প্রোডাক্টের
          সংখ্যাগুলো লাইভ ডেটাবেস থেকে আসছে।
          {!liveReady && !loading
            ? " এই মুহূর্তে লাইভ সংখ্যা লোড করা যায়নি, তাই সংখ্যার জায়গায় “—” দেখানো হচ্ছে।"
            : ""}
          {uncategorised !== null && uncategorised > 0
            ? ` ${uncategorised.toLocaleString("en-US")}টি প্রোডাক্ট এমন category slug-এ আছে যা এই কাঠামোর বাইরে।`
            : ""}
        </span>
      </p>

      {/* ── Search ── */}
      <div className="relative min-w-0">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"
          aria-hidden
        />
        <input
          className="w-full min-w-0 rounded-lg border border-neutral-200 bg-white py-2 pl-9 pr-3 text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-[#FF4B12]/50"
          placeholder="ক্যাটাগরি খুঁজুন — নাম বা slug দিয়ে…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search categories"
        />
      </div>

      {/* ── Groups ── */}
      {loading && !liveReady ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4 lg:grid-cols-2" aria-label="ক্যাটাগরি লোড হচ্ছে">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-56 rounded-xl" />
          ))}
        </div>
      ) : visibleGroups.length === 0 ? (
        <div className={`${cardClass} flex flex-col items-center gap-1.5 px-4 py-10 text-center`}>
          <FolderTree className="h-5 w-5 text-neutral-400" aria-hidden />
          <p className="text-sm text-neutral-500">
            “{search.trim()}” নামে কোনো ক্যাটাগরি পাওয়া যায়নি।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 sm:gap-4 lg:grid-cols-2">
          {visibleGroups.map(({ group, subs }) => {
            const total = groupTotal(group);
            return (
              <section key={group.id} className={`${cardClass} overflow-hidden`}>
                {categoryLink(
                  group.slug,
                  <>
                    <span className="text-lg leading-none" aria-hidden>
                      {group.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display text-sm font-bold text-white sm:text-base">
                        {group.name}
                      </span>
                      <span className="block truncate text-[11px] text-white/85">
                        {group.slug} · {(group.subcategories || []).length}টি সাব-ক্যাটাগরি
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-white/20 px-2.5 py-1 text-xs font-bold text-white">
                      {fmtCount(total)}টি প্রোডাক্ট
                    </span>
                    {!onOpenCategory && (
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-white/85" aria-hidden />
                    )}
                  </>,
                  "flex w-full items-center gap-2.5 bg-gradient-to-r from-[#FF4B12] to-[#F32D45] px-4 py-3 text-left transition-opacity hover:opacity-95",
                )}
                <ul className="divide-y divide-neutral-200/70">
                  {subs.map((sub) => {
                    const count = countFor(sub.slug);
                    return (
                      <li key={sub.id} className="min-w-0">
                        {categoryLink(
                          sub.slug,
                          <>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-neutral-900">
                                {sub.name}
                              </span>
                              <span className="block truncate text-[11px] text-neutral-500">
                                {sub.slug}
                              </span>
                            </span>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                count === 0
                                  ? "bg-neutral-100 text-neutral-500"
                                  : "bg-[#FF4B12]/10 text-[#FF4B12]"
                              }`}
                            >
                              {fmtCount(count)}
                            </span>
                          </>,
                          "flex w-full items-center gap-2 px-4 py-2.5 text-left transition-colors hover:bg-neutral-50",
                        )}
                      </li>
                    );
                  })}
                  {subs.length === 0 && (
                    <li className="px-4 py-3 text-xs text-neutral-500">
                      এই গ্রুপে কোনো সাব-ক্যাটাগরি নেই।
                    </li>
                  )}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
