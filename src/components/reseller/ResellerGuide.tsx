import { useEffect, useState } from "react";
import {
  Search, MousePointerClick, ShoppingCart, ClipboardList, BadgeCheck,
  Share2, Link2, Wallet, Banknote, PackageCheck, Truck, Percent, Store,
} from "lucide-react";

/**
 * Detailed Bangla how-to guide (owner order 2026-12-20): customer order,
 * reseller order submit, commission/profit, wallet & withdrawal.
 * Illustrated step cards with mini phone-screen mockups. Honest numbers only:
 * 5% link-share (excl. delivery), margin = own price − shop price,
 * withdrawal from ৳500, delivery 70/100/120, new-seller advance rule.
 */

type Step = { icon: any; title: string; desc: string; screen: string; accent: string };

const customerSteps: Step[] = [
  { icon: Search, title: "১. প্রোডাক্ট খুঁজুন", desc: "ওয়েবসাইটে ঢুকে সার্চ বারে প্রোডাক্টের নাম লিখুন (বাংলা বা ইংরেজি) অথবা প্রোডাক্ট ট্যাব থেকে ক্যাটাগরি বেছে নিন।", screen: "🔍 হুডি খুঁজুন…", accent: "#FF5722" },
  { icon: MousePointerClick, title: "২. প্রোডাক্টে ক্লিক করুন", desc: "পছন্দের প্রোডাক্টে ক্লিক করলে ছবি, দাম, সাইজ ও বিবরণ দেখতে পাবেন। সাইজ থাকলে নিজের সাইজ বেছে নিন।", screen: "👕 লেডিস হুডি\n৳৪৮০", accent: "#e53935" },
  { icon: ShoppingCart, title: "৩. কার্টে যোগ / এখনই কিনুন", desc: "‘কার্টে যোগ করুন’ বা ‘এখনই কিনুন’ বাটনে চাপ দিন। একাধিক প্রোডাক্ট একসাথে অর্ডার করা যায়।", screen: "🛒 কার্টে যোগ করুন", accent: "#fb8c00" },
  { icon: ClipboardList, title: "৪. নাম-ঠিকানা দিয়ে অর্ডার", desc: "নাম, মোবাইল নম্বর ও ঠিকানা লিখে অর্ডার সাবমিট করুন। ডেলিভারি চার্জ: ঢাকা সিটি ৳৭০, সাব ঢাকা ৳১০০, ঢাকার বাহিরে ৳১২০।", screen: "📝 নাম • মোবাইল • ঠিকানা", accent: "#43a047" },
  { icon: BadgeCheck, title: "৫. পণ্য হাতে পেয়ে টাকা", desc: "ক্যাশ অন ডেলিভারি — পণ্য হাতে পেয়ে ডেলিভারি ম্যানকে টাকা দিন। অর্ডারের অবস্থা ‘অর্ডার ট্র্যাক’ পেজে দেখা যায়।", screen: "✅ অর্ডার সফল!\nট্র্যাক করুন", accent: "#1e88e5" },
];

