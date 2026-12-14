import { useEffect, useState } from "react";
import { RefreshCw, X } from "lucide-react";

/**
 * Long-open tabs keep running the build they loaded with — the owner once
 * saw a days-old homepage while the new one was live. Poll /version.json
 * (written at build time by scripts/prerender.mjs, bypassed by the SW)
 * and, when the deployed main asset differs from the one this tab loaded,
 * offer a one-tap refresh. Never force-reloads: a customer mid-checkout
 * chooses when.
 */
function currentAsset(): string | null {
  const script = document.querySelector<HTMLScriptElement>(
    'script[src*="/assets/index-"]'
  );
  const match = script?.src.match(/(index-[A-Za-z0-9_-]+\.js)/);
  return match ? match[1] : null;
}

export default function UpdateBanner() {
  const [updateReady, setUpdateReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    const mine = currentAsset();
    if (!mine) return;
    let stopped = false;

    const check = async () => {
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { asset?: string };
        if (!stopped && data.asset && data.asset !== mine) {
          setUpdateReady(true);
          // Pull the new service worker in too, so the reload is clean.
          navigator.serviceWorker
            ?.getRegistration()
            .then((reg) => reg?.update())
            .catch(() => {});
        }
      } catch {
        /* offline or blocked — try again next tick */
      }
    };

    const first = window.setTimeout(check, 15000);
    const interval = window.setInterval(check, 5 * 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearTimeout(first);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  if (!updateReady || dismissed) return null;

  return (
    <div className="fixed inset-x-3 bottom-16 z-[90] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-stone-900 px-4 py-3 text-white shadow-2xl lg:bottom-6">
      <span className="text-xl" aria-hidden>
        🎉
      </span>
      <p className="min-w-0 flex-1 text-sm font-medium leading-snug">
        ওয়েবসাইটের নতুন ভার্সন এসেছে!
      </p>
      <button
        onClick={() => window.location.reload()}
        className="flex shrink-0 items-center gap-1.5 rounded-full bg-[#ff5722] px-3.5 py-2 text-sm font-bold text-white transition hover:bg-[#f4511e]"
      >
        <RefreshCw className="h-4 w-4" />
        রিফ্রেশ করুন
      </button>
      <button
        onClick={() => setDismissed(true)}
        aria-label="বন্ধ করুন"
        className="shrink-0 rounded-full p-1 text-white/70 transition hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
