-- ---------------------------------------------------------------------------
-- 20270215 — فوتر متجر المسوّق + بيكسل الإعلانات (جوجل / ميتا / تيكتوك)
--   marketer_stores: footer jsonb (نص + لينكات + سوشيال)، pixels jsonb
--   landing_pages:   pixels jsonb
--   دوال جديدة: my_store_extras(p_footer, p_pixels) · my_landing_pixels(p_id, p_pixels)
--   my_store / shop_public / landing_public بيرجّعوا الحقول الجديدة
-- ---------------------------------------------------------------------------

alter table public.marketer_stores add column if not exists footer jsonb;
alter table public.marketer_stores add column if not exists pixels jsonb;
alter table public.landing_pages   add column if not exists pixels jsonb;

-- (1) my_store: + footer + pixels + pixels لكل صفحة هبوط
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
       'views', coalesce(st.views, 0),
       'banner', coalesce(st.banner, '[]'::jsonb),
       'images', coalesce(st.images, '[]'::jsonb),
       'footer', coalesce(st.footer, '{}'::jsonb),
       'pixels', coalesce(st.pixels, '{}'::jsonb),
       'active', coalesce(st.active, true)),
    'products', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'price', p.price, 'old_price', p.old_price,
        'image_url', p.image_url, 'images', coalesce(p.images, '[]'::jsonb),
        'bullets', coalesce(p.bullets, '[]'::jsonb), 'stock', p.stock,
        'description', p.description, 'color', p.color, 'views', coalesce(p.views, 0),
        'source_uid', p.source_uid,
        'category', coalesce(nullif(trim(pc.category), ''), 'منتجات'),
        'sold', coalesce(s.sold, 0),
        'active', p.active, 'sort', p.sort) order by p.sort, p.id)
      from public.marketer_products p
      left join public.products pc on pc.uid = p.source_uid
      left join lateral (
        select count(*)::int as sold from public.orders o
         where o.product_id = 'mkp:' || p.id::text) s on true
      where p.ref_code = rc), '[]'::jsonb),
    'landings', coalesce((select jsonb_agg(jsonb_build_object(
        'id', l.id, 'product_id', l.product_id, 'code', l.code, 'title', l.title,
        'headline', l.headline, 'sub', l.sub, 'price', l.price, 'old_price', l.old_price,
        'image_url', l.image_url, 'bullets', l.bullets, 'offer_text', l.offer_text,
        'discount_pct', l.discount_pct, 'views', l.views, 'active', l.active,
        'pixels', coalesce(l.pixels, '{}'::jsonb))
        order by l.created_at desc)
      from public.landing_pages l where l.ref_code = rc), '[]'::jsonb));
end $fn$;
grant execute on function public.my_store() to authenticated;

-- (2) my_store_extras: حفظ الفوتر + البيكسل
create or replace function public.my_store_extras(p_footer jsonb default null, p_pixels jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then raise exception 'login required'; end if;
  insert into public.marketer_stores(ref_code, footer, pixels, updated_at)
  values (rc, p_footer, p_pixels, now())
  on conflict (ref_code) do update
    set footer = coalesce(excluded.footer, public.marketer_stores.footer),
        pixels = coalesce(excluded.pixels, public.marketer_stores.pixels),
        updated_at = now();
  return public.my_store();
end $fn$;
grant execute on function public.my_store_extras(jsonb, jsonb) to authenticated;

-- (3) my_landing_pixels: بيكسل صفحة هبوط معيّنة (بحدود ملكية المسوّق)
create or replace function public.my_landing_pixels(p_id bigint, p_pixels jsonb)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then raise exception 'login required'; end if;
  update public.landing_pages set pixels = coalesce(p_pixels, '{}'::jsonb)
   where id = p_id and ref_code = rc;
  return public.my_store();
end $fn$;
grant execute on function public.my_landing_pixels(bigint, jsonb) to authenticated;

-- (4) shop_public: + footer + pixels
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
    'banner', coalesce(st.banner, '[]'::jsonb),
    'images', coalesce(st.images, '[]'::jsonb),
    'footer', coalesce(st.footer, '{}'::jsonb),
    'pixels', coalesce(st.pixels, '{}'::jsonb),
    'categories', coalesce((
      select jsonb_agg(distinct coalesce(nullif(trim(pc.category), ''), 'منتجات'))
        from public.marketer_products p
        left join public.products pc on pc.uid = p.source_uid
       where p.ref_code = rc and p.active), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'price', p.price, 'old_price', p.old_price,
        'image_url', p.image_url, 'images', coalesce(p.images, '[]'::jsonb),
        'bullets', coalesce(p.bullets, '[]'::jsonb), 'stock', p.stock,
        'description', p.description, 'color', p.color,
        'category', coalesce(nullif(trim(pc.category), ''), 'منتجات'),
        'sold', coalesce(s.sold, 0),
        'landing', (select l.code from public.landing_pages l
                     where l.product_id = p.id and l.active order by l.created_at desc limit 1))
        order by p.sort, p.id)
      from public.marketer_products p
      left join public.products pc on pc.uid = p.source_uid
      left join lateral (
        select count(*)::int as sold from public.orders o
         where o.product_id = 'mkp:' || p.id::text) s on true
      where p.ref_code = rc and p.active), '[]'::jsonb));
