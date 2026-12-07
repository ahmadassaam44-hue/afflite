#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""تفاصيل الشهر بالأرقام: ستوك كل منتج يوم بيوم من أول يوم في الشهر لآخر يوم،
والفرق (اللي اتصرف) لكل منتج مرتب من الأكثر مبيعًا.

    python tools/stock_month_detail.py --month 2026-12

بيطلع reports/stock-month-detail-<YYYY-MM>.pdf / .csv / .md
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

PLATFORMS = [('safqa', 'Safqa'), ('vendoor', 'Vendoor'), ('timehand', 'Time Hand'),
             ('angazny', 'Angazny'), ('m5zoon', 'M5zoon'), ('mnfean', 'Mnfean'),
             ('shopmart', 'Shopmart'), ('storedooo', 'Storedooo')]
LABEL = dict(PLATFORMS)
NAVY = (31, 42, 68)
RED = (150, 30, 30)
_EMOJI = ('\ufe0f', '\u2642', '\u2640', '\u2696', '\u26a1', '\u2b50', '\u2705',
          '\u2764', '\u2600', '\u26bd', '\u26f0')


def clean(text):
    """شيل الإيموجي من الأسماء (الخط مش فيه جلايف ليها)."""
    out = []
    for ch in str(text):
        o = ord(ch)
        if o > 0x2100 or ch in _EMOJI:
            continue
        out.append(ch)
    return ''.join(out).strip()


def real(q, plat=''):
    if not isinstance(q, (int, float)):
        return None
    if plat == 'm5zoon' and q in (999, 9999, 99999):
        return None
    if q >= 999999:
        return None
    return q


