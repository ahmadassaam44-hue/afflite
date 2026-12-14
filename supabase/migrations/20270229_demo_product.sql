-- ============================================================================
-- 20270229 — منتج تجربة الأدمن (أدمن لاند) — بيظهر في كتالوج المسوّق
-- ملاحظة: أعمدة products الإجبارية: uid, platform, ext_id, name, is_active, cashback_extra_num
-- لينك مباشر: s.html?c=ADMDEMO
-- ============================================================================
insert into public.products
  (uid, platform, ext_id, name, price_num, price_text, commission_num, cashback_num,
   cashback_extra_num, stock_num, images, description, category, rank_num, is_active, short_code)
values
  ('demo-admin-landing', 'shopmart', 'admin-landing', 'منتج تجربة — أدمن لاند (Test)',
   199, '199 جنيه', 40, 15, 5, 999,
   '["/assets/icons/icon-192.png"]'::jsonb,
   'منتج تجريبي من الأدمن عشان تجرّب عليه كل حاجة: الأوردر، العمولة، الكاش باك، البونص، ولينك المنتج. مش للبيع الحقيقي.',
   'تجربة', 1, true, 'ADMDEMO')
on conflict (uid) do update
  set name = excluded.name, price_num = 199, price_text = '199 جنيه', commission_num = 40,
      cashback_num = 15, cashback_extra_num = 5,
      stock_num = greatest(coalesce(public.products.stock_num, 0), 999),
      category = 'تجربة', rank_num = 1, is_active = true,
      short_code = coalesce(nullif(public.products.short_code, ''), 'ADMDEMO'),
      updated_at = now();

select jsonb_build_object(
  'demo', (select count(*) from public.products where uid = 'demo-admin-landing'),
  'short_code', (select short_code from public.products where uid = 'demo-admin-landing')
) as check_20270229;
