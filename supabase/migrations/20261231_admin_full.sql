-- ============================================================================
-- 20261231_admin_full.sql
-- تحكّم كامل للأدمن: إضافة/تعديل/حذف منتج بكل تفاصيله، حذف مسوّق، حذف طلب.
-- + الأدمن أدمن فقط: ممنوع يدخل لوحة المسوّق.
-- آمن: إضافات فقط. الكتابة على products بتبني الأعمدة من السكيما الحقيقية
--       (information_schema) عشان تشتغل مهما اختلفت أعمدة الجدول.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) تفاصيل المنتج الكاملة (مقاسات/ألوان/ملاحظات/تفاصيل)
-- ---------------------------------------------------------------------------
alter table public.products add column if not exists sizes   jsonb not null default '[]'::jsonb;
alter table public.products add column if not exists colors  jsonb not null default '[]'::jsonb;
alter table public.products add column if not exists details text;
alter table public.products add column if not exists notes   text;

-- مساعد: أعمدة جدول المنتجات الحقيقية
create or replace function public._prod_cols()
returns text[] language sql stable security definer set search_path = public as $fn$
  select coalesce(array_agg(column_name::text), array[]::text[])
    from information_schema.columns
   where table_schema = 'public' and table_name = 'products'
$fn$;
grant execute on function public._prod_cols() to authenticated;

-- ---------------------------------------------------------------------------
-- 2) هل أنا أدمن؟
-- ---------------------------------------------------------------------------
create or replace function public.am_i_admin()
returns boolean language sql stable security definer set search_path = public as $fn$
  select exists (
    select 1 from public.app_admins a
     where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', '')))
$fn$;
grant execute on function public.am_i_admin() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) الأدمن أدمن فقط — ممنوع يفتح لوحة المسوّق
-- ---------------------------------------------------------------------------
create or replace function public.my_ensure_marketer()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  me text; nm text; rc text; r public.marketers;
begin
  me := lower(coalesce(public.my_email(), ''));
  if me = '' then raise exception 'login required'; end if;
  if exists (select 1 from public.app_admins a where lower(a.email) = me) then
    raise exception 'admin has no marketer dashboard';
  end if;

  select * into r from public.marketers m where lower(m.email) = me limit 1;

  if r.id is null then
    nm := coalesce(nullif(trim(auth.jwt() -> 'user_metadata' ->> 'full_name'), ''),
                   split_part(me, '@', 1));
    rc := upper(substr(md5(me || random()::text || clock_timestamp()::text), 1, 7));
    while exists (select 1 from public.marketers x where upper(x.ref_code) = rc) loop
      rc := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 7));
    end loop;
    insert into public.marketers(email, name, ref_code, status)
    values (me, nm, rc, 'approved')
    on conflict (email) do nothing;
    select * into r from public.marketers m where lower(m.email) = me limit 1;
  end if;

  return jsonb_build_object(
    'id', r.id, 'email', r.email, 'name', r.name, 'phone', r.phone,
    'ref_code', r.ref_code, 'status', r.status,
    'orders_count', r.orders_count, 'clicks_count', r.clicks_count,
    'pending_commission', r.pending_commission,
    'confirmed_commission', r.confirmed_commission,
    'paid_commission', r.paid_commission,
    'created_at', r.created_at,
    'pay_wallet', r.pay_wallet, 'pay_instapay', r.pay_instapay,
    'pay_bank', r.pay_bank, 'pay_bank_name', r.pay_bank_name, 'pay_holder', r.pay_holder);
end $fn$;
grant execute on function public.my_ensure_marketer() to authenticated;

