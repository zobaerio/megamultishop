import { useState } from "react";
import { Phone, Mail, MapPin, Send, Clock } from "lucide-react";
import { toast } from "sonner";
import BackButton from "@/components/ui/BackButton";
import SEO from "@/components/seo/SEO";

export default function ContactUs() {
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "" });
  const [sending, setSending] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.message) {
      toast.error("নাম এবং মেসেজ দিন");
      return;
    }
    setSending(true);
    setTimeout(() => {
      toast.success("আপনার মেসেজ পাঠানো হয়েছে! আমরা শীঘ্রই যোগাযোগ করব।");
      setForm({ name: "", email: "", phone: "", message: "" });
      setSending(false);
    }, 1000);
  };

  return (
    <div className="min-h-[60vh]">
      <SEO title="যোগাযোগ করুন — Contact Us" description="Mega Multi Shop-এর সাথে যোগাযোগ করুন — অর্ডার, ডেলিভারি বা যেকোনো সহায়তার জন্য ফোন, ইমেইল ও WhatsApp-এ আমরা আছি।" path="/contact" />
      <div className="container pt-6">
        <BackButton />
      </div>
      {/* Hero */}
      <section className="bg-gradient-primary text-primary-foreground py-16">
        <div className="container text-center">
          <h1 className="text-3xl md:text-4xl font-display font-bold mb-4">যোগাযোগ করুন</h1>
          <p className="text-lg opacity-90">আমরা সবসময় আপনাকে সাহায্য করতে প্রস্তুত</p>
        </div>
      </section>

      <section className="container py-12">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 max-w-5xl mx-auto">
          {/* Contact Info */}
          <div className="space-y-6">
            <h2 className="text-xl font-display font-bold text-foreground mb-6">যোগাযোগের তথ্য</h2>
            
            {[
              { icon: Phone, label: "ফোন", values: ["+880 1623-334842", "018 3231 3998"] },
              { icon: Mail, label: "ইমেইল", values: ["support@megamultishop.com"] },
              { icon: MapPin, label: "ঠিকানা", values: ["Dhaka, Bangladesh"] },
              { icon: Clock, label: "সময়", values: ["সকাল ১০টা - রাত ১০টা (প্রতিদিন)"] },
            ].map((item) => (
              <div key={item.label} className="flex items-start gap-4 p-4 bg-card border border-border rounded-xl">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <item.icon className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground text-sm">{item.label}</h3>
                  {item.values.map((v) => (
                    <p key={v} className="text-sm text-muted-foreground">{v}</p>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Contact Form */}
          <div className="bg-card border border-border rounded-xl p-6">
            <h2 className="text-xl font-display font-bold text-foreground mb-6">মেসেজ পাঠান</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">নাম *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm"
                  placeholder="আপনার নাম"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">ইমেইল</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm"
                  placeholder="your@email.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">ফোন</label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm"
                  placeholder="01XXXXXXXXX"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">মেসেজ *</label>
                <textarea
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  rows={4}
                  className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm resize-none"
                  placeholder="আপনার মেসেজ লিখুন..."
                />
              </div>
              <button
                type="submit"
                disabled={sending}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-primary text-primary-foreground font-medium disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {sending ? "পাঠানো হচ্ছে..." : "মেসেজ পাঠান"}
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
