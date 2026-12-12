-- ============================================================================
-- 20261218 — كاش باك لكل منتج + سحب العمولة + وسائل الدفع + إدارة كاملة للأدمن
-- إضافي فقط (add column if not exists / create table if not exists)
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) كاش باك لكل منتج (بدل 50 ج + إضافي) + إظهار/إخفاء المنتج
-- ---------------------------------------------------------------------------
alter table public.products add column if not exists cashback_num numeric;
update public.products
   set cashback_num = coalesce(cashback_num, commission_num, 0)
 where cashback_num is null;
alter table public.products add column if not exists is_active boolean not null default true;

create index if not exists products_active_idx on public.products (is_active);

-- ---------------------------------------------------------------------------
-- 2) العمولة بتتزامن مع الطلب: بتتحذف نهائي لما الطلب يتلغي أو يرجع أو لا يرد
-- ---------------------------------------------------------------------------
create or replace function public.comm_sync()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  ref text; amt numeric := 0; st text; cb numeric := 0; base numeric := 0;
begin
  ref := nullif(trim(coalesce(new.marketer_ref, '')), '');
  if ref is null then return new; end if;

  -- لو العمولة اتلغت بدرجة نهائية (كاش باك العمولة بيتشال)
  if coalesce(new.status, '') in ('ملغي', 'cancelled', 'مرتجع', 'returned', 'لا يرد', 'noreply') then
    delete from public.commissions where order_id = new.id;
    return new;
  end if;

  st := case
          when coalesce(new.status, '') in ('تم التسليم', 'delivered', 'مكتمل') then 'confirmed'
          else 'pending'
        end;

  amt := coalesce(new.commission, 0);
  if amt <= 0 then
    select coalesce(p.cashback_num, p.commission_num, 0) into cb
      from public.products p where p.uid::text = coalesce(new.product_id, '') limit 1;
    base := coalesce(cb, 0) * greatest(1, coalesce(new.qty, 1));
    amt := base;
  end if;

  if exists (select 1 from public.commissions where order_id = new.id) then
    update public.commissions set amount = amt, status = st, marketer_ref = ref, updated_at = now()
     where order_id = new.id;
  else
    insert into public.commissions(order_id, marketer_ref, amount, type, status)
    values (new.id, ref, amt, 'direct', st);
  end if;
  return new;
end $fn$;

drop trigger if exists trg_comm_sync on public.orders;
create trigger trg_comm_sync
  after insert or update of status, commission, qty, marketer_ref on public.orders
  for each row execute function public.comm_sync();

-- ---------------------------------------------------------------------------
-- 3) سحب العمولة: طلب من المسوّق + موافقة/رفض من الأدمن
-- ---------------------------------------------------------------------------
create table if not exists public.payouts (
  id             bigserial primary key,
  marketer_email text not null,
  marketer_ref   text,
  amount         numeric(12,2) not null,
  method         text not null default 'wallet',
  account_number text not null default '',
  status         text not null default 'قيد المراجعة',
  created_at     timestamptz not null default now(),
  processed_at   timestamptz
);
alter table public.payouts add column if not exists marketer_name text;
alter table public.payouts add column if not exists account_name text;
alter table public.payouts add column if not exists admin_note text;
alter table public.payouts add column if not exists updated_at timestamptz not null default now();

alter table public.payouts enable row level security;
drop policy if exists payouts_own_read on public.payouts;
create policy payouts_own_read on public.payouts for select
  using (lower(marketer_email) = public.my_email() and public.my_email() <> '');

-- وسائل الدفع في ملف المسوّق
alter table public.marketers add column if not exists pay_wallet text;
alter table public.marketers add column if not exists pay_instapay text;
alter table public.marketers add column if not exists pay_bank text;
alter table public.marketers add column if not exists pay_bank_name text;
alter table public.marketers add column if not exists pay_holder text;

create or replace function public.my_save_payment(p_wallet text, p_instapay text, p_bank text,
                                                  p_bank_name text, p_holder text)
