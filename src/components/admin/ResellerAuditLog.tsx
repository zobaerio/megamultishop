import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, ScrollText } from "lucide-react";

/**
 * Unit D: admin audit log viewer (admin_audit_log). Rows are written
 * only through the log_admin_action RPC from the reseller admin
 * actions (application approve/reject, product approve, store
 * suspend, settings change, pricing rules, commission approve-due).
 */

const db = supabase as any;

type Entry = {
  id: string;
  admin_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
};

export default function ResellerAuditLog() {
  const [rows, setRows] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data } = await db.from("admin_audit_log").select("*")
      .order("created_at", { ascending: false }).limit(200);
    setRows((data as Entry[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-primary text-primary-foreground shadow-md shadow-orange-500/25"><ScrollText className="h-4 w-4" /></span>
        <h3 className="text-sm font-bold text-foreground">অ্যাডমিন অডিট লগ</h3>
        <button onClick={load} className="ml-auto px-3 py-1.5 rounded-lg bg-muted text-muted-foreground hover:text-foreground text-xs font-semibold">রিফ্রেশ</button>
      </div>
      <div className="mms-admin-card bg-card border border-border rounded-xl overflow-x-auto">
        <table className="w-full text-sm min-w-[680px]">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-left">
              <th className="p-3 font-medium text-muted-foreground">সময়</th>
              <th className="p-3 font-medium text-muted-foreground">কাজ</th>
              <th className="p-3 font-medium text-muted-foreground">বিষয়</th>
              <th className="p-3 font-medium text-muted-foreground">বিবরণ</th>
              <th className="p-3 font-medium text-muted-foreground">অ্যাডমিন</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0 align-top">
                <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">{new Date(r.created_at).toLocaleString("bn-BD")}</td>
                <td className="p-3 font-medium text-foreground">{r.action}</td>
                <td className="p-3 text-xs text-muted-foreground">{r.entity}{r.entity_id ? <span className="font-mono"> • {r.entity_id.slice(0, 8)}</span> : null}</td>
                <td className="p-3 text-xs text-muted-foreground break-all max-w-[320px]">
                  {r.details && Object.keys(r.details).length ? JSON.stringify(r.details) : "—"}
                </td>
                <td className="p-3 font-mono text-xs text-muted-foreground">{r.admin_id ? r.admin_id.slice(0, 8) : "—"}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">এখনো কোনো অডিট রেকর্ড নেই</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
