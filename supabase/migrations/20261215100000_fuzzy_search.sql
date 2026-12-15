-- Fuzzy product search (owner, 2026-12-15): a misspelled product name
-- must still find the product ("hodie", "hudi", "panjabee", হুডি…).
-- pg_trgm word_similarity + a transliteration/Bangla synonym normalizer,
-- exact substring matches always rank first.

create extension if not exists pg_trgm;


-- Canonicalize a search string: lowercase, punctuation -> space, and map
-- common misspellings / romanized-Bangla / Bangla-script words to the
-- English word used in product names.
create or replace function public.normalize_search(t text)
returns text
language sql
immutable
as $$
  select trim(regexp_replace(
    regexp_replace(
      regexp_replace(lower(coalesce(t, '')), '[^a-z0-9\u0980-\u09FF]+', ' ', 'g'),
      '(^| )(hudi|hodie|hoodi|hudy|হুডি|হুডী)( |$)', '\1hoodie\3', 'g'),
    '\s+', ' ', 'g'))
$$;

-- Full synonym pass (separate function so the map stays readable).
create or replace function public.normalize_search_full(t text)
returns text
language plpgsql
immutable
as $$
declare
  s text := public.normalize_search(t);
  pair text[];
  map text[][] := array[
    array['panjabee|panjaby|punjabi|পাঞ্জাবি|পাঞ্জাবী', 'panjabi'],
    array['sari|sharee|shari|sare|শাড়ি|শারি|শাড়ী', 'saree'],
    array['kamiz|kamez|কামিজ', 'kameez'],
    array['urna|ওড়না|ওরনা', 'orna'],
    array['burkha|burqa|বোরকা|বোরখা', 'borka'],
    array['hejab|হিজাব', 'hijab'],
    array['থ্রি পিস|থ্রিপিস|3 piece|three pis', 'three piece'],
    array['shalwar|সালোয়ার', 'salwar'],
    array['kurtee|কুর্তি', 'kurti'],
    array['ফ্রক', 'frock'],
    array['লুঙ্গি', 'lungi'],
    array['genji|ganji|গেঞ্জি', 't shirt'],
    array['tshirt|tshart|টি শার্ট', 't shirt'],
    array['sweter|sweeter|সোয়েটার', 'sweater'],
    array['jaket|জ্যাকেট', 'jacket'],
    array['trauzer|ট্রাউজার', 'trouser'],
    array['jins|জিন্স', 'jeans'],
    array['shart|শার্ট', 'shirt'],
    array['pent|প্যান্ট', 'pant'],
    array['juta|জুতা|জুতো', 'shoe'],
    array['স্যান্ডেল', 'sandal'],
    array['ghori|ঘড়ি', 'watch'],
    array['beg|ব্যাগ', 'bag'],
    array['kantha|কাঁথা', 'katha'],
    array['kombol|কম্বল', 'blanket'],
    array['চাদর', 'bedsheet'],
    array['জামা', 'dress'],
    array['ladis|ledis|লেডিস', 'ladies'],
    array['jents|জেন্টস', 'gents'],
    array['baccha|বাচ্চা|কিডস', 'kids'],
    array['শীতের|উইন্টার', 'winter'],
    array['গরমের|সামার', 'summer'],
    array['কটন', 'cotton'],
    array['প্রিমিয়াম', 'premium'],
    array['স্টাইলিশ', 'stylish']
  ];
begin
  foreach pair slice 1 in array map loop
    s := regexp_replace(s, '(^| )(' || pair[1] || ')( |$)', '\1' || pair[2] || '\3', 'g');
  end loop;
  return trim(regexp_replace(s, '\s+', ' ', 'g'));
end;
$$;

-- Precomputed normalized name so search never re-normalizes 9k rows.
alter table public.products
  add column if not exists search_text text
  generated always as (public.normalize_search_full(name)) stored;
create index if not exists products_search_text_trgm_idx
  on public.products using gin (search_text gin_trgm_ops);
create index if not exists products_category_trgm_idx
  on public.products using gin (lower(category) gin_trgm_ops);

