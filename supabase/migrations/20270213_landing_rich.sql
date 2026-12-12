-- ---------------------------------------------------------------------------
-- 20270213 — صفحة هبوط غنية: معرض صور، فيديو، مميزات، عروض كمية، أبسل، شحن مجاني
--   كل الإضافات آمنة (add column if not exists / create or replace) ومفيش حذف بيانات.
-- ---------------------------------------------------------------------------

-- (1) أعمدة جديدة
alter table public.landing_pages      add column if not exists gallery    jsonb default '[]'::jsonb;
alter table public.landing_pages      add column if not exists video_url  text;
alter table public.landing_pages      add column if not exists features   jsonb default '[]'::jsonb;
alter table public.landing_pages      add column if not exists qty_offers jsonb default '[]'::jsonb;
alter table public.marketer_products  add column if not exists qty_offers jsonb default '[]'::jsonb;
alter table public.products           add column if not exists qty_offers jsonb default '[]'::jsonb;

-- (2) إعدادات الموقع: حد الشحن المجاني
create or replace function public.site_info()
returns jsonb language sql security definer set search_path = public as $fn$
  select jsonb_build_object(
    'site_name',     coalesce((select value from public.app_settings where key = 'site_name'), 'لانج-lang'),
    'support_wa',    coalesce((select value from public.app_settings where key = 'support_wa'), ''),
    'support_email', coalesce((select value from public.app_settings where key = 'support_email'), ''),
    'site_phone',    coalesce((select value from public.app_settings where key = 'site_phone'), ''),
    'hero_title',    coalesce((select value from public.app_settings where key = 'hero_title'), ''),
    'hero_sub',      coalesce((select value from public.app_settings where key = 'hero_sub'), ''),
    'ship_note',     coalesce((select value from public.app_settings where key = 'ship_note'), ''),
    'pay_note',      coalesce((select value from public.app_settings where key = 'pay_note'), ''),
    'foot_note',     coalesce((select value from public.app_settings where key = 'foot_note'), ''),
    'free_ship_min', coalesce((select value from public.app_settings where key = 'free_ship_min'), '0'));
$fn$;
grant execute on function public.site_info() to anon, authenticated;

create or replace function public.admin_save_site(p_key text, p_value text)
returns boolean language plpgsql security definer set search_path = public as $fn$
declare me text; k text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then raise exception 'not admin'; end if;
  k := trim(coalesce(p_key, ''));
  if k not in ('site_name','support_wa','support_email','site_phone',
               'hero_title','hero_sub','ship_note','pay_note','foot_note','free_ship_min') then
    raise exception 'مفتاح غير معروف';
  end if;
  insert into public.app_settings(key, value) values (k, coalesce(p_value, ''))
  on conflict (key) do update set value = excluded.value;
  return true;
end $fn$;
grant execute on function public.admin_save_site(text, text) to authenticated;

-- (3) حفظ صفحة الهبوط بالحقول الجديدة (معرض/فيديو/مميزات/عروض كمية)
-- نشيل أي نسخة قديمة من الدالة (أي عدد باراميترات) عشان ميبقاش فيه overload ملتبس
do $$
declare r record;
begin
  for r in select p.oid, pg_get_function_identity_arguments(p.oid) a
             from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and p.proname = 'my_landing_save'
  loop
    execute format('drop function if exists public.my_landing_save(%s)', r.a);
  end loop;
end $$;

