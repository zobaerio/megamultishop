import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, SlidersHorizontal, Trash2 } from "lucide-react";
import { logAdminAction } from "@/lib/resellerProgram";

/**
 * Unit D: flexible pricing rules CRUD (reseller_pricing_rules).
 * Resolution server-side: product > category > global; default min =
 * shop sell price. Category values come from the exact distinct
 * products.category values so rules always match real products.
 */

const db = supabase as any;

type Rule = {
  id: string;
  scope: string;
  category_slug: string | null;
  product_id: string | null;
  min_price: number | null;
  max_price: number | null;
  suggested_price: number | null;
  allow_flexible: boolean;
};

const empty = { scope: "global", category_slug: "", product_id: "", min_price: "", max_price: "", suggested_price: "", allow_flexible: true };

export default function ResellerPricingRules() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [productNames, setProductNames] = useState<Map<string, string>>(new Map());
  const [form, setForm] = useState({ ...empty });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [{ data }, { data: catRows }] = await Promise.all([
      db.from("reseller_pricing_rules").select("*").order("created_at", { ascending: true }),
      db.from("products").select("category").limit(2000),
    ]);
    const list = (data as Rule[]) || [];
    setRules(list);
    setCategories(Array.from(new Set<string>((catRows || []).map((r: any) => r.category as string).filter(Boolean))).sort());
    const pids = list.filter((r) => r.product_id).map((r) => r.product_id);
    if (pids.length) {
      const { data: prods } = await db.from("products").select("id, name").in("id", pids);
      const m = new Map<string, string>();
      (prods || []).forEach((p: any) => m.set(p.id, p.name));
      setProductNames(m);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const numOrNull = (v: string) => (v.trim() === "" ? null : Number(v));

  const save = async () => {
    const min = numOrNull(form.min_price);
    const max = numOrNull(form.max_price);
    const suggested = numOrNull(form.suggested_price);
    if ([min, max, suggested].some((n) => n !== null && (!Number.isFinite(n) || n < 0)))
      return toast.error("দামগুলো সঠিকভাবে লিখুন (খালি রাখলে সীমা নেই)");
    if (min !== null && max !== null && max < min) return toast.error("সর্বোচ্চ দাম সর্বনিম্ন দামের কম হতে পারে না");
    if (form.scope === "category" && !form.category_slug) return toast.error("ক্যাটাগরি বেছে নিন");
    if (form.scope === "product" && !form.product_id.trim()) return toast.error("পণ্যের ID লিখুন");
    const row = {
      scope: form.scope,
      category_slug: form.scope === "category" ? form.category_slug : null,
      product_id: form.scope === "product" ? form.product_id.trim() : null,
      min_price: min, max_price: max, suggested_price: suggested,
      allow_flexible: form.allow_flexible,
    };
    setBusy(true);
    const { error } = editingId
      ? await db.from("reseller_pricing_rules").update(row).eq("id", editingId)
      : await db.from("reseller_pricing_rules").insert(row);
    setBusy(false);
    if (error) return toast.error(error.message);
    void logAdminAction(editingId ? "pricing_rule_update" : "pricing_rule_create", "reseller_pricing_rule", editingId, row as any);
    toast.success("মূল্য নিয়ম সংরক্ষিত হয়েছে");
    setForm({ ...empty }); setEditingId(null); load();
  };

  const remove = async (r: Rule) => {
    if (!confirm("এই মূল্য নিয়মটি মুছে ফেলবেন?")) return;
    const { error } = await db.from("reseller_pricing_rules").delete().eq("id", r.id);
    if (error) return toast.error(error.message);
    void logAdminAction("pricing_rule_delete", "reseller_pricing_rule", r.id, { scope: r.scope });
    toast.success("নিয়ম মুছে ফেলা হয়েছে");
    load();
  };

  const startEdit = (r: Rule) => {
    setEditingId(r.id);
    setForm({
      scope: r.scope, category_slug: r.category_slug || "", product_id: r.product_id || "",
      min_price: r.min_price ?? "", max_price: r.max_price ?? "", suggested_price: r.suggested_price ?? "",
      allow_flexible: r.allow_flexible,
    } as any);
  };

  const input = "mt-1 w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring";
  const scopeLabel = (r: Rule) =>
    r.scope === "global" ? "সব পণ্য (Global)"
    : r.scope === "category" ? `ক্যাটাগরি: ${r.category_slug}`
    : `পণ্য: ${productNames.get(r.product_id || "") || (r.product_id || "").slice(0, 8)}`;

  return (
    <div className="mms-admin-card bg-card border border-border rounded-xl p-4 space-y-3">
      <h3 className="font-bold text-foreground text-sm flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-primary text-primary-foreground shadow-md shadow-orange-500/25"><SlidersHorizontal className="h-4 w-4" /></span>
        নমনীয় মূল্য নিয়ম (Pricing Rules)
      </h3>
      <p className="text-[11px] text-muted-foreground">
        কোন নিয়ম প্রযোজ্য হবে: পণ্যের নিয়ম &gt; ক্যাটাগরির নিয়ম &gt; Global নিয়ম। নিয়ম না থাকলে সর্বনিম্ন দাম = দোকানের বিক্রয় দাম।
        "নমনীয় নয়" হলে রিসেলারকে প্রস্তাবিত দামেই বিক্রি করতে হবে।
      </p>
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-2"><Loader2 className="w-4 h-4 animate-spin" /> লোড হচ্ছে…</div>
      ) : (
        <>
          <div className="space-y-2">
            {rules.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-2.5 text-xs">
                <span className="font-semibold text-foreground">{scopeLabel(r)}</span>
                <span className="text-muted-foreground">
                  সর্বনিম্ন {r.min_price != null ? `৳${Number(r.min_price).toLocaleString()}` : "দোকানের দাম"} •
                  সর্বোচ্চ {r.max_price != null ? `৳${Number(r.max_price).toLocaleString()}` : "সীমাহীন"} •
                  প্রস্তাবিত {r.suggested_price != null ? `৳${Number(r.suggested_price).toLocaleString()}` : "—"} •
                  {r.allow_flexible ? "নমনীয়" : "নির্দিষ্ট দাম"}
                </span>
                <span className="ml-auto flex gap-1.5">
                  <button onClick={() => startEdit(r)} className="px-2 py-1 rounded bg-muted text-muted-foreground hover:text-foreground font-medium">সম্পাদনা</button>
                  <button onClick={() => remove(r)} className="p-1 rounded bg-destructive/10 text-destructive" aria-label="মুছুন"><Trash2 className="w-3.5 h-3.5" /></button>
                </span>
              </div>
            ))}
            {rules.length === 0 && <p className="text-xs text-muted-foreground">কোনো নিয়ম নেই — ডিফল্ট: সর্বনিম্ন দাম = দোকানের বিক্রয় দাম।</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 border-t border-border pt-3">
            <label className="block">
              <span className="text-xs text-muted-foreground">নিয়মের পরিধি</span>
              <select value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })} className={input}>
                <option value="global">সব পণ্য (Global)</option>
                <option value="category">নির্দিষ্ট ক্যাটাগরি</option>
                <option value="product">নির্দিষ্ট পণ্য</option>
              </select>
            </label>
            {form.scope === "category" && (
              <label className="block">
                <span className="text-xs text-muted-foreground">ক্যাটাগরি</span>
                <select value={form.category_slug} onChange={(e) => setForm({ ...form, category_slug: e.target.value })} className={input}>
                  <option value="">বেছে নিন</option>
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            )}
            {form.scope === "product" && (
              <label className="block">
                <span className="text-xs text-muted-foreground">পণ্যের ID (UUID)</span>
                <input value={form.product_id} onChange={(e) => setForm({ ...form, product_id: e.target.value })} placeholder="product uuid" className={input} />
              </label>
            )}
            <label className="block"><span className="text-xs text-muted-foreground">সর্বনিম্ন দাম (৳) — খালি = দোকানের দাম</span>
              <input type="number" min="0" value={form.min_price} onChange={(e) => setForm({ ...form, min_price: e.target.value })} className={input} /></label>
            <label className="block"><span className="text-xs text-muted-foreground">সর্বোচ্চ দাম (৳) — খালি = সীমাহীন</span>
              <input type="number" min="0" value={form.max_price} onChange={(e) => setForm({ ...form, max_price: e.target.value })} className={input} /></label>
            <label className="block"><span className="text-xs text-muted-foreground">প্রস্তাবিত দাম (৳)</span>
              <input type="number" min="0" value={form.suggested_price} onChange={(e) => setForm({ ...form, suggested_price: e.target.value })} className={input} /></label>
            <label className="flex items-center gap-2 pt-6 text-xs text-foreground">
              <input type="checkbox" checked={form.allow_flexible} onChange={(e) => setForm({ ...form, allow_flexible: e.target.checked })} className="h-4 w-4" />
              নমনীয় দাম অনুমোদিত (রিসেলার সীমার মধ্যে নিজে দাম রাখতে পারবেন)
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={save} disabled={busy} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50 flex items-center gap-2">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} {editingId ? "নিয়ম হালনাগাদ করুন" : "নতুন নিয়ম যোগ করুন"}
            </button>
            {editingId && (
              <button onClick={() => { setEditingId(null); setForm({ ...empty }); }} className="px-4 py-2 rounded-lg bg-muted text-muted-foreground text-sm font-medium">বাতিল</button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
