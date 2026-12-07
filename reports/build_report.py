# -*- coding: utf-8 -*-
"""يبني تقرير السحب والطلب (HTML + CSV) من بيانات diag_top.php + سجل الاستيراد."""
import csv

# (ترتيب، منصة، كود، اسم، طلبات، كمية، إيراد، مسلّم، ملغي، أول طلب، آخر طلب، أسابيع، معدل/أسبوع، سعر)
TOP = [
    (1, 'safqa', '6a6f5e4c4d956cf6084e1cb0', 'flip | nokia 2720 موبايل', 97, 99, 142475, 26, 65, '2026-11-04', '2026-11-18', 4.4, 22.05, 1050),
    (2, 'safqa', '689e5794cea36353d6edde02', 'مجموعة أربطة المقاومة الرياضية', 12, 12, 4245, 3, 9, '2026-11-09', '2026-11-22', 3.7, 3.24, 220),
    (3, 'angazny', '2697', 'كرسي السجود', 6, 8, 3000, 1, 5, '2026-11-07', '2026-11-08', 4.0, 1.50, 245),
    (4, 'timehand', 'tyshyrt-ns-sosth-shtoy-paTDAI', 'تيشيرت نص سوسته شتوي', 2, 2, 900, 0, 2, '2026-11-13', '2026-11-14', 3.1, 0.65, 320),
    (5, 'safqa', '67bcb2271d01274ec66b0f0d', 'كرسي الصلاة الشرعي', 1, 2, 625, 1, 0, '2026-11-08', '2026-11-08', 3.8, 0.26, 225),
    (6, 'timehand', 'trtan-alasyl-f5JW2h', 'ترتان الأصيل', 1, 1, 510, 1, 0, '2026-10-17', '2026-10-17', 7.0, 0.14, 380),
    (7, 'timehand', 'gakt-adidas-ootrbrof-3YhOu2', 'جاكت adidas ووتربروف', 1, 1, 350, 0, 1, '2026-10-22', '2026-10-22', 6.3, 0.16, 280),
    (8, 'timehand', 'trng-limted-edition-1BXrIp', 'ترنج Limited edition', 1, 1, 635, 0, 1, '2026-11-04', '2026-11-04', 4.4, 0.23, 490),
    (9, 'safqa', '6850a6f4cd2f1d95c339a7d6', 'حزام الحمل الطبي', 1, 1, 370, 0, 1, '2026-11-07', '2026-11-07', 4.0, 0.25, 210),
    (10, 'safqa', '69e5603ee7a7da4c93678750', 'شنطة crossbody ضد السرقة', 1, 1, 400, 0, 1, '2026-11-12', '2026-11-12', 3.2, 0.31, 260),
    (11, 'angazny', '2887', 'كاميرا لمبة', 1, 1, 880, 0, 0, '2026-11-12', '2026-11-12', 3.2, 0.31, 650),
    (12, 'safqa', '695eb5c7ddc488a504506e97', 'شفاط ومضخة لبن يدوي', 1, 1, 430, 0, 1, '2026-11-18', '2026-11-18', 2.4, 0.42, 260),
    (13, 'vendoor', '3799', 'women lace pajama set', 1, 1, 280, 0, 0, '2026-11-28', '2026-11-28', 1.0, 1.00, 140),
    (14, 'vendoor', '4890', 'بيجامة حريمي ستان مستورد', 1, 1, 500, 0, 0, '2026-11-28', '2026-11-28', 1.0, 1.00, 459),
]

# (منصة، عدد المنتجات عند أول استيراد، العدد الحالي، المسحوبة، الطلبات، الإيراد، منتجات عليها طلبات)
PLATS = [
    ('safqa', 447, 547, 22, 113, 148545, 6),
    ('vendoor', 916, 1296, 225, 2, 780, 2),
    ('timehand', 330, 420, 93, 5, 2395, 4),
    ('angazny', 131, 219, 9, 7, 3880, 2),
    ('m5zoon', 1018, 1713, 0, 0, 0, 0),
    ('mnfean', 0, 41, 0, 0, 0, 0),
]

AR = {'safqa': 'Safqa', 'vendoor': 'Vendoor', 'timehand': 'Time Hand',
      'angazny': 'Angazny', 'm5zoon': 'M5zoon', 'mnfean': 'Mnfean'}


