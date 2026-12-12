-- ---------------------------------------------------------------------------
-- 20270112 — تصليح admin_customer_cashback بعد ما اتأكد إن عمود o.order_no
-- مش موجود في جدول orders (الخطأ كان بيوقّف صفحة الكاش باك في لوحة الأدمن)
-- إضافي فقط: إعادة إنشاء الدالة بنفس المخرجات + قراءة آمنة للأعمدة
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
             'order_no',      coalesce(o ->> 'order_no', o ->> 'short_code', left(coalesce(o ->> 'id', ''), 8)),
             'phone',         cc.phone,
             'amount',        cc.amount,
             'mode',          cc.mode,
             'status',        cc.status,
             'pay_info',      cc.pay_info,
             'due_at',        cc.due_at,
             'customer_name', o ->> 'customer_name',
             'marketer_ref',  o ->> 'marketer_ref',
             'created_at',    cc.created_at)
           order by cc.created_at desc)
      from public.customer_cashback cc
      left join public.orders o on (o ->> 'id') = cc.order_id::text
     where cc.amount > 0
       and (q is null
            or lower(coalesce(cc.phone, '')) like '%' || q || '%'
            or lower(coalesce(o ->> 'customer_name', '')) like '%' || q || '%'
            or lower(coalesce(o ->> 'marketer_ref', '')) like '%' || q || '%')
     limit 500), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_customer_cashback(text) to authenticated;

-- نسخة مختصرة للعرض السريع في صفحة الأدمن (إحصاءات)
create or replace function public.admin_cashback_stats()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  return jsonb_build_object(
    'rows',      (select count(*) from public.customer_cashback where amount > 0),
    'available', coalesce((select sum(amount) from public.customer_cashback where status = 'available'), 0),
    'paid',      coalesce((select sum(amount) from public.customer_cashback where status = 'paid'), 0),
    'pending',   coalesce((select sum(amount) from public.customer_cashback where status not in ('available','paid')), 0),
    'products_cb', coalesce((select sum(case when (v ->> 'cashback') ~ '^[0-9]+(\.[0-9]+)?$'
                                              then (v ->> 'cashback')::numeric else 0 end)
                               from (select to_jsonb(x) v from public.products x) s), 0));
exception when others then
  return jsonb_build_object('error', sqlerrm);
end $fn$;

select 'ok: cashback fix' as done;
