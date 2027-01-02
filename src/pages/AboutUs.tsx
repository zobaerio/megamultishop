import { Store, Truck, Shield, Users, Heart, CreditCard, Search, Phone, CheckCircle } from "lucide-react";
import BackButton from "@/components/ui/BackButton";
import SEO from "@/components/seo/SEO";

const steps = [
  { num: "১", text: "সম্পূর্ণ ফ্রি তে রেজিস্ট্রেশন করুন আমাদের প্ল্যাটফর্মে আপনার পেইজ অথবা শপ নাম দিয়ে।" },
  { num: "২", text: "প্রোডাক্টের ছবি এবং ডেসক্রিপশন ডাউনলোড করে আপলোড করুন আপনার নিজস্ব পেজ অথবা ওয়েবসাইটে।" },
  { num: "৩", text: "প্রোডাক্টগুলো ২০০-৩০০ টাকা প্রফিট রেখে সেল করুন অনলাইনে ডিজিটাল মার্কেটিং এর মাধ্যমে।" },
  { num: "৪", text: "আপনার পাওয়া অর্ডারগুলো প্লেস করে দিন আমাদের অ্যাপসের মাধ্যমে কাস্টমারের নাম ঠিকানা দিয়ে।" },
  { num: "৫", text: "আমাদের টিম আপনার অর্ডারটি আপনার শপের নামে ইনভয়েস করে পাঠিয়ে দিবে আপনার কাস্টমারের হাতে।" },
  { num: "৬", text: "অর্ডারটি ডেলিভারি হওয়ার সাথে সাথেই প্রফিটের টাকা পেয়ে যাবেন আপনার দেওয়া বিকাশ, নগদ অথবা ব্যাংক অ্যাকাউন্টে।" },
];

const features = [
  { icon: CreditCard, title: "ইনস্ট্যান্ট পেমেন্ট", desc: "দ্রুত এবং নিরাপদ পেমেন্ট সিস্টেম" },
  { icon: Shield, title: "ভেরিফাইড প্রোডাক্ট", desc: "১০০% অরিজিনাল পণ্যের গ্যারান্টি" },
  { icon: Search, title: "ছবি দিয়ে সার্চ", desc: "ছবি আপলোড করে পণ্য খুঁজুন সহজে" },
  { icon: Truck, title: "ক্যাশ অন ডেলিভারি", desc: "পণ্য হাতে পেয়ে টাকা পরিশোধ করুন" },
  { icon: Phone, title: "কল সেন্টার সাপোর্ট", desc: "যেকোনো সমস্যায় সরাসরি কল করুন" },
  { icon: Users, title: "রিসেলার প্রোগ্রাম", desc: "রেফারেল করে আয় করুন ১০% কমিশন" },
];

export default function AboutUs() {
  return (
    <div className="min-h-[60vh]">
      <SEO title="আমাদের সম্পর্কে — About Us" description="Mega Multi Shop সম্পর্কে জানুন — সাশ্রয়ী দামে মানসম্মত প্রোডাক্ট, দ্রুত ডেলিভারি ও ক্যাশ অন ডেলিভারি সুবিধা সারা বাংলাদেশে।" path="/about" />
      <div className="container pt-3">
        <BackButton />
      </div>
      {/* Hero */}
      <section className="bg-gradient-primary text-primary-foreground py-6">
        <div className="container text-center">
          <h1 className="text-3xl md:text-4xl font-display font-bold mb-4">আমাদের সম্পর্কে</h1>
          <p className="text-lg opacity-90 max-w-3xl mx-auto leading-relaxed">
            বাংলাদেশের সর্ববৃহৎ একটি ড্রপশিপিং এবং রিসেলিং প্লাটফর্ম। কোন প্রকার পূঁজি বা ইনভেস্টমেন্ট ছাড়াই 
            ঘরে বসে অসংখ্য ক্যাটেগরির প্রায় দশ হাজারেরও বেশি প্রোডাক্ট নিয়ে বিজনেস করতে পারবেন অনলাইনে আমাদের মাধ্যমে।
          </p>
        </div>
      </section>

      {/* Features */}
      <section className="container py-5">
        <h2 className="text-2xl font-display font-bold text-foreground text-center mb-3">অত্যাধুনিক সকল সুবিধা</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-5">
          {features.map((item) => (
            <div key={item.title} className="bg-card border border-border rounded-xl p-4 text-center hover:shadow-lg transition-shadow">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-3">
                <item.icon className="w-6 h-6 text-primary" />
              </div>
              <h3 className="font-display font-bold text-foreground text-sm mb-1">{item.title}</h3>
              <p className="text-xs text-muted-foreground">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="bg-muted/50 py-5">
        <div className="container">
          <h2 className="text-2xl font-display font-bold text-foreground text-center mb-3">
            কিভাবে আমাদের মাধ্যমে বিজনেস করবেন
          </h2>
          <p className="text-muted-foreground text-center mb-4 max-w-xl mx-auto">
            কোনরকম ঝুঁকি বা ঝামেলা ছাড়া সহজে অনলাইনে বিজনেস করুন ড্রপ শিপিং মডেলে।
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-w-4xl mx-auto">
            {steps.map((step) => (
              <div key={step.num} className="bg-card border border-border rounded-xl p-4 flex gap-4 items-start hover:shadow-md transition-shadow">
                <div className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold text-lg flex-shrink-0">
                  {step.num}
                </div>
                <p className="text-sm text-foreground leading-relaxed">{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Story */}
      <section className="container py-5">
        <div className="bg-card border border-border rounded-xl p-4 max-w-3xl mx-auto">
          <div className="flex items-center gap-3 mb-4">
            <Store className="w-6 h-6 text-primary" />
            <h2 className="text-xl font-display font-bold text-foreground">আমাদের গল্প</h2>
          </div>
          <div className="space-y-4 text-muted-foreground leading-relaxed text-sm">
            <p>
              ২০২৪ সালে Mega Multi Shop যাত্রা শুরু করে একটি সাধারণ লক্ষ্য নিয়ে — বাংলাদেশের 
              প্রতিটি মানুষের কাছে মানসম্পন্ন পণ্য পৌঁছে দেওয়া এবং ঘরে বসে আয়ের সুযোগ তৈরি করা।
            </p>
            <p>
              আমাদের রিসেলার প্রোগ্রামের মাধ্যমে হাজারো মানুষ ঘরে বসে আয় করছে। আপনিও 
              আমাদের পরিবারের অংশ হতে পারেন — সম্পূর্ণ ফ্রিতে!
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
