import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronsLeft, ChevronsRight, ExternalLink, LogOut, Store, X } from "lucide-react";
import { ADMIN_NAV_GROUPS, type AdminTab } from "./adminNav";

interface AdminSidebarProps {
  activeTab: AdminTab;
  onSelect: (tab: AdminTab) => void;
  pendingResellerCount: number;
  onLogout: () => void;
  /** Desktop icon-rail mode (72px). Always false in the mobile drawer. */
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  /** Mobile drawer mode: shows a close button instead of the collapse toggle. */
  onClose?: () => void;
  /** Live payment chip, rendered under the Payments item when expanded. */
  paymentStat?: ReactNode;
}

/**
 * Premium dark-gradient sidebar: deep plum/charcoal with warm orange
 * glows, a vibrant gradient icon chip per section, and an orange→red
 * gradient pill for the active item.
 */
export default function AdminSidebar({
  activeTab,
  onSelect,
  pendingResellerCount,
  onLogout,
  collapsed = false,
  onToggleCollapsed,
  onClose,
  paymentStat,
}: AdminSidebarProps) {
  return (
    <div className="mms-admin-sidebar flex h-full min-h-0 flex-col text-white">
      {/* Brand */}
      <div
        className={`flex h-16 shrink-0 items-center gap-3 border-b border-white/10 ${
          collapsed ? "justify-center px-2" : "px-5"
        }`}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FF7A2F] via-[#FF4B12] to-[#F32D45] text-white shadow-lg shadow-[#FF4B12]/40 ring-1 ring-white/25">
          <Store className="h-5 w-5" strokeWidth={2.2} />
        </span>
        {!collapsed && (
          <span className="min-w-0 flex-1">
            <span className="block truncate bg-gradient-to-r from-white via-orange-100 to-orange-300 bg-clip-text text-[15px] font-extrabold leading-tight tracking-tight text-transparent">
              MegaMultiShop
            </span>
            <span className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-orange-200/70">
              Admin Panel
            </span>
          </span>
        )}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Grouped nav */}
      <nav
        aria-label="Admin"
        className={`min-h-0 flex-1 overflow-y-auto overflow-x-hidden py-4 ${
          collapsed ? "px-2" : "px-3"
        }`}
      >
        {ADMIN_NAV_GROUPS.map((group) => (
          <div key={group.label} className="mb-5 last:mb-1">
            {collapsed ? (
              <div className="mx-auto mb-2 h-px w-8 bg-white/15" aria-hidden />
            ) : (
              <p className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-orange-200/50">
                {group.label}
              </p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const active = activeTab === item.id;
                const badge =
                  item.id === "resellers" && pendingResellerCount > 0
                    ? pendingResellerCount
                    : 0;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(item.id)}
                      aria-current={active ? "page" : undefined}
                      title={
                        collapsed
                          ? badge > 0
                            ? `${item.label} (${badge} pending)`
                            : item.label
                          : undefined
                      }
                      className={`relative flex w-full items-center rounded-2xl text-sm font-medium transition-all duration-200 ${
                        collapsed
                          ? "h-11 justify-center px-0"
                          : "gap-3 px-2.5 py-2 text-left"
                      } ${
                        active
                          ? "bg-gradient-to-r from-[#FF6A2B] via-[#FF4B12] to-[#F32D45] font-semibold text-white shadow-lg shadow-[#FF4B12]/35"
                          : "text-white/75 hover:translate-x-0.5 hover:bg-white/[0.08] hover:text-white"
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${item.chip} text-white shadow-md ring-1 ${
                          active ? "shadow-black/25 ring-white/40" : "shadow-black/30 ring-white/15"
                        }`}
                      >
                        <item.icon className="h-[18px] w-[18px]" strokeWidth={2.2} />
                      </span>
                      {!collapsed && (
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      )}
                      {badge > 0 &&
                        (collapsed ? (
                          <span
                            aria-label={`${badge}টি রিসেলার আবেদন অপেক্ষমাণ`}
                            className="absolute right-0.5 top-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F32D45] px-1 text-[11px] font-bold leading-none text-white shadow-md shadow-[#F32D45]/50 ring-2 ring-[#241016]"
                          >
                            {badge}
                          </span>
                        ) : (
                          <span
                            aria-label={`${badge}টি রিসেলার আবেদন অপেক্ষমাণ`}
                            className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold leading-none ${
                              active
                                ? "bg-white text-[#F32D45] shadow-sm"
                                : "bg-gradient-to-r from-[#F32D45] to-rose-500 text-white shadow-md shadow-[#F32D45]/40"
                            }`}
                          >
                            {badge}
                          </span>
                        ))}
                    </button>
                    {item.id === "payments" && !collapsed && paymentStat && (
                      <div className="px-1 pb-1 pt-1.5">{paymentStat}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div
        className={`shrink-0 space-y-1 border-t border-white/10 py-3 ${
          collapsed ? "px-2" : "px-3"
        }`}
      >
        <Link
          to="/"
          title={collapsed ? "View Storefront" : undefined}
          className={`flex items-center rounded-2xl text-sm font-medium text-white/75 transition-all duration-200 hover:bg-white/[0.08] hover:text-white ${
            collapsed ? "h-11 justify-center" : "gap-3 px-2.5 py-2"
          }`}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-black/30 ring-1 ring-white/15">
            <ExternalLink className="h-[18px] w-[18px]" strokeWidth={2.2} />
          </span>
          {!collapsed && <span>View Storefront</span>}
        </Link>
        <button
          type="button"
          onClick={onLogout}
          title={collapsed ? "Logout" : undefined}
          className={`flex w-full items-center rounded-2xl text-sm font-medium text-white/75 transition-all duration-200 hover:bg-[#F32D45]/15 hover:text-rose-200 ${
            collapsed ? "h-11 justify-center" : "gap-3 px-2.5 py-2 text-left"
          }`}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-md shadow-black/30 ring-1 ring-white/15">
            <LogOut className="h-[18px] w-[18px]" strokeWidth={2.2} />
          </span>
          {!collapsed && <span>Logout</span>}
        </button>
        {onToggleCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={`flex w-full items-center rounded-2xl text-sm font-medium text-white/60 transition-all duration-200 hover:bg-white/[0.08] hover:text-white ${
              collapsed ? "h-11 justify-center" : "gap-3 px-2.5 py-2 text-left"
            }`}
          >
            {collapsed ? (
              <ChevronsRight className="h-5 w-5 shrink-0" />
            ) : (
              <>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white/80 ring-1 ring-white/15">
                  <ChevronsLeft className="h-[18px] w-[18px]" strokeWidth={2.2} />
                </span>
                <span>Collapse</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
