import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Megaphone, Link2, Copy, Share2, Ticket, ShoppingCart, TrendingUp, Loader2 } from "lucide-react";

/**
 * Reseller programme phase 9: marketing tools.
 *
 * - Referral performance: the reseller's SHOP link (homepage + ref code,
 *   captured into localStorage by Index.tsx) with copy/share tools, plus
 *   the only two referral numbers that are actually tracked — referral
 *   ORDER count (orders.referral_code) and referral EARNINGS
 *   (reseller_commissions). Referral link CLICKS are not recorded
 *   anywhere in this system (external_clicks tracks outbound marketplace
 *   "buy" clicks, not referral visits), so no click figure is shown —
 *   inventing one would be fake data.
 * - Reseller coupons: created/managed only through the phase-9 RPCs
 *   (create_reseller_coupon / set_reseller_coupon_active /
 *   get_my_reseller_coupons). The discount is funded from the reseller's
 *   own commission — the UI says so plainly next to the form.
 * - Product share helpers: the reseller's favorites (phase 4), falling
 *   back to the newest in-stock products, each with WhatsApp/Facebook
 *   share links carrying their referral code.
 */

type MyCoupon = {
  id: string;
  code: string;
  discount_type: string;
  value: number;
  min_order: number;
  is_active: boolean;
  expires_at: string | null;
  max_uses: number | null;
  used_count: number;
  created_at: string;
};

type ShareProduct = {
  id: string;
  name: string;
  slug: string;
  price: number;
  discount_price: number | null;
  images: string[] | null;
};

const fmt = (n: number) => `৳${Math.round(n).toLocaleString()}`;
const DEFAULT_CAP = 10;

