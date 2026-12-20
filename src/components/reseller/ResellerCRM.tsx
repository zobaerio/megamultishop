import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Users, Loader2, Search, Plus, Pencil, Trash2, X, Phone, MapPin, ShoppingCart, ChevronLeft, AlertTriangle } from "lucide-react";

/**
 * Reseller programme phase 5: customer CRM.
 * Each reseller keeps their own customer book — add/edit/delete customers
 * with address + notes, search by name/phone, filter by district. Phones
 * are normalised to 01XXXXXXXXX before saving so the UNIQUE
 * (reseller_id, phone) constraint actually catches duplicates; when a
 * phone already exists the form shows the existing customer instead of
 * silently duplicating. The detail view shows that customer's referral
 * orders (matched by phone, last-10-digits so +880/01 spellings agree)
 * with order count, total purchases and the order list.
 */

type Customer = {
  id: string;
  reseller_id: string;
  name: string;
  phone: string;
  address: string | null;
  city: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

type CustomerOrder = {
  id: string;
  created_at: string;
  total: number;
  order_status: string;
  phone: string;
};

const fmt = (n: number) => `৳${Math.round(n).toLocaleString()}`;

/** BD mobile -> 01XXXXXXXXX; anything else stays as typed digits. */
const normalizePhone = (raw: string) => {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 13 && digits.startsWith("880")) return "0" + digits.slice(3);
  if (digits.length === 12 && digits.startsWith("88")) return "0" + digits.slice(2);
  if (digits.length === 10 && digits.startsWith("1")) return "0" + digits;
  return digits;
};

/** Match two BD numbers regardless of +880 / 880 / 01 spelling. */
const samePhone = (a: string, b: string) => {
  const da = a.replace(/\D/g, "");
  const db = b.replace(/\D/g, "");
  if (da.length < 10 || db.length < 10) return da === db;
  return da.slice(-10) === db.slice(-10);
};

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-warning/10 text-warning",
  confirmed: "bg-info/10 text-info",
  processing: "bg-info/10 text-info",
  packed: "bg-info/10 text-info",
  shipped: "bg-info/10 text-info",
  out_for_delivery: "bg-info/10 text-info",
  delivered: "bg-success/10 text-success",
  completed: "bg-success/10 text-success",
  cancelled: "bg-destructive/10 text-destructive",
  returned: "bg-destructive/10 text-destructive",
  refunded: "bg-destructive/10 text-destructive",
};

const emptyForm = { name: "", phone: "", address: "", city: "", notes: "" };

