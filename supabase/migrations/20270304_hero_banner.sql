-- 20270304 — بانر الرئيسية يتحكم فيه الأدمن (صورة/لينك/عناصر تفاعلية)
set search_path = public;

create or replace function public.site_info() returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'site_name', coalesce((select value from public.app_settings where key = 'site_name'), 'لانج-lang'),
    'support_wa', coalesce((select value from public.app_settings where key = 'support_wa'), ''),
    'support_email', coalesce((select value from public.app_settings where key = 'support_email'), ''),
    'site_phone', coalesce((select value from public.app_settings where key = 'site_phone'), ''),
    'hero_title', coalesce((select value from public.app_settings where key = 'hero_title'), ''),
    'hero_sub', coalesce((select value from public.app_settings where key = 'hero_sub'), ''),
    'hero_image', coalesce((select value from public.app_settings where key = 'hero_image'), ''),
    'hero_link', coalesce((select value from public.app_settings where key = 'hero_link'), ''),
    'hero_items', coalesce((select value from public.app_settings where key = 'hero_items'), ''),
    'ship_note', coalesce((select value from public.app_settings where key = 'ship_note'), ''),
    'pay_note', coalesce((select value from public.app_settings where key = 'pay_note'), ''),
    'foot_note', coalesce((select value from public.app_settings where key = 'foot_note'), ''),
    'free_ship_min', coalesce((select value from public.app_settings where key = 'free_ship_min'), '0')
  );
$$;

create or replace function public.admin_save_site(p_key text, p_value text) returns boolean
language plpgsql security definer set search_path = public as $$
declare me text; k text;
begin
  me := lower(coalesce(public.my_email(), ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  k := trim(coalesce(p_key, ''));
  if k not in ('site_name','support_wa','support_email','site_phone','hero_title','hero_sub',
               'hero_image','hero_link','hero_items','ship_note','pay_note','foot_note','free_ship_min') then
    raise exception 'مفتاح غير معروف';
  end if;
  insert into public.app_settings(key, value) values (k, coalesce(p_value, ''))
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return true;
end $$;

grant execute on function public.site_info() to anon, authenticated;
