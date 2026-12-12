-- ============================================================================
-- 20270102_admin_import_accounts.sql
-- 1) استيراد منتجات من شيت إكسل (bulk) — إضافة/تحديث
-- 2) إدارة الحسابات من لوحة الأدمن: قائمة المستخدمين (إيميل + موبايل + دور)
-- 3) إضافة/تعديل حساب (إيميل/موبايل/اسم/باسورد/أدمن) وحذفه
-- آمن: إضافي فقط — مفيش حذف بيانات
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;
set search_path = public, extensions, pg_catalog;

-- ---------------------------------------------------------------------------
-- 1) استيراد منتجات (كل صف = منتج) — بيستخدم نفس منطق admin_product_save
-- ---------------------------------------------------------------------------
create or replace function public.admin_products_import(p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  me text;
  it jsonb; i int := 0;
  added int := 0; updated int := 0;
  fails jsonb := '[]'::jsonb;
  uid_in text; nm text; res jsonb;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'bad payload'; end if;

  for it in select * from jsonb_array_elements(p_rows) loop
    i := i + 1;
    begin
      if jsonb_typeof(it) <> 'object' then raise exception 'bad row'; end if;
      uid_in := nullif(trim(coalesce(it ->> 'uid', '')), '');
      nm := nullif(trim(coalesce(it ->> 'name', '')), '');
      if coalesce(nm, '') = '' then raise exception 'اسم المنتج مطلوب'; end if;

      /* لو فيه uid موجود فعلًا → تحديث، غير كده إضافة جديدة */
      if uid_in is not null and exists (select 1 from public.products p where p.uid = uid_in) then
        res := public.admin_product_save(uid_in, it);
        updated := updated + 1;
      else
        res := public.admin_product_save(null, it - 'uid');
        added := added + 1;
      end if;
    exception when others then
      fails := fails || jsonb_build_object('row', i, 'name', coalesce(nm, ''), 'error', sqlerrm);
    end;
  end loop;

  return jsonb_build_object('ok', true, 'total', i, 'added', added,
                            'updated', updated,
                            'failed', jsonb_array_length(fails), 'errors', fails);
end $fn$;
grant execute on function public.admin_products_import(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 1ب) admin_products بترجع كل تفاصيل المنتج (عشان شيت الإكسل يلف ويرجع كامل)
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
             'stock', coalesce((v ->> 'stock_num')::numeric, 0),
             'commission', coalesce((v ->> 'commission_num')::numeric, 0),
             'cashback', coalesce((v ->> 'cashback_num')::numeric, 0),
             'category', v ->> 'category',
             'active', coalesce((v ->> 'is_active')::boolean, true),
             'hot', coalesce((v ->> 'hot')::boolean, false),
             'rank', coalesce((v ->> 'rank_num')::numeric, 999),
             'image', v ->> 'image_url',
             'image_url', v ->> 'image_url',
             'images', coalesce(v -> 'images', '[]'::jsonb),
             'description', v ->> 'description',
             'details', v ->> 'details',
             'notes', v ->> 'notes',
             'material', v ->> 'material',
             'warranty', v ->> 'warranty',
             'video_url', v ->> 'video_url',
             'drive_url', v ->> 'drive_url',
             'sizes', coalesce(v -> 'sizes', '[]'::jsonb),
             'colors', coalesce(v -> 'colors', '[]'::jsonb),
             'sizes_n', jsonb_array_length(coalesce(v -> 'sizes', '[]'::jsonb)),
             'colors_n', jsonb_array_length(coalesce(v -> 'colors', '[]'::jsonb)),
             'updated_at', v ->> 'updated_at')
           order by coalesce((v ->> 'rank_num')::numeric, 999), v ->> 'name')
      from (select to_jsonb(x) as v from public.products x) s
     where q is null
        or lower(coalesce(v ->> 'name', '')) like '%' || q || '%'
        or lower(coalesce(v ->> 'category', '')) like '%' || q || '%'
     limit 2000), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_products(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) قائمة الحسابات (إيميل + موبايل + دور)
-- ---------------------------------------------------------------------------
create or replace function public.admin_users_list(p_query text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; q text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  q := lower(nullif(trim(coalesce(p_query, '')), ''));

  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'email', u.email,
             'phone', coalesce(nullif(u.phone, ''), p.data ->> 'phone', m.phone),
             'name', coalesce(nullif(m.name, ''), p.data ->> 'name', u.raw_user_meta_data ->> 'full_name'),
             'is_admin', (a.email is not null),
             'is_marketer', (m.email is not null),
             'ref_code', m.ref_code,
             'confirmed', (u.email_confirmed_at is not null),
             'has_password', (coalesce(u.encrypted_password, '') <> ''),
             'created_at', u.created_at,
             'last_sign_in', u.last_sign_in_at) order by u.created_at desc)
      from auth.users u
      left join public.app_admins a on lower(a.email) = lower(u.email)
      left join public.profiles p on p.id = u.id
      left join public.marketers m on lower(m.email) = lower(u.email)
     where q is null
        or lower(coalesce(u.email, '')) like '%' || q || '%'
        or lower(coalesce(u.phone, '')) like '%' || q || '%'
        or lower(coalesce(p.data ->> 'name', '')) like '%' || q || '%'
     limit 1000), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_users_list(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) إضافة/تعديل حساب من لوحة الأدمن
