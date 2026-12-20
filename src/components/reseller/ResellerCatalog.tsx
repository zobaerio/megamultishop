import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Heart, Loader2, Search, Share2, ImageDown, FileText, Store } from "lucide-react";
import {
  fetchPricingRules, resolvePricingRule, pricingBounds, validateCustomPrice,
  type ResellerPricingRule,
} from "@/lib/resellerProgram";
import { suggestedOwnPrice } from "@/lib/resellerOwnPrice";

/**
 * Reseller programme phase 4 + Unit C flexible pricing: the shop catalog
 * for resellers. Every product shows the base price (authenticated
 * reseller view), min/max/suggested from reseller_pricing_rules (lib
 * resolver mirrors the DB trigger: product > category > global; default
 * min = shop sell price), a custom-price input with live estimated
 * profit, and client validation mirroring the server trigger.
 * Resellers can favorite products, copy their referral link, and grab
 * the image / description for posting.
 */

type CatalogProduct = {
  id: string;
  name: string;
  slug: string;
  price: number;
  discount_price: number | null;
  stock: number;
  images: string[] | null;
  category: string;
};

const PAGE_SIZE = 60;
const floorOf = (p: CatalogProduct) => Number(p.discount_price ?? p.price);
const fmt = (n: number) => `৳${Math.round(n).toLocaleString()}`;

