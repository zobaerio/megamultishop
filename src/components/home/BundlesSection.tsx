import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Package, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { useCart } from "@/context/CartContext";
import { ACTIVE_BUNDLE_KEY, fetchActiveBundles, type Bundle } from "@/lib/marketing";

/**
 * Step 11: admin-defined product bundles on the homepage. Renders
 * nothing when there are no active bundles (or the bundles table
 * does not exist yet) — no placeholder offers, ever.
 *
 * "বান্ডলটি কিনুন" adds every component to the cart at its normal
 * price and remembers the bundle id; Checkout then quotes the bundle
 * discount server-side (bundle_discount_for) and shows it as its own
 * line, so the customer pays exactly the bundle price for the set.
 */
export default function BundlesSection() {
  const [bundles, setBundles] = useState<Bundle[]>([]);
  const { addToCart } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    let alive = true;
    fetchActiveBundles().then((b) => {
      if (alive) setBundles(b.filter((x) => x.items.length > 0 && x.items.every((i) => i.product)));
    });
    return () => {
      alive = false;
    };
  }, []);

  if (bundles.length === 0) return null;

  const buyBundle = (bundle: Bundle) => {
    bundle.items.forEach((item) => {
      if (item.product) addToCart(item.product, item.quantity);
    });
    try {
      localStorage.setItem(ACTIVE_BUNDLE_KEY, bundle.id);
    } catch {
      /* storage unavailable — checkout simply won't quote the bundle */
    }
    toast.success(`"${bundle.name}" কার্টে যোগ হয়েছে — চেকআউটে বান্ডল মূল্য প্রযোজ্য হবে`);
    navigate("/checkout");
  };

  return (
    <section className="container py-8">
      <div className="mb-5">
        <p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
          <Package className="h-3.5 w-3.5" />
          Bundle Offers
        </p>
        <h2 className="font-display text-xl font-extrabold text-foreground sm:text-2xl">
          বান্ডল অফার — একসাথে কিনলেই সাশ্রয়
        </h2>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
        {bundles.map((bundle) => {
          const saving = Math.max(0, bundle.regularTotal - bundle.bundlePrice);
          return (
            <div key={bundle.id} className="rounded-3xl border border-border bg-card p-4 shadow-card sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-display text-base font-bold text-foreground">{bundle.name}</h3>
                  {bundle.description && (
                    <p className="mt-0.5 text-sm text-muted-foreground line-clamp-2">{bundle.description}</p>
                  )}
                </div>
                {saving > 0 && (
                  <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
                    সাশ্রয় ৳{saving}
                  </span>
                )}
              </div>

              <div className="mt-3 space-y-2">
                {bundle.items.map((item) => (
                  <div key={item.productId} className="flex items-center gap-3">
                    {item.product?.images?.[0] ? (
                      <img
                        src={item.product.images[0]}
                        alt={item.product.name}
                        className="h-11 w-11 shrink-0 rounded-lg border border-border object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border bg-muted">
                        <Package className="h-5 w-5 text-muted-foreground" />
                      </div>
                    )}
                    <p className="min-w-0 flex-1 truncate text-sm text-foreground">
                      {item.product?.name}
                      {item.quantity > 1 && <span className="text-muted-foreground"> ×{item.quantity}</span>}
                    </p>
                    <p className="shrink-0 text-sm font-medium text-foreground">
                      ৳{((item.product?.discountPrice || item.product?.price || 0) * item.quantity).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-3">
                <div className="mr-auto">
                  {saving > 0 && (
                    <p className="text-xs text-muted-foreground line-through">
                      আলাদা কিনলে ৳{bundle.regularTotal.toLocaleString()}
                    </p>
                  )}
                  <p className="text-lg font-extrabold text-primary">
                    বান্ডল মূল্য ৳{bundle.bundlePrice.toLocaleString()}
                  </p>
                </div>
                <button
                  onClick={() => buyBundle(bundle)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-bold text-primary-foreground shadow-hover transition-transform hover:scale-105"
                >
                  <ShoppingCart className="h-4 w-4" />
                  বান্ডলটি কিনুন
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
