import BackButton from "@/components/ui/BackButton";
import SEO from "@/components/seo/SEO";

const sections = [
  {
    title: "কীভাবে অর্ডার করবো?",
    body: "পছন্দের পণ্যের পেজে গিয়ে সাইজ সিলেক্ট করে 'এখনই কিনুন' বা 'Add to Cart' চাপুন। এরপর Checkout-এ আপনার নাম, মোবাইল নম্বর ও ঠিকানা দিয়ে অর্ডার নিশ্চিত করুন। অ্যাকাউন্ট ছাড়াও (Guest) অর্ডার করা যায়, তবে অ্যাকাউন্ট থাকলে অর্ডার ট্র্যাক করা সহজ হয়।",
  },
  {
    title: "পেমেন্ট কীভাবে করবো?",
    body: "আমরা ক্যাশ অন ডেলিভারি (পণ্য হাতে পেয়ে টাকা), বিকাশ এবং নগদ — এই তিনটি পদ্ধতি গ্রহণ করি। অগ্রিম পেমেন্ট করতে চাইলে Checkout-এ বিকাশ/নগদ সিলেক্ট করে নির্দেশনা অনুসরণ করুন।",
  },
  {
    title: "ডেলিভারি পেতে কতদিন লাগবে? চার্জ কত?",
    body: "ঢাকা সিটি ১–৩ কর্মদিবস (চার্জ ৳৭০), সাব ঢাকা (চার্জ ৳১০০), ঢাকার বাইরে ৩–৫ কর্মদিবস (চার্জ ৳১২০)। বিস্তারিত Shipping Policy পেজে দেখুন।",
  },
  {
    title: "অর্ডারের অবস্থা কীভাবে জানবো?",
    body: "ওয়েবসাইটের Track Order পেজে অর্ডার নম্বর বা মোবাইল নম্বর দিলেই বর্তমান অবস্থা দেখা যাবে। লগইন করা থাকলে My Orders অংশেও সব অর্ডারের অবস্থা দেখা যায়।",
  },
  {
    title: "পণ্য পছন্দ না হলে বা ভুল পণ্য গেলে কী হবে?",
    body: "ডেলিভারির ৭ দিনের মধ্যে রিটার্ন/এক্সচেঞ্জ করা যায় (পণ্য অব্যবহৃত ও প্যাকেজিংসহ থাকতে হবে)। ভুল বা ক্ষতিগ্রস্ত পণ্য গেলে ডেলিভারি চার্জসহ পুরো টাকা ফেরত দেওয়া হয়। বিস্তারিত Return & Refund Policy পেজে দেখুন।",
  },
  {
    title: "অর্ডার বাতিল করতে পারি কি?",
    body: "পণ্য কুরিয়ারে পাঠানোর আগ পর্যন্ত বিনা চার্জে বাতিল করা যায়। My Orders থেকে বা Live Chat-এ জানালেই হবে। বিস্তারিত Cancellation Policy পেজে দেখুন।",
  },
  {
    title: "সাইজ নিয়ে দ্বিধা থাকলে কী করবো?",
    body: "প্রতিটি পণ্যের পেজে সাইজের বিবরণ (যেমন বুকের মাপ, লম্বা) দেওয়া থাকে। তবুও নিশ্চিত না হলে অর্ডারের আগে Live Chat-এ জিজ্ঞেস করুন — আমরা সঠিক সাইজ বেছে নিতে সাহায্য করবো।",
  },
  {
    title: "পণ্যের দামে কি ডেলিভারি চার্জসহ?",
    body: "না, পণ্যের দামের সাথে ডেলিভারি চার্জ আলাদাভাবে Checkout-এ যোগ হয় এবং মোট হিসাব পরিষ্কারভাবে দেখানো হয় — কোনো লুকানো চার্জ নেই।",
  },
  {
    title: "Reseller হিসেবে কীভাবে যোগ দেবো?",
    body: "Become a Reseller পেজ থেকে রেজিস্ট্রেশন করলেই নিজের দোকান খুলে আমাদের পণ্য নিজের দামে বিক্রি করে কমিশন আয় করতে পারবেন। আপনার দোকানের আলাদা পেজ ও ড্যাশবোর্ড পাবেন।",
  },
  {
    title: "যোগাযোগ করবো কীভাবে?",
    body: "ওয়েবসাইটের Live Chat (নিচের ডানদিকের বাটন) সবচেয়ে দ্রুত মাধ্যম। এছাড়া Contact পেজের ফর্ম ব্যবহার করতে পারেন। আমরা সাধারণত কর্মঘণ্টার মধ্যে দ্রুত উত্তর দিই।",
  },
];

export default function FAQ() {
  return (
    <div className="min-h-[60vh]">
      <SEO title="সাধারণ জিজ্ঞাসা — FAQ" description="অর্ডার, পেমেন্ট, ডেলিভারি ও রিটার্ন নিয়ে ক্রেতাদের সাধারণ প্রশ্নের উত্তর — Mega Multi Shop FAQ।" path="/faq" />
      <div className="container pt-6">
        <BackButton />
      </div>
      <section className="bg-gradient-primary text-primary-foreground py-14">
        <div className="container text-center">
          <h1 className="text-3xl md:text-4xl font-display font-bold mb-3">সাধারণ জিজ্ঞাসা</h1>
          <p className="opacity-90">Frequently Asked Questions — Mega Multi Shop (megamultishop.vercel.app)</p>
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
