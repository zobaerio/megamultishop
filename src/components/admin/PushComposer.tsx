import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { BellRing, Send } from "lucide-react";
import { fetchPushSubscriberCount } from "@/lib/push";

/**
 * Step 15 — Admin → Marketing: Web Push composer.
 *
 * Sends through the send-push edge function (admin-only there: the
 * caller's JWT + admin role are verified inside the function, and the
 * VAPID private key never leaves the server). The subscriber count is
 * the REAL push_subscriptions row count — while the migration has not
 * landed the count reads as unavailable and the section explains why.
 * If the owner has not set the WEB_PUSH_VAPID_PRIVATE_KEY secret yet,
 * the function returns a clear "not configured" error which is
 * surfaced here verbatim instead of failing silently.
 */

const input =
  "px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm w-full";

export default function PushComposer() {
  const [count, setCount] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/");
  const [audience, setAudience] = useState<"all" | "user">("all");
  const [targetUserId, setTargetUserId] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<string>("");

  const loadCount = useCallback(async () => {
    setCount(await fetchPushSubscriberCount());
  }, []);

  useEffect(() => {
    loadCount();
  }, [loadCount]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return toast.error("নোটিফিকেশনের শিরোনাম দিন");
    if (!body.trim()) return toast.error("নোটিফিকেশনের বার্তা লিখুন");
    if (audience === "user" && !targetUserId.trim()) {
      return toast.error("গ্রাহকের User ID দিন");
    }
    setSending(true);
    setResult("");
    const payload = {
      title: title.trim().slice(0, 100),
      body: body.trim().slice(0, 300),
      url: url.trim() || "/",
      audience:
        audience === "all" ? "all" : { userId: targetUserId.trim() },
    };
    const { data, error } = await supabase.functions.invoke("send-push", {
      body: payload,
    });
    setSending(false);

    if (error) {
      // FunctionsHttpError carries the function's JSON in context for
      // newer clients; fall back to the generic message.
      let message = (error as any)?.message || "পাঠানো যায়নি";
      try {
        const ctx = await (error as any)?.context?.json?.();
        if (ctx?.error) message = ctx.error;
      } catch {
        /* keep fallback message */
      }
      if (/WEB_PUSH_VAPID_PRIVATE_KEY|not configured/i.test(message)) {
        setResult(
          "⚠️ সার্ভারে VAPID প্রাইভেট কী সেট করা হয়নি — Supabase Edge Function secret হিসেবে WEB_PUSH_VAPID_PRIVATE_KEY সেট না করা পর্যন্ত পুশ পাঠানো যাবে না। (ইন-অ্যাপ নোটিফিকেশন আগের মতোই কাজ করছে।)"
        );
      } else {
        setResult(`⚠️ পাঠানো যায়নি: ${message}`);
      }
      return;
    }

    const r = data as any;
    setResult(
      `পাঠানো হয়েছে: ${r?.sent ?? 0}টি ডিভাইসে পৌঁছেছে` +
        (r?.removed ? `, মেয়াদোত্তীর্ণ ${r.removed}টি সাবস্ক্রিপশন মুছে ফেলা হয়েছে` : "") +
        (r?.failed ? `, ${r.failed}টি ব্যর্থ হয়েছে` : "") +
        ` (মোট চেষ্টা: ${r?.total ?? 0}টি)।`
    );
    toast.success("পুশ নোটিফিকেশন পাঠানো হয়েছে");
    loadCount();
  };

  return (
    <section className="space-y-4">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
        <BellRing className="h-5 w-5 text-primary" /> পুশ নোটিফিকেশন পাঠান
      </h2>
      <form onSubmit={send} className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-xl border border-border bg-card p-4">
        <p className="text-xs text-muted-foreground">
          সাবস্ক্রাইবার:{" "}
          {count === null ? (
            <b>পাওয়া যাচ্ছে না</b>
          ) : (
            <b>{count.toLocaleString("bn-BD")}টি ডিভাইস</b>
          )}{" "}
          — শুধু লগইন করা গ্রাহকরাই My Account থেকে পুশ চালু করতে পারেন, তাই
          সংখ্যাটি আসল সাবস্ক্রিপশন টেবিল থেকেই আসে। পাঠাতে হলে সার্ভারে
          WEB_PUSH_VAPID_PRIVATE_KEY সিক্রেট সেট থাকতে হবে।
        </p>
        <input
          className={input}
          placeholder="শিরোনাম (যেমন: ঈদ অফার শুরু হয়েছে!)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={100}
        />
        <textarea
          className={input}
          placeholder="বার্তা — গ্রাহক নোটিফিকেশনে যা দেখবেন"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={300}
          rows={3}
        />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          <input
            className={input}
            placeholder="লিংক (ক্লিকে যেখানে যাবে, যেমন /products)"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            maxLength={300}
          />
          <select
            className={input}
            value={audience}
            onChange={(e) => setAudience(e.target.value as "all" | "user")}
          >
            <option value="all">সব সাবস্ক্রাইবার</option>
            <option value="user">নির্দিষ্ট একজন গ্রাহক</option>
          </select>
        </div>
        {audience === "user" && (
          <input
            className={input}
            placeholder="গ্রাহকের User ID (UUID)"
            value={targetUserId}
            onChange={(e) => setTargetUserId(e.target.value)}
          />
        )}
        <button
          disabled={sending}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-primary py-2 text-sm font-bold text-primary-foreground disabled:opacity-50"
        >
          <Send className="h-4 w-4" /> {sending ? "পাঠানো হচ্ছে…" : "পুশ পাঠান"}
        </button>
        {result && <p className="text-xs leading-relaxed text-muted-foreground">{result}</p>}
      </form>
    </section>
  );
}
