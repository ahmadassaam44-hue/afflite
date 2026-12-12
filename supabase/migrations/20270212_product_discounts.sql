-- ---------------------------------------------------------------------------
-- 20270212 — خصومات الأسعار على مستوى المنتج (الأدمن)
--   (1) تأكيد وجود products.old_price (السعر قبل الخصم)
--   (2) دالة أدمن جديدة: admin_set_discount(uid, price, old_price)
--       - بتغيّر سعر البيع، وبتحدد السعر قبل الخصم
--       - لو السعر قبل الخصم <= سعر البيع → الخصم بيتشال (null)
--       - بترجّع المنتج + نسبة الخصم المحسوبة
--   كل حاجة إضافية وآمنة، مفيش حذف لأي بيانات.
-- ---------------------------------------------------------------------------

alter table public.products add column if not exists old_price numeric(12,2);

create or replace function public.admin_set_discount(
  p_uid text,
  p_price numeric default null,
  p_old_price numeric default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  pr public.products;
  np numeric;
  op numeric;
  pct numeric;
begin
  if not public.am_i_admin() then
    raise exception 'not admin';
  end if;

  select * into pr from public.products where uid = trim(coalesce(p_uid, ''));
  if pr.uid is null then
    raise exception 'product not found';
  end if;

  np := case when p_price is null then pr.price_num else round(p_price, 2) end;

  if p_old_price is null then
    op := pr.old_price;                                  -- سيبها زي ما هي
  elsif p_old_price <= 0 or (np is not null and p_old_price <= np) then
    op := null;                                          -- مفيش خصم
  else
    op := round(p_old_price, 2);
  end if;

  update public.products
     set price_num  = np,
         price_text = case when np is null then price_text
                           else trim(to_char(np, 'FM999999990')) || ' جنيه' end,
         old_price  = op,
         updated_at = now()
   where uid = pr.uid;

  pct := case when op is not null and np is not null and op > np
              then round(100 * (1 - np / op), 1) else null end;

  select * into pr from public.products where uid = pr.uid;

  return jsonb_build_object(
    'uid', pr.uid,
    'price', pr.price_num,
    'old_price', pr.old_price,
    'discount_pct', pct);
end $fn$;

grant execute on function public.admin_set_discount(text, numeric, numeric) to authenticated;
