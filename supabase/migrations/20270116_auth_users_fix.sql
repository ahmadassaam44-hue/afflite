-- ---------------------------------------------------------------------------
-- 20270116 — تصليح تسجيل الدخول للحسابات اللي اتزرعت بـSQL:
-- أعمدة التوكنات في auth.users كانت NULL، وGoTrue بيقراها كنص غير nullable
-- فبيرجّع "Database error querying schema" (HTTP 500) بدل ما يدخل.
-- الحل: نخلّي القيم '' زي ما GoTrue بيعمل (بدون أي تغيير في الباسورد أو البيانات)
-- ---------------------------------------------------------------------------

update auth.users
   set confirmation_token       = coalesce(confirmation_token, ''),
       email_change             = coalesce(email_change, ''),
       email_change_token_new   = coalesce(email_change_token_new, ''),
       email_change_token_current = coalesce(email_change_token_current, ''),
       recovery_token           = coalesce(recovery_token, ''),
       reauthentication_token   = coalesce(reauthentication_token, ''),
       phone_change             = coalesce(phone_change, ''),
       phone_change_token       = coalesce(phone_change_token, ''),
       email_change_confirm_status = coalesce(email_change_confirm_status, 0),
       is_sso_user              = coalesce(is_sso_user, false),
       is_anonymous             = coalesce(is_anonymous, false),
       is_super_admin           = coalesce(is_super_admin, false),
       aud                      = coalesce(aud, 'authenticated'),
       role                     = coalesce(role, 'authenticated'),
       raw_app_meta_data        = coalesce(raw_app_meta_data, '{"provider":"email","providers":["email"]}'::jsonb),
       raw_user_meta_data       = coalesce(raw_user_meta_data, '{}'::jsonb)
 where confirmation_token is null
    or email_change is null
    or email_change_token_new is null
    or recovery_token is null
    or email_change_token_current is null
    or reauthentication_token is null
    or phone_change is null
    or phone_change_token is null
    or email_change_confirm_status is null
    or is_sso_user is null
    or is_anonymous is null
    or aud is null
    or role is null
    or raw_app_meta_data is null
    or raw_user_meta_data is null;

-- تأكيد إن الحسابات عندها identity من نوع email (مطلوب لبعض عمليات GoTrue)
insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select u.id::text, u.id,
       jsonb_build_object('sub', u.id::text, 'email', lower(u.email), 'email_verified', true),
       'email', now(), now(), now()
  from auth.users u
 where coalesce(u.email, '') <> ''
   and not exists (select 1 from auth.identities i where i.user_id = u.id)
on conflict do nothing;

select 'ok: auth users normalized' as done;

-- تحديث: تشغيل تاني بعد إزالة عمود email المولّد