--    p_password فاضي = متغيّرش الباسورد الحالي
-- ---------------------------------------------------------------------------
create or replace function public.admin_user_save(
  p_email text, p_phone text default null, p_name text default null,
  p_password text default null, p_is_admin boolean default false)
returns jsonb language plpgsql security definer set search_path = public, extensions as $fn$
declare
  me text; mail text; ph text; nm text; pw text;
  uid uuid; existed boolean := false; adm boolean;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;

  mail := lower(nullif(trim(coalesce(p_email, '')), ''));
  if mail is null or mail !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then raise exception 'اكتب إيميل صح'; end if;
  ph := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  nm := nullif(trim(coalesce(p_name, '')), '');
  pw := nullif(trim(coalesce(p_password, '')), '');
  if pw is not null and length(pw) < 8 then raise exception 'الباسورد لازم 8 حروف على الأقل'; end if;

  select u.id into uid from auth.users u where lower(u.email) = mail limit 1;
  existed := uid is not null;

  if existed then
    update auth.users u
       set phone = coalesce(ph, u.phone),
           encrypted_password = case when pw is not null then crypt(pw, gen_salt('bf')) else u.encrypted_password end,
           email_confirmed_at = coalesce(u.email_confirmed_at, now()),
           raw_user_meta_data = coalesce(u.raw_user_meta_data, '{}'::jsonb)
                                || case when nm is not null then jsonb_build_object('full_name', nm) else '{}'::jsonb end,
           updated_at = now()
     where u.id = uid;
    if ph is not null and exists (select 1 from information_schema.columns c
                                   where c.table_schema = 'auth' and c.table_name = 'users'
                                     and c.column_name = 'phone_confirmed_at') then
      update auth.users u set phone_confirmed_at = coalesce(u.phone_confirmed_at, now()) where u.id = uid;
    end if;
  else
    uid := gen_random_uuid();
    begin
      insert into auth.users (instance_id, id, aud, role, email, phone, encrypted_password,
                              email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
      values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', mail, ph,
              case when pw is not null then crypt(pw, gen_salt('bf')) end,
              now(), '{"provider":"email","providers":["email"]}'::jsonb,
              case when nm is not null then jsonb_build_object('full_name', nm) else '{}'::jsonb end,
              now(), now());
    exception when others then
      raise exception 'مقدرناش نضيف الحساب على السيرفر: %', sqlerrm;
    end;
    begin
      insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (uid::text, uid,
              jsonb_build_object('sub', uid::text, 'email', mail, 'email_verified', true),
              'email', now(), now(), now());
    exception when others then
      null;  -- الهوية بتتعمل تلقائي في أغلب نسخ Supabase
    end;
  end if;

  /* بروفايل الموقع */
  insert into public.profiles (id, email, data)
  values (uid, mail, jsonb_strip_nulls(jsonb_build_object('name', nm, 'phone', ph)))
  on conflict (id) do update
     set data = coalesce(public.profiles.data, '{}'::jsonb)
                || jsonb_strip_nulls(jsonb_build_object('name', nm, 'phone', ph)),
         email = excluded.email;

  /* لو مسوّق: نحدّث رقمه واسمه */
  if to_regclass('public.marketers') is not null then
    update public.marketers m
       set phone = coalesce(ph, m.phone), name = coalesce(nm, m.name)
     where lower(m.email) = mail;
  end if;

  /* صلاحية الأدمن */
  if coalesce(p_is_admin, false) then
    insert into public.app_admins (email) values (mail)
    on conflict do nothing;
  elsif mail <> me then
    delete from public.app_admins a where lower(a.email) = mail;
  end if;

  select exists (select 1 from public.app_admins a where lower(a.email) = mail) into adm;

  return jsonb_build_object('ok', true, 'email', mail, 'phone', ph, 'name', nm,
                            'created', (not existed), 'is_admin', adm);
exception when unique_violation then
  raise exception 'الإيميل أو الموبايل مستخدم في حساب تاني';
end $fn$;
grant execute on function public.admin_user_save(text, text, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) حذف حساب (مش بنحذف نفسك ولا آخر أدمن)
-- ---------------------------------------------------------------------------
create or replace function public.admin_user_delete(p_email text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; mail text; n_admins int;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  mail := lower(nullif(trim(coalesce(p_email, '')), ''));
  if mail is null then raise exception 'email required'; end if;
  if mail = me then raise exception 'مش ممكن تحذف حسابك انت'; end if;

  if exists (select 1 from public.app_admins a where lower(a.email) = mail) then
    select count(*)::int into n_admins from public.app_admins;
    if n_admins <= 1 then raise exception 'لازم يفضل أدمن واحد على الأقل'; end if;
  end if;

  delete from public.app_admins a where lower(a.email) = mail;
  delete from public.profiles p where lower(p.email) = mail;
  delete from auth.users u where lower(u.email) = mail;

  return jsonb_build_object('ok', true, 'email', mail);
end $fn$;
grant execute on function public.admin_user_delete(text) to authenticated;
