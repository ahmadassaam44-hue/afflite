-- ---------------------------------------------------------------------------
-- 20270218 — المسوّق يختار كل منتج يظهر فين في متجره:
--            أحدث المنتجات (latest) · الأكثر مبيعًا (best) · الأكثر مشاهدة (viewed)
-- ---------------------------------------------------------------------------

alter table public.marketer_products add column if not exists place text;

create or replace function public.my_product_place(p_id bigint, p_place text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text; pl text;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then raise exception 'login required'; end if;
  pl := lower(trim(coalesce(p_place, 'latest')));
  if pl not in ('latest', 'best', 'viewed', 'all', 'off') then pl := 'latest'; end if;
  update public.marketer_products
     set place = pl, updated_at = now()
   where id = p_id and ref_code = rc;
  return public.my_store();
end $fn$;
grant execute on function public.my_product_place(bigint, text) to authenticated;

-- منتجات المتجر العام: نرجّع مكان كل منتج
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
    'footer', coalesce(st.footer, '{}'::jsonb),
    'pixels', coalesce(st.pixels, '{}'::jsonb),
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
        'cashback', public.store_cashback(p.price),
        'cashback_pct', case when coalesce(p.price, 0) <= 599 then 4 else 3 end,
        'place', coalesce(nullif(p.place, ''), 'latest'),
        'created_at', p.created_at, 'views', coalesce(p.views, 0),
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

-- my_store: نفس الحقل للمسوّق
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
       'footer', coalesce(st.footer, '{}'::jsonb),
       'pixels', coalesce(st.pixels, '{}'::jsonb),
       'active', coalesce(st.active, true)),
    'products', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'price', p.price, 'old_price', p.old_price,
        'image_url', p.image_url, 'images', coalesce(p.images, '[]'::jsonb),
        'bullets', coalesce(p.bullets, '[]'::jsonb), 'stock', p.stock,
        'description', p.description, 'color', p.color, 'views', coalesce(p.views, 0),
        'source_uid', p.source_uid,
        'cashback', public.store_cashback(p.price),
        'cashback_pct', case when coalesce(p.price, 0) <= 599 then 4 else 3 end,
        'place', coalesce(nullif(p.place, ''), 'latest'),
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
        'discount_pct', l.discount_pct, 'views', l.views, 'active', l.active,
        'pixels', coalesce(l.pixels, '{}'::jsonb))
        order by l.created_at desc)
      from public.landing_pages l where l.ref_code = rc), '[]'::jsonb));
end $fn$;
grant execute on function public.my_store() to authenticated;

select 'ok: product place' as done;

-- applied marker: store place (جولة 38)
