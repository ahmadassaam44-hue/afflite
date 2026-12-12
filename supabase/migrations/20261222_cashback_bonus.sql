-- ============================================================================
-- 20261222 — كاش باك بعد فترة الاستبدال + اختيار طريقة الكاش باك + البونص
-- إضافي فقط: مفيش حذف أي بيانات
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) فترة الاستبدال (بالأيام) — الكاش باك بيتأكد بعدها
-- ---------------------------------------------------------------------------
insert into public.app_settings(key, value) values ('cashback_hold_days', '14')
on conflict (key) do nothing;

create or replace function public.cashback_hold_days()
returns integer language sql stable security definer set search_path = public as $fn$
  select greatest(0, coalesce(nullif(regexp_replace(coalesce((select value from public.app_settings where key = 'cashback_hold_days'), '14'), '\D', '', 'g'), '')::int, 14));
$fn$;
grant execute on function public.cashback_hold_days() to anon, authenticated;

-- طريقة استلام الكاش باك: self (للمسوّق) | customer (للعميل) | discount (خصم على الأوردر)
alter table public.orders      add column if not exists cashback_mode text not null default 'self';
alter table public.marketers   add column if not exists cashback_mode text not null default 'self';
alter table public.commissions add column if not exists hold_until timestamptz;
alter table public.commissions add column if not exists released_at timestamptz;

create index if not exists commissions_hold_idx on public.commissions (status, hold_until);

-- ---------------------------------------------------------------------------
-- 2) تزامن العمولة: بتتأكد بعد فترة الاستبدال، وبتتشال لو الطلب اتلغي/رجع/لا يرد
--    ولو المسوّق اختار إن الكاش باك للعميل أو خصم على الأوردر → مفيش عمولة ليه
-- ---------------------------------------------------------------------------
create or replace function public.comm_sync()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  ref text; amt numeric := 0; st text; cb numeric := 0; hold int; mode text;
begin
  ref := nullif(trim(coalesce(new.marketer_ref, '')), '');
  if ref is null then return new; end if;

  -- إلغاء نهائي: العمولة بتتشال
  if coalesce(new.status, '') in ('ملغي', 'cancelled', 'مرتجع', 'returned', 'لا يرد', 'noreply') then
    delete from public.commissions where order_id = new.id;
    return new;
  end if;

  mode := coalesce(nullif(trim(new.cashback_mode), ''), 'self');
  if mode in ('customer', 'discount') then
    -- الكاش باك راح للعميل أو اتحسب خصم → مفيش عمولة للمسوّق
    delete from public.commissions where order_id = new.id;
    return new;
  end if;

  hold := public.cashback_hold_days();

  st := case
          when coalesce(new.status, '') in ('تم التسليم', 'delivered', 'مكتمل') then 'pending'
          else 'pending'
        end;

  amt := coalesce(new.commission, 0);
  if amt <= 0 then
    select coalesce(p.cashback_num, p.commission_num, 0) into cb
      from public.products p where p.uid::text = coalesce(new.product_id, '') limit 1;
    amt := coalesce(cb, 0) * greatest(1, coalesce(new.qty, 1));
  end if;

  if exists (select 1 from public.commissions where order_id = new.id) then
    update public.commissions
       set amount = amt, status = st, marketer_ref = ref, updated_at = now(),
           hold_until = case when coalesce(new.status, '') in ('تم التسليم', 'delivered', 'مكتمل')
                             then coalesce(hold_until, now() + (hold || ' days')::interval)
                             else null end
     where order_id = new.id;
  else
    insert into public.commissions(order_id, marketer_ref, amount, type, status, hold_until)
    values (new.id, ref, amt, 'direct', st,
            case when coalesce(new.status, '') in ('تم التسليم', 'delivered', 'مكتمل')
                 then now() + (hold || ' days')::interval else null end);
  end if;
  return new;
end $fn$;

drop trigger if exists trg_comm_sync on public.orders;
create trigger trg_comm_sync
  after insert or update of status, commission, qty, marketer_ref, cashback_mode on public.orders
  for each row execute function public.comm_sync();

-- تحرير العمولات اللي خلصت فترة استبدالها (بيتنادى تلقائيًا من my_wallet)
create or replace function public.release_commissions()
returns integer language plpgsql security definer set search_path = public as $fn$
declare n int;
begin
  update public.commissions
     set status = 'confirmed', released_at = now(), updated_at = now()
   where status = 'pending' and hold_until is not null and hold_until <= now();
  get diagnostics n = row_count;
  return n;
end $fn$;
grant execute on function public.release_commissions() to authenticated, anon;