const resellerSteps: Step[] = [
  { icon: Store, title: "১. ফ্রি আবেদন ও অনুমোদন", desc: "সাইনআপ করে রিসেলার আবেদন করুন। অ্যাডমিন অনুমোদন দিলেই আপনার ড্যাশবোর্ড ও নিজের শপের লিংক চালু হবে। কোনো ফি নেই।", screen: "🎯 আবেদন করুন\nসম্পূর্ণ ফ্রি", accent: "#FF5722" },
  { icon: Search, title: "২. প্রোডাক্ট বেছে দাম বসান", desc: "ড্যাশবোর্ডের ক্যাটালগ থেকে প্রোডাক্ট বেছে শপের দামের উপরে নিজের বিক্রয়মূল্য বসান। লাভ কত হবে সাথে সাথে দেখতে পাবেন।", screen: "শপের দাম ৳৮০০\nআপনার দাম ৳১,০০০\nলাভ ৳২০০", accent: "#e53935" },
  { icon: Share2, title: "৩. ছবি ও লিংক শেয়ার করুন", desc: "প্রোডাক্টের ছবি ডাউনলোড করে Facebook/WhatsApp-এ পোস্ট করুন, সাথে আপনার শপের লিংক দিন। কাস্টমার নিজে অর্ডার করলেই আপনার লাভ।", screen: "📲 Facebook • WhatsApp\nশেয়ার করুন", accent: "#fb8c00" },
  { icon: ClipboardList, title: "৪. কাস্টমারের অর্ডার সাবমিট", desc: "কাস্টমার মেসেজে অর্ডার করলে ড্যাশবোর্ড থেকে তার নাম, মোবাইল, ঠিকানা ও আপনার বসানো দাম দিয়ে অর্ডার সাবমিট করুন। শর্ত মেনে ‘কনফার্ম’ চাপলেই অর্ডার হয়ে যাবে।", screen: "📋 অর্ডার ফর্ম\nকনফার্ম করুন", accent: "#43a047" },
  { icon: Truck, title: "৫. ডেলিভারি আমরাই করব", desc: "প্যাকেজিং ও ডেলিভারি MegaMultiShop-এর দায়িত্ব। নতুন সেলারদের প্রথম ২টি অর্ডারে ডেলিভারি চার্জ অগ্রিম (বিকাশ/নগদ) দিতে হয়, ২টি ডেলিভারির পর আর অগ্রিম লাগে না।", screen: "🚚 ডেলিভারি চলছে…", accent: "#1e88e5" },
  { icon: Wallet, title: "৬. লাভ ওয়ালেটে, তারপর উইথড্র", desc: "ডেলিভারি সম্পন্ন হলেই লাভ ওয়ালেটে জমা হবে। ব্যালেন্স ৳৫০০+ হলে বিকাশ/নগদ/রকেট/ব্যাংকে উইথড্র রিকুয়েস্ট দিন।", screen: "💰 ওয়ালেট ব্যালেন্স\nউইথড্র করুন", accent: "#8e24aa" },
];

function StepCard({ s }: { s: Step }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      {/* mini phone mockup */}
      <div className="flex justify-center bg-[linear-gradient(135deg,#fff3e0,#ffe0b2)] px-4 pt-4 dark:bg-card/40">
        <div className="w-36 rounded-t-[1.4rem] border-4 border-b-0 border-neutral-800 bg-white px-3 pb-3 pt-2 text-center shadow">
          <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-neutral-300" />
          <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full text-white" style={{ background: s.accent }}>
            <s.icon className="h-5 w-5" />
          </span>
          <p className="mt-2 whitespace-pre-line text-[11px] font-bold leading-snug text-neutral-800">{s.screen}</p>
        </div>
      </div>
      <div className="p-4">
        <h3 className="font-display text-sm font-bold text-foreground sm:text-base">{s.title}</h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground sm:text-sm">{s.desc}</p>
      </div>
    </div>
  );
}

function useB64Media(url: string, type: string) {
  const [src, setSrc] = useState("");
  const load = () => {
    if (src) return;
    fetch(url).then(r => r.text()).then(b64 => {
      const bin = atob(b64.trim()); const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      setSrc(URL.createObjectURL(new Blob([bytes], { type })));
    }).catch(() => {});
  };
  return { src, load };
}

