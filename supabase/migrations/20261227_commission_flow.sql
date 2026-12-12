-- ============================================================================
-- 20261227 — ضبط دورة العمولة والكاش باك
-- إضافي فقط: مفيش حذف أي بيانات موجودة
--
-- القواعد الجديدة:
--   1) عمولة القطعة عند الأدمن «استرشادية» — المسوّق بيقدر يغيّرها (يزوّد أو يقلّل)
--      والرقم النهائي بيتخزن في orders.comm_unit.
--   2) العمولة بتتأكد فور تسليم الأوردر.
--   3) الكاش باك بيتاح بعد 14 يوم من التسليم (cashback_hold_days).
--   4) كاش باك «للعميل» → المسوّق بيكتب رقم محفظة/انستا باي للعميل (orders.cb_pay_info)
--      وبيتسجّل في customer_cashback لحد ما يحين ميعاده.
--   5) كاش باك «خصم على الأوردر» → بيتخصم من إجمالي الأوردر (cashback_mode = 'discount').
--   6) العميل في الموقع العادي (بدون مسوّق) بيختار كمان: كاش باك لمحفظته أو خصم على الأوردر.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) أعمدة جديدة على الأوردرات
-- ---------------------------------------------------------------------------
alter table public.orders add column if not exists comm_unit numeric;
alter table public.orders add column if not exists cb_pay_info text;

-- ---------------------------------------------------------------------------
-- 2) كاش باك العملاء (الموقع العادي أو كاش باك حوّله المسوّق للعميل)
-- ---------------------------------------------------------------------------
create table if not exists public.customer_cashback (
  id          bigserial primary key,
  order_id    bigint unique references public.orders(id) on delete cascade,
  phone       text,
  amount      numeric not null default 0,
  mode        text not null default 'customer',          -- customer | discount
  status      text not null default 'pending',           -- pending | available | paid | applied
  pay_info    text,                                      -- رقم المحفظة / انستا باي اللي العميل يستلم عليه
  due_at      timestamptz,
  released_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists customer_cashback_status_idx on public.customer_cashback (status, due_at);
create index if not exists customer_cashback_phone_idx on public.customer_cashback (phone);
alter table public.customer_cashback enable row level security;

create or replace function public.release_customer_cashback()
returns integer language plpgsql security definer set search_path = public as $fn$
declare n int;
begin
  update public.customer_cashback
     set status = 'available', released_at = now(), updated_at = now()
   where status = 'pending' and due_at is not null and due_at <= now();
  get diagnostics n = row_count;
  return n;
end $fn$;
grant execute on function public.release_customer_cashback() to authenticated;

-- مزامنة كاش باك العميل مع كل تغيير في الأوردر
create or replace function public.cust_cb_sync()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  qty int; cb numeric := 0; mode text; hold int; delivered boolean; due timestamptz;
begin
  qty := greatest(1, coalesce(new.qty, 1));
  mode := coalesce(nullif(trim(new.cashback_mode), ''), 'self');
  cb := coalesce(new.cashback_amount, 0);
  if cb <= 0 then
    select coalesce(p.cashback_extra_num, 0) * qty into cb
      from public.products p where p.uid::text = coalesce(new.product_id, '') limit 1;
  end if;
  cb := coalesce(cb, 0);

  if mode not in ('customer', 'discount') or cb <= 0 then
    delete from public.customer_cashback where order_id = new.id;
    return new;
  end if;

  delivered := coalesce(new.status, '') in ('تم التسليم', 'delivered', 'مكتمل');
  if coalesce(new.status, '') in ('ملغي', 'cancelled', 'مرتجع', 'returned', 'لا يرد', 'noreply') then
    delete from public.customer_cashback where order_id = new.id;
    return new;
  end if;

  hold := public.cashback_hold_days();
  due := case when delivered and mode = 'customer' then now() + (hold || ' days')::interval else null end;

  insert into public.customer_cashback(order_id, phone, amount, mode, status, pay_info, due_at)
  values (new.id, new.customer_phone, cb, mode,
          case when mode = 'discount' then 'applied' else 'pending' end,
          nullif(trim(coalesce(new.cb_pay_info, '')), ''), due)
  on conflict (order_id) do update
    set phone    = coalesce(excluded.phone, public.customer_cashback.phone),
        amount   = excluded.amount,
        mode     = excluded.mode,
        pay_info = coalesce(excluded.pay_info, public.customer_cashback.pay_info),
        status   = case
                     when excluded.mode = 'discount' then 'applied'
                     when public.customer_cashback.status in ('paid', 'available') then public.customer_cashback.status
                     else 'pending'
                   end,
        due_at   = coalesce(public.customer_cashback.due_at, excluded.due_at),
        updated_at = now();

  return new;
end $fn$;

drop trigger if exists trg_cust_cb_sync on public.orders;
create trigger trg_cust_cb_sync
  after insert or update of status, cashback_mode, cashback_amount, customer_phone, cb_pay_info, qty, product_id
  on public.orders
  for each row execute function public.cust_cb_sync();

-- ---------------------------------------------------------------------------
-- 3) العمولة: بتتأكد فور التسليم + عمولة القطعة اللي المسوّق اختارها
-- ---------------------------------------------------------------------------
create or replace function public.comm_sync()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  ref text; qty int; base numeric := 0; extra numeric := 0; amt numeric := 0;
  cb numeric := 0; mode text; hold int; delivered boolean; st text;
