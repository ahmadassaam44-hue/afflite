select 'site_info' k, left(regexp_replace(p.prosrc,'\s+',' ','g'),1500) v
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='site_info'
union all
select 'save_site', left(regexp_replace(p.prosrc,'\s+',' ','g'),700)
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='admin_save_site'
union all
select 'settings_keys', coalesce((select string_agg(distinct k, ', ') from public.app_settings s, lateral (select 1) x(k)),'-');