export default function ResellerMarketing({ userId, username }: { userId: string; username?: string | null }) {
  const refCode = username || userId.slice(0, 8);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const shopLink = `${origin}/?ref=${refCode}`;

  const [refOrders, setRefOrders] = useState<number | null>(null);
  const [refEarnings, setRefEarnings] = useState<number | null>(null);

  const [cap, setCap] = useState(DEFAULT_CAP);
  const [coupons, setCoupons] = useState<MyCoupon[]>([]);
  const [couponsLoading, setCouponsLoading] = useState(true);
  const [form, setForm] = useState({ code: "", percent: "", maxUses: "", expires: "" });
  const [creating, setCreating] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [shareProducts, setShareProducts] = useState<ShareProduct[]>([]);
  const [shareSource, setShareSource] = useState<"favorites" | "latest">("latest");

  const copy = (text: string, msg: string) => {
    navigator.clipboard.writeText(text);
    toast.success(msg);
  };

  // ---- Referral stats: real rows only (orders + commissions) ----
  useEffect(() => {
    (async () => {
      const [{ count }, { data: comms }] = await Promise.all([
        (supabase as any)
          .from("orders")
          .select("id", { count: "exact", head: true })
          .eq("referral_code", refCode),
        supabase.from("reseller_commissions").select("commission_amount").eq("reseller_id", userId),
      ]);
      setRefOrders(count ?? 0);
      setRefEarnings((comms || []).reduce((s: number, c: any) => s + Number(c.commission_amount), 0));
    })();
  }, [refCode, userId]);

  // ---- Coupons ----
  const loadCoupons = useCallback(async () => {
    setCouponsLoading(true);
    const { data, error } = await (supabase as any).rpc("get_my_reseller_coupons");
    if (!error && data) setCoupons(data as MyCoupon[]);
    setCouponsLoading(false);
  }, []);

  useEffect(() => {
    loadCoupons();
    (async () => {
      // Admin-configured percent cap (site_settings, phase 8 table) —
      // display + instant feedback only; create_reseller_coupon enforces.
      const { data } = await (supabase as any)
        .from("site_settings")
        .select("value")
        .eq("key", "reseller_coupon_max_percent")
        .maybeSingle();
      const v = Number((data as any)?.value);
      if (v > 0) setCap(v);
    })();
  }, [loadCoupons]);

  const createCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = form.code.trim().toUpperCase();
    const percent = Number(form.percent);
    if (!code) return toast.error("কুপন কোড দিন");
    if (!percent || percent <= 0) return toast.error("সঠিক ছাড়ের শতাংশ দিন");
    if (percent > cap) return toast.error(`সর্বোচ্চ ${cap} শতাংশ ছাড় দেওয়া যায়`);
    const maxUses = form.maxUses.trim() ? Number(form.maxUses) : null;
    if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses <= 0))
      return toast.error("ব্যবহারের সীমা সঠিক সংখ্যায় দিন");
    setCreating(true);
    const { error } = await (supabase as any).rpc("create_reseller_coupon", {
      p_code: code,
      p_discount_percent: percent,
      p_max_uses: maxUses,
      p_expires_at: form.expires ? new Date(`${form.expires}T23:59:59`).toISOString() : null,
    });
    setCreating(false);
    if (error) return toast.error(error.message);
    toast.success(`কুপন তৈরি হয়েছে: ${code}`);
    setForm({ code: "", percent: "", maxUses: "", expires: "" });
    loadCoupons();
  };

  const toggleCoupon = async (c: MyCoupon) => {
    setTogglingId(c.id);
    const { error } = await (supabase as any).rpc("set_reseller_coupon_active", {
      p_coupon_id: c.id,
      p_active: !c.is_active,
    });
    setTogglingId(null);
    if (error) return toast.error(error.message);
    setCoupons((list) => list.map((x) => (x.id === c.id ? { ...x, is_active: !x.is_active } : x)));
  };

  // ---- Share products: favorites first, else newest in-stock ----
  useEffect(() => {
    (async () => {
      const cols = "id, name, slug, price, discount_price, images";
      const { data: favRows } = await (supabase as any)
        .from("reseller_favorites")
        .select("product_id")
        .eq("reseller_id", userId);
      const favIds = (favRows || []).map((r: any) => r.product_id);
      if (favIds.length > 0) {
        const { data } = await (supabase as any).from("products").select(cols).in("id", favIds).limit(6);
        if (data && data.length > 0) {
          setShareProducts(data as ShareProduct[]);
          setShareSource("favorites");
          return;
        }
      }
      const { data } = await (supabase as any)
        .from("products")
        .select(cols)
        .gt("stock", 0)
        .order("created_at", { ascending: false })
        .limit(6);
      setShareProducts((data as ShareProduct[]) || []);
      setShareSource("latest");
    })();
  }, [userId]);

  const productLink = (p: ShareProduct) => `${origin}/product/${p.slug}?ref=${refCode}`;
  const inputCls =
    "rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

  return (
    <div className="min-w-0 max-w-full bg-card rounded-lg border border-border p-4 sm:p-5">
      <h2 className="font-display font-bold text-foreground mb-1 flex items-center gap-2">
        <Megaphone className="w-5 h-5 text-primary" /> মার্কেটিং টুলস
      </h2>
      <p className="text-xs text-muted-foreground mb-5">
        রেফারেল লিংক শেয়ার করুন, নিজের কুপন বানান, আর টপ প্রোডাক্টগুলো এক ক্লিকে শেয়ার করুন।
      </p>

      {/* ---------- Referral performance ---------- */}
      <div className="rounded-lg bg-muted/40 border border-border p-4 mb-6">
        <h3 className="font-semibold text-foreground text-sm mb-3 flex items-center gap-2">
          <Link2 className="w-4 h-4 text-primary" /> আপনার শপ রেফারেল লিংক
        </h3>
        <div className="flex flex-wrap gap-2">
          <input value={shopLink} readOnly className={`${inputCls} min-w-0 flex-1 basis-40 bg-muted`} />
          <button
            onClick={() => copy(shopLink, "শপ রেফারেল লিংক কপি হয়েছে!")}
            className="flex items-center gap-1 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium"
          >
            <Copy className="w-4 h-4" /> কপি
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`Mega Multi Shop এ শপিং করুন! আমার লিংক দিয়ে অর্ডার করুন: ${shopLink}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-green-600 text-white text-sm font-medium hover:bg-green-700 transition-colors"
          >
            <Share2 className="w-4 h-4" /> WhatsApp
          </a>
          <a
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shopLink)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            <Share2 className="w-4 h-4" /> Facebook
          </a>
          <a
            href={`fb-messenger://share/?link=${encodeURIComponent(shopLink)}`}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-r from-sky-500 to-violet-500 text-white text-sm font-medium hover:opacity-90 transition-opacity"
          >
            <Share2 className="w-4 h-4" /> Messenger
          </a>
        </div>
        <div className="grid grid-cols-2 gap-3 mt-4">
          <div className="rounded-lg bg-card border border-border p-3 text-center">
            <ShoppingCart className="w-5 h-5 text-primary mx-auto mb-1" />
            <p className="text-xl font-bold text-foreground">{refOrders === null ? "…" : refOrders}</p>
            <p className="text-xs text-muted-foreground">রেফারেল অর্ডার</p>
          </div>
          <div className="rounded-lg bg-card border border-border p-3 text-center">
            <TrendingUp className="w-5 h-5 text-success mx-auto mb-1" />
            <p className="text-xl font-bold text-foreground">{refEarnings === null ? "…" : fmt(refEarnings)}</p>
            <p className="text-xs text-muted-foreground">রেফারেল আয় (কমিশন)</p>
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground mt-3">
          লিংকের ক্লিক ও রূপান্তরের হিসাব Leaderboard বিভাগের রেফারেল অ্যানালিটিক্সে দেখা যাবে।
        </p>
      </div>

      {/* ---------- Reseller coupons ---------- */}
      <div className="rounded-lg bg-muted/40 border border-border p-4 mb-6">
        <h3 className="font-semibold text-foreground text-sm mb-1 flex items-center gap-2">
          <Ticket className="w-4 h-4 text-primary" /> আমার কুপন
        </h3>
        <p className="text-xs text-muted-foreground mb-3">
          কাস্টমার আপনার কুপন ব্যবহার করলে ছাড়ের টাকা <strong className="text-foreground">আপনার কমিশন থেকে</strong> কাটা
          হবে — দোকানের নয়। সর্বোচ্চ {cap} শতাংশ পর্যন্ত ছাড় দিতে পারবেন। কুপনটি কাজ করবে যখন কাস্টমার আপনার
          রেফারেল লিংক দিয়ে এসে অর্ডারে কোডটি ব্যবহার করবে।
        </p>
        <form onSubmit={createCoupon} className="flex flex-wrap gap-2 mb-4">
          <input
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
            placeholder="কোড (যেমন: ZOBAER10)"
            maxLength={30}
            className={`${inputCls} min-w-0 flex-1 basis-36 uppercase`}
          />
          <input
            type="number"
            value={form.percent}
            onChange={(e) => setForm({ ...form, percent: e.target.value })}
            placeholder={`ছাড় % (সর্বোচ্চ ${cap})`}
            min={1}
            max={cap}
            className={`${inputCls} w-32`}
          />
          <input
            type="number"
            value={form.maxUses}
            onChange={(e) => setForm({ ...form, maxUses: e.target.value })}
            placeholder="সর্বোচ্চ ব্যবহার (ঐচ্ছিক)"
            min={1}
            className={`${inputCls} w-40`}
          />
          <input
            type="date"
            value={form.expires}
            onChange={(e) => setForm({ ...form, expires: e.target.value })}
            title="মেয়াদ (ঐচ্ছিক)"
            className={`${inputCls} w-40`}
          />
          <button
            type="submit"
            disabled={creating}
            className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold disabled:opacity-50"
          >
            {creating ? "তৈরি হচ্ছে…" : "কুপন তৈরি করুন"}
          </button>
        </form>

        {couponsLoading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
          </div>
        ) : coupons.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">এখনো কোনো কুপন বানাননি</p>
        ) : (
          <div className="space-y-2">
            {coupons.map((c) => {
              const expired = c.expires_at ? new Date(c.expires_at) < new Date() : false;
              return (
                <div key={c.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-card border border-border p-3">
                  <div className="min-w-0 flex-1 basis-36">
                    <p className="break-all font-bold text-foreground text-sm">{c.code}</p>
                    <p className="text-xs text-muted-foreground">
                      {Number(c.value)}% ছাড় · ব্যবহার: {c.used_count}
                      {c.max_uses ? ` / ${c.max_uses}` : " (সীমাহীন)"}
                      {c.expires_at && ` · মেয়াদ ${new Date(c.expires_at).toLocaleDateString("bn-BD")}`}
                      {expired && <span className="text-destructive font-medium"> · মেয়াদ শেষ</span>}
                    </p>
                  </div>
                  <button
                    onClick={() => copy(c.code, "কুপন কোড কপি হয়েছে!")}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-muted text-foreground text-xs font-medium"
                  >
                    <Copy className="w-3.5 h-3.5" /> কপি
                  </button>
                  <button
                    onClick={() => toggleCoupon(c)}
                    disabled={togglingId === c.id}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold disabled:opacity-50 ${
                      c.is_active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {c.is_active ? "চালু" : "বন্ধ"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ---------- Product share helpers ---------- */}
      <div>
        <h3 className="font-semibold text-foreground text-sm mb-1 flex items-center gap-2">
          <Share2 className="w-4 h-4 text-primary" /> প্রোডাক্ট শেয়ার করুন
        </h3>
        <p className="text-xs text-muted-foreground mb-3">
          {shareSource === "favorites"
            ? "আপনার ফেভারিট প্রোডাক্টগুলো — প্রতিটি লিংকে আপনার রেফারেল কোড আছে।"
            : "সর্বশেষ স্টকে থাকা প্রোডাক্টগুলো — প্রতিটি লিংকে আপনার রেফারেল কোড আছে। ক্যাটালগে হার্ট চাপ দিয়ে ফেভারিট যোগ করলে সেগুলো এখানে আসবে।"}
        </p>
        {shareProducts.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">শেয়ার করার মতো প্রোডাক্ট পাওয়া যায়নি</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {shareProducts.map((p) => {
              const link = productLink(p);
              const price = Number(p.discount_price ?? p.price);
              return (
                <div key={p.id} className="flex gap-3 rounded-lg border border-border bg-muted/40 p-3">
                  <img
                    src={p.images?.[0] || "/placeholder.svg"}
                    alt={p.name}
                    loading="lazy"
                    className="h-14 w-14 shrink-0 rounded object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-medium text-foreground">{p.name}</p>
                    <p className="text-xs text-success font-semibold mt-0.5">{fmt(price)}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(`${p.name}\nদাম: ${fmt(price)}\nএখানে দেখুন: ${link}`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 rounded-md bg-green-600 px-2 py-1 text-[11px] font-medium text-white"
                      >
                        <Share2 className="h-3 w-3" /> WhatsApp
                      </a>
                      <a
                        href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 rounded-md bg-blue-600 px-2 py-1 text-[11px] font-medium text-white"
                      >
                        <Share2 className="h-3 w-3" /> Facebook
                      </a>
                      <a
                        href={`fb-messenger://share/?link=${encodeURIComponent(link)}`}
                        className="flex items-center gap-1 rounded-md bg-gradient-to-r from-sky-500 to-violet-500 px-2 py-1 text-[11px] font-medium text-white"
                      >
                        <Share2 className="h-3 w-3" /> Messenger
                      </a>
                      <button
                        onClick={() => copy(link, "আপনার রেফারেল লিংক কপি হয়েছে!")}
                        className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-[11px] font-medium text-foreground"
                      >
                        <Copy className="h-3 w-3" /> লিংক কপি
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
