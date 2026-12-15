import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ChevronDown, ChevronUp, FileDown, Loader2, Printer, Search } from "lucide-react";
import { fetchResellerMoney, type ResellerMoney } from "@/lib/resellerBalances";
import {
  computeStatement,
  downloadCSV,
  printLedgerStatement,
  type LedgerTxn,
} from "@/lib/resellerStatement";

/**
 * Reseller programme phase 11: admin reseller management centre.
 *
 * One place to manage every reseller: search, status, the same
 * ledger-inclusive balance the reseller sees (via lib/resellerBalances),
 * and an expandable detail with registration data, order totals, the
 * P7 wallet ledger, withdrawals, coupons and CRM customer count.
 *
 * Status changes go through the EXISTING review_reseller_application
 * RPC (P2) — the same path as the Registrations queue — and wallet
 * adjustments through admin_adjust_reseller_wallet (P11 migration),
 * which appends to the immutable ledger. Nothing here writes money or
 * status tables directly.
 */

type Reg = {
  id: string;
  user_id: string;
  status: string;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  shop_name: string | null;
  facebook_page: string | null;
  experience: string | null;
  applicant_note: string | null;
  rejection_reason: string | null;
  reviewed_at: string | null;
  created_at: string;
};

type Detail = {
  txns: any[];
  withdrawals: any[];
  coupons: any[];
  customerCount: number;
};

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-warning/15 text-warning",
  under_review: "bg-info/15 text-info",
  approved: "bg-success/15 text-success",
  rejected: "bg-destructive/15 text-destructive",
  suspended: "bg-orange-500/15 text-orange-600",
  deactivated: "bg-muted text-muted-foreground",
};

const STATUS_LABEL: Record<string, string> = {
  pending: "পেন্ডিং",
  under_review: "রিভিউতে",
  approved: "অনুমোদিত",
  rejected: "বাতিল",
  suspended: "স্থগিত",
  deactivated: "বন্ধ",
};

const TXN_LABEL: Record<string, string> = {
  profit_credit: "অর্ডারের লাভ",
  profit_reversal: "লাভ ফেরত",
  admin_credit: "অ্যাডমিন ক্রেডিট",
  admin_debit: "অ্যাডমিন ডেবিট",
  withdrawal_hold: "উত্তোলন হোল্ড",
  withdrawal_release: "হোল্ড ফেরত",
  withdrawal_paid: "উত্তোলন পরিশোধ",
  commission_credit: "কমিশন জমা",
  commission_reversal: "কমিশন ফেরত",
  referral_bonus: "রেফারেল বোনাস",
};

const fmt = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;
const db = supabase as any;

