-- ---------------------------------------------------------------------------
-- 20270219 — كل منتج لازم يبقى عليه كاش باك
--   المنتجات اللي كاش باكها صافر بيتحسب لها نسبة من سعرها:
--     4%  لو السعر <= 599 ج
--     3%  لو السعر >= 600 ج
--   + trigger يملأ تلقائيًا لأي منتج جديد أو لما السعر يتغير والكاش باك صافر.
-- ---------------------------------------------------------------------------

create or replace function public.cb_tier(p_price numeric)
returns numeric language sql immutable as $fn$
  select case when coalesce(p_price, 0) <= 0 then 0::numeric
              else round(coalesce(p_price, 0) * (case when coalesce(p_price, 0) <= 599 then 0.04 else 0.03 end))
         end
$fn$;

-- ملء الصافر بس (مش بنلمس أي كاش باك متسجل يدويًا)
update public.products
   set cashback_num = public.cb_tier(price_num),
       cashback_extra_num = public.cb_tier(price_num),
       updated_at = now()
 where coalesce(cashback_num, 0) = 0
   and coalesce(cashback_extra_num, 0) = 0
   and coalesce(price_num, 0) > 0;

create or replace function public.products_cb_autofill()
returns trigger language plpgsql as $fn$
begin
  if coalesce(new.cashback_num, 0) = 0 and coalesce(new.cashback_extra_num, 0) = 0
     and coalesce(new.price_num, 0) > 0 then
    new.cashback_num := public.cb_tier(new.price_num);
    new.cashback_extra_num := public.cb_tier(new.price_num);
  elsif coalesce(new.cashback_extra_num, 0) = 0 and coalesce(new.cashback_num, 0) > 0 then
    new.cashback_extra_num := new.cashback_num;
  elsif coalesce(new.cashback_num, 0) = 0 and coalesce(new.cashback_extra_num, 0) > 0 then
    new.cashback_num := new.cashback_extra_num;
  end if;
  return new;
end $fn$;

drop trigger if exists trg_products_cb_autofill on public.products;
create trigger trg_products_cb_autofill
before insert or update of price_num, cashback_num, cashback_extra_num on public.products
for each row execute function public.products_cb_autofill();

select 'ok: cashback autofill' as done;
