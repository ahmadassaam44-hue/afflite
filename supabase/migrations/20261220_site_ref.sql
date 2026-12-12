-- ============================================================================
-- 20261220 — كود تتبع دايم لكل مسوّق + بيانات الموقع (دعم/تواصل) للأدمن
-- إضافي فقط: مفيش حذف أي بيانات
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) ضمان صف المسوّق: أي مستخدم داخل بحسابه بياخد صف + كود تتبع تلقائي
--    (ده اللي بيولّد كود التتبع واللينك القصير في لوحة المسوّق)
-- ---------------------------------------------------------------------------
create or replace function public.my_ensure_marketer()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  me text; nm text; rc text; r public.marketers;
begin
  me := lower(coalesce(public.my_email(), ''));
  if me = '' then raise exception 'login required'; end if;

  select * into r from public.marketers m where lower(m.email) = me limit 1;

  if r.id is null then
    nm := coalesce(nullif(trim(auth.jwt() -> 'user_metadata' ->> 'full_name'), ''),
                   split_part(me, '@', 1));
    rc := upper(substr(md5(me || random()::text || clock_timestamp()::text), 1, 7));
    -- لو الكود اتصادف موجود، نجرب كود تاني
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
-- 2) بيانات الموقع العامة (بتظهر في الهيدر/الفوتر/الدعم)
-- ---------------------------------------------------------------------------
insert into public.app_settings(key, value) values
  ('site_name', 'Daily Store'),
  ('support_wa', ''),
  ('support_email', ''),
  ('site_phone', '')
on conflict (key) do nothing;

create or replace function public.site_info()
returns jsonb language sql security definer set search_path = public as $fn$
  select jsonb_build_object(
    'site_name',     coalesce((select value from public.app_settings where key = 'site_name'), 'Daily Store'),
    'support_wa',    coalesce((select value from public.app_settings where key = 'support_wa'), ''),
    'support_email', coalesce((select value from public.app_settings where key = 'support_email'), ''),
    'site_phone',    coalesce((select value from public.app_settings where key = 'site_phone'), ''));
$fn$;
grant execute on function public.site_info() to anon, authenticated;

create or replace function public.admin_save_site(p_key text, p_value text)
returns boolean language plpgsql security definer set search_path = public as $fn$
declare me text; k text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  k := trim(coalesce(p_key, ''));
  if k not in ('site_name', 'support_wa', 'support_email', 'site_phone') then raise exception 'مفتاح غير معروف'; end if;
  insert into public.app_settings(key, value) values (k, coalesce(p_value, ''))
  on conflict (key) do update set value = excluded.value;
  return true;
end $fn$;
grant execute on function public.admin_save_site(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) تأكيد: كل منتج ليه كود قصير (لو فيه منتج من غير كود)
-- ---------------------------------------------------------------------------
update public.products p
   set short_code = public.gen_short_code()
 where coalesce(p.short_code, '') = '';
