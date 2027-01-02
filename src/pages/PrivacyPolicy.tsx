import BackButton from "@/components/ui/BackButton";
import SEO from "@/components/seo/SEO";

const sections = [
  {
    title: "১. আমরা কোন তথ্য সংগ্রহ করি",
    body: "Mega Multi Shop-এ অ্যাকাউন্ট খুলতে বা অর্ডার করতে গেলে আমরা আপনার নাম, মোবাইল নম্বর, ইমেইল ঠিকানা এবং ডেলিভারির ঠিকানা সংগ্রহ করি। Google দিয়ে লগইন করলে আমরা শুধু আপনার নাম, ইমেইল ঠিকানা এবং প্রোফাইল ছবি পাই — আপনার Google পাসওয়ার্ড আমরা কখনোই পাই না বা সংরক্ষণ করি না।",
  },
  {
    title: "২. তথ্য কী কাজে ব্যবহার হয়",
    body: "আপনার তথ্য শুধুমাত্র অর্ডার প্রসেস করা, পণ্য ডেলিভারি দেওয়া, অর্ডারের আপডেট জানানো, কাস্টমার সাপোর্ট দেওয়া এবং আমাদের সেবার মান উন্নত করার কাজে ব্যবহার হয়। আমরা আপনার ব্যক্তিগত তথ্য কোনো তৃতীয় পক্ষের কাছে বিক্রি করি না।",
  },
  {
    title: "৩. পেমেন্ট তথ্য",
    body: "ক্যাশ অন ডেলিভারি এবং মোবাইল ব্যাংকিং পেমেন্টের ক্ষেত্রে আমরা শুধু লেনদেন নিশ্চিত করার জন্য প্রয়োজনীয় তথ্য (যেমন ট্রানজেকশন নম্বর) রাখি। আমরা কোনো কার্ডের সম্পূর্ণ তথ্য সংরক্ষণ করি না।",
  },
  {
    title: "৪. কুকিজ",
    body: "আমাদের ওয়েবসাইট আপনার কার্ট, লগইন সেশন এবং পছন্দ মনে রাখতে কুকিজ ও লোকাল স্টোরেজ ব্যবহার করে। ব্রাউজারের সেটিংস থেকে আপনি যেকোনো সময় কুকিজ মুছে ফেলতে পারেন।",
  },
  {
    title: "৫. তথ্যের নিরাপত্তা",
    body: "আপনার অ্যাকাউন্টের তথ্য এনক্রিপ্টেড সংযোগের মাধ্যমে নিরাপদ সার্ভারে সংরক্ষিত হয়। পাসওয়ার্ড সবসময় হ্যাশ আকারে থাকে — আমাদের টিমের কেউ আপনার পাসওয়ার্ড দেখতে পারে না।",
  },
  {
    title: "৬. আপনার অধিকার",
    body: "আপনি যেকোনো সময় আপনার প্রোফাইল তথ্য দেখতে, ঠিক করতে বা অ্যাকাউন্ট মুছে ফেলার অনুরোধ করতে পারেন। এজন্য আমাদের Contact পেজের মাধ্যমে যোগাযোগ করুন।",
  },
  {
    title: "৭. নীতিমালার পরিবর্তন",
    body: "এই প্রাইভেসি পলিসি সময়ে সময়ে হালনাগাদ হতে পারে। বড় কোনো পরিবর্তন হলে আমরা এই পেজেই জানিয়ে দেবো।",
  },
];

export default function PrivacyPolicy() {
  return (
    <div className="min-h-[60vh]">
      <SEO title="প্রাইভেসি পলিসি — Privacy Policy" description="Mega Multi Shop আপনার ব্যক্তিগত তথ্য কীভাবে সংগ্রহ, ব্যবহার ও সুরক্ষা করে — প্রাইভেসি পলিসি পড়ুন।" path="/privacy-policy" />
      <div className="container pt-3">
        <BackButton />
      </div>
      <section className="bg-gradient-primary text-primary-foreground py-5">
        <div className="container text-center">
          <h1 className="text-3xl md:text-4xl font-display font-bold mb-3">প্রাইভেসি পলিসি</h1>
          <p className="opacity-90">Privacy Policy — Mega Multi Shop (megamultishop.vercel.app)</p>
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
