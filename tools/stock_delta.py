#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""تقرير حركة المخزون: مين أكتر منتج بيقلّ مخزونه = أكتر منتج بيتباع.

الاستخدام:
    python tools/stock_delta.py                 # آخر 5 أيام، أفضل 30
    python tools/stock_delta.py --days 5 --top 50
    python tools/stock_delta.py --html reports/stock-movers.html --csv reports/stock-movers.csv
    python tools/stock_delta.py --json data/stock_delta.json

بيقرأ: data/stock_history.json (بيتكتب تلقائيًا مع كل تحديث كتالوج)
بيقرأ: data/lite_<plat>.json للأسماء والأسعار.
"""

import argparse
import csv
import datetime
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
PLAT_AR = {'safqa': 'Safqa', 'vendoor': 'Vendoor', 'timehand': 'Time Hand',
           'angazny': 'Angazny', 'm5zoon': 'M5zoon', 'mnfean': 'Mnfean', 'shopmart': 'Shopmart'}


def _load_json(path, default):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return default


def catalog_index():
    """plat#id → {name, price, cat, img}"""
    idx = {}
    for plat in PLAT_AR:
        for prefix in ('lite_', ''):
            rows = _load_json(os.path.join(DATA, f'{prefix}{plat}.json'), [])
            if not isinstance(rows, list):
                continue
            for it in rows:
                if not isinstance(it, dict):
                    continue
                key = f"{plat}#{it.get('id')}"
                if key in idx:
                    continue
                idx[key] = {
                    'name': it.get('name') or '',
                    'price': it.get('price') or 0,
                    'cat': it.get('category') or '',
                    'img': (it.get('images') or [''])[0] if it.get('images') else '',
                }
    return idx


def build(days=5, top=30, min_drop=1):
    hist = _load_json(os.path.join(DATA, 'stock_history.json'), {})
    idx = catalog_index()
    today = datetime.date.today()
    rows = []
    for key, points in hist.items():
        if not isinstance(points, list) or len(points) < 2:
            continue
        clean = []
        for p in points:
            if isinstance(p, list) and len(p) >= 2:
                try:
                    clean.append((datetime.date.fromisoformat(str(p[0])), int(p[1])))
                except Exception:
                    continue
        if len(clean) < 2:
            continue
        last = clean[-1]
        start = today - datetime.timedelta(days=days)
        if last[0] < start:
            continue                      # آخر تغيير أقدم من النافذة → مفيش حركة الأيام دي
        base = None
        for d, q in clean:                # آخر قراءة قبل بداية النافذة = خط الأساس
            if d <= start:
                base = (d, q)
        if base is None:                  # أول قراءة جوه النافذة
            for d, q in clean:
                if d >= start:
                    base = (d, q)
                    break
        if base is None or base == last:
            continue
        drop = base[1] - last[1]
        span = max((last[0] - base[0]).days, 1)
        meta = idx.get(key, {})
        plat = key.split('#')[0]
        rows.append({
            'key': key, 'plat': plat, 'plat_ar': PLAT_AR.get(plat, plat),
            'name': meta.get('name') or key, 'price': meta.get('price') or 0,
            'cat': meta.get('cat') or '', 'img': meta.get('img') or '',
            'start_qty': base[1], 'now_qty': last[1], 'drop': drop,
            'pct': round(100 * drop / base[1], 1) if base[1] else 0,
            'per_day': round(drop / span, 1), 'span_days': span,
            'from': base[0].isoformat(), 'to': last[0].isoformat(),
            'value': round(drop * float(meta.get('price') or 0), 0),
        })
    rows = [r for r in rows if r['drop'] >= min_drop]
    rows.sort(key=lambda r: (-r['drop'], -r['pct']))
    return rows[:top], rows


def _table(rows):
    out = []
    for i, r in enumerate(rows, 1):
        out.append(f"{i:>3}. {r['name'][:40]:<40} {r['plat_ar']:<10} "
                   f"{r['start_qty']:>6} → {r['now_qty']:>6}  (-{r['drop']}, {r['pct']}% / {r['span_days']} يوم)")
    return '\n'.join(out)


def _plat_table(rows):
    by = {}
    for r in rows:
        by.setdefault(r['plat'], []).append(r)
    if not by:
        return ''
    out = []
    for plat, items in sorted(by.items(), key=lambda kv: -sum(r['drop'] for r in kv[1])):
        top = items[0]
        out.append(
            f'<tr><td><b>{PLAT_AR.get(plat, plat)}</b></td><td class="num">{len(items)}</td>'
            f'<td class="num bad">-{sum(r["drop"] for r in items):,}</td>'
            f'<td>{top["name"]}</td><td class="num">-{top["drop"]:,}</td></tr>')
    return ('<h2 style="font-size:18px;margin:26px 0 8px">الأرقام لكل منصة</h2>'
            '<table><thead><tr><th>المنصة</th><th>منتجات بتتحرك</th><th>إجمالي النقص</th>'
            '<th>أعلى منتج</th><th>نقصه</th></tr></thead><tbody>'
            + '\n'.join(out) + '</tbody></table>')


