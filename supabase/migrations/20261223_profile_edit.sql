-- ============================================================================
-- 20261223 — المسوّق يقدر يعدّل بياناته ويضيف رقمه (إضافي فقط)
-- ============================================================================
alter table public.marketers add column if not exists whatsapp text;
alter table public.marketers add column if not exists gov text;
alter table public.marketers add column if not exists city text;

create or replace function public.my_profile_full()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; r public.marketers;
begin
  me := lower(coalesce(public.my_email(), ''));
  if me = '' then raise exception 'login required'; end if;
  select * into r from public.marketers m where lower(m.email) = me limit 1;
  if r.id is null then return null; end if;
  return jsonb_build_object(
    'email', r.email, 'name', r.name, 'phone', r.phone, 'whatsapp', r.whatsapp,
    'gov', r.gov, 'city', r.city, 'ref_code', r.ref_code, 'status', r.status,
    'orders_count', r.orders_count, 'clicks_count', r.clicks_count,
    'pending_commission', r.pending_commission, 'confirmed_commission', r.confirmed_commission,
    'paid_commission', r.paid_commission, 'created_at', r.created_at);
end $fn$;
grant execute on function public.my_profile_full() to authenticated;

create or replace function public.my_save_profile(p_name text, p_phone text, p_whatsapp text,
                                                 p_gov text, p_city text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; ph text; wa text; md jsonb;
begin
  me := lower(coalesce(public.my_email(), ''));
  if me = '' then raise exception 'login required'; end if;

  ph := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  wa := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  if ph <> '' and ph !~ '^01[0-9]{9}$' then raise exception 'رقم الموبايل لازم 11 رقم ويبدأ بـ 01'; end if;
  if wa <> '' and wa !~ '^01[0-9]{9}$' then raise exception 'رقم الواتساب لازم 11 رقم ويبدأ بـ 01'; end if;

  update public.marketers
     set name = coalesce(nullif(trim(p_name), ''), name),
         phone = nullif(ph, ''),
         whatsapp = nullif(wa, ''),
         gov = nullif(trim(coalesce(p_gov, '')), ''),
         city = nullif(trim(coalesce(p_city, '')), ''),
         updated_at = now()
   where lower(email) = me;

  -- نفس البيانات في ميتاداتا الحساب (تظهر في الهيدر والطلبات)
  md := '{}'::jsonb;
  if nullif(trim(p_name), '') is not null then md := md || jsonb_build_object('full_name', trim(p_name)); end if;
  if ph <> '' then md := md || jsonb_build_object('phone', ph); end if;
  if wa <> '' then md := md || jsonb_build_object('whatsapp', wa); end if;
  if nullif(trim(coalesce(p_gov, '')), '') is not null then md := md || jsonb_build_object('gov', trim(p_gov)); end if;
  if nullif(trim(coalesce(p_city, '')), '') is not null then md := md || jsonb_build_object('city', trim(p_city)); end if;
  begin
    update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || md
     where lower(email) = me;
  exception when others then null;   -- لو الصلاحية مرفوضة، بيانات المسوّق اتحدثت بالفعل
  end;

  return public.my_profile_full();
end $fn$;
grant execute on function public.my_save_profile(text, text, text, text, text) to authenticated;
