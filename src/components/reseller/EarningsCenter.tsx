import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Wallet, Hourglass, CheckCircle2, Undo2, ArrowDownCircle, Landmark, ListOrdered, Loader2,
} from "lucide-react";
import { withdrawalFee, WITHDRAWAL_METHOD_LABELS, type WithdrawalConfig } from "@/lib/resellerWithdrawal";
import { commissionStatusLabel, withdrawalStatusLabel } from "@/lib/resellerProgram";
import {
  SectionCard, StatCard, StatusPill, commissionTone, withdrawalTone,
  fmtTk, fmtDate, inputCls, labelCls, primaryBtnCls, CHIPS,
} from "./resellerUi";

/**
 * Unit C — Earnings / Commission Center.
 * Lifetime / pending / approved / paid / reversed commission summary,
 * order-wise commission table (rate, eligible amount excl. delivery,
 * amount, BN status, date) and the withdrawal form + history.
 * Balance comes from the caller, which uses the ONE definition in
 * resellerBalances.ts (commission counts exactly once; reversed never).
 */
export default function EarningsCenter({
  commissions, withdrawals, availableBalance, withdrawConfig, savedPayment, onChanged,
}: {
  commissions: any[];
  withdrawals: any[];
  availableBalance: number;
  withdrawConfig: WithdrawalConfig;
  savedPayment?: { method: string; details: string } | null;
  onChanged: () => void;
}) {
  const [form, setForm] = useState({ amount: "", method: savedPayment?.method || "bkash", details: savedPayment?.details || "" });
  const [submitting, setSubmitting] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const sums = useMemo(() => {
    const s = { lifetime: 0, pending: 0, approved: 0, reversed: 0 };
    commissions.forEach((c) => {
      const amt = Number(c.commission_amount || 0);
      if (c.status === "reversed") s.reversed += amt;
      else {
        s.lifetime += amt;
        if (c.status === "approved") s.approved += amt;
        else s.pending += amt;
      }
    });
    return s;
  }, [commissions]);

  const paidOut = withdrawals.filter((w) => w.status === "paid").reduce((s, w) => s + Number(w.amount || 0), 0);
  const inFlight = withdrawals
    .filter((w) => ["pending", "approved", "processing"].includes(w.status))
    .reduce((s, w) => s + Number(w.amount || 0), 0);

  const handleWithdraw = async () => {
    const amount = Number(form.amount);
    if (!amount || amount <= 0) return toast.error("সঠিক পরিমাণ লিখুন");
    if (amount < withdrawConfig.minAmount) return toast.error(`সর্বনিম্ন উত্তোলনের পরিমাণ ৳${withdrawConfig.minAmount}`);
    if (amount > availableBalance) return toast.error(`অপর্যাপ্ত ব্যালেন্স — উত্তোলনযোগ্য: ৳${Math.round(availableBalance)}`);
    if (!form.details.trim()) return toast.error("অ্যাকাউন্ট নম্বর / বিবরণ দিন");
    setSubmitting(true);
    // request_withdrawal RPC re-checks min/fee/limit/balance server-side
    // and posts the ledger hold atomically.
    const { error } = await (supabase as any).rpc("request_withdrawal", {
      p_amount: amount,
      p_method: form.method,
      p_account_number: form.details.trim(),
    });
    setSubmitting(false);
    if (error) return toast.error(error.message);
    toast.success("উত্তোলনের আবেদন জমা হয়েছে");
    setForm((f) => ({ ...f, amount: "" }));
    onChanged();
  };

  const visibleCommissions = showAll ? commissions : commissions.slice(0, 15);
  const feePreview = Number(form.amount) > 0 ? withdrawalFee(Number(form.amount), withdrawConfig) : null;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard icon={Wallet} chip={CHIPS[0]} label="মোট কমিশন (lifetime)" value={fmtTk(sums.lifetime)} sub="ফেরত নেওয়া বাদে" />
        <StatCard icon={Hourglass} chip={CHIPS[1]} label="অপেক্ষমাণ কমিশন" value={fmtTk(sums.pending)} sub="অনুমোদনের অপেক্ষায়" />
        <StatCard icon={CheckCircle2} chip={CHIPS[2]} label="অনুমোদিত কমিশন" value={fmtTk(sums.approved)} sub="ওয়ালেটে যোগ হয়েছে / হবে" />
        <StatCard icon={ArrowDownCircle} chip={CHIPS[3]} label="পরিশোধিত (উত্তোলন)" value={fmtTk(paidOut)} sub={inFlight > 0 ? `প্রক্রিয়াধীন: ${fmtTk(inFlight)}` : undefined} />
        <StatCard icon={Undo2} chip={CHIPS[4]} label="ফেরত নেওয়া (reversed)" value={fmtTk(sums.reversed)} sub="বাতিল/রিটার্ন অর্ডার" />
      </div>

      <SectionCard icon={ListOrdered} chip={CHIPS[1]} title="কমিশনের হিসাব (অর্ডার অনুযায়ী)"
        sub="যোগ্য পরিমাণ = ডেলিভারি চার্জ বাদে অর্ডারের মূল্য">
        {commissions.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">এখনো কোনো কমিশন নেই — রেফারেল লিংক শেয়ার করে আয় শুরু করুন।</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b border-orange-100 text-left text-xs text-muted-foreground">
                    <th className="py-2 pr-3 font-semibold">তারিখ</th>
                    <th className="py-2 pr-3 font-semibold">অর্ডার</th>
                    <th className="py-2 pr-3 text-right font-semibold">যোগ্য পরিমাণ</th>
                    <th className="py-2 pr-3 text-right font-semibold">হার</th>
                    <th className="py-2 pr-3 text-right font-semibold">কমিশন</th>
                    <th className="py-2 font-semibold">অবস্থা</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleCommissions.map((c) => (
                    <tr key={c.id} className="border-b border-orange-50 align-middle">
                      <td className="py-2.5 pr-3 text-xs text-muted-foreground">{fmtDate(c.created_at)}</td>
                      <td className="py-2.5 pr-3 font-mono text-xs text-foreground">
                        {c.order_id ? `MMS-${String(c.order_id).slice(0, 8).toUpperCase()}` : "—"}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-muted-foreground">
                        {c.eligible_amount != null ? fmtTk(Number(c.eligible_amount)) : "—"}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-muted-foreground">
                        {c.rate_percent != null ? `${Number(c.rate_percent)}%` : "—"}
                      </td>
                      <td className={`py-2.5 pr-3 text-right font-semibold ${c.status === "reversed" ? "text-rose-600 line-through" : "text-emerald-600"}`}>
                        {fmtTk(Number(c.commission_amount || 0))}
                      </td>
                      <td className="py-2.5">
                        <StatusPill tone={commissionTone(c.status || "pending")}>
                          {commissionStatusLabel(c.status || "pending")}
                        </StatusPill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {commissions.length > 15 && (
              <button onClick={() => setShowAll((v) => !v)} className="mt-3 text-xs font-semibold text-orange-600 hover:underline">
                {showAll ? "কম দেখান" : `সব ${commissions.length}টি দেখান`}
              </button>
            )}
          </>
        )}
      </SectionCard>

      <SectionCard icon={Landmark} chip={CHIPS[2]} title="টাকা উত্তোলন (Withdraw)"
        sub={`উত্তোলনযোগ্য ব্যালেন্স: ${fmtTk(availableBalance)} • সর্বনিম্ন ${fmtTk(withdrawConfig.minAmount)}`}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
          <div>
            <label className={labelCls}>পরিমাণ (৳)</label>
            <input type="number" inputMode="numeric" placeholder={String(withdrawConfig.minAmount)}
              value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>পদ্ধতি</label>
            <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })} className={inputCls}>
              {withdrawConfig.methods.map((m) => (
                <option key={m} value={m}>{WITHDRAWAL_METHOD_LABELS[m] || m}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>অ্যাকাউন্ট নম্বর / বিবরণ</label>
            <input placeholder="01XXXXXXXXX" maxLength={200}
              value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} className={inputCls} />
          </div>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {withdrawConfig.feePercent > 0 && <>ফি: {withdrawConfig.feePercent}% • </>}
          {withdrawConfig.dailyLimit !== null && <>দৈনিক সীমা: {fmtTk(withdrawConfig.dailyLimit)} • </>}
          {feePreview
            ? feePreview.fee > 0
              ? <>ফি {fmtTk(feePreview.fee)} বাদে <b className="text-emerald-600">আপনি পাবেন: {fmtTk(feePreview.net)}</b></>
              : <b className="text-emerald-600">আপনি পাবেন: {fmtTk(feePreview.net)} (কোনো ফি নেই)</b>
            : "বিকাশ, নগদ, রকেট বা ব্যাংকে উত্তোলন করা যাবে।"}
        </p>
        <button onClick={handleWithdraw} disabled={submitting} className={`${primaryBtnCls} mt-3`}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />} উত্তোলনের আবেদন করুন
        </button>

        <div className="mt-5 space-y-2">
          <h3 className="text-sm font-bold text-foreground">উত্তোলনের ইতিহাস</h3>
          {withdrawals.length === 0 ? (
            <p className="py-3 text-center text-sm text-muted-foreground">এখনো কোনো উত্তোলন নেই</p>
          ) : withdrawals.map((w) => (
            <div key={w.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-orange-50/60 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">{fmtTk(Number(w.amount || 0))}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    {fmtDate(w.requested_at)} • {WITHDRAWAL_METHOD_LABELS[w.payment_method] || w.payment_method}
                  </span>
                </p>
                {w.net_amount != null && Number(w.fee_amount) > 0 && (
                  <p className="text-xs text-muted-foreground">ফি: {fmtTk(Number(w.fee_amount))} • প্রাপ্য: <span className="font-medium text-emerald-600">{fmtTk(Number(w.net_amount))}</span></p>
                )}
                {w.status === "rejected" && w.rejection_reason && <p className="text-xs text-rose-600">কারণ: {w.rejection_reason}</p>}
                {w.status === "paid" && w.transaction_id && <p className="font-mono text-xs text-emerald-600">TrxID: {w.transaction_id}</p>}
              </div>
              <StatusPill tone={withdrawalTone(w.status)}>{withdrawalStatusLabel(w.status)}</StatusPill>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
