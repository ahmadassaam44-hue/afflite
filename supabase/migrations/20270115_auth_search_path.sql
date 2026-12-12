-- ---------------------------------------------------------------------------
-- 20270115 — تصليح تسجيل الدخول: GoTrue (supabase_auth_admin) كان search_path=auth
-- والـpgcrypto متسطّب في extensions، فدالة crypt() مش بتتلاقى وقت التحقق من
-- الباسورد، وGoTrue بيرجّع "Database error querying schema" (HTTP 500).
-- الحل: نضيف extensions لمسار البحث بتاع دور المصادقة.
-- ---------------------------------------------------------------------------

create extension if not exists pgcrypto with schema extensions;

do $authfix$
begin
  begin
    execute 'alter role supabase_auth_admin set search_path = auth, extensions, public';
  exception when others then
    raise notice 'alter role failed: %', sqlerrm;
  end;
  begin
    execute 'alter role authenticator set search_path = public, extensions';
  exception when others then null;
  end;
end $authfix$;

select 'ok: auth search_path' as done;
