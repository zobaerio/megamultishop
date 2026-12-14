import { NavLink } from "react-router-dom";
import { Home, LayoutGrid, ShoppingCart, Heart, User } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { useGoHome } from "@/hooks/useGoHome";
import { useIsFetching } from "@tanstack/react-query";
import { cn } from "@/lib/utils";

const items = [
  { to: "/", label: "Home", icon: Home, exact: true },
  { to: "/categories", label: "প্রোডাক্ট", icon: LayoutGrid },
  { to: "/cart", label: "Cart", icon: ShoppingCart, badgeKey: "cart" as const },
  { to: "/wishlist", label: "Wishlist", icon: Heart, authOnly: true },
  { to: "/dashboard", label: "Account", icon: User },
];

export default function BottomNav() {
  const { totalItems } = useCart();
  const { user, isAdmin } = useAuth();
  const goHome = useGoHome();
  const homeRefreshing =
    useIsFetching({ queryKey: ["homepage-data"] }) +
      useIsFetching({ queryKey: ["mixed-products"] }) >
    0;

  return (
    <nav
      className="lg:hidden fixed bottom-0 inset-x-0 z-50 bg-card/95 backdrop-blur border-t border-border shadow-elevated"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="flex">
        {items.map((it) => {
          if (it.authOnly && !user) return null;
          const Icon = it.icon;
          const to = it.to === "/dashboard" ? (!user ? "/login" : isAdmin ? "/admin" : "/dashboard") : it.to;
          return (
            <li key={it.label} className="min-w-0 flex-1">
              <NavLink
                to={to}
                end={it.exact}
                onClick={it.to === "/" ? goHome : undefined}
                className={({ isActive }) =>
                  cn(
                    "flex flex-col items-center justify-center gap-0 py-1.5 text-[11px] font-medium relative transition-colors",
                    isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
                  )
                }
              >
                <div className="relative flex items-center justify-center rounded-full px-3 py-0.5 transition-colors">
                  <Icon
                    className={cn(
                      "w-5 h-5",
                      it.to === "/" && homeRefreshing && "animate-spin [animation-duration:0.9s]"
                    )}
                  />
                  {it.badgeKey === "cart" && totalItems > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-secondary text-secondary-foreground text-[10px] flex items-center justify-center font-bold">
                      {totalItems}
                    </span>
                  )}
                </div>
                <span className="leading-none">{it.label}</span>
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
