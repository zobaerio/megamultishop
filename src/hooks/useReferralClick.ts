import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { captureAffiliateRef } from "@/lib/affiliate";

/**
 * Fire-and-forget reseller click logging (Unit B, 2026-12-14).
 *
 * DB contract (Unit A): RPC log_reseller_click(p_ref, p_product, p_source)
 * writing into reseller_clicks. p_ref is the reseller username (storefront
 * links) or the legacy referral code (user-id prefix) — the RPC resolves
 * either. p_product is the product slug from a product-page landing, or the
 * product id from a storefront card click; the RPC is expected to accept
 * both. Failures are swallowed: click logging must never break shopping,
 * and the RPC may not be live until Unit A's migration lands.
 */
export function logResellerClick(
  ref: string | null | undefined,
  product: string | null | undefined,
  source: string,
) {
  if (!ref) return;
  try {
    void (async () => {
      // RPC p_product is a uuid; product-page landings only know the slug.
      let productId: string | null = null;
      if (product) {
        if (/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(product)) productId = product;
        else {
          const { data } = await (supabase as any)
            .from("products").select("id").eq("slug", product).maybeSingle();
          productId = data?.id ?? null;
        }
      }
      await (supabase as any).rpc("log_reseller_click", {
        p_ref: ref, p_product: productId, p_source: source,
      });
    })()
      .then(
        () => {},
        () => {},
      );
  } catch {
    /* never throw into the UI */
  }
}

/**
 * On a product-page landing with ?ref= present, log one click per
 * session + product (sessionStorage guard). Wired once in App.tsx so
 * ProductDetail itself stays untouched.
 */
export function useReferralClick() {
  const { pathname, search } = useLocation();

  useEffect(() => {
    const ref = new URLSearchParams(search).get("ref");
    if (!ref) return;
    // Persist attribution for checkout + reseller application (join bonus).
    captureAffiliateRef(ref); // last click wins, 30-day window
    const match = pathname.match(/^\/(?:product|products)\/([^/]+)/);
    if (!match) return;
    const slug = decodeURIComponent(match[1]);
    const key = `mms_refclick:${ref}:${slug}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* storage unavailable — still log once for this mount */
    }
    logResellerClick(ref, slug, "product");
  }, [pathname, search]);
}
