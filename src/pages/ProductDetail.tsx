import { useParams, Link, useNavigate } from "react-router-dom";
import { thumbUrl } from "@/lib/imageThumb";
import { Star, ShoppingCart, Minus, Plus, ChevronLeft, Heart, Share2, Copy, MessageCircle, Loader2, Send, Truck, ShieldCheck, RotateCcw, Zap, BadgeCheck, Play, Tag, Download } from "lucide-react";
import { useProductBySlug, useRelatedProducts } from "@/hooks/useProducts";
import { useWishlist } from "@/hooks/useWishlist";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import ProductCard from "@/components/product/ProductCard";
import ProductQA from "@/components/product/ProductQA";
import BoughtTogether from "@/components/product/BoughtTogether";
import SubscriptionBox from "@/components/product/SubscriptionBox";
import ResellerProductPanel from "@/components/reseller/ResellerProductPanel";
import AddToShopButton from "@/components/reseller/AddToShopButton";
import AffiliateShareCard from "@/components/product/AffiliateShareCard";
import { getMyAffiliateCode, fetchAffiliateConfig, bnNum } from "@/lib/affiliate";
import { baseUnitPrice, tierForQty } from "@/lib/pricing";
import { useCurrency } from "@/context/CurrencyContext";
import { parseProductVideo } from "@/lib/productExtras";
import { fetchVerifiedReviewers } from "@/lib/verifiedPurchase";
import { useState, useEffect, useCallback, useRef } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import SEO from "@/components/seo/SEO";
import { SITE_URL, breadcrumbJsonLd, categoryDisplayName, findCategoryTrail } from "@/lib/seo";
import { getProductBenefits } from "@/lib/productBenefits";

import { ExternalLink } from "lucide-react";

