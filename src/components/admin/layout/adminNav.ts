import {
  LayoutDashboard, BarChart3, Package, LayoutGrid, Boxes, Tag,
  ShoppingCart, Store, CreditCard, Truck, Users, Star, LifeBuoy,
  Ticket, Megaphone, Image, Gift, UserCheck, Wallet, Bell, Settings,
  type LucideIcon,
} from "lucide-react";

/**
 * Single source of truth for the admin shell navigation.
 * Tab ids are stable: the original 17 ids are unchanged, and the four
 * new sections (categories / customers / expenses / settings) extend
 * the union without renaming anything existing code depends on.
 */
export type AdminTab =
  | "dashboard" | "analytics" | "products" | "categories" | "inventory"
  | "orders" | "delivery" | "payments" | "coupons" | "marketing"
  | "brands" | "enterprise" | "pos" | "banners" | "resellers"
  | "notifications" | "reviews" | "support"
  | "customers" | "expenses" | "settings";

export interface AdminNavItem {
  id: AdminTab;
  label: string;
  icon: LucideIcon;
  /** Tailwind gradient classes for the sidebar icon chip. */
  chip: string;
}

export interface AdminNavGroup {
  label: string;
  items: AdminNavItem[];
}

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    label: "Overview",
    items: [
      { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, chip: "from-orange-500 to-rose-500" },
      { id: "analytics", label: "Reports & Analytics", icon: BarChart3, chip: "from-violet-500 to-purple-600" },
    ],
  },
  {
    label: "Catalog",
    items: [
      { id: "products", label: "Products", icon: Package, chip: "from-indigo-500 to-blue-600" },
      { id: "categories", label: "Categories", icon: LayoutGrid, chip: "from-fuchsia-500 to-pink-600" },
      { id: "inventory", label: "Inventory", icon: Boxes, chip: "from-cyan-500 to-teal-600" },
      { id: "brands", label: "Brands", icon: Tag, chip: "from-amber-500 to-orange-600" },
    ],
  },
  {
    label: "Sales",
    items: [
      { id: "orders", label: "Orders", icon: ShoppingCart, chip: "from-orange-500 to-red-500" },
      { id: "pos", label: "POS", icon: Store, chip: "from-emerald-500 to-green-600" },
      { id: "payments", label: "Payments & Transactions", icon: CreditCard, chip: "from-sky-500 to-blue-600" },
      { id: "delivery", label: "Delivery", icon: Truck, chip: "from-teal-500 to-emerald-600" },
    ],
  },
  {
    label: "Customers",
    items: [
      { id: "customers", label: "Customers", icon: Users, chip: "from-violet-500 to-indigo-600" },
      { id: "reviews", label: "Reviews & Ratings", icon: Star, chip: "from-yellow-400 to-amber-600" },
      { id: "support", label: "Support Tickets", icon: LifeBuoy, chip: "from-rose-500 to-pink-600" },
    ],
  },
  {
    label: "Marketing",
    items: [
      { id: "coupons", label: "Promotions & Coupons", icon: Ticket, chip: "from-pink-500 to-rose-600" },
      { id: "marketing", label: "Marketing", icon: Megaphone, chip: "from-purple-500 to-fuchsia-600" },
      { id: "banners", label: "Website Management", icon: Image, chip: "from-blue-500 to-cyan-600" },
      { id: "enterprise", label: "Enterprise", icon: Gift, chip: "from-amber-400 to-yellow-600" },
    ],
  },
  {
    label: "Resellers",
    items: [
      { id: "resellers", label: "Resellers", icon: UserCheck, chip: "from-green-500 to-emerald-600" },
    ],
  },
  {
    label: "System",
    items: [
      { id: "expenses", label: "Expenses", icon: Wallet, chip: "from-slate-500 to-slate-700" },
      { id: "notifications", label: "Notifications", icon: Bell, chip: "from-red-500 to-rose-600" },
      { id: "settings", label: "Admin Settings", icon: Settings, chip: "from-neutral-500 to-neutral-700" },
    ],
  },
];

export const ADMIN_TAB_LABELS: Record<AdminTab, string> = Object.fromEntries(
  ADMIN_NAV_GROUPS.flatMap((g) => g.items.map((i) => [i.id, i.label])),
) as Record<AdminTab, string>;

export const ADMIN_TAB_GROUPS: Record<AdminTab, string> = Object.fromEntries(
  ADMIN_NAV_GROUPS.flatMap((g) => g.items.map((i) => [i.id, g.label])),
) as Record<AdminTab, string>;

/**
 * Map a notification `link` (or any internal path) to an admin tab when
 * it clearly points at one. Returns null for storefront/other links so
 * the caller can simply mark the notification read without leaving admin.
 */
export function tabForLink(link: string | null | undefined): AdminTab | null {
  if (!link) return null;
  const lower = link.toLowerCase();
  const tabParam = lower.match(/[?&]tab=([a-z]+)/)?.[1];
  if (tabParam && tabParam in ADMIN_TAB_LABELS) return tabParam as AdminTab;
  const rules: [RegExp, AdminTab][] = [
    [/reseller/, "resellers"],
    [/review/, "reviews"],
    [/support|ticket/, "support"],
    [/payment|withdrawal|payout/, "payments"],
    [/order/, "orders"],
    [/product/, "products"],
    [/categor/, "categories"],
    [/inventory|stock/, "inventory"],
    [/brand/, "brands"],
    [/coupon|promo/, "coupons"],
    [/banner/, "banners"],
    [/deliver/, "delivery"],
    [/customer|profile/, "customers"],
    [/expense/, "expenses"],
    [/notification/, "notifications"],
    [/setting/, "settings"],
    [/analytic|report/, "analytics"],
    [/marketing/, "marketing"],
    [/enterprise/, "enterprise"],
    [/\/pos\b/, "pos"],
    [/admin|dashboard/, "dashboard"],
  ];
  for (const [pattern, tab] of rules) {
    if (pattern.test(lower)) return tab;
  }
  return null;
}