def to_html(rows, days):
    tr = []
    for i, r in enumerate(rows, 1):
        tr.append(
            f'<tr><td class="num">{i}</td><td>{r["name"]}</td><td>{r["plat_ar"]}</td>'
            f'<td class="num">{r["price"]:,.0f}</td><td class="num">{r["start_qty"]:,}</td>'
            f'<td class="num">{r["now_qty"]:,}</td><td class="num bad">-{r["drop"]:,}</td>'
            f'<td class="num">{r["pct"]}%</td><td class="num">{r["per_day"]}</td>'
            f'<td class="num">{r["to"]}</td></tr>')
    body = '\n'.join(tr) or '<tr><td colspan="10" style="text-align:center;padding:24px">مفيش بيانات كفاية لسه — محتاج قراءتين على الأقل بينهم يوم.</td></tr>'
    return f"""<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>حركة المخزون — مين بيقل أكتر</title>
<style>
body{{margin:0;background:#f6f8fb;color:#0f172a;font:15px/1.7 "Segoe UI",Tahoma,Arial,sans-serif}}
.wrap{{max-width:1100px;margin:0 auto;padding:26px 16px 60px}}
h1{{font-size:24px;margin:0 0 4px}}.sub{{color:#64748b;font-size:14px;margin:0 0 16px}}
table{{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;font-size:14px}}
th,td{{padding:8px 10px;border-bottom:1px solid #eef2f7;text-align:right}}
th{{background:#f1f5f9;font-size:12.5px;color:#334155}}
.num{{font-variant-numeric:tabular-nums;white-space:nowrap}}
.bad{{color:#b91c1c;font-weight:700}}
</style></head><body><div class="wrap">
<h1>📉 حركة المخزون — أكتر المنتجات اللي بتقل</h1>
<p class="sub">آخر {days} أيام · المصدر <code>data/stock_history.json</code> · الأرقام = الكمية اللي نزلت من المخزون.</p>
<table><thead><tr><th>#</th><th>المنتج</th><th>المنصة</th><th>السعر</th><th>أول قراءة</th>
<th>دلوقتي</th><th>النقص</th><th>%</th><th>يوميًا</th><th>آخر قراءة</th></tr></thead>
<tbody>
{body}
</tbody></table>
{_plat_table(rows)}
</div></body></html>"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--days', type=int, default=5)
    ap.add_argument('--top', type=int, default=30)
    ap.add_argument('--min-drop', type=int, default=1)
    ap.add_argument('--html')
    ap.add_argument('--csv')
    ap.add_argument('--json')
    args = ap.parse_args()

    top, allrows = build(args.days, args.top, args.min_drop)
    print(f'منتجات فيها حركة مخزون: {len(allrows)} | بنعرض {len(top)}')
    if top:
        print(_table(top))
        by_plat = {}
        for r in allrows:
            by_plat.setdefault(r['plat'], []).append(r)
        print('\n— لكل منصة —')
        for plat, items in sorted(by_plat.items(), key=lambda kv: -sum(r['drop'] for r in kv[1])):
            print(f"  {PLAT_AR.get(plat, plat):<10} منتجات بتتحرك: {len(items):>3} | "
                  f"إجمالي النقص: {sum(r['drop'] for r in items):>5} | "
                  f"أعلى: {items[0]['name'][:30]} (-{items[0]['drop']})")
    else:
        print('لسه مفيش قراءتين — أول قراءة بتتسجل مع أول تحديث كتالوج بعد النشر.')

    if args.html:
        path = args.html if os.path.isabs(args.html) else os.path.join(ROOT, args.html)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path, 'w', encoding='utf-8').write(to_html(top, args.days))
        print('HTML →', path)
    if args.csv:
        path = args.csv if os.path.isabs(args.csv) else os.path.join(ROOT, args.csv)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'w', newline='', encoding='utf-8-sig') as f:
            w = csv.writer(f)
            w.writerow(['#'] + ['المنتج', 'المنصة', 'الفئة', 'السعر', 'أول قراءة', 'الكمية الأولى',
                                'آخر قراءة', 'الكمية الحالية', 'النقص', 'النقص %', 'متوسط يومي', 'القيمة المبيعة (ج.م)'])
            for i, r in enumerate(allrows, 1):
                w.writerow([i, r['name'], r['plat_ar'], r['cat'], r['from'], r['start_qty'],
                            r['to'], r['now_qty'], r['drop'], r['pct'], r['per_day'], r['value']])
        print('CSV →', path)
    if args.json:
        path = args.json if os.path.isabs(args.json) else os.path.join(ROOT, args.json)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        json.dump({'at': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
                   'days': args.days, 'count': len(allrows), 'items': allrows},
                  open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('JSON →', path)


if __name__ == '__main__':
    main()
