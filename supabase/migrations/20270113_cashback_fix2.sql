-- ---------------------------------------------------------------------------
-- 20270113 — تصليح تاني لـ admin_customer_cashback:
-- الجوين على to_jsonb(orders) عشان مفيش أي اعتماد على أسماء أعمدة قديمة
-- ---------------------------------------------------------------------------

create or replace function public.admin_customer_cashback(p_query text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; q text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then
    raise exception 'not admin';
  end if;

  begin
    perform public.release_customer_cashback();
  exception when others then null;
  end;

  q := lower(nullif(trim(coalesce(p_query, '')), ''));

  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'order_id',      cc.order_id,
             'order_no',      coalesce(oj.o ->> 'order_no', oj.o ->> 'short_code', left(coalesce(oj.o ->> 'id', ''), 8)),
             'phone',         cc.phone,
             'amount',        cc.amount,
             'mode',          cc.mode,
             'status',        cc.status,
             'pay_info',      cc.pay_info,
             'due_at',        cc.due_at,
             'customer_name', oj.o ->> 'customer_name',
             'marketer_ref',  oj.o ->> 'marketer_ref',
             'created_at',    cc.created_at)
           order by cc.created_at desc)
      from public.customer_cashback cc
      left join (select to_jsonb(x) as o from public.orders x) oj
             on (oj.o ->> 'id') = cc.order_id::text
     where cc.amount > 0
       and (q is null
            or lower(coalesce(cc.phone, '')) like '%' || q || '%'
            or lower(coalesce(oj.o ->> 'customer_name', '')) like '%' || q || '%'
            or lower(coalesce(oj.o ->> 'marketer_ref', '')) like '%' || q || '%')
     limit 500), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_customer_cashback(text) to authenticated;

select 'ok: cashback fix 2' as done;
