-- ============================================================================
-- 20261228 — مشاهدات المتجر وصفحات الهبوط + إحصائيات المسوّق + عملاء للأدمن
--              + منتجات المتجر بتتاخد من كتالوج لانج (source_uid)
-- إضافي فقط: مفيش حذف أي بيانات موجودة
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) عدّاد المشاهدات
-- ---------------------------------------------------------------------------
alter table public.marketer_products add column if not exists views bigint not null default 0;
alter table public.marketer_stores   add column if not exists views bigint not null default 0;

-- المنتج ده متاخد من أنهي منتج في كتالوج لانج (اختياري، للربط والتقارير)
alter table public.marketer_products add column if not exists source_uid text;

-- تسجيل مشاهدة (بيتنادى من صفحة المتجر/المنتج/الهبوط)
create or replace function public.store_view(p_ref text, p_kind text default 'store', p_id bigint default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text; kind text;
begin
  rc := upper(nullif(trim(coalesce(p_ref, '')), ''));
  if rc is null then return jsonb_build_object('ok', false); end if;
  kind := lower(coalesce(nullif(trim(p_kind), ''), 'store'));

  if kind = 'product' and p_id is not null then
    update public.marketer_products
       set views = coalesce(views, 0) + 1
     where id = p_id and ref_code = rc;
  elsif kind = 'landing' and p_id is not null then
    update public.landing_pages
       set views = coalesce(views, 0) + 1
     where id = p_id and ref_code = rc;
  else
    insert into public.marketer_stores(ref_code) values (rc)
    on conflict (ref_code) do nothing;
    update public.marketer_stores
       set views = coalesce(views, 0) + 1
     where ref_code = rc;
  end if;

  return jsonb_build_object('ok', true);
end $fn$;
grant execute on function public.store_view(text, text, bigint) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) إحصائيات المتجر وصفحات الهبوط (مشاهدات/طلبات/مبيعات) للمسوّق
-- ---------------------------------------------------------------------------
create or replace function public.my_store_stats()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then
    return jsonb_build_object('store', '{}'::jsonb, 'products', '[]'::jsonb, 'landings', '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'store', jsonb_build_object(
      'views', coalesce((select views from public.marketer_stores where ref_code = rc), 0),
      'orders', (select count(*)::int from public.orders where marketer_ref = rc),
      'delivered', (select count(*)::int from public.orders
                     where marketer_ref = rc and status in ('تم التسليم', 'delivered', 'مكتمل')),
      'revenue', coalesce((select sum(total) from public.orders
                            where marketer_ref = rc and status in ('تم التسليم', 'delivered', 'مكتمل')), 0)),

    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'name', p.name, 'views', coalesce(p.views, 0),
               'orders', coalesce(s.cnt, 0), 'delivered', coalesce(s.deliv, 0),
               'revenue', coalesce(s.rev, 0)) order by p.sort, p.id)
        from public.marketer_products p
        left join lateral (
          select count(*)::int as cnt,
                 count(*) filter (where o.status in ('تم التسليم', 'delivered', 'مكتمل'))::int as deliv,
                 coalesce(sum(o.total) filter (where o.status in ('تم التسليم', 'delivered', 'مكتمل')), 0) as rev
            from public.orders o
           where o.marketer_ref = rc
             and o.product_id = 'mkp:' || p.id::text) s on true
       where p.ref_code = rc), '[]'::jsonb),

    'landings', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', l.id, 'code', l.code, 'title', l.title, 'views', coalesce(l.views, 0),
               'orders', coalesce(s.cnt, 0), 'delivered', coalesce(s.deliv, 0),
               'revenue', coalesce(s.rev, 0)) order by l.id)
        from public.landing_pages l
        left join lateral (
          select count(*)::int as cnt,
                 count(*) filter (where o.status in ('تم التسليم', 'delivered', 'مكتمل'))::int as deliv,
                 coalesce(sum(o.total) filter (where o.status in ('تم التسليم', 'delivered', 'مكتمل')), 0) as rev
            from public.orders o
           where o.marketer_ref = rc
             and (o.product_id = 'lp:' || l.code or o.product_id = 'lp:' || l.id::text)) s on true
       where l.ref_code = rc), '[]'::jsonb));
end $fn$;
grant execute on function public.my_store_stats() to authenticated;

-- ---------------------------------------------------------------------------
-- 3) منتج المسوّق: ربط اختياري بمنتج من كتالوج لانج (source_uid)
-- ---------------------------------------------------------------------------
drop function if exists public.my_product_save(bigint, text, numeric, numeric, text, text, text, boolean, jsonb, numeric, jsonb);

