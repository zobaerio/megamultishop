import { lazy, Suspense, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Store,
  MousePointerClick,
  Wallet,
  Truck,
  PackageCheck,
  BadgeCheck,
  LayoutDashboard,
  Share2,
  ShieldCheck,
  Users,
  ArrowRight,
  LogIn,
} from "lucide-react";
import SEO from "@/components/seo/SEO";
import BackButton from "@/components/ui/BackButton";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useAuth } from "@/context/AuthContext";
import { RESELLER_ICON_URL } from "@/lib/brandAssets";
import { DropshippingDiagramWide } from "@/components/reseller/DropshippingDiagram";
import CampaignBanner from "@/components/CampaignBanner";
import ResellerGuide from "@/components/reseller/ResellerGuide";

const TeamCommissionDemo = lazy(() => import("@/components/reseller/TeamCommissionDemo"));
const ReferralTreeHero = lazy(() => import("@/components/reseller/ReferralTree").then((m) => ({ default: m.ReferralTreeHero })));

/**
 * Public Reseller Program page (/reseller-program) — Unit B, 2026-12-14.
 * Bengali-first, honest claims only: no invented earnings or counts.
 * The profit example is labelled উদাহরণ and uses the real formula
 * (নিজের দাম − শপের দাম = লাভ; ডেলিভারি চার্জ লাভের বাইরে).
 */

const steps = [
  {
    icon: MousePointerClick,
    title: "১. ফ্রি আবেদন করুন",
    desc: "নিচের বাটনে ক্লিক করে আবেদন ফর্মটি পূরণ করুন। কোনো ফি বা ইনভেস্টমেন্ট লাগবে না। অ্যাডমিন রিভিউ করে অনুমোদন দিলেই আপনার রিসেলার ড্যাশবোর্ড চালু হবে।",
  },
  {
    icon: Store,
    title: "২. প্রোডাক্ট বেছে নিজের দাম বসান",
    desc: "ক্যাটালগ থেকে পছন্দের প্রোডাক্ট বেছে শপের দামের উপরে নিজের বিক্রয়মূল্য বসান। শপের দামের নিচে দাম বসানো যাবে না — এটাই সর্বনিম্ন সীমা (price floor)।",
  },
  {
    icon: Share2,
    title: "৩. নিজের শপের লিংক শেয়ার করুন",
    desc: "আপনার নিজের অনলাইন শপের লিংক ও প্রোডাক্টের রেফারেল লিংক Facebook, WhatsApp বা Messenger-এ শেয়ার করুন। কাস্টমার সরাসরি অর্ডার করবেন।",
  },
  {
    icon: Wallet,
    title: "৪. ডেলিভারি হলে লাভ ওয়ালেটে",
    desc: "অর্ডার ডেলিভারি সম্পন্ন হলে আপনার লাভ ওয়ালেটে জমা হবে। ব্যালেন্স থেকে বিকাশ, নগদ, রকেট বা ব্যাংকে উইথড্র রিকুয়েস্ট দিতে পারবেন (সর্বনিম্ন ৳৫০০)।",
  },
];

