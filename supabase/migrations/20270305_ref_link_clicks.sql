-- ============================================================================
-- 20270305 — عدّاد زيارات روابط الإحالة القصيرة للمسوّقين
-- تحديث إضافي فقط: لا يغيّر بيانات أو صلاحيات قراءة المسوّق.
-- ============================================================================

create or replace function public.track_ref_link_click(p_ref text)
returns integer language plpgsql security definer set search_path = public as $fn$
declare rc text; updated_count integer;
begin
  rc := upper(trim(coalesce(p_ref, '')));
  if rc !~ '^[A-Z0-9-]{4,20}$' then return 0; end if;

  update public.marketers
     set clicks_count = coalesce(clicks_count, 0) + 1
   where upper(ref_code) = rc;
  get diagnostics updated_count = row_count;
  return updated_count;
end $fn$;

revoke all on function public.track_ref_link_click(text) from public;
grant execute on function public.track_ref_link_click(text) to anon, authenticated;
