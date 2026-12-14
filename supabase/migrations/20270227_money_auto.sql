-- ============================================================================
-- 20270227 — ملخص الفلوس الأوتوماتيكي (يومي / شهري / سنوي) + كاش باك
--             + منتج تجربة أدمن (بيظهر في كتالوج المسوّق)
-- إضافي فقط — مفيش أي حذف أو تغيير لبيانات موجودة
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) ملخص فلوس المسوّق: النهاردة / الشهر / السنة + الإجماليات
--    بيتحسب لحظة الطلب (مش مخزّن) — يعني دايمًا مظبوط بعد أي أوردر أو تسليم
-- ---------------------------------------------------------------------------
create or replace function public.my_money_summary()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  me text; rc text; ph text; hold int;
  pend numeric := 0; conf numeric := 0; paid numeric := 0; req numeric := 0;
  d_ord int := 0; m_ord int := 0; y_ord int := 0; all_ord int := 0;
  d_com numeric := 0; m_com numeric := 0; y_com numeric := 0;
  d_cb numeric := 0; m_cb numeric := 0; y_cb numeric := 0;
  cb_av numeric := 0; cb_pd numeric := 0; cb_pa numeric := 0; cb_tot numeric := 0;
  d_bonus numeric := 0; m_bonus numeric := 0; y_bonus numeric := 0;
  bj jsonb;
begin
  me := public.my_email();
  rc := public.my_ref_code();
  if coalesce(me, '') = '' then raise exception 'login required'; end if;

  -- بنحدّث كل حاجة قبل الحساب (عمولات مستحقة + كاش باك + بونص)
  begin perform public.release_commissions(); exception when others then null; end;
  begin perform public.release_customer_cashback(); exception when others then null; end;
  if coalesce(rc, '') <> '' then
    begin perform public.sync_bonus(rc); exception when others then null; end;
  end if;
  hold := coalesce(public.cashback_hold_days(), 14);
  ph := public.only_digits(coalesce(public.cust_phone(), ''));

  -- ---------------- المحفظة ----------------
  if coalesce(rc, '') <> '' then
    select coalesce(sum(amount) filter (where status = 'pending'), 0),
           coalesce(sum(amount) filter (where status = 'confirmed'), 0),
           coalesce(sum(amount) filter (where status = 'paid'), 0)
      into pend, conf, paid
      from public.commissions where marketer_ref = rc;
  end if;
  select coalesce(sum(amount) filter (where status = 'قيد المراجعة'), 0) into req
    from public.payouts where lower(marketer_email) = me;

  -- ---------------- الطلبات المتسلّمة ----------------
  select coalesce(count(*) filter (where coalesce(status_changed_at, created_at) >= date_trunc('day', now())), 0),
         coalesce(count(*) filter (where coalesce(status_changed_at, created_at) >= date_trunc('month', now())), 0),
         coalesce(count(*) filter (where coalesce(status_changed_at, created_at) >= date_trunc('year', now())), 0),
         coalesce(count(*), 0)
    into d_ord, m_ord, y_ord, all_ord
    from public.orders
   where rc <> '' and marketer_ref = rc
     and coalesce(status, '') in ('تم التسليم', 'delivered', 'مكتمل');

  -- ---------------- العمولات (الملغية مش بتتحسب) ----------------
  if coalesce(rc, '') <> '' then
    select coalesce(sum(amount) filter (where created_at >= date_trunc('day', now())), 0),
           coalesce(sum(amount) filter (where created_at >= date_trunc('month', now())), 0),
           coalesce(sum(amount) filter (where created_at >= date_trunc('year', now())), 0)
      into d_com, m_com, y_com
      from public.commissions
     where marketer_ref = rc and coalesce(status, '') <> 'cancelled';
  end if;

  -- ---------------- الكاش باك (برقم العميل بتاع المسوّق) ----------------
  if ph <> '' then
    select coalesce(sum(amount) filter (where created_at >= date_trunc('day', now())), 0),
           coalesce(sum(amount) filter (where created_at >= date_trunc('month', now())), 0),
           coalesce(sum(amount) filter (where created_at >= date_trunc('year', now())), 0),
           coalesce(sum(amount) filter (where status = 'available'), 0),
           coalesce(sum(amount) filter (where status = 'pending'), 0),
           coalesce(sum(amount) filter (where status = 'paid'), 0),
           coalesce(sum(amount), 0)
      into d_cb, m_cb, y_cb, cb_av, cb_pd, cb_pa, cb_tot
      from public.customer_cashback where public.only_digits(phone) = ph;
  end if;

  -- ---------------- البونص ----------------
  bj := coalesce(public.my_bonus(), '{}'::jsonb);
  d_bonus := coalesce((bj -> 'daily' ->> 'amount')::numeric, 0);
  m_bonus := coalesce((bj -> 'monthly' ->> 'amount')::numeric, 0);
  if coalesce(rc, '') <> '' then
    begin
      select coalesce(sum(amount), 0) into y_bonus
        from public.bonus_grants
       where marketer_ref = rc and left(period_key, 4) = to_char(now(), 'YYYY');
    exception when others then y_bonus := 0;
    end;
  end if;

  return jsonb_build_object(
    'ok', true, 'ref', rc, 'phone', ph, 'hold_days', hold,
    'wallet', jsonb_build_object(
      'pending', pend, 'confirmed', conf, 'paid', paid,
      'requested', req, 'available', greatest(conf - paid - req, 0)),
    'today', jsonb_build_object(
      'orders', d_ord, 'commission', d_com, 'bonus', d_bonus, 'cashback', d_cb,
      'total', d_com + d_bonus + d_cb),
    'month', jsonb_build_object(
      'orders', m_ord, 'commission', m_com, 'bonus', m_bonus, 'cashback', m_cb,
      'total', m_com + m_bonus + m_cb),
    'year', jsonb_build_object(
      'orders', y_ord, 'commission', y_com, 'bonus', y_bonus, 'cashback', y_cb,
      'total', y_com + y_bonus + y_cb),
    'orders_all', all_ord,
    'bonus', bj,
    'cashback', jsonb_build_object(
      'available', cb_av, 'pending', cb_pd, 'paid', cb_pa, 'total', cb_tot));
