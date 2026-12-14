import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ExternalLink, LogOut, Menu, Search, Settings, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import GlobalSearch from "./GlobalSearch";
import NotificationCenter from "./NotificationCenter";
import { ADMIN_TAB_GROUPS, ADMIN_TAB_LABELS, type AdminTab } from "./adminNav";

interface AdminTopbarProps {
  activeTab: AdminTab;
  onNavigate: (tab: AdminTab) => void;
  onOpenDrawer: () => void;
  onLogout: () => void;
  /** Live payment chip — shown in the top bar on large screens. */
  paymentStat?: ReactNode;
}

export default function AdminTopbar({
  activeTab,
  onNavigate,
  onOpenDrawer,
  onLogout,
  paymentStat,
}: AdminTopbarProps) {
  const { user, profile } = useAuth();
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  const displayName =
    profile?.full_name ||
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email ||
    "Admin";
  const email = user?.email || "";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "A";

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const avatar = profile?.avatar_url ? (
    <img
      src={profile.avatar_url}
      alt=""
      className="h-10 w-10 shrink-0 rounded-xl object-cover"
    />
  ) : (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF4B12] text-sm font-bold text-white">
      {initials}
    </span>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/95 backdrop-blur">
      <div className="flex h-16 items-center gap-2 px-3 sm:gap-3 sm:px-5 lg:px-6">
        {/* Mobile: hamburger */}
        <button
          type="button"
          onClick={onOpenDrawer}
          aria-label="Open navigation"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-700 shadow-sm transition-colors hover:text-neutral-900 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Page title */}
        <div className="min-w-0 shrink">
          <h1 className="truncate text-base font-bold leading-tight text-neutral-900 sm:text-lg">
            {ADMIN_TAB_LABELS[activeTab]}
          </h1>
          <p className="hidden truncate text-[11px] font-medium uppercase tracking-wider text-neutral-400 sm:block">
            {ADMIN_TAB_GROUPS[activeTab]} · MegaMultiShop
          </p>
        </div>

        {/* Desktop search */}
        <div className="mx-auto hidden w-full min-w-0 max-w-md flex-1 px-2 md:block xl:max-w-lg">
          <GlobalSearch onNavigate={onNavigate} />
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3 md:ml-0">
          {/* Mobile search toggle */}
          <button
            type="button"
            aria-label={mobileSearchOpen ? "Close search" : "Open search"}
            aria-expanded={mobileSearchOpen}
            onClick={() => setMobileSearchOpen((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-600 shadow-sm transition-colors hover:text-neutral-900 md:hidden"
          >
            {mobileSearchOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
          </button>

          {paymentStat && <div className="hidden shrink-0 lg:block">{paymentStat}</div>}

          <NotificationCenter userId={user?.id} onNavigate={onNavigate} />

          {/* Profile dropdown */}
          <div ref={profileRef} className="relative shrink-0">
            <button
              type="button"
              aria-label="Admin profile menu"
              aria-expanded={profileOpen}
              onClick={() => setProfileOpen((v) => !v)}
              className="flex items-center gap-2.5 rounded-xl border border-neutral-200 bg-white p-1 pr-1 shadow-sm transition-colors hover:border-orange-200 sm:pr-2.5"
            >
              {avatar}
              <span className="hidden min-w-0 text-left lg:block">
                <span className="block max-w-[10rem] truncate text-sm font-semibold leading-tight text-neutral-900">
                  {displayName}
                </span>
                <span className="block max-w-[10rem] truncate text-[11px] leading-tight text-neutral-500">
                  {email}
                </span>
              </span>
              <ChevronDown className="hidden h-4 w-4 shrink-0 text-neutral-400 sm:block" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 top-full z-50 mt-2 w-[min(16rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-lg">
                <div className="border-b border-neutral-100 px-4 py-3">
                  <p className="truncate text-sm font-bold text-neutral-900">{displayName}</p>
                  {email && <p className="truncate text-xs text-neutral-500">{email}</p>}
                  <span className="mt-1.5 inline-block rounded-full bg-[#FF4B12]/10 px-2 py-0.5 text-[11px] font-bold text-[#FF4B12]">
                    Administrator
                  </span>
                </div>
                <Link
                  to="/"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-orange-50"
                >
                  <ExternalLink className="h-4 w-4 text-neutral-400" /> View Storefront
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onNavigate("settings");
                  }}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium text-neutral-700 transition-colors hover:bg-orange-50"
                >
                  <Settings className="h-4 w-4 text-neutral-400" /> Admin Settings
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onLogout();
                  }}
                  className="flex w-full items-center gap-3 border-t border-neutral-100 px-4 py-2.5 text-left text-sm font-medium text-[#F32D45] transition-colors hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4" /> Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile expanding search */}
      {mobileSearchOpen && (
        <div className="border-t border-neutral-100 px-3 py-2.5 md:hidden">
          <GlobalSearch
            autoFocus
            onNavigate={(tab) => {
              setMobileSearchOpen(false);
              onNavigate(tab);
            }}
          />
        </div>
      )}
    </header>
  );
}