-- ---------------------------------------------------------------------------
-- 4) منتج واحد بكل تفاصيله (لمودال التعديل في لوحة الأدمن)
-- ---------------------------------------------------------------------------
create or replace function public.admin_product(p_uid text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; v jsonb;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  select to_jsonb(x) into v from public.products x where x.uid = p_uid;
  if v is null then return null; end if;
  return jsonb_build_object(
    'uid', v ->> 'uid', 'name', v ->> 'name', 'category', v ->> 'category',
    'price', coalesce((v ->> 'price_num')::numeric, 0), 'price_text', v ->> 'price_text',
    'commission', coalesce((v ->> 'commission_num')::numeric, (v ->> 'commission')::numeric, 0),
    'cashback', coalesce((v ->> 'cashback_num')::numeric, 0),
    'cashback_extra', coalesce((v ->> 'cashback_extra_num')::numeric, 0),
    'stock', coalesce((v ->> 'stock_num')::numeric, (v ->> 'stock')::numeric, 0),
    'image_url', coalesce(v ->> 'image_url', v -> 'images' ->> 0),
    'images', coalesce(v -> 'images', '[]'::jsonb),
    'description', v ->> 'description', 'details', v ->> 'details', 'notes', v ->> 'notes',
    'sizes', coalesce(v -> 'sizes', '[]'::jsonb), 'colors', coalesce(v -> 'colors', '[]'::jsonb),
    'material', v ->> 'material', 'warranty', v ->> 'warranty', 'specs', v -> 'specs',
    'video_url', v ->> 'video_url', 'drive_url', v ->> 'drive_url',
    'active', coalesce((v ->> 'is_active')::boolean, true),
    'hot', coalesce((v ->> 'hot')::boolean, false),
    'rank', coalesce((v ->> 'rank_num')::numeric, 999),
    'short_code', v ->> 'short_code', 'updated_at', v ->> 'updated_at');
end $fn$;
grant execute on function public.admin_product(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) حفظ منتج كامل (إضافة أو تعديل) — بيبني الأعمدة من السكيما الحقيقية
-- ---------------------------------------------------------------------------
create or replace function public.admin_product_save(p_uid text default null, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  me text; uid2 text; newp boolean;
  pairs jsonb := '{}'::jsonb;
  c_list text; v_list text; set_list text; v_sql text;
  v_num numeric; v_txt text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'bad payload'; end if;

  newp := coalesce(trim(coalesce(p_uid, '')), '') = '';
  uid2 := case when newp
               then coalesce(nullif(trim(coalesce(p ->> 'uid', '')), ''),
                             'adm-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
               else p_uid end;

  if newp then
    if coalesce(trim(coalesce(p ->> 'name', '')), '') = '' then raise exception 'اسم المنتج مطلوب'; end if;
    pairs := pairs || jsonb_build_object('uid', quote_literal(uid2));
    /* لو الأعمدة دي موجودة في السكيما الحقيقية بتتملى، ولو مش موجودة بتتشال تلقائي */
    pairs := pairs || jsonb_build_object('id', quote_literal(uid2));
    pairs := pairs || jsonb_build_object('plat', quote_literal('lang'));
    /* platform مرتبط بجدول platforms — بناخد قيمة موجودة فعلًا */
    pairs := pairs || jsonb_build_object('platform',
      coalesce((select quote_literal(x.platform) from public.products x
                 where nullif(trim(coalesce(x.platform, '')), '') is not null limit 1),
               quote_literal('store')));
    pairs := pairs || jsonb_build_object('ext_id', quote_literal(uid2));
    pairs := pairs || jsonb_build_object('source_status', quote_literal('active'));
    pairs := pairs || jsonb_build_object('name', quote_literal(trim(p ->> 'name')));
  elsif p ? 'name' then
    pairs := pairs || jsonb_build_object('name', coalesce(quote_literal(nullif(trim(coalesce(p ->> 'name', '')), '')), 'null'));
  end if;

  -- نصوص
  foreach v_txt in array array['category','description','details','notes','material','warranty','video_url','drive_url','image_url'] loop
    if p ? v_txt then
      pairs := pairs || jsonb_build_object(v_txt, coalesce(quote_literal(nullif(trim(coalesce(p ->> v_txt, '')), '')), 'null'));
    end if;
  end loop;

  -- أرقام
  foreach v_txt in array array['price','commission','cashback','cashback_extra','stock','rank'] loop
    if p ? v_txt and nullif(trim(coalesce(p ->> v_txt, '')), '') is not null then
      v_num := (p ->> v_txt)::numeric;
      pairs := pairs || jsonb_build_object(v_txt, coalesce(quote_literal(v_num), '0'));
      if v_txt = 'price' then
        pairs := pairs || jsonb_build_object('price_num', quote_literal(v_num));
        pairs := pairs || jsonb_build_object('price_text', quote_literal(trim(to_char(v_num, 'FM999999990')) || ' جنيه'));
      end if;
      if v_txt = 'commission' then
        pairs := pairs || jsonb_build_object('commission_num', quote_literal(v_num));
        pairs := pairs || jsonb_build_object('commission', quote_literal(v_num));
      end if;
      if v_txt = 'cashback' then
        pairs := pairs || jsonb_build_object('cashback_num', quote_literal(v_num));
      end if;
      if v_txt = 'cashback_extra' then
        pairs := pairs || jsonb_build_object('cashback_extra_num', quote_literal(v_num));
      end if;
      if v_txt = 'stock' then
        pairs := pairs || jsonb_build_object('stock_num', quote_literal(v_num));
        pairs := pairs || jsonb_build_object('stock', quote_literal(v_num::int));
      end if;
      if v_txt = 'rank' then
        pairs := pairs || jsonb_build_object('rank_num', quote_literal(v_num));
      end if;
    end if;
  end loop;

  -- مصفوفات
  foreach v_txt in array array['images','sizes','colors'] loop
    if jsonb_typeof(p -> v_txt) = 'array' then
      pairs := pairs || jsonb_build_object(v_txt, quote_literal((p -> v_txt)::text) || '::jsonb');
    end if;
  end loop;

  -- منطقي
  if p ? 'active' then
    pairs := pairs || jsonb_build_object('is_active', case when (p ->> 'active')::boolean then 'true' else 'false' end);
  end if;
  if p ? 'hot' then
    pairs := pairs || jsonb_build_object('hot', case when (p ->> 'hot')::boolean then 'true' else 'false' end);
  end if;

  -- كود اللينك القصير لو موجود العمود
  if newp then
    pairs := pairs || jsonb_build_object('short_code', quote_literal(upper(substr(md5(uid2), 1, 6))));
  end if;
  pairs := pairs || jsonb_build_object('updated_at', 'now()');

  if newp then
    select string_agg(format('%I', e.key), ', ' order by e.key),
           string_agg(e.value, ', ' order by e.key)
      into c_list, v_list
      from jsonb_each_text(pairs) e
     where e.key = any (public._prod_cols());
    if coalesce(c_list, '') = '' then raise exception 'products table has no writable columns'; end if;
    v_sql := format('insert into public.products (%s) values (%s)', c_list, v_list);
    execute v_sql;
  else
    select string_agg(format('%I = %s', e.key, e.value), ', ' order by e.key)
      into set_list
      from jsonb_each_text(pairs) e
     where e.key = any (public._prod_cols());
    if coalesce(set_list, '') = '' then raise exception 'nothing to update'; end if;
    execute format('update public.products set %s where uid = %L', set_list, uid2);
    if not found then raise exception 'product not found'; end if;
  end if;

  return public.admin_product(uid2);
end $fn$;
grant execute on function public.admin_product_save(text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) حذف منتج كامل (وبينضّف نسخ المسوّقين وصفحات العرض والتقييمات)
--    الطلبات القديمة بتفضل زي ما هي (تاريخ، مفيش فقد بيانات مالية)
-- ---------------------------------------------------------------------------
create or replace function public.admin_product_delete(p_uid text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; mk bigint := 0; n_lp bigint := 0;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  if coalesce(trim(p_uid), '') = '' then raise exception 'uid required'; end if;
  if not exists (select 1 from public.products where uid = p_uid) then raise exception 'product not found'; end if;

  if to_regclass('public.landing_pages') is not null then
    delete from public.landing_pages l
     where l.product_id in (select id from public.marketer_products where source_uid = p_uid);
    get diagnostics n_lp = row_count;
  end if;

  if to_regclass('public.marketer_products') is not null then
    delete from public.marketer_products where source_uid = p_uid;
    get diagnostics mk = row_count;
  end if;

  if to_regclass('public.reviews') is not null then
    execute 'delete from public.reviews where product_uid = $1' using p_uid;
  end if;
  if to_regclass('public.likes') is not null then
    execute 'delete from public.likes where product_id = $1' using p_uid;
  end if;

  delete from public.products where uid = p_uid;

  return jsonb_build_object('ok', true, 'marketer_copies', mk, 'landing_pages', n_lp);
end $fn$;
grant execute on function public.admin_product_delete(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) المسوّقين (أرقامهم) + حذف مسوّق بكل متجره
-- ---------------------------------------------------------------------------
create or replace function public.admin_marketers(p_query text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; q text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  q := lower(nullif(trim(coalesce(p_query, '')), ''));

  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', m.id, 'email', m.email, 'name', m.name, 'phone', m.phone,
             'ref_code', m.ref_code, 'status', m.status, 'created_at', m.created_at,
             'orders', coalesce(o.cnt, 0), 'delivered', coalesce(o.dlv, 0),
             'revenue', coalesce(o.rev, 0), 'products', coalesce(pr.cnt, 0),
             'confirmed_commission', coalesce(c.conf, 0),
             'paid_commission', coalesce(c.paid, 0)) order by coalesce(o.rev, 0) desc, m.created_at desc)
      from public.marketers m
      left join lateral (
        select count(*)::int as cnt,
               count(*) filter (where o.status in ('تم التسليم', 'delivered', 'مكتمل'))::int as dlv,
               coalesce(sum(o.total) filter (where o.status in ('تم التسليم', 'delivered', 'مكتمل')), 0) as rev
          from public.orders o where o.marketer_ref = m.ref_code) o on true
      left join lateral (
        select count(*)::int as cnt from public.marketer_products p where p.ref_code = m.ref_code) pr on true
      left join lateral (
        select coalesce(sum(c.amount) filter (where c.status = 'confirmed'), 0) as conf,
               coalesce(sum(c.amount) filter (where c.status = 'paid'), 0) as paid
          from public.commissions c where c.marketer_ref = m.ref_code) c on true
     where q is null or lower(coalesce(m.email, '')) like '%' || q || '%'
        or lower(coalesce(m.name, '')) like '%' || q || '%'
        or upper(coalesce(m.ref_code, '')) like upper('%' || q || '%')), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_marketers(text) to authenticated;

create or replace function public.admin_marketer_delete(p_email text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; rc text; n_pr bigint := 0; n_lp bigint := 0;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  if lower(coalesce(trim(p_email), '')) = me then raise exception 'مش هتحذف حسابك'; end if;

  select ref_code into rc from public.marketers where lower(email) = lower(trim(coalesce(p_email, '')));
  if rc is null then raise exception 'marketer not found'; end if;

  if to_regclass('public.landing_pages') is not null then
    delete from public.landing_pages where ref_code = rc;
    get diagnostics n_lp = row_count;
  end if;
  if to_regclass('public.marketer_products') is not null then
    delete from public.marketer_products where ref_code = rc;
    get diagnostics n_pr = row_count;
  end if;
  if to_regclass('public.marketer_stores') is not null then
    delete from public.marketer_stores where ref_code = rc;
  end if;
  if to_regclass('public.customers') is not null then
    delete from public.customers where ref_code = rc;
  end if;
  if to_regclass('public.notifications') is not null then
    delete from public.notifications where lower(user_email) = lower(trim(p_email));
  end if;
  delete from public.marketers where ref_code = rc;

  return jsonb_build_object('ok', true, 'ref_code', rc, 'products', n_pr, 'landing_pages', n_lp);
end $fn$;
grant execute on function public.admin_marketer_delete(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8) حذف طلب (مع عمولته وكاش باكه وإشعاراته) — للطلبات الوهمية/المكررة
-- ---------------------------------------------------------------------------
create or replace function public.admin_order_delete(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  if not exists (select 1 from public.orders where id = p_id) then raise exception 'order not found'; end if;

  if to_regclass('public.order_messages') is not null then
    delete from public.order_messages where order_id = p_id;
  end if;
  if to_regclass('public.commissions') is not null then
    delete from public.commissions where order_id = p_id;
  end if;
  if to_regclass('public.customer_cashback') is not null then
    delete from public.customer_cashback where order_id = p_id;
  end if;
  delete from public.orders where id = p_id;

  return jsonb_build_object('ok', true);
end $fn$;
grant execute on function public.admin_order_delete(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- 9) admin_products: بيرجّع العمولة والمقاسات/الألوان (للجدول في لوحة الأدمن)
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
     limit 400), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_products(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 10) إصلاح admin_update_product: كان بياخد p_commission من الواجهة
--     ومش موجود في التوقيع → زرار «حفظ» في جدول الإدارة كان بيفشل.
-- ---------------------------------------------------------------------------
drop function if exists public.admin_update_product(text, text, numeric, numeric, numeric, text, boolean);

create or replace function public.admin_update_product(
  p_uid text, p_name text default null, p_price numeric default null, p_stock numeric default null,
  p_cashback numeric default null, p_category text default null, p_active boolean default null,
  p_commission numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; pairs jsonb := '{}'::jsonb; set_list text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;

  if coalesce(trim(coalesce(p_name, '')), '') <> '' then
    pairs := pairs || jsonb_build_object('name', quote_literal(trim(p_name)));
  end if;
  if p_price is not null then
    pairs := pairs || jsonb_build_object('price_num', quote_literal(p_price));
    pairs := pairs || jsonb_build_object('price_text', quote_literal(trim(to_char(p_price, 'FM999999990')) || ' جنيه'));
  end if;
  if p_stock is not null then
    pairs := pairs || jsonb_build_object('stock_num', quote_literal(p_stock));
    pairs := pairs || jsonb_build_object('stock', quote_literal(p_stock::int));
  end if;
  if p_commission is not null then
    pairs := pairs || jsonb_build_object('commission_num', quote_literal(p_commission));
    pairs := pairs || jsonb_build_object('commission', quote_literal(p_commission));
  end if;
  if p_cashback is not null then
    pairs := pairs || jsonb_build_object('cashback_num', quote_literal(p_cashback));
  end if;
  if coalesce(trim(coalesce(p_category, '')), '') <> '' then
    pairs := pairs || jsonb_build_object('category', quote_literal(trim(p_category)));
  end if;
  if p_active is not null then
    pairs := pairs || jsonb_build_object('is_active', case when p_active then 'true' else 'false' end);
  end if;
  pairs := pairs || jsonb_build_object('updated_at', 'now()');

  select string_agg(format('%I = %s', e.key, e.value), ', ' order by e.key)
    into set_list
    from jsonb_each_text(pairs) e
   where e.key = any (public._prod_cols());
  if coalesce(set_list, '') = '' then raise exception 'nothing to update'; end if;
  execute format('update public.products set %s where uid = %L', set_list, p_uid);

  return jsonb_build_object('ok', true);
end $fn$;
grant execute on function public.admin_update_product(text, text, numeric, numeric, numeric, text, boolean, numeric) to authenticated;
