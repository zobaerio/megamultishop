import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { PackagePlus, Loader2, ImagePlus, Trash2, ClipboardList } from "lucide-react";
import { categories } from "@/data/categories";
import { submissionStatusLabel } from "@/lib/resellerProgram";
import {
  SectionCard, StatusPill, fmtTk, fmtDate, inputCls, labelCls, primaryBtnCls, ghostBtnCls, CHIPS,
} from "./resellerUi";

/**
 * Unit C — submit own product for admin approval
 * (reseller_product_submissions, status pending) + submission history.
 * Image: tries the product-images storage bucket first; if the bucket /
 * policy is not available the reseller can paste an image URL instead —
 * the form says so honestly rather than failing silently.
 */
const db = supabase as any;

const toneFor = (s: string): "green" | "amber" | "red" | "gray" =>
  s === "approved" ? "green" : s === "pending" ? "amber" : s === "rejected" ? "red" : "gray";

export default function ProductSubmission({ userId }: { userId: string }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", category: "", price: "", imageUrl: "" });

  const load = useCallback(async () => {
    const { data } = await db
      .from("reseller_product_submissions")
      .select("id, name, description, category, price, images, status, admin_note, created_at")
      .eq("reseller_id", userId)
      .order("created_at", { ascending: false });
    setRows(data || []);
    setLoading(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  const handleImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("শুধু ছবির ফাইল আপলোড করা যাবে");
    if (file.size > 5 * 1024 * 1024) return toast.error("ছবি ৫MB-এর কম হতে হবে");
    setUploading(true);
    const path = `submissions/${userId}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.\-_]/g, "_")}`;
    const { error } = await supabase.storage.from("product-images").upload(path, file, { upsert: false });
    setUploading(false);
    if (error) {
      toast.error(`ছবি আপলোড হয়নি: ${error.message}`);
      return;
    }
    const { data } = supabase.storage.from("product-images").getPublicUrl(path);
    setForm((f) => ({ ...f, imageUrl: data.publicUrl }));
    toast.success("ছবি আপলোড হয়েছে");
  };

  const submit = async () => {
    if (!form.name.trim()) return toast.error("পণ্যের নাম দিন");
    const price = Number(form.price);
    if (!price || price <= 0) return toast.error("সঠিক দাম দিন");
    setSaving(true);
    const { error } = await db.from("reseller_product_submissions").insert({
      reseller_id: userId,
      name: form.name.trim(),
      description: form.description.trim() || null,
      category: form.category || null,
      price,
      images: form.imageUrl.trim() ? [form.imageUrl.trim()] : [],
      status: "pending",
    });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("পণ্য জমা হয়েছে — এডমিন অনুমোদনের পর লাইভ হবে");
    setForm({ name: "", description: "", category: "", price: "", imageUrl: "" });
    load();
  };

  const remove = async (id: string) => {
    const { error } = await db.from("reseller_product_submissions").delete().eq("id", id).eq("status", "pending");
    if (error) return toast.error(error.message);
    toast.success("জমা দেওয়া পণ্য মুছে ফেলা হয়েছে");
    load();
  };

  return (
    <div className="space-y-4">
      <SectionCard icon={PackagePlus} chip={CHIPS[3]} title="নিজের পণ্য জমা দিন"
        sub="এডমিন অনুমোদন করলে পণ্যটি শপে লাইভ হবে">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={labelCls}>পণ্যের নাম *</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="যেমন: প্রিমিয়াম কটন পাঞ্জাবি" maxLength={160} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>ক্যাটাগরি</label>
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputCls}>
              <option value="">— বেছে নিন —</option>
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>বিক্রয় মূল্য (৳) *</label>
            <input type="number" inputMode="numeric" value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="850" className={inputCls} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>বিবরণ</label>
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="পণ্যের বিবরণ, সাইজ, উপকরণ ইত্যাদি লিখুন" rows={3} maxLength={2000} className={inputCls} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>পণ্যের ছবি</label>
            <div className="flex flex-wrap items-center gap-2">
              <label className={`${ghostBtnCls} cursor-pointer`}>
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                ছবি আপলোড করুন
                <input type="file" accept="image/*" className="hidden" onChange={handleImage} disabled={uploading} />
              </label>
              {form.imageUrl && (
                <img src={form.imageUrl} alt="" className="h-12 w-12 rounded-lg object-cover ring-1 ring-orange-100" />
              )}
            </div>
            <input value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
              placeholder="অথবা ছবির লিংক (URL) বসান — https://…" className={`${inputCls} mt-2`} />
            <p className="mt-1 text-[11px] text-muted-foreground">
              আপলোড না হলে ছবির সরাসরি লিংক বসিয়ে দিন, এডমিন যাচাই করে নেবে।
            </p>
          </div>
        </div>
        <button onClick={submit} disabled={saving} className={`${primaryBtnCls} mt-4`}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />} অনুমোদনের জন্য জমা দিন
        </button>
      </SectionCard>

      <SectionCard icon={ClipboardList} chip={CHIPS[0]} title="আমার জমা দেওয়া পণ্য" sub="অনুমোদনের অবস্থা">
        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-orange-500" /></div>
        ) : rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">এখনো কোনো পণ্য জমা দেননি</p>
        ) : (
          <div className="space-y-2">
            {rows.map((r) => (
              <div key={r.id} className="flex items-center gap-3 rounded-xl bg-orange-50/60 px-3 py-2.5">
                {r.images?.[0]
                  ? <img src={r.images[0]} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" loading="lazy" />
                  : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white text-orange-400"><PackagePlus className="h-5 w-5" /></span>}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{r.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {fmtTk(Number(r.price))} • {fmtDate(r.created_at)}
                    {r.admin_note && <span className="block text-rose-600">এডমিন নোট: {r.admin_note}</span>}
                  </p>
                </div>
                <StatusPill tone={toneFor(r.status)}>{submissionStatusLabel(r.status)}</StatusPill>
                {r.status === "pending" && (
                  <button onClick={() => remove(r.id)} aria-label="মুছুন"
                    className="shrink-0 rounded-lg p-1.5 text-rose-500 hover:bg-rose-50">
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
