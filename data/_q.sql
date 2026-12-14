select jsonb_build_object(
  'ship', (select pg_get_functiondef('public.admin_save_shipping(text,numeric,text)'::regprocedure)),
  'my_email', (select pg_get_functiondef('public.my_email()'::regprocedure))
) as r;
