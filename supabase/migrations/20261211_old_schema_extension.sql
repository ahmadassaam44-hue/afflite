-- ============================================================================
-- إضافة على السكيما القديمة (supabase_schema.sql) — مش بديل عنها
-- شغّل الترتيب: 1) supabase_schema.sql  2) الملف ده
-- بيضيف: جدول الخدمات + الأعمدة اللي المتجر محتاجها + RLS (القديمة مفيهاش RLS خالص)
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) جدول الخدمات (1,027 خدمة) — السكيما القديمة مفيهاش خدمات
-- ---------------------------------------------------------------------------
create table if not exists public.services (
  id          bigserial primary key,
  source_key  text unique not null,          -- dg-gmail | svc-6489
  name        text not null,
  plat        text not null default 'خدمات متنوعة',
  type        text not null default 'digital',  -- digital | social
  price       numeric(12,2) not null default 0,
  old_price   numeric(12,2),
  description text,
  active      boolean not null default true,
  updated_at  timestamptz not null default now()
);

create index if not exists services_plat_idx  on public.services (plat) where active;
create index if not exists services_price_idx on public.services (price) where active;

-- ---------------------------------------------------------------------------
-- 2) أعمدة ناقصة في products القديمة (المتجر محتاجها للعرض والاستيراد من إكسل)
--    كلها additive — مش بتلمس أي عمود قديم
-- ---------------------------------------------------------------------------
alter table public.products add column if not exists image_url   text;
alter table public.products add column if not exists description text;
alter table public.products add column if not exists hot         boolean not null default false;
alter table public.products add column if not exists manual      boolean not null default false;

create index if not exists products_status_idx on public.products (source_status);
create index if not exists products_cat_idx    on public.products (category);

-- ---------------------------------------------------------------------------
-- 3) دالة: كود إحالة المسوّق الحالي (بيربط auth email بجدول marketers القديم)
-- ---------------------------------------------------------------------------
-- security definer: الدالة بتقرا marketers، ولو كانت invoker هيحصل recursion في سياسة marketers
create or replace function public.my_ref_code()
returns text language sql stable security definer set search_path = public as $$
  select m.ref_code
  from public.marketers m
  where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  limit 1
$$;

create or replace function public.my_marketer_email()
returns text language sql stable security definer set search_path = public as $$
  select lower(m.email)
  from public.marketers m
  where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  limit 1
$$;

-- ---------------------------------------------------------------------------
-- 4) RLS — القديمة كانت مفتوحة بالكامل لأي حد معاه الـ anon key
-- ---------------------------------------------------------------------------
alter table public.products    enable row level security;
alter table public.services    enable row level security;
alter table public.orders      enable row level security;
alter table public.commissions enable row level security;
alter table public.marketers   enable row level security;
alter table public.payouts     enable row level security;
alter table public.events      enable row level security;
alter table public.likes       enable row level security;
alter table public.carts       enable row level security;
alter table public.cart_items  enable row level security;
alter table public.daily_stats enable row level security;
alter table public.fraud_alerts enable row level security;
alter table public.audit_logs  enable row level security;

-- المنتجات: قراءة عامة للمتاح بس
drop policy if exists products_public_read on public.products;
create policy products_public_read on public.products
  for select using (coalesce(source_status, 'active') = 'active');

-- الخدمات: قراءة عامة للنشط بس
drop policy if exists services_public_read on public.services;
create policy services_public_read on public.services
  for select using (active = true);

-- الأوردرات: أي زائر يقدر يطلب، والمسوّق يشوف أوردراته هو بس
drop policy if exists orders_public_insert on public.orders;
create policy orders_public_insert on public.orders
  for insert with check (true);

drop policy if exists orders_own_read on public.orders;
create policy orders_own_read on public.orders
  for select using (marketer_ref is not null and marketer_ref = public.my_ref_code());

-- العمولات: بتاعت المسوّق نفسه بس
drop policy if exists commissions_own_read on public.commissions;
create policy commissions_own_read on public.commissions
  for select using (marketer_ref = public.my_ref_code());

-- المسوّق: يشوف صفّه هو بس
drop policy if exists marketers_own_read on public.marketers;
create policy marketers_own_read on public.marketers
  for select using (lower(email) = coalesce(public.my_marketer_email(), '#'));

-- طلبات السحب: المسوّق يقدّم ويشوف طلباته
drop policy if exists payouts_own_insert on public.payouts;
create policy payouts_own_insert on public.payouts
  for insert with check (lower(marketer_email) = coalesce(public.my_marketer_email(), '#'));

drop policy if exists payouts_own_read on public.payouts;
create policy payouts_own_read on public.payouts
  for select using (lower(marketer_email) = coalesce(public.my_marketer_email(), '#'));

-- باقي الجداول (events/likes/carts/...) مقفولة على service_role بس،
-- والكلاينت بيستخدم دالة track_event_rpc الأمنة.

-- الأذونات: القراءة العامة والحاجات المسموحة بس
grant select on public.products, public.services to anon, authenticated;
grant insert on public.orders to anon, authenticated;
grant select on public.orders, public.commissions, public.marketers, public.payouts to authenticated;
grant insert on public.payouts to authenticated;
grant execute on function public.my_ref_code() to anon, authenticated;
grant execute on function public.my_marketer_email() to anon, authenticated;
grant execute on function public.track_event_rpc(text, text, text, text, text, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) ملخص المسوّق (القديمة فيها الأرقام جاهزة في جدول marketers)
-- ---------------------------------------------------------------------------
create or replace view public.marketer_stats with (security_invoker = true) as
select
  m.ref_code,
  lower(m.email)                    as email,
  m.name,
  m.status,
  m.clicks_count,
  m.orders_count,
  m.pending_commission,
  m.confirmed_commission,
  m.paid_commission,
  (m.confirmed_commission + m.paid_commission) as earned,
  (select count(*) from public.commissions c
     where c.marketer_ref = m.ref_code and c.status = 'pending') as pending_commissions
from public.marketers m;

-- ---------------------------------------------------------------------------
-- 6) ربط تلقائي: لما أوردر يتسجل، عدّاد المسوّق يزيد (زي القديم)
-- ---------------------------------------------------------------------------
create or replace function public.fn_marketer_order_count()
returns trigger language plpgsql security definer as $$
begin
  if (TG_OP = 'INSERT' and NEW.marketer_ref is not null) then
    update public.marketers
       set orders_count = orders_count + 1
     where ref_code = NEW.marketer_ref;
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_marketer_order_count on public.orders;
create trigger trg_marketer_order_count
after insert on public.orders
for each row execute function public.fn_marketer_order_count();
