select 'overloads' k, string_agg(p.proname||'('||pg_get_function_identity_arguments(p.oid)||')', ' | ') v
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('notifications_push','notify_admins','admin_notify');
