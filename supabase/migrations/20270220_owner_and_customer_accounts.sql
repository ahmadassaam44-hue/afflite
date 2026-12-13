-- ---------------------------------------------------------------------------
-- 20270220 — (1) الحساب الأساسي (owner) يدي صلاحية أدمن ويسحبها
--             (2) حساب عميل منفصل عن حساب المسوّق: رصيد كاش باك + سحب
--                 + طلب منتج + خصم على الأوردرات
-- إضافي فقط — مفيش حذف لأي بيانات متجر/طلبات.
-- ---------------------------------------------------------------------------

-- ===========================================================================
-- 1) صلاحية الأدمن: مالك (owner) + تفويض
-- ===========================================================================
alter table public.app_admins add column if not exists is_owner   boolean not null default false;
alter table public.app_admins add column if not exists granted_by text;
alter table public.app_admins add column if not exists granted_at timestamptz not null default now();

do $owner$
begin
  perform set_config('app.owner_grant', '1', true);

  /* الحساب الأساسي = المالك */
  if exists (select 1 from auth.users u where lower(u.email) = 'admin@lang.com') then
    delete from public.app_admins a where lower(a.email) = 'admin@lang.com';
    insert into public.app_admins (email, is_owner, granted_by, granted_at)
    values ('admin@lang.com', true, 'system', now());
  end if;

  /* لو لسه مفيش مالك: أول أدمن موجود يبقى هو المالك */
  if not exists (select 1 from public.app_admins where is_owner) then
    update public.app_admins a
       set is_owner = true
     where a.email = (select a2.email from public.app_admins a2 order by a2.email limit 1);
  end if;
end $owner$;

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = public as $fn$
  select exists (select 1 from public.app_admins a
                  where lower(a.email) = public.my_email() and a.is_owner);
$fn$;
grant execute on function public.is_owner() to authenticated;

/* حارس: مفيش حد يغيّر صلاحيات الأدمن غير المالك (الاستثناء لدوال النظام) */
create or replace function public.app_admins_guard()
returns trigger language plpgsql security definer set search_path = public as $fn$
begin
  if coalesce(current_setting('app.owner_grant', true), '') = '1' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if not public.is_owner() then
    raise exception 'only the main account can change admins';
  end if;
  if tg_op = 'DELETE' and coalesce(old.is_owner, false) then
    raise exception 'main account cannot be removed';
  end if;
  if tg_op = 'UPDATE' and coalesce(old.is_owner, false) and not coalesce(new.is_owner, false) then
    raise exception 'main account cannot be demoted';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $fn$;

drop trigger if exists trg_app_admins_guard on public.app_admins;
create trigger trg_app_admins_guard
before insert or update or delete on public.app_admins
for each row execute function public.app_admins_guard();

/* قايمة الأدمن (للمالك والمسؤولين) */
create or replace function public.owner_admins()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; rows jsonb;
begin
  me := public.my_email();
  if not exists (select 1 from public.app_admins a where lower(a.email) = me) then
    raise exception 'not admin';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'email', a.email, 'is_owner', coalesce(a.is_owner, false),
           'granted_by', a.granted_by, 'granted_at', a.granted_at,
           'has_user', exists (select 1 from auth.users u where lower(u.email) = lower(a.email))
         ) order by coalesce(a.is_owner, false) desc, a.email), '[]'::jsonb)
    into rows from public.app_admins a;
  return jsonb_build_object('ok', true, 'is_owner', public.is_owner(), 'admins', rows);
end $fn$;
grant execute on function public.owner_admins() to authenticated;