const benefits = [
  {
    icon: PackageCheck,
    title: "স্টক রাখতে হয় না",
    desc: "প্রোডাক্ট মজুদ, প্যাকেজিং ও ডেলিভারির দায়িত্ব Mega Multi Shop-এর। আপনি শুধু বিক্রি করুন।",
  },
  {
    icon: Store,
    title: "নিজের অনলাইন শপ",
    desc: "আপনার শপের নামে আলাদা স্টোরফ্রন্ট পেজ — নিজের লিংক শেয়ার করে কাস্টমারকে সরাসরি আপনার শপে আনুন।",
  },
  {
    icon: LayoutDashboard,
    title: "ড্যাশবোর্ড ও ওয়ালেট",
    desc: "অর্ডার, লাভ, ওয়ালেট ব্যালেন্স ও উইথড্র — সব এক জায়গায় ট্র্যাক করুন।",
  },
  {
    icon: Truck,
    title: "সারাদেশে ডেলিভারি",
    desc: "ক্যাশ অন ডেলিভারিসহ সারাদেশে ডেলিভারি সুবিধা, তাই দূরের কাস্টমারকেও বিক্রি করতে পারবেন।",
  },
  {
    icon: BadgeCheck,
    title: "টিয়ার ও সুবিধা",
    desc: "বিক্রি বাড়ার সাথে সাথে Bronze থেকে উপরের টিয়ারে উঠুন এবং টিয়ার অনুযায়ী সুবিধা পান।",
  },
  {
    icon: Users,
    title: "টিম বানিয়ে কমিশন",
    desc: "রেফারেল লিংক বা সেলার কোড দিয়ে ফ্রিতে টিমে মেম্বার যোগ করুন। টিমের অর্ডার ডেলিভারি হলে ৪ জেনারেশন পর্যন্ত কমিশন (১.৫% / ১% / ০.৫% / ০.৫%) অটোমেটিক ওয়ালেটে জমা হবে।",
  },
  {
    icon: ShieldCheck,
    title: "স্বচ্ছ হিসাব",
    desc: "প্রতিটি অর্ডারে আপনার লাভ আলাদাভাবে দেখা যায়। অর্ডার বাতিল বা রিটার্ন হলে সেই লাভ সমন্বয় (reverse) হয়ে যায়।",
  },
];

const guidelines = [
  "প্রোডাক্টের ছবি, বিবরণ ও দাম হুবহু সঠিকভাবে উপস্থাপন করুন — ভুল বা অতিরঞ্জিত তথ্য দিয়ে বিক্রি করা যাবে না।",
  "শপের নির্ধারিত দামের নিচে বিক্রয়মূল্য বসানো যাবে না।",
  "কাস্টমারের সাথে ভদ্র ও পেশাদার আচরণ বজায় রাখুন; অর্ডারের অবস্থা জানতে চাইলে সঠিক তথ্য দিন।",
  "নিজের নামে থাকা বিকাশ/নগদ/রকেট/ব্যাংক অ্যাকাউন্টে পেমেন্ট নিন — অন্যের অ্যাকাউন্ট ব্যবহার করলে পেমেন্ট আটকে যেতে পারে।",
  "স্প্যাম, ভুয়া অর্ডার বা নিজে নিজে অর্ডার করে লাভ তোলার চেষ্টা করলে অ্যাকাউন্ট স্থগিত (suspend) করা হতে পারে।",
  "Mega Multi Shop-এর নাম, লোগো বা পরিচয় ব্যবহার করে নিজেকে কোম্পানির কর্মী/প্রতিনিধি হিসেবে পরিচয় দেওয়া যাবে না।",
];

