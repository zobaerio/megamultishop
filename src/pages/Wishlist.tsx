import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useWishlist } from "@/hooks/useWishlist";
import ProductCard from "@/components/product/ProductCard";
import { Product } from "@/types";
import { Heart, Loader2 } from "lucide-react";
import BackButton from "@/components/ui/BackButton";

export default function Wishlist() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const wishlist = useWishlist();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && !user) navigate("/login");
  }, [authLoading, user, navigate]);

  useEffect(() => {
    if (!user || wishlist.wishlistIds.size === 0) {
      setProducts([]);
      setLoading(false);
      return;
    }
    (async () => {
      const ids = Array.from(wishlist.wishlistIds);
      const { data } = await supabase
        .from("products")
        .select("*")
        .in("id", ids);
      if (data) {
        setProducts(
          data.map((p: any) => ({
            id: p.id,
            name: p.name,
            slug: p.slug,
            price: p.price,
            discountPrice: p.discount_price ?? undefined,
            stock: p.stock,
            category: p.category,
            description: p.description || "",
            images: p.images || [],
            rating: p.rating ?? 4.0,
            reviewCount: p.review_count ?? 0,
            sizes: p.sizes || [],
            createdAt: p.created_at,
          }))
        );
      }
      setLoading(false);
    })();
  }, [user, wishlist.wishlistIds]);

  if (authLoading || !user) return null;

  return (
    <div className="container px-2 sm:px-4 py-8 max-w-5xl mx-auto">
      <BackButton />
      <h1 className="text-2xl font-display font-bold text-foreground mb-6 flex items-center gap-2">
        <Heart className="w-6 h-6 text-destructive" /> My Wishlist
      </h1>

      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
      ) : products.length === 0 ? (
        <div className="bg-card rounded-xl border border-border p-12 text-center shadow-card">
          <Heart className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
          <p className="text-foreground font-medium">Your wishlist is empty</p>
          <p className="text-sm text-muted-foreground mt-1 mb-4">Save products you love for later</p>
          <Link to="/products" className="text-primary hover:underline font-medium">Browse Products</Link>
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-1 sm:gap-3">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isWishlisted={true}
              onToggleWishlist={() => wishlist.toggleWishlist(product.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
