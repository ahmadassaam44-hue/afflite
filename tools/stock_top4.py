#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""الأكثر مبيعًا في المنصات الأربع اللي فيها حركة فعلية (سفقة، فيندور، تايم هاند، انجزني).

    python tools/stock_top4.py --month 2026-12 --top 50

بيطلع reports/stock-top4-<YYYY-MM>.pdf / .csv / .md
"""
from __future__ import annotations

import argparse
import collections
import csv
import datetime as dt
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
REPORTS = os.path.join(ROOT, 'reports')
sys.path.insert(0, os.path.join(ROOT, 'tools'))

FOUR = [('safqa', 'Safqa'), ('vendoor', 'Vendoor'), ('timehand', 'Time Hand'), ('angazny', 'Angazny')]
NAVY = (31, 42, 68)
RED = (150, 30, 30)


def real(q):
    if not isinstance(q, (int, float)) or q >= 999999:
        return None
    return q


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--month', default=dt.date.today().strftime('%Y-%m'))
    ap.add_argument('--top', type=int, default=50)
    ap.add_argument('--per-platform', type=int, default=10)
    args = ap.parse_args()
    month = args.month

    series, names, prices = collections.defaultdict(dict), {}, {}
    with open(os.path.join(DATA, 'stock_daily.jsonl'), encoding='utf-8') as fh:
        for line in fh:
            try:
                r = json.loads(line)
            except Exception:
                continue
            if not r['d'].startswith(month):
                continue
            key = f"{r['p']}#{r['id']}"
            if r.get('n'):
                names[key] = r['n']
            if r.get('pr'):
                prices[key] = r['pr']
            q = real(r.get('q'))
            if q is None:
                continue
            series[key][r['d']] = q
    for plat, _ in FOUR:
        for fname in (f'{plat}.json', f'lite_{plat}.json'):
            try:
                with open(os.path.join(DATA, fname), encoding='utf-8') as fh:
                    for item in json.load(fh):
                        names.setdefault(f"{plat}#{item.get('id')}", item.get('name') or '')
            except Exception:
                continue

    days = sorted({d for pts in series.values() for d in pts})
    allp = []
    for key, pts in series.items():
        plat = key.split('#')[0]
        if plat not in dict(FOUR):
            continue
        qs = sorted(pts.items())
        sold = sum(a[1] - b[1] for a, b in zip(qs, qs[1:]) if b[1] < a[1])
        if not sold:
            continue
        allp.append({'key': key, 'plat': plat, 'id': key.split('#')[1],
                     'name': names.get(key, ''), 'price': prices.get(key),
                     'q': dict(qs), 'sold': sold, 'first_q': qs[0][1], 'last_q': qs[-1][1]})
    allp.sort(key=lambda p: -p['sold'])
    top = allp[:args.top]
    per = {pl: [p for p in allp if p['plat'] == pl][:args.per_platform] for pl, _ in FOUR}

    os.makedirs(REPORTS, exist_ok=True)
    csv_path = os.path.join(REPORTS, f'stock-top4-{month}.csv')
    with open(csv_path, 'w', encoding='utf-8-sig', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['#', 'المنصة', 'المنتج', 'الكود', 'السعر'] +
                   [f'ستوك {d}' for d in days] + ['اتصرف'])
        for i, p in enumerate(top, 1):
            w.writerow([i, dict(FOUR)[p['plat']], p['name'][:90], p['id'], p['price'] or ''] +
                       [p['q'].get(d, '') for d in days] + [p['sold']])

    md = [f'# الأكثر مبيعًا في الـ4 منصات — {month}', '',
          f'> المنصات: Safqa · Vendoor · Time Hand · Angazny · الأيام: {", ".join(d[-2:] for d in days)}', '',
          f'## أعلى {len(top)} منتج', '',
          '| # | المنتج | المنصة | ' + ' | '.join(d[-2:] for d in days) + ' | اتصرف |',
          '|---|---|---|' + '---|' * len(days) + '---|']
    for i, p in enumerate(top, 1):
        md.append(f"| {i} | {p['name'][:60]} | {dict(FOUR)[p['plat']]} | " +
                  ' | '.join(str(p['q'].get(d, '-')) for d in days) + f" | **{p['sold']}** |")
    for plat, label in FOUR:
        md += ['', f'## أعلى {len(per[plat])} — {label}', '',
               '| # | المنتج | اتصرف | آخر ستوك |', '|---|---|---|---|']
        md += [f"| {i} | {p['name'][:60]} | **{p['sold']}** | {p['last_q']} |"
               for i, p in enumerate(per[plat], 1)]
    md_path = os.path.join(REPORTS, f'stock-top4-{month}.md')
    with open(md_path, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(md) + '\n')
    print(f'📄 {md_path}\n📄 {csv_path}')

    try:
        from stock_pdf import Report, visual
    except Exception as exc:
        print('⚠️ PDF متخطّى:', exc)
        return

    pdf = Report(month, month, args.top)
    pdf.add_page()
    pdf.set_font('Amiri', size=16)
    pdf.set_text_color(*NAVY)
    pdf.cell(0, 10, visual('الأكثر مبيعًا في الـ4 منصات'), align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('Amiri', size=9)
    pdf.set_text_color(80, 80, 80)
    pdf.cell(0, 6, visual(f'Safqa · Vendoor · Time Hand · Angazny — الأيام '
                          f'{", ".join(d[-2:] for d in days)} — إجمالي اتصرف '
                          f'{sum(p["sold"] for p in allp):,} قطعة'),
             align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.ln(2)

    def draw(title, items, numbered=True):
        if not items:
            return
        if pdf.get_y() + 28 > pdf.h - 14:
            pdf.add_page()
        pdf.set_font('Amiri', size=11.5)
        pdf.set_text_color(*NAVY)
        pdf.cell(0, 8, visual(title), align='R', new_x='LMARGIN', new_y='NEXT')
        heads = [('#', 8), ('اتصرف', 18)] + [(d[-2:], 14) for d in reversed(days)] + \
                [('المنتج', 74), ('المنصة', 24)]
        y = pdf.get_y()
        x = pdf.w - pdf.r_margin
        for h, w in heads:
            x -= w
            pdf.rtl_cell(x, y, w, 7.5, h, size=8, align='C', color=(255, 255, 255), fill=NAVY)
        y += 7.5
        for i, p in enumerate(items, 1):
            if y + 5.6 > pdf.h - 14:
                pdf.add_page()
                y = pdf.get_y()
                x = pdf.w - pdf.r_margin
                for h, w in heads:
                    x -= w
                    pdf.rtl_cell(x, y, w, 7.5, h, size=8, align='C', color=(255, 255, 255), fill=NAVY)
                y += 7.5
            fill = (244, 246, 250) if i % 2 == 0 else (255, 255, 255)
            vals = [i if numbered else '', p['sold']] + \
                   [p['q'].get(d, '-') for d in reversed(days)] + \
                   [p['name'][:56], dict(FOUR)[p['plat']]]
            x = pdf.w - pdf.r_margin
            for (h, w), v in zip(heads, vals):
                x -= w
                pdf.rtl_cell(x, y, w, 5.6, str(v), size=7.4,
                             align=('R' if h == 'المنتج' else 'C'),
                             color=(RED if h == 'اتصرف' else (0, 0, 0)), fill=fill)
            y += 5.6
        pdf.set_y(y + 5)

    draw(f'أعلى {len(top)} منتج في الـ4 منصات', top)
    for plat, label in FOUR:
        draw(f'أعلى {len(per[plat])} — {label}', per[plat])

    pdf_path = os.path.join(REPORTS, f'stock-top4-{month}.pdf')
    pdf.output(pdf_path)
    print(f'📄 {pdf_path}')
    print(f'منتجات اتباع منها {len(allp)} · إجمالي {sum(p["sold"] for p in allp):,} قطعة')


if __name__ == '__main__':
    main()
