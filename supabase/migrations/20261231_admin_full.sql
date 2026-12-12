-- ============================================================================
-- 20261231_admin_full.sql
-- تحكّم كامل للأدمن: إضافة/تعديل/حذف منتج بكل تفاصيله، حذف مسوّق، حذف طلب.
-- + الأدمن أدمن فقط: ممنوع يدخل لوحة المسوّق.
-- آمن: إضافات فقط (add column if not exists / create or replace).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) تفاصيل المنتج الكاملة (مقاسات/ألوان/ملاحظات/تفاصيل)
-- ---------------------------------------------------------------------------
alter table public.products add column if not exists sizes   jsonb not null default '[]'::jsonb;
alter table public.products add column if not exists colors  jsonb not null default '[]'::jsonb;
alter table public.products add column if not exists details text;
alter table public.products add column if not exists notes   text;

-- ---------------------------------------------------------------------------
-- 2) هل أنا أدمن؟ (بترجع false عادي مش raise — عشان الصفحات تعرف تخفي/تظهر)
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
declare me text; p public.products;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  select * into p from public.products where uid = p_uid;
  if p.uid is null then return null; end if;
  return jsonb_build_object(
    'uid', p.uid, 'name', p.name, 'category', p.category,
    'price', p.price_num, 'price_text', p.price_text,
    'commission', coalesce(p.commission_num, p.commission, 0),
    'cashback', coalesce(p.cashback_num, 0),
    'cashback_extra', coalesce(p.cashback_extra_num, 0),
    'stock', p.stock_num, 'image_url', p.image_url,
    'images', coalesce(p.images, '[]'::jsonb),
    'description', p.description, 'details', p.details, 'notes', p.notes,
    'sizes', coalesce(p.sizes, '[]'::jsonb), 'colors', coalesce(p.colors, '[]'::jsonb),
    'material', p.material, 'warranty', p.warranty, 'specs', p.specs,
    'video_url', p.video_url, 'drive_url', p.drive_url,
    'active', coalesce(p.is_active, true), 'hot', coalesce(p.hot, false),
    'rank', p.rank_num, 'short_code', p.short_code, 'updated_at', p.updated_at);
