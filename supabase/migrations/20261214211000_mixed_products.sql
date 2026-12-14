-- Mixed-category product feed for the homepage (owner request
-- 2026-12-14: homepage must show maximum MIXED products from all
-- categories, not one category's products). The জনপ্রিয় rail was
-- effectively all sharees because "popular" ranked by review proxy
-- and sharee was imported last.
--
-- Interleaving: row_number() within each category (newest first),
-- then order by that rank so page 0 is one product from each of the
-- first N categories, page 1 continues the round-robin. Within a
-- rank, categories are ordered by md5(category) — a deterministic
-- shuffle so the first screen mixes womens/mens/kids/home instead of
-- clustering whichever group was imported last. In-stock
-- only. Returns {total, items} with the same light column set the
-- product cards use (LIST_COLUMNS in src/hooks/useProducts.ts) —
-- never base_price or description.
create or replace function public.mixed_products(
  p_page integer default 0,
  p_page_size integer default 24
)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with ranked as (
    select
      p.*,
      row_number() over (
        partition by p.category
        order by p.created_at desc, p.id asc
      ) as rn,
      count(*) over () as total_count
    from public.products p
    where p.stock > 0
  ),
  page_rows as (
    select *
    from ranked
    order by rn asc, md5(category) asc, created_at desc, id asc
    limit greatest(1, least(coalesce(p_page_size, 24), 100))
    offset greatest(0, coalesce(p_page, 0)) * greatest(1, least(coalesce(p_page_size, 24), 100))
  )
  select jsonb_build_object(
    'total', (select count(*) from public.products where stock > 0),
    'items', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', id,
            'name', name,
            'slug', slug,
            'price', price,
            'discount_price', discount_price,
            'stock', stock,
            'category', category,
            'images', images,
            'rating', rating,
            'review_count', review_count,
            'sizes', sizes,
            'brand', brand,
            'brand_id', brand_id,
            'shop_name', shop_name,
            'reseller_id', reseller_id,
            'created_at', created_at,
            'product_type', product_type,
            'source_platform', source_platform,
            'source_url', source_url,
            'affiliate_url', affiliate_url,
            'button_text', button_text,
            'tags', tags,
            'price_tiers', price_tiers
          )
          order by rn asc, md5(category) asc, created_at desc, id asc
        )
        from page_rows
      ),
      '[]'::jsonb
    )
  );
$$;

grant execute on function public.mixed_products(integer, integer) to anon, authenticated;

notify pgrst, 'reload schema';
