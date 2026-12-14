import { useEffect, useState, type ReactNode } from "react";
import AdminSidebar from "./AdminSidebar";
import AdminTopbar from "./AdminTopbar";
import type { AdminTab } from "./adminNav";

const COLLAPSED_KEY = "mms-admin-sidebar-collapsed";

interface AdminLayoutProps {
  activeTab: AdminTab;
  onNavigate: (tab: AdminTab) => void;
  pendingResellerCount: number;
  onLogout: () => void;
  /** Live payment chip; placed under Payments in the sidebar (and in
   *  the top bar while the desktop sidebar is collapsed to icons). */
  paymentStat?: ReactNode;
  children: ReactNode;
}

/**
 * Premium SaaS admin shell: collapsible grouped sidebar on desktop,
 * slide-over drawer + compact top bar on mobile, neutral-50 content.
 */
export default function AdminLayout({
  activeTab,
  onNavigate,
  pendingResellerCount,
  onLogout,
  paymentStat,
  children,
}: AdminLayoutProps) {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0");
    } catch {
      /* storage unavailable — collapse still works for the session */
    }
  }, [collapsed]);

  // Lock body scroll while the mobile drawer is open; close on Escape.
  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  const selectFromDrawer = (tab: AdminTab) => {
    setDrawerOpen(false);
    onNavigate(tab);
  };

  return (
    <div className="mms-admin flex min-h-screen w-full">
      {/* Desktop sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 shadow-[8px_0_32px_-16px_rgba(60,15,5,0.45)] transition-[width] duration-300 ease-[cubic-bezier(0.22,0.61,0.36,1)] lg:block ${
          collapsed ? "w-[72px]" : "w-[260px]"
        }`}
      >
        <AdminSidebar
          activeTab={activeTab}
          onSelect={onNavigate}
          pendingResellerCount={pendingResellerCount}
          onLogout={onLogout}
          collapsed={collapsed}
          onToggleCollapsed={() => setCollapsed((v) => !v)}
          paymentStat={paymentStat}
        />
      </aside>

      {/* Mobile drawer */}
      <div
        className={`fixed inset-0 z-50 lg:hidden ${drawerOpen ? "" : "pointer-events-none"}`}
        aria-hidden={!drawerOpen}
      >
        <div
          onClick={() => setDrawerOpen(false)}
          className={`absolute inset-0 bg-neutral-900/50 transition-opacity duration-300 ${
            drawerOpen ? "opacity-100" : "opacity-0"
          }`}
        />
        <aside
          className={`absolute inset-y-0 left-0 w-[284px] max-w-[85vw] shadow-2xl transition-transform duration-300 ease-[cubic-bezier(0.22,0.61,0.36,1)] ${
            drawerOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <AdminSidebar
            activeTab={activeTab}
            onSelect={selectFromDrawer}
            pendingResellerCount={pendingResellerCount}
            onLogout={onLogout}
            onClose={() => setDrawerOpen(false)}
            paymentStat={paymentStat}
          />
        </aside>
      </div>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopbar
          activeTab={activeTab}
          onNavigate={onNavigate}
          onOpenDrawer={() => setDrawerOpen(true)}
          onLogout={onLogout}
          paymentStat={collapsed ? paymentStat : undefined}
        />
        <main className="w-full min-w-0 flex-1 overflow-x-hidden p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
