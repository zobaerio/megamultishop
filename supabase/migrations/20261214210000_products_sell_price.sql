-- Shop server-side pagination support (2026-12-14).
--
-- Products.tsx used to download the whole 9,521-product catalogue
-- (useAllProducts: 10 PostgREST pages, ~960 KB) before category tiles
-- or the grid could render — owner screenshot: Electronics page stuck
-- on "প্রোডাক্ট লোড হচ্ছে..." with every subcategory tile showing
-- "শীঘই আসছে" and no photos. The grid now queries one page at a time
-- server-side; these generated columns let PostgREST filter/sort by
-- the same sell price and discount % the client used to compute:
--   sell price  = discount_price ?? price
--   discount %  = (price - discount_price) / price * 100 (0 when none)
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS sell_price numeric
    GENERATED ALWAYS AS (coalesce(discount_price, price)) STORED,
  ADD COLUMN IF NOT EXISTS discount_pct numeric
    GENERATED ALWAYS AS (
      CASE
        WHEN price > 0 AND discount_price IS NOT NULL AND discount_price < price
        THEN (price - discount_price) * 100.0 / price
        ELSE 0
      END
    ) STORED;

-- Price sort/filter and biggest-discount sort/filter.
CREATE INDEX IF NOT EXISTS idx_products_sell_price
  ON public.products (sell_price, id);
CREATE INDEX IF NOT EXISTS idx_products_discount_pct
  ON public.products (discount_pct DESC, id);
-- Size filter (sizes && ARRAY[...]).
CREATE INDEX IF NOT EXISTS idx_products_sizes_gin
  ON public.products USING gin (sizes);
-- Already present from earlier work (kept here for reproducibility):
--   idx_products_category_created (category, created_at DESC, id)
--   idx_products_created_id (created_at DESC, id)
--   idx_products_popular (review_count DESC, rating DESC, created_at DESC, id) WHERE stock > 0
--   idx_products_name_trgm gin (name gin_trgm_ops) — pg_trgm already installed
--   products_tags_gin_idx gin (tags), products_brand_id_idx (brand_id)

-- Filter-panel facets for a category scope (sizes present, price
-- bounds, brand ids present) — one tiny call instead of deriving them
-- from the full catalogue client-side. _slugs null/empty = whole shop.
CREATE OR REPLACE FUNCTION public.shop_facets(_slugs text[] DEFAULT NULL)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH scope AS (
    SELECT * FROM public.products
    WHERE _slugs IS NULL OR cardinality(_slugs) = 0 OR category = ANY (_slugs)
  )
  SELECT jsonb_build_object(
    'sizes', coalesce(
      (SELECT jsonb_agg(DISTINCT s) FROM scope, unnest(sizes) AS s WHERE s <> ''),
      '[]'::jsonb
    ),
    'min_price', (SELECT min(sell_price) FROM scope),
    'max_price', (SELECT max(sell_price) FROM scope),
    'brand_ids', coalesce(
      (SELECT jsonb_agg(DISTINCT brand_id) FROM scope WHERE brand_id IS NOT NULL),
      '[]'::jsonb
    )
  );
$$;

GRANT EXECUTE ON FUNCTION public.shop_facets(text[]) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
