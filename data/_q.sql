-- إعادة تعيين باسورد حساب الأدمن الرئيسي (بناءً على طلب صاحب الموقع)
update auth.users
   set encrypted_password = crypt('753333D', gen_salt('bf')),
       email_confirmed_at = coalesce(email_confirmed_at, now()),
       updated_at = now()
 where lower(email) = 'admin@lang.com';

select 'admin' k, string_agg(lower(email)||' | confirmed='||(email_confirmed_at is not null)::text, ', ') v
from auth.users where lower(email) in ('admin@lang.com','wafferlyx@gmail.com');
