-- ---------------------------------------------------------------------------
-- 20270214 — طلب أكتر من منتج في أوردر واحد: الأدمن يشوف المنتجات كلها
--   admin_orders_full بقى بيرجّع items (كل منتجات الأوردر) + ship_fee + qty
--   إضافة آمنة: نفس التوقيع، مفيش حذف بيانات.
-- ---------------------------------------------------------------------------

create or replace function public.admin_orders_full()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', v -> 'id', 'order_no', v -> 'order_no', 'pname', v -> 'pname',
             'product_id', v -> 'product_id', 'marketer_ref', v -> 'marketer_ref',
             'customer_name', v -> 'customer_name', 'customer_phone', v -> 'customer_phone',
             'city', v -> 'city', 'address', v -> 'address', 'note', v -> 'note',
             'qty', v -> 'qty', 'total', v -> 'total', 'status', v -> 'status',
             'unit_price', v -> 'unit_price', 'ship_fee', v -> 'ship_fee',
             'order_group', v -> 'order_group',
             'items', coalesce(v -> 'items', '[]'::jsonb),
             'items_count', coalesce(jsonb_array_length(v -> 'items'), 0),
             'cashback_amount', v -> 'cashback_amount', 'cashback_mode', v -> 'cashback_mode',
             'cb_pay_info', v -> 'cb_pay_info', 'status_reason', v -> 'status_reason',
             'created_at', v -> 'created_at',
             'source', case
                         when coalesce(v ->> 'product_id', '') like 'mkp:%' then 'store'
                         when coalesce(v ->> 'product_id', '') like 'lp:%' then 'landing'
                         when coalesce(v ->> 'product_id', '') like 'cart:%' then 'store'
                         else 'direct' end)
           order by v -> 'created_at' desc)
      from (select to_jsonb(x) as v from public.orders x
              order by x.created_at desc limit 500) s), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_orders_full() to authenticated;

select 'ok: admin orders items' as done;