export default function ResellerCatalog({ userId, username }: { userId: string; username?: string | null }) {
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [query, setQuery] = useState("");
  const [favOnly, setFavOnly] = useState(false);
  const [prices, setPrices] = useState<Map<string, number>>(new Map());
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [rules, setRules] = useState<ResellerPricingRule[]>([]);

  const refCode = username || userId.slice(0, 8);

  useEffect(() => {
    fetchPricingRules().then(setRules).catch(() => setRules([]));
  }, []);

  const boundsOf = (p: CatalogProduct) =>
    pricingBounds(resolvePricingRule(rules, p.id, p.category), floorOf(p));

  const loadMine = useCallback(async () => {
    const [{ data: priceRows }, { data: favRows }] = await Promise.all([
      (supabase as any).from("reseller_prices").select("product_id, custom_price").eq("reseller_id", userId),
      (supabase as any).from("reseller_favorites").select("product_id").eq("reseller_id", userId),
    ]);
    setPrices(new Map((priceRows || []).map((r: any) => [r.product_id, Number(r.custom_price)])));
    setFavorites(new Set((favRows || []).map((r: any) => r.product_id)));
  }, [userId]);

  const loadProducts = useCallback(
    async (page: number, reset: boolean) => {
      if (reset) setLoading(true);
      else setLoadingMore(true);
      let q = (supabase.from("products") as any)
        .select("id, name, slug, price, discount_price, stock, images, category")
        .order("created_at", { ascending: false })
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
      if (query.trim()) q = q.ilike("name", `%${query.trim()}%`);
      const { data } = await q;
      const rows = (data as CatalogProduct[]) || [];
      setHasMore(rows.length === PAGE_SIZE);
      setProducts((prev) => (reset ? rows : [...prev, ...rows]));
      setLoading(false);
      setLoadingMore(false);
    },
    [query]
  );

  useEffect(() => {
    loadMine();
  }, [loadMine]);

  useEffect(() => {
    const t = setTimeout(() => loadProducts(0, true), query ? 350 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const visible = favOnly ? products.filter((p) => favorites.has(p.id)) : products;

  const savePrice = async (p: CatalogProduct) => {
    const bounds = boundsOf(p);
    const fallback = bounds.suggested > floorOf(p) ? bounds.suggested : suggestedOwnPrice(floorOf(p));
    const value = drafts[p.id] ? Number(drafts[p.id]) : fallback;
    if (!value || isNaN(value)) return toast.error("সঠিক দাম লিখুন");
    const check = validateCustomPrice(boundsOf(p), value);
    if (!check.ok) return toast.error(check.error);
    setSavingId(p.id);
    const { error } = await (supabase as any).from("reseller_prices").upsert(
      { reseller_id: userId, product_id: p.id, custom_price: value },
      { onConflict: "reseller_id,product_id" }
    );
    setSavingId(null);
    if (error) return toast.error(error.message);
    setPrices((m) => new Map(m).set(p.id, value));
    toast.success(`✅ প্রোডাক্টটি আপনার দোকানে যোগ হয়েছে! আপনার দাম ${fmt(value)}, বিক্রি হলে লাভ ${fmt(value - floorOf(p))}`);
  };

  const resetPrice = async (p: CatalogProduct) => {
    setSavingId(p.id);
    const { error } = await (supabase as any).from("reseller_prices")
      .delete()
      .eq("reseller_id", userId)
      .eq("product_id", p.id);
    setSavingId(null);
    if (error) return toast.error(error.message);
    setPrices((m) => {
      const n = new Map(m);
      n.delete(p.id);
      return n;
    });
    setDrafts((d) => ({ ...d, [p.id]: "" }));
    toast.success("প্রোডাক্টটি আপনার দোকান থেকে সরানো হয়েছে");
  };

  const applySuggestedToPage = async () => {
    const targets = visible.filter((p) => !prices.has(p.id));
    if (targets.length === 0) return toast.info("এই পেজের সবগুলোতেই ইতিমধ্যে আপনার দাম আছে");
    const rows = targets.map((p) => ({ reseller_id: userId, product_id: p.id, custom_price: boundsOf(p).suggested > floorOf(p) ? boundsOf(p).suggested : suggestedOwnPrice(floorOf(p)) }));
    const { error } = await (supabase as any).from("reseller_prices").upsert(rows, {
      onConflict: "reseller_id,product_id",
    });
    if (error) return toast.error(error.message);
    setPrices((m) => {
      const n = new Map(m);
      targets.forEach((p) => n.set(p.id, boundsOf(p).suggested > floorOf(p) ? boundsOf(p).suggested : suggestedOwnPrice(floorOf(p))));
      return n;
    });
    toast.success(`✅ ${targets.length}টি প্রোডাক্ট আপনার দোকানে যোগ হয়েছে`);
  };

  const toggleFav = async (p: CatalogProduct) => {
    const isFav = favorites.has(p.id);
    setFavorites((s) => {
      const n = new Set(s);
      if (isFav) n.delete(p.id);
      else n.add(p.id);
      return n;
    });
    const { error } = isFav
      ? await (supabase as any).from("reseller_favorites").delete().eq("reseller_id", userId).eq("product_id", p.id)
      : await (supabase as any).from("reseller_favorites").insert({ reseller_id: userId, product_id: p.id });
    if (error) {
      toast.error(error.message);
      loadMine();
    }
  };

  const shareProduct = (p: CatalogProduct) => {
    const link = `${window.location.origin}/product/${p.slug}?ref=${refCode}`;
    navigator.clipboard.writeText(link);
    toast.success("আপনার রেফারেল লিংক কপি হয়েছে!");
  };

  const downloadImage = (p: CatalogProduct) => {
    const url = p.images?.[0];
    if (!url) return;
    const ext = url.split(/[?#]/)[0].match(/\.(jpe?g|png|webp|gif|avif)$/i)?.[1]?.toLowerCase() ?? "jpg";
    const filename = `${p.slug || "product"}.${ext === "jpeg" ? "jpg" : ext}`;
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
    const a = document.createElement("a");
    a.href = `${supabaseUrl}/functions/v1/download-image?url=${encodeURIComponent(url)}&name=${encodeURIComponent(filename)}`;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast.success("ছবি ডাউনলোড হচ্ছে...");
  };

  const copyDescription = async (p: CatalogProduct) => {
    const { data } = await (supabase.from("products") as any)
      .select("description")
      .eq("id", p.id)
      .maybeSingle();
    const text = (data as any)?.description || p.name;
    navigator.clipboard.writeText(text);
    toast.success("বিবরণ কপি হয়েছে — পোস্টে ব্যবহার করুন");
  };

  return (
    <div className="bg-card rounded-lg border border-border p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display font-bold text-foreground">
          <Store className="h-5 w-5 text-primary" /> প্রোডাক্ট বেছে নিন
          <span className="text-xs font-normal text-muted-foreground">— পছন্দের প্রোডাক্টে শুধু একবার চাপ দিন, আপনার দোকানে যোগ হয়ে যাবে</span>
        </h2>
        <button
          onClick={applySuggestedToPage}
          className="rounded-lg bg-muted px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted/70"
        >
          এই পেজের সব প্রোডাক্ট আমার দোকানে যোগ করুন
        </button>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[min(200px,100%)] flex-1">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="প্রোডাক্ট খুঁজুন..."
            className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm text-foreground"
          />
        </div>
        <button
          onClick={() => setFavOnly((v) => !v)}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${
            favOnly ? "bg-destructive/15 text-destructive" : "bg-muted text-foreground"
          }`}
        >
          <Heart className={`h-3.5 w-3.5 ${favOnly ? "fill-current" : ""}`} /> শুধু ফেভারিট
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : visible.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {favOnly ? "কোনো ফেভারিট প্রোডাক্ট নেই — হার্ট চাপ দিয়ে যোগ করুন" : "কোনো প্রোডাক্ট পাওয়া যায়নি"}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {visible.map((p) => {
            const floor = floorOf(p);
            const bounds = boundsOf(p);
            const suggested = bounds.suggested > floor ? bounds.suggested : suggestedOwnPrice(floor);
            const custom = prices.get(p.id);
            const draft = drafts[p.id] ?? (custom ? String(custom) : "");
            const draftNum = Number(draft);
            const draftProfit = draft && !isNaN(draftNum) ? draftNum - floor : null;
            return (
              <div key={p.id} className="flex gap-3 rounded-lg border border-border bg-muted/40 p-3">
                <img
                  src={p.images?.[0] || "/placeholder.svg"}
                  alt={p.name}
                  loading="lazy"
                  className="h-20 w-20 shrink-0 rounded object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="line-clamp-2 text-sm font-medium text-foreground">{p.name}</p>
                    <button onClick={() => toggleFav(p)} className="shrink-0 p-0.5" aria-label="ফেভারিট">
                      <Heart
                        className={`h-4 w-4 ${favorites.has(p.id) ? "fill-destructive text-destructive" : "text-muted-foreground"}`}
                      />
                    </button>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    আমাদের দাম <b className="text-foreground">{fmt(floor)}</b>
                    {" "}• আপনি বিক্রি করবেন <b className="text-foreground">{fmt(suggested)}</b>
                    {" "}• <b className="text-emerald-600">আপনার লাভ {fmt(suggested - floor)}</b>
                    {bounds.max !== null && <> (সর্বোচ্চ {fmt(bounds.max)} পর্যন্ত দাম রাখতে পারবেন)</>}
                    {!bounds.allowFlexible && <span className="font-semibold text-orange-600"> • এই প্রোডাক্টের দাম নির্দিষ্ট</span>}
                    {p.stock <= 0 && <span className="font-semibold text-destructive"> • স্টক নেই</span>}
                  </p>
                  {custom && (
                    <p className="mt-0.5 text-[11px] font-semibold text-success">
                      ✓ আপনার দোকানে আছে — আপনার দাম {fmt(custom)}, বিক্রি হলে লাভ {fmt(custom - floor)}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground">আপনার দাম (৳):</span>
                    <input
                      type="number"
                      value={draft}
                      onChange={(e) => setDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                      placeholder={String(suggested)}
                      className="w-24 rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground"
                    />
                    <button
                      disabled={savingId === p.id}
                      onClick={() => savePrice(p)}
                      className="rounded-lg bg-[#ff5722] px-3.5 py-2 text-[13px] font-bold text-white shadow-sm transition active:scale-95 disabled:opacity-50"
                    >
                      {savingId === p.id ? "যোগ হচ্ছে…" : custom ? "দাম বদলান" : "+ আমার দোকানে যোগ করুন"}
                    </button>
                    {custom && (
                      <button
                        disabled={savingId === p.id}
                        onClick={() => resetPrice(p)}
                        className="rounded-md bg-muted px-2 py-1.5 text-xs font-medium text-muted-foreground disabled:opacity-50"
                      >
                        সরিয়ে ফেলুন
                      </button>
                    )}
                    {draftProfit !== null && draftNum !== custom && (() => {
                      const check = validateCustomPrice(bounds, draftNum);
                      return (
                        <span className={`text-[11px] font-medium ${check.ok ? "text-success" : "text-destructive"}`}>
                          {check.ok ? `বিক্রি হলে আপনার লাভ ${fmt(draftProfit)}` : check.error}
                        </span>
                      );
                    })()}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button onClick={() => shareProduct(p)} className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-[11px] font-medium text-foreground">
                      <Share2 className="h-3 w-3" /> আমার লিংক কপি করুন
                    </button>
                    {p.images?.[0] && (
                      <button onClick={() => downloadImage(p)} className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-[11px] font-medium text-foreground">
                        <ImageDown className="h-3 w-3" /> ছবি ডাউনলোড
                      </button>
                    )}
                    <button onClick={() => copyDescription(p)} className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-[11px] font-medium text-foreground">
                      <FileText className="h-3 w-3" /> বিবরণ কপি
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {hasMore && !favOnly && (
        <button
          disabled={loadingMore}
          onClick={() => loadProducts(products.length / PAGE_SIZE, false)}
          className="mt-4 w-full rounded-lg bg-muted py-2.5 text-sm font-semibold text-foreground disabled:opacity-50"
        >
          {loadingMore ? "লোড হচ্ছে..." : "আরও প্রোডাক্ট দেখুন"}
        </button>
      )}
    </div>
  );
}
