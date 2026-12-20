import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { LifeBuoy, Loader2, Send, MessageSquare } from "lucide-react";

/**
 * Reseller programme phase 10: support tickets (shared UI).
 *
 * One component serves both customers (Dashboard "support" section)
 * and resellers (ResellerDashboard section, defaultCategory="reseller").
 * Tickets live in public.support_tickets (migration
 * 20261208260000_support_tickets.sql): users create + read only their
 * own rows (RLS), admins reply from the admin dashboard. There is no
 * threaded message table by design — the admin's answer is the single
 * admin_reply field; when it lands, a DB trigger notifies the owner.
 */

export const TICKET_CATEGORIES: Record<string, string> = {
  general: "সাধারণ",
  order: "অর্ডার সংক্রান্ত",
  payment: "পেমেন্ট",
  product: "পণ্য",
  reseller: "রিসেলার",
  other: "অন্যান্য",
};

export const TICKET_STATUS: Record<string, { label: string; cls: string }> = {
  open: { label: "খোলা আছে", cls: "bg-warning/10 text-warning" },
  answered: { label: "উত্তর দেওয়া হয়েছে", cls: "bg-success/10 text-success" },
  closed: { label: "বন্ধ", cls: "bg-muted text-muted-foreground" },
};

type Ticket = {
  id: string;
  user_id: string;
  category: string;
  subject: string;
  message: string;
  status: string;
  admin_reply: string | null;
  replied_at: string | null;
  created_at: string;
};

const inputCls =
  "w-full min-w-0 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40";

export default function SupportTickets({
  userId,
  defaultCategory = "general",
}: {
  userId: string;
  defaultCategory?: string;
}) {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState(defaultCategory);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    const { data } = await (supabase as any)
      .from("support_tickets")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);
    setTickets((data as Ticket[]) ?? []);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) {
      toast.error("বিষয় ও বিস্তারিত লিখুন");
      return;
    }
    setSubmitting(true);
    const { error } = await (supabase as any).from("support_tickets").insert({
      user_id: userId,
      category,
      subject: subject.trim(),
      message: message.trim(),
    });
    setSubmitting(false);
    if (error) {
      toast.error("টিকিট পাঠানো যায়নি — আবার চেষ্টা করুন");
      return;
    }
    toast.success("টিকিট পাঠানো হয়েছে — উত্তর পেলে নোটিফিকেশনে জানানো হবে");
    setSubject("");
    setMessage("");
    load();
  };

  return (
    <div className="bg-card rounded-lg border border-border p-5">
      <h2 className="font-display font-bold text-foreground mb-1 flex items-center gap-2">
        <LifeBuoy className="w-5 h-5 text-primary" /> সাপোর্ট
      </h2>
      <p className="text-xs text-muted-foreground mb-5">
        যেকোনো সমস্যা বা প্রশ্নে টিকিট পাঠান — অ্যাডমিনের উত্তর এখানেই দেখতে পাবেন, নোটিফিকেশনেও জানানো হবে।
      </p>

      {/* ---------- Create ticket ---------- */}
      <form onSubmit={submit} className="rounded-lg bg-muted/40 border border-border p-4 mb-6 space-y-3">
        <div className="flex flex-wrap gap-3">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={`${inputCls} sm:w-44 flex-shrink-0`}
            aria-label="বিভাগ"
          >
            {Object.entries(TICKET_CATEGORIES).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="বিষয় (যেমন: অর্ডার পৌঁছায়নি)"
            maxLength={120}
            className={`${inputCls} flex-1 min-w-[min(180px,100%)]`}
          />
        </div>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="সমস্যাটি বিস্তারিত লিখুন…"
          rows={3}
          maxLength={2000}
          className={`${inputCls} resize-none`}
        />
        <button
          type="submit"
          disabled={submitting}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60"
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          টিকিট পাঠান
        </button>
      </form>

      {/* ---------- My tickets ---------- */}
      <h3 className="font-semibold text-foreground text-sm mb-3 flex items-center gap-2">
        <MessageSquare className="w-4 h-4 text-primary" /> আমার টিকিটসমূহ
      </h3>
      {loading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      ) : tickets.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-6">এখনো কোনো টিকিট পাঠাননি</p>
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => {
            const st = TICKET_STATUS[t.status] ?? TICKET_STATUS.open;
            return (
              <div key={t.id} className="rounded-lg border border-border bg-card p-3 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <p className="font-medium text-foreground text-sm min-w-0 break-words">{t.subject}</p>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${st.cls}`}>{st.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {TICKET_CATEGORIES[t.category] ?? t.category} ·{" "}
                    {new Date(t.created_at).toLocaleString("en-GB")}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap break-words">{t.message}</p>
                {t.admin_reply && (
                  <div className="mt-2 rounded-lg bg-primary/5 border border-primary/20 p-3">
                    <p className="text-xs font-semibold text-primary mb-1">
                      অ্যাডমিনের উত্তর
                      {t.replied_at && (
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          · {new Date(t.replied_at).toLocaleString("en-GB")}
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-foreground whitespace-pre-wrap break-words">{t.admin_reply}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