returns boolean language plpgsql security definer set search_path = public as $fn$
declare me text;
begin
  me := public.my_email();
  if coalesce(me, '') = '' then raise exception 'login required'; end if;
  update public.marketers
     set pay_wallet = coalesce(trim(p_wallet), ''), pay_instapay = coalesce(trim(p_instapay), ''),
         pay_bank = coalesce(trim(p_bank), ''), pay_bank_name = coalesce(trim(p_bank_name), ''),
         pay_holder = coalesce(trim(p_holder), ''), updated_at = now()
   where lower(email) = me;
  return true;
end $fn$;
grant execute on function public.my_save_payment(text, text, text, text, text) to authenticated;

create or replace function public.my_wallet()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; rc text; pend numeric := 0; conf numeric := 0; paid numeric := 0; req numeric := 0;
begin
  me := public.my_email();
  rc := public.my_ref_code();
  if coalesce(me, '') = '' then raise exception 'login required'; end if;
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
                            'ref_code', rc);
end $fn$;
grant execute on function public.my_wallet() to authenticated;

create or replace function public.request_payout(p_amount numeric, p_method text, p_account text,
                                                 p_account_name text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; nm text; rc text; avail numeric; jid bigint; pend numeric;
begin
  me := public.my_email();
  if coalesce(me, '') = '' then raise exception 'login required'; end if;
  if coalesce(p_amount, 0) < 50 then raise exception 'أقل مبلغ للسحب 50 جنيه'; end if;
  if coalesce(trim(p_method), '') = '' then raise exception 'اختار وسيلة الدفع'; end if;
  if length(coalesce(trim(p_account), '')) < 6 then raise exception 'اكتب رقم المحفظة أو الحساب صح'; end if;

  select name, ref_code into nm, rc from public.marketers where lower(email) = me limit 1;
  avail := (public.my_wallet() ->> 'available')::numeric;
  if coalesce(p_amount, 0) > coalesce(avail, 0) then
    raise exception 'المبلغ أكبر من المتاح للسحب (%)', avail;
  end if;

  insert into public.payouts(marketer_email, marketer_ref, marketer_name, amount, method,
                             account_number, account_name, status)
  values (me, rc, nm, p_amount, trim(p_method), trim(p_account), nullif(trim(p_account_name), ''), 'قيد المراجعة')
  returning id into jid;

  return jsonb_build_object('id', jid, 'status', 'قيد المراجعة');
end $fn$;
grant execute on function public.request_payout(numeric, text, text, text) to authenticated;

create or replace function public.my_payouts()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text;
begin
  me := public.my_email();
  if coalesce(me, '') = '' then raise exception 'login required'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', id, 'amount', amount, 'method', method, 'account', account_number,
             'status', status, 'admin_note', admin_note, 'created_at', created_at)
           order by created_at desc)
      from public.payouts where lower(marketer_email) = me), '[]'::jsonb);
end $fn$;
grant execute on function public.my_payouts() to authenticated;

create or replace function public.admin_payouts()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', id, 'marketer', coalesce(marketer_name, marketer_email), 'email', marketer_email,
             'ref', marketer_ref, 'amount', amount, 'method', method, 'account', account_number,
             'account_name', account_name, 'status', status, 'note', admin_note,
             'created_at', created_at) order by created_at desc)
      from public.payouts), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_payouts() to authenticated;

create or replace function public.admin_set_payout(p_id bigint, p_status text, p_note text default null)
returns boolean language plpgsql security definer set search_path = public as $fn$
declare me text; rc text; amt numeric; st text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  st := coalesce(trim(p_status), '');
  if st not in ('مقبول', 'مرفوض', 'قيد المراجعة', 'مدفوع') then raise exception 'حالة غير معروفة'; end if;

  update public.payouts set status = st, admin_note = nullif(trim(coalesce(p_note, '')), ''),
         processed_at = case when st in ('مقبول', 'مرفوض', 'مدفوع') then now() else null end,
         updated_at = now()
   where id = p_id
   returning marketer_ref, amount into rc, amt;

  -- لو اتحول: بنعلّم العمولات إنها مدفوعة (بس مش بنحذف أي حاجة)
  if st in ('مقبول', 'مدفوع') and rc is not null then
    update public.commissions set status = 'paid', updated_at = now()
     where marketer_ref = rc and status = 'confirmed';
  end if;

  return true;
end $fn$;
grant execute on function public.admin_set_payout(bigint, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) إدارة المنتجات والأقسام للأدمن (تحكم كامل)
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
             'cashback', coalesce(cashback_num, commission_num, 0),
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

