import BackButton from "@/components/ui/BackButton";
import SEO from "@/components/seo/SEO";

const sections = [
  {
    title: "১. ডেলিভারি এলাকা",
    body: "আমরা সারা বাংলাদেশে ডেলিভারি দিয়ে থাকি — ঢাকার ভিতরে এবং ঢাকার বাইরের সব জেলায়। অর্ডারের সময় সঠিক ঠিকানা ও মোবাইল নম্বর দেওয়া নিশ্চিত করুন, ভুল ঠিকানার কারণে ডেলিভারি বিলম্বিত হলে তার দায়িত্ব আমাদের নয়।",
  },
  {
    title: "২. ডেলিভারি চার্জ",
    body: "রেগুলার চার্জঃ ঢাকা সিটি ৭০ টাকা, সাব ঢাকা ১০০ টাকা এবং ঢাকার বাহিরে ১২০ টাকা। অর্ডারের পরিমাণ বা ওজন অনুযায়ী বিশেষ ক্ষেত্রে চার্জ পরিবর্তিত হতে পারে — সেক্ষেত্রে অর্ডার নিশ্চিত করার আগেই আপনাকে জানিয়ে দেওয়া হবে। চেকআউটের সময় প্রযোজ্য ডেলিভারি চার্জ স্পষ্টভাবে দেখানো হয়।",
  },
  {
    title: "৩. ডেলিভারির সময়",
    body: "অর্ডার নিশ্চিত হওয়ার পর সাধারণত ২–৫ কর্মদিবসের মধ্যে পণ্য পৌঁছে যায়। ঢাকার ভিতরে সাধারণত দ্রুত (১–৩ কর্মদিবস) এবং ঢাকার বাইরে ৩–৫ কর্মদিবস লাগতে পারে। প্রাকৃতিক দুর্যোগ, হরতাল বা কুরিয়ার জটিলতায় সময় বেশি লাগলে আমরা আপনাকে জানিয়ে দেবো।",
  },
  {
    title: "৪. ক্যাশ অন ডেলিভারি",
    body: "সারা দেশে ক্যাশ অন ডেলিভারি সুবিধা আছে — পণ্য হাতে পেয়ে ডেলিভারি ম্যানকে মূল্য পরিশোধ করুন। পণ্য গ্রহণের আগে প্যাকেজের বাইরের অবস্থা দেখে নিন; প্যাকেজ ক্ষতিগ্রস্ত মনে হলে ডেলিভারি ম্যানের সামনেই আমাদের জানান।",
  },
  {
    title: "৫. অর্ডার ট্র্যাকিং",
    body: "অর্ডারের বর্তমান অবস্থা জানতে ওয়েবসাইটের Track Order পেজে অর্ডার নম্বর/মোবাইল নম্বর দিয়ে খুঁজুন, অথবা আপনার অ্যাকাউন্টের My Orders অংশ দেখুন। ডেলিভারি সংক্রান্ত যেকোনো সমস্যায় Live Chat বা Contact পেজে যোগাযোগ করুন।",
  },
  {
    title: "৬. ডেলিভারি ব্যর্থ হলে",
    body: "আপনার দেওয়া নম্বরে যোগাযোগ করা না গেলে বা ঠিকানায় পাওয়া না গেলে ডেলিভারি ব্যর্থ হতে পারে। পরপর ব্যর্থ প্রচেষ্টার পর পণ্য আমাদের কাছে ফেরত আসে — সেক্ষেত্রে পুনরায় পাঠাতে নতুন ডেলিভারি চার্জ প্রযোজ্য হবে।",
  },
];

export default function ShippingPolicy() {
  return (
    <div className="min-h-[60vh]">
      <SEO title="শিপিং ও ডেলিভারি পলিসি — Shipping Policy" description="সারা বাংলাদেশে ডেলিভারি চার্জ ও আনুমানিক সময় — জেলাভিত্তিক চার্জ ও ক্যাশ অন ডেলিভারি সুবিধা।" path="/shipping-policy" />
      <div className="container pt-6">
        <BackButton />
      </div>
      <section className="bg-gradient-primary text-primary-foreground py-14">
        <div className="container text-center">
          <h1 className="text-3xl md:text-4xl font-display font-bold mb-3">শিপিং ও ডেলিভারি পলিসি</h1>
          <p className="opacity-90">Shipping & Delivery Policy — Mega Multi Shop (megamultishop.vercel.app)</p>
        </div>
      </section>
      <section className="container py-10 max-w-3xl">
        {sections.map((s) => (
          <div key={s.title} className="mb-7">
            <h2 className="text-lg font-display font-bold text-foreground mb-2">{s.title}</h2>
            <p className="text-sm text-muted-foreground leading-relaxed">{s.body}</p>
          </div>
        ))}
        <p className="text-xs text-muted-foreground">সর্বশেষ হালনাগাদ: ৮ ডিসেম্বর ২০২৬</p>
      </section>
    </div>
  );
}
