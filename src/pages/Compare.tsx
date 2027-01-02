import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import { ArrowLeftRight, ShoppingCart, Star, Trash2, X } from "lucide-react";
import { useCompare } from "@/context/CompareContext";
import { useCart } from "@/context/CartContext";
import { effectivePrice } from "@/lib/productExtras";
import type { Product } from "@/types";
import { toast } from "sonner";
import BackButton from "@/components/ui/BackButton";
import SEO from "@/components/seo/SEO";

// Roadmap step 10: product comparison page. Columns are the picked
// products (snapshotted in CompareContext / localStorage); rows are
// the comparable attributes. Missing values render as "—" — nothing
// is invented. On a 360px phone the table scrolls horizontally with
// the label column stuck to the left.

function Stars({ rating }: { rating: number }) {
  return (
    <span className="flex items-center gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          className={`h-3.5 w-3.5 ${i < Math.round(rating) ? "fill-amber-400 text-amber-400" : "fill-muted text-muted"}`}
        />
      ))}
    </span>
  );
}

export default function Compare() {
  const { items, removeFromCompare, clearCompare } = useCompare();
  const { addToCart } = useCart();

  const handleAdd = (p: Product) => {
    addToCart(p);
    toast.success(`${p.name} added to cart!`);
  };

  const rows: { label: string; render: (p: Product) => ReactNode }[] = [
    {
      label: "দাম",
      render: (p) =>
        p.discountPrice ? (
          <span className="flex flex-col">
            <span className="font-extrabold text-primary">৳{p.discountPrice.toLocaleString("en-IN")}</span>
            <span className="text-xs text-muted-foreground line-through">৳{p.price.toLocaleString("en-IN")}</span>
          </span>
        ) : (
          <span className="font-extrabold text-foreground">৳{p.price.toLocaleString("en-IN")}</span>
        ),
    },
    { label: "রেটিং", render: (p) => <span className="flex flex-col gap-0.5"><Stars rating={p.rating} /><span className="text-xs text-muted-foreground">{p.rating} ({p.reviewCount} রিভিউ)</span></span> },
    { label: "ক্যাটাগরি", render: (p) => <span className="capitalize">{p.category.replace(/-/g, " ")}</span> },
    { label: "ব্র্যান্ড", render: (p) => p.brand || "—" },
    { label: "সাইজ", render: (p) => (p.sizes && p.sizes.length > 0 ? p.sizes.join(", ") : "—") },
    {
      label: "স্টক",
      render: (p) =>
        p.stock > 0 ? (
          <span className="font-medium text-success">✓ আছে ({p.stock})</span>
        ) : (
          <span className="font-medium text-destructive">✕ স্টক নেই</span>
        ),
    },
    {
      label: "ট্যাগ",
      render: (p) =>
        p.tags && p.tags.length > 0 ? (
          <span className="flex flex-wrap gap-1">
            {p.tags.map((t) => (
              <Link
                key={t}
                to={`/products?tag=${encodeURIComponent(t)}`}
                className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground hover:bg-primary/10 hover:text-primary"
              >
                #{t}
              </Link>
            ))}
          </span>
        ) : (
          "—"
        ),
    },
  ];

  // Cheapest effective price gets a "সেরা দাম" marker — a factual
  // highlight computed from the compared prices, not a sales claim.
  const cheapestId =
    items.length > 1
      ? items.reduce((best, p) => (effectivePrice(p) < effectivePrice(best) ? p : best), items[0]).id
      : null;

  return (
    <div className="container overflow-x-clip py-3 pb-28 lg:pb-4">
      <SEO title="পণ্য তুলনা" description="Mega Multi Shop-এ পণ্যের পাশাপাশি তুলনা করুন — দাম, রেটিং, সাইজ, স্টক।" path="/compare" />
      <BackButton />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 font-display text-xl font-extrabold text-foreground sm:text-2xl">
          <ArrowLeftRight className="h-6 w-6 text-primary" />
          পণ্য তুলনা
        </h1>
        {items.length > 0 && (
          <button
            onClick={clearCompare}
            className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:border-destructive hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" /> সব মুছুন
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-4 text-center shadow-card">
          <ArrowLeftRight className="mx-auto mb-3 h-10 w-10 text-muted-foreground opacity-50" />
          <p className="mb-1 font-display text-lg font-bold text-foreground">তুলনার তালিকা খালি</p>
          <p className="mx-auto mb-3 max-w-sm text-sm text-muted-foreground">
            যেকোনো পণ্যের কার্ডে থাকা তুলনা (⇄) বোতামে চাপ দিয়ে সর্বোচ্চ ৪টি পণ্য যোগ করুন, তারপর এখানে পাশাপাশি তুলনা করুন।
          </p>
          <Link
            to="/products"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-bold text-white shadow-hover"
          >
            পণ্য দেখুন
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-card">
          <table className="w-full min-w-[540px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="sticky left-0 z-10 w-24 min-w-[6rem] bg-card p-3 text-left align-bottom text-xs font-semibold text-muted-foreground">
                  পণ্য
                </th>
                {items.map((p) => (
                  <th key={p.id} className="min-w-[8.5rem] p-3 text-left align-top">
                    <div className="relative mb-2 aspect-square w-full overflow-hidden rounded-xl border border-border bg-muted">
                      {p.images?.[0] ? (
                        <img src={p.images[0]} alt={p.name} className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full items-center justify-center p-2 text-center text-xs text-muted-foreground">{p.name}</span>
                      )}
                      <button
                        onClick={() => removeFromCompare(p.id)}
                        aria-label={`${p.name} সরান`}
                        className="absolute right-1.5 top-1.5 rounded-full bg-card/90 p-1 shadow backdrop-blur transition-colors hover:bg-destructive hover:text-destructive-foreground"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <Link to={`/product/${p.slug}`} className="line-clamp-2 text-sm font-semibold leading-snug text-foreground hover:text-primary">
                      {p.name}
                    </Link>
                    {cheapestId === p.id && (
                      <span className="mt-1.5 inline-block rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                        সেরা দাম
                      </span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={row.label} className={i % 2 ? "bg-muted/40" : ""}>
                  <th className={`sticky left-0 z-10 p-3 text-left align-top text-xs font-semibold text-muted-foreground ${i % 2 ? "bg-muted" : "bg-card"}`}>
                    {row.label}
                  </th>
                  {items.map((p) => (
                    <td key={p.id} className="p-3 align-top text-foreground">
                      {row.render(p)}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-t border-border">
                <th className="sticky left-0 z-10 bg-card p-3" />
                {items.map((p) => (
                  <td key={p.id} className="p-3">
                    {p.stock > 0 ? (
                      <button
                        onClick={() => handleAdd(p)}
                        className="flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-primary px-3 py-2 text-xs font-bold text-white shadow-hover"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" /> কার্টে যোগ করুন
                      </button>
                    ) : (
                      <span className="block text-center text-xs font-medium text-muted-foreground">স্টক নেই</span>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {items.length > 0 && items.length < 4 && (
        <p className="mt-4 text-center text-sm text-muted-foreground">
          আরও পণ্য যোগ করতে{" "}
          <Link to="/products" className="font-semibold text-primary hover:underline">
            শপে ফিরে যান
          </Link>{" "}
          — কার্ডের ⇄ বোতামে চাপ দিন।
        </p>
      )}
    </div>
  );
}
