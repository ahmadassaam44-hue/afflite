-- ============================================================================
-- 20270119_admin_products_cashback_fix.sql
-- إصلاح تضارب الكاش باك في لوحة الأدمن:
--   - المتجر (sb.js mapProduct) يقرأ cashback_extra_num ككاش باك العميل،
--     بينما admin_products / admin_product / admin_product_save / admin_update_product
--     كانت بتقرا وبتكتب في العمود القديم cashback_num.
--   - التحديث ده بيوحّدهم كلهم على cashback_extra_num.
-- ============================================================================

create or replace function public.admin_products(p_query text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; q text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  q := lower(nullif(trim(coalesce(p_query, '')), ''));
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'uid', v ->> 'uid', 'name', v ->> 'name',
             'price', coalesce((v ->> 'price_num')::numeric, 0),
             'stock', coalesce((v ->> 'stock_num')::numeric, 0),
             'commission', coalesce((v ->> 'commission_num')::numeric, (v ->> 'commission')::numeric, 0),
             'cashback', coalesce((v ->> 'cashback_extra_num')::numeric, 0),
             'cashback_legacy', coalesce((v ->> 'cashback_num')::numeric, 0),
             'category', v ->> 'category',
             'active', coalesce((v ->> 'is_active')::boolean, true),
             'hot', coalesce((v ->> 'hot')::boolean, false),
             'rank', coalesce((v ->> 'rank_num')::numeric, 999),
             'image', coalesce(v ->> 'image_url', v -> 'images' ->> 0),
             'image_url', coalesce(v ->> 'image_url', v -> 'images' ->> 0),
             'images', coalesce(v -> 'images', '[]'::jsonb),
             'description', v ->> 'description',
             'details', v ->> 'details',
             'notes', v ->> 'notes',
             'material', v ->> 'material',
             'warranty', v ->> 'warranty',
             'video_url', v ->> 'video_url',
             'drive_url', v ->> 'drive_url',
             'sizes', coalesce(v -> 'sizes', '[]'::jsonb),
             'colors', coalesce(v -> 'colors', '[]'::jsonb),
             'sizes_n', jsonb_array_length(coalesce(v -> 'sizes', '[]'::jsonb)),
             'colors_n', jsonb_array_length(coalesce(v -> 'colors', '[]'::jsonb)),
             'updated_at', v ->> 'updated_at')
           order by coalesce((v ->> 'rank_num')::numeric, 999), v ->> 'name')
      from (select to_jsonb(x) as v from public.products x) s
     where q is null or lower(coalesce(v ->> 'name', '')) like '%' || q || '%'
            or lower(coalesce(v ->> 'category', '')) like '%' || q || '%'
     limit 400), '[]'::jsonb);
end $fn$;
grant execute on function public.admin_products(text) to authenticated;

