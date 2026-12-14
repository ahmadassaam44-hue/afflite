delete from public.products where uid = 'demo-admin-landing';
select 'products' k, count(*)::text v from public.products;