-- Ranked fuzzy product search with the shop's filters/sort/pagination.
-- Returns {ids, total, exact_total, suggestion, fuzzy}.
create or replace function public.search_products_page(
  _q text,
  _slugs text[] default null,
  _tag text default null,
  _sort text default 'newest',
  _price_min numeric default null,
  _price_max numeric default null,
  _brand_ids uuid[] default null,
  _sizes text[] default null,
  _min_rating numeric default 0,
  _min_discount numeric default 0,
  _in_stock_only boolean default false,
  _offset int default 0,
  _limit int default 48
)
returns jsonb
language plpgsql
stable
as $$
declare
  raw text := trim(lower(coalesce(_q, '')));
  nq text := public.normalize_search_full(_q);
  tokens text[] := string_to_array(nq, ' ');
  result jsonb;
begin
  perform set_config('pg_trgm.word_similarity_threshold', '0.4', true);
  if nq = '' then
    return jsonb_build_object('ids', '[]'::jsonb, 'total', 0,
      'exact_total', 0, 'suggestion', null, 'fuzzy', false);
  end if;

  with scored as (
    select
      p.id, p.sell_price, p.discount_pct, p.rating, p.review_count, p.created_at,
      (position(nq in p.search_text) > 0) as name_hit,
      (position(nq in lower(coalesce(p.category, ''))) > 0
        or position(nq in lower(coalesce(p.brand, ''))) > 0) as meta_hit,
      word_similarity(nq, p.search_text) as sim,
      coalesce((
        select avg(word_similarity(tok, p.search_text))
        from unnest(tokens) as tok where length(tok) >= 3
      ), 0) as token_sim
    from public.products p
    where (_slugs is null or p.category = any(_slugs))
      and (_tag is null or _tag = '' or p.tags && array[_tag, lower(_tag), upper(_tag)])
      and (_price_min is null or p.sell_price >= _price_min)
      and (_price_max is null or p.sell_price <= _price_max)
      and (_brand_ids is null or p.brand_id = any(_brand_ids))
      and (_sizes is null or p.sizes && _sizes)
      and (_min_rating = 0 or p.rating >= _min_rating)
      and (_min_discount = 0 or p.discount_pct >= _min_discount)
      and (not _in_stock_only or p.stock > 0)
      and (p.search_text like '%' || nq || '%'
           or nq <% p.search_text
           or lower(coalesce(p.category, '')) like '%' || nq || '%'
           or lower(coalesce(p.brand, '')) like '%' || nq || '%')
  ),
  matched as (
    select *,
      case when name_hit then 3.0
           when meta_hit then 2.0
           else greatest(sim, token_sim) end as score
    from scored
    where name_hit or meta_hit or sim >= 0.4 or token_sim >= 0.5
  ),
  filtered as (
    select * from matched
    where (select count(*) from matched where name_hit or meta_hit) < 24
       or name_hit or meta_hit
  ),
  page as (
    select id from filtered
    order by
      case when _sort = 'price-asc' then sell_price end asc nulls last,
      case when _sort = 'price-desc' then sell_price end desc nulls last,
      case when _sort = 'discount' then discount_pct end desc nulls last,
      case when _sort = 'popular' then rating end desc nulls last,
      case when _sort = 'popular' then review_count end desc nulls last,
      case when _sort = 'best-selling' then review_count end desc nulls last,
      case when _sort = 'best-selling' then rating end desc nulls last,
      score desc,
      created_at desc,
      id asc
    offset greatest(_offset, 0)
    limit greatest(_limit, 1)
  )
  select jsonb_build_object(
    'ids', coalesce((select jsonb_agg(id) from page), '[]'::jsonb),
    'total', (select count(*) from filtered),
    'exact_total', (select count(*) from matched where name_hit or meta_hit),
    'suggestion', case
      when (select count(*) from matched where name_hit or meta_hit) = 0
       and (select count(*) from filtered) > 0 then
        case when nq <> raw then nq
        else (select w from matched m
              join public.products pp on pp.id = m.id
              cross join lateral unnest(string_to_array(pp.search_text, ' ')) w
              where length(w) >= 3 and w <> nq
              order by m.score desc, word_similarity(nq, w) desc limit 1)
        end
      else null end,
    'fuzzy', (select count(*) from matched where name_hit or meta_hit) = 0
       and (select count(*) from filtered) > 0
  ) into result;

  return result;
end;
$$;

grant execute on function public.search_products_page(
  text, text[], text, text, numeric, numeric, uuid[], text[],
  numeric, numeric, boolean, int, int) to anon, authenticated;
