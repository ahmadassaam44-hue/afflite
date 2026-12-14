select * from (
select 'site_info' k, left(regexp_replace(p.prosrc,'\s+',' ','g'),1600) v
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='site_info'
union all
select 'save_site', left(regexp_replace(p.prosrc,'\s+',' ','g'),600)
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='admin_save_site'
union all
select 'settings_cols', (select string_agg(column_name||':'||data_type, ', ' order by ordinal_position) from information_schema.columns where table_name='app_settings' and table_schema='public')
) z;
