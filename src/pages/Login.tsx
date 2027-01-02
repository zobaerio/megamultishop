import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams, Link, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { Loader2, Eye, EyeOff, Camera, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import BackButton from "@/components/ui/BackButton";
import SEO from "@/components/seo/SEO";
import {
  BD_MOBILE_HINT,
  checkPasswordStrength,
  isStrongPassword,
  isValidBdMobile,
  isValidEmail,
  normalizeBdMobile,
} from "@/lib/authValidation";

const inputClass =
  "w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring text-sm";

function GoogleButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full flex items-center justify-center gap-2.5 px-6 py-3 rounded-lg border border-border bg-card text-foreground font-semibold text-sm hover:bg-muted/50 transition-colors disabled:opacity-50"
    >
      <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.08-1.92 3.27-4.74 3.27-8.09z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
        <path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84z" />
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.05l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
      </svg>
      Google দিয়ে চালিয়ে যান
    </button>
  );
}

export default function Login() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { signIn, signUp, signInWithGoogle, user } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);

  const isRegisterRoute = location.pathname === "/register";
  const [isSignUp, setIsSignUp] = useState(isRegisterRoute || searchParams.get("tab") === "signup");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [pendingVerification, setPendingVerification] = useState(false);

  const redirectTo = searchParams.get("next") || "/dashboard";

  useEffect(() => {
    if (isRegisterRoute) setIsSignUp(true);
    else if (searchParams.get("tab") === "signup") setIsSignUp(true);
  }, [isRegisterRoute, searchParams]);

  useEffect(() => {
    if (user) navigate(redirectTo, { replace: true });
  }, [user, redirectTo, navigate]);

  const strength = checkPasswordStrength(password);

  const handlePhoto = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("শুধু ছবি আপলোড করুন");
      return;
    }
    if (file.size > 400 * 1024) {
      toast.error("ছবির সাইজ ৪০০KB এর কম হতে হবে");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setAvatar(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleGoogle = async () => {
    setGoogleLoading(true);
    const { error } = await signInWithGoogle();
    if (error) {
      toast.error(error.message || "Google সাইন-ইন ব্যর্থ হয়েছে");
      setGoogleLoading(false);
    }
  };

  const validateSignUp = () => {
    if (!fullName.trim()) return "আপনার পূর্ণ নাম লিখুন";
    if (!isValidEmail(email)) return "সঠিক ইমেইল দিন";
    if (!isValidBdMobile(phone)) return `সঠিক মোবাইল নম্বর দিন — ${BD_MOBILE_HINT}`;
    if (!isStrongPassword(password)) return strength.problems[0];
    if (password !== confirmPassword) return "পাসওয়ার্ড দুটি মিলছে না";
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    if (isSignUp) {
      const invalid = validateSignUp();
      if (invalid) {
        toast.error(invalid);
        setLoading(false);
        return;
      }
      const { error } = await signUp(email, password, {
        fullName,
        phone: normalizeBdMobile(phone),
        avatarUrl: avatar,
      });
      if (error) {
        const msg = /already registered|already exists|User already/i.test(error.message)
          ? "এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা হয়েছে"
          : error.message;
        toast.error(msg);
      } else {
        setPendingVerification(true);
        toast.success("অ্যাকাউন্ট তৈরি হয়েছে! ইমেইল ভেরিফাই করে লগইন করুন।");
      }
    } else {
      if (!isValidEmail(email)) {
        toast.error("সঠিক ইমেইল দিন");
        setLoading(false);
        return;
      }
      const { error } = await signIn(email, password);
      if (error) {
        const msg = /Invalid login credentials/i.test(error.message)
          ? "ইমেইল বা পাসওয়ার্ড ভুল"
          : /Email not confirmed/i.test(error.message)
          ? "প্রথমে ইমেইল ভেরিফাই করুন"
          : error.message;
        toast.error(msg);
      } else {
        toast.success("স্বাগতম!");
        navigate(redirectTo, { replace: true });
      }
    }
    setLoading(false);
  };

  if (pendingVerification) {
    return (
      <div className="container py-6 max-w-md mx-auto">
        <SEO title="ইমেইল ভেরিফাই করুন | Mega Multi Shop" description="আপনার অ্যাকাউন্ট সক্রিয় করতে ইমেইল ভেরিফাই করুন।" noindex />
        <div className="bg-card rounded-xl border border-border p-4 shadow-card text-center space-y-3">
          <h1 className="text-xl font-display font-bold text-foreground">ইমেইল চেক করুন 📧</h1>
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{email}</span> ঠিকানায় একটি ভেরিফিকেশন লিংক পাঠানো হয়েছে। লিংকে ক্লিক করে অ্যাকাউন্ট সক্রিয় করুন, এরপর লগইন করুন।
          </p>
          <button
            onClick={() => {
              setPendingVerification(false);
              setIsSignUp(false);
            }}
            className="text-primary hover:underline text-sm font-medium"
          >
            লগইন পেজে ফিরে যান
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="container py-4 sm:py-6 max-w-md mx-auto">
      <SEO
        title={isSignUp ? "রেজিস্ট্রেশন | Mega Multi Shop" : "লগইন | Mega Multi Shop"}
        description={isSignUp ? "Mega Multi Shop-এ ফ্রি অ্যাকাউন্ট খুলুন এবং অর্ডার ট্র্যাক করুন।" : "Mega Multi Shop অ্যাকাউন্টে লগইন করুন।"}
        noindex
      />
      <BackButton />
      <div className="bg-card rounded-xl border border-border p-4 sm:p-4 shadow-card">
        <h1 className="text-2xl font-display font-bold text-foreground text-center mb-2">
          {isSignUp ? "অ্যাকাউন্ট তৈরি করুন" : "আবার স্বাগতম"}
        </h1>
        <p className="text-sm text-muted-foreground text-center mb-3">
          {isSignUp ? "আজই Mega Multi Shop-এ যোগ দিন" : "আপনার অ্যাকাউন্টে সাইন ইন করুন"}
        </p>

        <GoogleButton onClick={handleGoogle} disabled={googleLoading || loading} />

        <div className="flex items-center gap-3 my-3">
          <span className="h-px flex-1 bg-border" />
          <span className="text-xs text-muted-foreground">অথবা ইমেইল দিয়ে</span>
          <span className="h-px flex-1 bg-border" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSignUp && (
            <>
              <div className="flex items-center gap-3">
                <div className="relative">
                  {avatar ? (
                    <img src={avatar} alt="প্রোফাইল ছবি প্রিভিউ" className="w-14 h-14 rounded-full object-cover border border-border" />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center border border-border">
                      <Camera className="w-5 h-5 text-muted-foreground" />
                    </div>
                  )}
                  {avatar && (
                    <button
                      type="button"
                      onClick={() => setAvatar(null)}
                      aria-label="ছবি সরান"
                      className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted/50"
                  >
                    প্রোফাইল ছবি (ঐচ্ছিক)
                  </button>
                  <p className="text-[11px] text-muted-foreground mt-1">সর্বোচ্চ ৪০০KB</p>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handlePhoto(e.target.files?.[0])}
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1">পূর্ণ নাম</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={inputClass}
                  placeholder="আপনার নাম"
                  maxLength={100}
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1">মোবাইল নম্বর</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className={inputClass}
                  placeholder={BD_MOBILE_HINT}
                  maxLength={20}
                  required
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">ইমেইল</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
              placeholder="you@example.com"
              required
              maxLength={100}
              autoComplete="email"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">পাসওয়ার্ড</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${inputClass} pr-10`}
                placeholder="পাসওয়ার্ড দিন"
                required
                minLength={6}
                maxLength={100}
                autoComplete={isSignUp ? "new-password" : "current-password"}
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখান"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {isSignUp && password.length > 0 && (
              <div className="mt-2">
                <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      strength.score >= 4 ? "bg-success" : strength.score >= 2 ? "bg-warning" : "bg-destructive"
                    }`}
                    style={{ width: `${(strength.score / 4) * 100}%` }}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {strength.label}
                  {strength.problems[0] ? ` — ${strength.problems[0]}` : ""}
                </p>
              </div>
            )}
          </div>

          {isSignUp && (
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">পাসওয়ার্ড নিশ্চিত করুন</label>
              <input
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={inputClass}
                placeholder="আবার পাসওয়ার্ড দিন"
                required
                maxLength={100}
                autoComplete="new-password"
              />
              {confirmPassword && confirmPassword !== password && (
                <p className="text-[11px] text-destructive mt-1">পাসওয়ার্ড দুটি মিলছে না</p>
              )}
            </div>
          )}

          {!isSignUp && (
            <div className="text-right">
              <Link to="/forgot-password" className="text-xs text-primary hover:underline font-medium">
                পাসওয়ার্ড ভুলে গেছেন?
              </Link>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || googleLoading}
            className="w-full flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-gradient-primary text-primary-foreground font-bold text-sm hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? "অপেক্ষা করুন..." : isSignUp ? "সাইন আপ" : "সাইন ইন"}
          </button>
        </form>

        <div className="mt-3 text-center text-sm text-muted-foreground">
          <p>
            {isSignUp ? "আগেই অ্যাকাউন্ট আছে?" : "অ্যাকাউন্ট নেই?"}{" "}
            <button onClick={() => setIsSignUp(!isSignUp)} className="text-primary hover:underline font-medium">
              {isSignUp ? "সাইন ইন" : "সাইন আপ"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