export default function ResellerCRM({ userId }: { userId: string }) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [districtFilter, setDistrictFilter] = useState("all");
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [duplicate, setDuplicate] = useState<Customer | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const refCode = userId.slice(0, 8);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: custRows }, { data: orderRows }] = await Promise.all([
      (supabase as any).from("reseller_customers").select("*").eq("reseller_id", userId).order("created_at", { ascending: false }),
      (supabase as any).from("orders").select("id, created_at, total, order_status, phone").eq("referral_code", refCode).order("created_at", { ascending: false }),
    ]);
    setCustomers((custRows as Customer[]) || []);
    setOrders((orderRows as CustomerOrder[]) || []);
    setLoading(false);
  }, [userId, refCode]);

  useEffect(() => {
    load();
  }, [load]);

  const districts = useMemo(() => {
    const set = new Set<string>();
    customers.forEach((c) => {
      if (c.city && c.city.trim()) set.add(c.city.trim());
    });
    return Array.from(set).sort();
  }, [customers]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (districtFilter !== "all" && (c.city || "").trim() !== districtFilter) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.phone.includes(q);
    });
  }, [customers, query, districtFilter]);

  const ordersByPhone = useMemo(() => {
    const map = new Map<string, CustomerOrder[]>();
    orders.forEach((o) => {
      const key = o.phone.replace(/\D/g, "").slice(-10);
      const list = map.get(key) || [];
      list.push(o);
      map.set(key, list);
    });
    return map;
  }, [orders]);

  const ordersOf = (c: Customer) => ordersByPhone.get(c.phone.replace(/\D/g, "").slice(-10)) || [];

  const selected = selectedId ? customers.find((c) => c.id === selectedId) || null : null;
  const selectedOrders = selected ? ordersOf(selected) : [];
  const selectedTotal = selectedOrders.reduce((s, o) => s + Number(o.total), 0);

  const openAdd = () => {
    setForm(emptyForm);
    setEditingId(null);
    setDuplicate(null);
    setShowForm(true);
    setSelectedId(null);
  };

  const openEdit = (c: Customer) => {
    setForm({ name: c.name, phone: c.phone, address: c.address || "", city: c.city || "", notes: c.notes || "" });
    setEditingId(c.id);
    setDuplicate(null);
    setShowForm(true);
    setSelectedId(null);
  };

  const save = async () => {
    const name = form.name.trim();
    const phone = normalizePhone(form.phone);
    if (!name) return toast.error("কাস্টমারের নাম লিখুন");
    if (phone.length < 11) return toast.error("সঠিক মোবাইল নম্বর লিখুন (১১ ডিজিট)");
    // Duplicate check against this reseller's own book (the DB unique
    // constraint is the backstop — this is the friendly warning first).
    const existing = customers.find((c) => c.id !== editingId && samePhone(c.phone, phone));
    if (existing) {
      setDuplicate(existing);
      return;
    }
    setSaving(true);
    const payload = {
      reseller_id: userId,
      name,
      phone,
      address: form.address.trim() || null,
      city: form.city.trim() || null,
      notes: form.notes.trim() || null,
    };
    const { error } = editingId
      ? await (supabase as any).from("reseller_customers").update(payload).eq("id", editingId).eq("reseller_id", userId)
      : await (supabase as any).from("reseller_customers").insert(payload);
    setSaving(false);
    if (error) {
      // Unique-violation race (same phone saved twice at once) lands here.
      if (error.code === "23505") return toast.error("এই নম্বরে ইতিমধ্যে একজন কাস্টমার আছে");
      return toast.error(error.message);
    }
    toast.success(editingId ? "কাস্টমার আপডেট হয়েছে" : "কাস্টমার যোগ হয়েছে");
    setShowForm(false);
    setForm(emptyForm);
    setEditingId(null);
    setDuplicate(null);
    load();
  };

  const remove = async (c: Customer) => {
    const { error } = await (supabase as any).from("reseller_customers").delete().eq("id", c.id).eq("reseller_id", userId);
    if (error) return toast.error(error.message);
    toast.success("কাস্টমার মুছে ফেলা হয়েছে");
    setConfirmDeleteId(null);
    if (selectedId === c.id) setSelectedId(null);
    load();
  };

  return (
    <div className="bg-card rounded-lg border border-border p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display font-bold text-foreground">
          <Users className="h-5 w-5 text-primary" /> আমার কাস্টমার (CRM)
          <span className="text-xs font-normal text-muted-foreground">— {customers.length} জন</span>
        </h2>
        {!showForm && !selected && (
          <button
            onClick={openAdd}
            className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
          >
            <Plus className="h-4 w-4" /> কাস্টমার যোগ করুন
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : selected ? (
        /* ---- Customer detail: info + their orders ---- */
        <div>
          <button
            onClick={() => setSelectedId(null)}
            className="mb-3 flex items-center gap-1 text-xs font-medium text-primary"
          >
            <ChevronLeft className="h-4 w-4" /> সব কাস্টমার
          </button>
          <div className="rounded-lg border border-border bg-muted/40 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-base font-bold text-foreground">{selected.name}</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Phone className="h-3.5 w-3.5 shrink-0" /> {selected.phone}
                </p>
                {selected.city && (
                  <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5 shrink-0" /> {selected.city}
                    {selected.address ? ` — ${selected.address}` : ""}
                  </p>
                )}
                {!selected.city && selected.address && (
                  <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5 shrink-0" /> {selected.address}
                  </p>
                )}
                {selected.notes && <p className="mt-2 text-sm text-foreground">📝 {selected.notes}</p>}
                <p className="mt-2 text-xs text-muted-foreground">
                  যোগ হয়েছে: {new Date(selected.created_at).toLocaleDateString("bn-BD")}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => openEdit(selected)}
                  className="flex items-center gap-1 rounded-md bg-muted px-2.5 py-1.5 text-xs font-medium text-foreground"
                >
                  <Pencil className="h-3.5 w-3.5" /> এডিট
                </button>
                {confirmDeleteId === selected.id ? (
                  <>
                    <button
                      onClick={() => remove(selected)}
                      className="rounded-md bg-destructive px-2.5 py-1.5 text-xs font-semibold text-destructive-foreground"
                    >
                      মুছে ফেলুন?
                    </button>
                    <button
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-md bg-muted px-2.5 py-1.5 text-xs font-medium text-muted-foreground"
                    >
                      বাতিল
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => setConfirmDeleteId(selected.id)}
                    className="flex items-center gap-1 rounded-md bg-muted px-2.5 py-1.5 text-xs font-medium text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> মুছুন
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-muted/50 p-4 text-center">
              <p className="text-xl font-bold text-foreground">{selectedOrders.length}</p>
              <p className="text-xs text-muted-foreground mt-0.5">মোট অর্ডার</p>
            </div>
            <div className="rounded-lg bg-muted/50 p-4 text-center">
              <p className="text-xl font-bold text-success">{fmt(selectedTotal)}</p>
              <p className="text-xs text-muted-foreground mt-0.5">মোট কেনাকাটা</p>
            </div>
          </div>

          <h3 className="mt-5 mb-2 flex items-center gap-2 text-sm font-bold text-foreground">
            <ShoppingCart className="h-4 w-4 text-primary" /> অর্ডারের ইতিহাস
          </h3>
          {selectedOrders.length > 0 ? (
            <div className="space-y-2">
              {selectedOrders.map((o) => (
                <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/50 p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">{fmt(Number(o.total))}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(o.created_at).toLocaleDateString("bn-BD")} • অর্ডার #{o.id.slice(0, 8)}
                    </p>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[o.order_status] || "bg-muted text-muted-foreground"}`}>
                    {o.order_status}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-4 text-center text-sm text-muted-foreground">
              এই কাস্টমারের আপনার রেফারেল লিংকে এখনও কোনো অর্ডার নেই — অর্ডার এলে এখানে দেখা যাবে।
            </p>
          )}
        </div>
      ) : showForm ? (
        /* ---- Add / edit form ---- */
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground">{editingId ? "কাস্টমার এডিট করুন" : "নতুন কাস্টমার যোগ করুন"}</h3>
            <button
              onClick={() => { setShowForm(false); setDuplicate(null); }}
              className="rounded-md bg-muted p-1.5 text-muted-foreground"
              aria-label="বন্ধ করুন"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {duplicate && (
            <div className="mb-3 flex flex-wrap items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">এই নম্বরে ইতিমধ্যে একজন কাস্টমার আছে</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {duplicate.name} • {duplicate.phone}
                  {duplicate.city ? ` • ${duplicate.city}` : ""}
                </p>
                <button
                  onClick={() => { setShowForm(false); setDuplicate(null); setSelectedId(duplicate.id); }}
                  className="mt-2 rounded-md bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground"
                >
                  ওই কাস্টমারটি দেখুন
                </button>
              </div>
            </div>
          )}
          <div className="space-y-3">
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="কাস্টমারের নাম *"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="মোবাইল নম্বর * (01XXXXXXXXX)"
              inputMode="tel"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
            <input
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              placeholder="জেলা / শহর"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
            <textarea
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="ঠিকানা"
              rows={2}
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
            <textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="নোট (ঐচ্ছিক)"
              rows={2}
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
            <div className="flex flex-wrap gap-2">
              <button
                disabled={saving}
                onClick={save}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                {saving ? "সেভ হচ্ছে..." : editingId ? "আপডেট করুন" : "যোগ করুন"}
              </button>
              <button
                onClick={() => { setShowForm(false); setDuplicate(null); }}
                className="rounded-lg bg-muted px-4 py-2 text-sm font-medium text-foreground"
              >
                বাতিল
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* ---- Customer list ---- */
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="relative min-w-[min(180px,100%)] flex-1">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="নাম বা মোবাইল নম্বর খুঁজুন..."
                className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm text-foreground"
              />
            </div>
            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="rounded-lg border border-input bg-background px-2 py-2 text-sm text-foreground"
            >
              <option value="all">সব জেলা</option>
              {districts.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          {visible.length === 0 ? (
            <div className="py-8 text-center">
              <Users className="mx-auto mb-2 h-10 w-10 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">
                {customers.length === 0
                  ? "এখনও কোনো কাস্টমার যোগ করা হয়নি — উপরের বাটনে কাস্টমার যোগ করুন"
                  : "এই খোঁজে কোনো কাস্টমার পাওয়া যায়নি"}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {visible.map((c) => {
                const cOrders = ordersOf(c);
                const cTotal = cOrders.reduce((s, o) => s + Number(o.total), 0);
                return (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/50 p-3">
                    <button onClick={() => setSelectedId(c.id)} className="min-w-0 flex-1 text-left">
                      <p className="truncate text-sm font-medium text-foreground">{c.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {c.phone}
                        {c.city ? ` • ${c.city}` : ""}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {cOrders.length}টি অর্ডার • মোট {fmt(cTotal)}
                      </p>
                    </button>
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        onClick={() => openEdit(c)}
                        className="flex items-center gap-1 rounded-md bg-muted px-2 py-1.5 text-xs font-medium text-foreground"
                      >
                        <Pencil className="h-3.5 w-3.5" /> এডিট
                      </button>
                      {confirmDeleteId === c.id ? (
                        <>
                          <button
                            onClick={() => remove(c)}
                            className="rounded-md bg-destructive px-2 py-1.5 text-xs font-semibold text-destructive-foreground"
                          >
                            মুছে ফেলুন?
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-md bg-muted px-2 py-1.5 text-xs font-medium text-muted-foreground"
                          >
                            বাতিল
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteId(c.id)}
                          className="flex items-center gap-1 rounded-md bg-muted px-2 py-1.5 text-xs font-medium text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> মুছুন
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
