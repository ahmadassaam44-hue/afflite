-- ---------------------------------------------------------------------------
-- 20270117 — تنظيف حسابات الاختبار اللي اتعملت من فحوصات الدخول (probe_%@example.com)
-- مفيش أي لمس لحسابات المستخدمين الحقيقية
-- ---------------------------------------------------------------------------

delete from auth.identities i
 using auth.users u
 where i.user_id = u.id and u.email like 'probe\_%@example.com' escape '\';

delete from auth.users u where u.email like 'probe\_%@example.com' escape '\';

select 'ok: probe cleanup' as done;
