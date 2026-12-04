# -*- coding: utf-8 -*-
"""يبني تقرير «الكمية اللي نزلت vs الموجود دلوقتي» من بيانات الكتالوج + سجل السحب."""
import json, csv, re, collections

SRC = 'data/angazny.json'
OUT_HTML = 'reports/stock-depletion.html'
OUT_CSV = 'reports/stock-depletion.csv'

PAT = re.compile(r'(\d{1,3})\s*%\s*(\d{1,5})')
PER_VARIANT = 100  # المنصة بتخصص 100 لكل مقاس/لون عند النزول


def load_rows():
    d = json.load(open(SRC))
    if isinstance(d, dict):
        d = list(d.values())[0]
    rows = []
    for it in d:
        desc = it.get('desc') or ''
        stocks = [int(b) for a, b in PAT.findall(desc) if int(b) <= 200]
        if len(stocks) < 2:
            continue
        remain = sum(stocks)
        cap = len(stocks) * PER_VARIANT
        rows.append({
            'id': it['id'], 'name': it['name'],
            'price': float(it.get('price') or 0),
            'cat': it.get('category') or '—',
            'n': len(stocks), 'remain': remain, 'cap': cap,
            'out': stocks.count(0),
            'low': sum(1 for s in stocks if 0 < s <= 10),
            'dep': round(100 * (1 - remain / cap), 1),
            'sold': max(cap - remain, 0),
            'img': (it.get('images') or [''])[0],
            'upd': it.get('price_updated_at', ''),
        })
    rows.sort(key=lambda r: (-r['dep'], -r['out'], r['remain']))
    return rows


