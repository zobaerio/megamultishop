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
    <div className="flex h-full min-h-0 flex-col bg-white">
      {/* Brand */}
      <div
        className={`flex h-16 shrink-0 items-center gap-3 border-b border-neutral-100 ${
          collapsed ? "justify-center px-2" : "px-5"
        }`}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF4B12] text-white shadow-sm">
          <Store className="h-5 w-5" />
        </span>
        {!collapsed && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-bold leading-tight text-neutral-900">
              MegaMultiShop
            </span>
            <span className="block text-[11px] font-medium uppercase tracking-wider text-neutral-400">
              Admin Panel
            </span>
          </span>
        )}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900"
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
              <div className="mx-auto mb-2 h-px w-8 bg-neutral-100" aria-hidden />
            ) : (
              <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-400">
                {group.label}
              </p>
            )}
            <ul className="space-y-0.5">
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
                      className={`relative flex w-full items-center rounded-xl text-sm font-medium transition-colors ${
                        collapsed
                          ? "h-11 justify-center px-0"
                          : "gap-3 px-3 py-2.5 text-left"
                      } ${
                        active
                          ? "bg-[#FF4B12] text-white shadow-sm"
                          : "text-neutral-600 hover:bg-orange-50 hover:text-neutral-900"
                      }`}
                    >
                      <item.icon
                        className={`h-5 w-5 shrink-0 ${
                          active ? "text-white" : "text-neutral-400"
                        }`}
                      />
                      {!collapsed && (
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      )}
                      {badge > 0 &&
                        (collapsed ? (
                          <span
                            aria-label={`${badge}টি রিসেলার আবেদন অপেক্ষমাণ`}
                            className="absolute right-1 top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F32D45] px-1 text-[11px] font-bold leading-none text-white ring-2 ring-white"
                          >
                            {badge}
                          </span>
                        ) : (
                          <span
                            aria-label={`${badge}টি রিসেলার আবেদন অপেক্ষমাণ`}
                            className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold leading-none ${
                              active
                                ? "bg-white text-[#F32D45]"
                                : "bg-[#F32D45] text-white"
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
        className={`shrink-0 space-y-0.5 border-t border-neutral-100 py-3 ${
          collapsed ? "px-2" : "px-3"
        }`}
      >
        <Link
          to="/"
          title={collapsed ? "View Storefront" : undefined}
          className={`flex items-center rounded-xl text-sm font-medium text-neutral-600 transition-colors hover:bg-orange-50 hover:text-neutral-900 ${
            collapsed ? "h-11 justify-center" : "gap-3 px-3 py-2.5"
          }`}
        >
          <ExternalLink className="h-5 w-5 shrink-0 text-neutral-400" />
          {!collapsed && <span>View Storefront</span>}
        </Link>
        <button
          type="button"
          onClick={onLogout}
          title={collapsed ? "Logout" : undefined}
          className={`flex w-full items-center rounded-xl text-sm font-medium text-neutral-600 transition-colors hover:bg-red-50 hover:text-[#F32D45] ${
            collapsed ? "h-11 justify-center" : "gap-3 px-3 py-2.5 text-left"
          }`}
        >
          <LogOut className="h-5 w-5 shrink-0 text-neutral-400" />
          {!collapsed && <span>Logout</span>}
        </button>
        {onToggleCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={`flex w-full items-center rounded-xl text-sm font-medium text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 ${
              collapsed ? "h-11 justify-center" : "gap-3 px-3 py-2.5 text-left"
            }`}
          >
            {collapsed ? (
              <ChevronsRight className="h-5 w-5 shrink-0" />
            ) : (
              <>
                <ChevronsLeft className="h-5 w-5 shrink-0" />
                <span>Collapse</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