export default function ResellerGuide() {
  const tutorial = useB64Media("/reseller-tutorial.b64.txt", "video/mp4");
  const liveDemo = useB64Media("/reseller-live-demo.b64.txt", "video/mp4");
  const poster = useB64Media("/reseller-live-demo-poster.b64.txt", "image/jpeg");
  useEffect(() => { poster.load(); }, []);
  return (
    <div className="space-y-12">
      <section className="text-center">
        <h2 className="font-display text-xl font-bold text-foreground sm:text-2xl">🎬 ভিডিওতে দেখুন — কিভাবে অর্ডার ও কমিশন</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">আসল ওয়েবসাইটে লাইভ ডেমো — প্রোডাক্ট খুলে লিংক শেয়ার, ৫% কমিশন আর অর্ডার করা পর্যন্ত ধাপে ধাপে দেখুন।</p>
        <div className="mx-auto mt-6 grid max-w-2xl grid-cols-1 gap-6 sm:grid-cols-2">
          <figure>
            <video controls preload="none" playsInline poster={poster.src || undefined} onPlay={liveDemo.load} onClick={liveDemo.load} className="mx-auto aspect-[9/16] w-full max-w-[320px] rounded-3xl border-2 border-[#FF5722]/50 bg-black object-cover shadow-card" src={liveDemo.src || undefined} />
            <figcaption className="mt-2 text-sm font-bold text-foreground">🔴 লাইভ ডেমো — ওয়েবসাইটে অর্ডার ও লিংক শেয়ার (৭৯ সেকেন্ড)</figcaption>
          </figure>
          <figure>
            <video controls preload="none" playsInline onPlay={tutorial.load} onClick={tutorial.load} className="mx-auto aspect-[9/16] w-full max-w-[320px] rounded-3xl border border-border bg-black object-cover shadow-card" src={tutorial.src || undefined} />
            <figcaption className="mt-2 text-sm font-bold text-foreground">🎓 টিউটোরিয়াল — রিসেলার নিয়মকানুন (৮০ সেকেন্ড)</figcaption>
          </figure>
        </div>
      </section>
      {/* Customer order */}
      <section>
        <h2 className="text-center font-display text-xl font-bold text-foreground sm:text-2xl">🛍️ কাস্টমার কিভাবে অর্ডার করবেন?</h2>
        <p className="mx-auto mt-2 max-w-xl text-center text-sm text-muted-foreground">মাত্র ৫ ধাপে অর্ডার — অগ্রিম টাকা ছাড়াই, পণ্য হাতে পেয়ে মূল্য পরিশোধ।</p>
        <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
          {customerSteps.map((s) => <StepCard key={s.title} s={s} />)}
        </div>
      </section>

      {/* Reseller order submit */}
      <section>
        <h2 className="text-center font-display text-xl font-bold text-foreground sm:text-2xl">📦 রিসেলার কিভাবে অর্ডার সাবমিট করবেন?</h2>
        <p className="mx-auto mt-2 max-w-xl text-center text-sm text-muted-foreground">স্টক রাখতে হয় না — আপনি বিক্রি করুন, ডেলিভারি আমরা করব।</p>
        <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
          {resellerSteps.map((s) => <StepCard key={s.title} s={s} />)}
        </div>
      </section>

      {/* Commission / profit */}
      <section>
        <h2 className="text-center font-display text-xl font-bold text-foreground sm:text-2xl">💰 কমিশন ও লাভ কিভাবে পাবেন?</h2>
        <div className="mx-auto mt-7 grid max-w-5xl grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-2xl border-2 border-[#FF5722]/40 bg-card p-5 shadow-card">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FF5722]/10 text-[#FF5722]"><Percent className="h-5 w-5" /></span>
            <h3 className="mt-3 font-display text-base font-bold">উপায় ১: লিংক শেয়ারে ৫% কমিশন</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">সাধারণ ইউজার হিসেবেও আয় করা যায়! সাইনআপ করে যেকোনো প্রোডাক্টের লিংক কপি করে সোশ্যাল মিডিয়ায় শেয়ার করুন। আপনার লিংক থেকে কেউ কিনলেই <b className="text-foreground">প্রোডাক্টের দামের ৫% কমিশন</b> (ডেলিভারি চার্জ বাদে) আপনার ওয়ালেটে জমা হবে।</p>
            <p className="mt-2 rounded-lg bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-700 dark:bg-card">উদাহরণ: ৳১,০০০ টাকার প্রোডাক্ট বিক্রি হলে কমিশন ৳৫০</p>
          </div>
          <div className="rounded-2xl border-2 border-green-500/40 bg-card p-5 shadow-card">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-green-500/10 text-green-600"><Store className="h-5 w-5" /></span>
            <h3 className="mt-3 font-display text-base font-bold">উপায় ২: রিসেলার লাভ (নিজের দাম)</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">রিসেলার হলে নিজের দাম বসাতে পারবেন। <b className="text-foreground">লাভ = আপনার দাম − শপের দাম।</b> যত বেশি দামে বিক্রি, তত বেশি লাভ — কোনো সীমা নেই।</p>
            <p className="mt-2 rounded-lg bg-green-50 px-3 py-2 text-xs font-semibold text-green-700 dark:bg-card">উদাহরণ: শপের দাম ৳৮০০, আপনি বিক্রি করলেন ৳১,০০০ → লাভ ৳২০০</p>
          </div>
          <div className="rounded-2xl border-2 border-purple-500/40 bg-card p-5 shadow-card">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-purple-500/10 text-purple-600"><Banknote className="h-5 w-5" /></span>
            <h3 className="mt-3 font-display text-base font-bold">টাকা কিভাবে তুলবেন?</h3>
            <ul className="mt-1.5 space-y-1.5 text-sm leading-relaxed text-muted-foreground">
              <li>• ডেলিভারি সম্পন্ন হলেই লাভ/কমিশন <b className="text-foreground">ওয়ালেটে</b> জমা হয়</li>
              <li>• অর্ডার বাতিল/রিটার্ন হলে সেই লাভ সমন্বয় হয়ে যায়</li>
              <li>• ব্যালেন্স <b className="text-foreground">৳৫০০+</b> হলে উইথড্র রিকুয়েস্ট দিন</li>
              <li>• <b className="text-foreground">বিকাশ / নগদ / রকেট / ব্যাংক</b> — যেকোনো মাধ্যমে টাকা পাবেন</li>
            </ul>
          </div>
        </div>
        <div className="mx-auto mt-4 max-w-5xl rounded-2xl border-2 border-[#FF4B12]/40 bg-card p-5 shadow-card">
          <h3 className="font-display text-base font-bold">👥 উপায় ৩: টিম বানিয়ে কমিশন (৪ জেনারেশন)</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            আপনার <b className="text-foreground">রেফারেল লিংক</b> দিয়ে জয়েন করলেও মেম্বার আপনার টিমে আসবে, আবার রেজিস্ট্রেশনের সময় আপনার <b className="text-foreground">সেলার কোড</b> বসালেও টিমে আসবে — দুটোতেই যোগ দেওয়া <b className="text-foreground">সম্পূর্ণ ফ্রি</b>, মেম্বারের কোনো টাকা লাগবে না।
            টিম মেম্বার যতবার অর্ডার এনে ডেলিভারি সম্পন্ন করবে, উপরের ৪ জেনারেশন পর্যন্ত অটোমেটিক কমিশন ওয়ালেটে জমা হবে (ডেলিভারি চার্জ বাদে প্রোডাক্টের দামের উপর):
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
            {[["লেভেল ১", "১.৫%"], ["লেভেল ২", "১%"], ["লেভেল ৩", "০.৫%"], ["লেভেল ৪", "০.৫%"]].map(([l, r]) => (
              <div key={l} className="rounded-xl bg-orange-50 px-2 py-3 dark:bg-card">
                <p className="text-[11px] font-semibold text-muted-foreground">{l}</p>
                <p className="text-lg font-extrabold text-[#FF4B12]">{r}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 rounded-lg bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-700 dark:bg-card">
            উদাহরণ: টিম মেম্বারের ৳১,০০০ টাকার অর্ডার ডেলিভারি হলে লেভেল ১ পাবেন ৳১৫, লেভেল ২ পাবেন ৳১০, লেভেল ৩ পাবেন ৳৫, লেভেল ৪ পাবেন ৳৫।
          </p>
          <a href="#team-demo" className="mt-3 flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#FF4B12] px-4 font-display text-sm font-extrabold text-white shadow hover:opacity-95">
            নিজে টিপে দেখুন — টিম কমিশন ডেমো
          </a>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            কমিশন শুধু ডেলিভারি সম্পন্ন অর্ডারেই জমা হয়; অর্ডার বাতিল/রিটার্ন হলে কমিশন ফেরত সমন্বয় হয়ে যায়। ব্যালেন্স ৳৫০০+ হলে বিকাশ/নগদ/রকেট/ব্যাংকে উইথড্র করা যায়।
            আয় নির্ভর করে টিমের আসল বিক্রির উপর — কোনো নির্দিষ্ট আয়ের প্রতিশ্রুতি দেওয়া হয় না। আপনার সেলার কোড ও টিমের হিসাব ড্যাশবোর্ডের "আমার টিম" অংশে দেখতে পাবেন।
          </p>
        </div>
        <div className="mx-auto mt-4 flex max-w-5xl items-start gap-3 rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground shadow-card">
          <Link2 className="mt-0.5 h-5 w-5 shrink-0 text-[#FF5722]" />
          <p><b className="text-foreground">মনে রাখুন:</b> নিজের লিংক থেকে নিজে কিনলে কমিশন পাওয়া যাবে না। কাস্টমারকে সঠিক ছবি ও তথ্য দিয়ে বিক্রি করুন — ভুয়া অর্ডার করলে অ্যাকাউন্ট স্থগিত হতে পারে। সাহায্য লাগলে হটলাইন/WhatsApp: <a href="https://wa.me/8801623334842" className="font-bold text-primary">01623-334842</a></p>
        </div>
        <div className="mx-auto mt-4 flex max-w-5xl items-start gap-3 rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground shadow-card">
          <PackageCheck className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />
          <p><b className="text-foreground">ডেলিভারি চার্জ:</b> ঢাকা সিটি ৳৭০ • সাব ঢাকা ৳১০০ • ঢাকার বাহিরে ৳১২০। কাস্টমার পণ্য হাতে পেয়ে ক্যাশ অন ডেলিভারিতে টাকা দেবেন, ৭ দিনের রিটার্ন সুবিধা আছে।</p>
        </div>
      </section>
    </div>
  );
}
