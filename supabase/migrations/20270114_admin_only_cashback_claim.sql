-- ---------------------------------------------------------------------------
-- 20270114 — (1) أدمن واحد بس + باسورد جديد
--             (2) استلام العميل للكاش باك من لينك عام (بدون تسجيل)
-- آمن: مفيش أي حذف لبيانات المتجر/الطلبات — الحذف الوحيد لصلاحيات أدمن تانية
--       بناءً على طلب صاحب الموقع إن admin@lang.com هو الأدمن الوحيد
-- ---------------------------------------------------------------------------

create extension if not exists pgcrypto with schema extensions;
set search_path = public, extensions, pg_catalog;

-- ---------------------------------------------------------------------------
-- 1) حساب الأدمن الوحيد + الباسورد الجديد
-- ---------------------------------------------------------------------------
do $admin$
declare
  mail text := 'admin@lang.com';
  pw   text := 'ahmed01061959129';
  uid  uuid;
begin
  select u.id into uid from auth.users u where lower(u.email) = mail limit 1;

  if coalesce(uid::text, '') = '' then
    uid := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email,
                            encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', mail,
            extensions.crypt(pw, extensions.gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}'::jsonb,
            '{"full_name":"Admin"}'::jsonb, now(), now());
    begin
      insert into auth.identities (provider_id, user_id, identity_data, provider,
                                   last_sign_in_at, created_at, updated_at)
      values (uid::text, uid,
              jsonb_build_object('sub', uid::text, 'email', mail, 'email_verified', true),
              'email', now(), now(), now());
    exception when others then null;
    end;
  else
    update auth.users u
       set encrypted_password = extensions.crypt(pw, extensions.gen_salt('bf')),
           email_confirmed_at = coalesce(u.email_confirmed_at, now()),
           banned_until       = null,
           updated_at         = now()
     where u.id = uid;
  end if;

  insert into public.app_admins (email) values (mail) on conflict do nothing;

  -- الأدمن الوحيد: نشيل أي إيميل أدمن تاني (مش بيانات أعمال — صلاحية بس)
  delete from public.app_admins a where lower(a.email) <> mail;
end $admin$;

-- ---------------------------------------------------------------------------
-- 2) أعمدة استلام الكاش باك (إضافية فقط)
-- ---------------------------------------------------------------------------
alter table public.customer_cashback add column if not exists claim_method text;
alter table public.customer_cashback add column if not exists claim_at     timestamptz;
alter table public.customer_cashback add column if not exists paid_at      timestamptz;
alter table public.customer_cashback add column if not exists paid_note    text;

-- ---------------------------------------------------------------------------
-- 3) العميل يشوف كاش باكه برقم موبايله (بدون تسجيل)
-- ---------------------------------------------------------------------------
create or replace function public.cust_cb_lookup(p_phone text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare ph text; rows jsonb;
begin
  ph := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if length(ph) <> 11 or left(ph, 2) <> '01' then
    return jsonb_build_object('error', 'اكتب رقم موبايل مصري صحيح (11 رقم يبدأ بـ 01)');
  end if;

  begin perform public.release_customer_cashback(); exception when others then null; end;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', cc.id, 'amount', cc.amount, 'status', cc.status, 'mode', cc.mode,
           'due_at', cc.due_at, 'pay_info', cc.pay_info, 'claim_method', cc.claim_method,
           'claim_at', cc.claim_at, 'created_at', cc.created_at) order by cc.created_at desc), '[]'::jsonb)
    into rows
    from public.customer_cashback cc
   where regexp_replace(coalesce(cc.phone, ''), '\D', '', 'g') = ph
     and cc.amount > 0;

  return jsonb_build_object(
    'ok', true,
    'phone', ph,
    'rows', rows,
    'available', coalesce((select sum(cc.amount) from public.customer_cashback cc
                            where regexp_replace(coalesce(cc.phone,''),'\D','','g') = ph
                              and cc.status = 'available'), 0),
    'pending', coalesce((select sum(cc.amount) from public.customer_cashback cc
                          where regexp_replace(coalesce(cc.phone,''),'\D','','g') = ph
                            and cc.status = 'pending'), 0),
    'paid', coalesce((select sum(cc.amount) from public.customer_cashback cc
                       where regexp_replace(coalesce(cc.phone,''),'\D','','g') = ph
                         and cc.status = 'paid'), 0));
