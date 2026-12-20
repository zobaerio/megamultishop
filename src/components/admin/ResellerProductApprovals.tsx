import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, PackageCheck } from "lucide-react";
import { logAdminAction, submissionStatusLabel } from "@/lib/resellerProgram";

/**
 * Unit D: admin review of reseller-submitted own products
 * (reseller_product_submissions). Approve creates a real products row
 * (sell price = submission price, stock 50 placeholder convention,
 * reseller_id + shop_name set, unique slug) and links product_id back.
 * Suspend = product stock 0 + submission 'suspended'. Remove = delete
 * the product row when it has no orders, otherwise suspend instead
 * (order history must never break).
 */

const db = supabase as any;

type Sub = {
  id: string;
  reseller_id: string;
  name: string;
  description: string | null;
  category: string | null;
  price: number;
  images: string[] | null;
  status: string;
  admin_note: string | null;
  product_id: string | null;
  created_at: string;
};

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-warning/15 text-warning",
  approved: "bg-success/15 text-success",
  rejected: "bg-destructive/15 text-destructive",
  suspended: "bg-orange-500/15 text-orange-600",
};

const slugify = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "reseller-product";

async function uniqueSlug(base: string): Promise<string> {
  let slug = base;
  for (let i = 2; i < 50; i++) {
    const { data } = await db.from("products").select("id").eq("slug", slug).maybeSingle();
    if (!data) return slug;
    slug = `${base}-${i}`;
  }
  return `${base}-${Date.now()}`;
}

