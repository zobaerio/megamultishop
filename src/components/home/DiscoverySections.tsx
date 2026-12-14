import { useMemo } from "react";
import ProductRail from "./ProductRail";
import { useHomepageData, useMixedProducts, useProductsByIds } from "@/hooks/useProducts";
import type { Product } from "@/types";

/**
 * Homepage curated rails (2026-12-12 redesign): জনপ্রিয় প্রোডাক্ট and
 * আজকের সেরা ডিল. Deals candidates come from the homepage_data()
 * RPC (real-discount-ranked). Popular now comes from the
 * mixed_products() feed (owner request 2026-12-14: mixed products
 * from ALL categories — the old review-proxy ranking was effectively
 * all sharees because sharee was imported last). First 12 of the
 * mixed feed; the "সব ক্যাটাগরির প্রোডাক্ট" grid continues from there.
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

export function PopularRail() {
  const { products, loading } = useMixedProducts();
  const popular = useMemo(() => products.slice(0, 12), [products]);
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
  const { data, loading } = useHomepageData();
  const todaysDeals = useMemo(() => dedupe(data.deals).slice(0, 12), [data.deals]);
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
