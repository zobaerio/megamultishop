import { useCallback, useEffect, useState } from "react";
import { Gift, Loader2, Plus, RefreshCw, Save } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  adminActivateGiftCard,
  adminIssueGiftCard,
  adminSetGiftCardStatus,
  fetchAllGiftCards,
  fetchAllSubscriptions,
  fetchGiftCardTransactions,
  FX_SETTING_KEYS,
  type GiftCard,
  type GiftCardTransaction,
  type ProductSubscription,
} from "@/lib/enterprise";

const db = supabase as any;

const CARD_STATUS_LABELS: Record<GiftCard["status"], string> = {
  pending_payment: "পেমেন্ট যাচাই বাকি",
  active: "চালু",
  deactivated: "বন্ধ",
};

const TX_LABELS: Record<GiftCardTransaction["type"], string> = {
  issue: "ইস্যু",
  redeem: "ব্যবহার",
  refund: "ফেরত",
};

/**
 * Step 16 admin centre: gift cards (verify-and-activate purchases,
 * manual issue, ledger view), gift-card settings, display-currency
 * rates and a read-only subscription overview.
 *
 * Money discipline: activation is the ONLY way a purchased card gains
 * value, and it happens here, after the admin has checked the manual
 * payment (TrxID/sender shown on each pending card). Redemption values
 * are enforced by DB triggers — nothing in this UI can mint balance.
 */
