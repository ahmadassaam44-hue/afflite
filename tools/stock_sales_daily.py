#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""مبيعات كل يوم (من فرق الستوك) — 5 و6 و7 ديسمبر مثلاً.

    python tools/stock_sales_daily.py                     # كل الأيام المسجلة
    python tools/stock_sales_daily.py --days 2026-12-05,2026-12-06,2026-12-07

المبيعات = مجموع نقص الستوك لكل منتج بين قراءتين. أول يوم مسجّل مفيش قبله قراءة،
فمفيش مبيعات محسوبة له (بيبقى خط الأساس).
"""
from __future__ import annotations

import argparse
import collections
import csv
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
REPORTS = os.path.join(ROOT, 'reports')
sys.path.insert(0, os.path.join(ROOT, 'tools'))

PLATFORMS = [('safqa', 'Safqa'), ('vendoor', 'Vendoor'), ('timehand', 'Time Hand'),
             ('angazny', 'Angazny'), ('m5zoon', 'M5zoon'), ('mnfean', 'Mnfean'),
             ('shopmart', 'Shopmart'), ('storedooo', 'Storedooo')]
LABEL = dict(PLATFORMS)
NAVY = (31, 42, 68)


def real(q, plat=''):
    if not isinstance(q, (int, float)):
        return None
    if plat == 'm5zoon' and q in (999, 9999, 99999):
        return None
    if q >= 999999:
        return None
    return q


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--days', default='')
    args = ap.parse_args()

    series = collections.defaultdict(dict)     # key → {day: qty}
    names, prices = {}, {}
    with open(os.path.join(DATA, 'stock_daily.jsonl'), encoding='utf-8') as fh:
        for line in fh:
            try:
                r = json.loads(line)
            except Exception:
                continue
            key = f"{r['p']}#{r['id']}"
            if r.get('n'):
                names[key] = r['n']
            if r.get('pr'):
                prices[key] = r['pr']
            q = real(r.get('q'), r['p'])
            if q is None or r.get('s') == 'gone':
                continue
            series[key][r['d']] = q

    days = sorted({d for pts in series.values() for d in pts})
    want = [d.strip() for d in args.days.split(',') if d.strip()] or days

    rows = []
    for prev, cur in zip(days, days[1:]):
        if cur not in want:
            continue
        stat = collections.defaultdict(lambda: {'sold': 0, 'items': 0, 'restock': 0,
                                                'restock_items': 0, 'stock': 0})
        for key, pts in series.items():
            if cur not in pts:
                continue
            plat = key.split('#')[0]
            s = stat[plat]
            s['stock'] += pts[cur]
            if prev in pts:
                diff = pts[prev] - pts[cur]
                if diff > 0:
                    s['sold'] += diff
                    s['items'] += 1
                elif diff < 0:
                    s['restock'] += -diff
                    s['restock_items'] += 1
        for plat, s in stat.items():
            rows.append({'day': cur, 'prev': prev, 'plat': plat, **s})
        # ترتيب المنصات
    if not rows:
        print('مفيش أيام كفاية لحساب المبيعات')
        return

    os.makedirs(REPORTS, exist_ok=True)
    tag = f'{days[0]}_{days[-1]}'
    csv_path = os.path.join(REPORTS, f'stock-sales-daily-{tag}.csv')
    with open(csv_path, 'w', encoding='utf-8-sig', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['اليوم', 'المنصة', 'مبيعات (قطع)', 'منتجات اتباع منها',
                    'إعادة تخزين (قطع)', 'منتجات رجع ستوكها', 'ستوك آخر اليوم'])
        order = {p: i for i, (p, _l) in enumerate(PLATFORMS)}
        for r in sorted(rows, key=lambda r: (r['day'], order.get(r['plat'], 9))):
            w.writerow([r['day'], LABEL.get(r['plat'], r['plat']), r['sold'], r['items'],
                        r['restock'], r['restock_items'], r['stock']])

    by_day = collections.OrderedDict()
    for r in rows:
        by_day.setdefault(r['day'], []).append(r)

    md = ['# مبيعات الأيام (من فرق الستوك)', '',
          '> المبيعات بتتحسب من **نقص كمية الستوك** بين قراءتين متتاليتين. '
          'أول يوم مسجّل مفيش قبله قراءة، فمفيش له مبيعات.', '']
    for day, items in by_day.items():
        items.sort(key=lambda r: -r['sold'])
        md += [f'## {day}', '', '| المنصة | مبيعات (قطع) | منتجات اتباع منها | إعادة تخزين | ستوك آخر اليوم |',
               '|---|---|---|---|---|']
        for r in items:
            md.append(f"| {LABEL.get(r['plat'], r['plat'])} | **{r['sold']:,}** | {r['items']} | "
                      f"{r['restock']:,} | {r['stock']:,} |")
        md.append(f"| **الإجمالي** | **{sum(r['sold'] for r in items):,}** | "
                  f"**{sum(r['items'] for r in items):,}** | "
                  f"**{sum(r['restock'] for r in items):,}** | "
                  f"**{sum(r['stock'] for r in items):,}** |")
        md.append('')
    md += ['## عن عدد الأوردرات', '',
           'المنصات دي بتوفّر **ستوك وكميات بس** — مفيش فيها رقم أوردرات ولا مبيعات بالجنيه. '
           'اللي عندنا بدقة: عدد القطع اللي خرجت من الستوك، وعدد المنتجات اللي ستوكها نقص '
           '(كل منتج نقص = أوردر واحد على الأقل، بس مش بالضرورة أوردر واحد بالظبط).', '']
    md_path = os.path.join(REPORTS, f'stock-sales-daily-{tag}.md')
    with open(md_path, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(md) + '\n')
    print(f'📄 {md_path}\n📄 {csv_path}')

    try:
        from stock_pdf import Report, visual
    except Exception as exc:
        print('⚠️ PDF متخطّى:', exc)
        return

    pdf = Report(tag, tag, 0)
    pdf.add_page()
    pdf.set_font('Amiri', size=17)
    pdf.set_text_color(*NAVY)
    pdf.cell(0, 10, visual(f'مبيعات الأيام {tag} (من فرق الستوك)'), align='R',
             new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('Amiri', size=9)
    pdf.set_text_color(80, 80, 80)
    pdf.cell(0, 6, visual('المبيعات = مجموع نقص الستوك لكل منتج بين قراءتين. '
                          'أول يوم مسجّل مفيش له مبيعات (خط أساس).'),
             align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.ln(2)

    heads = [('ستوك آخر اليوم', 30), ('إعادة تخزين', 24), ('منتجات اتباع منها', 26),
             ('مبيعات (قطع)', 26), ('المنصة', 34)]
    for day, items in by_day.items():
        items.sort(key=lambda r: -r['sold'])
        if pdf.get_y() + 30 > pdf.h - 14:
            pdf.add_page()
        pdf.set_font('Amiri', size=12)
        pdf.set_text_color(*NAVY)
        pdf.cell(0, 9, visual(f'{day} — إجمالي {sum(r["sold"] for r in items):,} قطعة'), align='R',
                 new_x='LMARGIN', new_y='NEXT')
        y = pdf.get_y()
        x = pdf.w - pdf.r_margin
        for h, w in heads:
            x -= w
            pdf.rtl_cell(x, y, w, 7.5, h, size=8.2, align='C', color=(255, 255, 255), fill=NAVY)
        y += 7.5
        for i, r in enumerate(items, 1):
            fill = (244, 246, 250) if i % 2 == 0 else (255, 255, 255)
            vals = [f"{r['stock']:,}", f"{r['restock']:,}", r['items'], f"{r['sold']:,}",
                    LABEL.get(r['plat'], r['plat'])]
            x = pdf.w - pdf.r_margin
            for (h, w), v in zip(heads, vals):
                x -= w
                pdf.rtl_cell(x, y, w, 6, str(v), size=8, align='C', fill=fill)
            y += 6
        tot = [f"{sum(r['stock'] for r in items):,}", f"{sum(r['restock'] for r in items):,}",
               sum(r['items'] for r in items), f"{sum(r['sold'] for r in items):,}", 'الإجمالي']
        x = pdf.w - pdf.r_margin
        for (h, w), v in zip(heads, tot):
            x -= w
            pdf.rtl_cell(x, y, w, 6.5, str(v), size=8.4, align='C',
                         color=(255, 255, 255), fill=NAVY)
        y += 9
        pdf.set_y(y)

    pdf.set_font('Amiri', size=8.5)
    pdf.set_text_color(80, 80, 80)
    pdf.multi_cell(0, 4.6, visual('عن عدد الأوردرات: المنصات بتوفّر ستوك وكميات بس، مفيش فيها رقم أوردرات. '
                                  'اللي عندنا بدقة هو عدد القطع اللي خرجت من الستوك، وعدد المنتجات اللي '
                                  'ستوكها نقص — وكل منتج نقص منه ستوك يبقى فيه أوردر واحد على الأقل.'),
                   align='R')
    pdf_path = os.path.join(REPORTS, f'stock-sales-daily-{tag}.pdf')
    pdf.output(pdf_path)
    print(f'📄 {pdf_path}')
    for day, items in by_day.items():
        print(f'{day}: ' + ' · '.join(f"{LABEL.get(r['plat'], r['plat'])} {r['sold']:,}"
                                      for r in sorted(items, key=lambda r: -r['sold'])))


if __name__ == '__main__':
    main()
