import BackButton from "@/components/ui/BackButton";
import SEO from "@/components/seo/SEO";

const sections = [
  {
    title: "১. রিটার্নের সময়সীমা",
    body: "পণ্য ডেলিভারি পাওয়ার ৭ দিনের মধ্যে রিটার্নের অনুরোধ করা যাবে। এই সময়ের পরে পাঠানো অনুরোধ সাধারণত গ্রহণ করা যায় না, তবে বিশেষ ক্ষেত্রে আমাদের সাপোর্ট টিমের সাথে যোগাযোগ করুন।",
  },
  {
    title: "২. কোন পণ্য রিটার্ন করা যাবে",
    body: "ভুল পণ্য গেলে, পণ্য ক্ষতিগ্রস্ত বা ত্রুটিপূর্ণ হলে, সাইজ/রঙ অর্ডারের সাথে না মিললে, অথবা পণ্যের বিবরণের সাথে বাস্তব পণ্যের বড় ধরনের অমিল থাকলে রিটার্ন বা এক্সচেঞ্জ করা যাবে। পণ্য অবশ্যই অব্যবহৃত, মূল প্যাকেজিংসহ এবং সব ট্যাগ অক্ষত অবস্থায় ফেরত পাঠাতে হবে।",
  },
  {
    title: "৩. কোন পণ্য রিটার্ন করা যাবে না",
    body: "ব্যবহার করা, ধোয়া বা ক্ষতি করা পণ্য রিটার্নযোগ্য নয়। কাস্টমারের ভুলে ভুল সাইজ/রঙ অর্ডার করলে এক্সচেঞ্জ সম্ভব (ডেলিভারি চার্জ প্রযোজ্য), তবে পণ্য অব্যবহৃত থাকতে হবে। স্বাস্থ্যবিধি-সংক্রান্ত পণ্যের ক্ষেত্রে সিল খোলা হলে রিটার্ন নেওয়া হয় না।",
  },
  {
    title: "৪. রিটার্নের প্রক্রিয়া",
    body: "প্রথমে আমাদের Contact পেজ বা Live Chat-এর মাধ্যমে অর্ডার নম্বরসহ জানান। আমাদের টিম নিশ্চিত করলে কুরিয়ারের মাধ্যমে পণ্য ফেরত পাঠান অথবা আমাদের প্রতিনিধি সংগ্রহের ব্যবস্থা করবে। পণ্য হাতে পেয়ে যাচাই শেষে (সাধারণত ২–৩ কর্মদিবস) রিফান্ড প্রসেস করা হয়।",
  },
  {
    title: "৫. রিফান্ডের পদ্ধতি ও সময়",
    body: "রিফান্ড একই মাধ্যমে ফেরত দেওয়া হয় যেই মাধ্যমে পেমেন্ট করা হয়েছিল — বিকাশ/নগদে পেমেন্ট করলে একই নম্বরে, ক্যাশ অন ডেলিভারির ক্ষেত্রে আপনার পছন্দের বিকাশ/নগদ নম্বরে। রিফান্ড পেতে সাধারণত ৩–৭ কর্মদিবস সময় লাগতে পারে। আমাদের ভুলে রিটার্ন হলে ডেলিভারি চার্জও ফেরত দেওয়া হয়; কাস্টমারের সিদ্ধান্ত পরিবর্তনের ক্ষেত্রে ডেলিভারি চার্জ কেটে রাখা হয়।",
  },
  {
    title: "৬. এক্সচেঞ্জ",
    body: "সাইজ বা রঙ বদলাতে চাইলে স্টক থাকা সাপেক্ষে এক্সচেঞ্জ করা যাবে। এক্সচেঞ্জের ক্ষেত্রে নতুন পণ্য পাঠানোর ডেলিভারি চার্জ প্রযোজ্য হতে পারে।",
  },
];

export default function ReturnPolicy() {
  return (
    <div className="min-h-[60vh]">
      <SEO title="রিটার্ন ও রিফান্ড পলিসি — Return & Refund Policy" description="Mega Multi Shop-এর রিটার্ন ও রিফান্ড পলিসি — সহজ রিটার্ন ও রিফান্ড প্রক্রিয়া সম্পর্কে জানুন।" path="/return-policy" />
      <div className="container pt-3">
        <BackButton />
      </div>
      <section className="bg-gradient-primary text-primary-foreground py-5">
        <div className="container text-center">
          <h1 className="text-3xl md:text-4xl font-display font-bold mb-3">রিটার্ন ও রিফান্ড পলিসি</h1>
          <p className="opacity-90">Return & Refund Policy — Mega Multi Shop (megamultishop.vercel.app)</p>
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
