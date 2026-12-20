import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useWishlist } from "@/hooks/useWishlist";
import { Loader2, Heart, Trash2 } from "lucide-react";

export default function DashboardWishlist({ userId }: { userId: string }) {
  const { wishlistIds, toggleWishlist } = useWishlist();
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const ids = Array.from(wishlistIds);
      if (ids.length === 0) {
        setProducts([]);
        setLoading(false);
        return;
      }
      const { data } = await supabase
        .from("products")
        .select("id, name, slug, price, discount_price, images")
        .in("id", ids);
      setProducts(data ?? []);
      setLoading(false);
    })();
  }, [wishlistIds, userId]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div className="bg-card rounded-xl border border-border p-10 text-center shadow-card">
        <Heart className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
        <p className="font-medium text-foreground">উইশলিস্ট খালি</p>
        <Link to="/products" className="text-sm text-primary mt-2 inline-block">প্রোডাক্ট দেখুন</Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
      {products.map((p) => (
        <div key={p.id} className="bg-card rounded-xl border border-border shadow-card overflow-hidden">
          <Link to={`/product/${p.slug}`}>
            <img
              src={p.images?.[0] || "/placeholder.svg"}
              alt={p.name}
              loading="lazy"
              className="w-full aspect-square object-cover"
            />
          </Link>
          <div className="p-2 space-y-1 sm:p-3">
            <Link to={`/product/${p.slug}`} className="text-[11px] sm:text-sm font-medium text-foreground line-clamp-2 hover:text-primary">
              {p.name}
            </Link>
            <p className="text-[13px] sm:text-sm font-bold text-primary whitespace-nowrap">
              ৳{Number(p.discount_price || p.price).toLocaleString("en-US")}
            </p>
            <button
              onClick={() => toggleWishlist(p.id)}
              className="flex items-center gap-1 text-xs text-destructive hover:underline"
            >
              <Trash2 className="w-3 h-3" /> সরান
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
