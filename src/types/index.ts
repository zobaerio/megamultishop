import type { OrderStatus } from "@/lib/orderStatus";

/** One row of a product's specification table (products.specifications JSONB). */
export interface ProductSpec {
  label: string;
  value: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  price: number;
  discountPrice?: number;
  stock: number;
  category: string;
  description: string;
  images: string[];
  rating: number;
  reviewCount: number;
  sizes: string[];
  /** Supplier SKU (products.sku) — shown on the detail page when present. */
  sku?: string | null;
  /** Legacy free-text brand (products.brand) — kept in sync by the forms. */
  brand?: string | null;
  /** Managed brand link (products.brand_id → brands table, step 9). */
  brandId?: string | null;
  shopName?: string | null;
  resellerId?: string | null;
  createdAt: string;
  productType?: string;
  sourcePlatform?: string | null;
  sourceUrl?: string | null;
  affiliateUrl?: string | null;
  buttonText?: string | null;
  /** Step 10 extras (products.video_url etc., migration 20261208310000). */
  videoUrl?: string | null;
  specifications?: ProductSpec[] | null;
  tags?: string[];
  warrantyInfo?: string | null;
  returnInfo?: string | null;
  /** Step 16 wholesale quantity tiers (products.price_tiers, migration 20261208350000). */
  priceTiers?: PriceTier[];
}

export interface PriceTier {
  minQty: number;
  unitPrice: number;
}

export interface CartItem {
  product: Product;
  quantity: number;
  selectedSize?: string;
  /** Exact gallery image the customer picked — this variant goes to the order. */
  selectedImage?: string;
}

export interface Order {
  id: string;
  items: CartItem[];
  fullName: string;
  phone: string;
  address: string;
  city: "dhaka" | "outside-dhaka";
  subtotal: number;
  deliveryCharge: number;
  discount: number;
  total: number;
  paymentMethod: "bkash" | "nagad" | "cod";
  paymentStatus: "pending" | "paid" | "failed";
  orderStatus: OrderStatus;
  customerNotes?: string | null;
  adminNote?: string | null;
  createdAt: string;
}

export interface Review {
  id: string;
  productId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export type Category = {
  id: string;
  name: string;
  slug: string;
  icon: string;
  productCount: number;
  subcategories?: Subcategory[];
};

export type Subcategory = {
  id: string;
  name: string;
  slug: string;
  productCount: number;
};
