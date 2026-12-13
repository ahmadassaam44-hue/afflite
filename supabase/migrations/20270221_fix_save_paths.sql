-- 20270221 — إصلاح مسارات الحفظ اللي كانت بترجع أخطاء في كل الموقع
-- 1) عمود رقم الطلب order_no (دوال العميل/الشحن/التفاصيل كانت بتفشل: column order_no does not exist)
-- 2) admin_set_order_status كانت بتاخد uuid والطلبات معرّفها bigint → تغيير حالة أي طلب كان بيفشل
-- 3) admin_add_product كانت بتكتب على أعمدة مش موجودة (plat, id, stock) → إضافة منتج كانت بترجع خطأ
-- 4) admin_update_product كان لها نسختين بنفس الاسم → "function is not unique" → تعديل المنتج كان بيفشل
-- مفيش حذف لأي بيانات — كله إضافات/تصحيح دوال.

-- ---------------------------------------------------------------- 1) order_no
create or replace function public.orders_touch_order_no() returns trigger
language plpgsql as $f$
begin
  if new.order_no is null then
    new.order_no := new.id;
  end if;
  return new;
end $f$;

do $do$
declare gen_ok boolean := false;
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'orders' and column_name = 'order_no') then
    begin
      execute 'alter table public.orders add column order_no bigint generated always as (id) stored';
      gen_ok := true;
    exception when others then
      gen_ok := false;
    end;
    if not gen_ok then
      execute 'alter table public.orders add column order_no bigint';
      execute 'update public.orders set order_no = id where order_no is null';
      execute 'drop trigger if exists trg_orders_order_no on public.orders';
      execute 'create trigger trg_orders_order_no before insert on public.orders '
              'for each row execute function public.orders_touch_order_no()';
    end if;
  end if;
end $do$;

create index if not exists orders_order_no_idx on public.orders (order_no);

-- ------------------------------------------- 2) حالة الطلب (bigint بدل uuid)
drop function if exists public.admin_set_order_status(uuid, text, text);

create or replace function public.admin_set_order_status(
  p_id bigint, p_status text, p_reason text default null)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $f$
declare me text; st text; rs text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then
    raise exception 'not admin';
  end if;
  st := coalesce(trim(p_status), '');
  rs := nullif(trim(coalesce(p_reason, '')), '');
  if st = '' then raise exception 'status required'; end if;
  if st in ('ملغي', 'مرتجع') and rs is null then
    raise exception 'reason required';
  end if;
  update public.orders
     set status = st,
         status_reason = case when st in ('ملغي', 'مرتجع') then rs else null end,
         status_changed_at = now(),
         status_changed_by = me,
         updated_at = now()
   where id = p_id;
  return true;
end $f$;

grant execute on function public.admin_set_order_status(bigint, text, text) to authenticated, anon;

-- --------------------------------------------- 3) إضافة منتج (أعمدة صحيحة)
create or replace function public.admin_add_product(
  p_name text, p_price numeric, p_image text, p_category text, p_desc text default null)
returns text
language plpgsql
security definer
set search_path = public, auth
as $f$
declare me text; uid_new text; img jsonb; plat text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then
    raise exception 'not admin';
  end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'اسم المنتج مطلوب'; end if;

  uid_new := 'shop#' || replace(gen_random_uuid()::text, '-', '');
  img := case when coalesce(trim(p_image), '') = ''
              then '[]'::jsonb else jsonb_build_array(p_image) end;
  select coalesce((select x.platform from public.products x
                    where nullif(trim(coalesce(x.platform, '')), '') is not null limit 1),
                  'store') into plat;

  insert into public.products (uid, ext_id, platform, short_code, name, category,
                               price_num, price_text, commission_num, stock_num,
                               images, description, is_active, updated_at)
  values (uid_new, uid_new, plat, upper(substr(md5(uid_new), 1, 6)), trim(p_name),
          nullif(trim(coalesce(p_category, '')), ''), coalesce(p_price, 0),
          trim(to_char(coalesce(p_price, 0), 'FM999999990')) || ' جنيه', 0, 100,
          img, nullif(trim(coalesce(p_desc, '')), ''), true, now());
  return uid_new;
end $f$;

grant execute on function public.admin_add_product(text, numeric, text, text, text) to authenticated, anon;

-- -------------------------------- 4) تعديل المنتج: نسخة واحدة بس (الأحدث)
do $dup$
declare r record;
begin
  for r in select p.oid,
                  pg_get_function_identity_arguments(p.oid) as args
             from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and p.proname = 'admin_update_product'
            order by p.oid desc
           offset 1
  loop
    execute format('drop function if exists public.admin_update_product(%s)', r.args);
  end loop;
end $dup$;

-- 5) ترجمة أخطاء السيرفر لبشرى (الدوال بترجع رسائل قصيرة زي not admin)
create or replace function public.err_ar(p_msg text) returns text
language sql immutable as $f$
  select case
    when p_msg is null then 'حصل خطأ غير معروف'
    when p_msg ilike '%only the main account%' then 'الحساب الأساسي بس هو اللي يقدر يعمل ده'
    when p_msg ilike '%not admin%' then 'العملية دي للأدمن بس'
    when p_msg ilike '%login required%' then 'سجّل دخولك الأول'
    when p_msg ilike '%not allowed%' then 'مش مسموح لك بالعملية دي'
    when p_msg ilike '%not found%' then 'العنصر مش موجود'
    when p_msg ilike '%status required%' then 'اختار الحالة الأول'
    when p_msg ilike '%reason required%' then 'اكتب سبب الإلغاء/المرتجع'
    when p_msg ilike '%permission denied%' then 'مش مسموح لك بالعملية دي'
    else p_msg
  end
$f$;

grant execute on function public.err_ar(text) to authenticated, anon;

-- apply-run: 2
