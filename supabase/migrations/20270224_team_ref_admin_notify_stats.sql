-- 20270224 — إحالة/تيم في التسجيل + إشعار الأدمن بتأكيد المسوّق + إحصائيات المنتجات
-- إضافي فقط: مفيش حذف أو تعديل بيانات موجودة (create or replace للدوال بس).

-- ---------------------------------------------------------------------------
-- 1) كود الإحالة وقت التسجيل بيتسجل كـ «قائد التيم» في marketers.parent_ref
--    (الأب لازم يكون كود مسوّق موجود فعلًا؛ غير كده بيتجاهل)
-- ---------------------------------------------------------------------------
create or replace function public.my_ensure_marketer()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  me text; nm text; rc text; r public.marketers; pref text; ok_parent text;
begin
  me := lower(coalesce(public.my_email(), ''));
  if me = '' then raise exception 'login required'; end if;

  select * into r from public.marketers m where lower(m.email) = me limit 1;

  /* كود الإحالة اللي اتكتب وقت التسجيل (user_metadata.parent_ref) */
  pref := upper(trim(coalesce(auth.jwt() -> 'user_metadata' ->> 'parent_ref', '')));
  if pref <> '' then
    select m.ref_code into ok_parent from public.marketers m
     where upper(coalesce(m.ref_code, '')) = pref
       and lower(coalesce(m.email, '')) <> me
     limit 1;
    if ok_parent is null then pref := ''; end if;
  end if;

  if r.id is null then
    nm := coalesce(nullif(trim(auth.jwt() -> 'user_metadata' ->> 'full_name'), ''),
                   split_part(me, '@', 1));
    rc := upper(substr(md5(me || random()::text || clock_timestamp()::text), 1, 7));
    while exists (select 1 from public.marketers x where upper(x.ref_code) = rc) loop
      rc := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 7));
    end loop;
    insert into public.marketers(email, name, ref_code, status, parent_ref)
    values (me, nm, rc, 'approved', nullif(pref, ''))
    on conflict (email) do nothing;
    select * into r from public.marketers m where lower(m.email) = me limit 1;
  elsif pref <> '' and coalesce(r.parent_ref, '') = '' then
    /* لو كان مسجل قبل كده ومفيش قائد تيم، نثبته مرة واحدة */
    update public.marketers set parent_ref = pref, updated_at = now()
     where id = r.id and coalesce(parent_ref, '') = '';
    select * into r from public.marketers m where lower(m.email) = me limit 1;
  end if;

  return jsonb_build_object(
    'id', r.id, 'email', r.email, 'name', r.name, 'phone', r.phone,
    'ref_code', r.ref_code, 'status', r.status, 'parent_ref', r.parent_ref,
    'orders_count', r.orders_count, 'clicks_count', r.clicks_count,
    'pending_commission', r.pending_commission,
    'confirmed_commission', r.confirmed_commission,
    'paid_commission', r.paid_commission,
    'created_at', r.created_at,
    'pay_wallet', r.pay_wallet, 'pay_instapay', r.pay_instapay,
    'pay_bank', r.pay_bank, 'pay_bank_name', r.pay_bank_name, 'pay_holder', r.pay_holder);
end $fn$;
grant execute on function public.my_ensure_marketer() to authenticated;

-- ---------------------------------------------------------------------------
-- 2) إشعار لكل الأدمن
-- ---------------------------------------------------------------------------
create or replace function public.notify_admins(p_title text, p_body text)
returns integer language plpgsql security definer set search_path = public, auth as $fn$
declare n int := 0; r record;
begin
  for r in select distinct lower(a.email) em from public.app_admins a
            where coalesce(a.email, '') <> ''
  loop
    perform public.notifications_push(r.em, p_title, p_body);
    n := n + 1;
  end loop;
  return n;
end $fn$;
revoke all on function public.notify_admins(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) تأكيد المسوّق للأوردر: نفس المنطق + إشعار الأدمن
-- ---------------------------------------------------------------------------
create or replace function public.marketer_confirm_order(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text; o public.orders%rowtype; d jsonb; st text; days int; eta int; ship numeric; mk text;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then raise exception 'login required'; end if;

  select * into o from public.orders where id = p_id;
  if o.id is null then raise exception 'order not found'; end if;
  if coalesce(o.marketer_ref, '') <> rc then raise exception 'not allowed'; end if;

  d := to_jsonb(o);
  st := coalesce(d ->> 'status', '');
  if st in ('تم الشحن', 'تم التسليم', 'مرتجع', 'ملغي', 'مرتجع للعميل', 'لا يرد') then
    raise exception 'order already processed';
  end if;

  ship := coalesce((d ->> 'ship_fee')::numeric, 0);

  select coalesce(max(nullif(regexp_replace(coalesce(sr.days, ''), '\D', '', 'g'), '')::int), 3)
    into days
    from public.shipping_rates sr
   where sr.gov = split_part(coalesce(d ->> 'city', ''), ' — ', 1);
  eta := greatest(1, coalesce(days, 3) - 1);

  update public.orders
     set status = 'مؤكد',
         mk_confirmed = true,
         mk_confirmed_at = now(),
         mk_ship_liability = ship,
         ship_eta_days = eta
   where id = p_id;

  select coalesce(m.name, m.email, '') into mk from public.marketers m
   where upper(coalesce(m.ref_code, '')) = upper(rc) limit 1;

  /* الأدمن لازم يعرف إن المسوّق أكّد الأوردر بنفسه */
  perform public.notify_admins(
    'أوردر اتأكد من المسوّق ✅',
    'الأوردر ' || coalesce(d ->> 'order_no', p_id::text) ||
    ' («' || left(coalesce(d ->> 'pname', ''), 50) || '») أكّده المسوّق ' || coalesce(mk, rc) ||
    ' بنفسه. الشحن ' || coalesce(ship, 0)::text || ' ج على مسؤوليته لو العميل مستلمش.');

  return jsonb_build_object('ok', true, 'id', p_id, 'status', 'مؤكد',
                            'ship_liability', ship, 'eta_days', eta);
end $fn$;
grant execute on function public.marketer_confirm_order(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) إحصائيات المنتجات (مبيعات + تقييمات) للترتيب في صفحة المنتجات
-- ---------------------------------------------------------------------------
create or replace function public.products_stats()
returns table(uid text, sold bigint, reviews bigint, rating numeric)
language sql security definer set search_path = public stable as $fn$
  select p.uid::text,
         coalesce((
           select sum(greatest(1, coalesce(o.qty, 1)))::bigint
             from public.orders o
            where o.product_id = p.uid::text
              and coalesce(o.status, '') in
                  ('تم التسليم', 'delivered', 'مكتمل', 'تم الشحن', 'shipped', 'مؤكد', 'confirmed')
         ), 0)::bigint as sold,
         coalesce((
           select count(*)::bigint from public.reviews r where r.product_uid::text = p.uid::text
         ), 0)::bigint as reviews,
         coalesce((
           select round(avg(coalesce(r.rating, 0))::numeric, 2) from public.reviews r
            where r.product_uid::text = p.uid::text
         ), 0)::numeric as rating
    from public.products p
   where coalesce(p.is_active, true) = true;
$fn$;
grant execute on function public.products_stats() to anon, authenticated;

-- apply-run: 1
