-- ============================================================================
-- 20270301_hide_owner_from_admins.sql
-- جولة 60: حساب الأدمن الرئيسي (owner) ميبانش لأي أدمن تاني
--   * admin_users_list() بترجّع كل الحسابات — كانت بتورّي إيميل المالك
--   * دلوقتي: صفوف المالك مستثناة إلا لو اللي بيستعلم هو نفسه المالك
-- آمن: create or replace فقط
-- ============================================================================

create or replace function public.admin_users_list(p_query text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; q text; owner_me boolean;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  q := lower(nullif(trim(coalesce(p_query, '')), ''));
  owner_me := exists (select 1 from public.app_admins a where lower(a.email) = me and coalesce(a.is_owner, false));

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
     where (q is null
        or lower(coalesce(u.email, '')) like '%' || q || '%'
        or lower(coalesce(u.phone, '')) like '%' || q || '%'
        or lower(coalesce(p.data ->> 'name', '')) like '%' || q || '%')
       /* المالك ميبانش إلا للمالك نفسه */
       and (owner_me or not coalesce(a.is_owner, false))
     limit 1000), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_users_list(text) to authenticated;

-- تأكيد سريع
select jsonb_build_object(
  'check_20270301', jsonb_build_object(
    'owner_hidden', position('owner_me or not coalesce(a.is_owner' in pg_get_functiondef('public.admin_users_list(text)'::regprocedure)) > 0
  )
) as r;
