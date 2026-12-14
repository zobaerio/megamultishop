import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { ShoppingCart, Star, Heart, Package, ExternalLink, Eye, ArrowLeftRight } from "lucide-react";
import { Product } from "@/types";
import { useCart } from "@/context/CartContext";
import { useCurrency } from "@/context/CurrencyContext";
import { useCompare } from "@/context/CompareContext";
import QuickView from "@/components/product/QuickView";
import { toast } from "sonner";


interface ProductCardProps {
  product: Product;
  isWishlisted?: boolean;
  onToggleWishlist?: () => void;
}

const isNew = (createdAt: string) => {
  const t = new Date(createdAt).getTime();
  if (!Number.isFinite(t)) return false;
  return Date.now() - t < 30 * 24 * 3600_000;
};

export default function ProductCard({ product, isWishlisted, onToggleWishlist }: ProductCardProps) {
  const { addToCart } = useCart();
  const { display, isConverted } = useCurrency();
  const { toggleCompare, isInCompare } = useCompare();
  const [imgIndex, setImgIndex] = useState(0);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [quickViewOpen, setQuickViewOpen] = useState(false);

  // Reset the photo fallback chain when the card is reused for another
  // product (lists recycle component instances).
  useEffect(() => {
    setImgIndex(0);
    setImgLoaded(false);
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
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-card transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-hover"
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
              src={cardImage}
              alt={product.name}
              loading="lazy"
              decoding="async"
              onLoad={() => setImgLoaded(true)}
              onError={() => {
                // Try the next photo in the gallery before giving up
                // to the placeholder (dead first image, alive rest).
                setImgLoaded(false);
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
        <div className="absolute left-2 top-2 flex flex-col items-start gap-1.5">
          {discount > 0 && (
            <span className="rounded-full bg-gradient-primary px-2 py-0.5 text-[11px] font-extrabold text-white shadow">
              -{discount}%
            </span>
          )}
          {isNew(product.createdAt) && (
            <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] font-extrabold text-white shadow">
              NEW
            </span>
          )}
        </div>
        {onToggleWishlist && (
          <button
            onClick={handleWishlist}
            aria-label="Add to wishlist"
            className="absolute right-2 top-2 rounded-full border border-border bg-card/90 p-1.5 shadow backdrop-blur transition-all hover:scale-110 hover:bg-card"
          >
            <Heart className={`h-3.5 w-3.5 ${isWishlisted ? "fill-destructive text-destructive" : "text-muted-foreground"}`} />
          </button>
        )}
        {/* Step 10: Quick View + Compare actions */}
        <div className="absolute right-2 top-11 flex flex-col gap-1.5">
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
        {product.stock > 0 && (
          <button
            onClick={handleAddToCart}
            className="absolute inset-x-2 bottom-2 hidden translate-y-2 items-center justify-center gap-1.5 rounded-xl bg-gradient-primary py-2 text-xs font-bold text-white opacity-0 shadow-elevated transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 md:flex"
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            Quick Add to Cart
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col p-3">
        <h3 className="mb-1 line-clamp-2 min-h-[2.5rem] text-sm font-medium leading-snug text-foreground transition-colors group-hover:text-primary">
          {product.name}
        </h3>
        {product.shopName && (
          <Link
            to={`/shop/${encodeURIComponent(product.shopName)}`}
            onClick={(e) => e.stopPropagation()}
            className="mb-1 truncate text-[11px] font-medium text-primary hover:underline"
          >
            🏪 {product.shopName}
          </Link>
        )}
        {product.reviewCount > 0 && (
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
        <div className="mt-auto flex items-center justify-between gap-2">
          <div className="min-w-0">
            {product.discountPrice ? (
              <div className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="text-[15px] font-extrabold text-primary sm:text-base">৳{product.discountPrice.toLocaleString("en-IN")}</span>
                <span className="text-[11px] text-muted-foreground line-through sm:text-xs">৳{product.price.toLocaleString("en-IN")}</span>
              </div>
            ) : (
              <span className="text-[15px] font-extrabold text-foreground sm:text-base">৳{price.toLocaleString("en-IN")}</span>
            )}
            {isConverted && (
              <p className="text-[11px] leading-tight text-muted-foreground">≈ {display(price)} আনুমানিক</p>
            )}
          </div>
          {product.stock > 0 && (
            <button
              onClick={handleAddToCart}
              className="shrink-0 rounded-full bg-gradient-primary p-2 text-white shadow-hover transition-all hover:scale-110 active:scale-95 md:hidden"
              aria-label="Add to cart"
            >
              <ShoppingCart className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </Link>
    <QuickView product={product} open={quickViewOpen} onOpenChange={setQuickViewOpen} />
    </>
  );
}
