import { useEffect, useState } from "react";
import { thumbUrl } from "@/lib/imageThumb";
import { Link } from "react-router-dom";
import { Loader2, Minus, Plus, ShoppingCart, Star } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useProductBySlug } from "@/hooks/useProducts";
import { useCart } from "@/context/CartContext";
import type { Product } from "@/types";
import { toast } from "sonner";

// Roadmap step 10: Quick View. Opens over the shop grid — image,
// price, sizes, a short description and add-to-cart without leaving
// the list. The list-level product has no description (list columns
// keep it out for speed), so the full row is fetched by slug on open.

interface QuickViewProps {
  product: Product;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function QuickView({ product, open, onOpenChange }: QuickViewProps) {
  const { product: full, loading } = useProductBySlug(open ? product.slug : "");
  const { addToCart } = useCart();
  const [selectedSize, setSelectedSize] = useState<string | undefined>(undefined);
  const [qty, setQty] = useState(1);
  const [imgIdx, setImgIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setSelectedSize(undefined);
      setQty(1);
      setImgIdx(0);
    }
  }, [open, product.id]);

  const p = full ?? product;
  const discount = p.discountPrice
    ? Math.round(((p.price - p.discountPrice) / p.price) * 100)
    : 0;
  const shortDesc = (p.description || "").trim().slice(0, 220);

  const handleAdd = () => {
    if (p.sizes && p.sizes.length > 0 && !selectedSize) {
      toast.error("Please select a size");
      return;
    }
    addToCart(p, qty, selectedSize, p.images?.[imgIdx]);
    toast.success(`${p.name} added to cart!`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] w-[calc(100vw-1.5rem)] max-w-lg gap-0 overflow-y-auto p-0">
        <DialogTitle className="sr-only">{p.name}</DialogTitle>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-0 sm:grid-cols-2">
          <div className="relative aspect-square bg-muted sm:aspect-auto sm:min-h-[320px]">
            {p.images?.[imgIdx] ? (
              <img src={thumbUrl(p.images[imgIdx], 700)} alt={p.name} className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <span className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">{p.name}</span>
            )}
            {discount > 0 && (
              <span className="absolute left-3 top-3 rounded-full bg-gradient-primary px-2.5 py-0.5 text-xs font-extrabold text-white shadow">
                -{discount}%
              </span>
            )}
            {p.images && p.images.length > 1 && (
              <div className="absolute inset-x-3 bottom-3 flex gap-1.5 overflow-x-auto scrollbar-hide">
                {p.images.slice(0, 6).map((src, i) => (
                  <button
                    key={i}
                    onClick={() => setImgIdx(i)}
                    className={`h-10 w-10 shrink-0 overflow-hidden rounded-lg border-2 ${i === imgIdx ? "border-primary" : "border-white/60 opacity-80"}`}
                    aria-label={`ছবি ${i + 1}`}
                  >
                    <img src={thumbUrl(src, 200)} alt="" loading="lazy" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex min-w-0 flex-col p-4">
            <h3 className="mb-1.5 line-clamp-2 font-display text-base font-bold leading-snug text-foreground">
              {p.name}
            </h3>
            <div className="mb-2 flex items-center gap-1.5">
              <span className="flex items-center">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className={`h-3.5 w-3.5 ${i < Math.round(p.rating) ? "fill-amber-400 text-amber-400" : "fill-muted text-muted"}`} />
                ))}
              </span>
              <span className="text-xs text-muted-foreground">{p.rating} ({p.reviewCount} রিভিউ)</span>
            </div>
            <div className="mb-2 flex flex-wrap items-baseline gap-2">
              <span className="font-display text-2xl font-extrabold text-primary">
                ৳{(p.discountPrice ?? p.price).toLocaleString("en-IN")}
              </span>
              {p.discountPrice && (
                <span className="text-sm text-muted-foreground line-through">৳{p.price.toLocaleString("en-IN")}</span>
              )}
            </div>
            <p className={`mb-3 text-xs font-medium ${p.stock > 0 ? "text-success" : "text-destructive"}`}>
              {p.stock > 0 ? `✓ স্টকে আছে (${p.stock}টি)` : "✕ স্টক শেষ"}
            </p>

            {loading && !full ? (
              <p className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> বিস্তারিত লোড হচ্ছে…
              </p>
            ) : shortDesc ? (
              <p className="mb-3 line-clamp-4 whitespace-pre-line break-words text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                {shortDesc}
                {(p.description || "").trim().length > 220 ? "…" : ""}
              </p>
            ) : null}

            {p.sizes && p.sizes.length > 0 && (
              <div className="mb-3">
                <p className="mb-1.5 text-xs font-medium text-foreground">সাইজ:</p>
                <div className="flex flex-wrap gap-1.5">
                  {p.sizes.map((size) => (
                    <button
                      key={size}
                      onClick={() => setSelectedSize(size)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        selectedSize === size
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground hover:border-primary"
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {p.stock > 0 && (
              <div className="mb-3 flex items-center gap-2">
                <div className="flex shrink-0 items-center rounded-lg border border-border">
                  <button onClick={() => setQty(Math.max(1, qty - 1))} className="p-2 hover:bg-muted" aria-label="কমান">
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-3 text-sm font-medium">{qty}</span>
                  <button onClick={() => setQty(Math.min(p.stock, qty + 1))} className="p-2 hover:bg-muted" aria-label="বাড়ান">
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button
                  onClick={handleAdd}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-primary px-3 py-2.5 text-sm font-bold text-white shadow-hover"
                >
                  <ShoppingCart className="h-4 w-4" /> কার্টে যোগ করুন
                </button>
              </div>
            )}

            <Link
              to={`/product/${p.slug}`}
              onClick={() => onOpenChange(false)}
              className="mt-auto text-center text-sm font-semibold text-primary hover:underline"
            >
              সম্পূর্ণ বিবরণ দেখুন →
            </Link>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
