// Single source of truth for marketing product-count claims.
// The real catalogue stood at 9,303 products on 2026-12-16; claims use the
// conservative floor below so every surface (hero, marquee, chips) agrees
// and never overstates. Surfaces that load the live catalogue (e.g.
// CategoryGrid) show the exact live count, which is always >= this floor.
export const PRODUCT_COUNT_FLOOR = 9300;
export const PRODUCT_COUNT_LABEL = "৯,৩০০+";