end $fn$;
grant execute on function public.cust_cb_lookup(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) العميل يطلب استلام الكاش باك (بيسجّل طريقة الاستلام + بياناته)
-- ---------------------------------------------------------------------------
create or replace function public.cust_cb_claim(p_phone text, p_method text, p_info text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare ph text; m text; info text; n int; amt numeric;
begin
  ph := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if length(ph) <> 11 or left(ph, 2) <> '01' then
    return jsonb_build_object('error', 'رقم الموبايل مش صحيح');
  end if;

  m := lower(trim(coalesce(p_method, '')));
  if m not in ('wallet', 'instapay', 'bank', 'voucher') then
    return jsonb_build_object('error', 'اختار طريقة استلام');
  end if;

  info := trim(coalesce(p_info, ''));
  if length(info) < 5 then
    return jsonb_build_object('error', 'اكتب رقم المحفظة/انستا باي أو بيانات الحساب');
  end if;

  begin perform public.release_customer_cashback(); exception when others then null; end;

  update public.customer_cashback cc
     set claim_method = m, claim_at = now(), pay_info = info, updated_at = now()
   where regexp_replace(coalesce(cc.phone, ''), '\D', '', 'g') = ph
     and cc.status = 'available';
  get diagnostics n = row_count;

  select coalesce(sum(cc.amount), 0) into amt
    from public.customer_cashback cc
   where regexp_replace(coalesce(cc.phone, ''), '\D', '', 'g') = ph
     and cc.claim_at is not null and cc.status = 'available';

  if n = 0 then
    return jsonb_build_object('ok', false, 'empty', true,
      'message', 'مفيش كاش باك متاح للرقم ده دلوقتي — الكاش باك بيتاح بعد 14 يوم من تسليم الأوردر.');
  end if;

  return jsonb_build_object('ok', true, 'rows', n, 'amount', amt,
    'message', 'تم تسجيل طلب استلام الكاش باك ✅ هنحوّلك على ' || info || ' قريب.');
end $fn$;
grant execute on function public.cust_cb_claim(text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) الأدمن يعلّم الكاش باك كمدفوع
-- ---------------------------------------------------------------------------
create or replace function public.admin_mark_cb_paid(p_id bigint, p_paid boolean default true)
returns boolean language plpgsql security definer set search_path = public as $fn$
declare me text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  update public.customer_cashback
     set status = case when coalesce(p_paid, true) then 'paid' else 'available' end,
         paid_at = case when coalesce(p_paid, true) then now() else null end,
         updated_at = now()
   where id = p_id;
  return true;
end $fn$;
grant execute on function public.admin_mark_cb_paid(bigint, boolean) to authenticated;


-- ---------------------------------------------------------------------------
-- 6) نسخة admin_customer_cashback اللي بترجّع بيانات الاستلام (id/طريقة/تاريخ)
-- ---------------------------------------------------------------------------
create or replace function public.admin_customer_cashback(p_query text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; q text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  begin perform public.release_customer_cashback(); exception when others then null; end;
  q := lower(nullif(trim(coalesce(p_query, '')), ''));
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id',            cc.id,
             'order_id',      cc.order_id,
             'order_no',      coalesce(oj.o ->> 'order_no', oj.o ->> 'short_code', left(coalesce(oj.o ->> 'id', ''), 8)),
             'phone',         cc.phone,
             'amount',        cc.amount,
             'mode',          cc.mode,
             'status',        cc.status,
             'pay_info',      cc.pay_info,
             'claim_method',  cc.claim_method,
             'claim_at',      cc.claim_at,
             'paid_at',       cc.paid_at,
             'due_at',        cc.due_at,
             'customer_name', oj.o ->> 'customer_name',
             'marketer_ref',  oj.o ->> 'marketer_ref',
             'created_at',    cc.created_at)
           order by cc.created_at desc)
      from public.customer_cashback cc
      left join (select to_jsonb(x) as o from public.orders x) oj
             on (oj.o ->> 'id') = cc.order_id::text
     where cc.amount > 0
       and (q is null
            or lower(coalesce(cc.phone, '')) like '%' || q || '%'
            or lower(coalesce(oj.o ->> 'customer_name', '')) like '%' || q || '%'
            or lower(coalesce(oj.o ->> 'marketer_ref', '')) like '%' || q || '%')
     limit 500), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_customer_cashback(text) to authenticated;

select 'ok: admin only + cashback claim' as done;