create or replace function public.owner_grant_admin(p_email text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare mail text;
begin
  if not public.is_owner() then raise exception 'only the main account can grant admin'; end if;
  mail := lower(trim(coalesce(p_email, '')));
  if mail = '' or position('@' in mail) = 0 then raise exception 'اكتب إيميل صح'; end if;
  if not exists (select 1 from auth.users u where lower(u.email) = mail) then
    raise exception 'مفيش حساب مسجل بالإيميل ده — لازم يعمل حساب الأول';
  end if;
  perform set_config('app.owner_grant', '1', true);
  if exists (select 1 from public.app_admins a where lower(a.email) = mail) then
    update public.app_admins a set granted_by = public.my_email(), granted_at = now()
     where lower(a.email) = mail;
  else
    insert into public.app_admins (email, is_owner, granted_by, granted_at)
    values (mail, false, public.my_email(), now());
  end if;
  return public.owner_admins();
end $fn$;
grant execute on function public.owner_grant_admin(text) to authenticated;

create or replace function public.owner_revoke_admin(p_email text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare mail text;
begin
  if not public.is_owner() then raise exception 'only the main account can revoke admin'; end if;
  mail := lower(trim(coalesce(p_email, '')));
  if mail = '' then raise exception 'اكتب الإيميل'; end if;
  if exists (select 1 from public.app_admins a where lower(a.email) = mail and a.is_owner) then
    raise exception 'مينفعش تشيل الأدمن من حسابك الأساسي';
  end if;
  perform set_config('app.owner_grant', '1', true);
  delete from public.app_admins a where lower(a.email) = mail;
  return public.owner_admins();
end $fn$;
grant execute on function public.owner_revoke_admin(text) to authenticated;

-- ===========================================================================
-- 2) حساب عميل (منفصل عن المسوّق): رصيد + سحب + طلب منتج
-- ===========================================================================
create table if not exists public.cust_withdrawals (
  id          bigserial primary key,
  email       text not null,
  phone       text,
  amount      numeric(12,2) not null default 0,
  method      text,
  account     text,
  status      text not null default 'pending',   -- pending | paid | rejected | order
  note        text,
  created_at  timestamptz not null default now(),
  paid_at     timestamptz
);
create index if not exists cust_wd_email_idx on public.cust_withdrawals (lower(email));
alter table public.cust_withdrawals enable row level security;

create table if not exists public.cust_requests (
  id          bigserial primary key,
  email       text not null,
  phone       text,
  title       text not null,
  note        text,
  link        text,
  status      text not null default 'new',       -- new | seen | done | rejected
  created_at  timestamptz not null default now()
);
create index if not exists cust_req_email_idx on public.cust_requests (lower(email));
alter table public.cust_requests enable row level security;

/* رقم العميل: من بروفايله أو من آخر أوردر */
create or replace function public.cust_phone()
returns text language plpgsql security definer set search_path = public as $fn$
declare me text; ph text;
begin
  me := public.my_email();
  if coalesce(me, '') = '' then return ''; end if;
  select public.only_digits(p.data->>'phone') into ph from public.profiles p where lower(p.email) = me;
  if coalesce(ph, '') = '' then
    select public.only_digits(o.customer_phone) into ph
      from public.orders o
     where lower(o.user_email) = me
     order by o.created_at desc limit 1;
  end if;
  return coalesce(ph, '');
end $fn$;
grant execute on function public.cust_phone() to authenticated;

/* بيانات حساب العميل: الرصيد + الأوردرات + طلبات السحب + طلبات المنتجات */
create or replace function public.cust_me()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  me text; ph text; avail numeric := 0; pend numeric := 0; paid numeric := 0; held numeric := 0;
  is_mk boolean := false; nm text; kind text;
begin
  me := public.my_email();
  if coalesce(me, '') = '' then raise exception 'login required'; end if;

  begin perform public.release_customer_cashback(); exception when others then null; end;

  ph := public.cust_phone();
  is_mk := exists (select 1 from public.marketers m where lower(m.email) = me);
  kind := case when is_mk then 'marketer' else 'customer' end;

  select coalesce(sum(cc.amount), 0) into avail
    from public.customer_cashback cc
   where public.only_digits(cc.phone) = ph and cc.status = 'available';
  select coalesce(sum(cc.amount), 0) into pend
    from public.customer_cashback cc
   where public.only_digits(cc.phone) = ph and cc.status not in ('available', 'paid');
  select coalesce(sum(cc.amount), 0) into paid
    from public.customer_cashback cc
   where public.only_digits(cc.phone) = ph and cc.status = 'paid';
  select coalesce(sum(w.amount), 0) into held
    from public.cust_withdrawals w
   where lower(w.email) = me and w.status = 'pending';

  select coalesce(nullif(p.data->>'name', ''), split_part(me, '@', 1)) into nm
    from public.profiles p where lower(p.email) = me;
  nm := coalesce(nm, split_part(me, '@', 1));

  return jsonb_build_object(
    'ok', true,
    'email', me, 'name', nm, 'phone', ph, 'kind', kind,
    'wallet', jsonb_build_object(
      'available', greatest(0, avail - held),
      'pending', pend,
      'held', held,
      'paid', paid,
      'total', avail + pend + paid
    ),
    'orders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id, 'order_no', o.order_no, 'pname', o.pname, 'status', o.status,
        'total', o.total, 'created_at', o.created_at, 'product_id', o.product_id)
        order by o.created_at desc)
      from (select * from public.orders
             where lower(user_email) = me
                or (ph <> '' and public.only_digits(customer_phone) = ph)
             order by created_at desc limit 40) o), '[]'::jsonb),
    'withdrawals', coalesce((
      select jsonb_agg(jsonb_build_object('id', w.id, 'amount', w.amount, 'method', w.method,
        'account', w.account, 'status', w.status, 'note', w.note, 'created_at', w.created_at,
        'paid_at', w.paid_at) order by w.created_at desc)
      from public.cust_withdrawals w where lower(w.email) = me), '[]'::jsonb),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'note', r.note,
        'link', r.link, 'status', r.status, 'created_at', r.created_at) order by r.created_at desc)
      from public.cust_requests r where lower(r.email) = me), '[]'::jsonb)
  );
