-- ---------------------------------------------------------------------------
-- 20270111 — نصوص الموقع (هيرو / شحن / دفع / فوتر) + مفاتيح جديدة آمنة
-- إضافي فقط: مفيش حذف ومفيش تغيير على بيانات موجودة
-- ---------------------------------------------------------------------------

insert into public.app_settings(key, value) values
  ('hero_title',  'منتجات بيتية وإلكترونيات بأسعار واضحة'),
  ('hero_sub',    'الدفع عند الاستلام — شحن لكل المحافظات — طلب في دقيقة'),
  ('ship_note',   'الشحن لكل محافظات مصر، والوصول من 1 لـ 3 أيام عمل.'),
  ('pay_note',    'الدفع عند الاستلام — بتدفع للمندوب لما المنتج يوصلك.'),
  ('foot_note',   'شحن لكل المحافظات — دفع عند الاستلام — أسعار واضحة وطلب في دقيقة')
on conflict (key) do nothing;

create or replace function public.site_info()
returns jsonb language sql security definer set search_path = public as $fn$
  select jsonb_build_object(
    'site_name',     coalesce((select value from public.app_settings where key = 'site_name'), 'لانج-lang'),
    'support_wa',    coalesce((select value from public.app_settings where key = 'support_wa'), ''),
    'support_email', coalesce((select value from public.app_settings where key = 'support_email'), ''),
    'site_phone',    coalesce((select value from public.app_settings where key = 'site_phone'), ''),
    'hero_title',    coalesce((select value from public.app_settings where key = 'hero_title'), ''),
    'hero_sub',      coalesce((select value from public.app_settings where key = 'hero_sub'), ''),
    'ship_note',     coalesce((select value from public.app_settings where key = 'ship_note'), ''),
    'pay_note',      coalesce((select value from public.app_settings where key = 'pay_note'), ''),
    'foot_note',     coalesce((select value from public.app_settings where key = 'foot_note'), ''));
$fn$;
grant execute on function public.site_info() to anon, authenticated;

create or replace function public.admin_save_site(p_key text, p_value text)
returns boolean language plpgsql security definer set search_path = public as $fn$
declare me text; k text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  k := trim(coalesce(p_key, ''));
  if k not in ('site_name','support_wa','support_email','site_phone',
               'hero_title','hero_sub','ship_note','pay_note','foot_note') then
    raise exception 'مفتاح غير معروف';
  end if;
  insert into public.app_settings(key, value) values (k, coalesce(p_value, ''))
  on conflict (key) do update set value = excluded.value;
  return true;
end $fn$;
grant execute on function public.admin_save_site(text, text) to authenticated;

select 'ok: site texts' as done;

-- تحديث: تشغيل تلقائي للتحقق من الصفحات (20270122)