create or replace function public.my_product_save(
  p_id bigint default null, p_name text default null, p_price numeric default null,
  p_old_price numeric default null, p_image_url text default null, p_description text default null,
  p_color text default null, p_active boolean default null,
  p_images jsonb default null, p_stock numeric default null, p_bullets jsonb default null,
  p_source_uid text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text; pid bigint;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then raise exception 'login required'; end if;

  if coalesce(p_id, 0) > 0 then
    update public.marketer_products
       set name = coalesce(nullif(trim(p_name), ''), name),
           price = coalesce(p_price, price),
           old_price = case when p_old_price is null then old_price
                            when p_old_price <= 0 then null else p_old_price end,
           image_url = case when p_image_url is null then image_url else nullif(trim(p_image_url), '') end,
           description = case when p_description is null then description else nullif(trim(p_description), '') end,
           color = case when p_color is null then color else nullif(trim(p_color), '') end,
           images = coalesce(p_images, images),
           stock = case when p_stock is null then stock when p_stock < 0 then null else p_stock end,
           bullets = coalesce(p_bullets, bullets),
           source_uid = case when p_source_uid is null then source_uid else nullif(trim(p_source_uid), '') end,
           active = coalesce(p_active, active),
           updated_at = now()
     where id = p_id and ref_code = rc;
    return public.my_store();
  end if;

  if coalesce(trim(p_name), '') = '' then raise exception 'name required'; end if;
  insert into public.marketer_products(ref_code, name, price, old_price, image_url, description,
                                       color, active, images, stock, bullets, source_uid)
  values (rc, trim(p_name), coalesce(p_price, 0),
          case when coalesce(p_old_price, 0) <= 0 then null else p_old_price end,
          nullif(trim(coalesce(p_image_url, '')), ''), nullif(trim(coalesce(p_description, '')), ''),
          nullif(trim(coalesce(p_color, '')), ''), coalesce(p_active, true),
          coalesce(p_images, '[]'::jsonb),
          case when p_stock is null or p_stock < 0 then null else p_stock end,
          coalesce(p_bullets, '[]'::jsonb),
          nullif(trim(coalesce(p_source_uid, '')), ''))
  returning id into pid;
  return public.my_store();
end $fn$;
grant execute on function public.my_product_save(bigint, text, numeric, numeric, text, text, text, boolean, jsonb, numeric, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) my_store: بيرجّع المشاهدات و source_uid كمان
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
       'active', coalesce(st.active, true)),
    'products', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'price', p.price, 'old_price', p.old_price,
        'image_url', p.image_url, 'images', coalesce(p.images, '[]'::jsonb),
        'bullets', coalesce(p.bullets, '[]'::jsonb), 'stock', p.stock,
        'description', p.description, 'color', p.color, 'views', coalesce(p.views, 0),
        'source_uid', p.source_uid,
        'active', p.active, 'sort', p.sort) order by p.sort, p.id)
      from public.marketer_products p where p.ref_code = rc), '[]'::jsonb),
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
-- 5) الأدمن: كل عميل وكل أرقامه (طلب مننا كام مرة، اتسلّم/اتلغى/مرتجع، إجمالي)
--    — مرجع استرشادي للأدمن فقط، مش ظاهر للمسوّق
-- ---------------------------------------------------------------------------
create or replace function public.admin_customers(p_query text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; q text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  q := lower(nullif(trim(coalesce(p_query, '')), ''));

  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'phone', t.phone, 'name', t.name, 'ref', t.last_ref, 'note', t.note,
             'orders', t.cnt, 'delivered', t.deliv, 'cancelled', t.canc,
             'returned', t.ret, 'revenue', t.revenue, 'last_order', t.last_order,
             'marketers', t.refs) order by t.last_order desc)
      from (
        select o.customer_phone as phone,
               max(nullif(trim(coalesce(o.customer_name, '')), '')) as name,
               (array_agg(o.marketer_ref order by o.created_at desc))[1] as last_ref,
               count(distinct nullif(o.marketer_ref, ''))::int as refs,
               count(*)::int as cnt,
               count(*) filter (where o.status in ('تم التسليم', 'delivered', 'مكتمل'))::int as deliv,
               count(*) filter (where o.status in ('ملغي', 'cancelled'))::int as canc,
               count(*) filter (where o.status in ('مرتجع', 'returned', 'لا يرد', 'noreply'))::int as ret,
               coalesce(sum(o.total), 0) as revenue,
               max(o.created_at) as last_order,
               (select c.note from public.customers c
                 where c.phone = o.customer_phone and coalesce(c.note, '') <> ''
                 order by c.updated_at desc limit 1) as note
          from public.orders o
         where coalesce(o.customer_phone, '') <> ''
         group by o.customer_phone
      ) t
     where q is null
        or lower(t.phone) like '%' || q || '%'
        or lower(coalesce(t.name, '')) like '%' || q || '%'
        or lower(coalesce(t.last_ref, '')) like '%' || q || '%'
     limit 500), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_customers(text) to authenticated;
