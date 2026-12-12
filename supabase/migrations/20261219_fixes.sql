-- ============================================================================
-- 20261219 — إصلاحات صغيرة بعد 20261218 (إضافي فقط، مفيش أي حذف بيانات)
-- ============================================================================

-- 1) marketers كان ناقصها updated_at (my_save_payment بيكتب فيها)
alter table public.marketers add column if not exists updated_at timestamptz not null default now();

-- 2) كاش باك افتراضي 0 بدل NULL لو لسه فيه صفوف فاضية
update public.products set cashback_num = coalesce(cashback_num, commission_num, 0)
 where cashback_num is null;

-- 3) نتأكد إن ct عمود الإظهار موجود
alter table public.products alter column is_active set default true;
update public.products set is_active = true where is_active is null;

-- 4) فهرس سريع على السحوبات بالحالة
create index if not exists payouts_status_idx on public.payouts (status, created_at desc);

-- 5) تأكيد صلاحيات القراءة للمسوّق على سحوباته (RLS policy موجودة من 20261218)
grant select on public.payouts to authenticated;

-- 6) تقرير سريع (مش تعديل بيانات)
do $$
declare n int;
begin
  select count(*) into n from public.products where is_active;
  raise notice 'منتجات ظاهرة: %', n;
end $$;

-- 7) products.uid نوعه text (مش uuid) — نصلّح توقيع admin_update_product
drop function if exists public.admin_update_product(uuid, text, numeric, numeric, numeric, text, boolean);

create or replace function public.admin_update_product(
  p_uid text, p_name text default null, p_price numeric default null, p_stock numeric default null,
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
grant execute on function public.admin_update_product(text, text, numeric, numeric, numeric, text, boolean) to authenticated;
