import { Link } from "react-router-dom";
import {
  ArrowRight, CreditCard, ExternalLink, Image, Megaphone, Settings,
  Ticket, Truck, UserCheck, type LucideIcon,
} from "lucide-react";
import type { AdminTab } from "./adminNav";

/**
 * Admin Settings hub. There is no single extractable settings component
 * in the codebase — payment numbers live in Payments, delivery charges
 * in Delivery, site/marketing keys in Marketing, banners in Website
 * Management, reseller rules in Resellers. This page links to those
 * real editors instead of duplicating (or faking) their controls.
 */
const SETTING_SECTIONS: {
  tab: AdminTab;
  icon: LucideIcon;
  title: string;
  description: string;
}[] = [
  {
    tab: "payments",
    icon: CreditCard,
    title: "Payment Settings",
    description: "bKash / Nagad numbers, bank details and WhatsApp number shown at checkout.",
  },
  {
    tab: "delivery",
    icon: Truck,
    title: "Delivery Settings",
    description: "Delivery charges, zones and courier configuration.",
  },
  {
    tab: "marketing",
    icon: Megaphone,
    title: "Marketing & Site Settings",
    description: "Announcement, tracking and other site-wide marketing keys.",
  },
  {
    tab: "banners",
    icon: Image,
    title: "Website Management",
    description: "Homepage banners and storefront visuals.",
  },
  {
    tab: "coupons",
    icon: Ticket,
    title: "Promotions & Coupons",
    description: "Coupon codes and promotional offers.",
  },
  {
    tab: "resellers",
    icon: UserCheck,
    title: "Reseller Settings",
    description: "Reseller tiers, withdrawal rules and application review.",
  },
];

const STOREFRONT_LINKS = [
  { to: "/", label: "Storefront home" },
  { to: "/products", label: "All products" },
  { to: "/categories", label: "Categories" },
  { to: "/brands", label: "Brands" },
  { to: "/track-order", label: "Track order" },
  { to: "/become-reseller", label: "Become a reseller" },
];

export default function AdminSettingsTab({
  onNavigate,
}: {
  onNavigate: (tab: AdminTab) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FF4B12]/10 text-[#FF4B12]">
          <Settings className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-neutral-900">Admin Settings</h2>
          <p className="text-sm text-neutral-500">
            Store settings live with the section they control — open one to edit
            the real values.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {SETTING_SECTIONS.map((s) => (
          <button
            key={s.tab}
            type="button"
            onClick={() => onNavigate(s.tab)}
            className="group rounded-xl border border-neutral-200 bg-white p-5 text-left shadow-sm transition-colors hover:border-orange-200"
          >
            <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#FF4B12]">
              <s.icon className="h-5 w-5" />
            </span>
            <span className="flex items-center gap-1.5 font-semibold text-neutral-900">
              {s.title}
              <ArrowRight className="h-4 w-4 text-neutral-300 transition-transform group-hover:translate-x-0.5 group-hover:text-[#FF4B12]" />
            </span>
            <span className="mt-1 block text-sm text-neutral-500">{s.description}</span>
          </button>
        ))}
      </div>

      <section className="rounded-xl border border-neutral-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 font-semibold text-neutral-900">Storefront</h3>
        <div className="flex flex-wrap gap-2">
          {STOREFRONT_LINKS.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="flex items-center gap-1.5 rounded-xl border border-neutral-200 px-3.5 py-2 text-sm font-medium text-neutral-700 transition-colors hover:border-orange-200 hover:text-[#FF4B12]"
            >
              {l.label}
              <ExternalLink className="h-3.5 w-3.5 text-neutral-400" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
