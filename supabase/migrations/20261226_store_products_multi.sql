-- ============================================================================
-- 20261226 — منتجات المسوّق: صور متعددة + مخزون + تفاصيل، وتعديل حر لكل حاجة
-- إضافي فقط: مفيش حذف أي بيانات موجودة
-- ============================================================================

alter table public.marketer_products add column if not exists images  jsonb not null default '[]'::jsonb;
alter table public.marketer_products add column if not exists bullets jsonb not null default '[]'::jsonb;
alter table public.marketer_products add column if not exists stock   numeric;

-- ---------------------------------------------------------------------------
-- حفظ منتج المسوّق: كل الحقول بتتعدّل بحرية (الاسم/السعر/الصور/الوصف/التفاصيل)
-- ---------------------------------------------------------------------------
drop function if exists public.my_product_save(bigint, text, numeric, numeric, text, text, text, boolean);

create or replace function public.my_product_save(
  p_id bigint default null, p_name text default null, p_price numeric default null,
  p_old_price numeric default null, p_image_url text default null, p_description text default null,
  p_color text default null, p_active boolean default null,
  p_images jsonb default null, p_stock numeric default null, p_bullets jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text; pid bigint;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then raise exception 'login required'; end if;

  if coalesce(p_id, 0) > 0 then
    update public.marketer_products
       set name = coalesce(nullif(trim(p_name), ''), name),
           price = coalesce(p_price, price),
           old_price = case when p_old_price is null then old_price
                            when p_old_price <= 0 then null else p_old_price end,
           image_url = case when p_image_url is null then image_url else nullif(trim(p_image_url), '') end,
           description = case when p_description is null then description else nullif(trim(p_description), '') end,
           color = case when p_color is null then color else nullif(trim(p_color), '') end,
           images = coalesce(p_images, images),
           stock = case when p_stock is null then stock when p_stock < 0 then null else p_stock end,
           bullets = coalesce(p_bullets, bullets),
           active = coalesce(p_active, active),
           updated_at = now()
     where id = p_id and ref_code = rc;
    return public.my_store();
  end if;

  if coalesce(trim(p_name), '') = '' then raise exception 'name required'; end if;
  insert into public.marketer_products(ref_code, name, price, old_price, image_url, description,
                                       color, active, images, stock, bullets)
  values (rc, trim(p_name), coalesce(p_price, 0),
          case when coalesce(p_old_price, 0) <= 0 then null else p_old_price end,
          nullif(trim(coalesce(p_image_url, '')), ''), nullif(trim(coalesce(p_description, '')), ''),
          nullif(trim(coalesce(p_color, '')), ''), coalesce(p_active, true),
          coalesce(p_images, '[]'::jsonb),
          case when p_stock is null or p_stock < 0 then null else p_stock end,
          coalesce(p_bullets, '[]'::jsonb))
  returning id into pid;
  return public.my_store();
end $fn$;
grant execute on function public.my_product_save(bigint, text, numeric, numeric, text, text, text, boolean, jsonb, numeric, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- قراءة المتجر (للمسوّق) مع الصور والمخزون والتفاصيل
-- ---------------------------------------------------------------------------
create or replace function public.my_store()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text; me text; nm text; st public.marketer_stores;
begin
  rc := public.my_ref_code();
  me := public.my_email();
  if coalesce(rc, '') = '' then raise exception 'login required'; end if;
  select * into st from public.marketer_stores where ref_code = rc;
  select coalesce(nullif(trim(m.name), ''), split_part(me, '@', 1)) into nm from public.marketers m where m.ref_code = rc;
  return jsonb_build_object(
    'store', jsonb_build_object(
       'ref_code', rc,
       'name', coalesce(st.name, 'متجر ' || coalesce(nm, '')),
       'tagline', coalesce(st.tagline, ''),
       'support_phone', coalesce(st.support_phone, ''),
       'support_wa', coalesce(st.support_wa, ''),
       'theme', coalesce(st.theme, 'violet'),
       'active', coalesce(st.active, true)),
    'products', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'price', p.price, 'old_price', p.old_price,
        'image_url', p.image_url, 'images', coalesce(p.images, '[]'::jsonb),
        'bullets', coalesce(p.bullets, '[]'::jsonb), 'stock', p.stock,
        'description', p.description, 'color', p.color,
        'active', p.active, 'sort', p.sort) order by p.sort, p.id)
      from public.marketer_products p where p.ref_code = rc), '[]'::jsonb),
    'landings', coalesce((select jsonb_agg(jsonb_build_object(
        'id', l.id, 'product_id', l.product_id, 'code', l.code, 'title', l.title,
        'headline', l.headline, 'sub', l.sub, 'price', l.price, 'old_price', l.old_price,
        'image_url', l.image_url, 'bullets', l.bullets, 'offer_text', l.offer_text,
        'discount_pct', l.discount_pct, 'views', l.views, 'active', l.active)
        order by l.created_at desc)
      from public.landing_pages l where l.ref_code = rc), '[]'::jsonb));
