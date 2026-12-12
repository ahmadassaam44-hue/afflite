-- ============================================================================
-- 20261230_store_banner_categories.sql
-- متجر المسوّق: بانر (3 عناصر: منتجات أو صور) + صور للمتجر + تصنيفات
--               + الأكثر مبيعًا وأحدث المنتجات.
-- آمن: إضافات فقط (add column if not exists / create or replace).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) أعمدة جديدة على متجر المسوّق
-- ---------------------------------------------------------------------------
alter table public.marketer_stores add column if not exists banner jsonb not null default '[]'::jsonb;
alter table public.marketer_stores add column if not exists images jsonb not null default '[]'::jsonb;

-- ---------------------------------------------------------------------------
-- 2) حفظ صور المتجر والبانر (منفصل عن بيانات المتجر الأساسية)
--    p_banner: [{"kind":"product","id":12} | {"kind":"image","url":"https://..."}]
-- ---------------------------------------------------------------------------
create or replace function public.my_store_media(p_images jsonb default null, p_banner jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text; imgs jsonb; bn jsonb;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then raise exception 'login required'; end if;

  if p_images is not null then
    if jsonb_typeof(p_images) <> 'array' then raise exception 'images must be array'; end if;
    imgs := coalesce((select jsonb_agg(x.value) from jsonb_array_elements(p_images) with ordinality x(value, ord)
                       where x.ord <= 12 and nullif(trim(coalesce(x.value #>> '{}', '')), '') is not null), '[]'::jsonb);
  end if;

  if p_banner is not null then
    if jsonb_typeof(p_banner) <> 'array' then raise exception 'banner must be array'; end if;
    bn := coalesce((select jsonb_agg(x.value) from jsonb_array_elements(p_banner) with ordinality x(value, ord)
                     where x.ord <= 3), '[]'::jsonb);
  end if;

  insert into public.marketer_stores(ref_code, images, banner, updated_at)
  values (rc, coalesce(imgs, '[]'::jsonb), coalesce(bn, '[]'::jsonb), now())
  on conflict (ref_code) do update
    set images = coalesce(imgs, public.marketer_stores.images),
        banner = coalesce(bn, public.marketer_stores.banner),
        updated_at = now();

  return public.my_store();
end $fn$;
grant execute on function public.my_store_media(jsonb, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) my_store: بيرجّع الصور والبانر + تصنيف ومبيعات كل منتج
-- ---------------------------------------------------------------------------
create or replace function public.my_store()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text; me text; nm text; st public.marketer_stores;
begin
  rc := public.my_ref_code();
  me := public.my_email();
  if coalesce(rc, '') = '' then raise exception 'login required'; end if;
  select * into st from public.marketer_stores where ref_code = rc;
  select coalesce(nullif(trim(m.name), ''), split_part(me, '@', 1)) into nm from public.marketers m where m.ref_code = rc;
  return jsonb_build_object(
    'store', jsonb_build_object(
       'ref_code', rc,
       'name', coalesce(st.name, 'متجر ' || coalesce(nm, '')),
       'tagline', coalesce(st.tagline, ''),
       'support_phone', coalesce(st.support_phone, ''),
       'support_wa', coalesce(st.support_wa, ''),
       'theme', coalesce(st.theme, 'violet'),
       'views', coalesce(st.views, 0),
       'banner', coalesce(st.banner, '[]'::jsonb),
       'images', coalesce(st.images, '[]'::jsonb),
       'active', coalesce(st.active, true)),
    'products', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'price', p.price, 'old_price', p.old_price,
        'image_url', p.image_url, 'images', coalesce(p.images, '[]'::jsonb),
        'bullets', coalesce(p.bullets, '[]'::jsonb), 'stock', p.stock,
        'description', p.description, 'color', p.color, 'views', coalesce(p.views, 0),
        'source_uid', p.source_uid,
        'category', coalesce(nullif(trim(pc.category), ''), 'منتجات'),
        'sold', coalesce(s.sold, 0),
        'active', p.active, 'sort', p.sort) order by p.sort, p.id)
      from public.marketer_products p
      left join public.products pc on pc.uid = p.source_uid
      left join lateral (
        select count(*)::int as sold from public.orders o
         where o.product_id = 'mkp:' || p.id::text) s on true
      where p.ref_code = rc), '[]'::jsonb),
    'landings', coalesce((select jsonb_agg(jsonb_build_object(
        'id', l.id, 'product_id', l.product_id, 'code', l.code, 'title', l.title,
        'headline', l.headline, 'sub', l.sub, 'price', l.price, 'old_price', l.old_price,
        'image_url', l.image_url, 'bullets', l.bullets, 'offer_text', l.offer_text,
        'discount_pct', l.discount_pct, 'views', l.views, 'active', l.active)
        order by l.created_at desc)
      from public.landing_pages l where l.ref_code = rc), '[]'::jsonb));
end $fn$;
grant execute on function public.my_store() to authenticated;

-- ---------------------------------------------------------------------------
-- 4) المتجر العام: بانر + صور + تصنيفات + مبيعات (للأكثر مبيعًا)
-- ---------------------------------------------------------------------------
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
