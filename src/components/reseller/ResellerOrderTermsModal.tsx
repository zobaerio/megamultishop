import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { CheckCircle2, Copy, Loader2, ShieldCheck, Star, X } from "lucide-react";
import { getPaymentSettings } from "@/lib/siteSettings";

/**
 * Reseller order terms (শর্ত সমূহ) + new-seller advance rule
 * (owner request 2026-12-15, ShopBase-style terms screen, own
 * design). Shown before every reseller-placed order confirms, on
 * both order paths (product panel + dashboard orders).
 *
 * A reseller with fewer than 2 delivered/completed orders must pay
 * the delivery charge in advance (bKash/Nagad) and give method +
 * TrxID + sender number; the DB trigger enforces the same rule
 * server-side, so this modal is UX, not the only guard.
 */

export type AdvancePayment = {
  method: "bkash" | "nagad";
  txnId: string;
  sender: string;
};

/** Delivered/completed order count for a reseller (own orders, RLS-safe). */
export async function fetchDeliveredOrderCount(userId: string): Promise<number> {
  const { count } = await (supabase as any)
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("reseller_id", userId)
    .in("order_status", ["delivered", "completed"]);
  return count ?? 0;
}

const fmt = (n: number) => `৳${Math.round(n).toLocaleString("en-IN")}`;

