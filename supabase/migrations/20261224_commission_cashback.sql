-- ============================================================================
-- 20261224 — فصل عمولة المسوّق عن الكاش باك + ضبط شرائح البونص اليومي
-- إضافي فقط: مفيش حذف أي بيانات موجودة
--
-- القاعدة الجديدة:
--   العمولة = عمولة المنتج (بيحددها الأدمن لكل قطعة) + الإضافة اللي المسوّق بيحطها
--             → بتتحسب له دايمًا، ومستقلة تمامًا عن اختيار الكاش باك.
--   الكاش باك = مبلغ زيادة منفصل بيحدده الأدمن لكل منتج، والمسوّق بيختار يروح فين
--             (له في المحفظة | للعميل | خصم على قيمة الأوردر).
--   البونص اليومي/الشهري = حاجات زيادة كمان، مش جزء من العمولة.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) المنتجات: عمود كاش باك إضافي مستقل عن عمولة المسوّق
--    (cashback_num القديم بيتسيب زي ما هو — مفيش أي تصفير أو حذف)
-- ---------------------------------------------------------------------------
alter table public.products add column if not exists cashback_extra_num numeric not null default 0;

-- عمولة المنتج تفضل زي ما كانت: لو مفيش commission_num بناخد القيمة القديمة
update public.products
   set commission_num = coalesce(commission_num, cashback_num, 0)
 where commission_num is null;

-- ---------------------------------------------------------------------------
-- 2) الأوردرات: مبلغ الكاش باك المطبّق على الأوردر
-- ---------------------------------------------------------------------------
alter table public.orders add column if not exists cashback_amount numeric not null default 0;

create index if not exists orders_cashback_mode_idx on public.orders (cashback_mode);

-- ---------------------------------------------------------------------------
-- 3) تزامن العمولة: العمولة بتتسجل دايمًا (منتج + إضافة المسوّق)
--    والكاش باك بيتسجل في سطر منفصل لما المسوّق يختار إنه ليه
-- ---------------------------------------------------------------------------
create or replace function public.comm_sync()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  ref text; qty int; base numeric := 0; extra numeric := 0; amt numeric := 0;
  cb numeric := 0; mode text; hold int; hdr timestamptz; delivered boolean;
begin
  ref := nullif(trim(coalesce(new.marketer_ref, '')), '');
  if ref is null then return new; end if;

  -- إلغاء/مرتجع/لا يرد → العمولة والكاش باك بيتشالوا
  if coalesce(new.status, '') in ('ملغي', 'cancelled', 'مرتجع', 'returned', 'لا يرد', 'noreply') then
    delete from public.commissions where order_id = new.id;
    return new;
  end if;

  qty := greatest(1, coalesce(new.qty, 1));
  delivered := coalesce(new.status, '') in ('تم التسليم', 'delivered', 'مكتمل');
  hold := public.cashback_hold_days();
  hdr := case when delivered then now() + (hold || ' days')::interval else null end;

  -- عمولة المنتج الأساسية (بيحددها الأدمن لكل قطعة)
  select coalesce(p.commission_num, p.cashback_num, 0) into base
    from public.products p
   where p.uid::text = coalesce(new.product_id, '')
   limit 1;
  base := coalesce(base, 0);

  -- إضافة المسوّق على القطعة (اختيارية)
  extra := greatest(coalesce(new.markup, 0), 0) * qty;
  if coalesce(new.commission, 0) > extra then extra := coalesce(new.commission, 0); end if;

  amt := (base * qty) + extra;

  if amt > 0 then
    if exists (select 1 from public.commissions where order_id = new.id and type = 'direct') then
      update public.commissions
         set amount = amt, status = 'pending', marketer_ref = ref, updated_at = now(),
             hold_until = case when delivered then coalesce(hold_until, hdr) else null end
       where order_id = new.id and type = 'direct';
    else
      insert into public.commissions(order_id, marketer_ref, amount, type, status, hold_until)
      values (new.id, ref, amt, 'direct', 'pending', hdr);
    end if;
  end if;

  -- الكاش باك (حاجة زيادة): للمسوّق | للعميل | خصم على الأوردر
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
             hold_until = case when delivered then coalesce(hold_until, hdr) else null end
       where order_id = new.id and type = 'cashback';
    else
      insert into public.commissions(order_id, marketer_ref, amount, type, status, hold_until)
      values (new.id, ref, cb, 'cashback', 'pending', hdr);
    end if;
  else
    delete from public.commissions where order_id = new.id and type = 'cashback';
  end if;

  return new;
end $fn$;

drop trigger if exists trg_comm_sync on public.orders;
create trigger trg_comm_sync
  after insert or update of status, commission, markup, qty, marketer_ref, cashback_mode, cashback_amount on public.orders
  for each row execute function public.comm_sync();

