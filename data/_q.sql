select jsonb_build_object(
  'fns_with_jwt_email', (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                         where n.nspname='public' and p.prosrc like '%auth.jwt() ->> ''email''%'),
  'total_admin_fns', (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                      where n.nspname='public' and p.proname like 'admin%'),
  'sample', (select jsonb_agg(p.proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
             where n.nspname='public' and p.proname like 'admin%' limit 20)
) as r;
