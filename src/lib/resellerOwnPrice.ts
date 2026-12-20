/** Sensible default own-price for resellers: shop price + a clear profit
 * margin, rounded to nearest ৳10. Never uses/exposes buy (base) price. */
export function suggestedOwnPrice(shopPrice: number): number {
  const margin = shopPrice < 500 ? 50 : shopPrice < 1000 ? 100 : shopPrice < 1500 ? 150 : 200;
  return Math.round((shopPrice + margin) / 10) * 10;
}
