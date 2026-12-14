with t as (
  select table_schema, table_name from information_schema.tables
  where table_schema in ('public') and table_type='BASE TABLE'
)
select * from (
  select 'notif_cols' k, string_agg(column_name||':'||data_type, ', ' order by ordinal_position) v
  from information_schema.columns where table_schema='public' and table_name='notifications'
  union all
  select 'tables', string_agg(table_name, ',' order by table_name) from t
) x;
