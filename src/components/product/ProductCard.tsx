import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { ShoppingCart, Star, Heart, Package, ExternalLink, Eye, ArrowLeftRight } from "lucide-react";
import { Product } from "@/types";
import { useCart } from "@/context/CartContext";
import { useCurrency } from "@/context/CurrencyContext";
import { useCompare } from "@/context/CompareContext";
import { lazyWithRetry as lazy } from "@/lib/lazyWithRetry";
import { Suspense } from "react";
import { thumbUrl } from "@/lib/imageThumb";
import { getProductBenefits } from "@/lib/productBenefits";
const QuickView = lazy(() => import("@/components/product/QuickView"));
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { suggestedOwnPrice } from "@/lib/resellerOwnPrice";


interface ProductCardProps {
  product: Product;
  isWishlisted?: boolean;
  onToggleWishlist?: () => void;
  /** Compact 3-across card for the প্রোডাক্ট subcategory grid. */
  compact?: boolean;
}

const isNew = (createdAt: string) => {
  const t = new Date(createdAt).getTime();
  if (!Number.isFinite(t)) return false;
  return Date.now() - t < 30 * 24 * 3600_000;
};

export default function ProductCard({ product, isWishlisted, onToggleWishlist, compact }: ProductCardProps) {
  const { addToCart } = useCart();
  const { user, isReseller } = useAuth();
  const [addingToShop, setAddingToShop] = useState(false);
  const [inMyShop, setInMyShop] = useState(false);
  const { display, isConverted } = useCurrency();
  const { toggleCompare, isInCompare } = useCompare();
  const [imgIndex, setImgIndex] = useState(0);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [quickViewOpen, setQuickViewOpen] = useState(false);
  const [useOriginal, setUseOriginal] = useState(false);

  // Reset the photo fallback chain when the card is reused for another
  // product (lists recycle component instances).
  useEffect(() => {
    setImgIndex(0);
    setImgLoaded(false);
    setUseOriginal(false);
  }, [product.id]);

  const cardImages = (product.images || []).filter(Boolean);
  const cardImage = cardImages[imgIndex];
  const inCompare = isInCompare(product.id);
  const discount = product.discountPrice
    ? Math.round(((product.price - product.discountPrice) / product.price) * 100)
    : 0;

  const externalUrl = product.affiliateUrl || product.sourceUrl || null;
  const isExternal = product.productType === "external" && !!externalUrl;
  const platform = product.sourcePlatform || "Store";
  const price = product.discountPrice ?? product.price;

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    addToCart(product);
    toast.success(`${product.name} added to cart!`);
  };


  const handleAddToMyShop = async (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (!user || addingToShop) return;
    setAddingToShop(true);
    const ownPrice = suggestedOwnPrice(price);
    const { error } = await (supabase as any).from("reseller_prices").upsert(
      { reseller_id: user.id, product_id: product.id, custom_price: ownPrice },
      { onConflict: "reseller_id,product_id" }
    );
    setAddingToShop(false);
    if (error) return toast.error("যোগ করা যায়নি — আবার চেষ্টা করুন");
    setInMyShop(true);
    toast.success(`✅ আপনার দোকানে যোগ হয়েছে! আপনার দাম ৳${ownPrice.toLocaleString("en-IN")}, বিক্রি হলে লাভ ৳${(ownPrice - price).toLocaleString("en-IN")}`);
  };

  const handleWishlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onToggleWishlist?.();
  };

  const handleQuickView = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setQuickViewOpen(true);
  };

  const handleCompare = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleCompare(product);
  };

  return (
    <>
    <Link
      to={`/product/${product.slug}`}
      className={compact
        ? "group relative flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-purple-100 bg-white shadow-sm transition-all duration-300 hover:shadow-hover"
        : "group relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-card transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-hover"}
    >
      <div className="relative aspect-square overflow-hidden bg-muted">
        {cardImage ? (
          <>
            {!imgLoaded && (
              <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-muted via-muted/60 to-muted" aria-hidden />
            )}
            <img
              key={cardImage}
              ref={(el) => {
                if (el?.complete && el.naturalWidth > 0) setImgLoaded(true);
              }}
              src={useOriginal ? cardImage : thumbUrl(cardImage, 340)}
              alt={product.name}
              loading="lazy"
              decoding="async"
              onLoad={() => setImgLoaded(true)}
              onError={() => {
                // Resized CDN copy failed -> original first; only then
                // try the next photo in the gallery (dead first image,
                // alive rest) before giving up to the placeholder.
                if (!useOriginal) { setUseOriginal(true); return; }
                setImgLoaded(false);
                setUseOriginal(false);
                setImgIndex((i) => i + 1);
              }}
              className={`h-full w-full object-cover transition duration-500 group-hover:scale-110 ${
                imgLoaded ? "opacity-100" : "opacity-0"
              }`}
            />
          </>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-primary/10 via-muted to-muted/60 p-4 text-muted-foreground">
            <Package className="mb-2 h-10 w-10 opacity-40" />
            <span className="line-clamp-2 text-center font-display text-xs opacity-60">{product.name}</span>
          </div>
        )}
        <div className="absolute left-1.5 top-1.5 flex flex-col items-start gap-1 sm:left-2 sm:top-2 sm:gap-1.5">
          {!compact && discount > 0 && (
            <span className="rounded-full bg-gradient-primary px-1.5 py-0.5 text-[10px] font-extrabold text-white shadow sm:px-2 sm:text-[11px]">
              -{discount}%
            </span>
          )}
          {!compact && isNew(product.createdAt) && (
            <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white shadow sm:px-2 sm:text-[11px]">
              NEW
            </span>
          )}
        </div>
        {!compact && onToggleWishlist && (
          <button
            onClick={handleWishlist}
            aria-label="Add to wishlist"
            className="absolute right-2 top-2 hidden rounded-full border border-border bg-card/90 p-1.5 shadow backdrop-blur transition-all hover:scale-110 hover:bg-card sm:block"
          >
            <Heart className={`h-3.5 w-3.5 ${isWishlisted ? "fill-destructive text-destructive" : "text-muted-foreground"}`} />
          </button>
        )}
        {/* Step 10: Quick View + Compare actions */}
        {!compact && (
        <div className="absolute right-2 top-11 hidden flex-col gap-1.5 sm:flex">
          <button
            onClick={handleQuickView}
            aria-label="Quick view"
            title="কুইক ভিউ"
            className="rounded-full border border-border bg-card/90 p-1.5 shadow backdrop-blur transition-all hover:scale-110 hover:bg-card"
          >
            <Eye className="h-3.5 w-3.5 text-muted-foreground" />
          </button>
          <button
            onClick={handleCompare}
            aria-label="Compare"
            title="তুলনা করুন"
            className={`rounded-full border p-1.5 shadow backdrop-blur transition-all hover:scale-110 ${
              inCompare
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card/90 hover:bg-card"
            }`}
          >
            <ArrowLeftRight className={`h-3.5 w-3.5 ${inCompare ? "" : "text-muted-foreground"}`} />
          </button>
        </div>
        )}
        {isExternal && (
          <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-accent-foreground backdrop-blur">
            <ExternalLink className="h-2.5 w-2.5" />
            {platform}
          </span>
        )}
        {product.stock === 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-foreground/50 backdrop-blur-[1px]">
            <span className="rounded-full bg-card px-3 py-1 font-bold text-sm text-foreground shadow">
              Out of Stock
            </span>
          </div>
        )}
        {/* Quick add — slides up on hover (desktop), always reachable via the cart button below */}
        {!compact && product.stock > 0 && (
          <button
            onClick={handleAddToCart}
            className="absolute inset-x-2 bottom-2 hidden translate-y-2 items-center justify-center gap-1.5 rounded-xl bg-gradient-primary py-2 text-xs font-bold text-white opacity-0 shadow-elevated transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 md:flex"
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            Quick Add to Cart
          </button>
        )}
      </div>

      <div className={`flex flex-1 flex-col ${compact ? "p-2" : "p-2 sm:p-3"}`}>
        <h3 className={compact
          ? "mb-0.5 line-clamp-2 min-h-[2.1rem] break-words text-[12px] font-medium leading-snug text-foreground/90"
          : "mb-1 line-clamp-2 min-h-[2.1rem] break-words text-[12px] font-medium leading-snug text-foreground transition-colors group-hover:text-primary sm:min-h-[2.5rem] sm:text-sm"}>
          {product.name}
        </h3>
        {!compact && (
          <p className="mb-1 hidden line-clamp-2 text-[11px] leading-snug text-orange-700 sm:block">💡 {getProductBenefits(product).hook}</p>
        )}
        {!compact && product.shopName && (
          <Link
            to={`/shop/${encodeURIComponent(product.shopName)}`}
            onClick={(e) => e.stopPropagation()}
            className="mb-1 hidden truncate text-[11px] font-medium text-primary hover:underline sm:block"
          >
            🏪 {product.shopName}
          </Link>
        )}
        {!compact && product.reviewCount > 0 && (
          <div className="mb-2 flex items-center gap-1">
            <span className="flex items-center">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  className={`h-3 w-3 ${i < Math.round(product.rating) ? "fill-amber-400 text-amber-400" : "fill-muted text-muted"}`}
                />
              ))}
            </span>
            <span className="text-xs text-muted-foreground">
              {product.rating} ({product.reviewCount})
            </span>
          </div>
        )}
        <div className={compact ? "mt-auto flex flex-col gap-1.5 pt-1" : "mt-auto flex items-center justify-between gap-2"}>
          {compact ? (
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-[11px] text-foreground/70">প্রাইস</span>
              <span className="whitespace-nowrap text-[15px] font-extrabold text-pink-600">{price.toLocaleString("bn-BD")}</span>
            </div>
          ) : (
          <div className="min-w-0">
            {product.discountPrice ? (
              <div className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="whitespace-nowrap text-sm font-extrabold text-primary sm:text-base">৳{product.discountPrice.toLocaleString("en-IN")}</span>
                <span className="whitespace-nowrap text-[10px] text-muted-foreground line-through sm:text-xs">৳{product.price.toLocaleString("en-IN")}</span>
              </div>
            ) : (
              <span className="whitespace-nowrap text-sm font-extrabold text-foreground sm:text-base">৳{price.toLocaleString("en-IN")}</span>
            )}
            {isConverted && (
              <p className="text-[11px] leading-tight text-muted-foreground">≈ {display(price)} আনুমানিক</p>
            )}
          </div>
          )}
          {compact ? (
            <div className="flex items-center gap-1.5">
              {product.stock > 0 && (
                <button
                  onClick={handleAddToCart}
                  className="flex flex-1 items-center justify-center rounded-lg border border-green-300 bg-green-50/60 py-1.5 transition-all hover:bg-green-50 active:scale-95"
                  aria-label="Add to cart"
                >
                  <ShoppingCart className="h-4 w-4 text-green-600" />
                </button>
              )}
              {onToggleWishlist && (
                <button
                  onClick={handleWishlist}
                  aria-label="Add to wishlist"
                  className="flex flex-1 items-center justify-center rounded-lg border border-green-300 bg-green-50/60 py-1.5 transition-all hover:bg-green-50 active:scale-95"
                >
                  <Heart className={`h-4 w-4 ${isWishlisted ? "fill-green-600 text-green-600" : "text-green-600"}`} />
                </button>
              )}
            </div>
          ) : (
            product.stock > 0 && (
              <button
                onClick={handleAddToCart}
                className="shrink-0 rounded-full bg-gradient-primary p-1.5 text-white shadow-hover transition-all hover:scale-110 active:scale-95 sm:p-2 md:hidden"
                aria-label="Add to cart"
              >
                <ShoppingCart className="h-4 w-4" />
              </button>
            )
          )}
        </div>
        {isReseller && user && product.stock > 0 && (
          <button
            onClick={handleAddToMyShop}
            disabled={addingToShop || inMyShop}
            className={`mt-2 flex w-full items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-center text-[10px] font-bold leading-tight text-white shadow-sm transition active:scale-95 disabled:opacity-80 sm:py-2 sm:text-[12px] ${inMyShop ? "bg-emerald-600" : "bg-[#ff5722]"}`}
          >
            {addingToShop ? "যোগ হচ্ছে…" : inMyShop ? "✓ দোকানে আছে" : "+ দোকানে যোগ করুন"}
          </button>
        )}
      </div>
    </Link>
    {quickViewOpen && (<Suspense fallback={null}><QuickView product={product} open={quickViewOpen} onOpenChange={setQuickViewOpen} /></Suspense>)}
    </>
  );
}
