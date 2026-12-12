-- ---------------------------------------------------------------------------
-- 20270118 — صفحة الهبوط مستقلة تمامًا عن المتجر + رقم واتساب البائع
--  (1) عمود wa_phone على landing_pages (إضافي آمن)
--  (2) my_landing_save بياخد p_wa_phone
--  (3) landing_public بيرجّع wa_phone + بيشيل أي اسم متجر
-- ---------------------------------------------------------------------------

alter table public.landing_pages add column if not exists wa_phone text;

create or replace function public.my_landing_save(
  p_id bigint default null, p_product_id bigint default null, p_title text default null,
  p_headline text default null, p_sub text default null, p_price numeric default null,
  p_old_price numeric default null, p_image_url text default null, p_bullets jsonb default null,
  p_offer_text text default null, p_discount_pct numeric default null, p_active boolean default null,
  p_wa_phone text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then raise exception 'login required'; end if;

  if coalesce(p_id, 0) > 0 then
    update public.landing_pages
       set product_id = coalesce(p_product_id, product_id),
           title = coalesce(nullif(trim(p_title), ''), title),
           headline = coalesce(p_headline, headline),
           sub = coalesce(p_sub, sub),
           price = coalesce(p_price, price),
           old_price = coalesce(p_old_price, old_price),
           image_url = coalesce(p_image_url, image_url),
           bullets = coalesce(p_bullets, bullets),
           offer_text = coalesce(p_offer_text, offer_text),
           discount_pct = coalesce(p_discount_pct, discount_pct),
           wa_phone = coalesce(nullif(regexp_replace(coalesce(p_wa_phone, ''), '\D', '', 'g'), ''), wa_phone),
           active = coalesce(p_active, active),
           updated_at = now()
     where id = p_id and ref_code = rc;
    return public.my_store();
  end if;

  insert into public.landing_pages(ref_code, product_id, code, title, headline, sub, price, old_price,
                                   image_url, bullets, offer_text, discount_pct, active, wa_phone)
  values (rc, p_product_id, public.new_short_code('L'),
          coalesce(nullif(trim(p_title), ''), 'عرض خاص'),
          coalesce(p_headline, ''), coalesce(p_sub, ''),
          p_price, p_old_price, p_image_url,
          coalesce(p_bullets, '[]'::jsonb), coalesce(p_offer_text, ''),
          p_discount_pct, coalesce(p_active, true),
          nullif(regexp_replace(coalesce(p_wa_phone, ''), '\D', '', 'g'), ''));
  return public.my_store();
end $fn$;
grant execute on function public.my_landing_save(bigint, bigint, text, text, text, numeric, numeric, text, jsonb, text, numeric, boolean, text) to authenticated;

create or replace function public.landing_public(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare l public.landing_pages; nm text; pr public.marketer_products; wa text;
begin
  select * into l from public.landing_pages where code = upper(trim(coalesce(p_code, ''))) and active;
  if l.id is null then return null; end if;
  update public.landing_pages set views = coalesce(views, 0) + 1 where id = l.id;

  select coalesce(nullif(trim(m.name), ''), split_part(m.email, '@', 1)) into nm
    from public.marketers m where upper(m.ref_code) = upper(l.ref_code);

  if l.product_id is not null then select * into pr from public.marketer_products where id = l.product_id; end if;

  wa := nullif(regexp_replace(coalesce(l.wa_phone, ''), '\D', '', 'g'), '');

  return jsonb_build_object(
    'code', l.code, 'ref_code', l.ref_code, 'title', l.title, 'headline', l.headline, 'sub', l.sub,
    'price', coalesce(l.price, pr.price), 'old_price', coalesce(l.old_price, pr.old_price),
    'image_url', coalesce(l.image_url, pr.image_url), 'bullets', l.bullets,
    'offer_text', l.offer_text, 'discount_pct', l.discount_pct,
    'product_name', coalesce(pr.name, l.title),
    'product_desc', pr.description,
    'seller_name', nm,                  /* اسم البائع فقط — مفيش أي متجر */
    'wa_phone', coalesce(wa, ''),       /* واتساب البائع لصفحة الهبوط */
    'support_phone', coalesce(wa, ''));
end $fn$;
grant execute on function public.landing_public(text) to anon, authenticated;

select 'ok: landing wa + no store' as done;
-- sb-apply trigger 2026-11-11 landing wa
