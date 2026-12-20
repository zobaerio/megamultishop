import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";

type Coupon = {
  id: string; code: string; discount_type: "fixed" | "percent" | "bogo" | "free_shipping"; value: number;
  min_order: number; is_active: boolean; expires_at: string | null;
  // P9: reseller-created coupons carry an owner + usage counters.
  // Admin coupons have reseller_id = null and render exactly as before.
  reseller_id: string | null;
  used_count: number | null;
  max_uses: number | null;
  // Step 11: BOGO rule fields (null for other types / pre-migration).
  buy_quantity: number | null;
  get_quantity: number | null;
  bogo_discount_percent: number | null;
  applies_to: string | null;
  applies_ref: string | null;
};

const db = supabase as any;

export default function CouponsTab() {
  const [list, setList] = useState<Coupon[]>([]);
  const [owners, setOwners] = useState<Map<string, string>>(new Map());
  const [code, setCode] = useState("");
  const [type, setType] = useState<"fixed" | "percent" | "bogo" | "free_shipping">("fixed");
  const [value, setValue] = useState("");
  const [minOrder, setMinOrder] = useState("");
  const [expires, setExpires] = useState("");
  // Step 11 BOGO fields.
  const [buyQty, setBuyQty] = useState("1");
  const [getQty, setGetQty] = useState("1");
  const [bogoPercent, setBogoPercent] = useState("100");
  const [appliesTo, setAppliesTo] = useState<"all" | "product" | "category">("all");
  const [appliesRef, setAppliesRef] = useState("");

  const load = async () => {
    const { data } = await db.from("coupons").select("*").order("created_at", { ascending: false });
    const coupons = (data || []) as Coupon[];
    setList(coupons);
    // Resolve reseller-coupon owners to a shop/name label (profiles
    // first, registration as fallback, short id last).
    const ids = Array.from(new Set(coupons.map((c) => c.reseller_id).filter(Boolean))) as string[];
    if (ids.length > 0) {
      const [{ data: profs }, { data: regs }] = await Promise.all([
        db.from("profiles").select("user_id, shop_name, full_name").in("user_id", ids),
        db.from("reseller_registrations").select("user_id, shop_name, full_name").in("user_id", ids),
      ]);
      const m = new Map<string, string>();
      (regs || []).forEach((r: any) => m.set(r.user_id, r.shop_name || r.full_name || ""));
      (profs || []).forEach((p: any) => { if (p.shop_name || p.full_name) m.set(p.user_id, p.shop_name || p.full_name); });
      ids.forEach((id) => { if (!m.get(id)) m.set(id, id.slice(0, 8)); });
      setOwners(m);
    }
  };
  useEffect(() => { load(); }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = Number(value);
    if (!code.trim()) return toast.error("কুপন কোড দিন");
    if (type === "percent" || type === "fixed") {
      if (!(v > 0)) return toast.error("ছাড়ের পরিমাণ দিন");
      if (type === "percent" && v > 100) return toast.error("শতাংশ ১০০-এর বেশি হতে পারবে না");
    }
    if (type === "bogo") {
      if (!(Number(buyQty) >= 1) || !(Number(getQty) >= 1)) return toast.error("Buy ও Get পরিমাণ ঠিকমতো দিন");
      const pct = Number(bogoPercent);
      if (!(pct > 0) || pct > 100) return toast.error("ফ্রি পণ্যের ছাড় ১–১০০% হতে হবে");
      if (appliesTo !== "all" && !appliesRef.trim())
        return toast.error(appliesTo === "product" ? "প্রোডাক্টের ID দিন" : "ক্যাটাগরির slug দিন");
    }
    const base = {
      code: code.trim().toUpperCase(), discount_type: type,
      value: type === "fixed" || type === "percent" ? v : 0,
      min_order: Number(minOrder) || 0, expires_at: expires ? new Date(expires).toISOString() : null,
    };
    // Step 11 columns ride in the same insert; if the marketing
    // migration has not been applied yet, fixed/percent coupons fall
    // back to the base insert (with a warning) — bogo/free_shipping
    // genuinely cannot be created before the migration.
    const full = type === "bogo"
      ? {
          ...base,
          buy_quantity: Number(buyQty), get_quantity: Number(getQty),
          bogo_discount_percent: Number(bogoPercent),
          applies_to: appliesTo, applies_ref: appliesTo === "all" ? null : appliesRef.trim(),
        }
      : base;
    let { error } = await db.from("coupons").insert(full);
    if (error && (type === "fixed" || type === "percent")) {
      const retry = await db.from("coupons").insert(base);
      if (!retry.error) {
        toast.warning("কুপন তৈরি হয়েছে, তবে নতুন মার্কেটিং ফিল্ডগুলো সেভ হয়নি — মাইগ্রেশন বাকি আছে");
        error = null;
      } else {
        error = retry.error;
      }
    }
    if (error) return toast.error(error.message.includes("duplicate") ? "এই কোড আগেই আছে" : error.message);
    toast.success("কুপন তৈরি হয়েছে");
    setCode(""); setValue(""); setMinOrder(""); setExpires("");
    setBuyQty("1"); setGetQty("1"); setBogoPercent("100"); setAppliesTo("all"); setAppliesRef("");
    load();
  };

  const toggle = async (c: Coupon) => {
    await db.from("coupons").update({ is_active: !c.is_active }).eq("id", c.id);
    load();
  };
  const remove = async (c: Coupon) => {
    if (!confirm(`${c.code} মুছে ফেলবেন?`)) return;
    await db.from("coupons").delete().eq("id", c.id);
    load();
  };

  const input = "px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm";

  return (
    <div className="space-y-6">
      <form onSubmit={create} className="bg-card border border-border rounded-xl p-4 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-6">
        <input className={`${input} sm:col-span-2 uppercase`} placeholder="কোড (যেমন EID20)" value={code} onChange={(e) => setCode(e.target.value)} maxLength={30} />
        <select className={input} value={type} onChange={(e) => setType(e.target.value as any)}>
          <option value="fixed">৳ টাকা ছাড়</option>
          <option value="percent">% ছাড়</option>
          <option value="bogo">Buy X Get Y (BOGO)</option>
          <option value="free_shipping">ফ্রি ডেলিভারি</option>
        </select>
        {(type === "fixed" || type === "percent") && (
          <input className={input} type="number" placeholder="পরিমাণ" value={value} onChange={(e) => setValue(e.target.value)} />
        )}
        {type === "free_shipping" && (
          <span className="flex items-center text-xs text-muted-foreground">ডেলিভারি চার্জ পুরোটাই ছাড়</span>
        )}
        {type === "bogo" && (
          <>
            <input className={input} type="number" min="1" placeholder="Buy কয়টি" title="কয়টি কিনলে অফার প্রযোজ্য" value={buyQty} onChange={(e) => setBuyQty(e.target.value)} />
            <input className={input} type="number" min="1" placeholder="Get কয়টি" title="কয়টি ফ্রি/ছাড়ে পাবেন" value={getQty} onChange={(e) => setGetQty(e.target.value)} />
            <input className={input} type="number" min="1" max="100" placeholder="ফ্রি পণ্যে % ছাড়" title="ফ্রি পণ্যের দামে ছাড় (100 = পুরোপুরি ফ্রি)" value={bogoPercent} onChange={(e) => setBogoPercent(e.target.value)} />
            <select className={input} value={appliesTo} onChange={(e) => setAppliesTo(e.target.value as any)}>
              <option value="all">সব প্রোডাক্টে</option>
              <option value="product">নির্দিষ্ট প্রোডাক্টে</option>
              <option value="category">নির্দিষ্ট ক্যাটাগরিতে</option>
            </select>
            {appliesTo !== "all" && (
              <input className={input} placeholder={appliesTo === "product" ? "প্রোডাক্ট ID" : "ক্যাটাগরি slug"} value={appliesRef} onChange={(e) => setAppliesRef(e.target.value)} />
            )}
          </>
        )}
        <input className={input} type="number" placeholder="সর্বনিম্ন অর্ডার ৳" value={minOrder} onChange={(e) => setMinOrder(e.target.value)} />
        <input className={input} type="date" value={expires} onChange={(e) => setExpires(e.target.value)} title="মেয়াদ (ঐচ্ছিক)" />
        <button className="sm:col-span-6 py-2 rounded-lg bg-gradient-primary text-primary-foreground font-bold text-sm">কুপন তৈরি করুন</button>
      </form>

      <div className="space-y-2">
        {list.length === 0 && <p className="text-sm text-muted-foreground text-center py-8">এখনো কোনো কুপন নেই</p>}
        {list.map((c) => (
          <div key={c.id} className="flex items-center gap-3 bg-card border border-border rounded-lg p-3">
            <div className="flex-1 min-w-0">
              <p className="font-bold text-foreground flex flex-wrap items-center gap-2">
                {c.code}
                {c.reseller_id && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/10 text-primary">
                    রিসেলার কুপন · {owners.get(c.reseller_id) || c.reseller_id.slice(0, 8)}
                  </span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                {c.discount_type === "percent" && `${c.value}% ছাড়`}
                {c.discount_type === "fixed" && `৳${c.value} ছাড়`}
                {c.discount_type === "free_shipping" && "ফ্রি ডেলিভারি"}
                {c.discount_type === "bogo" &&
                  `Buy ${c.buy_quantity ?? 1} Get ${c.get_quantity ?? 1} · ফ্রি পণ্যে ${c.bogo_discount_percent ?? 100}% ছাড়` +
                  (c.applies_to === "product" ? " · একটি প্রোডাক্টে" : c.applies_to === "category" ? ` · ক্যাটাগরি: ${c.applies_ref}` : " · সব প্রোডাক্টে")}
                {c.min_order > 0 && ` · সর্বনিম্ন ৳${c.min_order}`}
                {c.expires_at && ` · মেয়াদ ${new Date(c.expires_at).toLocaleDateString("bn-BD")}`}
                {c.reseller_id && ` · ব্যবহার ${c.used_count ?? 0}${c.max_uses ? ` / ${c.max_uses}` : ""}`}
              </p>
            </div>
            <button onClick={() => toggle(c)} className={`px-3 py-1 rounded-full text-xs font-semibold ${c.is_active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
              {c.is_active ? "চালু" : "বন্ধ"}
            </button>
            <button onClick={() => remove(c)} className="p-2 text-destructive"><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
