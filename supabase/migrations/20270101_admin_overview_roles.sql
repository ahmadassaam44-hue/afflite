-- ============================================================================
-- 20270101_admin_overview_roles.sql
-- 1) نظرة عامة للأدمن: مستخدمين/مسوّقين/متاجر/صفحات هبوط/منتجات/طلبات
-- 2) قوائم المتاجر وصفحات الهبوط لكل المسوّقين
-- 3) كل الطلبات بتفاصيلها + مصدرها (متجر / صفحة هبوط / مباشر)
-- 4) am_i_marketer — عشان الموقع يوري العمولة للمسوّق بس
-- آمن: إضافي فقط
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) هل الحساب مسوّق؟
-- ---------------------------------------------------------------------------
create or replace function public.am_i_marketer()
returns boolean language sql stable security definer set search_path = public as $fn$
  select exists (
    select 1 from public.marketers m
     where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', '')))
$fn$;
grant execute on function public.am_i_marketer() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) نظرة عامة
-- ---------------------------------------------------------------------------
create or replace function public.admin_overview()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;

  return jsonb_build_object(
    'users', (select count(*)::int from auth.users),
    'marketers', (select count(*)::int from public.marketers),
    'stores', (select count(*)::int from public.marketer_stores),
    'landings', (select count(*)::int from public.landing_pages),
    'products', (select count(*)::int from public.products),
    'orders', (select count(*)::int from public.orders),
    'orders_store', (select count(*)::int from public.orders where coalesce(product_id, '') like 'mkp:%'),
    'orders_landing', (select count(*)::int from public.orders where coalesce(product_id, '') like 'lp:%'),
    'orders_direct', (select count(*)::int from public.orders
                       where coalesce(product_id, '') not like 'mkp:%'
                         and coalesce(product_id, '') not like 'lp:%'),
    'orders_30', (select count(*)::int from public.orders where created_at > now() - interval '30 days'),
    'revenue', (select coalesce(sum(total), 0) from public.orders
                 where status in ('تم التسليم', 'delivered', 'مكتمل')),
    'revenue_all', (select coalesce(sum(total), 0) from public.orders),
    'store_views', (select coalesce(sum(views), 0) from public.marketer_stores),
    'landing_views', (select coalesce(sum(views), 0) from public.landing_pages),
    'marketer_products', (select count(*)::int from public.marketer_products),
    'cancelled', (select count(*)::int from public.orders
                   where status in ('ملغي', 'cancelled', 'مرتجع', 'returned')));
end $fn$;
grant execute on function public.admin_overview() to authenticated;

-- ---------------------------------------------------------------------------
-- 3) كل المتاجر
-- ---------------------------------------------------------------------------
create or replace function public.admin_stores()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'ref_code', s.ref_code, 'name', s.name, 'tagline', s.tagline,
             'marketer', coalesce(nullif(trim(m.name), ''), m.email), 'email', m.email,
             'views', coalesce(s.views, 0), 'active', coalesce(s.active, true),
             'created_at', s.created_at,
             'products', (select count(*)::int from public.marketer_products p where p.ref_code = s.ref_code),
             'landings', (select count(*)::int from public.landing_pages l where l.ref_code = s.ref_code),
             'orders', (select count(*)::int from public.orders o where o.marketer_ref = s.ref_code),
             'revenue', (select coalesce(sum(o.total), 0) from public.orders o
                          where o.marketer_ref = s.ref_code and o.status in ('تم التسليم', 'delivered', 'مكتمل')))
           order by s.created_at desc)
      from public.marketer_stores s
      left join public.marketers m on upper(m.ref_code) = upper(s.ref_code)), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_stores() to authenticated;

-- ---------------------------------------------------------------------------
-- 4) كل صفحات الهبوط
-- ---------------------------------------------------------------------------
create or replace function public.admin_landings()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', l.id, 'code', l.code, 'title', l.title, 'ref_code', l.ref_code,
             'marketer', coalesce(nullif(trim(m.name), ''), m.email), 'email', m.email,
             'price', l.price, 'views', coalesce(l.views, 0), 'active', l.active,
             'created_at', l.created_at,
             'orders', (select count(*)::int from public.orders o where o.product_id = 'lp:' || l.code),
             'revenue', (select coalesce(sum(o.total), 0) from public.orders o
                          where o.product_id = 'lp:' || l.code
                            and o.status in ('تم التسليم', 'delivered', 'مكتمل')))
           order by l.created_at desc)
      from public.landing_pages l
      left join public.marketers m on upper(m.ref_code) = upper(l.ref_code)), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_landings() to authenticated;

-- ---------------------------------------------------------------------------
-- 5) كل الطلبات بتفاصيلها + المصدر
-- ---------------------------------------------------------------------------
create or replace function public.admin_orders_full()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;

  /* بنقرا الأعمدة من to_jsonb عشان لو عمود مش موجود في السكيما ميحصلش خطأ */
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', v -> 'id', 'order_no', v -> 'order_no', 'pname', v -> 'pname',
             'product_id', v -> 'product_id', 'marketer_ref', v -> 'marketer_ref',
             'customer_name', v -> 'customer_name', 'customer_phone', v -> 'customer_phone',
             'city', v -> 'city', 'address', v -> 'address', 'note', v -> 'note',
             'qty', v -> 'qty', 'total', v -> 'total', 'status', v -> 'status',
             'created_at', v -> 'created_at',
             'source', case
                         when coalesce(v ->> 'product_id', '') like 'mkp:%' then 'store'
                         when coalesce(v ->> 'product_id', '') like 'lp:%' then 'landing'
                         else 'direct' end)
           order by v -> 'created_at' desc)
      from (select to_jsonb(x) as v from public.orders x
              order by x.created_at desc limit 500) s), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_orders_full() to authenticated;

-- ---------------------------------------------------------------------------
-- 6) إدارة المنتجات: نجيب كل منتجات الموقع (مش أول 400)
-- ---------------------------------------------------------------------------
create or replace function public.admin_products(p_query text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; q text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  q := lower(nullif(trim(coalesce(p_query, '')), ''));
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'uid', v ->> 'uid', 'name', v ->> 'name',
             'price', coalesce((v ->> 'price_num')::numeric, 0),
             'stock', coalesce((v ->> 'stock_num')::numeric, (v ->> 'stock')::numeric, 0),
             'commission', coalesce((v ->> 'commission_num')::numeric, (v ->> 'commission')::numeric, 0),
             'cashback', coalesce((v ->> 'cashback_num')::numeric, 0),
             'category', v ->> 'category',
             'active', coalesce((v ->> 'is_active')::boolean, true),
             'updated_at', v ->> 'updated_at',
             'sizes', jsonb_array_length(coalesce(v -> 'sizes', '[]'::jsonb)),
             'colors', jsonb_array_length(coalesce(v -> 'colors', '[]'::jsonb)),
             'image', coalesce(v ->> 'image_url', v -> 'images' ->> 0))
           order by coalesce((v ->> 'rank_num')::numeric, 999), v ->> 'name')
      from (select to_jsonb(x) as v from public.products x) s
     where q is null or lower(coalesce(v ->> 'name', '')) like '%' || q || '%'
            or lower(coalesce(v ->> 'category', '')) like '%' || q || '%'
     limit 2000), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_products(text) to authenticated;