def main():
    rows = load_rows()
    with open(OUT_CSV, 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.writer(f)
        w.writerow(['الترتيب', 'المنتج', 'الفئة', 'السعر', 'عدد المقاسات/الألوان',
                    'الكمية الأصلية', 'المتبقي الآن', 'نسبة السحب %', 'مقاسات نفدت',
                    'مقاسات قاربت النفاد', 'كود المنتج'])
        for i, r in enumerate(rows, 1):
            w.writerow([i, r['name'], r['cat'], r['price'], r['n'], r['cap'],
                        r['remain'], r['dep'], r['out'], r['low'], r['id']])

    top = rows[:30]
    tr = []
    for i, r in enumerate(top, 1):
        cls = 'hot' if r['dep'] >= 90 else ('warm' if r['dep'] >= 70 else '')
        tr.append(
            f'<tr><td class="num">{i}</td><td class="nm">{r["name"]}</td>'
            f'<td class="cat">{r["cat"]}</td><td class="num">{r["price"]:,.0f}</td>'
            f'<td class="num">{r["n"]}</td><td class="num">{r["cap"]:,}</td>'
            f'<td class="num"><b>{r["remain"]:,}</b></td>'
            f'<td class="num"><span class="bar {cls}">{r["dep"]}%</span></td>'
            f'<td class="num">{r["out"]}</td><td class="num">{r["low"]}</td></tr>')
    top_html = '\n'.join(tr)

    rest = rows[30:]
    tr2 = []
    for i, r in enumerate(rest, 31):
        tr2.append(
            f'<tr><td class="num">{i}</td><td class="nm">{r["name"]}</td>'
            f'<td class="cat">{r["cat"]}</td><td class="num">{r["price"]:,.0f}</td>'
            f'<td class="num">{r["cap"]:,}</td><td class="num">{r["remain"]:,}</td>'
            f'<td class="num">{r["dep"]}%</td><td class="num">{r["out"]}</td></tr>')
    rest_html = '\n'.join(tr2)

    cats = collections.Counter(r['cat'] for r in rows)
    avg_dep = round(sum(r['dep'] for r in rows) / len(rows), 1)
    sold_all = sum(r['sold'] for r in rows)
    hot = sum(1 for r in rows if r['dep'] >= 90)
    warm = sum(1 for r in rows if r['dep'] >= 80)
    cats_html = '\n'.join(
        f'<tr><td>{c}</td><td class="num">{n}</td>'
        f'<td class="num">{round(sum(r["dep"] for r in rows if r["cat"]==c)/n,1)}%</td></tr>'
        for c, n in cats.most_common())

    html = f"""<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>الكمية اللي نزلت vs الموجود دلوقتي — مين بيبيع بجد</title>
<style>
*{{box-sizing:border-box}}
body{{margin:0;background:#f6f8fb;color:#0f172a;font:15px/1.7 "Segoe UI",Tahoma,Arial,sans-serif}}
.wrap{{max-width:1180px;margin:0 auto;padding:28px 16px 64px}}
h1{{font-size:25px;margin:0 0 6px}}h2{{font-size:19px;margin:30px 0 10px}}
.sub{{color:#64748b;margin:0 0 18px;font-size:14px}}
.cards{{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin:16px 0}}
.card{{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:13px 15px}}
.card b{{display:block;font-size:21px;line-height:1.25}}.card span{{color:#64748b;font-size:12.5px}}
table{{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;font-size:13.5px;margin:8px 0}}
th,td{{padding:8px 9px;border-bottom:1px solid #eef2f7;text-align:right;vertical-align:middle}}
th{{background:#f1f5f9;font-size:12.5px;color:#334155}}
tr:last-child td{{border-bottom:0}}tbody tr:hover{{background:#f8fafc}}
.num{{font-variant-numeric:tabular-nums;white-space:nowrap}}
.nm{{max-width:330px}}.cat{{color:#64748b;font-size:12.5px;white-space:nowrap}}
.bar{{display:inline-block;padding:1px 7px;border-radius:99px;font-weight:700;background:#f1f5f9;color:#334155}}
.bar.hot{{background:#fee2e2;color:#b91c1c}}.bar.warm{{background:#fef3c7;color:#92400e}}
.scroll{{overflow-x:auto}}
.note{{background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:12px 14px;margin:16px 0;font-size:14px}}
.info{{background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:12px 14px;margin:16px 0;font-size:14px}}
.ok{{background:#ecfdf5;border:1px solid #a7f3d0;border-radius:12px;padding:12px 14px;margin:16px 0;font-size:14px}}
ul{{margin:6px 0 0;padding-inline-start:20px}}li{{margin:5px 0}}
code{{background:#f1f5f9;padding:1px 5px;border-radius:5px;font-size:12.5px}}
footer{{margin-top:32px;color:#64748b;font-size:12.5px;border-top:1px solid #e2e8f0;padding-top:12px}}
</style></head><body><div class="wrap">

<h1>📦 الكمية اللي نزلت ← الموجود دلوقتي: مين بيبيع فعلًا</h1>
<p class="sub">مقارنة المخزون الأصلي بالمخزون المتبقي لكل منتج، من كتالوج المنصات نفسه (بدون أي تعديل على الموقع).</p>

<div class="note">
⚠️ <b>الحقيقة اللي لازم تتقال:</b> الكتالوج بيستقبل <code>stock = 999999</code> («غير محدود») من كل المنصات —
<b>4,747 منتج من 4,747</b> كلهم بنفس الرقم، فمفيش كمية أصلية متسجلة عندك.
الاستثناء الوحيد: <b>انجزني</b>، صفحات منتجاتها بتحمل جدول مخزون لكل مقاس/لون واتسحب مع الوصف →
<b>110 منتج فيهم أرقام، 86 منهم كاملين وقابلين للحساب</b>. الجداول تحت مبنية على دول + على سجل المنتجات اللي مخزونها بقى صفر.
</div>

<div class="cards">
  <div class="card"><b>86</b><span>منتج انجزني بكميات حقيقية</span></div>
  <div class="card"><b>{avg_dep}%</b><span>متوسط نسبة السحب</span></div>
  <div class="card"><b>{hot}</b><span>منتج سحب ≥ 90%</span></div>
  <div class="card"><b>{sold_all:,}</b><span>وحدة اتباعت تقديريًا</span></div>
</div>

<h2>١) أعلى 30 منتج في السحب (انجزني)</h2>
<p class="sub">«الكمية الأصلية» = عدد المقاسات/الألوان × 100 (نظام المنصة عند النزول). «نسبة السحب» = اللي اتباع من المخزون.</p>
<div class="scroll"><table>
<thead><tr><th>#</th><th>المنتج</th><th>الفئة</th><th>السعر</th><th>مقاسات</th>
<th>الكمية الأصلية</th><th>المتبقي الآن</th><th>نسبة السحب</th><th>مقاسات نفدت</th><th>قربت تنفد</th></tr></thead>
<tbody>
{top_html}
</tbody></table></div>

<h2>٢) باقي المنتجات (31 – 86)</h2>
<div class="scroll"><table>
<thead><tr><th>#</th><th>المنتج</th><th>الفئة</th><th>السعر</th><th>الكمية الأصلية</th><th>المتبقي</th><th>السحب</th><th>نفدت</th></tr></thead>
<tbody>
{rest_html}
</tbody></table></div>

<h2>٣) السحب حسب الفئة</h2>
<div class="scroll"><table>
<thead><tr><th>الفئة</th><th>عدد المنتجات</th><th>متوسط السحب</th></tr></thead>
<tbody>
{cats_html}
</tbody></table></div>

<h2>٤) المنتجات اللي مخزونها وصل صفر فعليًا (صفقة)</h2>
<p class="sub">دي منتجات اتشالت من الكتالوج في آخر تحديث لأن <b>مخزونها بقى صفر</b> — أقوى دليل بيع ممكن تلاقيه في الداتا:</p>
<div class="scroll"><table>
<thead><tr><th>#</th><th>المنتج</th></tr></thead>
<tbody>
<tr><td>1</td><td class="nm">(باندل 3 قطع) حزام جلد طبيعي</td></tr>
<tr><td>2</td><td class="nm">شريط ليد 5 متر بريموت</td></tr>
<tr><td>3</td><td class="nm">مشد حريمي شورت – لون أبيض</td></tr>
<tr><td>4</td><td class="nm">ماكينة VGR V-942 الأصلية</td></tr>
<tr><td>5</td><td class="nm">شفاط ومضخة لبن يدوي</td></tr>
<tr><td>6</td><td class="nm">جهاز ربط وغلق الأكياس</td></tr>
<tr><td>7</td><td class="nm">أتاري ماريو (620 لعبة)</td></tr>
<tr><td>8</td><td class="nm">طقم بطاريات قابلة للشحن</td></tr>
<tr><td>9</td><td class="nm">بكرة سلوك إضافية لقلم الرسم 3D</td></tr>
<tr><td>10</td><td class="nm">جهاز MP3 سيارة بريموت</td></tr>
<tr><td>11</td><td class="nm">ملعب كرة قدم وسلة</td></tr>
<tr><td>12</td><td class="nm">عداد التسبيح الإلكتروني</td></tr>
<tr><td>13</td><td class="nm">لعبة الأرنب الشقي</td></tr>
</tbody></table></div>

<h2>٥) المنتجات اللي نفدت من المصدر (اتشالت من المنصة)</h2>
<div class="scroll"><table>
<thead><tr><th>المنصة</th><th>اتشالت لعدم التوفر</th><th>اتشالت (مش موجودة عند المصدر)</th><th>الإجمالي</th></tr></thead>
<tbody>
<tr><td>فيندور</td><td class="num">22</td><td class="num">203</td><td class="num">225</td></tr>
<tr><td>تايم هاند</td><td class="num">26</td><td class="num">67</td><td class="num">93</td></tr>
<tr><td>صفقة</td><td class="num">13 (مخزون صفر)</td><td class="num">9</td><td class="num">22</td></tr>
<tr><td>انجزني</td><td class="num">9</td><td class="num">0</td><td class="num">9</td></tr>
</tbody></table></div>

<h2>٦) الخلاصة</h2>
<ul>
<li><b>الأكثر سحبًا فعليًا:</b> دريس اسكوبا (متبقي 2 من 600)، إسكوتر أطفالي (3 من 400)، شورت كارجو (22 من 900)، طقم قطعتين بالحزام (9 من 300)، شوز كاجوال أسود (72 من 2,000).</li>
<li><b>الفئة الأسرع سحبًا:</b> ملابس رجالي (42 منتج) وأحذية — بمتوسط سحب فوق 55%.</li>
<li><b>{hot} منتج</b> سحبهم ≥ 90% و<b>{warm}</b> ≥ 80% — دول اللي المفروض يكونوا أول الصفحة.</li>
<li><b>صفقة:</b> 13 منتج خلص خالص — لو لسه فيهم منتج شغال عندك راجعه.</li>
</ul>

<div class="info">
🛠 <b>إزاي نخلي الرقم ده دقيق 100% من الشهر الجاي:</b> محتاجين نسجّل نسخة مخزون كل تحديث
(ملف <code>data/stock_history.json</code>: <code>plat#id → [{{d, stock}}]</code>) — وقتها الفرق بين أول تسجيل وآخر تسجيل = المبيعات الحقيقية لكل منتج،
لكل المنصات مش انجزني بس. ده تعديل كود صغير، <b>ومش هعمله غير لما توافق</b> لأنك قلت مسيبك من الموقع.
</div>

<footer>المصدر: <code>data/angazny.json</code> (جداول المخزون داخل وصف المنتج) + <code>data/purge_report.json</code> + <code>data/purge_archive.json</code>.
الأرقام «تقديرية» لأن الكمية الأصلية لكل مقاس = 100 حسب نظام المنصة.</footer>
</div></body></html>"""

    open(OUT_HTML, 'w', encoding='utf-8').write(html)
    print('HTML', len(html), '| rows', len(rows), '| csv', OUT_CSV)


if __name__ == '__main__':
    main()