create or replace function public.my_landing_save(
  p_id bigint default null, p_product_id bigint default null, p_title text default null,
  p_headline text default null, p_sub text default null, p_price numeric default null,
  p_old_price numeric default null, p_image_url text default null, p_bullets jsonb default null,
  p_offer_text text default null, p_discount_pct numeric default null, p_active boolean default null,
  p_wa_phone text default null, p_gallery jsonb default null, p_video_url text default null,
  p_features jsonb default null, p_qty_offers jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then raise exception 'login required'; end if;

  if coalesce(p_id, 0) > 0 then
    update public.landing_pages
       set product_id  = coalesce(p_product_id, product_id),
           title       = coalesce(nullif(trim(p_title), ''), title),
           headline    = coalesce(p_headline, headline),
           sub         = coalesce(p_sub, sub),
           price       = coalesce(p_price, price),
           old_price   = coalesce(p_old_price, old_price),
           image_url   = coalesce(p_image_url, image_url),
           bullets     = coalesce(p_bullets, bullets),
           offer_text  = coalesce(p_offer_text, offer_text),
           discount_pct= coalesce(p_discount_pct, discount_pct),
           gallery     = coalesce(p_gallery, gallery),
           video_url   = coalesce(p_video_url, video_url),
           features    = coalesce(p_features, features),
           qty_offers  = coalesce(p_qty_offers, qty_offers),
           wa_phone    = coalesce(nullif(regexp_replace(coalesce(p_wa_phone, ''), '\D', '', 'g'), ''), wa_phone),
           active      = coalesce(p_active, active),
           updated_at  = now()
     where id = p_id and ref_code = rc;
    return public.my_store();
  end if;

  insert into public.landing_pages(ref_code, product_id, code, title, headline, sub, price, old_price,
                                   image_url, bullets, offer_text, discount_pct, active, wa_phone,
                                   gallery, video_url, features, qty_offers)
  values (rc, p_product_id, public.new_short_code('L'),
          coalesce(nullif(trim(p_title), ''), 'عرض خاص'),
          coalesce(p_headline, ''), coalesce(p_sub, ''),
          p_price, p_old_price, p_image_url,
          coalesce(p_bullets, '[]'::jsonb), coalesce(p_offer_text, ''),
          p_discount_pct, coalesce(p_active, true),
          nullif(regexp_replace(coalesce(p_wa_phone, ''), '\D', '', 'g'), ''),
          coalesce(p_gallery, '[]'::jsonb), p_video_url,
          coalesce(p_features, '[]'::jsonb), coalesce(p_qty_offers, '[]'::jsonb));
  return public.my_store();
end $fn$;

grant execute on function public.my_landing_save(bigint, bigint, text, text, text, numeric, numeric, text, jsonb, text, numeric, boolean, text, jsonb, text, jsonb, jsonb) to authenticated;

-- (4) landing_public: بترجّع المعرض والفيديو والمميزات وعروض الكمية + أبسل
create or replace function public.landing_public(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare l public.landing_pages; nm text; pr public.marketer_products; wa text;
        gal jsonb; offs jsonb; ups jsonb;
begin
  select * into l from public.landing_pages where code = upper(trim(coalesce(p_code, ''))) and active;
  if l.id is null then return null; end if;
  update public.landing_pages set views = coalesce(views, 0) + 1 where id = l.id;

  select coalesce(nullif(trim(m.name), ''), split_part(m.email, '@', 1)) into nm
    from public.marketers m where upper(m.ref_code) = upper(l.ref_code);

  if l.product_id is not null then select * into pr from public.marketer_products where id = l.product_id; end if;

  wa := nullif(regexp_replace(coalesce(l.wa_phone, ''), '\D', '', 'g'), '');

  /* المعرض: صور اللاندنج، ولو فاضي ناخد صور المنتج، ولو مفيش ناخد الصورة الأساسية */
  gal := coalesce(nullif(l.gallery, '[]'::jsonb), null);
  if gal is null and pr.id is not null then gal := coalesce(nullif(pr.images, '[]'::jsonb), null); end if;
  if gal is null then
    gal := '[]'::jsonb;
    if coalesce(l.image_url, pr.image_url, '') <> '' then
      gal := jsonb_build_array(coalesce(l.image_url, pr.image_url));
    end if;
  end if;

  /* عروض الكمية: من اللاندنج وإلا من المنتج */
  offs := coalesce(nullif(l.qty_offers, '[]'::jsonb), null);
  if offs is null then offs := coalesce(pr.qty_offers, '[]'::jsonb); end if;

  /* أبسل: أحدث منتجات نفس المسوّق (بدون المنتج الحالي) */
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
    'product_name', coalesce(pr.name, l.title),
    'product_desc', pr.description,
    'seller_name', nm,
    'wa_phone', coalesce(wa, ''),
    'support_phone', coalesce(wa, ''));
end $fn$;
grant execute on function public.landing_public(text) to anon, authenticated;

-- (5) الأدمن: عروض الكمية على منتجات الموقع
create or replace function public.admin_set_qty_offers(p_uid text, p_offers jsonb)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare pr public.products;
begin
  if not public.am_i_admin() then raise exception 'not admin'; end if;
  select * into pr from public.products where uid = trim(coalesce(p_uid, ''));
  if pr.uid is null then raise exception 'product not found'; end if;
  update public.products
     set qty_offers = coalesce(p_offers, '[]'::jsonb), updated_at = now()
   where uid = pr.uid;
  return jsonb_build_object('uid', pr.uid, 'qty_offers', coalesce(p_offers, '[]'::jsonb));
end $fn$;
grant execute on function public.admin_set_qty_offers(text, jsonb) to authenticated;

select 'ok: landing rich' as done;