create or replace function public.my_wallet()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; rc text; pend numeric := 0; conf numeric := 0; paid numeric := 0; req numeric := 0; hold int;
begin
  me := public.my_email();
  rc := public.my_ref_code();
  if coalesce(me, '') = '' then raise exception 'login required'; end if;
  perform public.release_commissions();
  hold := public.cashback_hold_days();
  select coalesce(sum(amount) filter (where status = 'pending'), 0),
         coalesce(sum(amount) filter (where status = 'confirmed'), 0),
         coalesce(sum(amount) filter (where status = 'paid'), 0)
    into pend, conf, paid
    from public.commissions where marketer_ref = rc;
  select coalesce(sum(amount) filter (where status = 'قيد المراجعة'), 0) into req
    from public.payouts where lower(marketer_email) = me;
  return jsonb_build_object('pending', pend, 'confirmed', conf, 'paid', paid,
                            'withdrawn_pending', req,
                            'available', greatest(conf - paid - req, 0),
                            'hold_days', hold,
                            'ref_code', rc);
end $fn$;
grant execute on function public.my_wallet() to authenticated;

-- ---------------------------------------------------------------------------
-- 3) البونص اليومي والشهري على الطلبات المتسلّمة
-- ---------------------------------------------------------------------------
create table if not exists public.bonus_tiers (
  id           bigserial primary key,
  period       text not null check (period in ('daily', 'monthly')),
  orders_needed integer not null,
  amount       numeric(12,2) not null,
  unique (period, orders_needed)
);

-- اليومي: كل 10 طلبات = 5 جنيه لكل طلب لحد 100، وبعدها شرائح أكبر
insert into public.bonus_tiers(period, orders_needed, amount)
select 'daily', n, case when n <= 100 then n * 5
                        when n = 150 then 1000
                        when n = 200 then 2500
                        else n * 5 end
  from generate_series(10, 200, 10) as n
on conflict (period, orders_needed) do nothing;

insert into public.bonus_tiers(period, orders_needed, amount) values
  ('daily', 150, 1000), ('daily', 200, 2500)
on conflict (period, orders_needed) do update set amount = excluded.amount;

-- الشهري
insert into public.bonus_tiers(period, orders_needed, amount) values
  ('monthly', 500, 500), ('monthly', 1000, 1500), ('monthly', 2000, 3000),
  ('monthly', 3000, 4000), ('monthly', 4000, 5000), ('monthly', 5000, 6000),
  ('monthly', 6000, 7000), ('monthly', 7000, 8000), ('monthly', 8000, 9000),
  ('monthly', 9000, 10000), ('monthly', 10000, 12000), ('monthly', 15000, 18000),
  ('monthly', 20000, 25000)
on conflict (period, orders_needed) do update set amount = excluded.amount;

create or replace function public.bonus_tiers_list()
returns jsonb language sql security definer set search_path = public as $fn$
  select coalesce(jsonb_agg(jsonb_build_object('period', period, 'orders', orders_needed, 'amount', amount)
                            order by period, orders_needed), '[]'::jsonb)
    from public.bonus_tiers;
$fn$;
grant execute on function public.bonus_tiers_list() to anon, authenticated;

create or replace function public.my_bonus()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  rc text; d int := 0; m int := 0;
  dt record; mt record; dn record; mn record;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then
    return jsonb_build_object('daily', jsonb_build_object('count', 0, 'amount', 0),
                              'monthly', jsonb_build_object('count', 0, 'amount', 0));
  end if;

  select count(*) into d from public.orders o
   where o.marketer_ref = rc and o.status = 'تم التسليم'
     and coalesce(o.status_changed_at, o.created_at)::date = current_date;

  select count(*) into m from public.orders o
   where o.marketer_ref = rc and o.status = 'تم التسليم'
     and date_trunc('month', coalesce(o.status_changed_at, o.created_at)) = date_trunc('month', now());

  select orders_needed as n, amount as a into dt from public.bonus_tiers
   where period = 'daily' and orders_needed <= d order by orders_needed desc limit 1;
  select orders_needed as n, amount as a into dn from public.bonus_tiers
   where period = 'daily' and orders_needed > d order by orders_needed asc limit 1;
  select orders_needed as n, amount as a into mt from public.bonus_tiers
   where period = 'monthly' and orders_needed <= m order by orders_needed desc limit 1;
  select orders_needed as n, amount as a into mn from public.bonus_tiers
   where period = 'monthly' and orders_needed > m order by orders_needed asc limit 1;

  return jsonb_build_object(
    'daily', jsonb_build_object('count', d, 'tier_orders', coalesce(dt.n, 0), 'amount', coalesce(dt.a, 0),
                                'next_orders', coalesce(dn.n, 0), 'next_amount', coalesce(dn.a, 0)),
    'monthly', jsonb_build_object('count', m, 'tier_orders', coalesce(mt.n, 0), 'amount', coalesce(mt.a, 0),
                                  'next_orders', coalesce(mn.n, 0), 'next_amount', coalesce(mn.a, 0)));
end $fn$;
grant execute on function public.my_bonus() to authenticated;
