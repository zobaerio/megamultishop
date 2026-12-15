import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  BadgeCheck, ChevronRight, Copy, Gift, History, Loader2, MonitorSmartphone,
  Package, Phone, ShieldCheck, Star, Ticket, Trash2, Truck, UserCheck,
} from "lucide-react";
import { bnNum } from "@/lib/affiliate";
import { thumbUrl } from "@/lib/imageThumb";
import { isValidBdMobile, normalizeBdMobile } from "@/lib/authValidation";

/**
 * Account-page upgrades (2026-12-15): profile completeness, phone OTP
 * verification, recent orders, coupon wallet, my reviews & Q&A, login
 * history, account deletion. All real data; OTP sending needs the SMS
 * provider secrets on the send-phone-otp edge function — until then the
 * UI says so honestly and nothing is marked verified.
 */

function Card({ title, icon: Icon, action, children }: {
  title: string; icon: any; action?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <section className="mms-account-card mms-rise mb-4 rounded-3xl border border-orange-100 bg-white p-4 sm:p-5">
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff7a2f] to-[#f32d45] text-white shadow-md shadow-orange-500/30">
          <Icon className="h-4 w-4" />
        </span>
        <h2 className="min-w-0 flex-1 font-display text-base font-extrabold text-foreground">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const STATUS_BN: Record<string, string> = {
  pending: "অপেক্ষমাণ", confirmed: "নিশ্চিত হয়েছে", processing: "প্রস্তুত হচ্ছে",
  shipped: "পাঠানো হয়েছে", out_for_delivery: "ডেলিভারির পথে", delivered: "ডেলিভারি সম্পন্ন",
  completed: "সম্পন্ন", cancelled: "বাতিল", returned: "রিটার্ন", refunded: "রিফান্ড",
  pending_verification: "যাচাই চলছে",
};

async function copyText(text: string, msg = "কপি হয়েছে!") {
  try { await navigator.clipboard.writeText(text); toast.success(msg); }
  catch { toast.error("কপি হয়নি — লেখাটা ধরে কপি করুন"); }
}

/* 1 ─ Profile completeness */
function Completeness({ profile, user, onEdit }: { profile: any; user: any; onEdit: () => void }) {
  const fields: Array<[string, boolean, string]> = [
    ["নাম", !!profile?.full_name, "আপনার নাম যোগ করুন"],
    ["প্রোফাইল ছবি", !!profile?.avatar_url, "প্রোফাইল ছবি যোগ করুন"],
    ["মোবাইল নম্বর", !!profile?.phone, "মোবাইল নম্বর যোগ করুন"],
    ["মোবাইল ভেরিফাইড", !!profile?.phone_verified_at, "মোবাইল নম্বর ভেরিফাই করুন"],
    ["ঠিকানা", !!profile?.address, "ঠিকানা যোগ করুন"],
    ["জেলা", !!profile?.district, "জেলা যোগ করুন"],
    ["জন্ম তারিখ", !!profile?.date_of_birth, "জন্ম তারিখ যোগ করুন"],
    ["লিঙ্গ", !!profile?.gender, "লিঙ্গ যোগ করুন"],
  ];
  const done = fields.filter((f) => f[1]).length;
  const pct = Math.round((done / fields.length) * 100);
  const missing = fields.filter((f) => !f[1]);
  return (
    <Card title="প্রোফাইল সম্পূর্ণতা" icon={UserCheck}>
      <div className="flex items-center gap-3">
        <p className="font-display text-2xl font-extrabold text-[#ff4b12]">{bnNum(pct)}%</p>
        <div className="h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-orange-100" role="progressbar"
          aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="প্রোফাইল সম্পূর্ণতা">
          <div className="h-full rounded-full bg-gradient-to-r from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] transition-all"
            style={{ width: `${pct}%` }} />
        </div>
        <p className="shrink-0 text-xs font-semibold text-muted-foreground">{bnNum(done)}/{bnNum(fields.length)}</p>
      </div>
      {missing.length === 0 ? (
        <p className="mt-2.5 flex items-center gap-1.5 text-sm font-bold text-emerald-700">
          <BadgeCheck className="h-4 w-4" /> আপনার প্রোফাইল সম্পূর্ণ!
        </p>
      ) : (
        <>
          <p className="mt-2.5 text-sm text-muted-foreground">
            বাকি আছে: {missing.map((m) => m[0]).join(", ")} — {missing[0][2]}।
          </p>
          <button onClick={onEdit}
            className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] px-3 py-2.5 text-sm font-extrabold text-white shadow-md shadow-orange-500/30 transition hover:brightness-110">
            তথ্য পূরণ করুন <ChevronRight className="h-4 w-4" />
          </button>
        </>
      )}
      <span className="hidden">{user?.id}</span>
    </Card>
  );
}

/* 2 ─ Phone OTP verification */
function PhoneVerify({ profile, refreshProfile }: { profile: any; refreshProfile: () => Promise<void> }) {
  const [phone, setPhone] = useState(profile?.phone || "");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"idle" | "sent">("idle");
  const [busy, setBusy] = useState(false);
  const [notConfigured, setNotConfigured] = useState(false);
  const verified = !!profile?.phone_verified_at;

  const send = async () => {
    if (!isValidBdMobile(phone)) return toast.error("সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (01XXXXXXXXX)");
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("send-phone-otp", {
      body: { phone: normalizeBdMobile(phone) },
    });
    setBusy(false);
    if (error || !data?.ok) {
      if (data?.configured === false || data?.error === "sms_not_configured") {
        setNotConfigured(true);
        toast.error("SMS সেবা এখনো চালু হয়নি — শীঘ্রই আসছে");
      } else if (data?.error === "rate_limited") toast.error("অনেকবার চেষ্টা হয়েছে — ১ ঘণ্টা পরে আবার চেষ্টা করুন");
      else toast.error("কোড পাঠানো যায়নি, আবার চেষ্টা করুন");
      return;
    }
    setStep("sent");
    toast.success("SMS-এ ৬ ডিজিটের কোড পাঠানো হয়েছে");
  };

  const verify = async () => {
    if (!/^\d{6}$/.test(code.trim())) return toast.error("৬ ডিজিটের কোড দিন");
    setBusy(true);
    const { data, error } = await (supabase as any).rpc("verify_phone_otp", { _code: code.trim() });
    setBusy(false);
    if (error || !data?.ok) {
      const map: Record<string, string> = {
        wrong_code: `ভুল কোড${data?.attempts_left != null ? ` — আর ${bnNum(data.attempts_left)} বার চেষ্টা করা যাবে` : ""}`,
        expired: "কোডের মেয়াদ শেষ — নতুন কোড নিন",
        too_many_attempts: "অনেকবার ভুল হয়েছে — নতুন কোড নিন",
        no_code: "আগে কোড পাঠান",
      };
      toast.error(map[data?.error] || "যাচাই হয়নি, আবার চেষ্টা করুন");
      return;
    }
    toast.success("মোবাইল নম্বর ভেরিফাই হয়েছে!");
    setStep("idle"); setCode("");
    await refreshProfile();
  };

  return (
    <Card title="মোবাইল নম্বর ভেরিফিকেশন" icon={ShieldCheck}>
      {verified ? (
        <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-emerald-700">
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-extrabold">
            <BadgeCheck className="h-3.5 w-3.5" /> ভেরিফাইড
          </span>
          {profile.phone_verified_number || profile.phone}
        </p>
      ) : (
        <div className="space-y-2.5">
          <p className="text-sm text-muted-foreground">
            নম্বর ভেরিফাই করলে অর্ডার নিশ্চিতকরণ দ্রুত হবে এবং অ্যাকাউন্ট নিরাপদ থাকবে।
          </p>
          <div className="flex gap-2">
            <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel"
              placeholder="01XXXXXXXXX" aria-label="মোবাইল নম্বর"
              className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-orange-200 bg-orange-50/50 px-3 py-2.5 text-sm font-semibold outline-none focus:border-[#ff4b12]" />
            <button onClick={send} disabled={busy}
              className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#ff7a2f] to-[#f32d45] px-4 py-2.5 text-sm font-extrabold text-white shadow-md shadow-orange-500/30 transition hover:brightness-110 disabled:opacity-60">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Phone className="h-4 w-4" />}
              {step === "sent" ? "আবার পাঠান" : "কোড পাঠান"}
            </button>
          </div>
          {notConfigured && (
            <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-semibold leading-relaxed text-amber-800">
              SMS পাঠানোর সেবা এখনো চালু হয়নি, তাই এখন কোড আসবে না। সেবা চালু হলেই এখান থেকে ভেরিফাই করা যাবে।
            </p>
          )}
          {step === "sent" && (
            <div className="flex gap-2">
              <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric" placeholder="৬ ডিজিটের কোড" aria-label="যাচাইকরণ কোড"
                className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-orange-200 bg-orange-50/50 px-3 py-2.5 text-center text-base font-extrabold tracking-[0.3em] outline-none focus:border-[#ff4b12]" />
              <button onClick={verify} disabled={busy}
                className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-60">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />} যাচাই করুন
              </button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

/* 3 ─ Recent orders */
function RecentOrders({ userId }: { userId: string }) {
  const [orders, setOrders] = useState<any[] | null>(null);
  useEffect(() => {
    (async () => {
      const { data } = await (supabase as any).from("orders")
        .select("id, tracking_id, total, order_status, created_at, order_items(product_name, quantity, selected_image)")
        .eq("user_id", userId).order("created_at", { ascending: false }).limit(3);
      setOrders(data || []);
    })();
  }, [userId]);
  return (
    <Card title="সাম্প্রতিক অর্ডার" icon={Package}
      action={<Link to="/dashboard/orders" className="flex shrink-0 items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-3.5 py-2 text-xs font-extrabold text-[#ff4b12] hover:bg-orange-100">সব অর্ডার <ChevronRight className="h-3.5 w-3.5" /></Link>}>
      {orders === null ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> লোড হচ্ছে…</p>
      ) : orders.length === 0 ? (
        <p className="text-sm text-muted-foreground">এখনো কোনো অর্ডার নেই।</p>
      ) : (
        <div className="space-y-2.5">
          {orders.map((o) => {
            const items = o.order_items || [];
            const img = items.find((i: any) => i.selected_image)?.selected_image;
            return (
              <div key={o.id} className="flex items-center gap-3 rounded-2xl border border-orange-100 bg-orange-50/50 p-3">
                {img ? (
                  <img src={thumbUrl(img, 200)} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" loading="lazy" />
                ) : (
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-[#ff4b12]"><Package className="h-6 w-6" /></span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-foreground">
                    {items[0]?.product_name || "অর্ডার"}{items.length > 1 ? ` +আরও ${bnNum(items.length - 1)}টি` : ""}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {new Date(o.created_at).toLocaleDateString("bn-BD", { day: "numeric", month: "short", year: "numeric" })}
                    {" · "}<span className="font-bold text-foreground">৳{bnNum(Math.round(Number(o.total || 0)))}</span>
                  </p>
                  <span className="mt-1 inline-block rounded-full bg-[#ff4b12]/10 px-2 py-0.5 text-[11px] font-bold text-[#ff4b12]">
                    {STATUS_BN[o.order_status] || o.order_status}
                  </span>
                </div>
                <Link to={o.tracking_id ? `/track-order?id=${encodeURIComponent(o.tracking_id)}` : "/dashboard/orders"}
                  className="flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-3 py-2 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110">
                  <Truck className="h-3.5 w-3.5" /> ট্র্যাক
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

/* 4 ─ Coupon wallet */
function CouponWallet() {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    (async () => {
      const { data, error } = await (supabase as any).rpc("get_my_coupon_wallet");
      if (error) setErr(true); else setData(data);
    })();
  }, []);
  const coupons = data?.coupons || [];
  const giftCards = data?.gift_cards || [];
  return (
    <Card title="কুপন ওয়ালেট" icon={Ticket}>
      {err ? (
        <p className="text-sm text-muted-foreground">কুপন লোড হয়নি — পেজ রিফ্রেশ করে দেখুন।</p>
      ) : data === null ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> লোড হচ্ছে…</p>
      ) : coupons.length === 0 && giftCards.length === 0 ? (
        <p className="text-sm text-muted-foreground">এখন কোনো সক্রিয় কুপন বা গিফট কার্ড নেই।</p>
      ) : (
        <div className="space-y-2.5">
          {coupons.map((c: any) => (
            <div key={c.code} className="flex items-center gap-3 rounded-2xl border border-dashed border-orange-300 bg-orange-50/60 p-3">
              <Ticket className="h-6 w-6 shrink-0 text-[#ff4b12]" />
              <div className="min-w-0 flex-1">
                <p className="font-mono text-sm font-extrabold text-foreground">{c.code}
                  {c.mine && <span className="ml-2 rounded-full bg-violet-100 px-2 py-0.5 font-sans text-[10px] font-bold text-violet-700">আমার কুপন</span>}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {c.discount_type === "percent" || c.discount_type === "percentage"
                    ? `${bnNum(Number(c.value))}% ছাড়` : `৳${bnNum(Number(c.value))} ছাড়`}
                  {Number(c.min_order) > 0 ? ` · সর্বনিম্ন অর্ডার ৳${bnNum(Number(c.min_order))}` : ""}
                  {c.expires_at ? ` · মেয়াদ ${new Date(c.expires_at).toLocaleDateString("bn-BD", { day: "numeric", month: "short" })}` : ""}
                  {c.uses_left != null ? ` · বাকি ${bnNum(c.uses_left)} বার` : ""}
                </p>
              </div>
              <button onClick={() => copyText(c.code, "কুপন কোড কপি হয়েছে!")}
                className="flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-orange-200 bg-white px-3 py-2 text-xs font-extrabold text-[#ff4b12] hover:bg-orange-50">
                <Copy className="h-3.5 w-3.5" /> কপি
              </button>
            </div>
          ))}
          {giftCards.map((g: any) => (
            <div key={g.code} className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3">
              <Gift className="h-6 w-6 shrink-0 text-emerald-600" />
              <div className="min-w-0 flex-1">
                <p className="font-mono text-sm font-extrabold text-foreground">{g.code}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  ব্যালেন্স <span className="font-bold text-emerald-700">৳{bnNum(Math.round(Number(g.balance || 0)))}</span>
                  {" / "}৳{bnNum(Math.round(Number(g.initial_value || 0)))}
                  {g.expires_at ? ` · মেয়াদ ${new Date(g.expires_at).toLocaleDateString("bn-BD", { day: "numeric", month: "short" })}` : ""}
                </p>
              </div>
              <button onClick={() => copyText(g.code, "গিফট কার্ড কোড কপি হয়েছে!")}
                className="flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-extrabold text-emerald-700 hover:bg-emerald-50">
                <Copy className="h-3.5 w-3.5" /> কপি
              </button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/* 5 ─ My reviews & Q&A */
function MyReviewsQA({ userId }: { userId: string }) {
  const [reviews, setReviews] = useState<any[] | null>(null);
  const [questions, setQuestions] = useState<any[]>([]);
  useEffect(() => {
    (async () => {
      const db = supabase as any;
      const [r, q] = await Promise.all([
        db.from("reviews").select("id, rating, comment, status, created_at, products(name, slug)")
          .eq("user_id", userId).order("created_at", { ascending: false }).limit(10),
        db.from("product_questions").select("id, question, answer, status, created_at, products(name, slug)")
          .eq("user_id", userId).order("created_at", { ascending: false }).limit(10),
      ]);
      setReviews(r.data || []);
      setQuestions(q.data || []);
    })();
  }, [userId]);
  return (
    <Card title="আমার রিভিউ ও প্রশ্ন" icon={Star}>
      {reviews === null ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> লোড হচ্ছে…</p>
      ) : reviews.length === 0 && questions.length === 0 ? (
        <p className="text-sm text-muted-foreground">এখনো কোনো রিভিউ বা প্রশ্ন করেননি। প্রোডাক্ট পেজ থেকে রিভিউ দিতে পারবেন।</p>
      ) : (
        <div className="space-y-2.5">
          {reviews.map((r) => (
            <div key={r.id} className="rounded-2xl border border-orange-100 bg-orange-50/50 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-0.5 text-amber-500" aria-label={`${r.rating} স্টার`}>
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className={`h-3.5 w-3.5 ${i < r.rating ? "fill-amber-400 text-amber-400" : "text-orange-200"}`} />
                  ))}
                </span>
                {r.products?.slug ? (
                  <Link to={`/product/${r.products.slug}`} className="min-w-0 truncate text-sm font-bold text-foreground hover:text-[#ff4b12]">{r.products.name}</Link>
                ) : <span className="text-sm font-bold text-foreground">প্রোডাক্ট</span>}
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                  {r.status === "approved" ? "প্রকাশিত" : r.status === "pending" ? "অনুমোদনের অপেক্ষায়" : r.status}
                </span>
              </div>
              {r.comment && <p className="mt-1.5 break-words text-sm text-muted-foreground">{r.comment}</p>}
            </div>
          ))}
          {questions.map((q) => (
            <div key={q.id} className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
              <p className="break-words text-sm font-bold text-foreground">প্রশ্ন: {q.question}</p>
              {q.products?.slug && (
                <Link to={`/product/${q.products.slug}`} className="mt-0.5 block truncate text-xs font-semibold text-sky-700 hover:underline">{q.products.name}</Link>
              )}
              <p className="mt-1.5 break-words text-sm text-muted-foreground">
                {q.answer ? `উত্তর: ${q.answer}` : "উত্তরের অপেক্ষায় আছে"}
              </p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/* 6 ─ Login history / devices */
function LoginHistory({ userId }: { userId: string }) {
  const [events, setEvents] = useState<any[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    (async () => {
      const { data } = await (supabase as any).from("login_events")
        .select("id, device_label, browser, os, created_at")
        .eq("user_id", userId).order("created_at", { ascending: false }).limit(10);
      setEvents(data || []);
    })();
  }, [userId]);

  const signOutOthers = async () => {
    setBusy(true);
    const { error } = await supabase.auth.signOut({ scope: "others" } as any);
    setBusy(false);
    if (error) toast.error("অন্য ডিভাইস থেকে লগআউট হয়নি, আবার চেষ্টা করুন");
    else toast.success("অন্য সব ডিভাইস থেকে লগআউট হয়ে গেছে");
  };

  return (
    <Card title="লগইন ইতিহাস ও ডিভাইস" icon={MonitorSmartphone}>
      {events === null ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> লোড হচ্ছে…</p>
      ) : events.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          এখন থেকে প্রতিটি লগইন এখানে রেকর্ড হবে — পরেরবার লগইন করলেই ডিভাইসের তালিকা দেখতে পাবেন।
        </p>
      ) : (
        <div className="space-y-2">
          {events.map((e, i) => (
            <div key={e.id} className="flex items-center gap-3 rounded-2xl border border-orange-100 bg-orange-50/50 px-3 py-2.5">
              <MonitorSmartphone className="h-5 w-5 shrink-0 text-[#ff4b12]" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-foreground">
                  {e.device_label || "ডিভাইস"}{i === 0 ? " · সর্বশেষ লগইন" : ""}
                </p>
                <p className="text-xs text-muted-foreground">
                  {[e.browser, e.os].filter(Boolean).join(" · ")}
                  {" · "}{new Date(e.created_at).toLocaleString("bn-BD", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
      <button onClick={signOutOthers} disabled={busy}
        className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm font-extrabold text-rose-600 transition hover:bg-rose-100 disabled:opacity-60">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <History className="h-4 w-4" />}
        অন্য সব ডিভাইস থেকে লগআউট করুন
      </button>
    </Card>
  );
}

/* 7 ─ Account deletion */
function DangerZone({ userId }: { userId: string }) {
  const [request, setRequest] = useState<any>(null);
  const [loaded, setLoaded] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const { data } = await (supabase as any).from("account_deletion_requests")
      .select("id, status, requested_at, scheduled_for")
      .eq("user_id", userId).eq("status", "pending").maybeSingle();
    setRequest(data || null);
    setLoaded(true);
  };
  useEffect(() => { void load(); }, [userId]);

  const submit = async () => {
    if (confirmText.trim() !== "DELETE") return toast.error('নিশ্চিত করতে DELETE লিখুন');
    setBusy(true);
    const { data, error } = await (supabase as any).rpc("request_account_deletion", { _reason: reason || null });
    setBusy(false);
    if (error || !data?.ok) return toast.error("অনুরোধ জমা হয়নি, আবার চেষ্টা করুন");
    toast.success("অ্যাকাউন্ট মুছে ফেলার অনুরোধ জমা হয়েছে");
    setConfirmText("");
    await load();
  };

  const cancel = async () => {
    setBusy(true);
    const { data, error } = await (supabase as any).rpc("cancel_account_deletion");
    setBusy(false);
    if (error || !data?.ok) return toast.error("বাতিল হয়নি, আবার চেষ্টা করুন");
    toast.success("অনুরোধ বাতিল হয়েছে — আপনার অ্যাকাউন্ট থাকছে");
    await load();
  };

  return (
    <section className="mms-rise mb-4 rounded-3xl border border-rose-200 bg-rose-50/60 p-4 sm:p-5">
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-md">
          <Trash2 className="h-4 w-4" />
        </span>
        <h2 className="min-w-0 flex-1 font-display text-base font-extrabold text-rose-700">অ্যাকাউন্ট মুছে ফেলুন</h2>
      </div>
      {!loaded ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> লোড হচ্ছে…</p>
      ) : request ? (
        <div className="space-y-3">
          <p className="rounded-xl bg-white px-3 py-2.5 text-sm font-semibold leading-relaxed text-rose-700">
            মুছে ফেলার অনুরোধ জমা আছে।{" "}
            {new Date(request.scheduled_for).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" })}{" "}
            তারিখের পর অ্যাকাউন্ট ও ব্যক্তিগত তথ্য মুছে ফেলা হবে। তার আগে যেকোনো সময় বাতিল করতে পারবেন।
          </p>
          <button onClick={cancel} disabled={busy}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 px-3 py-2.5 text-sm font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-60">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            অনুরোধ বাতিল করুন — অ্যাকাউন্ট রাখুন
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            অনুরোধের পর <strong className="text-foreground">৭ দিন</strong> সময় থাকবে মত বদলানোর। এরপর আপনার
            নাম, মোবাইল, ঠিকানাসহ ব্যক্তিগত তথ্য মুছে যাবে; হিসাবের প্রয়োজনে শুধু অর্ডারের পরিমাণ ও অবস্থা
            নাম-ঠিকানা ছাড়া সংরক্ষিত থাকবে। ওয়ালেট ব্যালেন্স থাকলে আগে তুলে নিন।
          </p>
          <input value={reason} onChange={(e) => setReason(e.target.value)}
            placeholder="কারণ (ঐচ্ছিক)" aria-label="মুছে ফেলার কারণ"
            className="min-h-[44px] w-full rounded-xl border border-rose-200 bg-white px-3 py-2.5 text-sm font-semibold outline-none focus:border-rose-400" />
          <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)}
            placeholder='নিশ্চিত করতে DELETE লিখুন' aria-label="DELETE লিখে নিশ্চিত করুন"
            className="min-h-[44px] w-full rounded-xl border border-rose-200 bg-white px-3 py-2.5 text-sm font-extrabold tracking-widest outline-none focus:border-rose-400" />
          <button onClick={submit} disabled={busy || confirmText.trim() !== "DELETE"}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-red-600 px-3 py-2.5 text-sm font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-50">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            অ্যাকাউন্ট মুছে ফেলার অনুরোধ করুন
          </button>
        </div>
      )}
    </section>
  );
}

export default function AccountUpgrades({ user, profile, onEdit, refreshProfile }: {
  user: any;
  profile: any;
  onEdit: () => void;
  refreshProfile: () => Promise<void>;
}) {
  return (
    <>
      <Completeness profile={profile} user={user} onEdit={onEdit} />
      <PhoneVerify profile={profile} refreshProfile={refreshProfile} />
      <RecentOrders userId={user.id} />
      <CouponWallet />
      <MyReviewsQA userId={user.id} />
      <LoginHistory userId={user.id} />
      <DangerZone userId={user.id} />
    </>
  );
}
