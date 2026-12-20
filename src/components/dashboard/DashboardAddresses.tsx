import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, MapPin, Plus, Trash2, Star, Save, X } from "lucide-react";
import { BD_MOBILE_HINT, isValidBdMobile, normalizeBdMobile } from "@/lib/authValidation";

const LABELS = [
  { value: "home", label: "বাসা" },
  { value: "office", label: "অফিস" },
  { value: "other", label: "অন্যান্য" },
];

const DIVISIONS = ["Dhaka", "Chattogram", "Khulna", "Rajshahi", "Barishal", "Sylhet", "Rangpur", "Mymensingh"];

const emptyForm = {
  label: "home",
  full_name: "",
  phone: "",
  address: "",
  area: "",
  district: "",
  division: "",
  postal_code: "",
  is_default: false,
};

export default function DashboardAddresses({ userId }: { userId: string }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const { data } = await (supabase as any)
      .from("saved_addresses")
      .select("*")
      .eq("user_id", userId)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false });
    setRows(data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const field =
    "w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring";

  const save = async () => {
    if (!form.full_name.trim() || !form.address.trim()) return toast.error("নাম ও ঠিকানা দিতে হবে");
    if (!isValidBdMobile(form.phone)) return toast.error(`সঠিক মোবাইল নম্বর দিন — ${BD_MOBILE_HINT}`);

    setSaving(true);
    if (form.is_default) {
      await (supabase as any).from("saved_addresses").update({ is_default: false }).eq("user_id", userId);
    }
    const { error } = await (supabase as any).from("saved_addresses").insert({
      user_id: userId,
      label: form.label,
      full_name: form.full_name.trim().slice(0, 100),
      phone: normalizeBdMobile(form.phone),
      address: form.address.trim().slice(0, 500),
      area: form.area.trim() || null,
      district: form.district.trim() || null,
      division: form.division || null,
      postal_code: form.postal_code.trim() || null,
      is_default: form.is_default || rows.length === 0,
    });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("ঠিকানা যোগ হয়েছে");
    setForm(emptyForm);
    setShowForm(false);
    load();
  };

  const makeDefault = async (id: string) => {
    await (supabase as any).from("saved_addresses").update({ is_default: false }).eq("user_id", userId);
    await (supabase as any).from("saved_addresses").update({ is_default: true }).eq("id", id);
    toast.success("ডিফল্ট ঠিকানা সেট হয়েছে");
    load();
  };

  const remove = async (id: string) => {
    const { error } = await (supabase as any).from("saved_addresses").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("ঠিকানা মুছে ফেলা হয়েছে");
    load();
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <button
        onClick={() => setShowForm((s) => !s)}
        className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-primary text-primary-foreground text-sm font-medium"
      >
        {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
        {showForm ? "বাতিল" : "নতুন ঠিকানা যোগ করুন"}
      </button>

      {showForm && (
        <div className="bg-card rounded-xl border border-border p-4 shadow-card grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          <select value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} className={field}>
            {LABELS.map((l) => (
              <option key={l.value} value={l.value}>{l.label}</option>
            ))}
          </select>
          <input
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            placeholder="প্রাপকের নাম"
            className={field}
            maxLength={100}
          />
          <input
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder={BD_MOBILE_HINT}
            className={field}
            maxLength={20}
          />
          <input
            value={form.area}
            onChange={(e) => setForm({ ...form, area: e.target.value })}
            placeholder="এলাকা / শহর"
            className={field}
            maxLength={100}
          />
          <input
            value={form.district}
            onChange={(e) => setForm({ ...form, district: e.target.value })}
            placeholder="জেলা"
            className={field}
            maxLength={100}
          />
          <select value={form.division} onChange={(e) => setForm({ ...form, division: e.target.value })} className={field}>
            <option value="">বিভাগ নির্বাচন করুন</option>
            {DIVISIONS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <input
            value={form.postal_code}
            onChange={(e) => setForm({ ...form, postal_code: e.target.value })}
            placeholder="পোস্টাল কোড"
            className={field}
            maxLength={10}
          />
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={form.is_default}
              onChange={(e) => setForm({ ...form, is_default: e.target.checked })}
              className="w-4 h-4 accent-primary"
            />
            ডিফল্ট ঠিকানা হিসেবে রাখুন
          </label>
          <textarea
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            placeholder="বাসা, রোড, ল্যান্ডমার্ক"
            rows={3}
            className={`${field} sm:col-span-2`}
            maxLength={500}
          />
          <button
            onClick={save}
            disabled={saving}
            className="sm:col-span-2 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} সেভ করুন
          </button>
        </div>
      )}

      {rows.length === 0 ? (
        <div className="bg-card rounded-xl border border-border p-10 text-center shadow-card">
          <MapPin className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <p className="font-medium text-foreground">কোনো সেভ করা ঠিকানা নেই</p>
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] sm:grid-cols-2 gap-3">
          {rows.map((a) => (
            <div key={a.id} className="bg-card rounded-xl border border-border p-4 shadow-card space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-medium">
                  {LABELS.find((l) => l.value === a.label)?.label || a.label}
                </span>
                {a.is_default && (
                  <span className="flex items-center gap-1 text-[11px] text-success font-medium">
                    <Star className="w-3 h-3" /> ডিফল্ট
                  </span>
                )}
              </div>
              <p className="font-medium text-foreground text-sm">{a.full_name}</p>
              <p className="text-sm text-muted-foreground">{a.phone}</p>
              <p className="text-sm text-muted-foreground">
                {[a.address, a.area, a.district, a.division, a.postal_code].filter(Boolean).join(", ")}
              </p>
              <div className="flex gap-2 pt-1">
                {!a.is_default && (
                  <button
                    onClick={() => makeDefault(a.id)}
                    className="text-xs px-3 py-1.5 rounded-lg border border-border hover:bg-muted/50"
                  >
                    ডিফল্ট করুন
                  </button>
                )}
                <button
                  onClick={() => remove(a.id)}
                  className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg border border-border text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="w-3 h-3" /> মুছুন
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
