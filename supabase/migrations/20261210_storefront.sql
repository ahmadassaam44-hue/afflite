-- ============================================================================
-- Storefront على Supabase — منتجات + خدمات + أوردرات + عمولات + إشعارات
-- شغّل الملف ده مرة واحدة من Supabase Dashboard → SQL Editor
-- (أو من وركفلو supabase-seed في GitHub Actions اللي بيشغّله تلقائيًا)
-- ============================================================================

-- ---------- 1) المنتجات ----------
create table if not exists public.products (
  id          bigserial primary key,
  source_key  text unique not null,          -- مثال: safqa#673a81b8...
  name        text not null,
  cat         text not null default 'home',  -- home | elec | health | tools
  price       numeric(12,2) not null default 0,
  old_price   numeric(12,2),
  stock       integer not null default 0,
  sold        integer not null default 0,
  rating      numeric(3,1) not null default 4.5,
  reviews     integer not null default 0,
  platform    text,
  image_url   text,
  description text,
  material    text,
  specs       jsonb not null default '{}'::jsonb,
  hot         boolean not null default false,
  active      boolean not null default true,
  updated_at  timestamptz not null default now()
);

create index if not exists products_cat_idx    on public.products (cat) where active;
create index if not exists products_active_idx on public.products (active);

-- ---------- 2) الخدمات الرقمية ----------
create table if not exists public.services (
  id          bigserial primary key,
  source_key  text unique not null,          -- مثال: dg-gmail | svc-6489
  name        text not null,
  plat        text not null default 'خدمات متنوعة',  -- المنصة: تليجرام / انستجرام / ...
  type        text not null default 'digital',       -- digital | social
  cat         text not null default 'digital',
  price       numeric(12,2) not null default 0,
  old_price   numeric(12,2),
  description text,
  active      boolean not null default true,
  updated_at  timestamptz not null default now()
);

create index if not exists services_plat_idx   on public.services (plat) where active;
create index if not exists services_price_idx  on public.services (price) where active;

-- ---------- 3) الأوردرات ----------
create table if not exists public.orders (
  id            bigserial primary key,
  code          text unique,
  customer_name text not null,
  phone         text not null,
  address       text,
  gov           text,
  items         jsonb not null default '[]'::jsonb,
  subtotal      numeric(12,2) not null default 0,
  shipping      numeric(12,2) not null default 0,
  total         numeric(12,2) not null default 0,
  status        text not null default 'new',   -- new | confirmed | shipped | delivered | cancelled
  marketer_uid  uuid references auth.users(id) on delete set null,
  ref_code      text,
  note          text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists orders_marketer_idx on public.orders (marketer_uid, created_at desc);
create index if not exists orders_status_idx   on public.orders (status);

-- ---------- 4) العمولات ----------
create table if not exists public.commissions (
  id           bigserial primary key,
  order_id     bigint references public.orders(id) on delete cascade,
  marketer_uid uuid references auth.users(id) on delete cascade,
  amount       numeric(12,2) not null default 0,
  status       text not null default 'pending',  -- pending | approved | paid
  created_at   timestamptz not null default now()
);

create index if not exists commissions_marketer_idx on public.commissions (marketer_uid);

-- ---------- 5) الإشعارات ----------
create table if not exists public.notifications (
  id           bigserial primary key,
  user_uid     uuid references auth.users(id) on delete cascade,
  title        text not null,
  body         text,
  read         boolean not null default false,
  created_at   timestamptz not null default now()
);

-- ---------- 6) تحديث updated_at تلقائيًا ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

drop trigger if exists services_touch on public.services;
create trigger services_touch before update on public.services
  for each row execute function public.touch_updated_at();

drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

-- ---------- 7) الحماية (RLS) ----------
alter table public.products      enable row level security;
alter table public.services      enable row level security;
alter table public.orders        enable row level security;
alter table public.commissions   enable row level security;
alter table public.notifications enable row level security;

-- المنتجات والخدمات: قراءة عامة للنشط فقط
drop policy if exists products_public_read on public.products;
create policy products_public_read on public.products
  for select using (active = true);

drop policy if exists services_public_read on public.services;
create policy services_public_read on public.services
  for select using (active = true);

-- الأوردرات: أي حد يقدر يعمل أوردر (زائر)، لكن ما يشوفش غير أوردراته لو مسوق مسجّل
drop policy if exists orders_public_insert on public.orders;
create policy orders_public_insert on public.orders
  for insert with check (true);

drop policy if exists orders_own_read on public.orders;
create policy orders_own_read on public.orders
  for select using (marketer_uid = auth.uid());

-- المسوق بيشوف عمولاته وبس
drop policy if exists commissions_own_read on public.commissions;
create policy commissions_own_read on public.commissions
  for select using (marketer_uid = auth.uid());

-- الإشعارات: بتاعتك بس
drop policy if exists notifs_own_read on public.notifications;
create policy notifs_own_read on public.notifications
  for select using (user_uid = auth.uid());

drop policy if exists notifs_own_update on public.notifications;
create policy notifs_own_update on public.notifications
  for update using (user_uid = auth.uid());

-- ---------- 8) ملخص للمسوق (عدد الأوردرات + العمولة) ----------
-- مهم: security_invoker عشان الـ view يحترم RLS وميبقاش بيوري أرقام كل المسوقين
create or replace view public.marketer_stats with (security_invoker = true) as
select
  o.marketer_uid as uid,
  count(*)                                          as orders_count,
  coalesce(sum(o.total), 0)                          as orders_total,
  count(*) filter (where o.status = 'delivered')     as delivered_count,
  coalesce((select sum(c.amount) from public.commissions c
            where c.marketer_uid = o.marketer_uid
              and c.status in ('approved', 'paid')), 0) as earned
from public.orders o
where o.marketer_uid is not null
group by o.marketer_uid;