-- ---------------------------------------------------------------------------
-- 4) المحفظة: تفصيل العمولة والكاش باك (المجموع زي ما هو)
-- ---------------------------------------------------------------------------
create or replace function public.my_wallet()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  me text; rc text; pend numeric := 0; conf numeric := 0; paid numeric := 0; req numeric := 0;
  hold int; cb_pend numeric := 0; cb_conf numeric := 0;
begin
  me := public.my_email();
  rc := public.my_ref_code();
  if coalesce(me, '') = '' then raise exception 'login required'; end if;
  perform public.release_commissions();
  hold := public.cashback_hold_days();
  select coalesce(sum(amount) filter (where status = 'pending'), 0),
         coalesce(sum(amount) filter (where status = 'confirmed'), 0),
         coalesce(sum(amount) filter (where status = 'paid'), 0),
         coalesce(sum(amount) filter (where status = 'pending' and type = 'cashback'), 0),
         coalesce(sum(amount) filter (where status = 'confirmed' and type = 'cashback'), 0)
    into pend, conf, paid, cb_pend, cb_conf
    from public.commissions where marketer_ref = rc;
  select coalesce(sum(amount) filter (where status = 'قيد المراجعة'), 0) into req
    from public.payouts where lower(marketer_email) = me;
  return jsonb_build_object('pending', pend, 'confirmed', conf, 'paid', paid,
                            'withdrawn_pending', req,
                            'available', greatest(conf - paid - req, 0),
                            'cashback_pending', cb_pend, 'cashback_confirmed', cb_conf,
                            'commission_pending', greatest(pend - cb_pend, 0),
                            'commission_confirmed', greatest(conf - cb_conf, 0),
                            'hold_days', hold,
                            'ref_code', rc);
end $fn$;
grant execute on function public.my_wallet() to authenticated;

-- ---------------------------------------------------------------------------
-- 5) البونص اليومي: 5 جنيه لكل طلب مسلّم (10=50 · 150=750 · 200=1000)
-- ---------------------------------------------------------------------------
insert into public.bonus_tiers(period, orders_needed, amount)
select 'daily', n, n * 5 from generate_series(10, 200, 10) as n
on conflict (period, orders_needed) do update set amount = excluded.amount;

-- ---------------------------------------------------------------------------
-- 6) الأدمن: عمولة القطعة وكاش باك القطعة كل واحد لوحده
-- ---------------------------------------------------------------------------
create or replace function public.admin_products(p_query text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; q text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  q := lower(nullif(trim(coalesce(p_query, '')), ''));
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'uid', uid, 'name', name, 'price', price_num, 'stock', stock_num,
             'commission', coalesce(commission_num, cashback_num, 0),
             'cashback', coalesce(cashback_extra_num, 0),
             'cashback_legacy', coalesce(cashback_num, 0),
             'category', category, 'active', is_active, 'updated_at', updated_at,
             'image', (case when jsonb_typeof(images) = 'array' and jsonb_array_length(images) > 0
                            then images ->> 0 else null end))
           order by coalesce(rank_num, 999), name)
      from public.products
     where q is null or lower(coalesce(name, '')) like '%' || q || '%'
            or lower(coalesce(category, '')) like '%' || q || '%'
     limit 400), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_products(text) to authenticated;

drop function if exists public.admin_update_product(text, text, numeric, numeric, numeric, text, boolean);
drop function if exists public.admin_update_product(text, text, numeric, numeric, numeric, numeric, text, boolean);

create or replace function public.admin_update_product(
  p_uid text, p_name text default null, p_price numeric default null, p_stock numeric default null,
  p_commission numeric default null, p_cashback numeric default null,
  p_category text default null, p_active boolean default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  update public.products
     set name = coalesce(nullif(trim(p_name), ''), name),
         price_num = coalesce(p_price, price_num),
         price_text = case when p_price is null then price_text else trim(to_char(p_price, 'FM999999990')) || ' جنيه' end,
         stock_num = coalesce(p_stock, stock_num),
         commission_num = coalesce(p_commission, commission_num, cashback_num),
         cashback_num = coalesce(p_commission, cashback_num),
         cashback_extra_num = coalesce(p_cashback, cashback_extra_num),
         category = coalesce(nullif(trim(p_category), ''), category),
         is_active = coalesce(p_active, is_active),
         updated_at = now()
   where uid = p_uid;
  return jsonb_build_object('ok', true);
end $fn$;
grant execute on function public.admin_update_product(text, text, numeric, numeric, numeric, numeric, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) دالة مساعدة للواجهة: أرقام المنتج (عمولة/كاش باك) في نداء واحد
-- ---------------------------------------------------------------------------
create or replace function public.product_money(p_uid text)
returns jsonb language sql stable security definer set search_path = public as $fn$
  select jsonb_build_object(
           'commission', coalesce(commission_num, cashback_num, 0),
           'cashback', coalesce(cashback_extra_num, 0))
    from public.products where uid::text = coalesce(p_uid, '') limit 1;
$fn$;
grant execute on function public.product_money(text) to anon, authenticated;
