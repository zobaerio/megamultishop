import { Link, useLocation } from "react-router-dom";
import { ArrowLeftRight, X, Trash2 } from "lucide-react";
import { useCompare, MAX_COMPARE } from "@/context/CompareContext";

// Roadmap step 10: floating tray for the product-comparison picks.
// Sits above the mobile BottomNav (bottom-12) and below it on desktop
// it docks to the bottom-right. On product pages the sticky buy bar
// already occupies bottom-12, so the tray lifts above it there.
export default function CompareTray() {
  const { items, removeFromCompare, clearCompare } = useCompare();
  const location = useLocation();

  if (items.length === 0) return null;
  if (location.pathname.startsWith("/compare")) return null;

  const onProductPage =
    location.pathname.startsWith("/product/") || location.pathname.startsWith("/products/");

  return (
    <div
      className={`fixed inset-x-0 z-40 px-3 lg:inset-x-auto lg:right-6 lg:px-0 ${
        onProductPage ? "bottom-[7.75rem] lg:bottom-6" : "bottom-[3.25rem] lg:bottom-6"
      }`}
    >
      <div className="mx-auto flex max-w-md items-center gap-2 rounded-2xl border border-border bg-card/95 p-2 shadow-elevated backdrop-blur lg:mx-0">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto scrollbar-hide">
          {items.map((p) => (
            <div key={p.id} className="relative shrink-0">
              {p.images?.[0] ? (
                <img
                  src={p.images[0]}
                  alt={p.name}
                  className="h-10 w-10 rounded-lg border border-border object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-muted px-1 text-center text-[8px] text-muted-foreground line-clamp-2">
                  {p.name}
                </div>
              )}
              <button
                onClick={() => removeFromCompare(p.id)}
                aria-label={`${p.name} সরান`}
                className="absolute -right-1.5 -top-1.5 rounded-full bg-destructive p-0.5 text-destructive-foreground shadow"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          ))}
          <span className="shrink-0 px-1 text-xs font-medium text-muted-foreground">
            {items.length}/{MAX_COMPARE}
          </span>
        </div>
        <button
          onClick={clearCompare}
          aria-label="সব মুছুন"
          className="shrink-0 rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
        >
          <Trash2 className="h-4 w-4" />
        </button>
        <Link
          to="/compare"
          className="flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-primary px-3.5 py-2 text-xs font-bold text-white shadow-hover"
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          তুলনা করুন
        </Link>
      </div>
    </div>
  );
}
