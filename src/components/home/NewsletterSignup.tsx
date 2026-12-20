import { useState } from "react";
import { Mail } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useReveal } from "@/hooks/useReveal";

/** Newsletter band (2026-12-12 redesign) — same subscribe logic/table. */
export default function NewsletterSignup() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const headingRef = useReveal<HTMLDivElement>();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      toast.error("সঠিক ইমেইল ঠিকানা দিন");
      return;
    }
    setBusy(true);
    // newsletter_subscribers is newer than the generated DB types
    const { error } = await (supabase as any)
      .from("newsletter_subscribers")
      .insert({ email: value });
    setBusy(false);
    if (error && error.code !== "23505") {
      toast.error("দুঃখিত, আবার চেষ্টা করুন");
      return;
    }
    setDone(true);
    toast.success(error ? "আপনি আগেই সাবস্ক্রাইব করেছেন" : "সাবস্ক্রাইব সম্পন্ন হয়েছে!");
  };

  return (
    <section className="bg-[#fff6ec]">
      <div className="container py-12 sm:py-16">
        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-7 [&>*]:min-w-0 md:grid-cols-2 md:gap-10 lg:gap-12">
          <div ref={headingRef} className="text-center lg:text-left">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white text-primary shadow-sm lg:mx-0">
              <Mail className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <h2 className="mt-4 font-display text-[22px] font-extrabold tracking-tight text-foreground sm:text-3xl">
              অফার আর নতুন প্রোডাক্টের খবর সবার আগে পান
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground lg:mx-0">
              আপনার ইমেইল দিন — ডিসকাউন্ট আর নতুন কালেকশনের খবর সরাসরি ইনবক্সে পৌঁছে যাবে। স্প্যাম পাঠাই না।
            </p>
          </div>
          <div>
            {done ? (
              <p className="rounded-full bg-emerald-50 px-5 py-3.5 text-center text-sm font-bold text-emerald-700 ring-1 ring-emerald-100">
                ✓ ধন্যবাদ! আপনি সাবস্ক্রাইব করেছেন।
              </p>
            ) : (
              <form
                onSubmit={submit}
                className="flex w-full max-w-full items-center gap-2 rounded-full bg-white p-1.5 shadow-[0_10px_30px_-12px_hsl(20_20%_10%/0.18)] ring-1 ring-orange-100"
              >
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="আপনার ইমেইল ঠিকানা"
                  className="w-full min-w-0 flex-1 bg-transparent px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                  aria-label="Email address"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="shrink-0 rounded-full bg-primary px-6 py-3 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  {busy ? "..." : "সাবস্ক্রাইব"}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
