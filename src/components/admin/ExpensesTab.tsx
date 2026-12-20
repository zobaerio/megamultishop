import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Admin modernization Unit C — Expenses CRUD.
 *
 * Real rows only, from the `expenses` table (built by the DB unit in
 * parallel): expenses(id, title, category, amount, expense_date, note,
 * created_by, created_at, updated_at) with admin RLS. The table is not
 * in the generated Database types yet, so queries go through an `any`
 * cast — same pattern as CouponsTab.
 */

interface Expense {
  id: string;
  title: string;
  category: string;
  amount: number;
  expense_date: string;
  note: string | null;
  created_at?: string;
}

const db = supabase as any;

const PRESET_CATEGORIES = [
  "Product Purchase",
  "Delivery / Courier",
  "Packaging",
  "Marketing / Ads",
  "Salary",
  "Rent",
  "Utilities",
  "Transport",
  "Office",
  "Other",
];

const CUSTOM = "__custom__";

const fmtMoney = (n: number): string =>
  `${n < 0 ? "−" : ""}৳${Math.round(Math.abs(n)).toLocaleString("en-US")}`;

/** Local (not UTC) today as YYYY-MM-DD for the date input default. */
function todayLocal(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function monthLabel(yyyyMm: string): string {
  const d = new Date(`${yyyyMm}-01T00:00:00`);
  return Number.isNaN(d.getTime())
    ? yyyyMm
    : d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

function fmtDate(yyyyMmDd: string): string {
  const d = new Date(`${yyyyMmDd.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? yyyyMmDd
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

const cardClass = "min-w-0 rounded-xl border border-neutral-200 bg-white shadow-sm";
const inputClass =
  "w-full min-w-0 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-[#FF4B12]/50";
const labelClass = "mb-1 block text-[11px] font-medium text-neutral-500";

export default function ExpensesTab() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState<string>("all");

  // Form state (add + edit share one form).
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [categoryChoice, setCategoryChoice] = useState(PRESET_CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(todayLocal());
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    // Page through in 1000-row batches (PostgREST cap) so the summary
    // totals stay exact however many entries accumulate.
    const data: any[] = [];
    let fetchError: any = null;
    for (let from = 0; ; from += 1000) {
      const res = await db
        .from("expenses")
        .select("id, title, category, amount, expense_date, note, created_at")
        .order("expense_date", { ascending: false })
        .order("created_at", { ascending: false })
        .range(from, from + 999);
      if (res.error) {
        fetchError = res.error;
        break;
      }
      data.push(...(res.data || []));
      if (!res.data || res.data.length < 1000) break;
    }
    if (fetchError) {
      setExpenses([]);
      setError(fetchError.message || "খরচের হিসাব লোড করা যায়নি");
    } else {
      setExpenses(
        (data || []).map((r: any) => ({
          id: String(r.id),
          title: r.title || "",
          category: r.category || "Other",
          amount: Number(r.amount) || 0,
          expense_date: String(r.expense_date || "").slice(0, 10),
          note: r.note ?? null,
          created_at: r.created_at,
        })),
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const thisMonth = todayLocal().slice(0, 7);
  const totalExpenses = useMemo(
    () => expenses.reduce((s, e) => s + e.amount, 0),
    [expenses],
  );
  const thisMonthExpenses = useMemo(
    () =>
      expenses
        .filter((e) => e.expense_date.startsWith(thisMonth))
        .reduce((s, e) => s + e.amount, 0),
    [expenses, thisMonth],
  );

  const months = useMemo(() => {
    const set = new Set<string>();
    expenses.forEach((e) => {
      if (/^\d{4}-\d{2}/.test(e.expense_date)) set.add(e.expense_date.slice(0, 7));
    });
    return Array.from(set).sort().reverse();
  }, [expenses]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(PRESET_CATEGORIES);
    expenses.forEach((e) => {
      if (e.category) set.add(e.category);
    });
    return Array.from(set);
  }, [expenses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (monthFilter !== "all" && !e.expense_date.startsWith(monthFilter)) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        (e.note || "").toLowerCase().includes(q)
      );
    });
  }, [expenses, search, monthFilter]);

  const filteredTotal = useMemo(
    () => filtered.reduce((s, e) => s + e.amount, 0),
    [filtered],
  );

  const resetForm = useCallback(() => {
    setEditingId(null);
    setTitle("");
    setCategoryChoice(PRESET_CATEGORIES[0]);
    setCustomCategory("");
    setAmount("");
    setExpenseDate(todayLocal());
    setNote("");
  }, []);

  const startEdit = (e: Expense) => {
    setEditingId(e.id);
    setTitle(e.title);
    if (PRESET_CATEGORIES.includes(e.category) || categoryOptions.includes(e.category)) {
      setCategoryChoice(e.category);
      setCustomCategory("");
    } else {
      setCategoryChoice(CUSTOM);
      setCustomCategory(e.category);
    }
    setAmount(String(e.amount));
    setExpenseDate(e.expense_date || todayLocal());
    setNote(e.note || "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const cleanTitle = title.trim();
    const category =
      categoryChoice === CUSTOM ? customCategory.trim() : categoryChoice.trim();
    const amt = Number(amount);
    if (!cleanTitle) return toast.error("খরচের শিরোনাম দিন (Title)");
    if (!category) return toast.error("ক্যাটাগরি দিন (Category)");
    if (!Number.isFinite(amt) || amt <= 0) return toast.error("সঠিক পরিমাণ দিন (Amount ৳)");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) return toast.error("তারিখ দিন (Date)");

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        title: cleanTitle,
        category,
        amount: amt,
        expense_date: expenseDate,
        note: note.trim() || null,
      };
      let result;
      if (editingId) {
        result = await db.from("expenses").update(payload).eq("id", editingId);
      } else {
        // created_by is best-effort: stamp the signed-in admin when we
        // can read the session; RLS remains the real gate.
        try {
          const { data: auth } = await supabase.auth.getUser();
          if (auth?.user?.id) payload.created_by = auth.user.id;
        } catch {
          // ignore — insert without created_by
        }
        result = await db.from("expenses").insert(payload);
      }
      if (result.error) {
        toast.error(result.error.message || "সেভ করা যায়নি");
        return;
      }
      toast.success(editingId ? "খরচ আপডেট হয়েছে" : "খরচ যোগ হয়েছে");
      resetForm();
      await load();
    } finally {
      setSaving(false);
    }
  };

  const remove = async (e: Expense) => {
    if (!confirm(`"${e.title}" (${fmtMoney(e.amount)}) মুছে ফেলবেন?`)) return;
    setDeletingId(e.id);
    const { error: deleteError } = await db.from("expenses").delete().eq("id", e.id);
    setDeletingId(null);
    if (deleteError) return toast.error(deleteError.message || "মুছতে পারা যায়নি");
    toast.success("খরচ মুছে ফেলা হয়েছে");
    if (editingId === e.id) resetForm();
    await load();
  };

  const summaryCards = [
    {
      label: "Total Expenses",
      sub: "মোট খরচ",
      value: fmtMoney(totalExpenses),
      icon: Wallet,
      color: "#F32D45",
    },
    {
      label: "This Month",
      sub: `${monthLabel(thisMonth)}-এর খরচ`,
      value: fmtMoney(thisMonthExpenses),
      icon: CalendarDays,
      color: "#FF4B12",
    },
    {
      label: "Expense Entries",
      sub: "মোট এন্ট্রি",
      value: expenses.length.toLocaleString("en-US"),
      icon: ReceiptText,
      color: "#FF4B12",
    },
  ];

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      {/* ── Summary ── */}
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3 sm:gap-4">
        {summaryCards.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className={`${cardClass} p-4 sm:p-5`}>
              <span
                className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-lg"
                style={{ backgroundColor: `${s.color}1A`, color: s.color }}
              >
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              {loading ? (
                <Skeleton className="h-7 w-24" />
              ) : (
                <p className="break-words text-lg font-bold leading-tight text-neutral-900 sm:text-2xl">
                  {s.value}
                </p>
              )}
              <p className="text-xs font-medium text-neutral-500 sm:text-sm">{s.label}</p>
              <p className="text-[11px] text-neutral-500">{s.sub}</p>
            </div>
          );
        })}
      </div>

      {/* ── Add / edit form ── */}
      <form onSubmit={submit} className={`${cardClass} p-4 sm:p-5`}>
        <h3 className="mb-3 font-display text-sm font-bold text-neutral-900 sm:text-base">
          {editingId ? "খরচ এডিট করুন (Edit Expense)" : "নতুন খরচ যোগ করুন (Add Expense)"}
        </h3>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="min-w-0">
            <label className={labelClass} htmlFor="expense-title">Title *</label>
            <input
              id="expense-title"
              className={inputClass}
              placeholder="যেমন: কুরিয়ার বিল"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
            />
          </div>
          <div className="min-w-0">
            <label className={labelClass} htmlFor="expense-category">Category *</label>
            <select
              id="expense-category"
              className={inputClass}
              value={categoryChoice}
              onChange={(e) => setCategoryChoice(e.target.value)}
            >
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              <option value={CUSTOM}>＋ Custom category…</option>
            </select>
            {categoryChoice === CUSTOM && (
              <input
                className={`${inputClass} mt-2`}
                placeholder="নিজের ক্যাটাগরির নাম লিখুন"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                maxLength={80}
                aria-label="Custom category"
              />
            )}
          </div>
          <div className="min-w-0">
            <label className={labelClass} htmlFor="expense-amount">Amount (৳) *</label>
            <input
              id="expense-amount"
              className={inputClass}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="min-w-0">
            <label className={labelClass} htmlFor="expense-date">Date *</label>
            <input
              id="expense-date"
              className={inputClass}
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
            />
          </div>
          <div className="min-w-0 sm:col-span-2">
            <label className={labelClass} htmlFor="expense-note">Note (optional)</label>
            <input
              id="expense-note"
              className={inputClass}
              placeholder="অতিরিক্ত তথ্য থাকলে লিখুন"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
            />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF4B12] px-4 py-2 text-sm font-bold text-white transition-opacity hover:opacity-85 disabled:opacity-50"
          >
            {editingId ? <Pencil className="h-4 w-4" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
            {saving ? "সেভ হচ্ছে…" : editingId ? "আপডেট করুন" : "খরচ যোগ করুন"}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-4 py-2 text-sm font-semibold text-neutral-500 transition-colors hover:text-neutral-900"
            >
              <X className="h-4 w-4" aria-hidden /> বাতিল (Cancel)
            </button>
          )}
        </div>
      </form>

      {/* ── Search / month filter ── */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500"
            aria-hidden
          />
          <input
            className={`${inputClass} pl-9`}
            placeholder="খরচ খুঁজুন — title, category বা note দিয়ে…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search expenses"
          />
        </div>
        <select
          className={`${inputClass} sm:w-52`}
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          aria-label="Filter by month"
        >
          <option value="all">সব মাস (All months)</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {monthLabel(m)}
            </option>
          ))}
        </select>
      </div>

      {/* ── List ── */}
      <section className={`${cardClass} p-4 sm:p-5`}>
        <div className="mb-3 flex flex-wrap items-baseline gap-2">
          <h3 className="font-display text-sm font-bold text-neutral-900 sm:text-base">
            খরচের তালিকা (Expenses)
          </h3>
          {!loading && !error && (
            <p className="text-[11px] text-neutral-500 sm:text-xs">
              {filtered.length.toLocaleString("en-US")}টি এন্ট্রি · মোট {fmtMoney(filteredTotal)}
              {monthFilter !== "all" ? ` · ${monthLabel(monthFilter)}` : ""}
            </p>
          )}
        </div>

        {loading ? (
          <div className="space-y-2" aria-label="খরচ লোড হচ্ছে">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-14 rounded-lg" />
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <AlertTriangle className="h-6 w-6 text-[#F32D45]" aria-hidden />
            <p className="text-sm font-semibold text-neutral-900">খরচের হিসাব লোড করা যায়নি</p>
            <p className="max-w-md break-words text-xs text-neutral-500">{error}</p>
            <button
              onClick={load}
              className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-[#FF4B12] px-3.5 py-2 text-xs font-bold text-white transition-opacity hover:opacity-85"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> আবার চেষ্টা করুন (Retry)
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 rounded-lg border border-dashed border-neutral-200 px-4 py-8 text-center">
            <ReceiptText className="h-5 w-5 text-neutral-400" aria-hidden />
            <p className="text-sm text-neutral-500">
              {expenses.length === 0
                ? "এখনো কোনো খরচ যোগ করা হয়নি — উপরের ফর্ম থেকে প্রথম খরচটি যোগ করুন।"
                : "এই খোঁজ / মাসের জন্য কোনো খরচ পাওয়া যায়নি।"}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[620px] text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-left text-[11px] uppercase tracking-wide text-neutral-500">
                    <th className="py-2 pr-3 font-semibold">Title</th>
                    <th className="py-2 pr-3 font-semibold">Category</th>
                    <th className="py-2 pr-3 font-semibold">Date</th>
                    <th className="py-2 pr-3 text-right font-semibold">Amount</th>
                    <th className="py-2 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((e) => (
                    <tr key={e.id} className="border-b border-neutral-200/70 last:border-0">
                      <td className="max-w-[260px] py-2.5 pr-3">
                        <span className="block truncate font-medium text-neutral-900">{e.title}</span>
                        {e.note && (
                          <span className="block truncate text-[11px] text-neutral-500">{e.note}</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="inline-block max-w-[160px] truncate rounded-full bg-[#FF4B12]/10 px-2 py-0.5 text-[11px] font-semibold text-[#FF4B12]">
                          {e.category}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-3 text-xs text-neutral-500">
                        {fmtDate(e.expense_date)}
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-3 text-right font-bold text-neutral-900">
                        {fmtMoney(e.amount)}
                      </td>
                      <td className="whitespace-nowrap py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => startEdit(e)}
                          className="mr-1 inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-semibold text-neutral-500 transition-colors hover:text-neutral-900"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(e)}
                          disabled={deletingId === e.id}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#F32D45]/30 px-2.5 py-1.5 text-xs font-semibold text-[#F32D45] transition-colors hover:bg-[#F32D45]/10 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                          {deletingId === e.id ? "মুছছে…" : "Delete"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked rows — no horizontal overflow */}
            <ul className="divide-y divide-neutral-200/70 md:hidden">
              {filtered.map((e) => (
                <li key={e.id} className="min-w-0 py-3">
                  <div className="flex items-baseline gap-2">
                    <span className="min-w-0 flex-1 break-words text-sm font-semibold text-neutral-900">
                      {e.title}
                    </span>
                    <span className="shrink-0 text-sm font-bold text-neutral-900">
                      {fmtMoney(e.amount)}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-neutral-500">
                    <span className="max-w-full truncate rounded-full bg-[#FF4B12]/10 px-2 py-0.5 font-semibold text-[#FF4B12]">
                      {e.category}
                    </span>
                    <span>{fmtDate(e.expense_date)}</span>
                  </div>
                  {e.note && (
                    <p className="mt-1 break-words text-xs text-neutral-500">{e.note}</p>
                  )}
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(e)}
                      className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-semibold text-neutral-500"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(e)}
                      disabled={deletingId === e.id}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#F32D45]/30 px-2.5 py-1.5 text-xs font-semibold text-[#F32D45] disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      {deletingId === e.id ? "মুছছে…" : "Delete"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