end $fn$;
grant execute on function public.cust_me() to authenticated;

/* حفظ بيانات العميل (اسم/موبايل) — منفصل عن بيانات المسوّق */
create or replace function public.cust_profile_save(p_name text, p_phone text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; uid uuid; ph text;
begin
  me := public.my_email();
  if coalesce(me, '') = '' then raise exception 'login required'; end if;
  ph := public.only_digits(p_phone);
  if coalesce(length(ph), 0) > 0 and (length(ph) <> 11 or left(ph, 2) <> '01') then
    raise exception 'رقم الموبايل لازم 11 رقم ويبدأ بـ 01';
  end if;
  select u.id into uid from auth.users u where lower(u.email) = me;
  if uid is null then raise exception 'مفيش حساب'; end if;
  insert into public.profiles (id, email, data)
  values (uid, me, jsonb_strip_nulls(jsonb_build_object('name', nullif(trim(coalesce(p_name,'')), ''), 'phone', nullif(ph, ''), 'kind', 'customer')))
  on conflict (id) do update
    set data = coalesce(public.profiles.data, '{}'::jsonb)
               || jsonb_strip_nulls(jsonb_build_object('name', nullif(trim(coalesce(p_name,'')), ''), 'phone', nullif(ph, ''))),
        updated_at = now();
  return public.cust_me();
end $fn$;
grant execute on function public.cust_profile_save(text, text) to authenticated;

/* طلب سحب رصيد */
create or replace function public.cust_withdraw(p_amount numeric, p_method text, p_account text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; ph text; avail numeric := 0; held numeric := 0; amt numeric; meth text; acc text;
begin
  me := public.my_email();
  if coalesce(me, '') = '' then raise exception 'login required'; end if;
  ph := public.cust_phone();
  amt := round(coalesce(p_amount, 0), 2);
  if amt < 50 then raise exception 'أقل مبلغ للسحب 50 ج'; end if;
  meth := coalesce(nullif(trim(p_method), ''), 'wallet');
  acc := trim(coalesce(p_account, ''));
  if length(acc) < 4 then raise exception 'اكتب رقم المحفظة أو انستا باي اللي تستلم عليه'; end if;

  begin perform public.release_customer_cashback(); exception when others then null; end;

  select coalesce(sum(cc.amount), 0) into avail
    from public.customer_cashback cc
   where public.only_digits(cc.phone) = ph and cc.status = 'available';
  select coalesce(sum(w.amount), 0) into held
    from public.cust_withdrawals w where lower(w.email) = me and w.status = 'pending';
  if amt > greatest(0, avail - held) then
    raise exception 'الرصيد المتاح أقل من كده (المتاح % ج)', greatest(0, avail - held);
  end if;

  insert into public.cust_withdrawals (email, phone, amount, method, account, status)
  values (me, ph, amt, meth, acc, 'pending');
  return public.cust_me();
end $fn$;
grant execute on function public.cust_withdraw(numeric, text, text) to authenticated;

/* طلب منتج مش موجود في الموقع */
create or replace function public.cust_request(p_title text, p_note text, p_link text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; t text;
begin
  me := public.my_email();
  if coalesce(me, '') = '' then raise exception 'login required'; end if;
  t := trim(coalesce(p_title, ''));
  if length(t) < 3 then raise exception 'اكتب اسم المنتج اللي عايزه'; end if;
  insert into public.cust_requests (email, phone, title, note, link)
  values (me, public.cust_phone(), t, nullif(trim(coalesce(p_note, '')), ''), nullif(trim(coalesce(p_link, '')), ''));
  return public.cust_me();
end $fn$;
grant execute on function public.cust_request(text, text, text) to authenticated;

/* تسجيل خصم رصيد على أوردر (بيتنادى بعد إنشاء الأوردر) */
create or replace function public.cust_use_balance(p_order_id bigint, p_amount numeric)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; ph text; avail numeric := 0; held numeric := 0; amt numeric;
begin
  me := public.my_email();
  if coalesce(me, '') = '' then raise exception 'login required'; end if;
  ph := public.cust_phone();
  amt := round(coalesce(p_amount, 0), 2);
  if amt <= 0 then return public.cust_me(); end if;
  select coalesce(sum(cc.amount), 0) into avail
    from public.customer_cashback cc
   where public.only_digits(cc.phone) = ph and cc.status = 'available';
  select coalesce(sum(w.amount), 0) into held
    from public.cust_withdrawals w where lower(w.email) = me and w.status = 'pending';
  if amt > greatest(0, avail - held) then raise exception 'الرصيد المتاح أقل من الخصم المطلوب'; end if;
  insert into public.cust_withdrawals (email, phone, amount, method, account, status, note, paid_at)
  values (me, ph, amt, 'order', 'خصم على أوردر #' || p_order_id, 'paid',
          'اتستخدم كخصم على أوردر رقم ' || p_order_id, now());
  return public.cust_me();
end $fn$;
grant execute on function public.cust_use_balance(bigint, numeric) to authenticated;

/* ====== الإدارة: متابعة طلبات السحب وطلبات المنتجات ====== */
create or replace function public.admin_cust_queue()
returns jsonb language plpgsql security definer set search_path = public as $fn$
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  return jsonb_build_object(
    'withdrawals', coalesce((select jsonb_agg(jsonb_build_object(
        'id', w.id, 'email', w.email, 'phone', w.phone, 'amount', w.amount, 'method', w.method,
        'account', w.account, 'status', w.status, 'note', w.note, 'created_at', w.created_at)
        order by w.created_at desc) from public.cust_withdrawals w
      where w.method <> 'order'), '[]'::jsonb),
    'requests', coalesce((select jsonb_agg(jsonb_build_object(
        'id', r.id, 'email', r.email, 'phone', r.phone, 'title', r.title, 'note', r.note,
        'link', r.link, 'status', r.status, 'created_at', r.created_at)
        order by r.created_at desc) from public.cust_requests r), '[]'::jsonb)
  );
end $fn$;
grant execute on function public.admin_cust_queue() to authenticated;

create or replace function public.admin_cust_set(p_kind text, p_id bigint, p_status text, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  if p_kind = 'withdrawal' then
    update public.cust_withdrawals
       set status = coalesce(nullif(trim(p_status), ''), status),
           note = coalesce(nullif(trim(p_note), ''), note),
           paid_at = case when p_status = 'paid' then now() else paid_at end
     where id = p_id;
  elsif p_kind = 'request' then
    update public.cust_requests
       set status = coalesce(nullif(trim(p_status), ''), status),
           note = coalesce(nullif(trim(p_note), ''), note)
     where id = p_id;
  end if;
  return public.admin_cust_queue();
end $fn$;
grant execute on function public.admin_cust_set(text, bigint, text, text) to authenticated;

select 'ok: owner + customer accounts' as done;