const terms = [
  "রিসেলার প্রোগ্রামে যোগ দেওয়া সম্পূর্ণ ফ্রি; তবে আবেদন অ্যাডমিন রিভিউ ও অনুমোদনের পরই ড্যাশবোর্ড চালু হয়। Mega Multi Shop যেকোনো আবেদন গ্রহণ বা বাতিল করার অধিকার রাখে।",
  "আয়ের মডেল: আপনি শপের দামের উপরে নিজের বিক্রয়মূল্য বসাবেন; বিক্রয়মূল্য ও শপের দামের পার্থক্যই আপনার লাভ। ডেলিভারি চার্জ লাভের অংশ নয়।",
  "লাভ শুধুমাত্র ডেলিভারি সম্পন্ন (delivered/completed) অর্ডারের জন্য ওয়ালেটে জমা হয়। অর্ডার বাতিল, রিটার্ন বা রিফান্ড হলে সংশ্লিষ্ট লাভ ওয়ালেট থেকে সমন্বয় করা হবে।",
  "টিম কমিশন: রেফারেল লিংক বা সেলার কোড দিয়ে ফ্রিতে টিমে যোগ দেওয়া যায়। টিম মেম্বারের অর্ডার ডেলিভারি সম্পন্ন হলে উপরের ৪ জেনারেশন পর্যন্ত ডেলিভারি চার্জ বাদে প্রোডাক্টের দামের উপর লেভেল ১-এ ১.৫%, লেভেল ২-এ ১%, লেভেল ৩-এ ০.৫%, লেভেল ৪-এ ০.৫% কমিশন ওয়ালেটে জমা হয়। অর্ডার বাতিল/রিটার্ন/রিফান্ড হলে কমিশন সমন্বয় হয়ে যায়। আয় টিমের আসল বিক্রির উপর নির্ভর করে — নির্দিষ্ট আয়ের প্রতিশ্রুতি দেওয়া হয় না।",
  "উইথড্র সর্বনিম্ন ৳৫০০ থেকে বিকাশ, নগদ, রকেট বা ব্যাংক অ্যাকাউন্টে করা যায়। ভুল পেমেন্ট তথ্য দিলে পেমেন্ট বিলম্বিত বা ব্যর্থ হতে পারে।",
  "নির্দেশিকা (guidelines) ভঙ্গ করলে পূর্ব নোটিশ ছাড়াই রিসেলার অ্যাকাউন্ট ও স্টোরফ্রন্ট স্থগিত করা হতে পারে।",
  "প্রোগ্রামের নিয়ম, টিয়ার সুবিধা ও শর্তাবলি সময়ে সময়ে পরিবর্তন হতে পারে; পরিবর্তন এই পেজে হালনাগাদ করা হবে।",
];

const faqs = [
  {
    q: "রিসেলার হতে কি কোনো টাকা লাগে?",
    a: "না। আবেদন ও রেজিস্ট্রেশন সম্পূর্ণ ফ্রি এবং কোনো ইনভেস্টমেন্ট বা স্টক কেনার প্রয়োজন নেই।",
  },
  {
    q: "আমি কত টাকা আয় করতে পারব?",
    a: "এটা সম্পূর্ণ আপনার বিক্রির উপর নির্ভর করে — কোনো নির্দিষ্ট আয়ের গ্যারান্টি দেওয়া হয় না। প্রতিটি প্রোডাক্টে আপনার লাভ = আপনার বসানো দাম − শপের দাম। যত বেশি সঠিক দামে বিক্রি করবেন, লাভ তত বাড়বে।",
  },
  {
    q: "দাম কি ইচ্ছামতো বসাতে পারব?",
    a: "শপের দামের উপরে যেকোনো দাম বসাতে পারবেন, তবে শপের দামের নিচে বসানো যাবে না (price floor)। খুব বেশি দাম বসালে বিক্রি কমে যেতে পারে — বাজার অনুযায়ী যুক্তিসংগত দাম রাখাই ভালো।",
  },
  {
    q: "ডেলিভারি ও রিটার্ন কে সামলাবে?",
    a: "প্যাকেজিং ও ডেলিভারি Mega Multi Shop সামলাবে। অর্ডার বাতিল বা রিটার্ন হলে সেই অর্ডারের লাভ ওয়ালেট থেকে সমন্বয় (reverse) হয়ে যাবে।",
  },
  {
    q: "টাকা কিভাবে ও কখন পাব?",
    a: "অর্ডার ডেলিভারি সম্পন্ন হলে লাভ আপনার ওয়ালেটে জমা হবে। ব্যালেন্স ৳৫০০ বা তার বেশি হলে বিকাশ, নগদ, রকেট বা ব্যাংকে উইথড্র রিকুয়েস্ট দিতে পারবেন; রিভিউ শেষে পেমেন্ট প্রসেস করা হয়।",
  },
  {
    q: "আবেদন অনুমোদন পেতে কতদিন লাগে?",
    a: "আবেদন জমা দেওয়ার পর অ্যাডমিন রিভিউ করে সিদ্ধান্ত জানিয়ে দেওয়া হয়। আবেদনের অবস্থা (pending / under review / approved / rejected) আবেদন পেজেই দেখতে পারবেন।",
  },
  {
    q: "আমার নিজের শপের লিংক পাব কি?",
    a: "হ্যাঁ। অনুমোদনের পর আপনার শপের নিজস্ব স্টোরফ্রন্ট লিংক পাবেন, যা Facebook, WhatsApp ও Messenger-এ শেয়ার করে সরাসরি আপনার শপ থেকে বিক্রি করতে পারবেন।",
  },
];

