import { useMemo } from "react";
import ProductRail from "./ProductRail";
import { useHomepageData, useProductsByIds } from "@/hooks/useProducts";
import type { Product } from "@/types";

/**
 * Homepage curated rails (2026-12-12 redesign): জনপ্রিয় প্রোডাক্ট and
 * আজকের সেরা ডিল — candidates come from the homepage_data() RPC
 * (review/rating-ranked and real-discount-ranked, 30 each) instead of
 * downloading the full catalogue. No sales ledger exists yet, so
 * "popular" remains the honest review proxy; deals rank by real
 * discount %. Client dedupes duplicate SKUs and shows 12 (two full
 * desktop rows of 6).
 */
function dedupe(list: Product[]) {
  const seen = new Set<string>();
  return list.filter((p) => {
    const key = p.name.toLowerCase().replace(/[-\s]\d+$/, "").trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function useRails() {
  const { data, loading } = useHomepageData();
  const popular = useMemo(() => dedupe(data.popular).slice(0, 12), [data.popular]);
  const todaysDeals = useMemo(() => dedupe(data.deals).slice(0, 12), [data.deals]);
  return { popular, todaysDeals, loading };
}

export function PopularRail() {
  const { popular, loading } = useRails();
  return (
    <ProductRail
      eyebrow="Popular Picks"
      title="জনপ্রিয় প্রোডাক্ট"
      products={popular}
      viewAllHref="/products"
      loading={loading}
    />
  );
}

export function DealsRail() {
  const { todaysDeals, loading } = useRails();
  return (
    <ProductRail
      eyebrow="Today's Deals"
      title="আজকের সেরা ডিল"
      products={todaysDeals}
      viewAllHref="/products"
      loading={loading}
    />
  );
}

export default function DiscoverySections() {
  return (
    <>
      <PopularRail />
      <DealsRail />
    </>
  );
}

export function RecentlyViewedRail() {
  const ids = useMemo<string[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem("mms_recently_viewed") || "[]");
      return Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === "string").slice(0, 12)
        : [];
    } catch {
      return [];
    }
  }, []);
  const { products: recent, loading } = useProductsByIds(ids);

  if (ids.length === 0 || (!loading && recent.length === 0)) return null;
  return (
    <ProductRail
      eyebrow="Recently Viewed"
      title="আপনি সম্প্রতি দেখেছেন"
      products={recent}
      loading={loading && recent.length === 0}
    />
  );
}
