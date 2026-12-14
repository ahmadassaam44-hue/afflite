select * from (
 select 'rls' k, string_agg(c.relname||':rls='||c.relrowsecurity::text, ', ' order by c.relname) v
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relname in ('notifications','orders','commissions','marketers','customers','customer_cashback','profiles')
 union all
 select 'policies', coalesce(string_agg(p.polname||'['||p.polcmd||']'||pg_get_expr(p.polqual, p.polrelid), ' | '),'-')
 from pg_policy p join pg_class c on c.oid=p.polrelid where c.relname='notifications'
 union all
 select 'notif_fns', coalesce(string_agg(p.proname||'('||pg_get_function_identity_arguments(p.oid)||')', ', '),'-')
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.prosrc ilike '%notifications%'
 union all
 select 'counts', (select 'orders='||count(*) from orders)||' '||(select 'marketers='||count(*) from marketers)||' '||
   (select 'customers='||count(*) from customers)||' '||(select 'commissions='||count(*) from commissions)||' '||
   (select 'products='||count(*) from products)||' '||(select 'notifications='||count(*) from notifications)||' '||
   (select 'auth_users='||count(*) from auth.users)||' '||(select 'profiles='||count(*) from profiles)
) x;
