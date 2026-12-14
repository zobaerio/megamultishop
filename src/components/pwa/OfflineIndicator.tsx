import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

/**
 * Step 15 — offline indicator. Renders only while the browser reports
 * offline (and on the offline→online transition it unmounts itself).
 */
export default function OfflineIndicator() {
  const [offline, setOffline] = useState<boolean>(
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );

  useEffect(() => {
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    setOffline(!navigator.onLine);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-3 z-[70] flex items-center justify-center gap-2 rounded-full bg-foreground px-4 py-2 text-center text-xs font-semibold text-background shadow-elevated lg:inset-x-auto lg:right-4"
      style={{ bottom: "calc(env(safe-area-inset-bottom) + 60px)" }}
    >
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>আপনি অফলাইনে আছেন — কিছু তথ্য পুরনো হতে পারে</span>
    </div>
  );
}
