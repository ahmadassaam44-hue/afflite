insert into public.products
  (uid, platform, ext_id, name, price_num, price_text, commission_num, cashback_num,
   cashback_extra_num, stock_num, images, description, category, rank_num, is_active, short_code)
values
  ('demo-admin-landing', 'lang', 'admin-landing', 'منتج تجربة — أدمن لاند (Test)',
   199, '199 جنيه', 40, 15, 5, 999,
   '["/assets/icons/icon-192.png"]'::jsonb,
   'منتج تجريبي من الأدمن عشان تجرّب عليه كل حاجة: الأوردر، العمولة، الكاش باك، البونص، ولينك المنتج. مش للبيع الحقيقي.',
   'تجربة', 1, true, 'ADMDEMO')
on conflict (uid) do update
  set name = excluded.name, platform = excluded.platform, ext_id = excluded.ext_id,
      price_num = 199, price_text = '199 جنيه', commission_num = 40, cashback_num = 15,
      cashback_extra_num = 5, stock_num = greatest(coalesce(public.products.stock_num, 0), 999),
      category = 'تجربة', rank_num = 1, is_active = true,
      short_code = coalesce(nullif(public.products.short_code, ''), 'ADMDEMO'), updated_at = now();

select uid, platform, name, price_num, commission_num, stock_num, is_active, short_code, rank_num
  from public.products where uid = 'demo-admin-landing';