begin
  ref := nullif(trim(coalesce(new.marketer_ref, '')), '');
  if ref is null then
    delete from public.commissions where order_id = new.id;
    return new;
  end if;

  -- إلغاء/مرتجع/لا يرد → العمولة والكاش باك بيتشالوا
  if coalesce(new.status, '') in ('ملغي', 'cancelled', 'مرتجع', 'returned', 'لا يرد', 'noreply') then
    delete from public.commissions where order_id = new.id;
    return new;
  end if;

  qty := greatest(1, coalesce(new.qty, 1));
  delivered := coalesce(new.status, '') in ('تم التسليم', 'delivered', 'مكتمل');
  hold := public.cashback_hold_days();

  -- عمولة القطعة النهائية: رقم المسوّق لو موجود، وإلا الطريقة القديمة (منتج + إضافة)
  if new.comm_unit is not null then
    amt := greatest(coalesce(new.comm_unit, 0), 0) * qty;
  else
    select coalesce(p.commission_num, p.cashback_num, 0) into base
      from public.products p
     where p.uid::text = coalesce(new.product_id, '')
     limit 1;
    base := coalesce(base, 0);
    extra := greatest(coalesce(new.markup, 0), 0) * qty;
    if coalesce(new.commission, 0) > extra then extra := coalesce(new.commission, 0); end if;
    amt := (base * qty) + extra;
  end if;

  -- العمولة بتتأكد أول ما الأوردر يتسلّم
  st := case when delivered then 'confirmed' else 'pending' end;

  if amt > 0 then
    if exists (select 1 from public.commissions where order_id = new.id and type = 'direct') then
      update public.commissions
         set amount = amt, status = st, marketer_ref = ref, updated_at = now(),
             released_at = case when delivered then coalesce(released_at, now()) else null end,
             hold_until  = case when delivered then now() else null end
       where order_id = new.id and type = 'direct';
    else
      insert into public.commissions(order_id, marketer_ref, amount, type, status, hold_until, released_at)
      values (new.id, ref, amt, 'direct', st,
              case when delivered then now() else null end,
              case when delivered then now() else null end);
    end if;
  else
    delete from public.commissions where order_id = new.id and type = 'direct';
  end if;

  -- الكاش باك: للمسوّق | للعميل | خصم على الأوردر
  mode := coalesce(nullif(trim(new.cashback_mode), ''), 'self');
  cb := coalesce(new.cashback_amount, 0);
  if cb <= 0 then
    select coalesce(p.cashback_extra_num, 0) * qty into cb
      from public.products p
     where p.uid::text = coalesce(new.product_id, '')
     limit 1;
  end if;
  cb := coalesce(cb, 0);

  if mode = 'self' and cb > 0 then
    if exists (select 1 from public.commissions where order_id = new.id and type = 'cashback') then
      update public.commissions
         set amount = cb, status = 'pending', marketer_ref = ref, updated_at = now(),
             hold_until = case when delivered then coalesce(hold_until, now() + (hold || ' days')::interval)
                               else null end
       where order_id = new.id and type = 'cashback';
    else
      insert into public.commissions(order_id, marketer_ref, amount, type, status, hold_until)
      values (new.id, ref, cb, 'cashback', 'pending',
              case when delivered then now() + (hold || ' days')::interval else null end);
    end if;
  else
    delete from public.commissions where order_id = new.id and type = 'cashback';
  end if;

  return new;
