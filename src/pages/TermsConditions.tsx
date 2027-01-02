import BackButton from "@/components/ui/BackButton";
import SEO from "@/components/seo/SEO";

const sections = [
  {
    title: "১. সেবা ব্যবহার",
    body: "Mega Multi Shop একটি অনলাইন মার্কেটপ্লেস ও রিসেলিং প্ল্যাটফর্ম। এই ওয়েবসাইট ব্যবহার করার মাধ্যমে আপনি এই শর্তাবলিতে সম্মত হচ্ছেন। ভুল বা প্রতারণামূলক তথ্য দিয়ে অ্যাকাউন্ট খোলা বা অর্ডার করা নিষিদ্ধ।",
  },
  {
    title: "২. অর্ডার ও ডেলিভারি",
    body: "অর্ডার কনফার্ম হওয়ার পর আমাদের টিম ফোনে যাচাই করে ডেলিভারির ব্যবস্থা করে। ডেলিভারি সময় এলাকা ও পণ্যের প্রাপ্যতা অনুযায়ী ২–৫ কর্মদিবস হতে পারে। পণ্য হাতে পেয়ে মূল্য পরিশোধের সুবিধা (ক্যাশ অন ডেলিভারি) প্রযোজ্য ক্ষেত্রে পাওয়া যাবে।",
  },
  {
    title: "৩. মূল্য",
    body: "ওয়েবসাইটে প্রদর্শিত মূল্যই চূড়ান্ত বিক্রয়মূল্য। কোনো প্রযুক্তিগত ত্রুটির কারণে ভুল মূল্য দেখালে আমরা অর্ডার বাতিল করে গ্রাহককে জানিয়ে দেবো।",
  },
  {
    title: "৪. রিটার্ন ও রিফান্ড",
    body: "ত্রুটিপূর্ণ বা ভুল পণ্য ডেলিভারি হলে ডেলিভারি ম্যানের সামনে জানালে বিনামূল্যে পরিবর্তন করা হবে। ব্যবহৃত বা ক্ষতিগ্রস্ত (গ্রাহকের কারণে) পণ্য ফেরত নেওয়া হয় না।",
  },
  {
    title: "৫. রিসেলার শর্ত",
    body: "রিসেলাররা নিজেদের শপের নামে অর্ডার করতে পারবেন। ডেলিভারি সফল হলেই কমিশন/প্রফিট রিসেলারের অ্যাকাউন্টে জমা হবে এবং বিকাশ, নগদ বা ব্যাংকের মাধ্যমে উত্তোলন করা যাবে।",
  },
  {
    title: "৬. অ্যাকাউন্ট",
    body: "আপনার অ্যাকাউন্টের পাসওয়ার্ডের গোপনীয়তা রক্ষা করা আপনার দায়িত্ব। সন্দেহজনক কার্যকলাপ দেখলে আমরা অ্যাকাউন্ট সাময়িকভাবে স্থগিত করতে পারি।",
  },
  {
    title: "৭. শর্তের পরিবর্তন",
    body: "এই শর্তাবলি সময়ে সময়ে হালনাগাদ হতে পারে; হালনাগাদ শর্ত এই পেজে প্রকাশের সঙ্গে সঙ্গেই কার্যকর হবে।",
  },
];

export default function TermsConditions() {
  return (
    <div className="min-h-[60vh]">
      <SEO title="শর্তাবলি — Terms & Conditions" description="Mega Multi Shop ব্যবহারের শর্তাবলি — অর্ডার, পেমেন্ট, ডেলিভারি ও রিটার্ন সংক্রান্ত নিয়মকানুন।" path="/terms" />
      <div className="container pt-3">
        <BackButton />
      </div>
      <section className="bg-gradient-primary text-primary-foreground py-5">
        <div className="container text-center">
          <h1 className="text-3xl md:text-4xl font-display font-bold mb-3">শর্তাবলি</h1>
          <p className="opacity-90">Terms &amp; Conditions — Mega Multi Shop (megamultishop.vercel.app)</p>
        </div>
      </section>
      <section className="container py-4 max-w-3xl">
        {sections.map((s) => (
          <div key={s.title} className="mb-3">
            <h2 className="text-lg font-display font-bold text-foreground mb-2">{s.title}</h2>
            <p className="text-sm text-muted-foreground leading-relaxed">{s.body}</p>
          </div>
        ))}
        <p className="text-xs text-muted-foreground">সর্বশেষ হালনাগাদ: ৭ ডিসেম্বর ২০২৬</p>
      </section>
    </div>
  );
}
