select * from (
 select 'src_'||p.proname k, left(regexp_replace(p.prosrc,'\s+',' ','g'), 900) v
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in ('orders_notify_marketer','payouts_notify_marketer','notifications_push','products_notify_marketers','notify_admins','admin_notify')
 union all
 select 'users', string_agg(email||'/'||coalesce(raw_user_meta_data->>'full_name','-'), ' | ') from auth.users
 union all
 select 'marketers', (select string_agg(coalesce(email,'-')||':'||coalesce(ref_code,'-'), ' | ') from marketers)
 union all
 select 'customers', (select string_agg(coalesce(email,'-')||':'||coalesce(phone,'-'), ' | ') from customers)
) x;
