import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Loader2, ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import SEO from "@/components/seo/SEO";
import { checkPasswordStrength, isStrongPassword } from "@/lib/authValidation";

const inputClass =
  "w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring text-sm";

export default function ResetPassword() {
  const navigate = useNavigate();
  const { updatePassword, session, loading: authLoading } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [linkChecked, setLinkChecked] = useState(false);

  useEffect(() => {
    // The recovery link puts a token in the URL hash; Supabase converts it
    // into a session automatically. Wait for auth to settle before judging.
    if (!authLoading) setLinkChecked(true);
  }, [authLoading]);

  const strength = checkPasswordStrength(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStrongPassword(password)) {
      toast.error(strength.problems[0]);
      return;
    }
    if (password !== confirm) {
      toast.error("পাসওয়ার্ড দুটি মিলছে না");
      return;
    }
    setSaving(true);
    const { error } = await updatePassword(password);
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("পাসওয়ার্ড আপডেট হয়েছে!");
    navigate("/dashboard", { replace: true });
  };

  if (!linkChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="container py-5 sm:py-6 max-w-md mx-auto">
      <SEO title="নতুন পাসওয়ার্ড সেট করুন" description="Mega Multi Shop অ্যাকাউন্টের নতুন পাসওয়ার্ড সেট করুন।" noindex />
      <div className="bg-card rounded-xl border border-border p-4 sm:p-4 shadow-card">
        <ShieldCheck className="w-10 h-10 text-primary mx-auto mb-3" />
        <h1 className="text-2xl font-display font-bold text-foreground text-center mb-2">নতুন পাসওয়ার্ড</h1>

        {!session ? (
          <div className="text-center space-y-3">
            <p className="text-sm text-muted-foreground">
              রিসেট লিংকটি মেয়াদোত্তীর্ণ বা অবৈধ। আবার নতুন রিসেট লিংক নিন।
            </p>
            <button
              onClick={() => navigate("/forgot-password")}
              className="px-5 py-2.5 rounded-lg bg-gradient-primary text-primary-foreground font-medium text-sm"
            >
              নতুন লিংক নিন
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 mt-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">নতুন পাসওয়ার্ড</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
                placeholder="নতুন পাসওয়ার্ড"
                required
                maxLength={100}
                autoComplete="new-password"
              />
              {password && (
                <p className="text-[11px] text-muted-foreground mt-1">
                  {strength.label}
                  {strength.problems[0] ? ` — ${strength.problems[0]}` : ""}
                </p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">পাসওয়ার্ড নিশ্চিত করুন</label>
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className={inputClass}
                placeholder="আবার লিখুন"
                required
                maxLength={100}
                autoComplete="new-password"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-gradient-primary text-primary-foreground font-bold text-sm hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {saving ? "সেভ হচ্ছে..." : "পাসওয়ার্ড আপডেট করুন"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
