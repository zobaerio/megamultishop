import { useEffect, useRef, useState } from "react";
import { Bike, RotateCcw, UserPlus, ShoppingBag, Wallet, Hand } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Interactive team-commission demo — learn by tapping, not reading.
 * আপনি (top) → লেভেল ১ → ২ → ৩ → ৪ member chain. Tap who sells,
 * tap "অর্ডার ডেলিভারি হলো", watch commission flow up to every
 * upline: direct upline 1.5%, then 1%, 0.5%, 0.5% (admin defaults;
 * live rates read from site_settings, same keys as ResellerTeam).
 * Demo only — no real money, labelled উদাহরণ.
 */

const DEFAULT_RATES = [1.5, 1, 0.5, 0.5];
const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
const bn = (n: number) =>
  Math.round(n).toLocaleString("en-IN").replace(/\d/g, (d) => BN_DIGITS[+d]);
const bnRate = (r: number) => String(r).replace(/\d/g, (d) => BN_DIGITS[+d]).replace(".", ".");

const NODES = [
  { label: "আপনি", sub: "টিম লিডার", initial: "আ" },
  { label: "লেভেল ১ মেম্বার", sub: "আপনার সরাসরি মেম্বার", initial: "১" },
  { label: "লেভেল ২ মেম্বার", sub: "মেম্বারের মেম্বার", initial: "২" },
  { label: "লেভেল ৩ মেম্বার", sub: "", initial: "৩" },
  { label: "লেভেল ৪ মেম্বার", sub: "", initial: "৪" },
];
const AMOUNTS = [500, 1000, 2000, 5000];

