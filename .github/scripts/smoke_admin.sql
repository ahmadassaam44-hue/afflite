set request.jwt.claims = '{"email":"admin@lang.com","role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}';
create or replace function public._tmp_smoke() returns jsonb language plpgsql as $fn$
declare r jsonb := '{}'::jsonb; v jsonb;
begin
  begin v := public.admin_products(''); r := r || jsonb_build_object('admin_products', jsonb_array_length(v));
  exception when others then r := r || jsonb_build_object('admin_products_err', sqlerrm); end;
  begin v := public.admin_payouts(); r := r || jsonb_build_object('admin_payouts', jsonb_array_length(coalesce(v,'[]')));
  exception when others then r := r || jsonb_build_object('admin_payouts_err', sqlerrm); end;
  begin v; perform public.admin_faq_list(); r := r || jsonb_build_object('admin_faq_list', 1);
  exception when others then r := r || jsonb_build_object('admin_faq_list_err', sqlerrm); end;
  begin perform public.admin_customer_cashback(''); r := r || jsonb_build_object('admin_customer_cashback', 1);
  exception when others then r := r || jsonb_build_object('cashback_err', sqlerrm); end;
  begin perform public.categories_all(); r := r || jsonb_build_object('categories_all', 1);
  exception when others then r := r || jsonb_build_object('categories_err', sqlerrm); end;
  begin perform public.site_info(); r := r || jsonb_build_object('site_info', 1);
  exception when others then r := r || jsonb_build_object('site_info_err', sqlerrm); end;
  begin perform public.admin_orders(); r := r || jsonb_build_object('admin_orders', 1);
  exception when others then r := r || jsonb_build_object('admin_orders_err', sqlerrm); end;
  begin perform public.admin_customers(null); r := r || jsonb_build_object('admin_customers', 1);
  exception when others then r := r || jsonb_build_object('admin_customers_err', sqlerrm); end;
  begin perform public.admin_marketers(null); r := r || jsonb_build_object('admin_marketers', 1);
  exception when others then r := r || jsonb_build_object('admin_marketers_err', sqlerrm); end;
  begin perform public.admin_overview(); r := r || jsonb_build_object('admin_overview', 1);
  exception when others then r := r || jsonb_build_object('overview_err', sqlerrm); end;
  return r;
end $fn$;
select public._tmp_smoke();
