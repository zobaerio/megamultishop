import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ChevronDown, ChevronUp, ClipboardList, Loader2 } from "lucide-react";
import { logAdminAction } from "@/lib/resellerProgram";

/**
 * Reseller programme phase 2: application review queue.
 * Admins approve / reject (with reason) / suspend / reactivate / deactivate
 * applications. All transitions go through the review_reseller_application
 * RPC, which also grants/removes the reseller role and notifies the
 * applicant in-app.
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
  admin_notes: string | null;
  payment_method: string | null;
  payment_details: string | null;
  terms_agreed: boolean | null;
  created_at: string;
};

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-warning/15 text-warning",
  under_review: "bg-info/15 text-info",
  approved: "bg-success/15 text-success",
  rejected: "bg-destructive/15 text-destructive",
  suspended: "bg-orange-500/15 text-orange-600",
  deactivated: "bg-muted text-muted-foreground",
};

const STATUS_ORDER: Record<string, number> = {
  pending: 0,
  under_review: 1,
  approved: 2,
  suspended: 3,
  rejected: 4,
  deactivated: 5,
};

export default function ResellerApplications() {
  const [regs, setRegs] = useState<Reg[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await (supabase.from("reseller_registrations") as any)
      .select("*")
      .order("created_at", { ascending: false });
    const list = ((data as Reg[]) || []).slice().sort(
      (a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9)
    );
    setRegs(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (reg: Reg, action: string) => {
    if (action === "reject" && !reasons[reg.id]?.trim()) {
      toast.error("আগে reject করার কারণ লিখুন");
      return;
    }
    setBusy(reg.id + action);
    const { error } = await (supabase as any).rpc("review_reseller_application", {
      p_registration_id: reg.id,
      p_action: action,
      p_reason: action === "reject" ? reasons[reg.id].trim() : null,
    });
    setBusy(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    void logAdminAction(`reseller_application_${action}`, "reseller_registration", reg.id, {
      user_id: reg.user_id, from_status: reg.status,
      ...(action === "reject" ? { reason: reasons[reg.id]?.trim() } : {}),
    });
    toast.success(
      action === "approve" || action === "reactivate"
        ? "✅ অনুমোদিত — রিসেলারকে নোটিফিকেশন পাঠানো হয়েছে"
        : "হয়ে গেছে — রিসেলারকে জানানো হয়েছে"
    );
    load();
  };

  const saveNote = async (reg: Reg) => {
    setBusy(reg.id + "note");
    const { error } = await (supabase.from("reseller_registrations") as any)
      .update({ admin_notes: (notes[reg.id] ?? reg.admin_notes ?? "").trim() || null })
      .eq("id", reg.id);
    setBusy(null);
    if (error) return toast.error(error.message);
    void logAdminAction("reseller_application_note", "reseller_registration", reg.id, { user_id: reg.user_id });
    toast.success("অভ্যন্তরীণ নোট সংরক্ষিত হয়েছে");
    load();
  };

  const openCount = regs.filter((r) => r.status === "pending" || r.status === "under_review").length;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  const btn =
    "px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-opacity hover:opacity-85 disabled:opacity-50";

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-primary text-primary-foreground shadow-md shadow-orange-500/25"><ClipboardList className="h-4 w-4" /></span>
        <h3 className="text-sm font-bold text-foreground">রিসেলার আবেদনসমূহ</h3>
        {openCount > 0 && (
          <span className="rounded-full bg-warning/15 px-2 py-0.5 text-xs font-bold text-warning">
            {openCount}টি রিভিউ বাকি
          </span>
        )}
      </div>

      {regs.map((r) => (
        <div key={r.id} className="rounded-lg border border-border bg-card p-3">
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">
                {r.full_name || "নাম দেয়নি"}{" "}
                {r.shop_name && <span className="font-normal text-muted-foreground">• {r.shop_name}</span>}
              </p>
              <p className="text-xs text-muted-foreground">
                {r.phone || "—"} • {r.city || "—"} • {new Date(r.created_at).toLocaleDateString()}
              </p>
              {r.status === "rejected" && r.rejection_reason && (
                <p className="mt-1 text-xs text-destructive">কারণ: {r.rejection_reason}</p>
              )}
            </div>
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[r.status] || "bg-muted text-muted-foreground"}`}>
              {r.status}
            </span>
            <button
              onClick={() => setExpanded(expanded === r.id ? null : r.id)}
              className="p-1 text-muted-foreground hover:text-foreground"
              aria-label="বিস্তারিত"
            >
              {expanded === r.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          </div>

          {expanded === r.id && (
            <div className="mt-2 grid grid-cols-1 gap-1 border-t border-border pt-2 text-xs text-muted-foreground sm:grid-cols-2">
              <p>📧 {r.email || "—"}</p>
              <p>📍 {r.address || "—"}{r.city ? `, ${r.city}` : ""}</p>
              <p>📘 {r.facebook_page || "—"}</p>
              <p>💼 অভিজ্ঞতা: {r.experience || "—"}</p>
              {r.applicant_note && <p className="sm:col-span-2">📝 {r.applicant_note}</p>}
              <p>💳 পেমেন্ট মাধ্যম: <span className="font-medium text-foreground">{r.payment_method || "—"}</span></p>
              <p className="break-words">💳 পেমেন্ট বিবরণ: <span className="font-medium text-foreground">{r.payment_details || "—"}</span></p>
              <p>📜 শর্তাবলি: {r.terms_agreed
                ? <span className="font-semibold text-success">সম্মত হয়েছেন ✓</span>
                : <span className="font-semibold text-warning">সম্মতি রেকর্ড নেই</span>}</p>
              <p className="font-mono text-[10px]">user: {r.user_id}</p>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-medium text-foreground">অভ্যন্তরীণ নোট (শুধু অ্যাডমিন দেখবেন)</label>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={notes[r.id] ?? r.admin_notes ?? ""}
                    onChange={(e) => setNotes((st) => ({ ...st, [r.id]: e.target.value }))}
                    placeholder="অভ্যন্তরীণ নোট লিখুন..."
                    className="min-w-[min(180px,100%)] flex-1 rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground"
                  />
                  <button disabled={busy !== null} onClick={() => saveNote(r)} className={`${btn} bg-primary text-primary-foreground`}>নোট সংরক্ষণ</button>
                </div>
              </div>
            </div>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-2">
            {r.status === "pending" && (
              <>
                <button disabled={busy !== null} onClick={() => act(r, "review")} className={`${btn} bg-info/15 text-info`}>Review-তে নিন</button>
                <button disabled={busy !== null} onClick={() => act(r, "approve")} className={`${btn} bg-success/15 text-success`}>Approve</button>
              </>
            )}
            {(r.status === "pending" || r.status === "under_review") && (
              <>
                <input
                  value={reasons[r.id] || ""}
                  onChange={(e) => setReasons((s) => ({ ...s, [r.id]: e.target.value }))}
                  placeholder="Reject-এর কারণ..."
                  className="min-w-[min(160px,100%)] flex-1 rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground"
                />
                <button disabled={busy !== null} onClick={() => act(r, "reject")} className={`${btn} bg-destructive/15 text-destructive`}>Reject</button>
              </>
            )}
            {r.status === "under_review" && (
              <button disabled={busy !== null} onClick={() => act(r, "approve")} className={`${btn} bg-success/15 text-success`}>Approve</button>
            )}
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
            {r.status === "deactivated" && (
              <button disabled={busy !== null} onClick={() => act(r, "reactivate")} className={`${btn} bg-success/15 text-success`}>Reactivate</button>
            )}
            {busy?.startsWith(r.id) && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
          </div>
        </div>
      ))}

      {regs.length === 0 && (
        <p className="py-8 text-center text-sm text-muted-foreground">কোনো আবেদন নেই</p>
      )}
    </div>
  );
}
