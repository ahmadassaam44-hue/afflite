-- ---------------------------------------------------------------------------
-- 20270216 — (1) زرار «تم التأكيد» للمسوّق (خروج الأوردر بدون تأكيد العميل)
--            (2) كاش باك بنِسَب على منتجات المسوّق: 4% لحد 500 · 3% من 600 لـ1000
-- ---------------------------------------------------------------------------

-- ============================ (2) الكاش باك بالنسبة =========================
create or replace function public.store_cashback(p_price numeric)
returns numeric language sql immutable as $fn$
  select case
    when p_price is null or p_price <= 0 then 0
    /* 4% لحد 500 ج (ويعني كمان 501–599 لحد ما يبدأ شريحة الـ600) */
    when p_price <= 599 then round(p_price * 0.04)
    /* 3% من 600 لحد 1000، وأي حاجة أغلى من كده بنفس الشريحة */
    else round(p_price * 0.03)
  end;
$fn$;

-- ================= (1) أعمدة تأكيد المسوّق على جدول الطلبات =================
do $$
begin
  if to_regclass('public.orders') is not null then
    execute 'alter table public.orders add column if not exists mk_confirmed boolean not null default false';
    execute 'alter table public.orders add column if not exists mk_confirmed_at timestamptz';
    execute 'alter table public.orders add column if not exists mk_ship_liability numeric default 0';
    execute 'alter table public.orders add column if not exists ship_eta_days integer';
  end if;
end $$;

-- المسوّق يأكّد الأوردر بنفسه: بيطلع بدون تأكيد مع العميل
-- لو العميل مستلمش → قيمة الشحن بتتحمّل على المسوّق، ومدة الشحن بتقل يوم
create or replace function public.marketer_confirm_order(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text; o public.orders%rowtype; d jsonb; st text; days int; eta int; ship numeric;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then raise exception 'login required'; end if;

  select * into o from public.orders where id = p_id;
  if o.id is null then raise exception 'order not found'; end if;
  if coalesce(o.marketer_ref, '') <> rc then raise exception 'not allowed'; end if;

  d := to_jsonb(o);
  st := coalesce(d ->> 'status', '');
  if st in ('تم الشحن', 'تم التسليم', 'مرتجع', 'ملغي', 'مرتجع للعميل', 'لا يرد') then
    raise exception 'order already processed';
  end if;

  ship := coalesce((d ->> 'ship_fee')::numeric, 0);

  /* مدة الشحن: أقل يوم من مدة المحافظة المسجلة */
  select coalesce(max(nullif(regexp_replace(coalesce(sr.days, ''), '\D', '', 'g'), '')::int), 3)
    into days
    from public.shipping_rates sr
   where sr.gov = split_part(coalesce(d ->> 'city', ''), ' — ', 1);
  eta := greatest(1, coalesce(days, 3) - 1);

  update public.orders
     set status = 'مؤكد',
         mk_confirmed = true,
         mk_confirmed_at = now(),
         mk_ship_liability = ship,
         ship_eta_days = eta
   where id = p_id;

  return jsonb_build_object('ok', true, 'id', p_id, 'status', 'مؤكد',
                            'ship_liability', ship, 'eta_days', eta);
end $fn$;
grant execute on function public.marketer_confirm_order(bigint) to authenticated;

-- خصومات الشحن على المسوّق (أوردرات أكّدها بنفسه ومرجعتش)
create or replace function public.my_ship_charges()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text; n int; amt numeric; rows jsonb;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then return jsonb_build_object('count', 0, 'amount', 0, 'orders', '[]'::jsonb); end if;

  select count(*), coalesce(sum(coalesce(ship_fee, 0)), 0) into n, amt
    from public.orders
   where marketer_ref = rc
     and mk_confirmed
     and coalesce(status, '') in ('مرتجع', 'لا يرد', 'ملغي');

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', x.id, 'order_no', x.order_no, 'ship_fee', coalesce(x.ship_fee, 0),
           'status', x.status, 'city', x.city, 'confirmed_at', x.mk_confirmed_at)
           order by x.mk_confirmed_at desc), '[]'::jsonb)
    into rows
    from (select id, order_no, ship_fee, status, city, mk_confirmed_at
            from public.orders
           where marketer_ref = rc and mk_confirmed
             and coalesce(status, '') in ('مرتجع', 'لا يرد', 'ملغي')
           order by mk_confirmed_at desc limit 50) x;

  return jsonb_build_object('count', n, 'amount', amt, 'orders', rows);
end $fn$;
grant execute on function public.my_ship_charges() to authenticated;

-- ============ إرجاع الكاش باك المحسوب مع منتجات متجر المسوّق ============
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

-- my_store: نفس الحقوق + الكاش باك المحسوب لكل منتج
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

select 'ok: marketer confirm + cashback tiers' as done;
