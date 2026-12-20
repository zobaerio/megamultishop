import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Tag, Plus, Edit2, Trash2, Eye, EyeOff, Image as ImageIcon } from "lucide-react";
import { fetchBrands, fetchBrandProductCounts, slugifyBrand, type Brand } from "@/lib/brands";

// Roadmap step 9: admin brand management. Brands are created here by
// the admin (nothing is seeded). Products get linked to a brand via
// the brand selector in the product form (ProductsTab / reseller form).
const db = supabase as any;

interface BrandForm {
  name: string;
  slug: string;
  logo_url: string;
  description: string;
  sort_order: string;
  is_active: boolean;
}

const emptyForm: BrandForm = {
  name: "",
  slug: "",
  logo_url: "",
  description: "",
  sort_order: "0",
  is_active: true,
};

export default function BrandsTab() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BrandForm>(emptyForm);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    const [list, countMap] = await Promise.all([fetchBrands(false), fetchBrandProductCounts()]);
    setBrands(list);
    setCounts(countMap);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const startCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const startEdit = (b: Brand) => {
    setEditingId(b.id);
    setForm({
      name: b.name,
      slug: b.slug,
      logo_url: b.logoUrl || "",
      description: b.description || "",
      sort_order: String(b.sortOrder),
      is_active: b.isActive,
    });
    setShowForm(true);
  };

  const cancel = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  };

  const handleSave = async () => {
    const name = form.name.trim();
    const slug = slugifyBrand(form.slug.trim() || name);
    if (!name) return toast.error("ব্র্যান্ডের নাম দিন");
    if (!slug) return toast.error("স্লাগ দিন (ইংরেজি অক্ষর/সংখ্যা)");
    setSaving(true);
    const payload = {
      name,
      slug,
      logo_url: form.logo_url.trim() || null,
      description: form.description.trim() || null,
      sort_order: Number(form.sort_order) || 0,
      is_active: form.is_active,
    };
    const { error } = editingId
      ? await db.from("brands").update(payload).eq("id", editingId)
      : await db.from("brands").insert(payload);
    setSaving(false);
    if (error) {
      if (/duplicate|unique/i.test(error.message)) {
        return toast.error(`"${slug}" স্লাগটি আগেই অন্য ব্র্যান্ডে ব্যবহৃত হয়েছে`);
      }
      return toast.error(error.message);
    }
    toast.success(editingId ? "ব্র্যান্ড আপডেট হয়েছে" : "ব্র্যান্ড তৈরি হয়েছে");
    cancel();
    load();
  };

  const toggleActive = async (b: Brand) => {
    const { error } = await db.from("brands").update({ is_active: !b.isActive }).eq("id", b.id);
    if (error) return toast.error(error.message);
    toast.success(b.isActive ? "ব্র্যান্ড নিষ্ক্রিয় করা হয়েছে" : "ব্র্যান্ড সক্রিয় করা হয়েছে");
    load();
  };

  const handleDelete = async (b: Brand) => {
    const n = counts.get(b.id) || 0;
    if (
      !confirm(
        `"${b.name}" ব্র্যান্ড মুছে ফেলবেন?` +
          (n > 0 ? `\n${n}টি প্রোডাক্টের ব্র্যান্ড-লিংক খালি হয়ে যাবে (প্রোডাক্ট মুছবে না)।` : "")
      )
    )
      return;
    const { error } = await db.from("brands").delete().eq("id", b.id);
    if (error) return toast.error(error.message);
    toast.success("ব্র্যান্ড মুছে ফেলা হয়েছে");
    if (editingId === b.id) cancel();
    load();
  };

  const inputCls =
    "w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display font-bold text-foreground flex items-center gap-2">
          <Tag className="w-5 h-5 text-primary" /> ব্র্যান্ড ম্যানেজমেন্ট ({brands.length})
        </h2>
        <button
          onClick={showForm ? cancel : startCreate}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-primary text-primary-foreground text-sm font-medium"
        >
          <Plus className="w-4 h-4" /> নতুন ব্র্যান্ড
        </button>
      </div>
      <p className="text-xs text-muted-foreground">
        এখানে তৈরি করা ব্র্যান্ড প্রোডাক্ট ফর্মে সিলেক্ট করা যায়। প্রোডাক্ট থাকা সক্রিয় ব্র্যান্ডগুলো{" "}
        <span className="font-medium text-foreground">/brands</span> পেজে ও শপের ব্র্যান্ড ফিল্টারে দেখা যায়।
      </p>

      {showForm && (
        <div className="bg-card border border-border rounded-xl p-4 space-y-3">
          <h3 className="font-semibold text-foreground text-sm">
            {editingId ? "ব্র্যান্ড এডিট করুন" : "নতুন ব্র্যান্ড যোগ করুন"}
          </h3>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">ব্র্যান্ডের নাম *</label>
              <input
                value={form.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setForm((f) => ({
                    ...f,
                    name,
                    // Auto-suggest the slug from the name until the admin edits it.
                    slug: editingId ? f.slug : f.slug === slugifyBrand(f.name) || !f.slug ? slugifyBrand(name) : f.slug,
                  }));
                }}
                placeholder="যেমন: Walton"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">স্লাগ (URL) *</label>
              <input
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="যেমন: walton"
                className={inputCls}
              />
              <p className="mt-1 text-[11px] text-muted-foreground">ব্র্যান্ড পেজের ঠিকানা: /brand/{form.slug || "..."}</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">লোগোর ছবির URL</label>
              <input
                value={form.logo_url}
                onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
                placeholder="https://..."
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">সাজানোর ক্রম (Sort order)</label>
              <input
                type="number"
                value={form.sort_order}
                onChange={(e) => setForm({ ...form, sort_order: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-muted-foreground mb-1">বিবরণ</label>
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={2}
                placeholder="ব্র্যান্ড সম্পর্কে সংক্ষিপ্ত বিবরণ..."
                className={inputCls}
              />
            </div>
          </div>
          {form.logo_url.trim() && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ImageIcon className="w-4 h-4" />
              <img src={form.logo_url.trim()} alt="logo preview" className="h-10 w-10 rounded-lg object-contain bg-muted/50 p-1" />
              লোগো প্রিভিউ
            </div>
          )}
          <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="rounded"
            />
            সক্রিয় (দোকানে দেখানো হবে)
          </label>
          <div className="flex gap-2">
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-gradient-primary text-primary-foreground text-sm font-medium disabled:opacity-50"
            >
              {saving ? "সেভ হচ্ছে..." : editingId ? "আপডেট করুন" : "ব্র্যান্ড তৈরি করুন"}
            </button>
            <button onClick={cancel} className="px-4 py-2 rounded-lg border border-border text-sm text-foreground">
              বাতিল
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground py-8 text-center">লোড হচ্ছে...</p>
      ) : brands.length === 0 ? (
        <div className="bg-card border border-dashed border-border rounded-xl py-12 text-center">
          <Tag className="w-10 h-10 mx-auto mb-2 text-muted-foreground/50" />
          <p className="text-sm text-muted-foreground">এখনো কোনো ব্র্যান্ড তৈরি করা হয়নি।</p>
          <p className="text-xs text-muted-foreground mt-1">“নতুন ব্র্যান্ড” বাটনে ক্লিক করে প্রথম ব্র্যান্ডটি যোগ করুন।</p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-xl overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">ব্র্যান্ড</th>
                <th className="px-3 py-2 font-medium">স্লাগ</th>
                <th className="px-3 py-2 font-medium">প্রোডাক্ট</th>
                <th className="px-3 py-2 font-medium">ক্রম</th>
                <th className="px-3 py-2 font-medium">অবস্থা</th>
                <th className="px-3 py-2 font-medium text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody>
              {brands.map((b) => (
                <tr key={b.id} className="border-b border-border last:border-0">
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {b.logoUrl ? (
                        <img src={b.logoUrl} alt={b.name} className="h-9 w-9 shrink-0 rounded-lg object-contain bg-muted/50 p-1" />
                      ) : (
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 font-display font-bold text-primary">
                          {b.name.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-foreground">{b.name}</span>
                        {b.description && <span className="block truncate text-xs text-muted-foreground max-w-[220px]">{b.description}</span>}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">/brand/{b.slug}</td>
                  <td className="px-3 py-2 text-foreground">{(counts.get(b.id) || 0).toLocaleString("en-IN")}টি</td>
                  <td className="px-3 py-2 text-muted-foreground">{b.sortOrder}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-medium ${
                        b.isActive ? "bg-green-500/10 text-green-600" : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {b.isActive ? "সক্রিয়" : "নিষ্ক্রিয়"}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1">
                      <button
                        onClick={() => toggleActive(b)}
                        title={b.isActive ? "নিষ্ক্রিয় করুন" : "সক্রিয় করুন"}
                        className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
                      >
                        {b.isActive ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                      <button onClick={() => startEdit(b)} title="এডিট" className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(b)} title="মুছুন" className="p-1.5 rounded-lg hover:bg-destructive/10 text-destructive">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