create or replace function public.admin_product(p_uid text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; v jsonb;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  select to_jsonb(x) into v from public.products x where x.uid = p_uid;
  if v is null then return null; end if;
  return jsonb_build_object(
    'uid', v ->> 'uid', 'name', v ->> 'name', 'category', v ->> 'category',
    'price', coalesce((v ->> 'price_num')::numeric, 0), 'price_text', v ->> 'price_text',
    'commission', coalesce((v ->> 'commission_num')::numeric, (v ->> 'commission')::numeric, 0),
    'cashback', coalesce((v ->> 'cashback_extra_num')::numeric, 0),
    'cashback_extra', coalesce((v ->> 'cashback_extra_num')::numeric, 0),
    'cashback_legacy', coalesce((v ->> 'cashback_num')::numeric, 0),
    'stock', coalesce((v ->> 'stock_num')::numeric, (v ->> 'stock')::numeric, 0),
    'image_url', coalesce(v ->> 'image_url', v -> 'images' ->> 0),
    'images', coalesce(v -> 'images', '[]'::jsonb),
    'description', v ->> 'description', 'details', v ->> 'details', 'notes', v ->> 'notes',
    'sizes', coalesce(v -> 'sizes', '[]'::jsonb), 'colors', coalesce(v -> 'colors', '[]'::jsonb),
    'material', v ->> 'material', 'warranty', v ->> 'warranty', 'specs', v -> 'specs',
    'video_url', v ->> 'video_url', 'drive_url', v ->> 'drive_url',
    'active', coalesce((v ->> 'is_active')::boolean, true),
    'hot', coalesce((v ->> 'hot')::boolean, false),
    'rank', coalesce((v ->> 'rank_num')::numeric, 999),
    'short_code', v ->> 'short_code', 'updated_at', v ->> 'updated_at');
end $fn$;
grant execute on function public.admin_product(text) to authenticated;

create or replace function public.admin_product_save(p_uid text default null, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  me text; uid2 text; newp boolean;
  pairs jsonb := '{}'::jsonb;
  c_list text; v_list text; set_list text; v_sql text;
  v_num numeric; v_txt text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'bad payload'; end if;

  newp := coalesce(trim(coalesce(p_uid, '')), '') = '';
  uid2 := case when newp
               then coalesce(nullif(trim(coalesce(p ->> 'uid', '')), ''),
                             'adm-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
               else p_uid end;

  if newp then
    if coalesce(trim(coalesce(p ->> 'name', '')), '') = '' then raise exception 'اسم المنتج مطلوب'; end if;
    pairs := pairs || jsonb_build_object('uid', quote_literal(uid2));
    pairs := pairs || jsonb_build_object('id', quote_literal(uid2));
    pairs := pairs || jsonb_build_object('plat', quote_literal('lang'));
    pairs := pairs || jsonb_build_object('platform',
      coalesce((select quote_literal(x.platform) from public.products x
                 where nullif(trim(coalesce(x.platform, '')), '') is not null limit 1),
               quote_literal('store')));
    pairs := pairs || jsonb_build_object('ext_id', quote_literal(uid2));
    pairs := pairs || jsonb_build_object('source_status', quote_literal('active'));
    pairs := pairs || jsonb_build_object('name', quote_literal(trim(p ->> 'name')));
  elsif p ? 'name' then
    pairs := pairs || jsonb_build_object('name', coalesce(quote_literal(nullif(trim(coalesce(p ->> 'name', '')), '')), 'null'));
  end if;

  foreach v_txt in array array['category','description','details','notes','material','warranty','video_url','drive_url','image_url'] loop
    if p ? v_txt then
      pairs := pairs || jsonb_build_object(v_txt, coalesce(quote_literal(nullif(trim(coalesce(p ->> v_txt, '')), '')), 'null'));
    end if;
  end loop;

  foreach v_txt in array array['price','commission','cashback','cashback_extra','stock','rank'] loop
    if p ? v_txt and nullif(trim(coalesce(p ->> v_txt, '')), '') is not null then
      v_num := (p ->> v_txt)::numeric;
      if v_txt = 'price' then
        pairs := pairs || jsonb_build_object('price', quote_literal(v_num));
        pairs := pairs || jsonb_build_object('price_num', quote_literal(v_num));
        pairs := pairs || jsonb_build_object('price_text', quote_literal(trim(to_char(v_num, 'FM999999990')) || ' جنيه'));
      elsif v_txt = 'commission' then
        pairs := pairs || jsonb_build_object('commission_num', quote_literal(v_num));
        pairs := pairs || jsonb_build_object('commission', quote_literal(v_num));
      elsif v_txt in ('cashback', 'cashback_extra') then
        pairs := pairs || jsonb_build_object('cashback_extra_num', quote_literal(v_num));
      elsif v_txt = 'stock' then
        pairs := pairs || jsonb_build_object('stock_num', quote_literal(v_num));
        pairs := pairs || jsonb_build_object('stock', quote_literal(v_num::int));
      elsif v_txt = 'rank' then
        pairs := pairs || jsonb_build_object('rank', quote_literal(v_num));
        pairs := pairs || jsonb_build_object('rank_num', quote_literal(v_num));
      end if;
    end if;
  end loop;

  foreach v_txt in array array['images','sizes','colors'] loop
    if jsonb_typeof(p -> v_txt) = 'array' then
      pairs := pairs || jsonb_build_object(v_txt, quote_literal((p -> v_txt)::text) || '::jsonb');
    end if;
  end loop;

  if p ? 'active' then
    pairs := pairs || jsonb_build_object('is_active', case when (p ->> 'active')::boolean then 'true' else 'false' end);
  end if;
  if p ? 'hot' then
    pairs := pairs || jsonb_build_object('hot', case when (p ->> 'hot')::boolean then 'true' else 'false' end);
  end if;

  if newp then
    pairs := pairs || jsonb_build_object('short_code', quote_literal(upper(substr(md5(uid2), 1, 6))));
  end if;
  pairs := pairs || jsonb_build_object('updated_at', 'now()');

  if newp then
    select string_agg(format('%I', e.key), ', ' order by e.key),
           string_agg(e.value, ', ' order by e.key)
      into c_list, v_list
      from jsonb_each_text(pairs) e
     where e.key = any (public._prod_cols());
    if coalesce(c_list, '') = '' then raise exception 'products table has no writable columns'; end if;
    v_sql := format('insert into public.products (%s) values (%s)', c_list, v_list);
    execute v_sql;
  else
    select string_agg(format('%I = %s', e.key, e.value), ', ' order by e.key)
      into set_list
      from jsonb_each_text(pairs) e
     where e.key = any (public._prod_cols());
    if coalesce(set_list, '') = '' then raise exception 'nothing to update'; end if;
    execute format('update public.products set %s where uid = %L', set_list, uid2);
    if not found then raise exception 'product not found'; end if;
  end if;

  return public.admin_product(uid2);
end $fn$;
grant execute on function public.admin_product_save(text, jsonb) to authenticated;

create or replace function public.admin_update_product(
  p_uid text, p_name text default null, p_price numeric default null, p_stock numeric default null,
  p_cashback numeric default null, p_category text default null, p_active boolean default null,
  p_commission numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text; pairs jsonb := '{}'::jsonb; set_list text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;

  if coalesce(trim(coalesce(p_name, '')), '') <> '' then
    pairs := pairs || jsonb_build_object('name', quote_literal(trim(p_name)));
  end if;
  if p_price is not null then
    pairs := pairs || jsonb_build_object('price_num', quote_literal(p_price));
    pairs := pairs || jsonb_build_object('price_text', quote_literal(trim(to_char(p_price, 'FM999999990')) || ' جنيه'));
  end if;
  if p_stock is not null then
    pairs := pairs || jsonb_build_object('stock_num', quote_literal(p_stock));
    pairs := pairs || jsonb_build_object('stock', quote_literal(p_stock::int));
  end if;
  if p_commission is not null then
    pairs := pairs || jsonb_build_object('commission_num', quote_literal(p_commission));
    pairs := pairs || jsonb_build_object('commission', quote_literal(p_commission));
  end if;
  if p_cashback is not null then
    pairs := pairs || jsonb_build_object('cashback_extra_num', quote_literal(p_cashback));
  end if;
  if coalesce(trim(coalesce(p_category, '')), '') <> '' then
    pairs := pairs || jsonb_build_object('category', quote_literal(trim(p_category)));
  end if;
  if p_active is not null then
    pairs := pairs || jsonb_build_object('is_active', case when p_active then 'true' else 'false' end);
  end if;
  pairs := pairs || jsonb_build_object('updated_at', 'now()');

  select string_agg(format('%I = %s', e.key, e.value), ', ' order by e.key)
    into set_list
    from jsonb_each_text(pairs) e
   where e.key = any (public._prod_cols());
  if coalesce(set_list, '') = '' then raise exception 'nothing to update'; end if;
  execute format('update public.products set %s where uid = %L', set_list, p_uid);

  return jsonb_build_object('ok', true);
end $fn$;
grant execute on function public.admin_update_product(text, text, numeric, numeric, numeric, text, boolean, numeric) to authenticated;

select 'ok: admin products cashback fixed' as done;