export default function ProductDetail() {
  const { slug } = useParams<{ slug: string }>();
  const { product, loading } = useProductBySlug(slug || "");
  const { addToCart } = useCart();
  const { display, isConverted } = useCurrency();
  const { user, isReseller } = useAuth();
  const wishlist = useWishlist();
  const [qty, setQty] = useState(1);
  const [selectedSize, setSelectedSize] = useState<string | undefined>(undefined);
  const [showShareMenu, setShowShareMenu] = useState(false);
  // Universal affiliate: my short code + admin rate (default ৫%).
  const [affiliateCode, setAffiliateCode] = useState("");
  const [affiliateCfg, setAffiliateCfg] = useState({ enabled: true, percent: 5 });
  useEffect(() => {
    fetchAffiliateConfig().then(setAffiliateCfg);
    if (user) getMyAffiliateCode(user.id).then(setAffiliateCode);
  }, [user]);
  // Variant-photo link (owner request 2026-12-14): ?img=<index> opens
  // the exact design photo the customer clicked/shared, so an order
  // link never falls back to the first photo.
  const [selectedImage, setSelectedImage] = useState(() => {
    const raw = new URLSearchParams(window.location.search).get("img");
    const n = raw === null ? NaN : Number(raw);
    return Number.isInteger(n) && n > 0 ? n : 0;
  });
  const thumbStripRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const related = useRelatedProducts(product?.category || "", product?.id || "");
  const navigate = useNavigate();

  // Step 14: aggregateRating in the Product JSON-LD must reflect REAL
  // approved reviews only — the stored products.rating/review_count
  // fields are not recomputed when a review is hidden, so the schema
  // is built from the same approved-reviews query the reviews section
  // below uses (shared react-query key, so no extra fetch).
  const { data: approvedReviews = [] } = useQuery({
    queryKey: ["reviews", product?.id || ""],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("reviews")
        .select("*")
        .eq("product_id", product!.id)
        .eq("status", "approved")
        .order("created_at", { ascending: false });
      return data || [];
    },
    enabled: !!product?.id,
    staleTime: 2 * 60 * 1000,
  });


  // Capture referral code from URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref");
    if (ref) {
      localStorage.setItem("referralCode", ref);
    }
  }, []);

  // Reseller shop link (?shop=<username>): customer sees that reseller's
  // own price for this product and orders at it; rest of site browsable.
  const [shopPrice, setShopPrice] = useState<number | null>(null);
  const [shopName, setShopName] = useState("");
  useEffect(() => {
    const shop = new URLSearchParams(window.location.search).get("shop");
    if (!shop || !product?.id) return;
    localStorage.setItem("referralCode", shop);
    (async () => {
      let { data: sh } = await (supabase as any).from("reseller_shops")
        .select("user_id,shop_name,username").eq("username", shop).maybeSingle();
      if (!sh) {
        const { data: shops } = await (supabase as any).from("reseller_shops")
          .select("user_id,shop_name,username").limit(500);
        const slug = (x: string) => (x || "").trim().toLowerCase().replace(/[^a-z0-9\u0980-\u09FF]+/g, "-").replace(/^-+|-+$/g, "");
        sh = (shops || []).find((x: any) => slug(x.username || "") === shop || slug(x.shop_name || "") === shop);
      }
      if (!sh?.user_id) return;
      const { data: pr } = await (supabase as any).from("reseller_prices")
        .select("custom_price").eq("reseller_id", sh.user_id).eq("product_id", product.id).maybeSingle();
      if (pr?.custom_price) { setShopPrice(Number(pr.custom_price)); setShopName(sh.shop_name || shop); }
    })();
  }, [product?.id]);
  const cartProduct = shopPrice && product ? { ...product, price: shopPrice, discountPrice: undefined } : product;

  // Record for the homepage "Recently Viewed" rail
  useEffect(() => {
    if (!product) return;
    try {
      const key = "mms_recently_viewed";
      const prev: string[] = JSON.parse(localStorage.getItem(key) || "[]");
      const next = [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 12);
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
  }, [product?.id]);


  // Gallery helpers — hooks must stay above the loading/not-found
  // early returns below.
  const imageCount = product?.images?.length ?? 0;

  // Clamp an out-of-range ?img= once the product (and its photo count)
  // is known.
  useEffect(() => {
    if (imageCount > 0 && selectedImage > imageCount - 1) {
      setSelectedImage(imageCount - 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageCount]);

  // Select a gallery slide and mirror it into the address bar
  // (replaceState, no reload, other params like ref preserved) so a
  // copied/shared link carries the exact design.
  const selectImage = useCallback(
    (index: number) => {
      setSelectedImage(index);
      const url = new URL(window.location.href);
      if (index > 0 && index < imageCount) url.searchParams.set("img", String(index));
      else url.searchParams.delete("img");
      window.history.replaceState(null, "", url.toString());
    },
    [imageCount]
  );

  // Keep the active thumbnail visible in the strip.
  useEffect(() => {
    const strip = thumbStripRef.current;
    const active = strip?.children[selectedImage] as HTMLElement | undefined;
    active?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [selectedImage]);

  if (loading) {
    return (
      <div className="container py-16 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="container py-16 text-center">
        <h1 className="text-2xl font-bold mb-4">Product not found</h1>
        <Link to="/products" className="text-primary hover:underline">Browse products</Link>
      </div>
    );
  }

  const discount = product.discountPrice
    ? Math.round(((product.price - product.discountPrice) / product.price) * 100)
    : 0;

  // Step 10: optional product video becomes one extra gallery slide,
  // selected when selectedImage points past the last image.
  const video = parseProductVideo(product.videoUrl);
  const showVideo = !!video && selectedImage === imageCount;

  const handleAdd = () => {
    if (product.sizes && product.sizes.length > 0 && !selectedSize) {
      toast.error("Please select a size");
      return;
    }
    addToCart(cartProduct, qty, selectedSize, product.images?.[Math.min(selectedImage, Math.max(imageCount - 1, 0))]);
    toast.success(`${product.name} added to cart!`);
  };

  const wishlisted = wishlist.isInWishlist(product.id);

  const externalUrl = product.affiliateUrl || product.sourceUrl || null;
  const isExternal = product.productType === "external" && !!externalUrl;
  const platform = product.sourcePlatform || "Store";

  // Generate affiliate link with referral code
  const getAffiliateLink = () => {
    const baseUrl = window.location.origin;
    const refCode = affiliateCode || user?.id?.slice(0, 8) || "";
    // Carry the exact design photo being viewed (img index) so the
    // person opening the link sees — and orders — this design.
    const imgParam =
      selectedImage > 0 && selectedImage < imageCount ? `&img=${selectedImage}` : "";
    return `${baseUrl}/product/${product.slug}?ref=${refCode}${imgParam}`;
  };

  const downloadCurrentImage = () => {
    const index = Math.min(selectedImage, Math.max(imageCount - 1, 0));
    const url = product?.images?.[index];
    if (!url) return;
    // Photos are hotlinked from shopbasebd.com (no CORS headers), so a
    // direct cross-origin download is ignored by the browser and just
    // opens the image in a viewer. Route through the download-image edge
    // function, which re-serves the file with Content-Disposition:
    // attachment so it actually saves to the device.
    const ext =
      url.split(/[?#]/)[0].match(/\.(jpe?g|png|webp|gif|avif)$/i)?.[1]?.toLowerCase() ??
      "jpg";
    const filename = `${product.slug || "product"}-${index + 1}.${ext === "jpeg" ? "jpg" : ext}`;
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
    const downloadUrl =
      `${supabaseUrl}/functions/v1/download-image` +
      `?url=${encodeURIComponent(url)}&name=${encodeURIComponent(filename)}`;
    const a = document.createElement("a");
    a.href = downloadUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast.success("ছবি ডাউনলোড হচ্ছে...");
  };

  const copyAffiliateLink = () => {
    const link = getAffiliateLink();
    navigator.clipboard.writeText(link);
    toast.success("Affiliate link copied!");
    setShowShareMenu(false);
  };

  const shareOnWhatsApp = () => {
    const link = getAffiliateLink();
    const text = `🛒 Check out this product!\n\n*${product.name}*\n💰 Price: ৳${product.discountPrice || product.price}\n\n${link}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
    setShowShareMenu(false);
  };

  const shareOnFacebook = () => {
    const link = getAffiliateLink();
    window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`, "_blank");
    setShowShareMenu(false);
  };

  const priceForSeo = product.discountPrice || product.price;
  const seoDesc =
    (product.description?.trim() ||
      `${product.name} — ৳${priceForSeo}. ${product.category.replace("-", " ")} at Mega Multi Shop. Fast delivery across Bangladesh with Cash on Delivery.`).slice(0, 160);

  // Step 14: Product schema from real product data only. Brand is the
  // product's actual brand (step 9) — never the seller's shop name —
  // and aggregateRating appears only when approved reviews exist.
  const reviewCount = approvedReviews.length;
  const avgApprovedRating =
    reviewCount > 0
      ? Math.round((approvedReviews.reduce((s: number, r: any) => s + (r.rating || 0), 0) / reviewCount) * 10) / 10
      : 0;
  const categoryTrail = findCategoryTrail(product.category);
  const productJsonLd: Record<string, any> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: seoDesc,
    image: product.images?.filter(Boolean) || [],
    sku: product.id.slice(0, 8).toUpperCase(),
    category: categoryTrail.length ? categoryTrail[categoryTrail.length - 1].name : product.category,
    offers: {
      "@type": "Offer",
      url: `${SITE_URL}/product/${product.slug}`,
      priceCurrency: "BDT",
      price: priceForSeo,
      availability:
        product.stock > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
    },
  };
  if (product.brand?.trim()) {
    productJsonLd.brand = { "@type": "Brand", name: product.brand.trim() };
  }
  if (reviewCount > 0) {
    productJsonLd.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: avgApprovedRating,
      reviewCount,
    };
  }
  const productBreadcrumb = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    ...categoryTrail.map((c) => ({
      name: c.name,
      path: `/category/${c.slug}`,
    })),
    { name: product.name, path: `/product/${product.slug}` },
  ]);

  return (
    <div className="container overflow-x-clip pt-3 pb-28 sm:pt-4 lg:pt-6 lg:pb-10">
      <SEO
        title={product.name}
        description={seoDesc}
        path={`/product/${product.slug}`}
        image={product.images?.[0]}
        type="product"
        jsonLd={[productJsonLd, productBreadcrumb]}
      />
      {/* Compact back + breadcrumb on one line */}
      <div className="mb-3 flex items-center gap-1.5 text-[13px] text-muted-foreground">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/"))}
          className="-ml-1 flex shrink-0 items-center gap-0.5 rounded-full py-1 pl-1 pr-2 font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" />
          Back
        </button>
        <span aria-hidden className="text-border">|</span>
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5">
          <Link to="/" className="shrink-0 hover:text-primary">Home</Link>
          <span aria-hidden>/</span>
          <Link to={`/category/${product.category}`} className="min-w-0 truncate hover:text-primary">
            {categoryDisplayName(product.category) || product.category.replace(/-/g, " ")}
          </Link>
          <span aria-hidden>/</span>
          <span className="min-w-0 truncate font-semibold text-foreground">{product.name}</span>
        </nav>
      </div>

      <div className="grid gap-6 md:grid-cols-2 md:gap-8 [&>*]:min-w-0">
        <div className="min-w-0">
          <div
            className="relative aspect-square touch-pan-y overflow-hidden rounded-3xl border border-border bg-muted shadow-card"
            onTouchStart={(e) => {
              const t = e.touches[0];
              touchStartRef.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchEnd={(e) => {
              const start = touchStartRef.current;
              touchStartRef.current = null;
              if (!start) return;
              const t = e.changedTouches[0];
              const dx = t.clientX - start.x;
              const dy = t.clientY - start.y;
              if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
              const maxIndex = video ? imageCount : imageCount - 1;
              if (dx < 0 && selectedImage < maxIndex) selectImage(selectedImage + 1);
              else if (dx > 0 && selectedImage > 0) selectImage(selectedImage - 1);
            }}
          >
            {showVideo && video ? (
              video.kind === "file" ? (
                <video
                  key="product-video"
                  src={video.url}
                  controls
                  playsInline
                  className="h-full w-full bg-black object-contain"
                  poster={product.images?.[0]}
                />
              ) : (
                <iframe
                  key="product-video"
                  src={video.embedUrl}
                  title={`${product.name} — ভিডিও`}
                  className="h-full w-full bg-black"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              )
            ) : product.images && product.images.length > 0 && product.images[selectedImage] ? (
              <img
                key={selectedImage}
                src={thumbUrl(product.images[selectedImage], 900)}
                alt={product.name}
                fetchPriority="high"
                onError={(e) => {
                  if (!e.currentTarget.dataset.fbk) { e.currentTarget.dataset.fbk = "1"; e.currentTarget.src = product.images[selectedImage]; return; }
                  if (selectedImage < (product.images?.length ?? 0) - 1) selectImage(selectedImage + 1);
                }}
                className="h-full w-full animate-fade-in-up object-cover"
              />
            ) : (
              <span className="flex h-full items-center justify-center p-8 text-center font-display text-lg text-muted-foreground">{product.name}</span>
            )}
            {discount > 0 && (
              <span className="absolute left-3 top-3 rounded-full bg-gradient-primary px-3 py-1 text-xs font-extrabold text-white shadow">
                -{discount}% OFF
              </span>
            )}
            <button
              onClick={() => wishlist.toggleWishlist(product.id)}
              className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full border border-border bg-card/90 shadow backdrop-blur transition-all hover:scale-110 hover:bg-card"
              aria-label="Add to wishlist"
            >
              <Heart className={`h-5 w-5 ${wishlisted ? "fill-destructive text-destructive" : "text-muted-foreground"}`} />
            </button>
          </div>
          {(imageCount > 1 || video) && (
            <div ref={thumbStripRef} className="mt-3 flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
              {(product.images || []).map((src, i) => (
                <button
                  key={i}
                  onClick={() => selectImage(i)}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition-all sm:h-20 sm:w-20 ${
                    i === selectedImage
                      ? "border-primary shadow-hover"
                      : "border-border opacity-70 hover:opacity-100"
                  }`}
                  aria-label={`View image ${i + 1}`}
                >
                  <img src={thumbUrl(src, 200)} alt="" loading="lazy" decoding="async" onError={(e) => { if (!e.currentTarget.dataset.fbk) { e.currentTarget.dataset.fbk = "1"; e.currentTarget.src = src; return; } (e.currentTarget.parentElement as HTMLElement).style.display = "none"; }} className="h-full w-full object-cover" />
                </button>
              ))}
              {video && (
                <button
                  onClick={() => selectImage(imageCount)}
                  className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition-all sm:h-20 sm:w-20 ${
                    showVideo
                      ? "border-primary shadow-hover"
                      : "border-border opacity-80 hover:opacity-100"
                  }`}
                  aria-label="পণ্যের ভিডিও দেখুন"
                >
                  {product.images?.[0] ? (
                    <img src={thumbUrl(product.images[0], 200)} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <span className="block h-full w-full bg-foreground" />
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/45">
                    <Play className="h-6 w-6 fill-white text-white" />
                  </span>
                </button>
              )}
            </div>
          )}
          {(imageCount > 1 || video) && (
            <div className="mt-1 flex items-center justify-center">
              {(product.images || []).map((_, i) => (
                <button
                  key={i}
                  onClick={() => selectImage(i)}
                  aria-label={`ছবি ${i + 1}`}
                  className="grid h-8 w-6 place-items-center"
                >
                  <span
                    className={`block rounded-full transition-all ${
                      i === selectedImage ? "h-2 w-5 bg-primary" : "h-2 w-2 bg-border"
                    }`}
                  />
                </button>
              ))}
              {video && (
                <button
                  onClick={() => selectImage(imageCount)}
                  aria-label="ভিডিও"
                  className="grid h-8 w-6 place-items-center"
                >
                  <span
                    className={`block rounded-full transition-all ${
                      showVideo ? "h-2 w-5 bg-primary" : "h-2 w-2 bg-border"
                    }`}
                  />
                </button>
              )}
            </div>
          )}
          <div className="mt-2 flex items-center justify-center gap-3">
            <button
              onClick={downloadCurrentImage}
              className="flex items-center gap-1.5 rounded-lg border border-green-400 bg-white px-4 py-2 text-sm font-semibold text-green-700 transition-colors hover:bg-green-50 active:scale-95"
            >
              <Download className="h-4 w-4 text-green-600" />
              ছবি ডাউনলোড
            </button>
            <button
              onClick={() => wishlist.toggleWishlist(product.id)}
              className="flex items-center gap-1.5 rounded-lg border border-green-400 bg-white px-4 py-2 text-sm font-semibold text-green-700 transition-colors hover:bg-green-50 active:scale-95"
            >
              <Heart className={`h-4 w-4 ${wishlisted ? "fill-green-600 text-green-600" : "text-green-600"}`} />
              ফেভারিট
            </button>
          </div>
        </div>

        <div className="min-w-0">
          {product.shopName && (
            <a
              href={`/shop/${encodeURIComponent(product.shopName)}`}
              className="inline-block text-sm text-primary hover:underline mb-2"
            >
              🏪 Sold by {product.shopName}
            </a>
          )}
          <div className="flex items-start justify-between gap-2 mb-2">
            <h1 className="text-xl sm:text-2xl font-display font-bold text-foreground">
              {product.name}
            </h1>
            {/* Share/Affiliate Button */}
            <div className="relative">
              <button
                onClick={() => setShowShareMenu(!showShareMenu)}
                className="grid h-11 w-11 place-items-center rounded-lg border border-border bg-card hover:bg-muted transition-colors"
                title="Share product"
              >
                <Share2 className="w-5 h-5 text-muted-foreground" />
              </button>
              {showShareMenu && (
                <div className="absolute right-0 top-full mt-1 w-56 max-w-[calc(100vw-2rem)] bg-card rounded-lg shadow-elevated border border-border py-2 z-50">
                  <div className="px-3 py-2 border-b border-border">
                    <p className="text-xs font-semibold text-foreground">
                      {user ? `🎉 লিংক শেয়ার করে ${bnNum(affiliateCfg.percent)}% কমিশন পান!` : "Share this product"}
                    </p>
                    {user && (
                      <p className="text-xs text-muted-foreground mt-1">
                        আপনার লিংক থেকে বিক্রি হলেই কমিশন ব্যালেন্সে যোগ হবে
                      </p>
                    )}
                  </div>
                  <button
                    onClick={copyAffiliateLink}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-muted transition-colors"
                  >
                    <Copy className="w-4 h-4" /> Copy Link
                  </button>
                  <button
                    onClick={shareOnWhatsApp}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-muted transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" /> Share on WhatsApp
                  </button>
                  <button
                    onClick={shareOnFacebook}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-muted transition-colors"
                  >
                    <Share2 className="w-4 h-4" /> Share on Facebook
                  </button>
                </div>
              )}
            </div>
          </div>

          {product.reviewCount > 0 && (
          <div className="flex items-center gap-2 mb-3">
            <div className="flex items-center gap-0.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  className={`w-4 h-4 ${i < Math.floor(product.rating) ? "fill-accent text-accent" : "text-border"}`}
                />
              ))}
            </div>
            <span className="text-sm text-muted-foreground">
              {product.rating} ({product.reviewCount} reviews)
            </span>
          </div>
          )}

          <div className="mb-2 text-xs text-muted-foreground font-mono">
            {product.sku ? `SKU: ${product.sku}` : `Product ID: ${product.id.slice(0, 8).toUpperCase()}`}
          </div>

          <div className="relative mb-4 rounded-2xl border border-purple-100 bg-white p-4 shadow-sm">
            <AddToShopButton product={product} />
            {shopPrice && <p className="mb-2 rounded-lg bg-orange-50 px-3 py-1.5 text-sm font-semibold text-[#e64a19]">🏪 {shopName} শপ থেকে কিনছেন — এই শপের দামই প্রযোজ্য</p>}
            <div className="mb-3 flex justify-center rounded-lg bg-purple-50/70 py-1.5">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-purple-800">
                <BadgeCheck className="h-4 w-4 text-green-600" />
                MegaMultiShop-এর প্রোডাক্ট
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <span className="text-base text-foreground">
                প্রাইসঃ{" "}
                <span className="font-display text-2xl font-extrabold text-pink-600">
                  ৳{(shopPrice ?? product.discountPrice ?? product.price).toLocaleString("bn-BD")}
                </span>
                {product.discountPrice && (
                  <span className="ml-2 text-sm text-muted-foreground line-through">৳{product.price.toLocaleString("bn-BD")}</span>
                )}
              </span>
              <span className={`text-sm font-semibold ${product.stock > 0 ? "text-green-600" : "text-destructive"}`}>
                স্টক: {product.stock > 0 ? "আছে" : "নেই"}
              </span>
              {discount > 0 && (
                <span className="rounded-full bg-pink-600 px-2.5 py-1 text-xs font-extrabold text-white">
                  -{discount}% OFF
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">সেরা দাম • ক্যাশ অন ডেলিভারি উপলব্ধ</p>
            {isConverted && (
              <p className="mt-1 text-xs text-muted-foreground">
                ≈ {display(product.discountPrice || product.price)} (আনুমানিক — শুধু দেখার জন্য; পেমেন্ট হবে ৳ টাকায়)
              </p>
            )}
          </div>

          {affiliateCfg.enabled && (
            <AffiliateShareCard
              loggedIn={!!user}
              percent={affiliateCfg.percent}
              link={getAffiliateLink()}
              productName={product.name}
              price={product.discountPrice || product.price}
            />
          )}

          {isReseller && user && (
            <ResellerProductPanel
              product={product}
              userId={user.id}
              selectedImage={selectedImage}
              onDownloadImage={downloadCurrentImage}
            />
          )}

          {/* Step 16: wholesale quantity price breaks — shown only
              when the admin has set real tiers for this product. */}
          {product.priceTiers && product.priceTiers.length > 0 && (
            <div className="mb-4 rounded-2xl border border-border bg-card p-4">
              <p className="mb-2 text-sm font-bold text-foreground">📦 পাইকারি দাম (বেশি কিনলে কম দাম)</p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="pb-1 font-medium">পরিমাণ</th>
                    <th className="pb-1 font-medium">প্রতি পিস</th>
                    <th className="pb-1 text-right font-medium">সাশ্রয়</th>
                  </tr>
                </thead>
                <tbody>
                  {product.priceTiers.map((tier) => (
                    <tr key={tier.minQty} className="border-t border-border/60">
                      <td className="py-1.5">{tier.minQty}+ পিস</td>
                      <td className="py-1.5 font-semibold text-primary">৳{tier.unitPrice.toLocaleString("en-IN")}</td>
                      <td className="py-1.5 text-right text-muted-foreground">
                        {Math.max(0, Math.round(((baseUnitPrice(product) - tier.unitPrice) / baseUnitPrice(product)) * 100))}% কম
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {tierForQty(product, qty) && (
                <p className="mt-2 rounded-lg bg-success/10 px-2.5 py-1.5 text-xs font-medium text-success">
                  ✓ {qty} পিসে পাইকারি দাম প্রযোজ্য: প্রতি পিস ৳{tierForQty(product, qty)!.unitPrice.toLocaleString("en-IN")}
                </p>
              )}
            </div>
          )}

          {(() => { const b = getProductBenefits(product); return (
            <div className="mb-4 rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50 to-amber-50 p-4">
              <p className="text-base font-extrabold text-orange-700">💡 {b.hook}</p>
              <p className="mt-3 text-sm font-bold text-foreground">✅ গুণাবলী</p>
              <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
                {b.benefits.map((x) => <li key={x}>• {x}</li>)}
              </ul>
              <p className="mt-3 text-sm"><span className="font-bold text-foreground">🎯 কোন সমস্যা মেটায়: </span><span className="text-muted-foreground">{b.solves}</span></p>
              <p className="mt-2 text-sm"><span className="font-bold text-foreground">🛒 কেন কিনবেন: </span><span className="text-muted-foreground">{b.whyBuy}</span></p>
              <p className="mt-3 rounded-xl bg-white/70 px-3 py-2 text-xs font-semibold text-green-700">🚚 সারা দেশে ক্যাশ অন ডেলিভারি (ঢাকা সিটি ৳৭০ / সাব ঢাকা ৳১০০ / বাইরে ৳১২০) • ৭ দিনের রিটার্ন • হটলাইন 01623-334842</p>
            </div> ); })()}

          {!isReseller && product.description && (
            <p className="mb-4 whitespace-pre-line break-words text-sm text-muted-foreground [overflow-wrap:anywhere]">{product.description}</p>
          )}

          {product.tags && product.tags.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-1.5">
              <Tag className="h-4 w-4 text-muted-foreground" />
              {product.tags.map((t) => (
                <Link
                  key={t}
                  to={`/products?tag=${encodeURIComponent(t)}`}
                  className="rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-primary/10 hover:text-primary"
                >
                  #{t}
                </Link>
              ))}
            </div>
          )}

          {isExternal && (
            <div className="mb-4 flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-accent text-accent-foreground text-xs font-bold">
                <ExternalLink className="w-3 h-3" /> External Product
              </span>
              <span className="text-xs text-muted-foreground">Sold on {platform}</span>
            </div>
          )}

          {product.sizes && product.sizes.length > 0 && (
            <div className="mb-4">
              <p className="text-sm font-medium text-foreground mb-2">সাইজ:</p>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((size) => (
                  <button
                    key={size}
                    onClick={() => setSelectedSize(size)}
                    className={`min-h-[44px] px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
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

          {product.stock > 0 && (
            <div className="mb-6 flex flex-wrap items-center gap-3">
              <div className="flex shrink-0 items-center border border-border rounded-lg">
                <button onClick={() => setQty(Math.max(1, qty - 1))} aria-label="পরিমাণ কমান" className="grid h-11 w-11 place-items-center hover:bg-muted transition-colors">
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-4 py-2 font-medium text-sm">{qty}</span>
                <button onClick={() => setQty(Math.min(product.stock, qty + 1))} aria-label="পরিমাণ বাড়ান" className="grid h-11 w-11 place-items-center hover:bg-muted transition-colors">
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <button
                onClick={handleAdd}
                className="flex min-w-[7.5rem] flex-1 items-center justify-center gap-2 rounded-full border-2 border-primary px-4 py-3 text-sm font-bold text-primary transition-colors hover:bg-primary/10"
              >
                <ShoppingCart className="w-5 h-5" />
                Add to Cart
              </button>
              <button
                onClick={() => {
                  if (product.sizes && product.sizes.length > 0 && !selectedSize) {
                    toast.error("Please select a size");
                    return;
                  }
                  addToCart(cartProduct, qty, selectedSize, product.images?.[Math.min(selectedImage, Math.max(imageCount - 1, 0))]);
                  navigate("/checkout");
                }}
                className="flex min-w-[9rem] flex-1 items-center justify-center gap-2 rounded-full bg-gradient-primary px-4 py-3 text-sm font-bold text-white shadow-hover transition-opacity hover:opacity-90"
              >
                ⚡ এখনই কিনুন
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
            <p className="mb-3 flex items-center gap-2 font-display font-bold text-foreground">
              <Truck className="h-5 w-5 text-primary" /> Delivery, Warranty & Returns
            </p>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex items-start gap-2">
                <Truck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span className="min-w-0">ঢাকা সিটি ৳৭০ • সাব ঢাকা ৳১০০ • ঢাকার বাইরে ৳১২০ — ২–৫ কর্মদিবসে ডেলিভারি</span>
              </li>
              <li className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span className="min-w-0">ক্যাশ অন ডেলিভারি • bKash • Nagad — নিরাপদ পেমেন্ট</span>
              </li>
              {product.warrantyInfo && (
                <li className="flex items-start gap-2">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span className="min-w-0">
                    <span className="font-medium text-foreground">ওয়ারেন্টি: </span>
                    {product.warrantyInfo}
                  </span>
                </li>
              )}
              <li className="flex items-start gap-2">
                <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                <span className="min-w-0">
                  {product.returnInfo || "৭ দিনের সহজ রিটার্ন পলিসি"}{" "}
                  <Link to="/return-policy" className="font-medium text-primary hover:underline">
                    বিস্তারিত পলিসি
                  </Link>
                </span>
              </li>
            </ul>
          </div>

          <SubscriptionBox product={product} quantity={qty} selectedSize={selectedSize} />
        </div>
      </div>

      {/* Sticky mobile buy bar */}
      {product.stock > 0 && !isReseller && (
        <div className="fixed inset-x-0 bottom-12 z-40 border-t border-border bg-card/95 py-2.5 pl-3 pr-[5.25rem] shadow-elevated backdrop-blur lg:hidden" style={{ paddingBottom: "calc(0.625rem + env(safe-area-inset-bottom))" }}>
          <div className="flex items-center gap-2.5">
            <div className="shrink-0">
              <p className="font-display text-lg font-extrabold leading-tight text-primary">
                ৳{(shopPrice ?? product.discountPrice ?? product.price).toLocaleString("en-IN")}
              </p>
              {product.discountPrice && (
                <p className="text-[11px] leading-tight text-muted-foreground line-through">
                  ৳{product.price.toLocaleString("en-IN")}
                </p>
              )}
            </div>
            <button
              onClick={handleAdd}
              className="flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-primary px-3 py-2.5 text-sm font-bold text-primary"
            >
              <ShoppingCart className="h-4 w-4" />
              Add
            </button>
            <button
              onClick={() => {
                if (product.sizes && product.sizes.length > 0 && !selectedSize) {
                  toast.error("Please select a size");
                  return;
                }
                addToCart(cartProduct, qty, selectedSize, product.images?.[Math.min(selectedImage, Math.max(imageCount - 1, 0))]);
                navigate("/checkout");
              }}
              className="flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-primary px-3 py-2.5 text-sm font-bold text-white shadow-hover"
            >
              <Zap className="h-4 w-4" />
              এখনই কিনুন
            </button>
          </div>
        </div>
      )}

      {/* Step 10: specifications table — renders only when the admin
          has filled real specs for this product. */}
      {product.specifications && product.specifications.length > 0 && (
        <section className="mb-12">
          <h2 className="mb-4 font-display text-lg font-bold text-foreground">
            স্পেসিফিকেশন — Specifications
          </h2>
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
            <table className="w-full text-sm">
              <tbody>
                {product.specifications.map((spec, i) => (
                  <tr key={`${spec.label}-${i}`} className={i % 2 ? "bg-muted/40" : ""}>
                    <th className="w-2/5 min-w-[7rem] p-3 text-left align-top font-semibold text-foreground">
                      {spec.label}
                    </th>
                    <td className="p-3 align-top whitespace-pre-line break-words text-muted-foreground [overflow-wrap:anywhere]">
                      {spec.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <BoughtTogether product={product} mainSize={selectedSize} />

      <ReviewsSection productId={product.id} />

      <ProductQA productId={product.id} />

      {related.length > 0 && (
        <section className="pb-20 lg:pb-0">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="font-display text-lg font-extrabold text-foreground sm:text-xl">আরও দেখুন — Related Products</h2>
            <Link to={`/category/${product.category}`} className="shrink-0 text-sm font-semibold text-primary hover:underline">
              সব দেখুন →
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {related.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                isWishlisted={wishlist.isInWishlist(p.id)}
                onToggleWishlist={() => wishlist.toggleWishlist(p.id)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/* ── Reviews Section ── */
const compressReviewImage = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, 800 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = img.width * s; c.height = img.height * s;
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/jpeg", 0.75));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });

function ReviewsSection({ productId }: { productId: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Public list: approved reviews only (RLS enforces this too — hidden /
  // rejected reviews never reach the client). Legacy rows are 'approved'
  // by the step-6 migration default, so nothing disappears on ship.
  const { data: reviews = [], isLoading } = useQuery({
    queryKey: ["reviews", productId],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("reviews")
        .select("*")
        .eq("product_id", productId)
        .eq("status", "approved")
        .order("created_at", { ascending: false });
      return data || [];
    },
    staleTime: 2 * 60 * 1000,
  });

  // Verified purchase: reviewer has a delivered/completed order with this
  // product (RPC `verified_reviewers` — the single source of truth).
  const { data: verifiedReviewers } = useQuery({
    queryKey: ["verified-reviewers", productId],
    queryFn: () => fetchVerifiedReviewers(productId),
    staleTime: 2 * 60 * 1000,
  });

  const avgRating = reviews.length > 0
    ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
    : "0";
  const myReview = user ? reviews.find((r: any) => r.user_id === user.id) : undefined;

  // Arriving from a review request (TrackOrder / notification): jump
  // straight to this section.
  useEffect(() => {
    if (window.location.hash === "#reviews") {
      const t = setTimeout(
        () => document.getElementById("reviews")?.scrollIntoView({ behavior: "smooth" }),
        500
      );
      return () => clearTimeout(t);
    }
  }, []);

  const handleSubmit = async () => {
    if (!user) { toast.error("Please login to submit a review"); return; }
    if (rating === 0) { toast.error("Please select a rating"); return; }

    setSubmitting(true);
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("user_id", user.id)
      .single();

    const { error } = await supabase.from("reviews").insert({
      product_id: productId,
      user_id: user.id,
      user_name: profile?.full_name || user.email?.split("@")[0] || "Customer",
      rating,
      comment: comment.trim() || null,
      images,
    } as any);

    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Review submitted!");
      setRating(0);
      setComment("");
      setImages([]);
      queryClient.invalidateQueries({ queryKey: ["reviews", productId] });
    }
    setSubmitting(false);
  };

  return (
    <section className="mb-12" id="reviews">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-display font-bold text-foreground">
          Customer Reviews ({reviews.length})
        </h2>
        {reviews.length > 0 && (
          <div className="flex items-center gap-2">
            <div className="flex">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} className={`w-4 h-4 ${i < Math.round(Number(avgRating)) ? "fill-accent text-accent" : "text-border"}`} />
              ))}
            </div>
            <span className="text-sm font-medium text-foreground">{avgRating}</span>
          </div>
        )}
      </div>

      {/* Submit Review Form */}
      {myReview ? (
        <div className="bg-card border border-border rounded-lg p-4 mb-4 w-full text-center">
          <p className="text-sm font-semibold text-foreground">✓ আপনি এই পণ্যে ইতিমধ্যে রিভিউ দিয়েছেন</p>
          <div className="flex justify-center mt-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Star key={i} className={`w-4 h-4 ${i < myReview.rating ? "fill-accent text-accent" : "text-border"}`} />
            ))}
          </div>
          <p className="text-xs text-muted-foreground mt-2">আপনার মতামতের জন্য ধন্যবাদ!</p>
        </div>
      ) : (
      <div className="bg-card border border-border rounded-lg p-4 mb-4 w-full">
        <p className="text-sm font-medium text-foreground mb-2">Rate this product</p>
        <div className="flex items-center gap-1 mb-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <button
              key={i}
              onMouseEnter={() => setHoverRating(i + 1)}
              onMouseLeave={() => setHoverRating(0)}
              onClick={() => setRating(i + 1)}
              className="p-0.5"
            >
              <Star
                className={`w-6 h-6 transition-colors ${
                  i < (hoverRating || rating)
                    ? "fill-accent text-accent"
                    : "text-border hover:text-accent/50"
                }`}
              />
            </button>
          ))}
          {rating > 0 && (
            <span className="text-sm text-muted-foreground ml-2">
              {["", "Poor", "Fair", "Good", "Very Good", "Excellent"][rating]}
            </span>
          )}
        </div>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Write your review (optional)..."
          rows={2}
          className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring mb-3"
        />
        <div className="mb-3">
          <label className="text-xs text-muted-foreground block mb-1">পণ্যের ছবি যোগ করুন (সর্বোচ্চ ৩টি, ঐচ্ছিক)</label>
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={async (e) => {
              const files = Array.from(e.target.files || []).slice(0, 3 - images.length);
              try {
                const out = await Promise.all(files.map(compressReviewImage));
                setImages((p) => [...p, ...out].slice(0, 3));
              } catch { toast.error("ছবি পড়া যায়নি"); }
              e.target.value = "";
            }}
            className="max-w-full text-xs"
          />
          {images.length > 0 && (
            <div className="flex gap-2 mt-2">
              {images.map((src, k) => (
                <button key={k} type="button" onClick={() => setImages((p) => p.filter((_, i) => i !== k))} title="সরান">
                  <img src={src} alt="" className="w-16 h-16 object-cover rounded-md border border-border" />
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          onClick={handleSubmit}
          disabled={submitting || rating === 0}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50"
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          Submit Review
        </button>
      </div>
      )}

      {/* Reviews List */}
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-card p-4 rounded-lg border border-border animate-pulse">
              <div className="h-4 bg-muted rounded w-1/4 mb-2" />
              <div className="h-3 bg-muted rounded w-3/4" />
            </div>
          ))}
        </div>
      ) : reviews.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-6">No reviews yet. Be the first to review!</p>
      ) : (
        <div className="space-y-3">
          {reviews.map((review) => (
            <div key={review.id} className="bg-card p-4 rounded-lg border border-border">
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="font-medium text-sm text-foreground">{review.user_name}</span>
                  <div className="flex shrink-0">
                    {Array.from({ length: 5 }).map((_, j) => (
                      <Star key={j} className={`w-3 h-3 ${j < review.rating ? "fill-accent text-accent" : "text-border"}`} />
                    ))}
                  </div>
                  {review.user_id && verifiedReviewers?.has(review.user_id) && (
                    <span className="flex shrink-0 items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-semibold text-success">
                      <BadgeCheck className="h-3 w-3" /> Verified Purchase
                    </span>
                  )}
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {new Date(review.created_at).toLocaleDateString("bn-BD")}
                </span>
              </div>
              {review.comment && <p className="text-sm text-muted-foreground">{review.comment}</p>}
              {(review as any).images?.length > 0 && (
                <div className="flex gap-2 mt-2 flex-wrap">
                  {(review as any).images.map((src: string, k: number) => (
                    <a key={k} href={src} target="_blank" rel="noreferrer">
                      <img src={src} alt="রিভিউ ছবি" className="w-20 h-20 object-cover rounded-md border border-border" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
