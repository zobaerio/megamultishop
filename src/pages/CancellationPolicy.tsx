import BackButton from "@/components/ui/BackButton";
import SEO from "@/components/seo/SEO";

const sections = [
  {
    title: "১. কখন অর্ডার বাতিল করা যাবে",
    body: "পণ্য কুরিয়ারে পাঠানোর (dispatch) আগ পর্যন্ত যেকোনো সময় অর্ডার বাতিল করা যাবে — কোনো চার্জ ছাড়াই। পণ্য পাঠিয়ে দেওয়ার পর বাতিল করা যায় না, তবে ডেলিভারির পর রিটার্ন পলিসি অনুযায়ী ফেরত দেওয়া যাবে।",
  },
  {
    title: "২. কীভাবে বাতিল করবেন",
    body: "আপনার অ্যাকাউন্টের My Orders থেকে অর্ডারটি বাতিলের অনুরোধ করুন, অথবা Live Chat / Contact পেজে অর্ডার নম্বর জানিয়ে বাতিলের কথা বলুন। অনুরোধ পাওয়ার পর আমাদের টিম বাতিল নিশ্চিত করে জানিয়ে দেবে।",
  },
  {
    title: "৩. অগ্রিম পেমেন্টের রিফান্ড",
    body: "বিকাশ/নগদে অগ্রিম পেমেন্ট করা অর্ডার বাতিল হলে সম্পূর্ণ টাকা একই নম্বরে ফেরত দেওয়া হয় — সাধারণত ৩–৫ কর্মদিবসের মধ্যে। ক্যাশ অন ডেলিভারি অর্ডারে কোনো পেমেন্ট না থাকায় রিফান্ডের প্রশ্ন ওঠে না।",
  },
  {
    title: "৪. আমাদের পক্ষ থেকে বাতিল",
    body: "পণ্য স্টকে না থাকলে, দামে স্পষ্ট ভুল থাকলে, অথবা সন্দেহজনক/জালিয়াতি মনে হলে আমরা অর্ডার বাতিল করতে পারি। সেক্ষেত্রে আগেই আপনাকে জানানো হবে এবং অগ্রিম পেমেন্ট থাকলে পুরো টাকা ফেরত দেওয়া হবে।",
  },
  {
    title: "৫. অর্ডার পরিবর্তন",
    body: "Dispatch-এর আগে ঠিকানা, সাইজ বা রঙ পরিবর্তনের অনুরোধ করা যাবে — Live Chat বা Contact পেজে দ্রুত জানান। Dispatch-এর পর পরিবর্তন সম্ভব নয়।",
  },
];

export default function CancellationPolicy() {
  return (
    <div className="min-h-[60vh]">
      <SEO title="অর্ডার বাতিল পলিসি — Cancellation Policy" description="Mega Multi Shop-এ অর্ডার বাতিলের নিয়ম ও প্রক্রিয়া — কখন ও কীভাবে অর্ডার বাতিল করা যায়।" path="/cancellation-policy" />
      <div className="container pt-3">
        <BackButton />
      </div>
      <section className="bg-gradient-primary text-primary-foreground py-5">
        <div className="container text-center">
          <h1 className="text-3xl md:text-4xl font-display font-bold mb-3">অর্ডার বাতিল পলিসি</h1>
          <p className="opacity-90">Cancellation Policy — Mega Multi Shop (megamultishop.vercel.app)</p>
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