def build():
    with open('reports/top-products-demand.csv', 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.writer(f)
        w.writerow(['الترتيب', 'المنصة', 'كود المنتج', 'المنتج', 'عدد الطلبات', 'الكمية',
                    'الإيراد (ج.م)', 'مسلّم', 'ملغي', 'نسبة الإلغاء %', 'أول طلب', 'آخر طلب',
                    'أسابيع نشاط', 'معدل طلب/أسبوع', 'السعر الآن'])
        for r, plat, pid, name, orders, qty, rev, dl, cl, first, last, weeks, rate, price in TOP:
            w.writerow([r, AR[plat], pid, name, orders, qty, rev, dl, cl,
                        round(cl / orders * 100), first, last, weeks, rate, price])

    rows = []
    for r, plat, pid, name, orders, qty, rev, dl, cl, first, last, weeks, rate, price in TOP:
        can = round(cl / orders * 100)
        cls = 'bad' if can >= 50 else ''
        rows.append(
            f'<tr><td>{r}</td><td><span class="tag p-{plat}">{AR[plat]}</span></td><td class="nm">{name}</td>'
            f'<td class="num">{orders}</td><td class="num">{qty}</td><td class="num">{rev:,}</td>'
            f'<td class="num ok">{dl}</td><td class="num bad">{cl}</td><td class="num {cls}">{can}%</td>'
            f'<td class="num">{rate:.2f}</td><td class="mono">{last}</td><td class="num">{price:,}</td></tr>')
    rows_html = '\n'.join(rows)

    prows = []
    for plat, sep, now, purged, orders, rev, pwo in PLATS:
        growth = '—' if sep == 0 else f'+{round((now - sep) / sep * 100)}%'
        prows.append(
            f'<tr><td><b>{AR[plat]}</b></td><td class="num">{sep:,}</td><td class="num">{now:,}</td>'
            f'<td class="num ok">{growth}</td><td class="num bad">{purged}</td><td class="num">{orders}</td>'
            f'<td class="num">{pwo}</td><td class="num">{rev:,}</td></tr>')
    plats_html = '\n'.join(prows)

    t_orders = sum(t[4] for t in TOP)
    t_rev = sum(t[6] for t in TOP)
    t_cancel = sum(t[8] for t in TOP)
    cancel_rate = round(t_cancel / t_orders * 100)
    cat_now = sum(p[2] for p in PLATS)
    cat_sep = sum(p[1] for p in PLATS)
    share = round(97 / t_orders * 100)
    growth_all = round((cat_now - cat_sep) / cat_sep * 100)
    p_orders = sum(p[4] for p in PLATS)
    p_rev = sum(p[5] for p in PLATS)
    p_pwo = sum(p[6] for p in PLATS)
    p_purged = sum(p[3] for p in PLATS)

    html = f"""<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>تحليل السحب والطلب — منصات الدروبشيبنج</title>
<style>
body{{margin:0;background:#f6f8fb;color:#0f172a;font:15px/1.7 "Segoe UI",Tahoma,Arial,sans-serif}}
*{{box-sizing:border-box}}
.wrap{{max-width:1180px;margin:0 auto;padding:28px 16px 60px}}
h1{{font-size:26px;margin:0 0 4px}}h2{{font-size:19px;margin:28px 0 10px}}
.sub{{color:#64748b;margin:0 0 20px}}
.cards{{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:18px 0}}
.card{{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:14px 16px}}
.card b{{display:block;font-size:24px;line-height:1.2}}.card span{{color:#64748b;font-size:13px}}
table{{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;font-size:14px}}
th,td{{padding:9px 10px;border-bottom:1px solid #e2e8f0;text-align:right;vertical-align:middle}}
th{{background:#f1f5f9;font-size:13px;color:#334155}}
tr:last-child td{{border-bottom:0}}tbody tr:hover{{background:#f8fafc}}
.num{{font-variant-numeric:tabular-nums;white-space:nowrap}}
.mono{{font-family:ui-monospace,monospace;font-size:12.5px;color:#334155;white-space:nowrap}}
.nm{{max-width:290px}}
.ok{{color:#047857;font-weight:700}}.bad{{color:#b91c1c;font-weight:700}}
.tag{{display:inline-block;padding:2px 8px;border-radius:99px;font-size:12px;font-weight:700;white-space:nowrap}}
.p-safqa{{background:#ecfdf5;color:#047857}}.p-vendoor{{background:#eff6ff;color:#1d4ed8}}
.p-timehand{{background:#fef3c7;color:#92400e}}.p-angazny{{background:#fce7f3;color:#9d174d}}
.p-m5zoon{{background:#ede9fe;color:#5b21b6}}.p-mnfean{{background:#e0f2fe;color:#075985}}
.note{{background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:12px 14px;margin:16px 0;font-size:14px}}
.scroll{{overflow-x:auto;border-radius:14px}}
ul{{margin:8px 0 0;padding-inline-start:20px}}li{{margin:4px 0}}
footer{{margin-top:30px;color:#64748b;font-size:12.5px}}
</style></head><body><div class="wrap">
<h1>📊 تحليل السحب والطلب — منصات الدروبشيبنج</h1>
<p class="sub">البيانات: <code>orders.json</code> الحقيقي على السيرفر + كتالوج المنصات الحالي + سجل الاستيراد/الأسعار (سبتمبر → نوفمبر 2026)</p>

<div class="cards">
  <div class="card"><b>{t_orders}</b><span>طلب دروبشيبنج مسجّل</span></div>
  <div class="card"><b>{len(TOP)}</b><span>منتج عليه طلبات (من {cat_now:,} منتج)</span></div>
  <div class="card"><b>{t_rev:,}</b><span>قيمة الطلبات (ج.م)</span></div>
  <div class="card"><b class="bad">{cancel_rate}%</b><span>نسبة الإلغاء الإجمالية</span></div>
</div>

<div class="note">⚠️ <b>مفيش 100 منتج عليهم طلبات:</b> إجمالي اللي اتطلب منه <b>{len(TOP)} منتج بس</b>،
والطلب متجمّع جدًا في منتج واحد (97 طلب = {share}% من كل طلبات الدروبشيبنج).
الجدول تحت فيه <b>كل</b> المنتجات اللي عليها سحب فعلي مرتبة بمعدل الطلب.</div>

<h2>١) مقارنة المنصات: أول استيراد (سبتمبر) ← دلوقتي</h2>
<div class="scroll"><table><thead><tr>
<th>المنصة</th><th>منتجات عند أول استيراد</th><th>منتجات دلوقتي</th><th>النمو</th>
<th>اتشالت (غير متوفر)</th><th>طلبات</th><th>منتجات عليها طلبات</th><th>قيمة الطلبات (ج.م)</th>
</tr></thead><tbody>
{plats_html}
<tr style="background:#f8fafc;font-weight:700"><td>الإجمالي</td><td class="num">{cat_sep:,}</td><td class="num">{cat_now:,}</td>
<td class="num ok">+{growth_all}%</td><td class="num bad">{p_purged}</td><td class="num">{p_orders}</td>
<td class="num">{p_pwo}</td><td class="num">{p_rev:,}</td></tr>
</tbody></table></div>

<h2>٢) المنتجات اللي عليها سحب — مرتبة بمعدل الطلب</h2>
<div class="scroll"><table><thead><tr>
<th>#</th><th>المنصة</th><th>المنتج</th><th>طلبات</th><th>كمية</th><th>الإيراد</th>
<th>مسلّم</th><th>ملغي</th><th>نسبة الإلغاء</th><th>طلب/أسبوع</th><th>آخر طلب</th><th>السعر الآن</th>
</tr></thead><tbody>
{rows_html}
</tbody></table></div>

<h2>٣) اللي الأرقام بتقوله</h2>
<ul>
<li><b>منتج واحد شايل الموقع:</b> «flip | nokia 2720» من Safqa = <b>97 طلب</b> و99 قطعة و142,475 ج.م — يعني {share}% من طلبات الدروبشيبنج كلها، بمعدل <b>22 طلب في الأسبوع</b>.</li>
<li><b>الإلغاء هو المشكلة الحقيقية:</b> نفس المنتج <b>65 ملغي من 97</b> (67%) و26 مسلّم بس — يعني 27% فقط بيوصل فعلاً.</li>
<li><b>Safqa بتجيب الطلبات:</b> 113 من {p_orders} طلب، بـ6 منتجات بس.</li>
<li><b>M5zoon و Mnfean:</b> صفر طلبات رغم 1,713 و41 منتج — محتاجين عرض/تسعير مختلف أو استبعاد.</li>
<li><b>الكتالوج كبر {growth_all}%</b> ({cat_sep:,} → {cat_now:,}) واتشال منه <b>{p_purged} منتج</b> لعدم التوفر (Vendoor لوحده 225).</li>
<li><b>مفيش snapshot تاريخي للمخزون</b> — فمقارنة «الكمية وقت ما نزل» غير مسجّلة؛ المتاح هو عدد المنتجات وقت أول استيراد + سجل الأسعار.</li>
</ul>

<h2>٤) توصيات عملية</h2>
<ul>
<li>كرّر نمط المنتج الشغّال: <b>موبايلات/إكسسوارات 800–1,200 ج.م</b> بدل 4,236 منتج مبعثرين.</li>
<li>اضرب على الإلغاء: <b>تأكيد تليفوني/واتساب قبل الشحن</b> + رسالة تأكيد فورية + شحن مجاني فوق حد معيّن.</li>
<li>شيل أي منتج <b>0 طلب بعد 30 يوم</b> من أول الصفحة، وسيب المساحة للمنتجات اللي بتتحرك.</li>
<li>سجّل شهريًا عدد المنتجات والمخزون لكل منصة، عشان تقدر تقارن «وقت النزول» بـ«دلوقتي» بعد كده.</li>
</ul>

<footer>التقرير مبني على بيانات الموقع الحقيقية — {cat_now:,} منتج في الكتالوج، {t_orders} طلب دروبشيبنج من إجمالي 199 طلب بكل المنصات.</footer>
</div></body></html>"""

    with open('reports/dropshipping-demand.html', 'w', encoding='utf-8') as f:
        f.write(html)
    print('OK', len(html), 'chars')


if __name__ == '__main__':
    build()
