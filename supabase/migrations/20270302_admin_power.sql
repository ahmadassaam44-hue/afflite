-- ============================================================================
-- 20270302_admin_power.sql
-- جولة 62:
--   1) أي حد بياخد صلاحية أدمن يقدر يتحكم في الموقع كله —
--      الهوية بتتحدد من الإيميل في التوكن، ولو مش موجود بنجيبه من auth.uid()
--   2) my_email() بقت أقوى (fallback على users table)
--   3) كل الدوال اللي بتستخدم auth.jwt() ->> 'email' مباشرة بتتحول لـ my_email()
--   4) admin_save_shipping بنسخة صريحة تستخدم _is_admin()
-- آمن: create or replace فقط — مفيش أي حذف بيانات
-- ============================================================================

-- 0) دالة موحّدة لمعرفة الأدمن
create or replace function public._is_admin()
returns boolean language sql stable security definer set search_path = public as $fn$
  select exists (
    select 1 from public.app_admins a
     where lower(trim(coalesce(a.email, ''))) = public.my_email()
  )
$fn$;
grant execute on function public._is_admin() to anon, authenticated;

-- 1) my_email: الإيميل من التوكن، ولو مش موجود نجيبه من الحساب نفسه
create or replace function public.my_email()
returns text language sql stable security definer set search_path = public as $fn$
  select lower(coalesce(
    nullif(auth.jwt() ->> 'email', ''),
    (select u.email::text from auth.users u where u.id = auth.uid()),
    ''
  ))
$fn$;
grant execute on function public.my_email() to anon, authenticated;

-- 2) نسخة صريحة من حفظ الشحن
create or replace function public.admin_save_shipping(p_gov text, p_price numeric, p_days text default null)
returns boolean language plpgsql security definer set search_path = public as $fn$
begin
  if not public._is_admin() then raise exception 'not admin'; end if;
  insert into public.shipping_rates(gov, price, days)
  values (trim(p_gov), coalesce(p_price, 0), nullif(trim(coalesce(p_days, '')), ''))
  on conflict (gov) do update
    set price = excluded.price,
        days = coalesce(excluded.days, public.shipping_rates.days);
  return true;
end $fn$;
grant execute on function public.admin_save_shipping(text, numeric, text) to authenticated;

-- 3) أي دالة تانية في public لسه بتقرا الإيميل من التوكن مباشرة → نحوّلها لـ my_email()
do $fix$
declare
  r record;
  src text;
  newsrc text;
begin
  for r in
    select p.oid, p.proname
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname not in ('my_email')
       and p.prosrc like '%auth.jwt()%'
  loop
    begin
      src := pg_get_functiondef(r.oid);
      newsrc := replace(src, 'auth.jwt() ->> ''email''', 'public.my_email()');
      newsrc := replace(newsrc, 'auth.jwt() ->>''email''', 'public.my_email()');
      if newsrc <> src then
        execute newsrc;
      end if;
    exception when others then
      raise notice 'skip % : %', r.proname, sqlerrm;
    end;
  end loop;
end $fix$;

-- 4) تأكيد
select jsonb_build_object(
  'check_20270302', jsonb_build_object(
    'is_admin_fn', (select count(*) from pg_proc where proname = '_is_admin'),
    'my_email_fallback', (select position('auth.uid()' in pg_get_functiondef('public.my_email()'::regprocedure)) > 0),
    'ship_uses_is_admin', (select position('_is_admin' in pg_get_functiondef('public.admin_save_shipping(text,numeric,text)'::regprocedure)) > 0),
    'admins', (select coalesce(jsonb_agg(email), '[]'::jsonb) from public.app_admins)
  )
) as r;
