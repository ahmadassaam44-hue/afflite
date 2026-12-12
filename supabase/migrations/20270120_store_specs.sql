-- ---------------------------------------------------------------------------
-- 20270120 — مواصفات المنتج (ألوان/مقاسات/خامة/ضمان) بتوصل لمتجر المسوّق
-- عشان كارت المنتج يعرض الألوان والمقاسات في المتجر الأساسي ومتجر المسوّق.
-- ---------------------------------------------------------------------------

alter table public.marketer_products add column if not exists colors jsonb not null default '[]'::jsonb;
alter table public.marketer_products add column if not exists sizes  jsonb not null default '[]'::jsonb;
alter table public.marketer_products add column if not exists material text;
alter table public.marketer_products add column if not exists warranty text;

create or replace function public.shop_public(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text; st public.marketer_stores; nm text;
begin
  rc := upper(trim(coalesce(p_code, '')));
  if rc = '' then return null; end if;
  select * into st from public.marketer_stores where ref_code = rc;
  select coalesce(nullif(trim(m.name), ''), split_part(m.email, '@', 1)) into nm
    from public.marketers m where upper(m.ref_code) = rc;
  return jsonb_build_object(
    'ref_code', rc,
    'name', coalesce(st.name, 'متجر ' || coalesce(nm, '')),
    'tagline', coalesce(st.tagline, ''),
    'support_phone', coalesce(st.support_phone, ''),
    'support_wa', coalesce(st.support_wa, ''),
    'theme', coalesce(st.theme, 'violet'),
    'banner', coalesce(st.banner, '[]'::jsonb),
    'images', coalesce(st.images, '[]'::jsonb),
    'categories', coalesce((
      select jsonb_agg(distinct coalesce(nullif(trim(pc.category), ''), 'منتجات'))
        from public.marketer_products p
        left join public.products pc on pc.uid = p.source_uid
       where p.ref_code = rc and p.active), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'price', p.price, 'old_price', p.old_price,
        'image_url', p.image_url, 'images', coalesce(p.images, '[]'::jsonb),
        'bullets', coalesce(p.bullets, '[]'::jsonb), 'stock', p.stock,
        'description', p.description, 'color', p.color,
        /* المواصفات: من منتج المسوّق أولاً، وإلا من كتالوج لانج الأصلي */
        'colors', case
                    when jsonb_typeof(coalesce(p.colors, '[]'::jsonb)) = 'array'
                         and jsonb_array_length(coalesce(p.colors, '[]'::jsonb)) > 0 then p.colors
                    when nullif(trim(coalesce(p.color, '')), '') is not null then jsonb_build_array(p.color)
                    else coalesce(pc.colors, '[]'::jsonb) end,
        'sizes', case
                    when jsonb_typeof(coalesce(p.sizes, '[]'::jsonb)) = 'array'
                         and jsonb_array_length(coalesce(p.sizes, '[]'::jsonb)) > 0 then p.sizes
                    else coalesce(pc.sizes, '[]'::jsonb) end,
        'material', coalesce(nullif(trim(coalesce(p.material, '')), ''), pc.material),
        'warranty', coalesce(nullif(trim(coalesce(p.warranty, '')), ''), pc.warranty),
        'category', coalesce(nullif(trim(pc.category), ''), 'منتجات'),
        'sold', coalesce(s.sold, 0),
        'landing', (select l.code from public.landing_pages l
                     where l.product_id = p.id and l.active order by l.created_at desc limit 1))
        order by p.sort, p.id)
      from public.marketer_products p
      left join public.products pc on pc.uid = p.source_uid
      left join lateral (
        select count(*)::int as sold from public.orders o
         where o.product_id = 'mkp:' || p.id::text) s on true
      where p.ref_code = rc and p.active), '[]'::jsonb));
end $fn$;
grant execute on function public.shop_public(text) to anon, authenticated;

select 'ok: shop specs' as done;
