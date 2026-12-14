select jsonb_build_object(
  'admins', (select jsonb_agg(jsonb_build_object('email', email, 'is_owner', is_owner, 'len', length(email))) from public.app_admins),
  'fn_ship_src', (select position('not admin' in pg_get_functiondef('public.admin_save_shipping(text,numeric,text)'::regprocedure)) > 0),
  'has_is_admin', (select count(*) from pg_proc where proname = '_is_admin')
) as r;
