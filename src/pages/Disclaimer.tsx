import BackButton from "@/components/ui/BackButton";
import SEO from "@/components/seo/SEO";

const sections = [
  {
    title: "১. পণ্যের ছবি ও বিবরণ",
    body: "পণ্যের ছবি যথাসম্ভব বাস্তবের কাছাকাছি রাখা হয়, তবে স্ক্রিনের সেটিংসের কারণে রঙে সামান্য পার্থক্য থাকতে পারে। বিবরণে কোনো ভুল নজরে এলে আমাদের জানান — আমরা দ্রুত সংশোধন করবো।",
  },
  {
    title: "২. দাম পরিবর্তন",
    body: "পণ্যের দাম ও অফার যেকোনো সময় পরিবর্তিত হতে পারে। আপনার অর্ডার নিশ্চিত হওয়ার মুহূর্তের দামই চূড়ান্ত — পরে দাম বদলালেও নিশ্চিত অর্ডারে তা প্রভাব ফেলবে না। স্পষ্ট মূল্য-ভুলের ক্ষেত্রে আমরা অর্ডার বাতিল করে পুরো টাকা ফেরত দেওয়ার অধিকার রাখি।",
  },
  {
    title: "৩. স্টক প্রাপ্যতা",
    body: "ওয়েবসাইটে দেখানো স্টক তথ্য নিয়মিত হালনাগাদ করা হয়, তবুও একই সময়ে একাধিক অর্ডারের কারণে কোনো পণ্য শেষ হয়ে যেতে পারে। সেক্ষেত্রে আমরা যোগাযোগ করে বিকল্প বা রিফান্ডের ব্যবস্থা করবো।",
  },
  {
    title: "৪. বাইরের লিংক",
    body: "আমাদের ওয়েবসাইটে থাকা বাইরের (তৃতীয় পক্ষের) লিংকের বিষয়বস্তুর জন্য আমরা দায়ী নই। পেমেন্ট সবসময় আমাদের Checkout-এর নির্দেশিত পদ্ধতিতেই করুন — বাইরে কোথাও টাকা পাঠালে তার দায়িত্ব আমরা নিতে পারবো না।",
  },
  {
    title: "৫. দায়বদ্ধতার সীমা",
    body: "ডেলিভারি অংশীদারদের কারণে সৃষ্ট বিলম্ব বা এই ওয়েবসাইট ব্যবহারজনিত পরোক্ষ ক্ষতির জন্য আমাদের দায়বদ্ধতা প্রযোজ্য আইনের সীমার মধ্যে সীমিত থাকবে। এই Disclaimer আমাদের Terms & Conditions-এর অংশ হিসেবে গণ্য হবে।",
  },
];

export default function Disclaimer() {
  return (
    <div className="min-h-[60vh]">
      <SEO title="দায়স্বীকার — Disclaimer" description="Mega Multi Shop ওয়েবসাইটের তথ্য ও প্রোডাক্ট সম্পর্কিত দায়স্বীকার বিবৃতি।" path="/disclaimer" />
      <div className="container pt-3">
        <BackButton />
      </div>
      <section className="bg-gradient-primary text-primary-foreground py-5">
        <div className="container text-center">
          <h1 className="text-3xl md:text-4xl font-display font-bold mb-3">দায়স্বীকার</h1>
          <p className="opacity-90">Disclaimer — Mega Multi Shop (megamultishop.vercel.app)</p>
        </div>
      </section>
      <section className="container py-4 max-w-3xl">
        {sections.map((s) => (
          <div key={s.title} className="mb-3">
            <h2 className="text-lg font-display font-bold text-foreground mb-2">{s.title}</h2>
            <p className="text-sm text-muted-foreground leading-relaxed">{s.body}</p>
          </div>
        ))}
        <p className="text-xs text-muted-foreground">সর্বশেষ হালনাগাদ: ৮ ডিসেম্বর ২০২৬</p>
      </section>
    </div>
  );
}
