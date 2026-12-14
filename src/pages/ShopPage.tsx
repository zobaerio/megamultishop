import ResellerStorefront from "./ResellerStorefront";

/**
 * Legacy /shop/:shopname route. Kept working by rendering the reseller
 * storefront, which falls back to a shop_name slug match (and then to
 * products.shop_name) for shops without a username yet.
 */
export default function ShopPage() {
  return <ResellerStorefront />;
}
