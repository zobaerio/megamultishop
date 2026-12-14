import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { FileDown, Loader2, Store } from "lucide-react";
import { logAdminAction } from "@/lib/resellerProgram";
import { downloadCSV } from "@/lib/resellerStatement";

/**
 * Unit D: store management — every reseller shop (username, store
 * name, own-product count, sales), suspend/reactivate toggle
 * (profiles.is_suspended + audit log), recent reseller orders,
 * wallet transactions list, withdrawals CSV export.
 */

const db = supabase as any;
const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

type Shop = {
  user_id: string;
  shop_name: string | null;
  full_name: string | null;
  username: string | null;
  is_suspended: boolean;
  products: number;
  orders: number;
  sales: number;
};

export default function ResellerStores() {
  const [shops, setShops] = useState<Shop[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [txns, setTxns] = useState<any[]>([]);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data: roleRows } = await db.from("user_roles").select("user_id").eq("role", "reseller");
    const ids = (roleRows || []).map((r: any) => r.user_id);
    const [{ data: recentOrders }, { data: recentTxns }] = await Promise.all([
      db.from("orders").select("id, total, status, reseller_id, referral_code, created_at")
        .or("reseller_id.not.is.null,referral_code.not.is.null")
        .order("created_at", { ascending: false }).limit(30),
      db.from("reseller_wallet_transactions").select("*").order("created_at", { ascending: false }).limit(30),
    ]);
    setOrders(recentOrders || []);
    setTxns(recentTxns || []);
    if (ids.length === 0) { setShops([]); setLoading(false); return; }

    const prefixes = ids.map((id: string) => id.slice(0, 8));
    const [{ data: profs }, { data: ownProducts }, { data: placed }, { data: referred }] = await Promise.all([
      db.from("profiles").select("user_id, shop_name, full_name, username, is_suspended").in("user_id", ids),
      db.from("products").select("id, reseller_id").in("reseller_id", ids),
      db.from("orders").select("id, total, reseller_id").in("reseller_id", ids),
      db.from("orders").select("id, total, referral_code").in("referral_code", prefixes),
    ]);
    const nameMap = new Map<string, string>();
    (profs || []).forEach((p: any) => nameMap.set(p.user_id, p.shop_name || p.full_name || p.user_id.slice(0, 8)));
    setNames(nameMap);

    const productCount = new Map<string, number>();
    (ownProducts || []).forEach((p: any) => productCount.set(p.reseller_id, (productCount.get(p.reseller_id) || 0) + 1));
    const seen = new Set<string>();
    const sales = new Map<string, { orders: number; sales: number }>();
    const add = (rid: string, o: any) => {
      if (seen.has(o.id)) return;
      seen.add(o.id);
      const cur = sales.get(rid) || { orders: 0, sales: 0 };
      cur.orders += 1; cur.sales += Number(o.total || 0);
      sales.set(rid, cur);
    };
    (placed || []).forEach((o: any) => add(o.reseller_id, o));
    const refMap = new Map<string, string>();
    ids.forEach((id: string) => refMap.set(id.slice(0, 8), id));
    (referred || []).forEach((o: any) => { const rid = refMap.get(o.referral_code); if (rid) add(rid, o); });

    setShops(ids.map((id: string) => {
      const p = (profs || []).find((x: any) => x.user_id === id);
      const s = sales.get(id) || { orders: 0, sales: 0 };
      return {
        user_id: id, shop_name: p?.shop_name || null, full_name: p?.full_name || null,
        username: p?.username || null, is_suspended: !!p?.is_suspended,
        products: productCount.get(id) || 0, orders: s.orders, sales: s.sales,
      };
    }).sort((a: Shop, b: Shop) => b.sales - a.sales));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const toggleSuspend = async (shop: Shop) => {
    const next = !shop.is_suspended;
    if (!confirm(next ? "এই দোকানটি স্থগিত করবেন? রিসেলারের দোকান পেজ বন্ধ হয়ে যাবে।" : "দোকানটি আবার চালু করবেন?")) return;
    setBusy(shop.user_id);
    const { error } = await db.from("profiles").update({ is_suspended: next }).eq("user_id", shop.user_id);
    setBusy(null);
    if (error) return toast.error(error.message);
    void logAdminAction(next ? "reseller_store_suspend" : "reseller_store_reactivate", "profile", shop.user_id, { username: shop.username, shop_name: shop.shop_name });
    toast.success(next ? "দোকান স্থগিত করা হয়েছে" : "দোকান আবার চালু হয়েছে");
    load();
  };

  const exportWithdrawals = async () => {
    const { data } = await db.from("reseller_withdrawals").select("*").order("requested_at", { ascending: false }).limit(1000);
    const head = ["requested_at", "reseller", "reseller_id", "amount", "fee_amount", "net_amount", "payment_method", "payment_details", "status", "transaction_id", "processed_at"];
    const lines = [head.join(",")].concat((data || []).map((w: any) => [
      w.requested_at, names.get(w.reseller_id) || "", w.reseller_id, w.amount,
      w.fee_amount ?? "", w.net_amount ?? "", w.payment_method || "", w.payment_details || "",
      w.status, w.transaction_id || "", w.processed_at || "",
    ].map(csvCell).join(",")));
    downloadCSV(`reseller-withdrawals-${new Date().toISOString().slice(0, 10)}.csv`, lines);
  };

  const nameFor = (id: string | null, ref?: string | null) => {
    if (id && names.get(id)) return names.get(id);
    if (ref) {
      const hit = shops.find((s) => s.user_id.startsWith(ref));
      if (hit) return hit.shop_name || hit.full_name || ref;
    }
    return id ? id.slice(0, 8) : ref || "—";
  };

  if (loading) return <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-primary text-primary-foreground shadow-md shadow-orange-500/25"><Store className="h-4 w-4" /></span>
        <h3 className="text-sm font-bold text-foreground">রিসেলার দোকানসমূহ ({shops.length})</h3>
        <button onClick={exportWithdrawals} className="ml-auto px-3 py-1.5 rounded-lg bg-muted text-muted-foreground hover:text-foreground text-xs font-semibold flex items-center gap-1.5">
          <FileDown className="h-3.5 w-3.5" /> উত্তোলন CSV রপ্তানি
        </button>
      </div>

      <div className="mms-admin-card bg-card border border-border rounded-xl overflow-x-auto">
        <table className="w-full text-sm min-w-[720px]">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-left">
              <th className="p-3 font-medium text-muted-foreground">দোকান</th>
              <th className="p-3 font-medium text-muted-foreground">Username</th>
              <th className="p-3 text-right font-medium text-muted-foreground">নিজের পণ্য</th>
              <th className="p-3 text-right font-medium text-muted-foreground">অর্ডার</th>
              <th className="p-3 text-right font-medium text-muted-foreground">বিক্রি</th>
              <th className="p-3 font-medium text-muted-foreground">অবস্থা</th>
              <th className="p-3 font-medium text-muted-foreground">কাজ</th>
            </tr>
          </thead>
          <tbody>
            {shops.map((s) => (
              <tr key={s.user_id} className="border-b border-border last:border-0">
                <td className="p-3"><p className="font-medium text-foreground">{s.shop_name || s.full_name || "—"}</p>
                  <p className="text-[11px] font-mono text-muted-foreground">{s.user_id.slice(0, 8)}</p></td>
                <td className="p-3 text-muted-foreground">{s.username ? `@${s.username}` : "—"}</td>
                <td className="p-3 text-right">{s.products}</td>
                <td className="p-3 text-right">{s.orders}</td>
                <td className="p-3 text-right font-medium text-foreground">৳{s.sales.toLocaleString()}</td>
                <td className="p-3"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${s.is_suspended ? "bg-orange-500/15 text-orange-600" : "bg-success/15 text-success"}`}>{s.is_suspended ? "স্থগিত" : "চালু"}</span></td>
                <td className="p-3">
                  <button disabled={busy !== null} onClick={() => toggleSuspend(s)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50 ${s.is_suspended ? "bg-success/15 text-success" : "bg-orange-500/15 text-orange-600"}`}>
                    {busy === s.user_id ? "…" : s.is_suspended ? "আবার চালু" : "Suspend"}
                  </button>
                </td>
              </tr>
            ))}
            {shops.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">কোনো রিসেলার দোকান নেই</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="mms-admin-card bg-card border border-border rounded-xl p-4">
          <h4 className="text-sm font-bold text-foreground mb-2">সাম্প্রতিক রিসেলার অর্ডার</h4>
          <div className="space-y-1.5">
            {orders.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center gap-2 text-xs border-b border-border/60 pb-1.5 last:border-0">
                <span className="font-mono text-muted-foreground">{o.id.slice(0, 8)}</span>
                <span className="font-medium text-foreground">{nameFor(o.reseller_id, o.referral_code)}</span>
                <span className="text-muted-foreground">{o.status}</span>
                <span className="ml-auto font-semibold text-foreground">৳{Number(o.total).toLocaleString()}</span>
                <span className="text-muted-foreground">{new Date(o.created_at).toLocaleDateString("bn-BD")}</span>
              </div>
            ))}
            {orders.length === 0 && <p className="text-xs text-muted-foreground py-4 text-center">কোনো রিসেলার অর্ডার নেই</p>}
          </div>
        </div>
        <div className="mms-admin-card bg-card border border-border rounded-xl p-4">
          <h4 className="text-sm font-bold text-foreground mb-2">ওয়ালেট লেনদেন (সাম্প্রতিক)</h4>
          <div className="space-y-1.5">
            {txns.map((t) => (
              <div key={t.id} className="flex flex-wrap items-center gap-2 text-xs border-b border-border/60 pb-1.5 last:border-0">
                <span className="font-medium text-foreground">{nameFor(t.reseller_id)}</span>
                <span className="text-muted-foreground">{t.type}</span>
                <span className={`ml-auto font-semibold ${Number(t.amount) >= 0 ? "text-success" : "text-destructive"}`}>
                  {Number(t.amount) >= 0 ? "+" : ""}৳{Number(t.amount).toLocaleString()}
                </span>
                <span className="text-muted-foreground">{new Date(t.created_at).toLocaleDateString("bn-BD")}</span>
              </div>
            ))}
            {txns.length === 0 && <p className="text-xs text-muted-foreground py-4 text-center">কোনো লেনদেন নেই</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
