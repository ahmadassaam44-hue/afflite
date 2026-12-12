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