end $fn$;
grant execute on function public.my_store() to authenticated;

-- ---------------------------------------------------------------------------
-- صفحة المتجر العامة (بدون تسجيل دخول)
-- ---------------------------------------------------------------------------
create or replace function public.shop_public(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text; st public.marketer_stores; nm text;
begin
  rc := upper(trim(coalesce(p_code, '')));
  if rc = '' then return null; end if;
  select * into st from public.marketer_stores where ref_code = rc;
  select coalesce(nullif(trim(m.name), ''), split_part(m.email, '@', 1)) into nm
    from public.marketers m where upper(m.ref_code) = rc;
  return jsonb_build_object(
    'ref_code', rc,
    'name', coalesce(st.name, 'متجر ' || coalesce(nm, '')),
    'tagline', coalesce(st.tagline, ''),
    'support_phone', coalesce(st.support_phone, ''),
    'support_wa', coalesce(st.support_wa, ''),
    'theme', coalesce(st.theme, 'violet'),
    'products', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'price', p.price, 'old_price', p.old_price,
        'image_url', p.image_url, 'images', coalesce(p.images, '[]'::jsonb),
        'bullets', coalesce(p.bullets, '[]'::jsonb), 'stock', p.stock,
        'description', p.description, 'color', p.color,
        'landing', (select l.code from public.landing_pages l
                     where l.product_id = p.id and l.active order by l.created_at desc limit 1))
        order by p.sort, p.id)
      from public.marketer_products p where p.ref_code = rc and p.active), '[]'::jsonb));
end $fn$;
grant execute on function public.shop_public(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- صفحة الهبوط العامة: بتاخد صور المنتج لو مفيش صورة مخصصة
-- ---------------------------------------------------------------------------
create or replace function public.landing_public(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare l public.landing_pages; st public.marketer_stores; nm text; pr public.marketer_products;
begin
  select * into l from public.landing_pages where code = upper(trim(coalesce(p_code, ''))) and active;
  if l.id is null then return null; end if;
  update public.landing_pages set views = coalesce(views, 0) + 1 where id = l.id;
  select * into st from public.marketer_stores where ref_code = l.ref_code;
  select coalesce(nullif(trim(m.name), ''), split_part(m.email, '@', 1)) into nm
    from public.marketers m where upper(m.ref_code) = upper(l.ref_code);
  if l.product_id is not null then select * into pr from public.marketer_products where id = l.product_id; end if;
  return jsonb_build_object(
    'code', l.code, 'ref_code', l.ref_code, 'title', l.title, 'headline', l.headline, 'sub', l.sub,
    'price', coalesce(l.price, pr.price), 'old_price', coalesce(l.old_price, pr.old_price),
    'image_url', coalesce(l.image_url, pr.image_url), 'bullets', l.bullets,
    'offer_text', l.offer_text, 'discount_pct', l.discount_pct,
    'images', coalesce(pr.images, '[]'::jsonb),
    'product_name', coalesce(pr.name, l.title),
    'product_desc', pr.description,
    'store_name', coalesce(st.name, 'متجر ' || coalesce(nm, '')),
    'support_phone', coalesce(st.support_phone, ''),
    'support_wa', coalesce(st.support_wa, ''),
    'theme', coalesce(st.theme, 'violet'));
end $fn$;
grant execute on function public.landing_public(text) to anon, authenticated;
