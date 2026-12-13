-- 20270222 — إشعارات المسوّقين: كل عملية الأدمن بتروح في نوتفكيشن المسوّق
-- 1) دالة إدخال إشعار (بتمشي بحقوق المالك فمش متأثرة بـ RLS)
-- 2) إشعار عند تغيير حالة أي طلب (وعند وصول طلب جديد)
-- 3) إشعار عند إضافة منتجات جديدة للكتالوج (دفعة واحدة لو الاستيراد بالجملة)
-- 4) إشعار عند البتّ في طلب سحب
-- 5) دالة الأدمن يبعت إشعار لكل المسوّقين أو لواحد بعينه

create or replace function public.notifications_push(p_email text, p_title text, p_body text)
returns void
language plpgsql
security definer
set search_path = public, auth
as $f$
declare em text;
begin
  em := lower(trim(coalesce(p_email, '')));
  if em = '' then return; end if;
  /* بس الحسابات الموجودة فعلًا */
  if not exists (select 1 from auth.users u where lower(u.email) = em) then return; end if;
  insert into public.notifications (user_email, title, body, read)
  values (em, left(coalesce(nullif(trim(p_title), ''), 'إشعار'), 160),
              left(coalesce(p_body, ''), 700), false);
end $f$;

revoke all on function public.notifications_push(text, text, text) from anon, authenticated;

-- ---------------------------------------------------------------- 2) الطلبات
create or replace function public.orders_notify_marketer() returns trigger
language plpgsql
security definer
set search_path = public
as $f$
declare em text; rc text;
begin
  rc := upper(coalesce(new.marketer_ref, ''));
  if rc = '' then return null; end if;
  select lower(m.email) into em
    from public.marketers m
   where upper(coalesce(m.ref_code, '')) = rc
   limit 1;
  if coalesce(em, '') = '' then return null; end if;

  if tg_op = 'INSERT' then
    perform public.notifications_push(
      em,
      'طلب جديد من متجرك 🛒',
      'أوردر «' || coalesce(new.pname, '') || '» — ' ||
      coalesce(new.customer_name, '') || ' · ' || coalesce(new.city, '') ||
      ' · ' || coalesce(new.total, 0)::text || ' ج');
  elsif new.status is distinct from old.status then
    perform public.notifications_push(
      em,
      'تحديث حالة الطلب #' || coalesce(new.order_no::text, new.id::text),
      'الطلب «' || coalesce(new.pname, '') || '» بقى: ' || coalesce(new.status, '—') ||
      case when coalesce(new.status_reason, '') <> '' then ' — ' || new.status_reason else '' end);
  end if;
  return null;
end $f$;

drop trigger if exists trg_orders_notify_ins on public.orders;
create trigger trg_orders_notify_ins
  after insert on public.orders
  for each row execute function public.orders_notify_marketer();

drop trigger if exists trg_orders_notify_upd on public.orders;
create trigger trg_orders_notify_upd
  after update of status on public.orders
  for each row execute function public.orders_notify_marketer();

-- ------------------------------------------------------------ 3) منتجات جديدة
create or replace function public.products_notify_marketers() returns trigger
language plpgsql
security definer
set search_path = public
as $f$
declare r record; n int; txt text;
begin
  select count(*), string_agg(coalesce(name, ''), ' · ') into n, txt from newtab;
  if coalesce(n, 0) = 0 then return null; end if;
  txt := left(coalesce(txt, ''), 200);
  for r in select distinct lower(m.email) em
             from public.marketers m
            where coalesce(m.email, '') <> ''
  loop
    perform public.notifications_push(
      r.em,
      case when n = 1 then 'منتج جديد في كتالوج لانج'
           else n::text || ' منتجات جديدة في كتالوج لانج' end,
      txt || ' — ضيفه لمتجرك من لوحة المسوّق (تبويب المنتجات)');
  end loop;
  return null;
end $f$;

drop trigger if exists trg_products_notify on public.products;
create trigger trg_products_notify
  after insert on public.products
  referencing new table as newtab
  for each statement execute function public.products_notify_marketers();

-- ------------------------------------------------------------ 4) طلبات السحب
create or replace function public.payouts_notify_marketer() returns trigger
language plpgsql
security definer
set search_path = public
as $f$
declare em text;
begin
  if new.status is not distinct from old.status then return null; end if;
  select lower(m.email) into em
    from public.marketers m
   where upper(coalesce(m.ref_code, '')) = upper(coalesce(new.marketer_ref, ''))
   limit 1;
  if coalesce(em, '') = '' then return null; end if;
  perform public.notifications_push(
    em,
    'طلب سحبك بقى: ' || coalesce(new.status, '—'),
    'المبلغ ' || coalesce(new.amount, 0)::text || ' ج' ||
    case when coalesce(new.admin_note, '') <> '' then ' — ' || new.admin_note else '' end);
  return null;
end $f$;

drop trigger if exists trg_payouts_notify on public.payouts;
create trigger trg_payouts_notify
  after update of status on public.payouts
  for each row execute function public.payouts_notify_marketer();

-- ------------------------------------------- 5) الأدمن يبعت إشعار (للجميع أو لواحد)
create or replace function public.admin_notify(
  p_title text, p_body text, p_email text default null)
returns integer
language plpgsql
security definer
set search_path = public, auth
as $f$
declare me text; n int := 0; r record;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins a where lower(a.email) = me) then
    raise exception 'not admin';
  end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'اكتب عنوان الإشعار'; end if;

  if coalesce(trim(p_email), '') <> '' then
    perform public.notifications_push(p_email, p_title, p_body);
    return 1;
  end if;

  for r in select distinct lower(m.email) em
             from public.marketers m
            where coalesce(m.email, '') <> ''
  loop
    perform public.notifications_push(r.em, p_title, p_body);
    n := n + 1;
  end loop;
  return n;
end $f$;

grant execute on function public.admin_notify(text, text, text) to authenticated, anon;

-- تعليم الإشعارات كمقروءة
create or replace function public.my_notifs_read(p_id bigint default null)
returns integer
language plpgsql
security definer
set search_path = public
as $f$
declare me text; n int := 0;
begin
  me := lower(coalesce(public.my_email(), ''));
  if me = '' then return 0; end if;
  if p_id is null then
    update public.notifications set read = true
     where lower(user_email) = me and read = false;
  else
    update public.notifications set read = true
     where id = p_id and lower(user_email) = me;
  end if;
  get diagnostics n = row_count;
  return n;
end $f$;

grant execute on function public.my_notifs_read(bigint) to authenticated, anon;

-- apply-run: 1