create or replace function public.admin_update_product(
  p_uid uuid, p_name text default null, p_price numeric default null, p_stock numeric default null,
  p_cashback numeric default null, p_category text default null, p_active boolean default null)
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
         cashback_num = coalesce(p_cashback, cashback_num),
         category = coalesce(nullif(trim(p_category), ''), category),
         is_active = coalesce(p_active, is_active),
         updated_at = now()
   where uid = p_uid;
  return jsonb_build_object('ok', true);
end $fn$;
grant execute on function public.admin_update_product(uuid, text, numeric, numeric, numeric, text, boolean) to authenticated;

create or replace function public.admin_delete_category(p_key text)
returns boolean language plpgsql security definer set search_path = public as $fn$
declare me text; lbl text; used int;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  select label into lbl from public.categories where key = p_key;
  if lbl is null then raise exception 'القسم مش موجود'; end if;
  -- مفيش حذف منتجات: منتجات القسم بترجع «بدون تصنيف»
  select count(*) into used from public.products where lower(coalesce(category, '')) like '%' || lower(lbl) || '%';
  update public.products set category = null, updated_at = now()
   where lower(coalesce(category, '')) like '%' || lower(lbl) || '%';
  delete from public.categories where key = p_key;
  return true;
end $fn$;
grant execute on function public.admin_delete_category(text) to authenticated;

create or replace function public.admin_rename_category(p_key text, p_label text)
returns boolean language plpgsql security definer set search_path = public as $fn$
declare me text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  if coalesce(trim(p_label), '') = '' then raise exception 'اكتب اسم القسم'; end if;
  update public.categories set label = trim(p_label) where key = p_key;
  return true;
end $fn$;
grant execute on function public.admin_rename_category(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) بحث الصور: موديل افتراضي شغّال + قراءة الرد صح
-- ---------------------------------------------------------------------------
insert into public.app_settings(key, value)
values ('ai_vision_model', 'nvidia/nemotron-3.5-super-vl:free')
on conflict (key) do nothing;

create or replace function public.ai_vision(p_image text)
returns text language plpgsql security definer as $fn$
declare b text; k text; m text; raw text; models text[]; mm text; body jsonb; txt text; err text;
begin
  if coalesce(p_image, '') = '' or length(p_image) > 400000 then return '⚠️ الصورة كبيرة أو مش موجودة'; end if;
  select value into b from public.app_settings where key = 'ai_base';
  select value into k from public.app_settings where key = 'ai_key';
  select value into m from public.app_settings where key = 'ai_vision_model';
  if coalesce(k, '') = '' then return '⚠️ مفتاح الذكاء الاصطناعي مش محفوظ في لوحة الأدمن'; end if;
  b := coalesce(nullif(rtrim(coalesce(b, ''), '/'), ''), 'https://openrouter.ai/api/v1');
  models := array[coalesce(nullif(trim(m), ''), 'nvidia/nemotron-3.5-super-vl:free'),
                  'google/gemma-4-26b-a4b-it:free'];

  foreach mm in array models loop
    raw := public.ai_http(
      b || '/chat/completions',
      jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k),
      jsonb_build_object('model', mm, 'max_tokens', 300, 'temperature', 0.2,
        'messages', jsonb_build_array(jsonb_build_object('role', 'user', 'content', jsonb_build_array(
          jsonb_build_object('type', 'text', 'text', 'قول اسم المنتج اللي في الصورة بالعربي والإنجليزي في سطر واحد.'),
          jsonb_build_object('type', 'image_url', 'image_url', jsonb_build_object('url', p_image)))))));
    if coalesce(raw, '') = '' then err := 'مفيش رد من المزوّد'; continue; end if;
    begin
      body := raw::jsonb;
      txt := public.ai_pick_text(body);
      if txt is null then
        err := coalesce(body -> 'error' ->> 'message', 'رد فاضي من موديل الصور');
      else
        return txt;
      end if;
    exception when others then
      err := 'رد غير مفهوم من المزوّد';
    end;
  end loop;
  return '⚠️ ' || coalesce(err, 'مقدرناش نقرا الصورة');
end $fn$;
grant execute on function public.ai_vision(text) to anon, authenticated;
