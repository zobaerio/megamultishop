import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Store } from "lucide-react";
import { useHomepageData } from "@/hooks/useProducts";
import { useReveal } from "@/hooks/useReveal";
import { RESELLER_ICON_URL } from "@/lib/brandAssets";

/**
 * Two soft promo banners (2026-12-12 redesign): winter collection
 * (real category, real photo, discount claim computed from live data)
 * and the reseller programme. Stacked on mobile, side by side on desktop.
 */
export default function PromoBanners() {
  const { data } = useHomepageData();
  const [imgFailed, setImgFailed] = useState(false);
  const revealRef = useReveal<HTMLDivElement>();
  const winterPhoto = data.winter.image || undefined;
  const maxDiscount = data.winter.maxDiscountPct;

  return (
    <section className="container py-2 sm:py-4">
      <div ref={revealRef} className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:gap-5 md:grid-cols-2">
        {/* Winter collection */}
        <Link
          to="/category/gents-winter"
          className="group relative flex min-h-[11rem] overflow-hidden rounded-[1.75rem] bg-[linear-gradient(120deg,#fff1e6,#ffe4e6)] sm:min-h-[13rem]"
        >
          <div className="relative z-10 flex max-w-[62%] flex-col justify-center p-6 sm:p-8">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
              Winter Collection
            </p>
            <h3 className="mt-2 font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
              শীতের কালেকশন
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground sm:text-sm">
              হুডি, জ্যাকেট ও সুয়েটার
              {maxDiscount > 0 ? ` — সর্বোচ্চ ${maxDiscount.toLocaleString("bn-BD")}% ছাড়` : ""}
            </p>
            <span className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-[13px] font-bold text-white transition-transform group-hover:-translate-y-0.5">
              এখনই দেখুন <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
          {winterPhoto && !imgFailed ? (
            <img
              src={winterPhoto}
              alt="শীতের কালেকশন"
              loading="lazy"
              decoding="async"
              onError={() => setImgFailed(true)}
              className="absolute inset-y-0 right-0 h-full w-[46%] object-cover [mask-image:linear-gradient(to_left,black_72%,transparent)]"
            />
          ) : (
            <span className="absolute right-6 top-1/2 -translate-y-1/2 text-6xl" aria-hidden>
              🧥
            </span>
          )}
        </Link>

        {/* Reseller programme */}
        <Link
          to="/reseller-program"
          className="group relative flex min-h-[11rem] overflow-hidden rounded-[1.75rem] bg-[linear-gradient(120deg,#fffaf0,#ffedd5)] sm:min-h-[13rem]"
        >
          <div className="relative z-10 flex max-w-[78%] flex-col justify-center p-6 sm:p-8">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
              Reseller Programme
            </p>
            <h3 className="mt-2 font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
              রিসেলার হোন, আয় করুন
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground sm:text-sm">
              কোনো ইনভেস্টমেন্ট ছাড়াই ঘরে বসে ব্যবসা — ফ্রি রেজিস্ট্রেশন।
            </p>
            <span className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-foreground px-5 py-2.5 text-[13px] font-bold text-white transition-transform group-hover:-translate-y-0.5">
              ফ্রি যোগ দিন <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
          <img
            src={RESELLER_ICON_URL}
            alt="Mega Multi Shop Reseller"
            loading="lazy"
            decoding="async"
            className="absolute -right-2 top-1/2 w-32 -translate-y-1/2 object-contain drop-shadow-lg sm:right-6 sm:w-44"
          />
        </Link>
      </div>
    </section>
  );
}
