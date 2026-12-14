-- 20270223 — فرق السعر اللي المسوّق بيحدده بيروح له (عمولة على القطعة)
-- إضافي فقط: مفيش حذف أو تعديل أي بيانات موجودة.
--
-- القاعدة:
--   المسوّق بياخد لينك فيه السعر اللي هو حدده (s.html?...&pr=).
--   لما أوردر يجي من اللينك ده:
--     • السعر اللي العميل دفعه = orders.market_price
--     • سعر الكتالوج           = products.price_num
--     • عمولته على القطعة      = market_price - price_num  (بحد أقصى ٢× سعر الكتالوج للأمان)
--   ولو هو اللي سجّل الأوردر بنفسه من لوحته (comm_unit متحدد بإيده) — منلمسش رقمه.

create or replace function public.orders_price_comm()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $f$
declare
  base   numeric;
  mp     numeric;
  caller text;
  is_mk  boolean := false;
begin
  if coalesce(trim(new.marketer_ref), '') = '' then return new; end if;
  if coalesce(trim(new.product_id), '') = '' then return new; end if;

  -- هل اللي بيسجّل هو المسوّق صاحب الكود؟ (أوردر من لوحته → عمولته اللي كتبها)
  caller := lower(coalesce(auth.jwt() ->> 'email', ''));
  if caller <> '' then
    select exists (
      select 1 from public.marketers m
       where upper(coalesce(m.ref_code, '')) = upper(trim(new.marketer_ref))
         and lower(m.email) = caller) into is_mk;
  end if;
  if is_mk and new.comm_unit is not null then
    return new;
  end if;

  select coalesce(p.price_num, 0) into base
    from public.products p
   where p.uid::text = trim(new.product_id)
   limit 1;
  if not found or coalesce(base, 0) <= 0 then return new; end if;

  mp := coalesce(new.market_price, 0);
  if mp <= base then
    new.comm_unit := 0;
    return new;
  end if;

  -- الفرق كله للمسوّق، بحد أقصى ضعف سعر الكتالوج (حماية من أي قيمة غريبة)
  new.comm_unit := least(floor(mp - base), base * 2);
  return new;
end $f$;

revoke all on function public.orders_price_comm() from public, anon, authenticated;

drop trigger if exists trg_orders_comm_price on public.orders;
create trigger trg_orders_comm_price
  before insert on public.orders
  for each row execute function public.orders_price_comm();
