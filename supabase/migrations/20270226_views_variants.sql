-- ============================================================================
-- 20270226_views_variants.sql
-- 1) عدّاد مشاهدات لكل منتج (product_hits) — الترتيب «الأكثر مشاهدة» يبقى حقيقي
-- 2) products_stats() بترجّع كمان views (ومبيعات حقيقية من orders)
-- 3) أعمدة اللون والمقاس على الأوردر (orders.color / orders.size)
-- إضافي فقط: create table if not exists / add column if not exists /
--            create or replace للدوال. مفيش حذف ولا تعديل بيانات.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) عدّاد المشاهدات
-- ---------------------------------------------------------------------------
create table if not exists public.product_hits (
  uid      text primary key,
  views    bigint not null default 0,
  last_at  timestamptz not null default now()
);
create index if not exists product_hits_views_idx on public.product_hits(views desc);

alter table public.product_hits enable row level security;
-- مفيش سياسات: الدوال security definer بس هي اللي بتحسب (ممنوع التلاعب من المتصفح)

comment on table public.product_hits is 'عدّاد مشاهدات المنتجات — للترتيب حسب الأكثر مشاهدة';

create or replace function public.product_hit(p_uid text)
returns bigint language plpgsql security definer set search_path = public as $fn$
declare v bigint;
begin
  if coalesce(trim(p_uid), '') = '' then return 0; end if;
  insert into public.product_hits(uid, views, last_at)
  values (trim(p_uid), 1, now())
  on conflict (uid) do update set views = public.product_hits.views + 1, last_at = now()
  returning views into v;
  return coalesce(v, 0);
end $fn$;
grant execute on function public.product_hit(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) products_stats: مبيعات حقيقية + مشاهدات حقيقية + تقييمات
--    (لازم drop لأن عدد أعمدة الإخراج اتغيّر — الدالة بترجع تتزرع فورًا بصلاحياتها)
-- ---------------------------------------------------------------------------
drop function if exists public.products_stats();
drop function if exists public.products_ranked(text, int);
create or replace function public.products_stats()
returns table(uid text, sold bigint, reviews bigint, rating numeric, views bigint)
language sql security definer set search_path = public stable as $fn$
  select p.uid::text,
         coalesce((
           select sum(greatest(1, coalesce(o.qty, 1)))::bigint
             from public.orders o
            where o.product_id = p.uid::text
              and coalesce(o.status, '') in
                  ('تم التسليم', 'delivered', 'مكتمل', 'تم الشحن', 'shipped', 'مؤكد', 'confirmed')
         ), 0)::bigint as sold,
         coalesce((
           select count(*)::bigint from public.reviews r where r.product_uid::text = p.uid::text
         ), 0)::bigint as reviews,
         coalesce((
           select round(avg(coalesce(r.rating, 0))::numeric, 2) from public.reviews r
            where r.product_uid::text = p.uid::text
         ), 0)::numeric as rating,
         coalesce((
           select h.views from public.product_hits h where h.uid = p.uid::text
         ), 0)::bigint as views
    from public.products p
   where coalesce(p.is_active, true) = true;
$fn$;
grant execute on function public.products_stats() to anon, authenticated;

-- ترتيب جاهز من السيرفر (اسم/مبيعات/مشاهدات) — يستخدمه المتجر لو حب
create or replace function public.products_ranked(p_by text default 'new', p_limit int default 60)
returns table(uid text, sold bigint, views bigint, updated_at timestamptz)
language sql security definer set search_path = public stable as $fn$
  select s.uid, s.sold, s.views, p.updated_at
    from public.products_stats() s
    join public.products p on p.uid::text = s.uid
   order by case
              when coalesce(p_by, 'new') = 'best'  then s.sold
              when coalesce(p_by, 'new') = 'views' then s.views
              else 0
            end desc,
            case when coalesce(p_by, 'new') = 'new' then p.updated_at end desc nulls last,
            s.sold desc
   limit greatest(1, least(coalesce(p_limit, 60), 300));
$fn$;
grant execute on function public.products_ranked(text, int) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) اللون والمقاس على الأوردر (الاختيارات اللي العميل بيختارها)
-- ---------------------------------------------------------------------------
alter table public.orders add column if not exists color text;
alter table public.orders add column if not exists size  text;
