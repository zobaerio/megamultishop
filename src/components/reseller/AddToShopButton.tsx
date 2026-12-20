import { useState } from "react";
import { Plus, Check, X, Store, Copy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

/** "+" button for resellers: add a catalogue product to their own shop
 *  at their own price (reseller_prices → storefront /reseller/<username>). */
export default function AddToShopButton({ product, compact }: {
  product: { id: string; name: string; slug: string; price: number; discountPrice?: number | null };
  compact?: boolean;
}) {
  const { user, isReseller } = useAuth();
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState(false);
  const [saving, setSaving] = useState(false);
  const floor = product.discountPrice ?? product.price;
  const [price, setPrice] = useState(String(Math.round(floor * 1.2 / 10) * 10));
  if (!user || !isReseller) return null;

  const save = async () => {
    const value = Number(price);
    if (!value || value < floor) return toast.error(`দাম কমপক্ষে ৳${floor.toLocaleString()} হতে হবে`);
    setSaving(true);
    const { error } = await (supabase as any).from("reseller_prices").upsert(
      { reseller_id: user.id, product_id: product.id, custom_price: value },
      { onConflict: "reseller_id,product_id" });
    setSaving(false);
    if (error) return toast.error(error.message);
    setAdded(true);
    const { data: shop } = await (supabase as any).from("reseller_shops")
      .select("username,shop_name").eq("user_id", user.id).maybeSingle();
    const shopSlug = shop?.username || (shop?.shop_name || "").trim().toLowerCase().replace(/[^a-z0-9\u0980-\u09FF]+/g, "-").replace(/^-+|-+$/g, "");
    const link = shopSlug
      ? `${window.location.origin}/product/${product.slug}?shop=${encodeURIComponent(shopSlug)}`
      : `${window.location.origin}/reseller-program`;
    toast.success(`আপনার শপে যোগ হয়েছে! লাভ ৳${(value - floor).toLocaleString()}`, {
      duration: 12000,
      action: { label: "লিংক কপি", onClick: () => { navigator.clipboard.writeText(link); toast.success("শপের প্রোডাক্ট লিংক কপি হয়েছে"); } },
    });
    setOpen(false);
  };

  return (
    <>
      <button type="button" title="আমার শপে যোগ করুন" aria-label="আমার শপে যোগ করুন"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(true); }}
        className={compact
          ? "absolute right-1.5 bottom-1.5 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-[#FF5722] text-white shadow-md"
          : "absolute right-2 bottom-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[#FF5722] text-white shadow-md hover:scale-110 transition-transform"}>
        {added ? <Check className="h-4 w-4" /> : <Plus className="h-5 w-5" />}
      </button>
      {open && (
        <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/50 p-3"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(false); }}>
          <div className="w-full max-w-sm rounded-2xl bg-card p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-start justify-between gap-2">
              <h3 className="flex items-center gap-2 font-bold"><Store className="h-5 w-5 text-[#FF5722]" /> আমার শপে যোগ করুন</h3>
              <button onClick={() => setOpen(false)} aria-label="বন্ধ করুন"><X className="h-5 w-5" /></button>
            </div>
            <p className="line-clamp-2 text-sm font-medium">{product.name}</p>
            <p className="mt-1 text-xs text-muted-foreground">শপের দাম ৳{floor.toLocaleString()} — এর উপরে যা বসাবেন, পুরোটাই আপনার লাভ।</p>
            <label className="mt-4 block text-sm font-semibold">আপনার বিক্রির দাম (৳)</label>
            <input type="number" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-lg font-bold" />
            <p className="mt-1 text-sm text-green-600 font-semibold">
              আনুমানিক লাভ: ৳{Math.max(0, Number(price || 0) - floor).toLocaleString()}
            </p>
            <button onClick={save} disabled={saving}
              className="mt-4 w-full rounded-lg bg-[#FF5722] py-3 font-bold text-white disabled:opacity-50">
              {saving ? "যোগ হচ্ছে…" : "শপে যোগ করুন"}
            </button>
            <p className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground">
              <Copy className="h-3 w-3" /> যোগ হলে আপনার শপের লিংক কপি করে শেয়ার করতে পারবেন।
            </p>
          </div>
        </div>
      )}
    </>
  );
}
