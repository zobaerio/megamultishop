import { Truck, RotateCcw, Package, ShieldCheck } from "lucide-react";
import { PRODUCT_COUNT_LABEL } from "@/lib/siteStats";

/** Quiet reassurance band directly under the hero — real shop facts only. */
const ITEMS = [
  { icon: Truck, label: "সারাদেশে ক্যাশ অন ডেলিভারি" },
  { icon: RotateCcw, label: "৭ দিনের সহজ রিটার্ন" },
  { icon: Package, label: `${PRODUCT_COUNT_LABEL} প্রোডাক্ট` },
  { icon: ShieldCheck, label: "নিরাপদ পেমেন্ট (bKash/Nagad)" },
];

export default function TrustStrip() {
  return (
    <section className="border-b border-orange-100 bg-[#fffaf3]">
      <div className="container grid grid-cols-2 gap-x-4 gap-y-4 py-6 md:grid-cols-4 lg:py-7">
        {ITEMS.map((item) => (
          <div key={item.label} className="flex items-center justify-center gap-2.5 text-center lg:justify-start lg:text-left">
            <item.icon className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.8} />
            <span className="text-[13px] font-semibold leading-snug text-foreground/85 sm:text-sm">
              {item.label}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
