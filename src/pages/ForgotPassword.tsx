import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Loader2, MailCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import BackButton from "@/components/ui/BackButton";
import SEO from "@/components/seo/SEO";
import { isValidEmail } from "@/lib/authValidation";

export default function ForgotPassword() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(email)) {
      toast.error("সঠিক ইমেইল দিন");
      return;
    }
    setLoading(true);
    const { error } = await requestPasswordReset(email);
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setSent(true);
    toast.success("রিসেট লিংক পাঠানো হয়েছে");
  };

  return (
    <div className="container py-5 sm:py-6 max-w-md mx-auto">
      <SEO title="পাসওয়ার্ড রিসেট" description="Mega Multi Shop অ্যাকাউন্টের পাসওয়ার্ড রিসেট করুন।" noindex />
      <BackButton />
      <div className="bg-card rounded-xl border border-border p-4 sm:p-4 shadow-card">
        {sent ? (
          <div className="text-center space-y-3">
            <MailCheck className="w-10 h-10 text-success mx-auto" />
            <h1 className="text-xl font-display font-bold text-foreground">ইমেইল চেক করুন</h1>
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{email}</span> ঠিকানায় পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। লিংকটি খুলে নতুন পাসওয়ার্ড সেট করুন।
            </p>
            <Link to="/login" className="inline-block text-primary hover:underline text-sm font-medium">
              লগইন পেজে ফিরে যান
            </Link>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-display font-bold text-foreground text-center mb-2">
              পাসওয়ার্ড ভুলে গেছেন?
            </h1>
            <p className="text-sm text-muted-foreground text-center mb-3">
              আপনার ইমেইল দিন — রিসেট লিংক পাঠিয়ে দেব।
            </p>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">ইমেইল</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring text-sm"
                  placeholder="you@example.com"
                  required
                  maxLength={100}
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-gradient-primary text-primary-foreground font-bold text-sm hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {loading ? "পাঠানো হচ্ছে..." : "রিসেট লিংক পাঠান"}
              </button>
            </form>
            <p className="mt-3 text-center text-sm text-muted-foreground">
              <Link to="/login" className="text-primary hover:underline font-medium">
                লগইনে ফিরে যান
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