export default function EnterpriseTab() {
  const [cards, setCards] = useState<GiftCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [available, setAvailable] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<GiftCardTransaction[]>([]);

  const [issueAmount, setIssueAmount] = useState("");
  const [issueName, setIssueName] = useState("");
  const [issuePhone, setIssuePhone] = useState("");
  const [issuing, setIssuing] = useState(false);

  const [gcSettings, setGcSettings] = useState({ min: "", max: "", days: "" });
  const [fx, setFx] = useState({ USD: "", EUR: "", INR: "" });
  const [savingSettings, setSavingSettings] = useState(false);

  const [subs, setSubs] = useState<ProductSubscription[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    const [allCards, allSubs, settingsRes] = await Promise.all([
      fetchAllGiftCards(),
      fetchAllSubscriptions(),
      db.from("site_settings").select("key, value").in("key", [
        "gift_card_min_amount", "gift_card_max_amount", "gift_card_validity_days",
        ...Object.values(FX_SETTING_KEYS),
      ]),
    ]);
    setCards(allCards);
    setSubs(allSubs);
    // fetchAllGiftCards fails soft to [] both when empty and when the
    // table doesn't exist; probe the table directly to show the
    // "migration pending" notice honestly.
    const probe = await db.from("gift_cards").select("id").limit(1);
    setAvailable(!probe.error);
    if (!settingsRes.error && settingsRes.data) {
      const map = new Map((settingsRes.data as any[]).map((r) => [r.key, r.value || ""]));
      setGcSettings({
        min: map.get("gift_card_min_amount") || "",
        max: map.get("gift_card_max_amount") || "",
        days: map.get("gift_card_validity_days") || "",
      });
      setFx({
        USD: map.get(FX_SETTING_KEYS.USD) || "",
        EUR: map.get(FX_SETTING_KEYS.EUR) || "",
        INR: map.get(FX_SETTING_KEYS.INR) || "",
      });
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const activate = async (card: GiftCard) => {
    setBusyId(card.id);
    const { error } = await adminActivateGiftCard(card.id);
    setBusyId(null);
    if (error) return toast.error(`চালু করা যায়নি: ${error}`);
    toast.success(`কার্ড চালু হয়েছে — ব্যালেন্স ৳${card.initialValue.toLocaleString("en-IN")}`);
    load();
  };

  const toggleStatus = async (card: GiftCard) => {
    setBusyId(card.id);
    const { error } = await adminSetGiftCardStatus(
      card.id,
      card.status === "deactivated" ? "active" : "deactivated"
    );
    setBusyId(null);
    if (error) return toast.error(`স্ট্যাটাস বদলানো যায়নি: ${error}`);
    toast.success("স্ট্যাটাস আপডেট হয়েছে");
    load();
  };

  const issue = async () => {
    const amount = Number(issueAmount);
    if (!(amount > 0)) return toast.error("সঠিক পরিমাণ দিন");
    setIssuing(true);
    const { code, error } = await adminIssueGiftCard({
      amount,
      recipientName: issueName,
      recipientPhone: issuePhone,
      message: "",
    });
    setIssuing(false);
    if (error || !code) return toast.error(error || "কার্ড ইস্যু করা যায়নি");
    toast.success(`কার্ড ইস্যু হয়েছে — কোড: ${code}`);
    setIssueAmount("");
    setIssueName("");
    setIssuePhone("");
    load();
  };

  const expand = async (card: GiftCard) => {
    if (expandedId === card.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(card.id);
    setTransactions(await fetchGiftCardTransactions(card.id));
  };

  const saveSettings = async () => {
    setSavingSettings(true);
    const rows = [
      { key: "gift_card_min_amount", value: gcSettings.min.trim() },
      { key: "gift_card_max_amount", value: gcSettings.max.trim() },
      { key: "gift_card_validity_days", value: gcSettings.days.trim() },
      { key: FX_SETTING_KEYS.USD, value: fx.USD.trim() },
      { key: FX_SETTING_KEYS.EUR, value: fx.EUR.trim() },
      { key: FX_SETTING_KEYS.INR, value: fx.INR.trim() },
    ].filter((r) => r.value !== "");
    const { error } = await db.from("site_settings").upsert(rows, { onConflict: "key" });
    setSavingSettings(false);
    if (error) return toast.error(`সেটিংস সেভ হয়নি: ${error.message}`);
    toast.success("সেটিংস সেভ হয়েছে");
  };

  const pending = cards.filter((c) => c.status === "pending_payment");
  const others = cards.filter((c) => c.status !== "pending_payment");

  const cardRow = (card: GiftCard, showActivate: boolean) => (
    <div key={card.id} className="rounded-lg border border-border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <code className="font-mono text-sm font-bold tracking-wide">{card.code}</code>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
          card.status === "active" ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"
        }`}>
          {CARD_STATUS_LABELS[card.status]}
        </span>
      </div>
      <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)] gap-x-4 gap-y-0.5 text-xs text-muted-foreground sm:grid-cols-2">
        <span>মূল্য: <strong className="text-foreground">৳{card.initialValue.toLocaleString("en-IN")}</strong>
          {card.status === "active" && <> • ব্যালেন্স: <strong className="text-foreground">৳{card.balance.toLocaleString("en-IN")}</strong></>}</span>
        <span>তারিখ: {new Date(card.createdAt).toLocaleString("bn-BD")}</span>
        {card.recipientName && <span>প্রাপক: {card.recipientName}{card.recipientPhone ? ` (${card.recipientPhone})` : ""}</span>}
        {card.status === "pending_payment" && (
          <span>
            পেমেন্ট: {card.paymentMethod?.toUpperCase()} • TrxID: <strong className="text-foreground">{card.paymentTxnId || "—"}</strong>
            {card.paymentSenderNumber && <> • প্রেরক: {card.paymentSenderNumber}</>}
          </span>
        )}
        {card.expiresAt && <span>মেয়াদ: {new Date(card.expiresAt).toLocaleDateString("bn-BD")}</span>}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {showActivate && (
          <button
            type="button" disabled={busyId === card.id} onClick={() => activate(card)}
            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
          >
            পেমেন্ট ঠিক আছে — কার্ড চালু করুন
          </button>
        )}
        {card.status !== "pending_payment" && (
          <button
            type="button" disabled={busyId === card.id} onClick={() => toggleStatus(card)}
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:border-primary disabled:opacity-50"
          >
            {card.status === "deactivated" ? "আবার চালু করুন" : "বন্ধ করুন"}
          </button>
        )}
        <button
          type="button" onClick={() => expand(card)}
          className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:border-primary"
        >
          {expandedId === card.id ? "লেনদেন লুকান" : "লেনদেন দেখুন"}
        </button>
      </div>
      {expandedId === card.id && (
        <div className="mt-3 border-t border-border pt-2">
          {transactions.length === 0 ? (
            <p className="text-xs text-muted-foreground">কোনো লেনদেন নেই</p>
          ) : (
            <ul className="space-y-1 text-xs">
              {transactions.map((tx) => (
                <li key={tx.id} className="flex flex-wrap justify-between gap-2">
                  <span>{TX_LABELS[tx.type]} — {tx.note || ""}</span>
                  <span className="font-medium">
                    {tx.amount >= 0 ? "+" : "−"}৳{Math.abs(tx.amount).toLocaleString("en-IN")}
                    <span className="text-muted-foreground"> (ব্যালেন্স ৳{tx.balanceAfter.toLocaleString("en-IN")})</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> লোড হচ্ছে…
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
          <Gift className="h-5 w-5 text-primary" /> Enterprise — গিফট কার্ড ও অন্যান্য
        </h2>
        <button type="button" onClick={load} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:border-primary">
          <RefreshCw className="h-3.5 w-3.5" /> রিফ্রেশ
        </button>
      </div>

      {!available && (
        <p className="rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-foreground">
          ⚠️ গিফট কার্ডের ডাটাবেস মাইগ্রেশন (20261208350000) এখনো প্রয়োগ হয়নি — টেবিল তৈরি হলে
          এই প্যানেল কাজ করবে। বাকি সেটিংস নিচে সেভ করা যাবে।
        </p>
      )}

      {/* Pending activations */}
      <section>
        <h3 className="mb-2 text-sm font-bold text-foreground">
          পেমেন্ট যাচাই বাকি ({pending.length})
        </h3>
        {pending.length === 0 ? (
          <p className="text-sm text-muted-foreground">কোনো কার্ড যাচাইয়ের অপেক্ষায় নেই।</p>
        ) : (
          <div className="space-y-2">{pending.map((c) => cardRow(c, true))}</div>
        )}
      </section>

      {/* Manual issue */}
      <section className="rounded-xl border border-border bg-card p-4">
        <h3 className="mb-1 text-sm font-bold text-foreground">সরাসরি কার্ড ইস্যু (কাউন্টারে নগদ বিক্রি হলে)</h3>
        <p className="mb-3 text-xs text-muted-foreground">এই কার্ড সঙ্গে সঙ্গে চালু হবে — শুধু তখনই ইস্যু করুন যখন টাকা হাতে পেয়েছেন।</p>
        <div className="flex flex-wrap gap-2">
          <input type="number" min="0" value={issueAmount} onChange={(e) => setIssueAmount(e.target.value)}
            placeholder="পরিমাণ ৳" className="w-32 rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
          <input type="text" value={issueName} onChange={(e) => setIssueName(e.target.value)}
            placeholder="প্রাপকের নাম (ঐচ্ছিক)" maxLength={100} className="w-44 rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
          <input type="tel" value={issuePhone} onChange={(e) => setIssuePhone(e.target.value)}
            placeholder="মোবাইল (ঐচ্ছিক)" maxLength={11} className="w-36 rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
          <button type="button" onClick={issue} disabled={issuing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50">
            {issuing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} ইস্যু করুন
          </button>
        </div>
      </section>

      {/* All cards */}
      <section>
        <h3 className="mb-2 text-sm font-bold text-foreground">সব কার্ড ({others.length})</h3>
        {others.length === 0 ? (
          <p className="text-sm text-muted-foreground">আর কোনো কার্ড নেই।</p>
        ) : (
          <div className="space-y-2">{others.map((c) => cardRow(c, false))}</div>
        )}
      </section>

      {/* Settings */}
      <section className="rounded-xl border border-border bg-card p-4">
        <h3 className="mb-3 text-sm font-bold text-foreground">সেটিংস</h3>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">গিফট কার্ড</p>
            <label className="block text-xs">সর্বনিম্ন পরিমাণ (৳)
              <input type="number" value={gcSettings.min} onChange={(e) => setGcSettings({ ...gcSettings, min: e.target.value })}
                className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" /></label>
            <label className="block text-xs">সর্বোচ্চ পরিমাণ (৳)
              <input type="number" value={gcSettings.max} onChange={(e) => setGcSettings({ ...gcSettings, max: e.target.value })}
                className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" /></label>
            <label className="block text-xs">মেয়াদ (দিন)
              <input type="number" value={gcSettings.days} onChange={(e) => setGcSettings({ ...gcSettings, days: e.target.value })}
                className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" /></label>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">
              ডিসপ্লে কারেন্সি রেট (১ ইউনিট = কত ৳) — শুধু দাম দেখানোর জন্য; পেমেন্ট সবসময় টাকায়।
              খালি রাখলে সেই কারেন্সি দেখানো হবে না।
            </p>
            {(Object.keys(FX_SETTING_KEYS) as Array<keyof typeof FX_SETTING_KEYS>).map((cur) => (
              <label key={cur} className="block text-xs">1 {cur} = ৳
                <input type="number" step="0.01" min="0" value={fx[cur]} onChange={(e) => setFx({ ...fx, [cur]: e.target.value })}
                  placeholder="যেমন: 120" className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" /></label>
            ))}
          </div>
        </div>
        <button type="button" onClick={saveSettings} disabled={savingSettings}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50">
          {savingSettings ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} সেটিংস সেভ করুন
        </button>
      </section>

      {/* Subscriptions overview */}
      <section>
        <h3 className="mb-1 text-sm font-bold text-foreground">রিমাইন্ডার সাবস্ক্রিপশন ({subs.length})</h3>
        <p className="mb-2 text-xs text-muted-foreground">
          এগুলো শুধু রিমাইন্ডার পছন্দ — কোনো অটো-চার্জ বা অটো-অর্ডার হয় না।
        </p>
        {subs.length === 0 ? (
          <p className="text-sm text-muted-foreground">কোনো সাবস্ক্রিপশন নেই।</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="bg-muted/50 text-left text-xs text-muted-foreground">
                  <th className="p-2.5 font-medium">পণ্য</th>
                  <th className="p-2.5 font-medium">বিরতি</th>
                  <th className="p-2.5 font-medium">পরের রিমাইন্ডার</th>
                  <th className="p-2.5 font-medium">স্ট্যাটাস</th>
                </tr>
              </thead>
              <tbody>
                {subs.map((s) => (
                  <tr key={s.id} className="border-t border-border/60">
                    <td className="max-w-[220px] truncate p-2.5">{s.productName || s.productId.slice(0, 8)}</td>
                    <td className="p-2.5">{s.intervalDays} দিন</td>
                    <td className="p-2.5">{s.nextReminderDate}</td>
                    <td className="p-2.5">{s.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
