import { useEffect, useState } from "react";
import { getStoredAffiliateRef } from "@/lib/affiliate";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import BackButton from "@/components/ui/BackButton";
import { DropshippingDiagramSquare } from "@/components/reseller/DropshippingDiagram";

const benefits = [
  { icon: "💰", title: "জিরো ইনভেস্টমেন্ট", desc: "কোন পূঁজি লাগবে না, সম্পূর্ণ ফ্রি তে শুরু করুন" },
  { icon: "📦", title: "হাজারো প্রোডাক্ট", desc: "অসংখ্য ক্যাটেগরির প্রোডাক্ট থেকে বেছে বিক্রি করুন" },
  { icon: "💸", title: "ওয়ালেটে লাভ", desc: "ডেলিভারি সম্পন্ন হলে লাভ ওয়ালেটে জমা হয়" },
  { icon: "🏷️", title: "আপনার ব্র্যান্ডে ডেলিভারি", desc: "আপনার শপের নামে ইনভয়েস ও প্যাকেজিং" },
  { icon: "📊", title: "রিয়েল-টাইম ড্যাশবোর্ড", desc: "সেলস, কমিশন ও উইথড্র ট্র্যাক করুন" },
  { icon: "📞", title: "ডেডিকেটেড সাপোর্ট", desc: "যেকোনো সমস্যায় কল সেন্টার সাপোর্ট" },
];

const faqs = [
  {
    q: "রিসেলার হতে কি কোন খরচ লাগে?",
    a: "না, সম্পূর্ণ ফ্রি তে রেজিস্ট্রেশন করতে পারবেন। কোন প্রকার ফি বা চার্জ নেই।",
  },
  {
    q: "কমিশন কিভাবে পাবো?",
    a: "আপনার রেফারেল লিংক দিয়ে কেউ অর্ডার করলে ১০% কমিশন আপনার অ্যাকাউন্টে জমা হবে। ডেলিভারি কনফার্ম হলেই টাকা উইথড্র করতে পারবেন।",
  },
  {
    q: "টাকা কিভাবে উইথড্র করব?",
    a: "ওয়ালেট ব্যালেন্স ৳৫০০ বা তার বেশি হলে বিকাশ, নগদ, রকেট অথবা ব্যাংক অ্যাকাউন্টে উইথড্র রিকুয়েস্ট দিতে পারবেন। রিভিউ শেষে পেমেন্ট প্রসেস করা হয়।",
  },
  {
    q: "প্রোডাক্ট কিভাবে সেল করব?",
    a: "প্রোডাক্টের ছবি ও ডেসক্রিপশন ডাউনলোড করে আপনার Facebook পেজ, গ্রুপ বা ওয়েবসাইটে পোস্ট করুন। অর্ডার পেলে আমাদের প্ল্যাটফর্মে প্লেস করুন।",
  },
  {
    q: "ডেলিভারি কে করবে?",
    a: "আমরাই ডেলিভারি করব আপনার শপের নামে। আপনাকে স্টক রাখতে বা শিপিং নিয়ে চিন্তা করতে হবে না।",
  },
  {
    q: "রিটার্ন বা ক্যান্সেল হলে কি হবে?",
    a: "রিটার্ন বা ক্যান্সেল হলে কমিশন কাটা যাবে। তবে আমাদের রিটার্ন রেট অত্যন্ত কম কারণ সকল প্রোডাক্ট কোয়ালিটি চেক করা।",
  },
];

type RegState = {
  status: string;
  rejection_reason?: string | null;
  shop_name?: string | null;
} | null;

