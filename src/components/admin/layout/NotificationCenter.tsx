import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, BellOff, CheckCheck, Loader2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { tabForLink, type AdminTab } from "./adminNav";

interface AdminNotification {
  id: string;
  title: string;
  message: string | null;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

/**
 * Bell + unread badge backed by the real `notifications` table for the
 * signed-in admin. Dropdown lists the latest 10; clicking one marks it
 * read and jumps to the matching admin tab when its link maps to one.
 */
export default function NotificationCenter({
  userId,
  onNavigate,
}: {
  userId: string | undefined;
  onNavigate: (tab: AdminTab) => void;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<AdminNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    const [{ data }, { count }] = await Promise.all([
      supabase
        .from("notifications")
        .select("id, title, message, link, is_read, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("is_read", false),
    ]);
    setItems((data as AdminNotification[]) ?? []);
    setUnread(count ?? 0);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  // Live badge: refresh when a notification for this admin changes.
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`admin-notifications-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        () => load(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, load]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("touchstart", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("touchstart", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const markAllRead = async () => {
    if (!userId || unread === 0) return;
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", userId)
      .eq("is_read", false)
      .select("id");
    if (!error) {
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnread(0);
    }
    load();
  };

  const openItem = async (n: AdminNotification) => {
    if (!n.is_read) {
      setItems((prev) =>
        prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)),
      );
      setUnread((c) => Math.max(0, c - 1));
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", n.id);
    }
    const tab = tabForLink(n.link);
    if (tab) {
      setOpen(false);
      onNavigate(tab);
    }
  };

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-label={
          unread > 0 ? `Notifications, ${unread} unread` : "Notifications"
        }
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v);
          if (!open) load();
        }}
        className="relative flex h-10 w-10 items-center justify-center rounded-2xl border border-orange-100 bg-white text-neutral-600 shadow-md shadow-orange-900/5 transition-all hover:border-orange-300 hover:text-[#FF4B12] hover:shadow-lg hover:shadow-orange-500/15"
      >
        <Bell className="h-5 w-5" strokeWidth={2.2} />
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-r from-[#FF4B12] to-[#F32D45] px-1 text-[11px] font-bold leading-none text-white shadow-md shadow-[#F32D45]/50 ring-2 ring-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-2 top-[4.25rem] z-50 overflow-hidden rounded-2xl border border-orange-100 bg-white shadow-2xl shadow-orange-900/20 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[min(22rem,calc(100vw-2rem))]">
          <div className="flex items-center gap-2 border-b border-neutral-100 px-4 py-3">
            <p className="flex-1 text-sm font-bold text-neutral-900">
              Notifications
              {unread > 0 && (
                <span className="ml-2 rounded-full bg-[#F32D45]/10 px-2 py-0.5 text-[11px] font-bold text-[#F32D45]">
                  {unread} unread
                </span>
              )}
            </p>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#FF4B12] transition-colors hover:bg-orange-50"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
            <button
              type="button"
              aria-label="Close notifications"
              onClick={() => setOpen(false)}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-orange-50 hover:text-neutral-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-[60vh] overflow-y-auto">
            {loading && items.length === 0 ? (
              <p className="flex items-center gap-2 px-4 py-6 text-sm text-neutral-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading…
              </p>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <BellOff className="mx-auto mb-2 h-6 w-6 text-neutral-300" />
                <p className="text-sm text-neutral-500">No notifications yet.</p>
              </div>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => openItem(n)}
                  className={`flex w-full items-start gap-3 border-b border-neutral-50 px-4 py-3 text-left transition-colors hover:bg-orange-50 ${
                    n.is_read ? "" : "bg-orange-50/60"
                  }`}
                >
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                      n.is_read ? "bg-neutral-200" : "bg-[#FF4B12]"
                    }`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-neutral-900">
                      {n.title}
                    </span>
                    {n.message && (
                      <span className="mt-0.5 line-clamp-2 block text-xs text-neutral-500">
                        {n.message}
                      </span>
                    )}
                    <span className="mt-1 block text-[11px] text-neutral-400">
                      {new Date(n.created_at).toLocaleString("en-GB")}
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onNavigate("notifications");
            }}
            className="w-full border-t border-neutral-100 px-4 py-3 text-center text-sm font-semibold text-[#FF4B12] transition-colors hover:bg-orange-50"
          >
            View all notifications
          </button>
        </div>
      )}
    </div>
  );
}
