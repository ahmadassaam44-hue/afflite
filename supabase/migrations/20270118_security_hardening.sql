-- ============================================================================
-- 20270118_security_hardening.sql
-- تقوية أمان Supabase:
--   1) تفعيل RLS على app_settings (حماية مفتاح AI) و app_admins والجداول العامة
--   2) حارس BEFORE INSERT على orders لمنع تزوير الحالة أو الكاش باك أو العمولة من الزوار
--   3) تشديد سياسة payouts_own_insert وحماية ai_diag() و release_commissions()
-- ============================================================================

do $rls$
begin
  if to_regclass('public.app_settings') is not null then
    execute 'alter table public.app_settings enable row level security';
  end if;
  if to_regclass('public.app_admins') is not null then
    execute 'alter table public.app_admins enable row level security';
  end if;
  if to_regclass('public.bonus_tiers') is not null then
    execute 'alter table public.bonus_tiers enable row level security';
    execute 'drop policy if exists bonus_tiers_public_read on public.bonus_tiers';
    execute 'create policy bonus_tiers_public_read on public.bonus_tiers for select using (true)';
  end if;
  if to_regclass('public.categories') is not null then
    execute 'alter table public.categories enable row level security';
    execute 'drop policy if exists categories_public_read on public.categories';
    execute 'create policy categories_public_read on public.categories for select using (true)';
  end if;
  if to_regclass('public.shipping_rates') is not null then
    execute 'alter table public.shipping_rates enable row level security';
    execute 'drop policy if exists shipping_rates_public_read on public.shipping_rates';
    execute 'create policy shipping_rates_public_read on public.shipping_rates for select using (true)';
  end if;
end $rls$;

drop policy if exists payouts_own_insert on public.payouts;
create policy payouts_own_insert on public.payouts
  for insert with check (
    lower(marketer_email) = public.my_email()
    and public.my_email() <> ''
    and status = 'قيد المراجعة'
    and amount > 0
  );

revoke all on function public.release_commissions() from anon;
grant execute on function public.release_commissions() to authenticated;

do $ca$
begin
  if to_regprocedure('public.claim_admin()') is not null then
    execute 'revoke all on function public.claim_admin() from public, anon, authenticated';
  end if;
end $ca$;

create or replace function public.ai_diag()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  me text; b text; k text; m text; st jsonb; res jsonb; i int; jid uuid;
  tries jsonb := '[]'::jsonb; sys jsonb; ok_any boolean := false;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if me = '' or not exists (select 1 from public.app_admins where lower(email) = me) then
    raise exception 'not admin';
  end if;
  select value into b from public.app_settings where key = 'ai_base';
  select value into k from public.app_settings where key = 'ai_key';
  select value into m from public.app_settings where key = 'ai_model';

  if coalesce(k, '') = '' then
    return jsonb_build_object('ok', false, 'base', coalesce(b, ''), 'model', coalesce(m, ''),
                              'has_key', false, 'error', 'المفتاح مش محفوظ في قاعدة البيانات');
  end if;

  for sys in select value from jsonb_array_elements(jsonb_build_array(
               coalesce(m, ''), 'meta/muse-ember-1.1:free',
               'google/gemma-4-26b-a4b-it:free', 'meta-llama/llama-3.3-70b-instruct:free')) loop
    if coalesce(sys #>> '{}', '') = '' then continue; end if;
    st := public.ai_chat_start_model('اكتب كلمة واحدة: تمام', 16, sys #>> '{}');
    if st ? 'error' then
      tries := tries || jsonb_build_array(jsonb_build_object('model', sys #>> '{}', 'error', st ->> 'error'));
      continue;
    end if;
    jid := (st ->> 'id')::uuid;
    res := '{}'::jsonb;
    for i in 1 .. 60 loop
      perform pg_sleep(1);
      res := public.ai_chat_poll(jid);
      if (res ->> 'status') in ('done', 'error') then exit; end if;
    end loop;
    tries := tries || jsonb_build_array(jsonb_build_object(
      'model', sys #>> '{}', 'status', coalesce(res ->> 'status', 'timeout'),
      'text', left(coalesce(res ->> 'text', ''), 160),
      'net', public.ai_net_state((st ->> 'req')::bigint)));
    if (res ->> 'status') = 'done' then ok_any := true; exit; end if;
  end loop;

  return jsonb_build_object('ok', ok_any, 'base', coalesce(b, ''), 'model', coalesce(m, ''),
                            'has_key', true, 'key_tail', right(coalesce(k, ''), 4), 'tries', tries);
end $fn$;
revoke all on function public.ai_diag() from public, anon;
grant execute on function public.ai_diag() to authenticated;

create or replace function public.orders_security_guard()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  jwt_role text;
  me text;
  is_adm boolean;
  prod_cb numeric;
begin
  jwt_role := coalesce(current_setting('request.jwt.claim.role', true), '');
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  is_adm := (me <> '' and exists (select 1 from public.app_admins a where lower(a.email) = me));

  if jwt_role in ('anon', 'authenticated') and not is_adm then
    if coalesce(trim(new.status), '') not in ('جديد', 'قيد التأكيد') then
      new.status := 'قيد التأكيد';
    end if;
    new.qty := greatest(1, least(coalesce(new.qty, 1), 100));
    new.unit_price := greatest(0, coalesce(new.unit_price, 0));
    new.ship_fee := greatest(0, coalesce(new.ship_fee, 0));
    new.total := greatest(0, coalesce(new.total, 0));
    new.markup := greatest(0, coalesce(new.markup, 0));
    new.commission := greatest(0, coalesce(new.commission, 0));
    new.cashback_amount := greatest(0, coalesce(new.cashback_amount, 0));

    if nullif(trim(coalesce(new.marketer_ref, '')), '') is null then
      new.comm_unit := null;
      new.commission := 0;
      new.markup := 0;
    elsif new.comm_unit is not null then
      new.comm_unit := greatest(0, least(new.comm_unit, greatest(new.unit_price, 5000)));
    end if;

    if coalesce(trim(new.product_id), '') <> ''
       and coalesce(jsonb_array_length(coalesce(new.items, '[]'::jsonb)), 0) <= 1 then
      select p.cashback_extra_num into prod_cb
        from public.products p
       where p.uid::text = trim(new.product_id)
       limit 1;
      if found then
        new.cashback_amount := least(new.cashback_amount, greatest(0, coalesce(prod_cb, 0)) * new.qty);
      end if;
    end if;
  end if;
  return new;
end $fn$;

drop trigger if exists trg_orders_security_guard on public.orders;
create trigger trg_orders_security_guard
  before insert on public.orders
  for each row execute function public.orders_security_guard();

select 'ok: security hardening applied' as done;