end $fn$;
grant execute on function public.my_money_summary() to authenticated;

-- ---------------------------------------------------------------------------
-- 2) ملخص فلوس العميل: كاش باك النهاردة / الشهر / السنة + الرصيد
-- ---------------------------------------------------------------------------
create or replace function public.cust_money_summary()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  me text; ph text; hold int;
  av numeric := 0; pd numeric := 0; pa numeric := 0; tot numeric := 0;
  d numeric := 0; m numeric := 0; y numeric := 0;
  od int := 0; om int := 0; oy int := 0; oall int := 0;
begin
  me := public.my_email();
  if coalesce(me, '') = '' then raise exception 'login required'; end if;
  begin perform public.release_customer_cashback(); exception when others then null; end;
  hold := coalesce(public.cashback_hold_days(), 14);
  ph := public.only_digits(coalesce(public.cust_phone(), ''));

  if ph <> '' then
    select coalesce(sum(amount) filter (where created_at >= date_trunc('day', now())), 0),
           coalesce(sum(amount) filter (where created_at >= date_trunc('month', now())), 0),
           coalesce(sum(amount) filter (where created_at >= date_trunc('year', now())), 0),
           coalesce(sum(amount), 0),
           coalesce(sum(amount) filter (where status = 'available'), 0),
           coalesce(sum(amount) filter (where status = 'pending'), 0),
           coalesce(sum(amount) filter (where status = 'paid'), 0)
      into d, m, y, tot, av, pd, pa
      from public.customer_cashback where public.only_digits(phone) = ph;
  end if;

  select coalesce(count(*) filter (where created_at >= date_trunc('day', now())), 0),
         coalesce(count(*) filter (where created_at >= date_trunc('month', now())), 0),
         coalesce(count(*) filter (where created_at >= date_trunc('year', now())), 0),
         coalesce(count(*), 0)
    into od, om, oy, oall
    from public.orders
   where lower(coalesce(user_email, '')) = me
      or (ph <> '' and public.only_digits(customer_phone) = ph);

  return jsonb_build_object(
    'ok', true, 'phone', ph, 'hold_days', hold,
    'today', jsonb_build_object('cashback', d, 'orders', od),
    'month', jsonb_build_object('cashback', m, 'orders', om),
    'year', jsonb_build_object('cashback', y, 'orders', oy),
    'orders_all', oall,
    'cashback', jsonb_build_object('available', av, 'pending', pd, 'paid', pa, 'total', tot));
end $fn$;
grant execute on function public.cust_money_summary() to authenticated;

-- ---------------------------------------------------------------------------
-- 3) منتج تجربة أدمن — بيظهر في كتالوج المسوّق (تبويب المنتجات)
--    لينك مباشر: s.html?c=ADMDEMO  ·  بيسمح بتجربة أوردر كامل من غير خسارة
-- ---------------------------------------------------------------------------
do $seed$
begin
  insert into public.products
    (uid, name, price_num, price_text, commission_num, cashback_num, cashback_extra_num,
     stock_num, images, description, category, rank_num, is_active, short_code)
  values
    ('demo-admin-landing',
     'منتج تجربة — أدمن لاند (Test)',
     199, '199 جنيه', 40, 15, 5,
     999,
     '["/assets/icons/icon-192.png"]'::jsonb,
     'منتج تجريبي من الأدمن عشان تجرّب عليه كل حاجة: الأوردر، العمولة، الكاش باك، البونص، ولينك المنتج. مش للبيع الحقيقي — استخدمه للتدريب وبعدها اطلب منتجاتك العادية.',
     'تجربة', 1, true, 'ADMDEMO')
  on conflict (uid) do update
    set name = excluded.name,
        price_num = excluded.price_num,
        commission_num = excluded.commission_num,
        cashback_num = excluded.cashback_num,
        cashback_extra_num = excluded.cashback_extra_num,
        stock_num = greatest(coalesce(public.products.stock_num, 0), 999),
        category = excluded.category,
        rank_num = 1,
        is_active = true,
        short_code = coalesce(nullif(public.products.short_code, ''), 'ADMDEMO'),
        updated_at = now();
exception when others then null;
end $seed$;

-- ---------------------------------------------------------------------------
-- 4) فحص سريع
-- ---------------------------------------------------------------------------
select jsonb_build_object(
  'money_fn', (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
                and proname in ('my_money_summary','cust_money_summary')),
  'demo_product', (select count(*) from public.products where uid = 'demo-admin-landing')
) as check_20270227;
