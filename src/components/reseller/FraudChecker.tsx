import { useEffect, useRef, useState } from "react";
import {
  ShieldAlert, ShieldCheck, ShieldQuestion, Search, Loader2,
  Package, CheckCircle2, XCircle, Undo2, Hourglass, Percent,
} from "lucide-react";
import {
  checkCustomerFraud, fraudErrorMessage, normalizeBdPhone,
  RISK_META, type FraudCheckResult,
} from "@/lib/fraudCheck";

/**
 * ফ্রড কাস্টমার চেকার — aggregate-only order history for a phone number
 * via the check_customer_fraud RPC (no name/address/order details).
 * Used as a full card in the reseller dashboard + admin orders tab,
 * and as a compact auto-check inside the reseller order form.
 */

const bn = (n: number) => n.toLocaleString("bn-BD");

function RiskIcon({ level, className }: { level: FraudCheckResult["risk_level"]; className?: string }) {
  if (level === "safe") return <ShieldCheck className={className} />;
  if (level === "new") return <ShieldQuestion className={className} />;
  return <ShieldAlert className={className} />;
}

function ResultStats({ r }: { r: FraudCheckResult }) {
  const stats = [
    { icon: Package, label: "মোট অর্ডার", value: bn(r.total_orders), tone: "text-foreground" },
    { icon: CheckCircle2, label: "ডেলিভার হয়েছে", value: bn(r.delivered_count), tone: "text-emerald-600" },
    { icon: XCircle, label: "বাতিল", value: bn(r.cancelled_count), tone: "text-rose-600" },
    { icon: Undo2, label: "রিটার্ন", value: bn(r.returned_count + r.refunded_count), tone: "text-rose-600" },
    { icon: Hourglass, label: "চলমান (পেন্ডিং)", value: bn(r.pending_processing_count), tone: "text-amber-600" },
    {
      icon: Percent, label: "সফলতার হার",
      value: r.success_rate === null ? "—" : `${bn(r.success_rate)}%`,
      tone: "text-foreground",
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-2 min-[420px]:grid-cols-3">
      {stats.map((s) => (
        <div key={s.label} className="rounded-xl bg-muted/50 px-3 py-2.5 text-center">
          <s.icon className={`mx-auto mb-1 h-4 w-4 ${s.tone}`} />
          <p className={`text-base font-bold leading-tight ${s.tone}`}>{s.value}</p>
          <p className="text-[11px] text-muted-foreground">{s.label}</p>
        </div>
      ))}
    </div>
  );
}

export default function FraudChecker() {
  const [phone, setPhone] = useState("");
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<FraudCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runCheck = async () => {
    if (checking) return;
    setChecking(true);
    setError(null);
    try {
      setResult(await checkCustomerFraud(phone));
    } catch (err) {
      setResult(null);
      setError(fraudErrorMessage(err));
    } finally {
      setChecking(false);
    }
  };

  const meta = result ? RISK_META[result.risk_level] : null;

  return (
    <div className="rounded-2xl border border-orange-100 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="flex items-center gap-2 font-display text-base font-bold text-foreground">
        <ShieldAlert className="h-5 w-5 text-orange-500" /> ফ্রড কাস্টমার চেকার
      </h2>
      <p className="mb-4 mt-1 text-xs text-muted-foreground">
        অর্ডার নেওয়ার আগে কাস্টমারের মোবাইল নম্বর দিয়ে যাচাই করুন — এই নম্বরে আগে কয়টি অর্ডার
        ডেলিভার হয়েছে, কয়টি বাতিল/রিটার্ন হয়েছে তা দেখা যাবে। কাস্টমারের নাম-ঠিকানা দেখানো হয় না।
      </p>

      <div className="flex gap-2">
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && runCheck()}
          className="min-w-0 flex-1 rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          placeholder="01XXXXXXXXX"
          inputMode="tel"
          aria-label="কাস্টমারের মোবাইল নম্বর"
        />
        <button
          type="button"
          onClick={runCheck}
          disabled={checking || !phone.trim()}
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-gradient-to-r from-orange-500 to-rose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-orange-500/25 disabled:opacity-50"
        >
          {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          চেক করুন
        </button>
      </div>

      {error && (
        <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      )}

      {result && meta && (
        <div className="mt-4 space-y-3">
          <div className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2.5 ${meta.banner}`}>
            <RiskIcon level={result.risk_level} className="h-5 w-5 shrink-0" />
            <span className="text-sm font-semibold">{result.phone}</span>
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${meta.badge}`}>
              {result.risk_label}
            </span>
            {result.success_rate !== null && (
              <span className="text-xs">সফলতার হার {bn(result.success_rate)}%</span>
            )}
          </div>
          <ResultStats r={result} />
          <p className="text-xs text-muted-foreground">{meta.advice}</p>
        </div>
      )}
    </div>
  );
}

/**
 * Compact auto-check for the reseller order form: runs (debounced) once
 * a valid 11-digit number is present, warns on caution/risky, stays
 * neutral for new/safe. Never blocks ordering.
 */
export function FraudAutoCheck({ phone }: { phone: string }) {
  const [result, setResult] = useState<FraudCheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const lastChecked = useRef<string | null>(null);

  useEffect(() => {
    const normalized = normalizeBdPhone(phone);
    if (!normalized) {
      setResult(null);
      setChecking(false);
      return;
    }
    if (normalized === lastChecked.current) return;
    setChecking(true);
    const t = setTimeout(async () => {
      try {
        const r = await checkCustomerFraud(normalized);
        lastChecked.current = normalized;
        setResult(r);
      } catch {
        // Auto-check is advisory only — stay silent on errors/rate limit.
        setResult(null);
      } finally {
        setChecking(false);
      }
    }, 700);
    return () => clearTimeout(t);
  }, [phone]);

  if (checking && !result) {
    return (
      <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin" /> কাস্টমারের আগের অর্ডার ইতিহাস যাচাই হচ্ছে…
      </p>
    );
  }
  if (!result) return null;

  const meta = RISK_META[result.risk_level];
  const warn = result.risk_level === "risky" || result.risk_level === "caution";
  return (
    <div className={`mt-1.5 flex items-start gap-1.5 rounded-lg border px-2.5 py-2 text-xs ${meta.banner}`}>
      <RiskIcon level={result.risk_level} className="mt-0.5 h-4 w-4 shrink-0" />
      <span>
        <strong>{result.risk_label}</strong>
        {result.total_orders > 0 ? (
          <>
            {" "}— মোট {bn(result.total_orders)} অর্ডার, ডেলিভার {bn(result.delivered_count)},
            বাতিল {bn(result.cancelled_count)}, রিটার্ন {bn(result.returned_count + result.refunded_count)}
            {result.success_rate !== null && <>, সফলতা {bn(result.success_rate)}%</>}
            {warn && <>। ডেলিভারি চার্জ অগ্রিম নেওয়ার কথা ভাবুন।</>}
          </>
        ) : (
          <> — এই নম্বরে আগের অর্ডার নেই।</>
        )}
      </span>
    </div>
  );
}
