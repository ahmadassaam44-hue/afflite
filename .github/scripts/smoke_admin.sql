set request.jwt.claims = '{"email":"admin@lang.com","role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}';
create or replace function public._tmp_smoke() returns jsonb language plpgsql as $fn$
declare r jsonb := '{}'::jsonb; v jsonb;
begin
  begin v := public.admin_products(''); r := r || jsonb_build_object('admin_products', coalesce(jsonb_array_length(v),0));
  exception when others then r := r || jsonb_build_object('admin_products_err', sqlerrm); end;
  begin v := public.admin_payouts(); r := r || jsonb_build_object('admin_payouts', coalesce(jsonb_array_length(v),0));
  exception when others then r := r || jsonb_build_object('admin_payouts_err', sqlerrm); end;
  begin v := public.admin_faq_list(); r := r || jsonb_build_object('admin_faq_list', coalesce(jsonb_array_length(v),0));
  exception when others then r := r || jsonb_build_object('admin_faq_list_err', sqlerrm); end;
  begin v := public.admin_customer_cashback(''); r := r || jsonb_build_object('admin_customer_cashback', coalesce(jsonb_array_length(v),0));
  exception when others then r := r || jsonb_build_object('cashback_err', sqlerrm); end;
  begin v := public.categories_all(); r := r || jsonb_build_object('categories_all', coalesce(jsonb_array_length(v),0));
  exception when others then r := r || jsonb_build_object('categories_err', sqlerrm); end;
  begin v := public.site_info(); r := r || jsonb_build_object('site_info', left(coalesce(v::text,'null'),80));
  exception when others then r := r || jsonb_build_object('site_info_err', sqlerrm); end;
  begin v := public.admin_orders(); r := r || jsonb_build_object('admin_orders', coalesce(jsonb_array_length(v),0));
  exception when others then r := r || jsonb_build_object('admin_orders_err', sqlerrm); end;
  begin v := public.admin_customers(null); r := r || jsonb_build_object('admin_customers', coalesce(jsonb_array_length(v),0));
  exception when others then r := r || jsonb_build_object('admin_customers_err', sqlerrm); end;
  begin v := public.admin_marketers(null); r := r || jsonb_build_object('admin_marketers', coalesce(jsonb_array_length(v),0));
  exception when others then r := r || jsonb_build_object('admin_marketers_err', sqlerrm); end;
  begin v := public.admin_overview(); r := r || jsonb_build_object('admin_overview_products', v -> 'products');
  exception when others then r := r || jsonb_build_object('overview_err', sqlerrm); end;
  begin v := public.admin_stores(); r := r || jsonb_build_object('admin_stores', coalesce(jsonb_array_length(v),0));
  exception when others then r := r || jsonb_build_object('admin_stores_err', sqlerrm); end;
  begin v := public.admin_landings(); r := r || jsonb_build_object('admin_landings', coalesce(jsonb_array_length(v),0));
  exception when others then r := r || jsonb_build_object('admin_landings_err', sqlerrm); end;
  begin v := public.admin_users_list(null); r := r || jsonb_build_object('admin_users_list', coalesce(jsonb_array_length(v),0));
  exception when others then r := r || jsonb_build_object('admin_users_err', sqlerrm); end;
  begin r := r || jsonb_build_object('counts', jsonb_build_object(
      'orders', (select count(*) from public.orders),
      'customer_cashback', (select count(*) from public.customer_cashback),
      'products', (select count(*) from public.products),
      'marketers', (select count(*) from public.marketers),
      'payouts', (select count(*) from public.payouts),
      'bot_faq', (select count(*) from public.bot_faq),
      'settings', (select count(*) from public.app_settings)));
  exception when others then r := r || jsonb_build_object('counts_err', sqlerrm); end;
  begin v := public.admin_cashback_stats(); r := r || jsonb_build_object('cashback_stats', v);
  exception when others then r := r || jsonb_build_object('cashback_stats_err', sqlerrm); end;
  begin v := public.cust_cb_lookup('01000000000'); r := r || jsonb_build_object('cust_cb_lookup', left(v::text, 120));
  exception when others then r := r || jsonb_build_object('cust_cb_lookup_err', sqlerrm); end;
  begin r := r || jsonb_build_object('admins', (select coalesce(jsonb_agg(email), '[]'::jsonb) from public.app_admins));
  exception when others then r := r || jsonb_build_object('admins_err', sqlerrm); end;
  begin r := r || jsonb_build_object('admin_user', (
      select jsonb_build_object('id', u.id::text, 'aud', u.aud, 'role', u.role,
             'instance_ok', u.instance_id::text = '00000000-0000-0000-0000-000000000000',
             'confirmed', u.email_confirmed_at is not null, 'confirmed_at', u.confirmed_at is not null,
             'has_pw', u.encrypted_password is not null,
             'identities', (select count(*) from auth.identities i where i.user_id = u.id))
        from auth.users u where lower(u.email) = 'admin@lang.com' limit 1));
  exception when others then r := r || jsonb_build_object('admin_user_err', sqlerrm); end;
  begin r := r || jsonb_build_object('auth_diag', (select q from (
      select jsonb_build_object('users', (select count(*) from auth.users),
        'identities', (select count(*) from auth.identities),
        'auth_triggers', (select coalesce(jsonb_agg(distinct t.tgname), '[]'::jsonb) from pg_trigger t
             join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'auth' and not t.tgisinternal)) as q) z));
  exception when others then r := r || jsonb_build_object('auth_diag_err', sqlerrm); end;
  begin r := r || jsonb_build_object('emails', (select jsonb_agg(x) from (
      select lower(u.email) as e, count(*) as n from auth.users u group by 1) x));
  exception when others then r := r || jsonb_build_object('emails_err', sqlerrm); end;
  begin r := r || jsonb_build_object('pgcrypto', (
      select jsonb_build_object('schema', e.extnamespace::regnamespace::text, 'version', e.extversion)
        from pg_extension e where e.extname = 'pgcrypto'));
  exception when others then r := r || jsonb_build_object('pgcrypto_err', sqlerrm); end;
  begin r := r || jsonb_build_object('auth_role_cfg', (
      select coalesce(jsonb_agg(rolname || '=' || coalesce(array_to_string(rolconfig, ';'), '')), '[]'::jsonb)
        from pg_roles where rolname in ('supabase_auth_admin', 'authenticator', 'service_role')));
  exception when others then r := r || jsonb_build_object('rolecfg_err', sqlerrm); end;
  begin r := r || jsonb_build_object('auth_funcs', (
      select coalesce(jsonb_agg(p.proname), '[]'::jsonb) from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'auth'));
  exception when others then r := r || jsonb_build_object('authfuncs_err', sqlerrm); end;
  begin r := r || jsonb_build_object('auth_users_cols', (
      select coalesce(jsonb_agg(c.column_name || ':' || c.data_type order by c.ordinal_position), '[]'::jsonb)
        from information_schema.columns c where c.table_schema = 'auth' and c.table_name = 'users'));
  exception when others then r := r || jsonb_build_object('auth_cols_err', sqlerrm); end;
  begin r := r || jsonb_build_object('auth_identities_cols', (
      select coalesce(jsonb_agg(c.column_name || ':' || c.data_type order by c.ordinal_position), '[]'::jsonb)
        from information_schema.columns c where c.table_schema = 'auth' and c.table_name = 'identities'));
  exception when others then r := r || jsonb_build_object('ident_cols_err', sqlerrm); end;
  begin r := r || jsonb_build_object('null_diff', (
      select jsonb_agg(k order by k) from (
        select key as k
          from jsonb_each(to_jsonb((select u from auth.users u where lower(u.email) = 'admin@lang.com' limit 1))) a
         where a.value = 'null'::jsonb
           and (select p.value from jsonb_each(to_jsonb((select u2 from auth.users u2 where u2.email like 'probe_%' limit 1))) p
                 where p.key = a.key limit 1) <> 'null'::jsonb) z));
  exception when others then r := r || jsonb_build_object('null_diff_err', sqlerrm); end;
  begin v := public.ai_status(); r := r || jsonb_build_object('ai_status_ok', true);
  exception when others then r := r || jsonb_build_object('ai_status_err', sqlerrm); end;
  return r;
end $fn$;
select public._tmp_smoke() as smoke;