end $fn$;
grant execute on function public.admin_product(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) حفظ منتج كامل (إضافة أو تعديل) — كل الحقول اللي الموقع بيعرضها
-- ---------------------------------------------------------------------------
create or replace function public.admin_product_save(p_uid text default null, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; uid2 text; nm text; prc numeric; sc text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'bad payload'; end if;

  nm := nullif(trim(coalesce(p ->> 'name', '')), '');
  prc := nullif(p ->> 'price', '')::numeric;

  if coalesce(trim(coalesce(p_uid, '')), '') = '' then
    /* إضافة منتج جديد */
    if nm is null then raise exception 'اسم المنتج مطلوب'; end if;
    uid2 := coalesce(nullif(trim(coalesce(p ->> 'uid', '')), ''), 'adm-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
    sc := upper(substr(md5(uid2 || clock_timestamp()::text), 1, 6));
    while exists (select 1 from public.products x where x.short_code = sc) loop
      sc := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    end loop;

    insert into public.products(
      uid, plat, id, name, category, price_num, price_text, orig_suggested,
      commission, commission_num, cashback_num, cashback_extra_num,
      stock, stock_num, image_url, images, description, details, notes,
      sizes, colors, material, warranty, specs, video_url, drive_url,
      is_active, hot, rank_num, short_code, updated_at)
    values (
      uid2, 'lang', uid2, nm, nullif(trim(coalesce(p ->> 'category', '')), ''),
      coalesce(prc, 0), trim(to_char(coalesce(prc, 0), 'FM999999990')) || ' جنيه', coalesce(prc, 0),
      coalesce(nullif(p ->> 'commission', '')::numeric, 0), coalesce(nullif(p ->> 'commission', '')::numeric, 0),
      coalesce(nullif(p ->> 'cashback', '')::numeric, 0), coalesce(nullif(p ->> 'cashback_extra', '')::numeric, 0),
      coalesce(nullif(p ->> 'stock', '')::numeric, 100)::int, coalesce(nullif(p ->> 'stock', '')::numeric, 100)::int,
      nullif(trim(coalesce(p ->> 'image_url', '')), ''),
      coalesce(case when jsonb_typeof(p -> 'images') = 'array' then p -> 'images' end, '[]'::jsonb),
      p ->> 'description', p ->> 'details', p ->> 'notes',
      coalesce(case when jsonb_typeof(p -> 'sizes') = 'array' then p -> 'sizes' end, '[]'::jsonb),
      coalesce(case when jsonb_typeof(p -> 'colors') = 'array' then p -> 'colors' end, '[]'::jsonb),
      nullif(trim(coalesce(p ->> 'material', '')), ''),
      nullif(trim(coalesce(p ->> 'warranty', '')), ''),
      case when jsonb_typeof(p -> 'specs') = 'object' then p -> 'specs'
           when jsonb_typeof(p -> 'specs') = 'array' then p -> 'specs' end,
      nullif(trim(coalesce(p ->> 'video_url', '')), ''),
      nullif(trim(coalesce(p ->> 'drive_url', '')), ''),
      coalesce((p ->> 'active')::boolean, true), coalesce((p ->> 'hot')::boolean, false),
      coalesce(nullif(p ->> 'rank', '')::numeric, 999), sc, now());
    return public.admin_product(uid2);
  end if;

  /* تعديل منتج موجود */
  update public.products set
    name = coalesce(nm, name),
    category = case when p ? 'category' then nullif(trim(coalesce(p ->> 'category', '')), '') else category end,
    price_num = coalesce(prc, price_num),
    price_text = case when prc is null then price_text else trim(to_char(prc, 'FM999999990')) || ' جنيه' end,
    commission_num = case when p ? 'commission' then coalesce(nullif(p ->> 'commission', '')::numeric, 0) else commission_num end,
    commission = case when p ? 'commission' then coalesce(nullif(p ->> 'commission', '')::numeric, 0) else commission end,
    cashback_num = case when p ? 'cashback' then coalesce(nullif(p ->> 'cashback', '')::numeric, 0) else cashback_num end,
    cashback_extra_num = case when p ? 'cashback_extra' then coalesce(nullif(p ->> 'cashback_extra', '')::numeric, 0) else cashback_extra_num end,
    stock_num = case when p ? 'stock' then coalesce(nullif(p ->> 'stock', '')::numeric, 0)::int else stock_num end,
    stock = case when p ? 'stock' then coalesce(nullif(p ->> 'stock', '')::numeric, 0)::int else stock end,
    image_url = case when p ? 'image_url' then nullif(trim(coalesce(p ->> 'image_url', '')), '') else image_url end,
    images = case when jsonb_typeof(p -> 'images') = 'array' then p -> 'images' else images end,
    description = case when p ? 'description' then p ->> 'description' else description end,
    details = case when p ? 'details' then p ->> 'details' else details end,
    notes = case when p ? 'notes' then p ->> 'notes' else notes end,
    sizes = case when jsonb_typeof(p -> 'sizes') = 'array' then p -> 'sizes' else sizes end,
    colors = case when jsonb_typeof(p -> 'colors') = 'array' then p -> 'colors' else colors end,
    material = case when p ? 'material' then nullif(trim(coalesce(p ->> 'material', '')), '') else material end,
    warranty = case when p ? 'warranty' then nullif(trim(coalesce(p ->> 'warranty', '')), '') else warranty end,
    specs = case when p ? 'specs' then nullif(p -> 'specs', 'null'::jsonb) else specs end,
    video_url = case when p ? 'video_url' then nullif(trim(coalesce(p ->> 'video_url', '')), '') else video_url end,
    drive_url = case when p ? 'drive_url' then nullif(trim(coalesce(p ->> 'drive_url', '')), '') else drive_url end,
    is_active = case when p ? 'active' then coalesce((p ->> 'active')::boolean, true) else is_active end,
    hot = case when p ? 'hot' then coalesce((p ->> 'hot')::boolean, false) else hot end,
    rank_num = case when p ? 'rank' then coalesce(nullif(p ->> 'rank', '')::numeric, 999) else rank_num end,
    updated_at = now()
  where uid = p_uid;

  if not found then raise exception 'product not found'; end if;
  return public.admin_product(p_uid);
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

  delete from public.landing_pages l
   where l.product_id in (select id from public.marketer_products where source_uid = p_uid);
  get diagnostics n_lp = row_count;

  delete from public.marketer_products where source_uid = p_uid;
  get diagnostics mk = row_count;

  delete from public.reviews where product_uid = p_uid;
  delete from public.likes where product_id = p_uid;
  delete from public.products where uid = p_uid;
  if not found then raise exception 'product not found'; end if;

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

  delete from public.landing_pages where ref_code = rc;
  get diagnostics n_lp = row_count;
  delete from public.marketer_products where ref_code = rc;
  get diagnostics n_pr = row_count;
  delete from public.marketer_stores where ref_code = rc;
  delete from public.notifications where lower(user_email) = lower(trim(p_email));
  delete from public.customers where ref_code = rc;
  delete from public.marketers where ref_code = rc;

  return jsonb_build_object('ok', true, 'ref_code', rc, 'products', n_pr, 'landing_pages', n_lp);
end $fn$;
grant execute on function public.admin_marketer_delete(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8) حذف طلب (مع عمولته وإشعاراته) — للطلبات الوهمية/المكررة
-- ---------------------------------------------------------------------------
create or replace function public.admin_order_delete(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;

  delete from public.order_messages where order_id = p_id;
  delete from public.commissions where order_id = p_id;
  delete from public.customer_cashback where order_id = p_id;
  delete from public.orders where id = p_id;
  if not found then raise exception 'order not found'; end if;
  return jsonb_build_object('ok', true);
end $fn$;
grant execute on function public.admin_order_delete(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- 9) admin_products: بيرجّع العمولة كمان (كانت ناقصة → الجدول كان بيظهر 0)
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
             'uid', uid, 'name', name, 'price', price_num, 'stock', stock_num,
             'commission', coalesce(commission_num, commission, 0),
             'cashback', coalesce(cashback_num, 0),
             'category', category, 'active', coalesce(is_active, true), 'updated_at', updated_at,
             'sizes', coalesce(jsonb_array_length(sizes), 0),
             'colors', coalesce(jsonb_array_length(colors), 0),
             'image', (case when jsonb_typeof(images) = 'array' and jsonb_array_length(images) > 0
                            then images ->> 0 else image_url end))
           order by coalesce(rank_num, 999), name)
      from public.products
     where q is null or lower(coalesce(name, '')) like '%' || q || '%'
            or lower(coalesce(category, '')) like '%' || q || '%'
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
declare me text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  update public.products
     set name = coalesce(nullif(trim(p_name), ''), name),
         price_num = coalesce(p_price, price_num),
         price_text = case when p_price is null then price_text else trim(to_char(p_price, 'FM999999990')) || ' جنيه' end,
         stock_num = coalesce(p_stock, stock_num),
         stock = coalesce(p_stock::int, stock),
         commission_num = coalesce(p_commission, commission_num),
         commission = coalesce(p_commission, commission),
         cashback_num = coalesce(p_cashback, cashback_num),
         category = coalesce(nullif(trim(p_category), ''), category),
         is_active = coalesce(p_active, is_active),
         updated_at = now()
   where uid = p_uid;
  return jsonb_build_object('ok', true);
end $fn$;
grant execute on function public.admin_update_product(text, text, numeric, numeric, numeric, text, boolean, numeric) to authenticated;