export default function ResellerRegister() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const referralRef =
    searchParams.get("ref") ||
    (typeof localStorage !== "undefined" ? getStoredAffiliateRef() || null : null);
  const [loading, setLoading] = useState(false);
  const [reg, setReg] = useState<RegState>(null);
  const [regLoaded, setRegLoaded] = useState(false);
  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    city: "",
    address: "",
    shopName: "",
    facebookPage: "",
    experience: "",
    note: "",
    paymentMethod: "",
    paymentDetails: "",
  });
  const [termsAgreed, setTermsAgreed] = useState(false);
  const [sellerCode, setSellerCode] = useState("");
  const [sellerCodeMsg, setSellerCodeMsg] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  // Load any existing application + prefill identity fields.
  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await (supabase.from("reseller_registrations") as any)
        .select("status, rejection_reason, shop_name")
        .eq("user_id", user.id)
        .maybeSingle();
      setReg((data as RegState) ?? null);
      setRegLoaded(true);
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("user_id", user.id)
        .maybeSingle();
      setForm((f) => ({
        ...f,
        fullName: f.fullName || (profile as any)?.full_name || "",
        email: f.email || user.email || "",
      }));
    })();
  }, [user]);

  const handleApply = async () => {
    if (!user) {
      toast.error("Please login first");
      return;
    }
    if (!form.fullName.trim()) return toast.error("আপনার পুরো নাম লিখুন");
    if (!/^01\d{9}$/.test(form.phone.trim())) return toast.error("সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (01 দিয়ে শুরু)");
    if (!form.city.trim()) return toast.error("আপনার জেলা/শহর লিখুন");
    if (!form.shopName.trim()) return toast.error("আপনার শপের নাম লিখুন");
    if (!form.paymentMethod) return toast.error("পেমেন্টের মাধ্যম নির্বাচন করুন (বিকাশ/নগদ/রকেট/ব্যাংক)");
    if (form.paymentDetails.trim().length < 6) return toast.error("পেমেন্টের নম্বর/অ্যাকাউন্টের তথ্য সঠিকভাবে লিখুন");
    if (!termsAgreed) return toast.error("শর্তাবলিতে সম্মতি দিতে হবে");
    // Seller code is optional. Explicit code entry wins over a referral
    // link ref; an invalid code never blocks free registration.
    let effectiveRef: string | null = referralRef || null;
    const code = sellerCode.trim();
    if (code) {
      const { data: v } = await (supabase as any).rpc("validate_seller_code", { p_code: code });
      const row = Array.isArray(v) ? v[0] : v;
      if (row?.valid) {
        effectiveRef = code;
      } else {
        toast.warning("সেলার কোডটি মিলল না — কোড ছাড়াই আবেদন জমা হচ্ছে। কোড ঠিক থাকলে আবার যাচাই করে নিন।");
        effectiveRef = referralRef || null;
      }
    }
    setLoading(true);
    const { error } = await (supabase.from("reseller_registrations") as any).insert({
      user_id: user.id,
      status: "pending",
      full_name: form.fullName.trim(),
      phone: form.phone.trim(),
      email: form.email.trim() || null,
      city: form.city.trim(),
      address: form.address.trim() || null,
      shop_name: form.shopName.trim(),
      facebook_page: form.facebookPage.trim() || null,
      experience: form.experience || null,
      applicant_note: form.note.trim() || null,
      payment_method: form.paymentMethod,
      payment_details: form.paymentDetails.trim(),
      terms_agreed: true,
      referral_ref: effectiveRef,
    });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("✅ আবেদন জমা হয়েছে! রিভিউ শেষে নোটিফিকেশনে জানিয়ে দেওয়া হবে।");
    setReg({ status: "pending", shop_name: form.shopName.trim() });
  };

  const handleReapply = async () => {
    if (!user) return;
    setLoading(true);
    const { error } = await (supabase.from("reseller_registrations") as any)
      .delete()
      .eq("user_id", user.id)
      .eq("status", "rejected");
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setReg(null);
  };

  if (!user) {
    return (
      <div className="container py-10 sm:py-16 text-center">
        <h1 className="text-2xl font-display font-bold mb-4">রিসেলার হিসেবে যোগ দিন</h1>
        <p className="text-muted-foreground mb-4">রিসেলার হতে প্রথমে লগইন করুন।</p>
        <Link to="/login" className="text-primary hover:underline">লগইন করুন</Link>
        <div className="mx-auto mt-8 max-w-md text-left">
          <DropshippingDiagramSquare />
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          বিস্তারিত জানতে{" "}
          <Link to="/reseller-program" className="font-semibold text-primary hover:underline">
            রিসেলার প্রোগ্রাম
          </Link>{" "}
          পেজ দেখুন — অর্ডার ও কমিশনের বিস্তারিত গাইডসহ।
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="container pt-6">
        <BackButton />
      </div>
      {/* Hero / Application Card */}
      <section className="container py-8 sm:py-16">
        <div className="max-w-md mx-auto bg-card rounded-xl border border-border p-6 sm:p-8 shadow-card">
          <h1 className="text-xl sm:text-2xl font-display font-bold text-foreground mb-2 text-center">
            🎯 রিসেলার হিসেবে যোগ দিন
          </h1>
          <p className="text-sm text-muted-foreground mb-6 text-center">
            নিজের দাম বসিয়ে লাভ করুন — আবেদন জমা দিন, অ্যাডমিন রিভিউ করে অনুমোদন দিলেই ড্যাশবোর্ড চালু হবে।{" "}
            <Link to="/reseller-program" className="font-semibold text-primary hover:underline">
              প্রোগ্রাম সম্পর্কে জানুন →
            </Link>
          </p>

          {referralRef && !reg && (
            <p className="mb-4 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-center text-xs font-medium text-orange-700">
              🎁 আপনি বন্ধুর রেফারেল লিংক থেকে এসেছেন — অনুমোদিত হলে আপনার বন্ধু জয়েন বোনাস পাবেন।
            </p>
          )}

          {!regLoaded ? (
            <p className="text-center text-sm text-muted-foreground py-6">লোড হচ্ছে...</p>
          ) : reg?.status === "approved" ? (
            <div className="text-center py-4">
              <p className="text-4xl mb-3">🎉</p>
              <p className="font-semibold text-foreground mb-2">আপনি একজন অনুমোদিত রিসেলার!</p>
              <p className="text-sm text-muted-foreground mb-5">আপনার ড্যাশবোর্ড থেকে প্রোডাক্ট শেয়ার করে আয় শুরু করুন।</p>
              <button
                onClick={() => navigate("/reseller")}
                className="w-full px-6 py-3 rounded-lg bg-gradient-primary text-primary-foreground font-bold text-sm hover:opacity-90 transition-opacity"
              >
                আমার ড্যাশবোর্ডে যান →
              </button>
            </div>
          ) : reg?.status === "pending" || reg?.status === "under_review" ? (
            <div className="text-center py-4">
              <p className="text-4xl mb-3">⏳</p>
              <p className="font-semibold text-foreground mb-2">আপনার আবেদন রিভিউ চলছে</p>
              <p className="text-sm text-muted-foreground">
                {reg.shop_name ? <>“{reg.shop_name}” শপের </> : null}
                আবেদনটি {reg.status === "under_review" ? "রিভিউতে আছে (under review)" : "জমা হয়েছে (pending)"}।
                অনুমোদিত হলেই নোটিফিকেশনে জানিয়ে দেওয়া হবে। একই অ্যাকাউন্ট থেকে দ্বিতীয় আবেদন করা যাবে না।
              </p>
            </div>
          ) : reg?.status === "suspended" || reg?.status === "deactivated" ? (
            <div className="text-center py-4">
              <p className="text-4xl mb-3">⛔</p>
              <p className="font-semibold text-foreground mb-2">
                আপনার রিসেলার অ্যাকাউন্ট {reg.status === "suspended" ? "সাময়িকভাবে স্থগিত" : "বন্ধ"} আছে
              </p>
              <p className="text-sm text-muted-foreground">বিস্তারিত জানতে আমাদের সাপোর্টে যোগাযোগ করুন।</p>
            </div>
          ) : (
            <div className="space-y-3">
              {reg?.status === "rejected" && (
                <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-sm">
                  <p className="font-semibold text-destructive mb-1">আগের আবেদনটি গৃহীত হয়নি</p>
                  {reg.rejection_reason && <p className="text-muted-foreground">কারণ: {reg.rejection_reason}</p>}
                  <button
                    onClick={handleReapply}
                    disabled={loading}
                    className="mt-2 text-primary font-semibold hover:underline disabled:opacity-50"
                  >
                    তথ্য ঠিক করে আবার আবেদন করুন →
                  </button>
                </div>
              )}
              {reg?.status !== "rejected" && (
                <>
                  <div>
                    <label className="text-xs font-semibold text-foreground">আপনার পুরো নাম *</label>
                    <input value={form.fullName} onChange={set("fullName")} placeholder="যেমন: মোঃ রফিকুল ইসলাম" className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground">মোবাইল নম্বর (WhatsApp) *</label>
                    <input value={form.phone} onChange={set("phone")} placeholder="01XXXXXXXXX" inputMode="tel" className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground">ইমেইল</label>
                    <input value={form.email} onChange={set("email")} placeholder="you@example.com" inputMode="email" className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground">আপনার শপের নাম *</label>
                    <input value={form.shopName} onChange={set("shopName")} placeholder="যেমন: Rafik Fashion Shop" className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-foreground">জেলা/শহর *</label>
                      <input value={form.city} onChange={set("city")} placeholder="যেমন: সাতক্ষীরা" className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground" />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-foreground">অভিজ্ঞতা</label>
                      <select value={form.experience} onChange={set("experience")} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground">
                        <option value="">নির্বাচন করুন</option>
                        <option value="new">একদম নতুন</option>
                        <option value="lt1">১ বছরের কম</option>
                        <option value="1-3">১–৩ বছর</option>
                        <option value="3plus">৩+ বছর</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground">ঠিকানা</label>
                    <input value={form.address} onChange={set("address")} placeholder="বাসা/হোল্ডিং, রোড, এলাকা" className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground">Facebook পেজের লিংক (যদি থাকে)</label>
                    <input value={form.facebookPage} onChange={set("facebookPage")} placeholder="facebook.com/yourpage" className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground">কেন রিসেলার হতে চান?</label>
                    <textarea value={form.note} onChange={set("note")} rows={2} maxLength={500} placeholder="আপনার বিক্রির পরিকল্পনা বা অভিজ্ঞতা সংক্ষেপে লিখুন..." className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground" />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-foreground">পেমেন্টের মাধ্যম *</label>
                      <select value={form.paymentMethod} onChange={set("paymentMethod")} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground">
                        <option value="">নির্বাচন করুন</option>
                        <option value="bkash">বিকাশ (bKash)</option>
                        <option value="nagad">নগদ (Nagad)</option>
                        <option value="rocket">রকেট (Rocket)</option>
                        <option value="bank">ব্যাংক অ্যাকাউন্ট</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-foreground">
                        {form.paymentMethod === "bank" ? "ব্যাংক অ্যাকাউন্টের তথ্য *" : "পেমেন্ট নম্বর *"}
                      </label>
                      <input
                        value={form.paymentDetails}
                        onChange={set("paymentDetails")}
                        placeholder={form.paymentMethod === "bank" ? "ব্যাংকের নাম, অ্যাকাউন্ট নম্বর, শাখা" : "01XXXXXXXXX"}
                        inputMode={form.paymentMethod === "bank" ? "text" : "tel"}
                        className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    উইথড্রের টাকা এই নম্বর/অ্যাকাউন্টেই যাবে — নিজের নামে থাকা নম্বর বা অ্যাকাউন্ট দিন।
                  </p>
                  <div>
                    <label className="text-xs font-semibold text-foreground">সেলার কোড (যদি থাকে)</label>
                    <input value={sellerCode} onChange={(e) => { setSellerCode(e.target.value); setSellerCodeMsg(null); }}
                      onBlur={async () => {
                        const code = sellerCode.trim();
                        if (!code) return;
                        const { data: v } = await (supabase as any).rpc("validate_seller_code", { p_code: code });
                        const row = Array.isArray(v) ? v[0] : v;
                        setSellerCodeMsg(row?.valid
                          ? `✅ কোড ঠিক আছে${row.shop_name ? ` — ${row.shop_name}-এর টিমে যোগ দেবেন` : ""}`
                          : "⚠️ এই কোডে কোনো সেলার পাওয়া গেল না। কোড ছাড়াও ফ্রিতে আবেদন করা যাবে।");
                      }}
                      placeholder="যেমন: MMS-AB12CD34" className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground" />
                    <p className="mt-1 text-[11px] text-muted-foreground">কারো টিমে যোগ দিতে চাইলে তার সেলার কোড বসান। রেফারেল লিংক দিয়ে এলেও টিমে যোগ হবে — কোড বসালে কোডটাই প্রাধান্য পাবে। কোড না থাকলেও আবেদন সম্পূর্ণ ফ্রি।</p>
                    {sellerCodeMsg && <p className="mt-1 text-[11px] font-semibold text-orange-700">{sellerCodeMsg}</p>}
                  </div>
                  <label className="flex items-start gap-2.5 rounded-lg border border-border bg-background p-3 text-sm text-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={termsAgreed}
                      onChange={(e) => setTermsAgreed(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#FF5722]"
                    />
                    <span className="text-[13px] leading-relaxed">
                      আমি রিসেলার প্রোগ্রামের{" "}
                      <Link
                        to="/reseller-program#terms"
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-primary hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        শর্তাবলি ও নির্দেশিকা
                      </Link>{" "}
                      পড়েছি এবং তাতে সম্মত আছি। *
                    </span>
                  </label>
                  <button
                    onClick={handleApply}
                    disabled={loading || !termsAgreed}
                    className="w-full px-6 py-3 rounded-lg bg-gradient-primary text-primary-foreground font-bold text-sm hover:opacity-90 transition-opacity disabled:opacity-50"
                  >
                    {loading ? "জমা হচ্ছে..." : "আবেদন জমা দিন (ফ্রি)"}
                  </button>
                  <p className="text-[11px] text-muted-foreground text-center">জমা দিলেই রিসেলার হওয়া যাবে না — অ্যাডমিন রিভিউ ও অনুমোদনের পর ড্যাশবোর্ড চালু হবে।</p>
                </>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Benefits Grid */}
      <section className="container py-8 sm:py-10">
        <h2 className="text-lg sm:text-2xl font-display font-bold text-foreground text-center mb-6">
          🚀 ড্রপশিপিং এর সুবিধাসমূহ
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          {benefits.map((b) => (
            <div key={b.title} className="p-4 rounded-xl bg-card border border-border text-center shadow-card">
              <span className="text-2xl sm:text-3xl block mb-2">{b.icon}</span>
              <h3 className="font-semibold text-xs sm:text-sm text-foreground mb-1">{b.title}</h3>
              <p className="text-[11px] sm:text-xs text-muted-foreground leading-relaxed">{b.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="container py-8 sm:py-10">
        <h2 className="text-lg sm:text-2xl font-display font-bold text-foreground text-center mb-6">
          📋 কিভাবে কাজ করে?
        </h2>
        <div className="mx-auto mb-6 max-w-md">
          <DropshippingDiagramSquare />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 max-w-3xl mx-auto">
          {[
            { step: "১", text: "ফ্রি তে রেজিস্ট্রেশন করুন" },
            { step: "২", text: "প্রোডাক্ট শেয়ার করুন সোশ্যাল মিডিয়ায়" },
            { step: "৩", text: "শপের দামের উপরে নিজের দাম বসিয়ে লাভ রেখে সেল করুন" },
            { step: "৪", text: "অর্ডার প্লেস করুন আমাদের প্ল্যাটফর্মে" },
            { step: "৫", text: "আমরা ডেলিভারি করব আপনার শপের নামে" },
            { step: "৬", text: "ডেলিভারি সম্পন্ন হলে লাভ ওয়ালেটে জমা হবে" },
          ].map((s) => (
            <div key={s.step} className="flex items-start gap-3 p-4 rounded-xl bg-card border border-border shadow-card">
              <span className="flex-shrink-0 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold text-sm">
                {s.step}
              </span>
              <p className="text-sm text-foreground">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="container py-8 sm:py-10 max-w-2xl mx-auto">
        <h2 className="text-lg sm:text-2xl font-display font-bold text-foreground text-center mb-6">
          ❓ সচরাচর জিজ্ঞাসা (FAQ)
        </h2>
        <Accordion type="single" collapsible className="space-y-2">
          {faqs.map((faq, i) => (
            <AccordionItem key={i} value={`faq-${i}`} className="bg-card border border-border rounded-xl px-4 overflow-hidden">
              <AccordionTrigger className="text-sm font-medium text-foreground hover:no-underline">
                {faq.q}
              </AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground">
                {faq.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      {/* Bottom CTA */}
      <section className="container py-8 sm:py-10">
        <div className="bg-gradient-primary rounded-xl p-6 sm:p-10 text-center text-primary-foreground">
          <h2 className="text-lg sm:text-2xl font-display font-extrabold mb-2">
            আর দেরি না করে আজই শুরু করুন!
          </h2>
          <p className="text-xs sm:text-sm opacity-90 mb-4">
            সম্পূর্ণ ফ্রি। কোন রিস্ক নেই।
          </p>
          <button
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="inline-block px-6 py-3 rounded-lg bg-accent text-accent-foreground font-bold text-sm hover:opacity-90 transition-opacity"
          >
            উপরে গিয়ে রেজিস্ট্রেশন করুন ↑
          </button>
        </div>
      </section>
    </div>
  );
}