export default function TeamCommissionDemo({ compact = false }: { compact?: boolean }) {
  const [rates, setRates] = useState<number[]>(DEFAULT_RATES);
  const [amount, setAmount] = useState(1000);
  const [seller, setSeller] = useState(4); // node index 1..4
  const [balances, setBalances] = useState<number[]>([0, 0, 0, 0, 0]);
  const [gains, setGains] = useState<number[]>([0, 0, 0, 0, 0]);
  const [active, setActive] = useState<number | null>(null);
  const [animating, setAnimating] = useState(false);
  const [deliveries, setDeliveries] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await (supabase as any)
          .from("site_settings").select("key,value")
          .in("key", ["team_level1_percent", "team_level2_percent", "team_level3_percent", "team_level4_percent"]);
        if (Array.isArray(data) && data.length) {
          const r = [...DEFAULT_RATES];
          data.forEach((row: any) => {
            const i = Number(String(row.key).match(/level(\d)/)?.[1]) - 1;
            const v = parseFloat(row.value);
            if (i >= 0 && i < 4 && !Number.isNaN(v)) r[i] = v;
          });
          setRates(r);
        }
      } catch { /* defaults stand */ }
    })();
    return () => timers.current.forEach(clearTimeout);
  }, []);

  const myGain = (amount * rates[seller - 1]) / 100;
  const progress = Math.min(100, (balances[0] / 500) * 100);

  const deliver = () => {
    if (animating) return;
    const earn: number[] = [0, 0, 0, 0, 0];
    for (let d = 1; d <= seller; d++) earn[seller - d] = (amount * rates[d - 1]) / 100;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    setGains(earn);
    setDeliveries((n) => n + 1);
    if (reduced) {
      setBalances((b) => b.map((v, i) => v + earn[i]));
      return;
    }
    setAnimating(true); setActive(seller);
    // money flows up: seller's direct upline first, then upward to আপনি
    for (let step = 0; step < seller; step++) {
      const node = seller - 1 - step;
      timers.current.push(setTimeout(() => {
        setActive(node);
        setBalances((b) => b.map((v, i) => (i === node ? v + earn[i] : v)));
      }, 350 + step * 420));
    }
    timers.current.push(setTimeout(() => { setActive(null); setAnimating(false); }, 350 + seller * 420 + 300));
  };

  const reset = () => {
    timers.current.forEach(clearTimeout);
    setBalances([0, 0, 0, 0, 0]); setGains([0, 0, 0, 0, 0]);
    setActive(null); setAnimating(false); setDeliveries(0);
  };

  return (
    <div className="overflow-hidden rounded-3xl border-2 border-[#FF4B12]/30 bg-gradient-to-b from-orange-50/80 to-card shadow-card">
      <style className="hidden">{`
        @keyframes tcd-pop { 0%{transform:scale(1)} 40%{transform:scale(1.12)} 100%{transform:scale(1)} }
        @keyframes tcd-rise { 0%{opacity:0;transform:translateY(6px)} 25%{opacity:1} 100%{opacity:0;transform:translateY(-18px)} }
        @keyframes tcd-pulse-ring { 0%{box-shadow:0 0 0 0 rgba(255,75,18,.45)} 100%{box-shadow:0 0 0 14px rgba(255,75,18,0)} }
        .tcd-pop{animation:tcd-pop .45s ease}
        .tcd-rise{animation:tcd-rise 1.1s ease forwards}
        .tcd-ring{animation:tcd-pulse-ring .8s ease-out}
        @media (prefers-reduced-motion: reduce){.tcd-pop,.tcd-rise,.tcd-ring{animation:none}}
      `}</style>

      <div className="p-4 sm:p-4">
        <p className="block px-2 text-center font-display text-base font-extrabold leading-snug text-foreground sm:text-xl">
          <Hand className="mr-1 inline h-5 w-5 align-[-3px] text-[#FF4B12]" /> নিজে টিপে দেখুন — টিম কমিশন কিভাবে আসে
        </p>
        <p className="mt-1 block px-2 text-center text-xs leading-relaxed text-muted-foreground">পড়তে হবে না। নিচের বাটনে টিপ দিলেই দেখতে পাবেন। (উদাহরণ)</p>

        {/* 3-step visual strip */}
        <div className="mx-auto mt-4 grid max-w-md grid-cols-3 items-start gap-1 text-center">
          {[
            { icon: UserPlus, t: "ফ্রি join", s: "লিংক / কোড" },
            { icon: ShoppingBag, t: "মেম্বার সেল", s: "ডেলিভারি হয়" },
            { icon: Wallet, t: "কমিশন আসে", s: "wallet-এ অটোমেটিক" },
          ].map((st, i) => (
            <div key={st.t} className="relative">
              {i < 2 && <span className="absolute right-[-8px] top-5 text-base font-bold text-[#FF4B12]/50">→</span>}
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#FF4B12] text-white shadow">
                <st.icon className="h-5 w-5" />
              </span>
              <p className="mt-1.5 block text-xs font-bold text-foreground">{st.t}</p>
              <p className="block text-[11px] leading-snug text-muted-foreground">{st.s}</p>
            </div>
          ))}
        </div>

        <div className={`mt-3 grid gap-3 ${compact ? "" : "md:grid-cols-2 md:items-start"}`}>
          {/* Team tree */}
          <div className="mx-auto w-full max-w-sm">
            {NODES.map((node, i) => (
              <div key={node.label}>
                {i > 0 && (
                  <div className="mx-auto flex h-7 w-10 items-center justify-center" aria-hidden>
                    <span className={`block h-full w-0.5 rounded ${active !== null && active < i ? "bg-[#FF4B12]" : "bg-orange-200"}`} />
                  </div>
                )}
                <button
                  type="button"
                  disabled={i === 0 || animating}
                  onClick={() => { setSeller(i); setGains([0, 0, 0, 0, 0]); }}
                  aria-pressed={seller === i}
                  className={`relative flex min-h-[56px] w-full items-center gap-3 rounded-2xl border-2 px-3 py-2 text-left transition ${
                    i === 0
                      ? "border-[#FF4B12] bg-[#FF4B12] text-white shadow-lg"
                      : seller === i
                        ? "border-[#FF4B12] bg-orange-100 dark:bg-card"
                        : "border-orange-100 bg-white hover:border-orange-300 dark:bg-card"
                  } ${active === i ? "tcd-pop tcd-ring" : ""}`}
                >
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-display text-lg font-extrabold ${
                    i === 0 ? "bg-white text-[#FF4B12]" : "bg-gradient-to-br from-[#FF4B12] to-[#F32D45] text-white"
                  }`}>{node.initial}</span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm font-extrabold ${i === 0 ? "text-white" : "text-foreground"}`}>
                      {node.label}
                      {seller === i && <span className="ml-2 rounded-full bg-[#FF4B12] px-2 py-0.5 text-[10px] font-bold text-white">সেল করছে</span>}
                    </span>
                    {node.sub && <span className={`block text-[11px] ${i === 0 ? "text-white/85" : "text-muted-foreground"}`}>{node.sub}</span>}
                  </span>
                  <span className="relative shrink-0 text-right">
                    <span className={`block text-[10px] font-semibold ${i === 0 ? "text-white/85" : "text-muted-foreground"}`}>wallet</span>
                    <span className={`block font-display text-base font-extrabold ${i === 0 ? "text-white" : "text-[#FF4B12]"}`}>৳{bn(balances[i])}</span>
                    {gains[i] > 0 && (active === null || active <= i) && (
                      <span key={`${deliveries}-${i}`} className="tcd-rise absolute -top-4 right-0 whitespace-nowrap rounded-full bg-green-600 px-2 py-0.5 text-[11px] font-extrabold text-white">
                        +৳{bn(gains[i])}
                      </span>
                    )}
                  </span>
                </button>
              </div>
            ))}
            <p className="mt-2 text-center text-[11px] text-muted-foreground">কে সেল করবে, সেই মেম্বারে টিপ দিন</p>
          </div>

          {/* Controls */}
          <div className="mx-auto w-full max-w-sm">
            <p className="text-sm font-bold text-foreground">অর্ডারের দাম কত?</p>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {AMOUNTS.map((a) => (
                <button key={a} type="button" onClick={() => setAmount(a)} aria-pressed={amount === a}
                  className={`min-h-[44px] rounded-xl border-2 text-sm font-extrabold transition ${
                    amount === a ? "border-[#FF4B12] bg-[#FF4B12] text-white" : "border-orange-200 bg-white text-foreground hover:border-[#FF4B12] dark:bg-card"
                  }`}>৳{bn(a)}</button>
              ))}
            </div>
            <input type="range" min={200} max={10000} step={100} value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              aria-label="অর্ডারের দাম"
              className="mt-3 w-full accent-[#FF4B12]" />
            <p className="text-center text-xs text-muted-foreground">
              {NODES[seller].label} ৳{bn(amount)} সেল করলে আপনি পাবেন{" "}
              <b className="text-base text-[#FF4B12]">৳{bn(myGain)}</b> ({bnRate(rates[seller - 1])}%)
            </p>

            <button type="button" onClick={deliver} disabled={animating}
              className="mt-3 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#FF4B12] to-[#F32D45] font-display text-lg font-extrabold text-white shadow-lg transition hover:opacity-95 disabled:opacity-60">
              <Bike className="h-6 w-6" /> {animating ? "কমিশন যাচ্ছে…" : "অর্ডার ডেলিভারি হলো"}
            </button>
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                ডেলিভারি: <b className="text-foreground">{bn(deliveries)}টা</b> • আপনি মোট পেলেন:{" "}
                <b className="text-[#FF4B12]">৳{bn(balances[0])}</b>
              </p>
              <button type="button" onClick={reset}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 text-xs font-bold text-muted-foreground hover:text-[#FF4B12]">
                <RotateCcw className="h-3.5 w-3.5" /> আবার শুরু
              </button>
            </div>

            <div className="mt-1">
              <div className="flex justify-between text-[11px] font-semibold text-muted-foreground">
                <span>টাকা তোলা (৳৫০০+)</span>
                <span>{balances[0] >= 500 ? "এখন তুলতে পারবেন!" : `আর ৳${bn(500 - balances[0])} হলেই তুলতে পারবেন`}</span>
              </div>
              <div className="mt-1 h-3 overflow-hidden rounded-full bg-orange-100">
                <div className="h-full rounded-full bg-gradient-to-r from-[#FF4B12] to-green-500 transition-all duration-700" style={{ width: `${progress}%` }} />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" disabled={animating}
                onClick={() => { setSeller(1); setGains([0, 0, 0, 0, 0]); }}
                className="min-h-[44px] rounded-xl border border-orange-200 bg-white px-2 text-xs font-bold text-foreground hover:border-[#FF4B12] dark:bg-card">
                সরাসরি মেম্বার সেল করলে?
              </button>
              <button type="button" disabled={animating}
                onClick={() => { setSeller(4); setGains([0, 0, 0, 0, 0]); }}
                className="min-h-[44px] rounded-xl border border-orange-200 bg-white px-2 text-xs font-bold text-foreground hover:border-[#FF4B12] dark:bg-card">
                লেভেল ৪ মেম্বার সেল করলে?
              </button>
            </div>
          </div>
        </div>

        <p className="mt-4 text-center text-[11px] leading-relaxed text-muted-foreground">
          ডেলিভারি হলেই কমিশন wallet-এ জমা হয়; অর্ডার cancel/return হলে কমিশন ফেরত যায়। আয় টিমের আসল বিক্রির উপর নির্ভর করে।
        </p>
      </div>
    </div>
  );
}
