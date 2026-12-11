-- ============================================================================
-- 20261213 — أكواد اللينك القصير + أسئلة وأجوبة المساعد الذكي
-- كل حاجة إضافية فقط (add column if not exists / create table if not exists)
-- مفيش أي حذف أو تعديل لبيانات موجودة.
-- ============================================================================

-- 1) عمود كود قصير للمنتج (للينك المسوّق: s.html?c=CODE)
alter table public.products add column if not exists short_code text;

create or replace function public.gen_short_code()
returns text language sql volatile as $$
  select lower(substr(md5(gen_random_uuid()::text), 1, 7))
$$;

update public.products
   set short_code = public.gen_short_code()
 where short_code is null or short_code = '';

create unique index if not exists products_short_code_uidx on public.products(short_code);

-- كل منتج جديد (من الأدمن أو الإمبورت) بياخد كود تلقائي
create or replace function public.products_fill_short_code()
returns trigger language plpgsql as $$
begin
  if new.uid is null then new.uid := gen_random_uuid(); end if;
  if new.short_code is null or new.short_code = '' then
    new.short_code := public.gen_short_code();
  end if;
  return new;
end $$;

drop trigger if exists trg_products_short_code on public.products;
create trigger trg_products_short_code
  before insert on public.products
  for each row execute function public.products_fill_short_code();

-- قراءة منتج بالكود القصير (مستخدمة في s.html كاحتياطي لو الـREST اتقفل)
create or replace function public.product_by_code(p_code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(t) from (
    select uid, name, price_num, short_code
      from public.products
     where short_code = lower(trim(coalesce(p_code, '')))
     limit 1
  ) t
$$;
grant execute on function public.product_by_code(text) to anon, authenticated;

-- 2) جدول أسئلة وأجوبة المساعد (يكتبه الأدمن من لوحة التحكم)
create table if not exists public.bot_faq (
  id         uuid primary key default gen_random_uuid(),
  q          text not null,
  a          text not null,
  keywords   text default '',
  active     boolean not null default true,
  sort_num   int not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.bot_faq enable row level security;

drop policy if exists bot_faq_read on public.bot_faq;
create policy bot_faq_read on public.bot_faq for select using (active = true);

-- الأسئلة المتاحة للمسوّق (من غير تسجيل — قراءة فقط)
create or replace function public.bot_faq_all()
returns jsonb language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', id, 'q', q, 'a', a, 'keywords', coalesce(keywords, ''), 'sort', sort_num
         ) order by sort_num, created_at), '[]'::jsonb)
    from public.bot_faq
   where active = true
$$;
grant execute on function public.bot_faq_all() to anon, authenticated;

-- كل الأسئلة للأدمن (بما فيها الموقوفة)
create or replace function public.admin_faq_list()
returns jsonb language plpgsql security definer set search_path = public as $$
declare me text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then
    raise exception 'not admin';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', id, 'q', q, 'a', a, 'keywords', coalesce(keywords, ''),
             'active', active, 'sort', sort_num
           ) order by sort_num, created_at), '[]'::jsonb)
      from public.bot_faq
  );
end $$;
grant execute on function public.admin_faq_list() to authenticated;

-- إضافة / تعديل سؤال
create or replace function public.admin_save_faq(
  p_q text, p_a text, p_keywords text default '', p_sort int default 100,
  p_id uuid default null, p_active boolean default true
) returns jsonb language plpgsql security definer set search_path = public as $$
declare me text; rid uuid;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then
    raise exception 'not admin';
  end if;
  if trim(coalesce(p_q, '')) = '' or trim(coalesce(p_a, '')) = '' then
    raise exception 'السؤال والجواب مطلوبين';
  end if;
  if p_id is null then
    insert into public.bot_faq(q, a, keywords, sort_num, active)
    values (trim(p_q), trim(p_a), coalesce(p_keywords, ''), coalesce(p_sort, 100), coalesce(p_active, true))
    returning id into rid;
  else
    update public.bot_faq
       set q = trim(p_q), a = trim(p_a), keywords = coalesce(p_keywords, ''),
           sort_num = coalesce(p_sort, 100), active = coalesce(p_active, true), updated_at = now()
     where id = p_id
     returning id into rid;
  end if;
  return jsonb_build_object('id', rid);
end $$;
grant execute on function public.admin_save_faq(text, text, text, int, uuid, boolean) to authenticated;

-- إيقاف / تشغيل سؤال (مفيش حذف نهائي)
create or replace function public.admin_toggle_faq(p_id uuid, p_active boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare me text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then
    raise exception 'not admin';
  end if;
  update public.bot_faq set active = coalesce(p_active, true), updated_at = now() where id = p_id;
  return true;
end $$;
grant execute on function public.admin_toggle_faq(uuid, boolean) to authenticated;
