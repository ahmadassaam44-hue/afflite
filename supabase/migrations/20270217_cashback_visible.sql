-- ---------------------------------------------------------------------------
-- 20270217 — توحيد الكاش باك عشان يظهر على كروت المنتجات (الموقع + لوحة المسوّق)
--   الأدمن بيعدّل cashback_num · الموقع وصفحة المنتج بيقرأوا cashback_extra_num
--   فبقى بنوحّد الاتنين، وبعد كده أي تعديل من الأدمن بيتكتب في العمودين.
-- ---------------------------------------------------------------------------

-- (1) اللي متسجل في cashback_extra بس → يظهر في لوحة الأدمن كمان
update public.products
   set cashback_num = cashback_extra_num
 where coalesce(cashback_num, 0) = 0
   and coalesce(cashback_extra_num, 0) > 0;

-- (2) اللي الأدمن مسجّله في cashback_num (والعمولة متسجلة بشكل صريح) → يظهر للعميل
update public.products
   set cashback_extra_num = cashback_num
 where coalesce(cashback_extra_num, 0) = 0
   and coalesce(cashback_num, 0) > 0
   and coalesce(commission_num, 0) > 0;

select 'ok: cashback unified' as done;
