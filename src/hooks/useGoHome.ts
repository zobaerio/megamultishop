import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { rotateHomepageSeed } from "@/hooks/useProducts";

/**
 * Home button behaviour (owner request 2026-12-15): clicking Home
 * goes to the homepage AND refreshes it. Soft refresh — homepage
 * queries are reset so hero/categories/rails/mixed feed re-fetch
 * from the server (skeletons flash briefly = visible refresh),
 * scroll returns to top, session/cart stay untouched.
 */
export function useGoHome() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return useCallback(
    (e?: React.MouseEvent) => {
      // Let modified clicks (new tab etc.) behave normally.
      if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)) return;
      e?.preventDefault();

      // Drop the SWR localStorage snapshot so a fresh mount cannot
      // resurrect stale homepage data as initialData.
      try {
        localStorage.removeItem("mms_homepage_cache_v1");
      } catch {
        // storage unavailable — query reset below still refreshes
      }
      // Fresh rotation seed: the refreshed homepage shows a new
      // product selection, not the same one again.
      rotateHomepageSeed();
      void queryClient.resetQueries({ queryKey: ["homepage-data"] });
      void queryClient.resetQueries({ queryKey: ["mixed-products"] });

      if (location.pathname !== "/") {
        navigate("/");
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [location.pathname, navigate, queryClient]
  );
}