export default function ResellerOrderTermsModal({
  userId,
  deliveryCharge,
  submitting,
  onCancel,
  onConfirm,
}: {
  userId: string;
  deliveryCharge: number;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: (advance: AdvancePayment | null) => void;
}) {
  const [deliveredCount, setDeliveredCount] = useState<number | null>(null);
  const [numbers, setNumbers] = useState({ bkash: "", nagad: "" });
  const [extraCategories, setExtraCategories] = useState("");
  const [method, setMethod] = useState<"bkash" | "nagad">("bkash");
  const [txnId, setTxnId] = useState("");
  const [sender, setSender] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      const [count, pay, extra] = await Promise.all([
        fetchDeliveredOrderCount(userId).catch(() => 0),
        getPaymentSettings(),
        (supabase as any)
          .from("site_settings")
          .select("value")
          .eq("key", "reseller_terms_extra_categories")
          .maybeSingle()
          .then((r: any) => r?.data?.value || "")
          .catch(() => ""),
      ]);
      if (!alive) return;
      setDeliveredCount(count);
      setNumbers({
        bkash: pay.bkashNumber || "01832313998",
        nagad: pay.nagadNumber || "01832313998",
      });
      setExtraCategories(String(extra || "").trim());
    })();
    return () => {
      alive = false;
    };
  }, [userId]);

  const isNewSeller = deliveredCount !== null && deliveredCount < 2;
  const advanceValid =
    txnId.trim().length >= 6 && /^01\d{9}$/.test(sender.replace(/\D/g, "").slice(-11));
  const canConfirm = deliveredCount !== null && (!isNewSeller || advanceValid) && !submitting;

  const copyNumber = async (num: string, label: string) => {
    try {
      await navigator.clipboard.writeText(num);
      toast.success(`${label} নম্বর কপি হয়েছে`);
    } catch {
      toast.error("কপি করা যায়নি");
    }
  };

  const confirm = () => {
    if (!canConfirm) return;
    onConfirm(
      isNewSeller
        ? { method, txnId: txnId.trim().slice(0, 60), sender: sender.replace(/\D/g, "").slice(-11) }
        : null
    );
  };

  const inputCls =
    "w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-green-500/50";

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/55 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="অর্ডারের শর্তসমূহ"
    >
      <div className="max-h-[94dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-4 pb-6 shadow-elevated sm:rounded-3xl sm:p-5">
        <div className="mb-2 flex items-start justify-between gap-2">
          <p className="text-center font-display text-[15px] font-extrabold leading-relaxed text-green-700">
            নতুন সেলারদের জন্য প্রথম ২টি অর্ডারের ডেলিভারি চার্জ অগ্রিম পেমেন্ট করতে হবে।
          </p>
          <button
            onClick={onCancel}
            aria-label="বন্ধ করুন"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-muted text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3 className="flex items-center justify-center gap-2 py-1 font-display text-xl font-extrabold text-pink-600">
          <Star className="h-5 w-5 fill-pink-500 text-pink-500" /> শর্ত সমূহ{" "}
          <Star className="h-5 w-5 fill-pink-500 text-pink-500" />
        </h3>

        <p className="py-1 text-center text-[15px] font-semibold leading-relaxed text-green-700">
          রিটার্ন কমাতে কাস্টমারের নাম্বারে অবশ্যই কল করে অর্ডার কনফার্ম করবেন। নাম্বার বন্ধ বা কল
          রিসিভ করে না — এমন ইস্যু বেড়ে চলেছে।
        </p>

        <ol className="space-y-3 py-3 text-[14px] font-medium leading-relaxed text-pink-600">
          <li>
            <span className="font-extrabold text-green-700">১ ❯</span> নতুন সেলারের ক্ষেত্রে প্রথম
            ২টি অর্ডারের ডেলিভারি চার্জ অবশ্যই অগ্রিম প্রদান করিতে হবে।
          </li>
          <li>
            <span className="font-extrabold text-green-700">২ ❯</span> ডেলিভারি ম্যান দাঁড়িয়ে থাকা
            অবস্থায় প্রোডাক্টটি চেক করে নিতে হবে, প্রোডাক্টের কোন ত্রুটি বের হলে তখনই রিটার্ন করতে
            বলবেন।
          </li>
          <li>
            <span className="font-extrabold text-green-700">৩ ❯</span> ডেলিভারি ম্যান চলে যাওয়ার পর
            প্রোডাক্ট রিটার্ন অথবা পরিবর্তন করে নিতে চাইলে অতিরিক্ত ডেলিভারি চার্জ প্রদান করতে হবে।
          </li>
          {extraCategories && (
            <li>
              <span className="font-extrabold text-green-700">৪ ❯</span> নিচের ক্যাটাগরির
              প্রোডাক্টের জন্য অবশ্যই কাস্টমারের নিকট থেকে ডেলিভারি চার্জ অগ্রিম নিতে হবে এবং আমাদের
              পেমেন্ট করে অর্ডার প্লেস করতে হবে: {extraCategories}
            </li>
          )}
        </ol>

        {deliveredCount === null ? (
          <div className="flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> আপনার অর্ডারের অবস্থা যাচাই হচ্ছে…
          </div>
        ) : isNewSeller ? (
          <div className="rounded-2xl border-2 border-pink-200 bg-pink-50/70 p-3.5">
            <p className="flex items-center gap-1.5 text-sm font-extrabold text-pink-700">
              <ShieldCheck className="h-4 w-4" /> আপনি নতুন সেলার — ডেলিভারি চার্জ অগ্রিম দিন
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-foreground">
              আপনার সম্পন্ন ডেলিভারি {deliveredCount}টি। প্রথম ২টি অর্ডারের জন্য ডেলিভারি চার্জ{" "}
              <span className="font-extrabold">{fmt(deliveryCharge)}</span> অগ্রিম পেমেন্ট করে
              TrxID দিন। ডেলিভারির সময় কাস্টমারের কাছ থেকে শুধু প্রোডাক্টের দাম কালেক্ট করা হবে।
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2">
              {(
                [
                  { key: "bkash", label: "বিকাশ (bKash)", num: numbers.bkash },
                  { key: "nagad", label: "নগদ (Nagad)", num: numbers.nagad },
                ] as const
              ).map((m) => (
                <div
                  key={m.key}
                  className={`rounded-xl border-2 bg-white p-2.5 ${
                    method === m.key ? "border-green-600" : "border-border"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setMethod(m.key)}
                    aria-pressed={method === m.key}
                    className="flex w-full items-center gap-2 text-left"
                  >
                    <span
                      className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${
                        method === m.key ? "border-green-600" : "border-muted-foreground/50"
                      }`}
                    >
                      {method === m.key && <span className="h-2.5 w-2.5 rounded-full bg-green-600" />}
                    </span>
                    <span className="text-[13px] font-extrabold text-foreground">{m.label}</span>
                  </button>
                  <div className="mt-1.5 flex items-center justify-between gap-1 pl-7">
                    <span className="font-mono text-[13px] font-bold tracking-wide">{m.num}</span>
                    <button
                      type="button"
                      onClick={() => copyNumber(m.num, m.label)}
                      aria-label={`${m.label} নম্বর কপি করুন`}
                      className="grid h-7 w-7 place-items-center rounded-lg bg-muted text-foreground"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3 space-y-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  TrxID (ট্রানজেকশন আইডি) <span className="text-pink-600">*</span>
                </label>
                <input
                  value={txnId}
                  onChange={(e) => setTxnId(e.target.value)}
                  className={inputCls}
                  placeholder="যেমন: 9HX7K2LMNP"
                  autoComplete="off"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  যে নম্বর থেকে পাঠিয়েছেন <span className="text-pink-600">*</span>
                </label>
                <input
                  value={sender}
                  onChange={(e) => setSender(e.target.value)}
                  className={inputCls}
                  placeholder="01XXXXXXXXX"
                  inputMode="tel"
                  autoComplete="off"
                />
              </div>
              {!advanceValid && (txnId || sender) && (
                <p className="text-xs font-semibold text-destructive">
                  সঠিক TrxID ও ১১ ডিজিটের প্রেরক নম্বর দিন।
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="rounded-xl bg-green-50 px-3 py-2.5 text-center text-[13px] font-semibold text-green-800">
            আপনার {deliveredCount}টি ডেলিভারি সম্পন্ন — অগ্রিম চার্জ লাগবে না। ✅
          </p>
        )}

        <p className="py-3 text-center text-[15px] font-bold text-green-700">
          উপরোক্ত শর্তসমূহে রাজি থাকলে অর্ডার কনফার্ম করুন
        </p>

        <div className="grid grid-cols-[1fr_2fr] gap-2.5">
          <button
            onClick={onCancel}
            disabled={submitting}
            className="min-h-[50px] rounded-xl border-2 border-border px-3 py-3 text-sm font-extrabold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            বাতিল
          </button>
          <button
            onClick={confirm}
            disabled={!canConfirm}
            className="flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-green-600 to-emerald-500 px-3 py-3 text-sm font-extrabold text-white shadow-hover transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />}
            হ্যাঁ, রাজি আছি
          </button>
        </div>
      </div>
    </div>
  );
}
