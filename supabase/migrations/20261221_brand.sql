-- ============================================================================
-- 20261221 — اسم الموقع الجديد «لانج-lang» في إعدادات الموقع (إضافي فقط)
-- ============================================================================
insert into public.app_settings as s (key, value) values ('site_name', 'لانج-lang')
on conflict (key) do update
  set value = case
                when coalesce(s.value, '') in ('', 'Daily Store', 'ديلي ستور') then 'لانج-lang'
                else s.value
              end;
