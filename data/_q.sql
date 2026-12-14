select jsonb_build_object(
  'fns_with_jwt_email', (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                         where n.nspname='public' and p.prosrc like '%auth.jwt() ->> ''email''%'),
  'products_save_uses_my_email', (select position('public.my_email()' in pg_get_functiondef('public.admin_products_save(jsonb)'::regprocedure))>0),
  'overview_uses_my_email', (select position('public.my_email()' in pg_get_functiondef('public.admin_overview()'::regprocedure))>0),
  'admins_call_test', (select public.my_email())
) as r;
