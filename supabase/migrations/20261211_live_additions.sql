-- ============================================================================
-- إضافات على السكيما الحقيقية الموجودة على Supabase (additive فقط — مفيش حذف)
-- الموجود فعلًا: products (3,327 صف) · profiles (32 حساب) · shipping (114) ·
--                 platforms · orders · reviews · tickets · site_stats · app_docs…
-- اللي بنضيفه: حقول ناقصة للطلبات + مسوقين + عمولات + سحوبات + خدمات + إشعارات
--              + RLS + دالة الإحصائيات
-- آمن للتشغيل أكتر من مرة.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) حقول الطلب الناقصة (الجدول الحالي: id, user_email, platform, product_id, status, created_at)
--    كلها nullable — مش بتلمس أي صف موجود
-- ---------------------------------------------------------------------------
alter table public.orders alter column user_email   drop not null;
alter table public.orders alter column platform     drop not null;
alter table public.orders alter column product_id   drop not null;

alter table public.orders add column if not exists pname          text;
alter table public.orders add column if not exists customer_name  text;
alter table public.orders add column if not exists customer_phone text;
alter table public.orders add column if not exists city           text;
alter table public.orders add column if not exists address        text;
alter table public.orders add column if not exists qty            integer default 1;
alter table public.orders add column if not exists unit_price     numeric(12,2) default 0;
alter table public.orders add column if not exists ship_fee       numeric(12,2) default 0;
alter table public.orders add column if not exists total          numeric(12,2) default 0;
alter table public.orders add column if not exists marketer_ref   text;
alter table public.orders add column if not exists visitor_id     text;
alter table public.orders add column if not exists note           text;
alter table public.orders add column if not exists updated_at     timestamptz default now();

create index if not exists orders_marketer_idx on public.orders (marketer_ref) where marketer_ref is not null;
create index if not exists orders_created_idx  on public.orders (created_at desc);

-- ---------------------------------------------------------------------------
-- 2) المسوقين (مربوطين بإيميل الحساب في profiles/auth)
-- ---------------------------------------------------------------------------
create table if not exists public.marketers (
  id                  bigserial primary key,
  email               text not null unique,
  name                text not null,
  phone               text,
  ref_code            text not null unique,
  status              text not null default 'pending',   -- pending | approved | suspended
  clicks_count        integer not null default 0,
  orders_count        integer not null default 0,
  pending_commission  numeric(12,2) not null default 0,
  confirmed_commission numeric(12,2) not null default 0,
  paid_commission     numeric(12,2) not null default 0,
  created_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 3) العمولات وطلبات السحب
-- ---------------------------------------------------------------------------
create table if not exists public.commissions (
  id           bigserial primary key,
  order_id     bigint references public.orders(id) on delete cascade,
  marketer_ref text not null,
  amount       numeric(12,2) not null default 0,
  type         text not null default 'direct',
  status       text not null default 'pending',          -- pending | confirmed | paid | cancelled
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists commissions_ref_idx on public.commissions (marketer_ref);

create table if not exists public.payouts (
  id             bigserial primary key,
  marketer_email text not null,
  marketer_ref   text,
  amount         numeric(12,2) not null,
  method         text not null default 'wallet',
  account_number text not null default '',
  status         text not null default 'قيد المراجعة',
  created_at     timestamptz not null default now(),
  processed_at   timestamptz
);

-- ---------------------------------------------------------------------------
-- 4) الخدمات (1,027) والإشعارات
-- ---------------------------------------------------------------------------
create table if not exists public.services (
  id          bigserial primary key,
  source_key  text unique not null,
  name        text not null,
  plat        text not null default 'خدمات متنوعة',
  type        text not null default 'digital',
  price       numeric(12,2) not null default 0,
  old_price   numeric(12,2),
  description text,
  active      boolean not null default true,
  updated_at  timestamptz not null default now()
);
create index if not exists services_plat_idx  on public.services (plat) where active;
create index if not exists services_price_idx on public.services (price) where active;

create table if not exists public.notifications (
  id         bigserial primary key,
  user_email text not null,
  title      text not null,
  body       text,
  read       boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 5) دوال الربط (auth email ↔ صف المسوّق)
-- ---------------------------------------------------------------------------
create or replace function public.my_email()
returns text language sql stable security definer set search_path = public as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''))
$$;

create or replace function public.my_ref_code()
returns text language sql stable security definer set search_path = public as $$
  select m.ref_code from public.marketers m
   where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
   limit 1
$$;

-- ---------------------------------------------------------------------------
-- 6) الحماية (RLS) — الجداول الجديدة
-- ---------------------------------------------------------------------------
alter table public.marketers      enable row level security;
alter table public.commissions    enable row level security;
alter table public.payouts        enable row level security;
alter table public.services       enable row level security;
alter table public.notifications  enable row level security;

drop policy if exists services_public_read on public.services;
create policy services_public_read on public.services for select using (active = true);

drop policy if exists marketers_own_read on public.marketers;
create policy marketers_own_read on public.marketers
  for select using (lower(email) = public.my_email() and public.my_email() <> '');

drop policy if exists commissions_own_read on public.commissions;
create policy commissions_own_read on public.commissions
  for select using (marketer_ref = public.my_ref_code());

drop policy if exists notifs_own_read on public.notifications;
create policy notifs_own_read on public.notifications
  for select using (lower(user_email) = public.my_email() and public.my_email() <> '');

drop policy if exists notifs_own_update on public.notifications;
create policy notifs_own_update on public.notifications
  for update using (lower(user_email) = public.my_email() and public.my_email() <> '');

drop policy if exists payouts_own_insert on public.payouts;
create policy payouts_own_insert on public.payouts
  for insert with check (lower(marketer_email) = public.my_email() and public.my_email() <> '');

drop policy if exists payouts_own_read on public.payouts;
create policy payouts_own_read on public.payouts
  for select using (lower(marketer_email) = public.my_email() and public.my_email() <> '');

-- الطلبات: الزائر يقدّم طلب، والمسوّق يشوف طلباته هو بس
drop policy if exists orders_guest_insert on public.orders;
create policy orders_guest_insert on public.orders for insert with check (true);

drop policy if exists orders_own_read on public.orders;
create policy orders_own_read on public.orders
  for select using (marketer_ref is not null and marketer_ref = public.my_ref_code());

grant select on public.services to anon, authenticated;
grant insert on public.orders to anon, authenticated;
grant select on public.orders, public.commissions, public.marketers, public.payouts, public.notifications to authenticated;
grant insert on public.payouts to authenticated;
grant execute on function public.my_email() to anon, authenticated;
grant execute on function public.my_ref_code() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7) عدّاد طلبات المسوّق
-- ---------------------------------------------------------------------------
create or replace function public.fn_marketer_order_count()
returns trigger language plpgsql security definer as $$
begin
  if (TG_OP = 'INSERT' and NEW.marketer_ref is not null) then
    update public.marketers set orders_count = orders_count + 1 where ref_code = NEW.marketer_ref;
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_marketer_order_count on public.orders;
create trigger trg_marketer_order_count
after insert on public.orders
for each row execute function public.fn_marketer_order_count();

-- ---------------------------------------------------------------------------
-- 8) ملخص المسوّق
-- ---------------------------------------------------------------------------
create or replace view public.marketer_stats with (security_invoker = true) as
select
  m.ref_code,
  lower(m.email) as email,
  m.name,
  m.status,
  m.clicks_count,
  m.orders_count,
  m.pending_commission,
  m.confirmed_commission,
  m.paid_commission,
  (m.confirmed_commission + m.paid_commission) as earned
from public.marketers m;
