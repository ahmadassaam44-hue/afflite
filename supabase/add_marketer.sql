-- ============================================================================
-- إضافة مسوّق (بياناتك انت) — شغّله في Supabase → SQL Editor بعد السكيما
-- عدّل القيم اللي بين علامتين << >> وبس، وشيل علاماتهم
-- ============================================================================

insert into public.marketers (email, name, phone, ref_code, status)
values (
  '<<your@mail.com>>',        -- نفس الإيميل اللي هتدخل بيه من صفحة /login
  '<<اسمك>>',
  '<<01xxxxxxxxx>>',
  '<<REF10>>',                -- كود الإحالة: حروف إنجليزي وأرقام، بدون مسافات
  'approved'
)
on conflict (email) do update set
  name  = excluded.name,
  phone = excluded.phone,
  ref_code = excluded.ref_code,
  status = 'approved';

-- للتأكد بعد الإضافة:
select ref_code, name, email, status, orders_count,
       pending_commission, confirmed_commission, paid_commission
from public.marketers;