end $fn$;

drop trigger if exists trg_comm_sync on public.orders;
create trigger trg_comm_sync
  after insert or update of status, commission, markup, qty, marketer_ref, cashback_mode,
                               cashback_amount, comm_unit
  on public.orders
  for each row execute function public.comm_sync();

-- ---------------------------------------------------------------------------
-- 4) المحفظة: العمولة المؤكدة + الكاش باك المنتظر (زي ما هي، بس بالتواريخ الجديدة)
-- ---------------------------------------------------------------------------
create or replace function public.my_wallet()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  me text; rc text; pend numeric := 0; conf numeric := 0; paid numeric := 0; req numeric := 0;
  hold int; cb_pend numeric := 0; cb_conf numeric := 0; cb_avail numeric := 0;
begin
  me := public.my_email();
  rc := public.my_ref_code();
  if coalesce(me, '') = '' then raise exception 'login required'; end if;
  perform public.release_commissions();
  perform public.release_customer_cashback();
  hold := public.cashback_hold_days();
  select coalesce(sum(amount) filter (where status = 'pending'), 0),
         coalesce(sum(amount) filter (where status = 'confirmed'), 0),
         coalesce(sum(amount) filter (where status = 'paid'), 0),
         coalesce(sum(amount) filter (where status = 'pending' and type = 'cashback'), 0),
         coalesce(sum(amount) filter (where status = 'confirmed' and type = 'cashback'), 0)
    into pend, conf, paid, cb_pend, cb_conf
    from public.commissions where marketer_ref = rc;
  select coalesce(sum(amount), 0) into cb_avail
    from public.customer_cashback cc
    join public.orders o on o.id = cc.order_id
   where o.marketer_ref = rc and cc.mode = 'customer' and cc.status in ('available', 'paid');
  select coalesce(sum(amount) filter (where status = 'قيد المراجعة'), 0) into req
    from public.payouts where lower(marketer_email) = me;
  return jsonb_build_object('pending', pend, 'confirmed', conf, 'paid', paid,
                            'withdrawn_pending', req,
                            'available', greatest(conf - paid - req, 0),
                            'cashback_pending', cb_pend, 'cashback_confirmed', cb_conf,
                            'commission_pending', greatest(pend - cb_pend, 0),
                            'commission_confirmed', greatest(conf - cb_conf, 0),
                            'customer_cashback_handled', cb_avail,
                            'hold_days', hold,
                            'ref_code', rc);
end $fn$;
grant execute on function public.my_wallet() to authenticated;

-- ---------------------------------------------------------------------------
-- 5) الأدمن: نظرة على كاش باك العملاء
-- ---------------------------------------------------------------------------
create or replace function public.admin_customer_cashback(p_query text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; q text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then
    raise exception 'not admin';
  end if;
  perform public.release_customer_cashback();
  q := lower(nullif(trim(coalesce(p_query, '')), ''));
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'order_id', cc.order_id, 'order_no', o.order_no, 'phone', cc.phone,
             'amount', cc.amount, 'mode', cc.mode, 'status', cc.status,
             'pay_info', cc.pay_info, 'due_at', cc.due_at,
             'customer_name', o.customer_name, 'marketer_ref', o.marketer_ref,
             'created_at', cc.created_at)
           order by cc.created_at desc)
      from public.customer_cashback cc
      left join public.orders o on o.id = cc.order_id
     where cc.amount > 0
       and (q is null
            or lower(coalesce(cc.phone, '')) like '%' || q || '%'
            or lower(coalesce(o.customer_name, '')) like '%' || q || '%'
            or lower(coalesce(o.marketer_ref, '')) like '%' || q || '%')
     limit 500), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_customer_cashback(text) to authenticated;
