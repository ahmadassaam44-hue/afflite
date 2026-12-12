-- ============================================================================
-- 20261225 — أوردر متعدد المنتجات + عملاء المسوّق + شات لكل أوردر
--              + البونص بيدخل المحفظة فعليًا + متجر المسوّق + صفحات الهبوط
-- إضافي فقط: مفيش حذف أي بيانات موجودة
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) أوردر فيه أكتر من منتج لنفس العميل
-- ---------------------------------------------------------------------------
alter table public.orders add column if not exists order_group text;
alter table public.orders add column if not exists items jsonb not null default '[]'::jsonb;
create index if not exists orders_group_idx on public.orders (order_group);

-- ---------------------------------------------------------------------------
-- 2) عملاء المسوّق: بنخزّن رقم كل عميل وإحصائياته (طلبات/تسليم/إلغاء)
-- ---------------------------------------------------------------------------
create table if not exists public.customers (
  id          bigserial primary key,
  ref_code    text not null,
  phone       text not null,
  name        text,
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (ref_code, phone)
);
create index if not exists customers_ref_idx on public.customers (ref_code);

alter table public.customers enable row level security;
drop policy if exists customers_own_read on public.customers;
create policy customers_own_read on public.customers
  for select using (ref_code = public.my_ref_code());

create or replace function public.only_digits(p text)
returns text language sql immutable as $fn$
  select regexp_replace(coalesce(p, ''), '\D', '', 'g');
$fn$;

-- بيتنادى تلقائي مع كل أوردر: يسجّل رقم العميل عند المسوّق
create or replace function public.customer_touch()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare ph text;
begin
  ph := public.only_digits(new.customer_phone);
  if coalesce(new.marketer_ref, '') <> '' and length(ph) >= 10 then
    insert into public.customers(ref_code, phone, name, updated_at)
    values (new.marketer_ref, ph, nullif(trim(coalesce(new.customer_name, '')), ''), now())
    on conflict (ref_code, phone) do update
      set name = coalesce(excluded.name, public.customers.name),
          updated_at = now();
  end if;
  return new;
end $fn$;

drop trigger if exists trg_customer_touch on public.orders;
create trigger trg_customer_touch
  after insert or update of customer_phone, customer_name on public.orders
  for each row execute function public.customer_touch();

create or replace function public.my_customers()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then return '[]'::jsonb; end if;
  return coalesce((
    with ph as (
      select phone from public.customers where ref_code = rc
      union
      select public.only_digits(customer_phone) from public.orders
       where marketer_ref = rc and length(public.only_digits(customer_phone)) >= 10
    ), st as (
      select public.only_digits(o.customer_phone) as phone,
             count(*)::int as orders_count,
             count(*) filter (where coalesce(o.status,'') in ('تم التسليم','delivered','مكتمل'))::int as delivered_count,
             count(*) filter (where coalesce(o.status,'') in ('ملغي','cancelled','لا يرد','noreply'))::int as cancelled_count,
             count(*) filter (where coalesce(o.status,'') in ('مرتجع','returned'))::int as returned_count,
             coalesce(sum(o.total), 0) as total_value,
             max(o.created_at) as last_order_at
        from public.orders o
       where o.marketer_ref = rc
       group by 1
    )
    select jsonb_agg(jsonb_build_object(
             'phone', p.phone,
             'name', coalesce((select c.name from public.customers c where c.ref_code = rc and c.phone = p.phone limit 1), ''),
             'note', coalesce((select c.note from public.customers c where c.ref_code = rc and c.phone = p.phone limit 1), ''),
             'orders', coalesce(s.orders_count, 0),
             'delivered', coalesce(s.delivered_count, 0),
             'cancelled', coalesce(s.cancelled_count, 0),
             'returned', coalesce(s.returned_count, 0),
             'value', coalesce(s.total_value, 0),
             'last_order_at', s.last_order_at)
           order by s.last_order_at desc nulls last, p.phone)
      from ph p left join st s on s.phone = p.phone), '[]'::jsonb);
