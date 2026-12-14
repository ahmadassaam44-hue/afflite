select column_name, data_type, is_nullable, coalesce(column_default,'') as def
  from information_schema.columns
 where table_schema='public' and table_name='products'
 order by ordinal_position;
