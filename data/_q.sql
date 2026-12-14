create table if not exists public._backup_wipe_20270303 (tbl text, data jsonb, at timestamptz default now());

do $$
declare t text; keep text[] := array['admin@lang.com','wafferlyx@gmail.com'];
begin
  foreach t in array array['orders','commissions','payouts','order_messages','cust_requests','cust_withdrawals',
                          'customer_cashback','customers','reviews','tickets','product_requests','bonus_grants',
                          'notifications','marketer_products','marketer_stores','landing_pages','product_hits','product_views']
  loop
    begin
      execute format('insert into public._backup_wipe_20270303(tbl,data) select %L, to_jsonb(x) from public.%I x', t, t);
      execute format('delete from public.%I', t);
    exception when others then null;
    end;
  end loop;
end $$;

/* المسوّقين: نسيب صفوف الأدمن بس */
insert into public._backup_wipe_20270303(tbl,data)
  select 'marketers', to_jsonb(m) from public.marketers m where lower(coalesce(m.email,'')) not in ('admin@lang.com','wafferlyx@gmail.com');
delete from public.marketers where lower(coalesce(email,'')) not in ('admin@lang.com','wafferlyx@gmail.com');

/* البروفايلات والحسابات: نسيب الأدمن بس */
insert into public._backup_wipe_20270303(tbl,data)
  select 'profiles', to_jsonb(p) from public.profiles p where lower(coalesce(p.email,'')) not in ('admin@lang.com','wafferlyx@gmail.com');
delete from public.profiles where lower(coalesce(email,'')) not in ('admin@lang.com','wafferlyx@gmail.com');

insert into public._backup_wipe_20270303(tbl,data)
  select 'auth_users', to_jsonb(u) from auth.users u where lower(u.email) not in ('admin@lang.com','wafferlyx@gmail.com');
delete from auth.users where lower(email) not in ('admin@lang.com','wafferlyx@gmail.com');

select 'after' k,
  (select count(*) from orders)||' orders, '||(select count(*) from marketers)||' marketers, '||
  (select count(*) from customers)||' customers, '||(select count(*) from auth.users)||' users, '||
  (select count(*) from products)||' products, '||(select count(*) from notifications)||' notifs, '||
  (select count(*) from app_admins)||' admins' v;
