import { Suspense, useEffect } from "react";
import { captureAffiliateRef } from "@/lib/affiliate";
import { useSearchParams } from "react-router-dom";
import SEO from "@/components/seo/SEO";
import HeroBanner from "@/components/home/HeroBanner";
import CampaignBanner from "@/components/CampaignBanner";
import TrustStrip from "@/components/home/TrustStrip";
import CategoryGrid from "@/components/home/CategoryGrid";
import { PopularRail, DealsRail } from "@/components/home/DiscoverySections";
import { lazyWithRetry as lazy } from "@/lib/lazyWithRetry";

// Below-fold sections stay out of the first-paint bundle. Their
// placeholders reserve approximately the rendered height so loading
// them does not shift the page under the reader.
const PromoBanners = lazy(() => import("@/components/home/PromoBanners"));
const RecentlyViewedRail = lazy(() =>
  import("@/components/home/DiscoverySections").then((module) => ({
    default: module.RecentlyViewedRail,
  }))
);
const BundlesSection = lazy(() => import("@/components/home/BundlesSection"));
const MixedSection = lazy(() => import("@/components/home/MixedSection"));
const NewsletterSignup = lazy(() => import("@/components/home/NewsletterSignup"));

/**
 * Homepage (2026-12-12 premium redesign): hero → trust strip →
 * circular categories → popular products → promo banners → deals →
 * recently viewed (when present) → bundles (when active) →
 * newsletter. Curated and airy; every section uses real catalogue data.
 */
const Index = () => {
  const [searchParams] = useSearchParams();

  useEffect(() => {
    const ref = searchParams.get("ref");
    if (ref) captureAffiliateRef(ref);
  }, [searchParams]);

  return (
    <div className="min-h-screen">
      {/* Step 14: home meta. The WebSite/SearchAction + Organization
          schemas live statically in index.html as one @graph (SEO U3),
          so they are not re-emitted here. */}
      <SEO
        title="MegaMultiShop — ৯,৩০০+ প্রোডাক্ট, সারা বাংলাদেশে ক্যাশ অন ডেলিভারি"
        description="ফ্যাশন, গ্যাজেট, হোম অ্যান্ড ডেকোরসহ ৯,৩০০+ প্রোডাক্ট এক ঠিকানায়। সারা বাংলাদেশে ক্যাশ অন ডেলিভারি, ৭ দিনের রিটার্ন। হটলাইন: 01623-334842"
        path="/"
      />
      <HeroBanner />
      {/* Monthly reseller campaign (auto-generated) — slim strip */}
      <div className="container pt-3 sm:pt-4"><CampaignBanner variant="compact" /></div>
      <TrustStrip />
      <CategoryGrid />
      <PopularRail />
      <Suspense
        fallback={
          <div
            className="container min-h-[24.5rem] py-2 sm:min-h-[28.5rem] sm:py-4 lg:min-h-[14.5rem]"
            aria-hidden
          />
        }
      >
        <PromoBanners />
      </Suspense>
      <DealsRail />
      {/* Maximum mixed products from all categories (owner request
          2026-12-14) — interleaved feed with load-more. */}
      <Suspense
        fallback={
          <div className="container min-h-[60rem] py-10 sm:min-h-[48rem] lg:min-h-[36rem]" aria-hidden />
        }
      >
        <MixedSection />
      </Suspense>
      <Suspense fallback={<div className="min-h-px" aria-hidden />}>
        <RecentlyViewedRail />
      </Suspense>
      {/* Bundle offers (step 11 — renders nothing when none are active) */}
      <Suspense fallback={<div className="min-h-px" aria-hidden />}>
        <BundlesSection />
      </Suspense>
      <Suspense
        fallback={
          <div className="min-h-[26rem] bg-[#fff6ec] sm:min-h-[22rem] lg:min-h-[16rem]" aria-hidden />
        }
      >
        <NewsletterSignup />
      </Suspense>
    </div>
  );
};

export default Index;
