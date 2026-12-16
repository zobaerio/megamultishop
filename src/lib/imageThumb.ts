/**
 * Resized image URLs (speed programme 2026-12-15).
 *
 * Product photos are hotlinked full-size from ShopBase (avg 155 KiB,
 * ~1041x1241) while cards render ~168 CSS px on phones. Supabase
 * Storage transforms are not enabled on this plan (403
 * FeatureNotEnabled, verified live), so card/thumb images go through
 * the weserv.nl image CDN: 400px WebP lands ~14-28 KB (~85-90%
 * smaller) with a 1-year CDN cache. Every caller keeps an onError
 * fallback to the original URL, so a weserv outage degrades to the
 * old behaviour instead of broken images. Detail-page main photo
 * uses a larger 900px variant; downloads/orders keep originals.
 */
export function thumbUrl(url: string | null | undefined, width = 400, square = true): string {
  if (!url) return url ?? "";
  if (url.includes("images.weserv.nl")) return url;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  // Only proxy the hosts we know serve product/category photos.
  const host = parsed.hostname;
  const isShopBase = host === "shopbasebd.com" || host.endsWith(".shopbasebd.com") || host === "api.dropifyresellerbd.com";
  const isSupabaseStorage = host.endsWith(".supabase.co") && parsed.pathname.includes("/storage/v1/object/public/");
  if (!isShopBase && !isSupabaseStorage) return url;
  const target = `ssl:${host}${parsed.pathname}${parsed.search}`;
  const dims = square ? `&w=${width}&h=${width}&fit=cover` : `&w=${width}`;
  return `https://images.weserv.nl/?url=${encodeURIComponent(target)}${dims}&output=webp&q=75`;
}
