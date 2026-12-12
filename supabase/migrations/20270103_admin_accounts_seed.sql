-- ============================================================================
-- 20270103_admin_accounts_seed.sql
-- ضبط حسابات الأدمن: admin@lang.com / amdin@lang.com
-- الباسورد: ahmed123456  (بيتحدّث بأمان — كل حاجة idempotent)
-- آمن: مفيش حذف بيانات — بس تحديث/إضافة الحسابين كأدمن
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;
set search_path = public, extensions, pg_catalog;

do $seed$
declare
  pw text := 'ahmed123456';
  mails text[] := array['admin@lang.com', 'amdin@lang.com'];
  m text; uid uuid; nm text;
begin
  foreach m in array mails loop
    begin
      uid := null;
      select u.id into uid from auth.users u where lower(u.email) = lower(m) limit 1;

      if coalesce(uid::text, '') = '' then
        uid := gen_random_uuid();
        nm := case when lower(m) = 'amdin@lang.com' then 'Admin (amdin)' else 'Admin' end;
        insert into auth.users (instance_id, id, aud, role, email,
                                encrypted_password, email_confirmed_at,
                                raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
        values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', lower(m),
                crypt(pw, gen_salt('bf')), now(),
                '{"provider":"email","providers":["email"]}'::jsonb,
                jsonb_build_object('full_name', nm), now(), now());

        begin
          insert into auth.identities (provider_id, user_id, identity_data, provider,
                                       last_sign_in_at, created_at, updated_at)
          values (uid::text, uid,
                  jsonb_build_object('sub', uid::text, 'email', lower(m), 'email_verified', true),
                  'email', now(), now(), now());
        exception when others then null;
        end;
      else
        update auth.users u
           set encrypted_password = crypt(pw, gen_salt('bf')),
               email_confirmed_at = coalesce(u.email_confirmed_at, now()),
               updated_at = now()
         where u.id = uid;
      end if;

      begin
        insert into public.profiles (id, email, data)
        values (uid, lower(m), jsonb_build_object('name', 'الأدمن'))
        on conflict (id) do nothing;
      exception when others then null;
      end;

      if not exists (select 1 from public.app_admins a where lower(a.email) = lower(m)) then
        insert into public.app_admins (email) values (lower(m));
      end if;

      raise notice 'admin ready: %', m;
    exception when others then
      raise notice 'skip % : %', m, sqlerrm;
    end;
  end loop;
end $seed$;
