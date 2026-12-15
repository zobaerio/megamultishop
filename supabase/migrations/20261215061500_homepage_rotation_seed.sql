-- Homepage product rotation (owner request 2026-12-15: homepage
-- products must keep changing — every visit/refresh shows different
-- products, cycling through the whole catalogue; the same products
-- every time is boring).
--
-- Both RPCs gain a p_seed text parameter. The client generates one
-- seed per page load (and a fresh one on Home-button soft refresh)
-- and reuses it for load-more pagination, so pages never duplicate
-- or skip within a session while each new visit reshuffles.
--
-- mixed_products: category round-robin interleaving is preserved
-- (one product per category per round), but BOTH the within-category
-- order and the category order are shuffled by md5(seed || id /
-- category) instead of newest-first / fixed md5(category). Over
-- visits the whole catalogue cycles through the first screen.
--
-- homepage_data: deals rail rotates among real discounts — take the
-- top 300 by discount % (still genuine deals), shuffle by seed,
-- return 30. Popular candidates shuffle the same way. Categories,
-- hero and winter stay stable (brand/wayfinding, not products).
--
-- Old signatures are dropped first: adding a defaulted parameter
-- would otherwise leave an ambiguous overload for PostgREST.

drop function if exists public.mixed_products(integer, integer);

create function public.mixed_products(
  p_page integer default 0,
  p_page_size integer default 24,
  p_seed text default ''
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
        order by md5(coalesce(p_seed, '') || p.id::text) asc
      ) as rn
    from public.products p
    where p.stock > 0
  ),
  page_rows as (
    select *
    from ranked
    order by rn asc, md5(coalesce(p_seed, '') || category) asc, id asc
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
          order by rn asc, md5(coalesce(p_seed, '') || category) asc, id asc
        )
        from page_rows
      ),
      '[]'::jsonb
    )
  );
$$;

grant execute on function public.mixed_products(integer, integer, text) to anon, authenticated;

drop function if exists public.homepage_data();

create function public.homepage_data(p_seed text default '')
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
-- Popular candidates: top 100 by review proxy, shuffled by seed so
-- the selection rotates per visit instead of freezing.
popular as (
  select coalesce(jsonb_agg(to_jsonb(p) order by md5(coalesce(p_seed, '') || p.id::text) asc), '[]'::jsonb) as value
  from (
    select * from (
    select
      id, name, slug, price, discount_price, stock, category, images,
      rating, review_count, sizes, brand, brand_id, shop_name, reseller_id,
      created_at, product_type, source_platform, source_url, affiliate_url,
      button_text, tags, price_tiers
    from (
      select distinct on (
        btrim(regexp_replace(lower(name), '[-\\s][0-9]+$', ''))
      )
        id, name, slug, price, discount_price, stock, category, images,
        rating, review_count, sizes, brand, brand_id, shop_name, reseller_id,
        created_at, product_type, source_platform, source_url, affiliate_url,
        button_text, tags, price_tiers
      from public.products
      where stock > 0
      order by
        btrim(regexp_replace(lower(name), '[-\\s][0-9]+$', '')),
        review_count desc, rating desc, created_at desc, id asc
    ) deduped
    order by review_count desc, rating desc, created_at desc, id asc
    limit 100
  ) top100
  order by md5(coalesce(p_seed, '') || top100.id::text) asc
  limit 30
  ) p
),
-- Deals: top 300 real discounts, shuffled by seed, 30 returned —
-- genuine deals every time, different ones each visit.
deals as (
  select coalesce(
    jsonb_agg(
      to_jsonb(p)
      order by md5(coalesce(p_seed, '') || p.id::text) asc
    ),
    '[]'::jsonb
  ) as value
  from (
    select * from (
    select
      id, name, slug, price, discount_price, stock, category, images,
      rating, review_count, sizes, brand, brand_id, shop_name, reseller_id,
      created_at, product_type, source_platform, source_url, affiliate_url,
      button_text, tags, price_tiers
    from (
      select distinct on (
        btrim(regexp_replace(lower(name), '[-\\s][0-9]+$', ''))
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
        btrim(regexp_replace(lower(name), '[-\\s][0-9]+$', '')),
        (price - discount_price) / price desc, created_at desc, id asc
    ) deduped
    order by (price - discount_price) / price desc, created_at desc, id asc
    limit 300
  ) top300
  order by md5(coalesce(p_seed, '') || top300.id::text) asc
  limit 30
  ) p
),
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

revoke all on function public.homepage_data(text) from public;
grant execute on function public.homepage_data(text) to anon, authenticated;

notify pgrst, 'reload schema';
