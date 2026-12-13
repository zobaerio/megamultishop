-- Homepage data in one small RPC.
--
-- The homepage previously downloaded the full 9,521-product catalogue
-- (10 PostgREST pages) just to render the hero photos, category counts,
-- two curated rails and the winter promo. This function returns only
-- what those sections need. It is SECURITY INVOKER: products already
-- has a public SELECT policy ("Products are publicly readable"), so
-- anon/authenticated see exactly what the REST API already exposes --
-- and only the list-view columns, never base_price or description.

create or replace function public.homepage_data()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
with
category_counts as (
  select category, count(*)::integer as product_count
  from public.products
  group by category
),
-- First 3 distinct first-images per category, newest product first --
-- the same candidates CategoryGrid used to pick from the full list.
category_image_candidates as (
  select distinct on (category, images[1])
    category,
    images[1] as image,
    created_at,
    id
  from public.products
  where images is not null
    and cardinality(images) > 0
    and images[1] is not null
    and images[1] <> ''
  order by category, images[1], created_at desc, id asc
),
category_images as (
  select category, jsonb_agg(image order by created_at desc, id asc) as images
  from (
    select
      category,
      image,
      created_at,
      id,
      row_number() over (
        partition by category
        order by created_at desc, id asc
      ) as rn
    from category_image_candidates
  ) ranked
  where rn <= 3
  group by category
),
categories as (
  select coalesce(
    jsonb_object_agg(
      cc.category,
      jsonb_build_object(
        'count', cc.product_count,
        'images', coalesce(ci.images, '[]'::jsonb)
      )
    ),
    '{}'::jsonb
  ) as value
  from category_counts cc
  left join category_images ci on ci.category = cc.category
),
-- Hero composition groups (src/components/home/HeroBanner.tsx):
-- first in-stock photos per group, up to 3 candidates each so the
-- client keeps its dead-image fallback.
hero_groups(group_slug, slugs) as (
  values
    ('womens-clothing', array[
      'womens-clothing','readymade-three-piece','unstitched-three-piece',
      'gown-kurti','lehenga-party','western-dress','tshirt-skirt',
      'inner-nighty','sharee','handprint-sharee','indian-sharee',
      'tater-sharee','borka','hijab-niqab','sunnati-dress'
    ]),
    ('gents-winter', array[
      'gents-winter','solid-hoodie','contrast-hoodie','padding-jacket-gents',
      'varsity-jacket-gents','vest-jacket','gents-sweatshirt','gents-sweater',
      'full-sleeve-tshirt-gents','denim-shirt','denim-jacket-gents',
      'gents-shacket','hoodie-set-gents','full-sleeve-set','denim-pant',
      'joggers-gents','pant-trouser'
    ]),
    ('bag-collection', array[
      'bag-collection','purse-bag','ladies-bag','mens-bag','baby-bag','carry-bag'
    ])
),
hero as (
  select coalesce(jsonb_object_agg(group_slug, images), '{}'::jsonb) as value
  from (
    select
      hg.group_slug,
      coalesce(
        (
          select jsonb_agg(image order by created_at desc, id asc)
          from (
            select image, created_at, id
            from (
              select distinct on (p.images[1])
                p.images[1] as image,
                p.created_at,
                p.id
              from public.products p
              where p.stock > 0
                and p.category = any (hg.slugs)
                and p.images is not null
                and cardinality(p.images) > 0
                and p.images[1] is not null
                and p.images[1] <> ''
              order by p.images[1], p.created_at desc, p.id asc
            ) deduped
            order by created_at desc, id asc
            limit 3
          ) top_candidates
        ),
        '[]'::jsonb
      ) as images
    from hero_groups hg
  ) grouped
),
popular as (
  select coalesce(jsonb_agg(to_jsonb(p) order by p.review_count desc, p.rating desc, p.created_at desc, p.id asc), '[]'::jsonb) as value
  from (
    select
      id, name, slug, price, discount_price, stock, category, images,
      rating, review_count, sizes, brand, brand_id, shop_name, reseller_id,
      created_at, product_type, source_platform, source_url, affiliate_url,
      button_text, tags, price_tiers
    from (
      -- Dedupe duplicate SKUs by normalized name server-side, so the
      -- 30 candidates still yield 12 unique rail cards client-side.
      select distinct on (
        btrim(regexp_replace(lower(name), '[-\s][0-9]+$', ''))
      )
        id, name, slug, price, discount_price, stock, category, images,
        rating, review_count, sizes, brand, brand_id, shop_name, reseller_id,
        created_at, product_type, source_platform, source_url, affiliate_url,
        button_text, tags, price_tiers
      from public.products
      where stock > 0
      order by
        btrim(regexp_replace(lower(name), '[-\s][0-9]+$', '')),
        review_count desc, rating desc, created_at desc, id asc
    ) deduped
    order by review_count desc, rating desc, created_at desc, id asc
    limit 30
  ) p
),
deals as (
  select coalesce(
    jsonb_agg(
      to_jsonb(p)
      order by (p.price - p.discount_price) / nullif(p.price, 0) desc,
               p.created_at desc, p.id asc
    ),
    '[]'::jsonb
  ) as value
  from (
    select
      id, name, slug, price, discount_price, stock, category, images,
      rating, review_count, sizes, brand, brand_id, shop_name, reseller_id,
      created_at, product_type, source_platform, source_url, affiliate_url,
      button_text, tags, price_tiers
    from (
      select distinct on (
        btrim(regexp_replace(lower(name), '[-\s][0-9]+$', ''))
      )
        id, name, slug, price, discount_price, stock, category, images,
        rating, review_count, sizes, brand, brand_id, shop_name, reseller_id,
        created_at, product_type, source_platform, source_url, affiliate_url,
        button_text, tags, price_tiers
      from public.products
      where stock > 0
        and discount_price is not null
        and discount_price < price
        and price > 0
      order by
        btrim(regexp_replace(lower(name), '[-\s][0-9]+$', '')),
        (price - discount_price) / price desc, created_at desc, id asc
    ) deduped
    order by (price - discount_price) / price desc, created_at desc, id asc
    limit 30
  ) p
),
-- Winter promo (src/components/home/PromoBanners.tsx): gents + ladies +
-- kids winter groups with all their subcategories.
winter_slugs as (
  select array[
    'gents-winter','solid-hoodie','contrast-hoodie','padding-jacket-gents',
    'varsity-jacket-gents','vest-jacket','gents-sweatshirt','gents-sweater',
    'full-sleeve-tshirt-gents','denim-shirt','denim-jacket-gents',
    'gents-shacket','hoodie-set-gents','full-sleeve-set','denim-pant',
    'joggers-gents','pant-trouser',
    'ladies-winter','ladies-hoodie','varsity-jacket-ladies','ladies-jacket',
    'denim-jacket-ladies','ladies-overcoat','ladies-sweater',
    'sweatshirt-ladies','ladies-shawl',
    'kids-winter','padding-jacket-kids','girls-hoodie','hoodie-set-kids',
    'hoodie-set-2','hoodie-set-3','hoodie-set-4','sweatshirt-set-kids',
    'blanket','girls-overcoat'
  ] as slugs
),
winter as (
  select jsonb_build_object(
    'max_discount_pct',
      coalesce(
        (
          select max(round(((price - discount_price) / price) * 100))::integer
          from public.products, winter_slugs
          where stock > 0
            and category = any (winter_slugs.slugs)
            and discount_price is not null
            and discount_price < price
            and price > 0
        ),
        0
      ),
    'image',
      (
        select images[1]
        from public.products, winter_slugs
        where stock > 0
          and category = any (winter_slugs.slugs)
          and images is not null
          and cardinality(images) > 0
          and images[1] is not null
          and images[1] <> ''
        order by created_at desc, id asc
        limit 1
      )
  ) as value
)
select jsonb_build_object(
  'total_products', (select count(*)::integer from public.products),
  'categories', (select value from categories),
  'popular', (select value from popular),
  'deals', (select value from deals),
  'hero', (select value from hero),
  'winter', (select value from winter)
);
$$;

revoke all on function public.homepage_data() from public;
grant execute on function public.homepage_data() to anon, authenticated;

-- Supporting indexes: catalogue order + homepage ranking/category scans.
create index if not exists idx_products_created_id
  on public.products (created_at desc, id asc);
create index if not exists idx_products_category_created
  on public.products (category, created_at desc, id asc);
create index if not exists idx_products_popular
  on public.products (review_count desc, rating desc, created_at desc, id asc)
  where stock > 0;

notify pgrst, 'reload schema';