end $fn$;
grant execute on function public.shop_public(text) to anon, authenticated;

-- (5) landing_public: + pixels
create or replace function public.landing_public(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare l public.landing_pages; nm text; pr public.marketer_products; wa text;
        gal jsonb; offs jsonb; ups jsonb; st public.marketer_stores; px jsonb;
begin
  select * into l from public.landing_pages where code = upper(trim(coalesce(p_code, ''))) and active;
  if l.id is null then return null; end if;
  update public.landing_pages set views = coalesce(views, 0) + 1 where id = l.id;

  select coalesce(nullif(trim(m.name), ''), split_part(m.email, '@', 1)) into nm
    from public.marketers m where upper(m.ref_code) = upper(l.ref_code);

  if l.product_id is not null then select * into pr from public.marketer_products where id = l.product_id; end if;

  wa := nullif(regexp_replace(coalesce(l.wa_phone, ''), '\D', '', 'g'), '');

  /* بيكسل الصفحة، ولو مش محدد نستخدم بيكسل متجر المسوّق */
  select * into st from public.marketer_stores where ref_code = l.ref_code;
  px := coalesce(nullif(l.pixels, '{}'::jsonb), null);
  if px is null then px := coalesce(st.pixels, '{}'::jsonb); end if;

  gal := coalesce(nullif(l.gallery, '[]'::jsonb), null);
  if gal is null and pr.id is not null then gal := coalesce(nullif(pr.images, '[]'::jsonb), null); end if;
  if gal is null then
    gal := '[]'::jsonb;
    if coalesce(l.image_url, pr.image_url, '') <> '' then
      gal := jsonb_build_array(coalesce(l.image_url, pr.image_url));
    end if;
  end if;

  offs := coalesce(nullif(l.qty_offers, '[]'::jsonb), null);
  if offs is null then offs := coalesce(pr.qty_offers, '[]'::jsonb); end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', x.id, 'name', x.name, 'price', x.price, 'old_price', x.old_price,
           'image_url', x.image_url)), '[]'::jsonb)
    into ups
    from (select p.id, p.name, p.price, p.old_price, p.image_url
            from public.marketer_products p
           where upper(p.ref_code) = upper(l.ref_code)
             and coalesce(p.active, true)
             and (l.product_id is null or p.id <> l.product_id)
           order by p.sort asc, p.id desc
           limit 4) x;

  return jsonb_build_object(
    'code', l.code, 'ref_code', l.ref_code, 'title', l.title, 'headline', l.headline, 'sub', l.sub,
    'price', coalesce(l.price, pr.price), 'old_price', coalesce(l.old_price, pr.old_price),
    'image_url', coalesce(l.image_url, pr.image_url), 'bullets', l.bullets,
    'offer_text', l.offer_text, 'discount_pct', l.discount_pct,
    'gallery', gal, 'video_url', coalesce(l.video_url, ''),
    'features', coalesce(l.features, '[]'::jsonb), 'qty_offers', offs, 'upsell', ups,
    'pixels', px,
    'product_name', coalesce(pr.name, l.title),
    'product_desc', pr.description,
    'seller_name', nm,
    'wa_phone', coalesce(wa, ''),
    'support_phone', coalesce(wa, ''));
end $fn$;
grant execute on function public.landing_public(text) to anon, authenticated;

select 'ok: store footer + pixels' as done;