export default function ResellerProgram() {
  const { user, isReseller } = useAuth();
  const { hash } = useLocation();

  // Support deep links like /reseller-program#terms (from the apply form).
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(hash.replace("#", ""));
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [hash]);

  const loginTarget = user && isReseller ? "/reseller" : "/login";
  const loginLabel = user && isReseller ? "আমার ড্যাশবোর্ড" : "রিসেলার লগইন";

  return (
    <div className="min-h-[60vh] overflow-x-clip">
      <SEO
        title="রিসেলার প্রোগ্রাম — ইনভেস্টমেন্ট ছাড়াই নিজের শপ"
        description="Mega Multi Shop রিসেলার প্রোগ্রাম: ফ্রি আবেদন, নিজের দাম বসিয়ে লাভ, নিজের অনলাইন শপের লিংক, ডেলিভারি হলে ওয়ালেটে লাভ। বিকাশ/নগদ/রকেট/ব্যাংকে উইথড্র।"
        path="/reseller-program"
      />
      <div className="container pt-6">
        <BackButton />
      </div>

      {/* 4 Generation Referral Tree hero (owner reference design) */}
      <section className="container pb-8 pt-2 sm:pb-10">
        <Suspense fallback={<div className="rounded-3xl bg-sky-100 p-10 text-center text-sm font-semibold text-[#0d2b52]">Referral Tree লোড হচ্ছে…</div>}>
          <ReferralTreeHero />
        </Suspense>
      </section>

      {/* Hero */}
      <section className="bg-[linear-gradient(120deg,#FF5722,#e53935)] text-white">
        <div className="container py-12 sm:py-16 text-center">
          <img
            src={RESELLER_ICON_URL}
            alt="Mega Multi Shop Reseller"
            width={220}
            height={196}
            fetchPriority="high"
            className="mx-auto mb-5 w-44 rounded-3xl bg-white object-contain p-2 shadow-2xl sm:w-56"
          />
          <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.2em] text-white/85">
            Mega Multi Shop Reseller Program
          </p>
          <h1 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold leading-tight">
            ইনভেস্টমেন্ট ছাড়াই
            <br className="sm:hidden" /> নিজের অনলাইন শপ
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm sm:text-base leading-relaxed text-white/90">
            স্টক, প্যাকেজিং বা ডেলিভারির ঝামেলা ছাড়াই আমাদের প্রোডাক্ট নিজের দামে
            বিক্রি করুন। শপের দামের উপরে যত দাম বসাবেন, পার্থক্যটাই আপনার লাভ —
            ডেলিভারি সম্পন্ন হলে ওয়ালেটে জমা হবে।
          </p>
          <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to="/become-reseller"
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-white px-7 py-3 text-sm font-bold text-[#e64a19] shadow transition-transform hover:-translate-y-0.5"
            >
              ফ্রি আবেদন করুন <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to={loginTarget}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-white/60 px-7 py-3 text-sm font-bold text-white transition-colors hover:bg-white/10"
            >
              <LogIn className="h-4 w-4" /> {loginLabel}
            </Link>
          </div>
          <p className="mt-4 text-xs text-white/80">
            কোনো ফি নেই • আবেদন রিভিউ ও অনুমোদনের পর ড্যাশবোর্ড চালু হয়
          </p>
        </div>
      </section>

      {/* Monthly campaign banner (auto-generated) */}
      <section className="container pt-8 sm:pt-10"><CampaignBanner /></section>

      {/* How it works */}
      <section className="container py-10 sm:py-14">
        <h2 className="text-center font-display text-xl sm:text-2xl font-bold text-foreground">
          কিভাবে কাজ করে?
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-center text-sm text-muted-foreground">
          ড্রপশিপিং মডেলে স্টক আপনার কাছে থাকে না — নিচের ছবিতেই পুরো
          ব্যবসাটা বোঝা যাবে।
        </p>
        <div className="mx-auto mt-7 max-w-4xl">
          <DropshippingDiagramWide />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-4">
          {steps.map((s) => (
            <div
              key={s.title}
              className="rounded-xl border border-border bg-card p-3 shadow-card sm:rounded-2xl sm:p-5"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FF5722]/10 text-[#FF5722] sm:h-11 sm:w-11">
                <s.icon className="h-4 w-4 sm:h-5 sm:w-5" />
              </span>
              <h3 className="mt-2 block font-display text-[15px] font-bold leading-snug text-foreground sm:mt-3 sm:text-base">
                {s.title}
              </h3>
              <p className="mt-1 block text-sm leading-snug text-muted-foreground sm:mt-1.5 sm:leading-relaxed">
                {s.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Earning model */}
      <section className="bg-[#fff7f2] dark:bg-card/40">
        <div className="container py-10 sm:py-14">
          <h2 className="text-center font-display text-xl sm:text-2xl font-bold text-foreground">
            আয় কিভাবে হয়?
          </h2>
          <div className="mx-auto mt-7 grid max-w-4xl grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-card">
              <h3 className="font-display text-base font-bold text-foreground">
                নিজের দাম বসিয়ে লাভ
              </h3>
              <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-muted-foreground">
                <li>
                  • প্রতিটি প্রোডাক্টে শপের একটি নির্ধারিত দাম থাকে। আপনি তার
                  উপরে নিজের বিক্রয়মূল্য বসাবেন।
                </li>
                <li>
                  • <span className="font-semibold text-foreground">আপনার লাভ = আপনার দাম − শপের দাম।</span>{" "}
                  ডেলিভারি চার্জ এই হিসাবের বাইরে — কাস্টমার আলাদাভাবে দেন।
                </li>
                <li>
                  • শপের দামের নিচে দাম বসানো যায় না — এটাই সর্বনিম্ন সীমা
                  (price floor), যাতে কেউ লোকসানে বিক্রি না করেন।
                </li>
                <li>
                  • লাভ শুধু ডেলিভারি সম্পন্ন অর্ডারেই ওয়ালেটে জমা হয়; বাতিল
                  বা রিটার্ন হলে সমন্বয় হয়ে যায়।
                </li>
              </ul>
            </div>
            <div className="rounded-2xl border-2 border-dashed border-[#FF5722]/40 bg-card p-5 sm:p-6">
              <p className="inline-block rounded-full bg-[#FF5722]/10 px-3 py-1 text-xs font-bold text-[#e64a19]">
                উদাহরণ (শুধু হিসাব বোঝার জন্য)
              </p>
              <div className="mt-4 space-y-2 text-sm text-muted-foreground">
                <p className="flex justify-between gap-3">
                  <span>শপের দাম</span>
                  <span className="font-semibold text-foreground">৳৮০০</span>
                </p>
                <p className="flex justify-between gap-3">
                  <span>আপনার বসানো দাম</span>
                  <span className="font-semibold text-foreground">৳১,০০০</span>
                </p>
                <p className="flex justify-between gap-3 border-t border-border pt-2">
                  <span>ডেলিভারি হলে আপনার লাভ</span>
                  <span className="font-extrabold text-[#e64a19]">৳২০০</span>
                </p>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                এটি একটি হিসাবের উদাহরণ মাত্র — প্রকৃত লাভ নির্ভর করে প্রোডাক্টের
                শপ-দাম ও আপনার বসানো দামের উপর। কোনো নির্দিষ্ট আয়ের গ্যারান্টি
                দেওয়া হয় না।
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive team-commission demo — learn by tapping */}
      <section id="team-demo" className="container scroll-mt-24 px-3 pt-10 sm:px-4 sm:pt-14">
        <div className="mx-auto max-w-5xl px-3 sm:px-0">
          <Suspense fallback={<div className="rounded-3xl border border-orange-100 bg-orange-50/60 p-8 text-center text-sm text-muted-foreground">লোড হচ্ছে…</div>}>
            <TeamCommissionDemo />
          </Suspense>
        </div>
      </section>

      {/* Detailed how-to guide */}
      <section id="guide" className="container py-10 sm:py-14 scroll-mt-24"><ResellerGuide /></section>

      {/* Benefits */}
      <section className="container py-10 sm:py-14">
        <h2 className="text-center font-display text-xl sm:text-2xl font-bold text-foreground">
          সুবিধাসমূহ
        </h2>
        <div className="mt-7 grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3">
          {benefits.map((b) => (
            <div
              key={b.title}
              className="rounded-xl border border-border bg-card p-3 shadow-card sm:rounded-2xl sm:p-5"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FF5722]/10 text-[#FF5722] sm:h-11 sm:w-11">
                <b.icon className="h-4 w-4 sm:h-5 sm:w-5" />
              </span>
              <h3 className="mt-2 block font-display text-[15px] font-bold leading-snug text-foreground sm:mt-3 sm:text-base">
                {b.title}
              </h3>
              <p className="mt-1 block text-sm leading-snug text-muted-foreground sm:mt-1.5 sm:leading-relaxed">
                {b.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Guidelines */}
      <section className="container pb-10 sm:pb-14">
        <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-card">
          <h2 className="font-display text-lg sm:text-xl font-bold text-foreground">
            রিসেলার নির্দেশিকা
          </h2>
          <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-muted-foreground">
            {guidelines.map((g) => (
              <li key={g} className="flex gap-2">
                <span className="mt-0.5 shrink-0 text-[#FF5722]">•</span>
                <span>{g}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Terms summary */}
      <section id="terms" className="container pb-10 sm:pb-14 scroll-mt-24">
        <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-card">
          <h2 className="font-display text-lg sm:text-xl font-bold text-foreground">
            শর্তাবলি (সংক্ষেপে)
          </h2>
          <ol className="mt-4 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-muted-foreground">
            {terms.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
          <p className="mt-4 text-xs text-muted-foreground">
            সাধারণ শর্তাবলির জন্য দেখুন{" "}
            <Link to="/terms" className="font-semibold text-primary hover:underline">
              Terms &amp; Conditions
            </Link>
            ।
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section className="container pb-10 sm:pb-14">
        <h2 className="text-center font-display text-xl sm:text-2xl font-bold text-foreground">
          সচরাচর জিজ্ঞাসা
        </h2>
        <Accordion
          type="single"
          collapsible
          className="mx-auto mt-6 max-w-3xl space-y-2"
        >
          {faqs.map((faq, i) => (
            <AccordionItem
              key={faq.q}
              value={`faq-${i}`}
              className="overflow-hidden rounded-xl border border-border bg-card px-4"
            >
              <AccordionTrigger className="text-left text-sm font-medium text-foreground hover:no-underline">
                {faq.q}
              </AccordionTrigger>
              <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                {faq.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      {/* Bottom CTA */}
      <section className="container pb-12 sm:pb-16">
        <div className="rounded-3xl bg-[linear-gradient(120deg,#FF5722,#e53935)] p-7 sm:p-10 text-center text-white">
          <h2 className="font-display text-xl sm:text-2xl font-extrabold">
            আজই আপনার শপ শুরু করুন
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-white/90">
            আবেদন সম্পূর্ণ ফ্রি। অনুমোদনের পর নিজের শপের লিংক ও ড্যাশবোর্ড পেয়ে
            যাবেন।
          </p>
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to="/become-reseller"
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-white px-7 py-3 text-sm font-bold text-[#e64a19] shadow transition-transform hover:-translate-y-0.5"
            >
              আবেদন করুন <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to={loginTarget}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-white/60 px-7 py-3 text-sm font-bold text-white transition-colors hover:bg-white/10"
            >
              <LogIn className="h-4 w-4" /> {loginLabel}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
