import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { BadgePercent, FileDown, Loader2 } from "lucide-react";
import { approveDueCommissions, commissionStatusLabel, logAdminAction } from "@/lib/resellerProgram";
import { downloadCSV } from "@/lib/resellerStatement";

/**
 * Unit D: commission management — lifecycle list (pending/approved/
 * reversed), approve-due (RPC; admin approves all due), CSV export.
 * No manual reverse: reversal is order-driven (cancel/return/refund).
 */

const db = supabase as any;

type Commission = {
  id: string;
  reseller_id: string;
  order_id: string | null;
  commission_amount: number;
  status: string;
  rate_percent: number | null;
  eligible_amount: number | null;
  earning_model: string | null;
  approved_at: string | null;
  reversed_at: string | null;
  created_at: string;
};

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-warning/15 text-warning",
  approved: "bg-success/15 text-success",
  reversed: "bg-destructive/15 text-destructive",
};

const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export default function ResellerCommissions() {
  const [rows, setRows] = useState<Commission[]>([]);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [filter, setFilter] = useState<string>("all");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data } = await db.from("reseller_commissions").select("*")
      .order("created_at", { ascending: false }).limit(500);
    const list = (data as Commission[]) || [];
    setRows(list);
    const ids = Array.from(new Set(list.map((r) => r.reseller_id)));
    if (ids.length) {
      const { data: profs } = await db.from("profiles").select("user_id, shop_name, full_name").in("user_id", ids);
      const m = new Map<string, string>();
      (profs || []).forEach((p: any) => m.set(p.user_id, p.shop_name || p.full_name || p.user_id.slice(0, 8)));
      setNames(m);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const approveDue = async () => {
    setBusy(true);
    const n = await approveDueCommissions();
    setBusy(false);
    void logAdminAction("commissions_approve_due", "reseller_commission", null, { approved_count: n });
    toast.success(n > 0 ? `${n}টি কমিশন অনুমোদিত হয়ে ওয়ালেটে গেছে` : "অনুমোদনের মতো কোনো কমিশন এখন বাকি নেই");
    load();
  };

  const exportCsv = () => {
    const head = ["date", "reseller", "reseller_id", "order_id", "eligible_amount_excl_delivery", "rate_percent", "commission_amount", "status", "earning_model", "approved_at", "reversed_at"];
    const lines = [head.join(",")].concat(rows.map((r) => [
      r.created_at, names.get(r.reseller_id) || "", r.reseller_id, r.order_id || "",
      r.eligible_amount ?? "", r.rate_percent ?? "", r.commission_amount,
      r.status, r.earning_model || "", r.approved_at || "", r.reversed_at || "",
    ].map(csvCell).join(",")));
    downloadCSV(`reseller-commissions-${new Date().toISOString().slice(0, 10)}.csv`, lines);
  };

  const visible = rows.filter((r) => filter === "all" || r.status === filter);
  const totals = {
    pending: rows.filter((r) => r.status === "pending").reduce((s, r) => s + Number(r.commission_amount || 0), 0),
    approved: rows.filter((r) => r.status === "approved").reduce((s, r) => s + Number(r.commission_amount || 0), 0),
    reversed: rows.filter((r) => r.status === "reversed").reduce((s, r) => s + Number(r.commission_amount || 0), 0),
  };

  if (loading) return <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-primary text-primary-foreground shadow-md shadow-orange-500/25"><BadgePercent className="h-4 w-4" /></span>
        <h3 className="text-sm font-bold text-foreground">কমিশন ব্যবস্থাপনা</h3>
        <span className="ml-auto flex flex-wrap gap-2">
          <button onClick={approveDue} disabled={busy} className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 flex items-center gap-1.5">
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} মেয়াদ পূর্ণ কমিশন অনুমোদন করুন
          </button>
          <button onClick={exportCsv} className="px-3 py-1.5 rounded-lg bg-muted text-muted-foreground hover:text-foreground text-xs font-semibold flex items-center gap-1.5">
            <FileDown className="h-3.5 w-3.5" /> CSV রপ্তানি
          </button>
        </span>
      </div>
      <p className="text-[11px] text-muted-foreground">
        অপেক্ষমাণ ৳{totals.pending.toLocaleString()} • অনুমোদিত ৳{totals.approved.toLocaleString()} • ফেরত নেওয়া ৳{totals.reversed.toLocaleString()}।
        যোগ্য পরিমাণে ডেলিভারি চার্জ ধরা হয় না। ফেরত (রিভার্সাল) শুধু অর্ডার বাতিল/ফেরত/রিফান্ড হলেই হয় — হাতে করা যায় না।
      </p>
      <div className="flex flex-wrap gap-1.5">
        {[["all", "সব"], ["pending", "অপেক্ষমাণ"], ["approved", "অনুমোদিত"], ["reversed", "ফেরত নেওয়া"]].map(([v, label]) => (
          <button key={v} onClick={() => setFilter(v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium ${filter === v ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
            {label} ({v === "all" ? rows.length : rows.filter((r) => r.status === v).length})
          </button>
        ))}
      </div>
      <div className="mms-admin-card bg-card border border-border rounded-xl overflow-x-auto">
        <table className="w-full text-sm min-w-[760px]">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-left">
              <th className="p-3 font-medium text-muted-foreground">রিসেলার</th>
              <th className="p-3 font-medium text-muted-foreground">অর্ডার</th>
              <th className="p-3 text-right font-medium text-muted-foreground">যোগ্য পরিমাণ</th>
              <th className="p-3 text-right font-medium text-muted-foreground">হার</th>
              <th className="p-3 text-right font-medium text-muted-foreground">কমিশন</th>
              <th className="p-3 font-medium text-muted-foreground">অবস্থা</th>
              <th className="p-3 font-medium text-muted-foreground">তারিখ</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0">
                <td className="p-3"><p className="font-medium text-foreground">{names.get(r.reseller_id) || r.reseller_id.slice(0, 8)}</p>
                  <p className="text-[11px] text-muted-foreground">{r.earning_model === "fixed_percent" ? "নির্দিষ্ট %" : "লাভের মডেল"}</p></td>
                <td className="p-3 font-mono text-xs text-muted-foreground">{r.order_id ? r.order_id.slice(0, 8) : "—"}</td>
                <td className="p-3 text-right">{r.eligible_amount != null ? `৳${Number(r.eligible_amount).toLocaleString()}` : "—"}</td>
                <td className="p-3 text-right">{r.rate_percent != null ? `${r.rate_percent}%` : "—"}</td>
                <td className="p-3 text-right font-semibold text-foreground">৳{Number(r.commission_amount).toLocaleString()}</td>
                <td className="p-3"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[r.status] || "bg-muted text-muted-foreground"}`}>{commissionStatusLabel(r.status)}</span></td>
                <td className="p-3 text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString("bn-BD")}</td>
              </tr>
            ))}
            {visible.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">কোনো কমিশন নেই</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
