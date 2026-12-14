-- 20270303 — إشعارات مرتبطة بصفحتها + كل مسوّق يشوف إشعاراته هو بس
set search_path = public;

/* 0) نشيل النسخ القديمة (3 وسائط) عشان ما يحصلش تعارض في التحميل */
drop function if exists public.notifications_push(text, text, text);
drop function if exists public.notify_admins(text, text);
drop function if exists public.admin_notify(text, text, text);

/* 1) عمود اللينك */
alter table public.notifications add column if not exists link text;

/* 2) دوال الإنشاء بقت بتاخد لينك اختياري */
create or replace function public.notifications_push(p_email text, p_title text, p_body text, p_link text default null)
returns void language plpgsql security definer set search_path = public as $$
declare em text;
begin
  em := lower(trim(coalesce(p_email, '')));
  if em = '' then return; end if;
  if not exists (select 1 from auth.users u where lower(u.email) = em) then return; end if;
  insert into public.notifications (user_email, title, body, read, link)
  values (em, left(coalesce(nullif(trim(p_title), ''), 'إشعار'), 160), left(coalesce(p_body, ''), 700), false,
          nullif(trim(coalesce(p_link, '')), ''));
end $$;

create or replace function public.notify_admins(p_title text, p_body text, p_link text default null)
returns int language plpgsql security definer set search_path = public as $$
declare n int := 0; r record;
begin
  for r in select distinct lower(a.email) em from public.app_admins a where coalesce(a.email, '') <> '' loop
    perform public.notifications_push(r.em, p_title, p_body, p_link); n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.admin_notify(p_title text, p_body text, p_email text, p_link text default null)
returns int language plpgsql security definer set search_path = public as $$
declare me text; n int := 0; r record;
begin
  me := lower(coalesce(public.my_email(), ''));
  if not exists (select 1 from public.app_admins a where lower(a.email) = me) then raise exception 'not admin'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'اكتب عنوان الإشعار'; end if;
  if coalesce(trim(p_email), '') <> '' then perform public.notifications_push(p_email, p_title, p_body, p_link); return 1; end if;
  for r in select distinct lower(m.email) em from public.marketers m where coalesce(m.email, '') <> '' loop
    perform public.notifications_push(r.em, p_title, p_body, p_link); n := n + 1;
  end loop;
  return n;
end $$;

/* 3) إشعارات الطلبات — بتروح لتبويب الطلبات في لوحة المسوّق */
create or replace function public.orders_notify_marketer()
returns trigger language plpgsql security definer set search_path = public as $$
declare em text; rc text;
begin
  rc := upper(coalesce(new.marketer_ref, ''));
  if rc = '' then return null; end if;
  select lower(m.email) into em from public.marketers m where upper(coalesce(m.ref_code, '')) = rc limit 1;
  if coalesce(em, '') = '' then return null; end if;
  if tg_op = 'INSERT' then
    perform public.notifications_push(em, 'طلب جديد من متجرك 🛒',
      'أوردر «' || coalesce(new.pname, '') || '» — ' || coalesce(new.customer_name, '') || ' · ' ||
      coalesce(new.city, '') || ' · ' || coalesce(new.total, 0)::text || ' ج', 'marketer.html#orders');
  elsif new.status is distinct from old.status then
    perform public.notifications_push(em, 'تحديث حالة الطلب #' || coalesce(new.order_no::text, new.id::text),
      'الطلب «' || coalesce(new.pname, '') || '» بقى: ' || coalesce(new.status, '—') ||
      case when coalesce(new.status_reason, '') <> '' then ' — ' || new.status_reason else '' end,
      'marketer.html#orders');
  end if;
  return null;
end $$;

/* 4) إشعارات السحب — بتروح للمحفظة */
create or replace function public.payouts_notify_marketer()
returns trigger language plpgsql security definer set search_path = public as $$
declare em text;
begin
  if new.status is not distinct from old.status then return null; end if;
  select lower(m.email) into em from public.marketers m where upper(coalesce(m.ref_code, '')) = upper(coalesce(new.marketer_ref, '')) limit 1;
  if coalesce(em, '') = '' then return null; end if;
  perform public.notifications_push(em, 'طلب سحبك بقى: ' || coalesce(new.status, '—'),
    'المبلغ ' || coalesce(new.amount, 0)::text || ' ج' || case when coalesce(new.admin_note, '') <> '' then ' — ' || new.admin_note else '' end,
    'marketer.html#wallet');
  return null;
end $$;

/* 5) المنتجات الجديدة — بتروح للكتالوج */
create or replace function public.products_notify_marketers() returns trigger
language plpgsql security definer set search_path = public as $f$
declare r record; n int; txt text;
begin
  select count(*), string_agg(coalesce(name, ''), ' · ') into n, txt from newtab;
  if coalesce(n, 0) = 0 then return null; end if;
  txt := left(coalesce(txt, ''), 200);
  for r in select distinct lower(m.email) em from public.marketers m where coalesce(m.email, '') <> ''
  loop
    perform public.notifications_push(
      r.em,
      case when n = 1 then 'منتج جديد في كتالوج لانج' else n::text || ' منتجات جديدة في كتالوج لانج' end,
      txt || ' — ضيفه لمتجرك من لوحة المسوّق (تبويب المنتجات)',
      'marketer.html#catalog');
  end loop;
  return null;
end $f$;

create or replace function public.my_notifs(p_limit int default 50)
returns jsonb language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(row_to_json(x)), '[]'::jsonb) from (
    select n.id, n.title, n.body, n.read, n.created_at, coalesce(n.link, '') as link
    from public.notifications n
    where coalesce(public.my_email(), '') <> ''
      and lower(n.user_email) = lower(public.my_email())
    order by n.created_at desc
    limit greatest(1, least(coalesce(p_limit, 50), 200))
  ) x;
$$;

grant execute on function public.my_notifs(int) to authenticated, anon;