end $fn$;
grant execute on function public.my_customers() to authenticated;

create or replace function public.my_customer_save(p_phone text, p_name text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text; ph text;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then raise exception 'login required'; end if;
  ph := public.only_digits(p_phone);
  if ph !~ '^01[0-9]{9}$' then raise exception 'رقم الموبايل لازم 11 رقم ويبدأ بـ 01'; end if;
  insert into public.customers(ref_code, phone, name, note, updated_at)
  values (rc, ph, nullif(trim(coalesce(p_name, '')), ''), nullif(trim(coalesce(p_note, '')), ''), now())
  on conflict (ref_code, phone) do update
    set name = coalesce(nullif(trim(coalesce(excluded.name, '')), ''), public.customers.name),
        note = coalesce(excluded.note, public.customers.note),
        updated_at = now();
  return jsonb_build_object('ok', true, 'phone', ph);
end $fn$;
grant execute on function public.my_customer_save(text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) شات لكل أوردر (المسوّق ↔ الإدارة)
-- ---------------------------------------------------------------------------
create table if not exists public.order_messages (
  id            bigserial primary key,
  order_id      bigint not null references public.orders(id) on delete cascade,
  sender        text not null default 'marketer',      -- marketer | admin
  sender_email  text,
  body          text not null,
  created_at    timestamptz not null default now(),
  read_by_admin boolean not null default false,
  read_by_marketer boolean not null default true
);
create index if not exists order_messages_order_idx on public.order_messages (order_id, created_at);
alter table public.order_messages enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $fn$
  select exists (select 1 from public.app_admins a where lower(a.email) = public.my_email());
$fn$;
grant execute on function public.is_admin() to authenticated;

create or replace function public.order_detail(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text; o public.orders; admin boolean;
begin
  rc := public.my_ref_code();
  admin := public.is_admin();
  select * into o from public.orders where id = p_id;
  if o.id is null then raise exception 'order not found'; end if;
  if not admin and coalesce(o.marketer_ref, '') <> coalesce(rc, '') then raise exception 'not allowed'; end if;

  if admin then
    update public.order_messages set read_by_admin = true where order_id = p_id and read_by_admin = false;
  else
    update public.order_messages set read_by_marketer = true where order_id = p_id and read_by_marketer = false;
  end if;

  return jsonb_build_object(
    'order', to_jsonb(o),
    'messages', coalesce((select jsonb_agg(jsonb_build_object(
                   'id', m.id, 'sender', m.sender, 'body', m.body, 'created_at', m.created_at)
                   order by m.created_at) from public.order_messages m where m.order_id = p_id), '[]'::jsonb));
end $fn$;
grant execute on function public.order_detail(bigint) to authenticated;

create or replace function public.order_message_send(p_id bigint, p_body text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text; o public.orders; admin boolean; b text; mid bigint;
begin
  b := nullif(trim(coalesce(p_body, '')), '');
  if b is null then raise exception 'empty message'; end if;
  rc := public.my_ref_code();
  admin := public.is_admin();
  select * into o from public.orders where id = p_id;
  if o.id is null then raise exception 'order not found'; end if;
  if not admin and coalesce(o.marketer_ref, '') <> coalesce(rc, '') then raise exception 'not allowed'; end if;

  insert into public.order_messages(order_id, sender, sender_email, body, read_by_admin, read_by_marketer)
  values (p_id, case when admin then 'admin' else 'marketer' end, public.my_email(), b,
          admin, not admin)
  returning id into mid;

  return jsonb_build_object('ok', true, 'id', mid);
end $fn$;
grant execute on function public.order_message_send(bigint, text) to authenticated;

-- عدّاد رسائل مش مقروءة للإدارة (يظهر في لوحة الأدمن)
create or replace function public.admin_unread_msgs()
returns integer language sql stable security definer set search_path = public as $fn$
  select case when public.is_admin() then
    (select count(*)::int from public.order_messages where sender = 'marketer' and read_by_admin = false)
  else 0 end;
$fn$;
grant execute on function public.admin_unread_msgs() to authenticated;

-- ---------------------------------------------------------------------------
-- 4) البونص اليومي/الشهري بيدخل المحفظة كرصيد فعلي (مرة واحدة لكل فترة)
-- ---------------------------------------------------------------------------
create table if not exists public.bonus_grants (
  id            bigserial primary key,
  marketer_ref  text not null,
  period        text not null,              -- daily | monthly
  period_key    text not null,              -- 2026-12-12 | 2026-12
  tier_orders   integer not null default 0,
  amount        numeric(12,2) not null default 0,
  commission_id bigint,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (marketer_ref, period, period_key)
);
alter table public.bonus_grants enable row level security;

create or replace function public.grant_bonus(p_ref text, p_period text, p_key text, p_tier int, p_amount numeric)
returns void language plpgsql security definer set search_path = public as $fn$
declare g public.bonus_grants; cid bigint;
begin
  if coalesce(p_amount, 0) <= 0 then return; end if;
  select * into g from public.bonus_grants
   where marketer_ref = p_ref and period = p_period and period_key = p_key;
  if g.id is not null then
    if g.tier_orders = p_tier and g.amount = p_amount then return; end if;
    update public.bonus_grants set tier_orders = p_tier, amount = p_amount, updated_at = now() where id = g.id;
    if g.commission_id is not null then
      update public.commissions set amount = p_amount, updated_at = now() where id = g.commission_id;
      return;
    end if;
    insert into public.commissions(order_id, marketer_ref, amount, type, status)
    values (null, p_ref, p_amount, 'bonus', 'confirmed') returning id into cid;
    update public.bonus_grants set commission_id = cid where id = g.id;
    return;
  end if;

  insert into public.commissions(order_id, marketer_ref, amount, type, status)
  values (null, p_ref, p_amount, 'bonus', 'confirmed') returning id into cid;
  insert into public.bonus_grants(marketer_ref, period, period_key, tier_orders, amount, commission_id)
  values (p_ref, p_period, p_key, p_tier, p_amount, cid)
  on conflict (marketer_ref, period, period_key) do nothing;
end $fn$;

create or replace function public.sync_bonus(p_ref text default null)
returns integer language plpgsql security definer set search_path = public as $fn$
declare
  rc text; d int := 0; m int := 0; dt record; mt record; n int := 0;
begin
  rc := coalesce(nullif(trim(coalesce(p_ref, '')), ''), public.my_ref_code());
  if coalesce(rc, '') = '' then return 0; end if;

  select count(*) into d from public.orders o
   where o.marketer_ref = rc and coalesce(o.status, '') in ('تم التسليم', 'delivered', 'مكتمل')
     and coalesce(o.status_changed_at, o.created_at)::date = current_date;
  select count(*) into m from public.orders o
   where o.marketer_ref = rc and coalesce(o.status, '') in ('تم التسليم', 'delivered', 'مكتمل')
     and date_trunc('month', coalesce(o.status_changed_at, o.created_at)) = date_trunc('month', now());

  select orders_needed as n, amount as a into dt from public.bonus_tiers
   where period = 'daily' and orders_needed <= d order by orders_needed desc limit 1;
  select orders_needed as n, amount as a into mt from public.bonus_tiers
   where period = 'monthly' and orders_needed <= m order by orders_needed desc limit 1;

  perform public.grant_bonus(rc, 'daily', to_char(current_date, 'YYYY-MM-DD'), coalesce(dt.n, 0), coalesce(dt.a, 0));
  perform public.grant_bonus(rc, 'monthly', to_char(current_date, 'YYYY-MM'), coalesce(mt.n, 0), coalesce(mt.a, 0));
  return 1;
end $fn$;
grant execute on function public.sync_bonus(text) to authenticated;

create or replace function public.my_wallet()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  me text; rc text; pend numeric := 0; conf numeric := 0; paid numeric := 0; req numeric := 0;
  hold int; cb_pend numeric := 0; cb_conf numeric := 0; bn_pend numeric := 0; bn_conf numeric := 0;
begin
  me := public.my_email();
  rc := public.my_ref_code();
  if coalesce(me, '') = '' then raise exception 'login required'; end if;
  perform public.release_commissions();
  if coalesce(rc, '') <> '' then perform public.sync_bonus(rc); end if;
  hold := public.cashback_hold_days();
  select coalesce(sum(amount) filter (where status = 'pending'), 0),
         coalesce(sum(amount) filter (where status = 'confirmed'), 0),
         coalesce(sum(amount) filter (where status = 'paid'), 0),
         coalesce(sum(amount) filter (where status = 'pending' and type = 'cashback'), 0),
         coalesce(sum(amount) filter (where status = 'confirmed' and type = 'cashback'), 0),
         coalesce(sum(amount) filter (where status = 'pending' and type = 'bonus'), 0),
         coalesce(sum(amount) filter (where status = 'confirmed' and type = 'bonus'), 0)
    into pend, conf, paid, cb_pend, cb_conf, bn_pend, bn_conf
    from public.commissions where marketer_ref = rc;
  select coalesce(sum(amount) filter (where status = 'قيد المراجعة'), 0) into req
    from public.payouts where lower(marketer_email) = me;
  return jsonb_build_object('pending', pend, 'confirmed', conf, 'paid', paid,
                            'withdrawn_pending', req,
                            'available', greatest(conf - paid - req, 0),
                            'cashback_pending', cb_pend, 'cashback_confirmed', cb_conf,
                            'bonus_pending', bn_pend, 'bonus_confirmed', bn_conf,
                            'commission_pending', greatest(pend - cb_pend - bn_pend, 0),
                            'commission_confirmed', greatest(conf - cb_conf - bn_conf, 0),
                            'hold_days', hold,
                            'ref_code', rc);
end $fn$;
grant execute on function public.my_wallet() to authenticated;

create or replace function public.my_bonus()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  rc text; d int := 0; m int := 0;
  dt record; mt record; dn record; mn record;
  gd numeric := 0; gm numeric := 0;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then
    return jsonb_build_object('daily', jsonb_build_object('count', 0, 'amount', 0),
                              'monthly', jsonb_build_object('count', 0, 'amount', 0));
  end if;
  perform public.sync_bonus(rc);

  select count(*) into d from public.orders o
   where o.marketer_ref = rc and coalesce(o.status, '') in ('تم التسليم', 'delivered', 'مكتمل')
     and coalesce(o.status_changed_at, o.created_at)::date = current_date;
  select count(*) into m from public.orders o
   where o.marketer_ref = rc and coalesce(o.status, '') in ('تم التسليم', 'delivered', 'مكتمل')
     and date_trunc('month', coalesce(o.status_changed_at, o.created_at)) = date_trunc('month', now());

  select orders_needed as n, amount as a into dt from public.bonus_tiers
   where period = 'daily' and orders_needed <= d order by orders_needed desc limit 1;
  select orders_needed as n, amount as a into dn from public.bonus_tiers
   where period = 'daily' and orders_needed > d order by orders_needed asc limit 1;
  select orders_needed as n, amount as a into mt from public.bonus_tiers
   where period = 'monthly' and orders_needed <= m order by orders_needed desc limit 1;
  select orders_needed as n, amount as a into mn from public.bonus_tiers
   where period = 'monthly' and orders_needed > m order by orders_needed asc limit 1;

  select coalesce((select sum(amount) from public.bonus_grants where marketer_ref = rc and period = 'daily' and period_key = to_char(current_date, 'YYYY-MM-DD')), 0) into gd;
  select coalesce((select sum(amount) from public.bonus_grants where marketer_ref = rc and period = 'monthly' and period_key = to_char(current_date, 'YYYY-MM')), 0) into gm;

  return jsonb_build_object(
    'daily', jsonb_build_object('count', d, 'tier_orders', coalesce(dt.n, 0), 'amount', coalesce(dt.a, 0),
                                'granted', gd, 'next_orders', coalesce(dn.n, 0), 'next_amount', coalesce(dn.a, 0)),
    'monthly', jsonb_build_object('count', m, 'tier_orders', coalesce(mt.n, 0), 'amount', coalesce(mt.a, 0),
                                  'granted', gm, 'next_orders', coalesce(mn.n, 0), 'next_amount', coalesce(mn.a, 0)));
end $fn$;
grant execute on function public.my_bonus() to authenticated;

-- ---------------------------------------------------------------------------
-- 5) متجر المسوّق + صفحات الهبوط
-- ---------------------------------------------------------------------------
create table if not exists public.marketer_stores (
  ref_code      text primary key,
  name          text,
  tagline       text,
  support_phone text,
  support_wa    text,
  theme         text not null default 'violet',
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.marketer_stores enable row level security;

create table if not exists public.marketer_products (
  id          bigserial primary key,
  ref_code    text not null,
  name        text not null,
  price       numeric(12,2) not null default 0,
  old_price   numeric(12,2),
  image_url   text,
  description text,
  color       text,
  active      boolean not null default true,
  sort        integer not null default 100,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists mov_products_ref_idx on public.marketer_products (ref_code);
alter table public.marketer_products enable row level security;

create table if not exists public.landing_pages (
  id            bigserial primary key,
  ref_code      text not null,
  product_id    bigint references public.marketer_products(id) on delete set null,
  code          text not null unique,
  title         text,
  headline      text,
  sub           text,
  price         numeric(12,2),
  old_price     numeric(12,2),
  image_url     text,
  bullets       jsonb not null default '[]'::jsonb,
  offer_text    text,
  discount_pct  numeric(5,2),
  views         integer not null default 0,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists landing_ref_idx on public.landing_pages (ref_code);
alter table public.landing_pages enable row level security;

create or replace function public.new_short_code(prefix text default 'L')
returns text language plpgsql volatile security definer set search_path = public as $fn$
declare c text;
begin
  loop
    c := prefix || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from public.landing_pages where code = c);
  end loop;
  return c;
end $fn$;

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
        'image_url', p.image_url, 'description', p.description, 'color', p.color,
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

create or replace function public.my_store_save(
  p_name text default null, p_tagline text default null,
  p_support_phone text default null, p_support_wa text default null, p_theme text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then raise exception 'login required'; end if;
  insert into public.marketer_stores(ref_code, name, tagline, support_phone, support_wa, theme, updated_at)
  values (rc, nullif(trim(coalesce(p_name, '')), ''), nullif(trim(coalesce(p_tagline, '')), ''),
          public.only_digits(coalesce(p_support_phone, '')), public.only_digits(coalesce(p_support_wa, '')),
          coalesce(nullif(trim(p_theme), ''), 'violet'), now())
  on conflict (ref_code) do update
    set name = coalesce(nullif(trim(coalesce(excluded.name, '')), ''), public.marketer_stores.name),
        tagline = coalesce(excluded.tagline, public.marketer_stores.tagline),
        support_phone = coalesce(nullif(excluded.support_phone, ''), public.marketer_stores.support_phone),
        support_wa = coalesce(nullif(excluded.support_wa, ''), public.marketer_stores.support_wa),
        theme = coalesce(excluded.theme, public.marketer_stores.theme),
        updated_at = now();
  return public.my_store();
end $fn$;
grant execute on function public.my_store_save(text, text, text, text, text) to authenticated;

create or replace function public.my_product_save(
  p_id bigint default null, p_name text default null, p_price numeric default null,
  p_old_price numeric default null, p_image_url text default null,
  p_description text default null, p_color text default null, p_active boolean default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text; pid bigint;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then raise exception 'login required'; end if;
  if coalesce(p_id, 0) > 0 then
    update public.marketer_products
       set name = coalesce(nullif(trim(p_name), ''), name),
           price = coalesce(p_price, price),
           old_price = coalesce(p_old_price, old_price),
           image_url = coalesce(p_image_url, image_url),
           description = coalesce(p_description, description),
           color = coalesce(p_color, color),
           active = coalesce(p_active, active),
           updated_at = now()
     where id = p_id and ref_code = rc;
    return public.my_store();
  end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'name required'; end if;
  insert into public.marketer_products(ref_code, name, price, old_price, image_url, description, color, active)
  values (rc, trim(p_name), coalesce(p_price, 0), p_old_price, p_image_url, p_description, p_color, coalesce(p_active, true))
  returning id into pid;
  return public.my_store();
end $fn$;
grant execute on function public.my_product_save(bigint, text, numeric, numeric, text, text, text, boolean) to authenticated;

create or replace function public.my_product_delete(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then raise exception 'login required'; end if;
  update public.marketer_products set active = false, updated_at = now() where id = p_id and ref_code = rc;
  return public.my_store();
end $fn$;
grant execute on function public.my_product_delete(bigint) to authenticated;

create or replace function public.my_landing_save(
  p_id bigint default null, p_product_id bigint default null, p_title text default null,
  p_headline text default null, p_sub text default null, p_price numeric default null,
  p_old_price numeric default null, p_image_url text default null, p_bullets jsonb default null,
  p_offer_text text default null, p_discount_pct numeric default null, p_active boolean default null)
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
           active = coalesce(p_active, active),
           updated_at = now()
     where id = p_id and ref_code = rc;
    return public.my_store();
  end if;
  insert into public.landing_pages(ref_code, product_id, code, title, headline, sub, price, old_price,
                                   image_url, bullets, offer_text, discount_pct, active)
  values (rc, p_product_id, public.new_short_code('L'),
          coalesce(nullif(trim(p_title), ''), 'عرض خاص'),
          p_headline, p_sub, p_price, p_old_price, p_image_url,
          coalesce(p_bullets, '[]'::jsonb), p_offer_text, p_discount_pct, coalesce(p_active, true));
  return public.my_store();
end $fn$;
grant execute on function public.my_landing_save(bigint, bigint, text, text, text, numeric, numeric, text, jsonb, text, numeric, boolean) to authenticated;

create or replace function public.my_landing_delete(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare rc text;
begin
  rc := public.my_ref_code();
  if coalesce(rc, '') = '' then raise exception 'login required'; end if;
  update public.landing_pages set active = false, updated_at = now() where id = p_id and ref_code = rc;
  return public.my_store();
end $fn$;
grant execute on function public.my_landing_delete(bigint) to authenticated;

-- صفحات عامة (بدون تسجيل دخول)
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
        'image_url', p.image_url, 'description', p.description, 'color', p.color,
        'landing', (select l.code from public.landing_pages l
                     where l.product_id = p.id and l.active order by l.created_at desc limit 1))
        order by p.sort, p.id)
      from public.marketer_products p where p.ref_code = rc and p.active), '[]'::jsonb));
end $fn$;
grant execute on function public.shop_public(text) to anon, authenticated;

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
    'product_name', coalesce(pr.name, l.title),
    'product_desc', pr.description,
    'store_name', coalesce(st.name, 'متجر ' || coalesce(nm, '')),
    'support_phone', coalesce(st.support_phone, ''),
    'support_wa', coalesce(st.support_wa, ''),
    'theme', coalesce(st.theme, 'violet'));
end $fn$;
grant execute on function public.landing_public(text) to anon, authenticated;