export default function ResellerProductApprovals() {
  const [subs, setSubs] = useState<Sub[]>([]);
  const [shops, setShops] = useState<Map<string, string>>(new Map());
  const [categories, setCategories] = useState<string[]>([]);
  const [filter, setFilter] = useState<string>("pending");
  const [edits, setEdits] = useState<Record<string, { name: string; price: string; category: string }>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [{ data }, { data: catRows }] = await Promise.all([
      db.from("reseller_product_submissions").select("*").order("created_at", { ascending: false }).limit(200),
      db.from("products").select("category").limit(2000),
    ]);
    const list = (data as Sub[]) || [];
    setSubs(list);
    setCategories(Array.from(new Set<string>((catRows || []).map((r: any) => r.category as string).filter(Boolean))).sort());
    const ids = Array.from(new Set(list.map((s) => s.reseller_id)));
    if (ids.length) {
      const { data: profs } = await db.from("profiles").select("user_id, shop_name, full_name").in("user_id", ids);
      const m = new Map<string, string>();
      (profs || []).forEach((p: any) => m.set(p.user_id, p.shop_name || p.full_name || p.user_id.slice(0, 8)));
      setShops(m);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const editOf = (s: Sub) =>
    edits[s.id] || { name: s.name, price: String(s.price), category: s.category || "" };

  const approve = async (s: Sub) => {
    const e = editOf(s);
    const price = Number(e.price);
    if (!e.name.trim()) return toast.error("পণ্যের নাম দিন");
    if (!Number.isFinite(price) || price <= 0) return toast.error("সঠিক দাম দিন");
    if (!e.category.trim()) return toast.error("ক্যাটাগরি বেছে নিন");
    setBusy(s.id + "approve");
    try {
      const slug = await uniqueSlug(slugify(e.name.trim()));
      const { data: prod, error } = await db.from("products").insert({
        name: e.name.trim(),
        description: s.description,
        category: e.category.trim(),
        price,
        images: s.images || [],
        stock: 50,
        slug,
        reseller_id: s.reseller_id,
        shop_name: shops.get(s.reseller_id) || null,
      }).select("id").single();
      if (error) throw error;
      const { error: upErr } = await db.from("reseller_product_submissions")
        .update({ status: "approved", product_id: prod.id, name: e.name.trim(), price, category: e.category.trim(), admin_note: notes[s.id]?.trim() || s.admin_note })
        .eq("id", s.id);
      if (upErr) throw upErr;
      void logAdminAction("reseller_product_approve", "reseller_product_submission", s.id, { product_id: prod.id, reseller_id: s.reseller_id, price });
      toast.success("✅ পণ্য অনুমোদিত ও দোকানে প্রকাশিত হয়েছে");
      load();
    } catch (err: any) {
      toast.error(err?.message || "অনুমোদন ব্যর্থ হয়েছে");
    } finally { setBusy(null); }
  };

  const reject = async (s: Sub) => {
    const note = notes[s.id]?.trim();
    if (!note) return toast.error("আগে বাতিলের কারণ (নোট) লিখুন");
    setBusy(s.id + "reject");
    const { error } = await db.from("reseller_product_submissions")
      .update({ status: "rejected", admin_note: note }).eq("id", s.id);
    setBusy(null);
    if (error) return toast.error(error.message);
    void logAdminAction("reseller_product_reject", "reseller_product_submission", s.id, { reseller_id: s.reseller_id, note });
    toast.success("জমা দেওয়া পণ্য বাতিল করা হয়েছে");
    load();
  };

  const suspend = async (s: Sub) => {
    setBusy(s.id + "suspend");
    try {
      if (s.product_id) {
        const { error } = await db.from("products").update({ stock: 0 }).eq("id", s.product_id);
        if (error) throw error;
      }
      const { error } = await db.from("reseller_product_submissions")
        .update({ status: "suspended", admin_note: notes[s.id]?.trim() || s.admin_note }).eq("id", s.id);
      if (error) throw error;
      void logAdminAction("reseller_product_suspend", "reseller_product_submission", s.id, { product_id: s.product_id });
      toast.success("পণ্য স্থগিত করা হয়েছে (স্টক ০)");
      load();
    } catch (err: any) { toast.error(err?.message || "স্থগিত ব্যর্থ"); }
    finally { setBusy(null); }
  };

  const reactivate = async (s: Sub) => {
    setBusy(s.id + "reactivate");
    try {
      if (s.product_id) {
        const { error } = await db.from("products").update({ stock: 50 }).eq("id", s.product_id);
        if (error) throw error;
      }
      const { error } = await db.from("reseller_product_submissions").update({ status: "approved" }).eq("id", s.id);
      if (error) throw error;
      void logAdminAction("reseller_product_reactivate", "reseller_product_submission", s.id, { product_id: s.product_id });
      toast.success("পণ্য আবার চালু করা হয়েছে");
      load();
    } catch (err: any) { toast.error(err?.message || "চালু করা ব্যর্থ"); }
    finally { setBusy(null); }
  };

  const remove = async (s: Sub) => {
    if (!confirm("এই পণ্যটি সরিয়ে ফেলবেন? অর্ডার থাকলে মুছা যাবে না — তখন স্থগিত করা হবে।")) return;
    setBusy(s.id + "remove");
    try {
      if (s.product_id) {
        const { data: items } = await db.from("order_items").select("id").eq("product_id", s.product_id).limit(1);
        if (items && items.length > 0) {
          await suspend(s);
          toast.info("অর্ডার থাকায় পণ্য মোছা হয়নি — স্থগিত করা হয়েছে");
          return;
        }
        const { error } = await db.from("products").delete().eq("id", s.product_id);
        if (error) throw error;
      }
      const { error } = await db.from("reseller_product_submissions")
        .update({ status: "rejected", product_id: null, admin_note: notes[s.id]?.trim() || "অ্যাডমিন সরিয়ে দিয়েছেন" }).eq("id", s.id);
      if (error) throw error;
      void logAdminAction("reseller_product_remove", "reseller_product_submission", s.id, { product_id: s.product_id });
      toast.success("পণ্য সরিয়ে ফেলা হয়েছে");
      load();
    } catch (err: any) { toast.error(err?.message || "সরানো ব্যর্থ"); }
    finally { setBusy(null); }
  };

  const btn = "px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-opacity hover:opacity-85 disabled:opacity-50";
  const input = "rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground";
  const visible = subs.filter((s) => filter === "all" || s.status === filter);
  const pendingCount = subs.filter((s) => s.status === "pending").length;

  if (loading) return <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-primary text-primary-foreground shadow-md shadow-orange-500/25"><PackageCheck className="h-4 w-4" /></span>
        <h3 className="text-sm font-bold text-foreground">রিসেলারের নিজের পণ্য অনুমোদন</h3>
        {pendingCount > 0 && <span className="rounded-full bg-warning/15 px-2 py-0.5 text-xs font-bold text-warning">{pendingCount}টি অপেক্ষমাণ</span>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {[["pending", "অপেক্ষমাণ"], ["approved", "অনুমোদিত"], ["suspended", "স্থগিত"], ["rejected", "বাতিল"], ["all", "সব"]].map(([v, label]) => (
          <button key={v} onClick={() => setFilter(v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium ${filter === v ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
            {label} ({v === "all" ? subs.length : subs.filter((s) => s.status === v).length})
          </button>
        ))}
      </div>

      {visible.map((s) => {
        const e = editOf(s);
        return (
          <div key={s.id} className="mms-admin-card rounded-xl border border-border bg-card p-3">
            <div className="flex flex-wrap items-start gap-3">
              {s.images?.[0] && <img src={s.images[0]} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover" loading="lazy" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">{s.name}</p>
                <p className="text-xs text-muted-foreground">
                  {shops.get(s.reseller_id) || s.reseller_id.slice(0, 8)} • {s.category || "ক্যাটাগরি নেই"} • ৳{Number(s.price).toLocaleString()} • {new Date(s.created_at).toLocaleDateString("bn-BD")}
                </p>
                {s.description && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{s.description}</p>}
                {s.admin_note && <p className="mt-1 text-xs text-muted-foreground">নোট: {s.admin_note}</p>}
              </div>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[s.status] || "bg-muted text-muted-foreground"}`}>{submissionStatusLabel(s.status)}</span>
            </div>

            {s.status === "pending" && (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input value={e.name} onChange={(ev) => setEdits((st) => ({ ...st, [s.id]: { ...e, name: ev.target.value } }))} placeholder="পণ্যের নাম" className={input} />
                <input type="number" min="1" value={e.price} onChange={(ev) => setEdits((st) => ({ ...st, [s.id]: { ...e, price: ev.target.value } }))} placeholder="বিক্রয় দাম (৳)" className={input} />
                <select value={e.category} onChange={(ev) => setEdits((st) => ({ ...st, [s.id]: { ...e, category: ev.target.value } }))} className={input}>
                  <option value="">ক্যাটাগরি বেছে নিন</option>
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                  {e.category && !categories.includes(e.category) && <option value={e.category}>{e.category}</option>}
                </select>
              </div>
            )}

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input value={notes[s.id] || ""} onChange={(ev) => setNotes((st) => ({ ...st, [s.id]: ev.target.value }))}
                placeholder="অ্যাডমিন নোট / বাতিলের কারণ..." className={`${input} min-w-[min(160px,100%)] flex-1`} />
              {s.status === "pending" && (
                <>
                  <button disabled={busy !== null} onClick={() => approve(s)} className={`${btn} bg-success/15 text-success`}>Approve ও প্রকাশ</button>
                  <button disabled={busy !== null} onClick={() => reject(s)} className={`${btn} bg-destructive/15 text-destructive`}>Reject</button>
                </>
              )}
              {s.status === "approved" && (
                <>
                  <button disabled={busy !== null} onClick={() => suspend(s)} className={`${btn} bg-orange-500/15 text-orange-600`}>Suspend</button>
                  <button disabled={busy !== null} onClick={() => remove(s)} className={`${btn} bg-destructive/15 text-destructive`}>Remove</button>
                </>
              )}
              {s.status === "suspended" && (
                <>
                  <button disabled={busy !== null} onClick={() => reactivate(s)} className={`${btn} bg-success/15 text-success`}>আবার চালু</button>
                  <button disabled={busy !== null} onClick={() => remove(s)} className={`${btn} bg-destructive/15 text-destructive`}>Remove</button>
                </>
              )}
              {busy?.startsWith(s.id) && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
            </div>
          </div>
        );
      })}
      {visible.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">এই অবস্থায় কোনো পণ্য জমা নেই</p>}
    </div>
  );
}