export default function ResellerCentre({ onChanged }: { onChanged?: () => void }) {
  const [regs, setRegs] = useState<Reg[]>([]);
  const [profiles, setProfiles] = useState<Map<string, any>>(new Map());
  const [money, setMoney] = useState<Map<string, ResellerMoney>>(new Map());
  const [orderStats, setOrderStats] = useState<Map<string, { orders: number; sales: number }>>(new Map());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, Detail | "loading">>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [adjForms, setAdjForms] = useState<Record<string, { amount: string; note: string }>>({});

  const load = useCallback(async () => {
    const [{ data: regData }, moneyMap] = await Promise.all([
      db.from("reseller_registrations").select("*").order("created_at", { ascending: false }),
      fetchResellerMoney(),
    ]);
    const list = (regData as Reg[]) || [];
    setRegs(list);
    setMoney(moneyMap);

    const ids = list.map((r) => r.user_id);
    if (ids.length > 0) {
      const { data: profs } = await db.from("profiles").select("user_id, shop_name, full_name").in("user_id", ids);
      const pm = new Map<string, any>();
      (profs || []).forEach((p: any) => pm.set(p.user_id, p));
      setProfiles(pm);

      // Orders: reseller-placed (P6, orders.reseller_id) + referral
      // orders (referral_code = first 8 chars of the reseller's id).
      // Merged by order id so an order carrying both counts once.
      const prefixes = ids.map((id) => id.slice(0, 8));
      const [{ data: placed }, { data: referred }] = await Promise.all([
        db.from("orders").select("id, total, reseller_id").in("reseller_id", ids),
        db.from("orders").select("id, total, referral_code").in("referral_code", prefixes),
      ]);
      const refMap = new Map(prefixes.map((p, i) => [p, ids[i]]));
      const byOrder = new Map<string, { rid: string; total: number }>();
      (placed || []).forEach((o: any) => byOrder.set(o.id, { rid: o.reseller_id, total: Number(o.total || 0) }));
      (referred || []).forEach((o: any) => {
        if (byOrder.has(o.id)) return;
        const rid = refMap.get(o.referral_code);
        if (rid) byOrder.set(o.id, { rid, total: Number(o.total || 0) });
      });
      const stats = new Map<string, { orders: number; sales: number }>();
      byOrder.forEach(({ rid, total }) => {
        const cur = stats.get(rid) || { orders: 0, sales: 0 };
        cur.orders += 1;
        cur.sales += total;
        stats.set(rid, cur);
      });
      setOrderStats(stats);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const loadDetail = useCallback(async (reg: Reg, force = false) => {
    const uid = reg.user_id;
    if (!force && details[uid]) return;
    setDetails((d) => ({ ...d, [uid]: "loading" }));
    const [{ data: txns }, { data: wds }, { data: cps }, { count }] = await Promise.all([
      db.from("reseller_wallet_transactions").select("*").eq("reseller_id", uid).order("created_at", { ascending: false }).limit(30),
      db.from("reseller_withdrawals").select("*").eq("reseller_id", uid).order("requested_at", { ascending: false }).limit(10),
      db.from("coupons").select("*").eq("reseller_id", uid).order("created_at", { ascending: false }),
      db.from("reseller_customers").select("id", { count: "exact", head: true }).eq("reseller_id", uid),
    ]);
    setDetails((d) => ({
      ...d,
      [uid]: { txns: txns || [], withdrawals: wds || [], coupons: cps || [], customerCount: count || 0 },
    }));
  }, [details]);

  const toggleExpand = (reg: Reg) => {
    if (expanded === reg.user_id) {
      setExpanded(null);
    } else {
      setExpanded(reg.user_id);
      loadDetail(reg);
    }
  };

  const act = async (reg: Reg, action: string) => {
    setBusy(reg.id + action);
    const { error } = await db.rpc("review_reseller_application", {
      p_registration_id: reg.id,
      p_action: action,
      p_reason: null,
    });
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success("হয়ে গেছে — রিসেলারকে নোটিফিকেশন পাঠানো হয়েছে");
    load();
    onChanged?.();
  };

  const adjust = async (reg: Reg) => {
    const f = adjForms[reg.user_id] || { amount: "", note: "" };
    const amount = Number(f.amount);
    if (!amount || isNaN(amount)) return toast.error("সঠিক পরিমাণ দিন (ধনাত্মক = ক্রেডিট, ঋণাত্মক = ডেবিট)");
    if (!f.note.trim()) return toast.error("কারণ / নোট আবশ্যক");
    setBusy(reg.user_id + "adjust");
    const { error } = await db.rpc("admin_adjust_reseller_wallet", {
      p_reseller_id: reg.user_id,
      p_amount: amount,
      p_note: f.note.trim(),
    });
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success(`${fmt(amount)} ওয়ালেটে যোগ হয়েছে`);
    setAdjForms((s) => ({ ...s, [reg.user_id]: { amount: "", note: "" } }));
    // Drop the cached detail so the ledger list re-fetches with the new row.
    setDetails((d) => { const copy = { ...d }; delete copy[reg.user_id]; return copy; });
    await load();
    if (expanded === reg.user_id) loadDetail(reg, true);
    onChanged?.();
  };

  // P12: export the list exactly as filtered on screen (search +
  // status), with the same ledger-inclusive balances the rows show.
  const exportListCSV = () => {
    const esc = (v: unknown) => {
      const s = String(v ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines: string[] = [];
    lines.push("Mega Multi Shop - Reseller List");
    lines.push(`Generated,${new Date().toLocaleString()}`);
    lines.push("");
    lines.push("Name,Shop,Phone,Status,Joined,Orders,Total Sales (BDT),Commission Balance (BDT),Wallet Ledger (BDT),Total Balance (BDT)");
    filtered.forEach((r) => {
      const prof = profiles.get(r.user_id);
      const m = money.get(r.user_id);
      const os = orderStats.get(r.user_id) || { orders: 0, sales: 0 };
      lines.push(
        [
          esc(r.full_name || prof?.full_name || ""),
          esc(r.shop_name || prof?.shop_name || ""),
          esc(r.phone || ""),
          esc(STATUS_LABEL[r.status] || r.status),
          esc(new Date(r.created_at).toLocaleDateString()),
          os.orders,
          Math.round(os.sales),
          Math.round(m?.legacyAvailable || 0),
          Math.round(m?.ledger || 0),
          Math.round(m?.available || 0),
        ].join(",")
      );
    });
    downloadCSV(`reseller-list-${Date.now()}.csv`, lines);
    toast.success("রিসেলার তালিকা CSV ডাউনলোড হয়েছে");
  };

  // P12: all-time wallet statement for one reseller — full ledger
  // fetched oldest-first (the detail panel only holds the latest 30),
  // printed with the shared invoice-style print view.
  const printStatement = async (reg: Reg) => {
    setBusy(reg.user_id + "statement");
    const { data, error } = await db
      .from("reseller_wallet_transactions")
      .select("id, type, amount, balance_after, reference_type, note, created_at")
      .eq("reseller_id", reg.user_id)
      .order("created_at", { ascending: true })
      .limit(5000);
    setBusy(null);
    if (error) return toast.error(error.message);
    const prof = profiles.get(reg.user_id);
    const label = `${reg.full_name || prof?.full_name || "রিসেলার"}${(reg.shop_name || prof?.shop_name) ? ` • ${reg.shop_name || prof?.shop_name}` : ""}`;
    const m = money.get(reg.user_id);
    printLedgerStatement({
      resellerLabel: label,
      periodLabel: "সব সময়",
      statement: computeStatement((data as LedgerTxn[]) || [], { from: null, to: null }),
      summaryLines: [
        { label: "কমিশন ব্যালেন্স (লিগ্যাসি)", value: fmt(m?.legacyAvailable || 0) },
        { label: "ওয়ালেট লেজার", value: fmt(m?.ledger || 0) },
        { label: "মোট ব্যালেন্স", value: fmt(m?.available || 0) },
      ],
    });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return regs.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      const prof = profiles.get(r.user_id);
      const hay = [r.full_name, r.shop_name, r.phone, prof?.full_name, prof?.shop_name, r.user_id]
        .filter(Boolean).join(" ").toLowerCase();
      return hay.includes(q);
    });
  }, [regs, profiles, search, statusFilter]);

  const statuses = useMemo(() => {
    const counts = new Map<string, number>();
    regs.forEach((r) => counts.set(r.status, (counts.get(r.status) || 0) + 1));
    return counts;
  }, [regs]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  const btn = "px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-opacity hover:opacity-85 disabled:opacity-50";
  const input = "px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring";

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নাম, দোকান বা ফোন নম্বর দিয়ে খুঁজুন…"
            className={`${input} w-full pl-9`}
          />
        </div>
        <button
          onClick={exportListCSV}
          className="shrink-0 px-3 py-2 rounded-lg bg-success text-success-foreground text-sm font-medium flex items-center gap-1.5 hover:opacity-90"
        >
          <FileDown className="w-4 h-4" /> CSV ({filtered.length})
        </button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 sm:flex-wrap sm:overflow-visible">
        <button onClick={() => setStatusFilter("all")}
          className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors ${statusFilter === "all" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
          সব ({regs.length})
        </button>
        {Object.keys(STATUS_LABEL).map((s) => (statuses.get(s) || 0) > 0 && (
          <button key={s} onClick={() => setStatusFilter(s)}
            className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors ${statusFilter === s ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
            {STATUS_LABEL[s]} ({statuses.get(s)})
          </button>
        ))}
      </div>

      {filtered.map((r) => {
        const prof = profiles.get(r.user_id);
        const name = r.full_name || prof?.full_name || "নাম দেয়নি";
        const shop = r.shop_name || prof?.shop_name || null;
        const m = money.get(r.user_id);
        const os = orderStats.get(r.user_id) || { orders: 0, sales: 0 };
        const detail = details[r.user_id];
        const adj = adjForms[r.user_id] || { amount: "", note: "" };
        const isOpen = expanded === r.user_id;
        return (
          <div key={r.id} className="rounded-lg border border-border bg-card p-3">
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">
                  {name}{shop && <span className="font-normal text-muted-foreground"> • {shop}</span>}
                </p>
                <p className="text-xs text-muted-foreground">
                  {r.phone || "—"} • যোগদান {new Date(r.created_at).toLocaleDateString("bn-BD")} • {os.orders}টি অর্ডার • বিক্রি {fmt(os.sales)}
                </p>
                <p className="text-xs mt-0.5">
                  <span className="text-muted-foreground">মোট ব্যালেন্স: </span>
                  <span className="font-bold text-success">{fmt(m?.available || 0)}</span>
                  <span className="text-muted-foreground"> (কমিশন {fmt(m?.legacyAvailable || 0)} + লেজার {fmt(m?.ledger || 0)})</span>
                </p>
              </div>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[r.status] || "bg-muted text-muted-foreground"}`}>
                {STATUS_LABEL[r.status] || r.status}
              </span>
              <button onClick={() => toggleExpand(r)} className="p-1 text-muted-foreground hover:text-foreground" aria-label="বিস্তারিত">
                {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              {r.status === "approved" && (
                <>
                  <button disabled={busy !== null} onClick={() => act(r, "suspend")} className={`${btn} bg-orange-500/15 text-orange-600`}>Suspend</button>
                  <button disabled={busy !== null} onClick={() => act(r, "deactivate")} className={`${btn} bg-muted text-muted-foreground`}>Deactivate</button>
                </>
              )}
              {r.status === "suspended" && (
                <>
                  <button disabled={busy !== null} onClick={() => act(r, "reactivate")} className={`${btn} bg-success/15 text-success`}>Reactivate</button>
                  <button disabled={busy !== null} onClick={() => act(r, "deactivate")} className={`${btn} bg-muted text-muted-foreground`}>Deactivate</button>
                </>
              )}
              {(r.status === "deactivated" || r.status === "rejected") && (
                <button disabled={busy !== null} onClick={() => act(r, "reactivate")} className={`${btn} bg-success/15 text-success`}>Reactivate</button>
              )}
              {(r.status === "pending" || r.status === "under_review") && (
                <span className="text-[11px] text-muted-foreground">আবেদন রিভিউ করতে Registrations ট্যাব ব্যবহার করুন</span>
              )}
              {busy?.startsWith(r.id) && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
            </div>

            {isOpen && (
              <div className="mt-3 space-y-4 border-t border-border pt-3">
                {detail === "loading" || !detail ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> লোড হচ্ছে…
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                      <p>📧 {r.email || "—"}</p>
                      <p>📱 {r.phone || "—"}</p>
                      <p>📍 {r.address || "—"}{r.city ? `, ${r.city}` : ""}</p>
                      <p>📘 {r.facebook_page || "—"}</p>
                      <p>💼 অভিজ্ঞতা: {r.experience || "—"}</p>
                      <p>👥 CRM কাস্টমার: {detail.customerCount} জন</p>
                      {r.applicant_note && <p className="sm:col-span-2">📝 {r.applicant_note}</p>}
                      {r.status === "rejected" && r.rejection_reason && (
                        <p className="sm:col-span-2 text-destructive">বাতিলের কারণ: {r.rejection_reason}</p>
                      )}
                      <p className="font-mono text-[10px]">user: {r.user_id}</p>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold text-foreground mb-1.5">💰 ওয়ালেট অ্যাডজাস্টমেন্ট (লেজারে এন্ট্রি হবে)</h4>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input type="number" placeholder="পরিমাণ ৳ (+ ক্রেডিট / − ডেবিট)" value={adj.amount}
                          onChange={(e) => setAdjForms((s) => ({ ...s, [r.user_id]: { ...adj, amount: e.target.value } }))}
                          className={`${input} sm:w-52`} />
                        <input placeholder="কারণ / নোট (আবশ্যক)" value={adj.note}
                          onChange={(e) => setAdjForms((s) => ({ ...s, [r.user_id]: { ...adj, note: e.target.value } }))}
                          className={`${input} flex-1`} />
                        <button disabled={busy !== null} onClick={() => adjust(r)}
                          className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50">
                          যোগ করুন
                        </button>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1">বর্তমান লেজার ব্যালেন্স: {fmt(m?.ledger || 0)} — ডেবিট এর বেশি হতে পারবে না।</p>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <h4 className="text-xs font-bold text-foreground">📒 ওয়ালেট লেজার (সর্বশেষ {detail.txns.length}টি)</h4>
                        <button
                          onClick={() => printStatement(r)}
                          disabled={busy !== null}
                          className="px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 flex items-center gap-1.5"
                        >
                          {busy === r.user_id + "statement" ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Printer className="w-3.5 h-3.5" />
                          )}
                          পূর্ণ স্টেটমেন্ট প্রিন্ট
                        </button>
                      </div>
                      {detail.txns.length === 0 && <p className="text-xs text-muted-foreground">কোনো লেজার এন্ট্রি নেই</p>}
                      <div className="space-y-1">
                        {detail.txns.map((t: any) => (
                          <div key={t.id} className="flex items-center gap-2 text-xs">
                            <span className="text-muted-foreground whitespace-nowrap">{new Date(t.created_at).toLocaleDateString("bn-BD")}</span>
                            <span className="flex-1 min-w-0 truncate text-foreground">{TXN_LABEL[t.type] || t.type}{t.note ? ` — ${t.note}` : ""}</span>
                            <span className={`font-bold whitespace-nowrap ${Number(t.amount) >= 0 ? "text-success" : "text-destructive"}`}>
                              {Number(t.amount) >= 0 ? "+" : ""}{fmt(Number(t.amount))}
                            </span>
                            <span className="text-muted-foreground whitespace-nowrap">ব্যাল: {fmt(Number(t.balance_after))}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold text-foreground mb-1.5">🏧 উত্তোলনের ইতিহাস (সর্বশেষ {detail.withdrawals.length}টি)</h4>
                      {detail.withdrawals.length === 0 && <p className="text-xs text-muted-foreground">কোনো উত্তোলন নেই</p>}
                      <div className="space-y-1">
                        {detail.withdrawals.map((w: any) => (
                          <div key={w.id} className="flex items-center gap-2 text-xs">
                            <span className="text-muted-foreground whitespace-nowrap">{new Date(w.requested_at).toLocaleDateString("bn-BD")}</span>
                            <span className="flex-1 min-w-0 truncate text-foreground">{w.payment_method || "—"} {w.payment_details || ""}</span>
                            <span className="font-bold whitespace-nowrap">{fmt(Number(w.amount))}</span>
                            <span className="text-muted-foreground whitespace-nowrap">{w.status}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold text-foreground mb-1.5">🎟️ রিসেলারের কুপন ({detail.coupons.length}টি)</h4>
                      {detail.coupons.length === 0 && <p className="text-xs text-muted-foreground">কোনো কুপন নেই</p>}
                      <div className="flex flex-wrap gap-1.5">
                        {detail.coupons.map((c: any) => (
                          <span key={c.id} className="px-2 py-1 rounded-lg bg-muted text-xs">
                            <span className="font-bold">{c.code}</span> — {c.discount_type === "percent" ? `${c.value}%` : fmt(Number(c.value))}
                            {" "}· ব্যবহার {c.used_count ?? 0}{c.max_uses ? `/${c.max_uses}` : ""} · {c.is_active ? "চালু" : "বন্ধ"}
                          </span>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}

      {filtered.length === 0 && (
        <p className="py-8 text-center text-sm text-muted-foreground">কোনো রিসেলার পাওয়া যায়নি</p>
      )}
    </div>
  );
}