def build(month):
    days = set()
    series = collections.defaultdict(dict)
    names, prices, cats = {}, {}, {}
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
            if r.get('c'):
                cats[key] = r['c']
            q = real(r.get('q'), r['p'])
            if q is None or r.get('s') == 'gone':
                continue
            series[key][r['d']] = q
            days.add(r['d'])
    for plat, _ in PLATFORMS:
        for fname in (f'{plat}.json', f'lite_{plat}.json'):
            try:
                with open(os.path.join(DATA, fname), encoding='utf-8') as fh:
                    for item in json.load(fh):
                        names.setdefault(f"{plat}#{item.get('id')}", item.get('name') or '')
            except Exception:
                continue
    return sorted(days), series, names, prices, cats


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--month', default=dt.date.today().strftime('%Y-%m'))
    ap.add_argument('--top', type=int, default=0,
                    help='اقصر التقرير على أعلى N منتج مبيعًا (0 = الكل)')
    args = ap.parse_args()
    month = args.month

    days, series, names, prices, cats = build(month)
    if not days:
        print('مفيش بيانات في الشهر ده')
        return
    day_first, day_last = days[0], days[-1]

    products = []
    for key, pts in series.items():
        plat, _, pid = key.partition('#')
        qs = sorted(pts.items())
        drops = [(a[0], a[1], b[0], b[1]) for a, b in zip(qs, qs[1:]) if b[1] < a[1]]
        rises = [(a[0], a[1], b[0], b[1]) for a, b in zip(qs, qs[1:]) if b[1] > a[1]]
        sold = sum(a[1] - b[1] for a, b in zip(qs, qs[1:]) if b[1] < a[1])
        restock = sum(b[1] - a[1] for a, b in zip(qs, qs[1:]) if b[1] > a[1])
        products.append({
            'key': key, 'plat': plat, 'id': pid, 'name': names.get(key, ''),
            'price': prices.get(key), 'cat': cats.get(key, ''),
            'q': dict(qs), 'first_d': qs[0][0], 'first_q': qs[0][1],
            'last_d': qs[-1][0], 'last_q': qs[-1][1],
            'sold': sold, 'restock': restock, 'net': qs[0][1] - qs[-1][1],
            'drops': len(drops), 'biggest': max((d[1] - d[3] for d in drops), default=0),
            'started': qs[0][0] == day_first,
        })

    daycols = days
    os.makedirs(REPORTS, exist_ok=True)

    # CSV: كل المنتجات، عمود لكل يوم
    csv_path = os.path.join(REPORTS,
                            f"stock-month-detail-{month}{f'-top{args.top}' if args.top else ''}.csv")
    with open(csv_path, 'w', encoding='utf-8-sig', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['المنصة', 'المنتج', 'الكود', 'السعر', 'التصنيف'] +
                   [f'ستوك {d}' for d in daycols] +
                   ['اتصرف (نقص)', 'إعادة تخزين', 'صافي الفرق'])
        cvs_rows = sorted(products, key=lambda p: (-p['sold'], p['plat'], p['name']))
        if args.top:
            cvs_rows = cvs_rows[:args.top]
        for p in cvs_rows:
            w.writerow([LABEL.get(p['plat'], p['plat']), p['name'][:90], p['id'],
                        p['price'] or '', p['cat']] +
                       [p['q'].get(d, '') for d in daycols] +
                       [p['sold'], p['restock'], p['net']])

    movers = sorted([p for p in products if p['sold'] > 0], key=lambda p: -p['sold'])
    if args.top:
        movers = movers[:args.top]
    restocked = sorted([p for p in products if p['restock'] > 0], key=lambda p: -p['restock'])
    totals = collections.defaultdict(lambda: {'n': 0, 'sold': 0, 'restock': 0, 'moved': 0})
    for p in products:
        t = totals[p['plat']]
        t['n'] += 1
        t['sold'] += p['sold']
        t['restock'] += p['restock']
        t['moved'] += 1 if p['sold'] else 0

    # MD
    md = [f'# تفاصيل {month} بالأرقام — من {day_first} لـ {day_last}', '',
          '| المنصة | منتجات | حركوا | اتصرف | إعادة تخزين |', '|---|---|---|---|---|']
    for plat, label in PLATFORMS:
        t = totals.get(plat)
        if t:
            md.append(f"| {label} | {t['n']} | {t['moved']} | {t['sold']:,} | {t['restock']:,} |")
    md += ['', '## الأكثر مبيعًا', '',
           '| # | المنتج | المنصة | ' + ' | '.join(d[-2:] for d in daycols) + ' | اتصرف |',
           '|---|---|---|' + '---|' * len(daycols) + '---|']
    for i, p in enumerate(movers, 1):
        cells = ' | '.join(str(p['q'].get(d, '-')) for d in daycols)
        md.append(f"| {i} | {p['name'][:60]} | {LABEL.get(p['plat'], p['plat'])} | {cells} | **{p['sold']}** |")
    md_path = os.path.join(REPORTS, f'stock-month-detail-{month}.md')
    with open(md_path, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(md) + '\n')
    print(f'📄 {csv_path}\n📄 {md_path}')

    # PDF
    try:
        from stock_pdf import Report, visual
    except Exception as exc:
        print('⚠️ PDF متخطّى:', exc)
        return

    pdf = Report(month, month, 0)
    pdf.add_page()
    pdf.set_font('Amiri', size=17)
    pdf.set_text_color(*NAVY)
    pdf.cell(0, 10, visual(f'ستوك المنتجات بالأرقام — {month}'), align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('Amiri', size=9.5)
    pdf.set_text_color(70, 70, 70)
    pdf.cell(0, 6, visual(f'من {day_first} لـ {day_last} · {len(products):,} منتج بكمية معروفة · '
                          f'{len(movers)} منتج اتصرف منه · إجمالي {sum(t["sold"] for t in totals.values()):,} قطعة'),
             align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.ln(3)

    # ملخص
    cols = [('إعادة تخزين', 26), ('اتصرف', 24), ('حركوا', 18), ('منتجات', 18), ('المنصة', 40)]
    y = pdf.get_y()
    x = pdf.w - pdf.r_margin
    for h, w in cols:
        x -= w
        pdf.rtl_cell(x, y, w, 7.5, h, size=8.5, align='C', color=(255, 255, 255), fill=NAVY)
    y += 7.5
    for i, (plat, label) in enumerate(PLATFORMS):
        t = totals.get(plat)
        if not t:
            continue
        vals = [f"{t['restock']:,}", f"{t['sold']:,}", t['moved'], t['n'], label]
        fill = (244, 246, 250) if i % 2 else (255, 255, 255)
        x = pdf.w - pdf.r_margin
        for (h, w), v in zip(cols, vals):
            x -= w
            pdf.rtl_cell(x, y, w, 6, str(v), size=8.5, align='C', fill=fill)
        y += 6
    pdf.set_y(y + 6)

    # جدول كل منتج: ستوك كل يوم + الفرق
    heads = [('#', 8), ('اتصرف', 18)] + [(d[-2:], 14) for d in reversed(daycols)] + \
            [('المنتج', 66), ('المنصة', 24)]
    pdf.set_font('Amiri', size=11.5)
    pdf.set_text_color(*NAVY)
    pdf.cell(0, 8, visual('ستوك كل منتج يوم بيوم — مرتب من الأكثر مبيعًا'), align='R',
             new_x='LMARGIN', new_y='NEXT')
    y = pdf.get_y()
    x = pdf.w - pdf.r_margin
    for h, w in heads:
        x -= w
        pdf.rtl_cell(x, y, w, 7.5, h, size=8, align='C', color=(255, 255, 255), fill=NAVY)
    y += 7.5
    for i, p in enumerate(movers, 1):
        if y + 5.4 > pdf.h - 14:
            pdf.add_page()
            y = pdf.get_y()
            x = pdf.w - pdf.r_margin
            for h, w in heads:
                x -= w
                pdf.rtl_cell(x, y, w, 7.5, h, size=8, align='C', color=(255, 255, 255), fill=NAVY)
            y += 7.5
        fill = (244, 246, 250) if i % 2 == 0 else (255, 255, 255)
        vals = [i, p['sold']] + [p['q'].get(d, '-') for d in reversed(daycols)] + \
               [clean(p['name'])[:48], LABEL.get(p['plat'], p['plat'])]
        x = pdf.w - pdf.r_margin
        for (h, w), v in zip(heads, vals):
            x -= w
            pdf.rtl_cell(x, y, w, 5.4, str(v), size=7.3,
                         align=('R' if h == 'المنتج' else 'C'),
                         color=(RED if h == 'اتصرف' else (0, 0, 0)), fill=fill)
        y += 5.4
    pdf.set_y(y + 4)

    # إعادة التخزين
    if restocked:
        pdf.set_font('Amiri', size=11.5)
        pdf.set_text_color(*NAVY)
        if pdf.get_y() + 26 > pdf.h - 14:
            pdf.add_page()
        pdf.cell(0, 8, visual(f'منتجات زاد ستوكها (إعادة تخزين) — {len(restocked)}'), align='R',
                 new_x='LMARGIN', new_y='NEXT')
        y = pdf.get_y()
        x = pdf.w - pdf.r_margin
        rh = [('#', 8), ('الزيادة', 18)] + [(d[-2:], 14) for d in reversed(daycols)] + \
             [('المنتج', 66), ('المنصة', 24)]
        for h, w in rh:
            x -= w
            pdf.rtl_cell(x, y, w, 7.5, h, size=8, align='C', color=(255, 255, 255), fill=NAVY)
        y += 7.5
        for i, p in enumerate(restocked, 1):
            if y + 5.4 > pdf.h - 14:
                pdf.add_page()
                y = pdf.get_y()
                x = pdf.w - pdf.r_margin
                for h, w in rh:
                    x -= w
                    pdf.rtl_cell(x, y, w, 7.5, h, size=8, align='C', color=(255, 255, 255), fill=NAVY)
                y += 7.5
            fill = (244, 246, 250) if i % 2 == 0 else (255, 255, 255)
            vals = [i, f"+{p['restock']}"] + [p['q'].get(d, '-') for d in reversed(daycols)] + \
                   [clean(p['name'])[:48], LABEL.get(p['plat'], p['plat'])]
            x = pdf.w - pdf.r_margin
            for (h, w), v in zip(rh, vals):
                x -= w
                pdf.rtl_cell(x, y, w, 5.4, str(v), size=7.3,
                             align=('R' if h == 'المنتج' else 'C'), fill=fill)
            y += 5.4

    suffix = f'-top{len(movers)}' if args.top else ''
    pdf_path = os.path.join(REPORTS, f'stock-month-detail-{month}{suffix}.pdf')
    pdf.output(pdf_path)
    print(f'📄 {pdf_path}')
    print(f'منتجات {len(products):,} · اتصرف من {len(movers)} · '
          f'إجمالي {sum(t["sold"] for t in totals.values()):,} قطعة · '
          f'إعادة تخزين {sum(t["restock"] for t in totals.values()):,} · زاد ستوكهم {len(restocked)}')


if __name__ == '__main__':
    main()
