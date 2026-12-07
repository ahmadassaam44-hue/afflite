#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""تفاصيل ستوك آخر قراءة لكل منصة — 100 منتج لكل منصة افتراضيًا.

    python tools/stock_details.py                 # آخر يوم في السجل، 100 منتج/منصة
    python tools/stock_details.py --per-platform 100 --day 2026-12-07

بيطلع:
    reports/stock-details-<day>.csv   كل الصفوف (المصدر، الكود، المنتج، الستوك، السعر، الحالة، التصنيف)
    reports/stock-details-<day>.pdf   نفس التفاصيل مرتبة بالمنصة وجاهزة للطبع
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
sys.path.insert(0, os.path.join(ROOT, 'tools'))

from stock_pdf import Report, ensure_font, visual  # noqa: E402

PLATFORMS = [('safqa', 'Safqa'), ('vendoor', 'Vendoor'), ('timehand', 'Time Hand'),
             ('angazny', 'Angazny'), ('m5zoon', 'M5zoon'), ('mnfean', 'Mnfean'),
             ('shopmart', 'Shopmart'), ('storedooo', 'Storedooo')]
LABEL = dict(PLATFORMS)
STATE = {'in': 'متاح', 'low': 'آخر كمية', 'zero': 'خلص', 'open': 'مفتوح', 'gone': 'اتشال'}
NAVY = (31, 42, 68)


def names_map():
    out = {}
    # الأسماء اللي اتسجلت في أي يوم من السجل اليومي (أول مرة ظهر فيها المنتج)
    try:
        with open(os.path.join(DATA, 'stock_daily.jsonl'), encoding='utf-8') as fh:
            for line in fh:
                try:
                    r = json.loads(line)
                except Exception:
                    continue
                if r.get('n'):
                    out.setdefault((r['p'], str(r['id'])), r['n'])
    except Exception:
        pass
    for plat, _ in PLATFORMS:
        for fname in (f'{plat}.json', f'lite_{plat}.json'):
            try:
                with open(os.path.join(DATA, fname), encoding='utf-8') as fh:
                    for item in json.load(fh):
                        if item.get('name'):
                            out.setdefault((plat, str(item.get('id'))), item['name'])
            except Exception:
                continue
    return out


def load_day(day=''):
    rows, days = [], set()
    with open(os.path.join(DATA, 'stock_daily.jsonl'), encoding='utf-8') as fh:
        for line in fh:
            try:
                r = json.loads(line)
            except Exception:
                continue
            days.add(r['d'])
            rows.append(r)
    day = day or max(days)
    return [r for r in rows if r['d'] == day], day, sorted(days)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--per-platform', type=int, default=100)
    ap.add_argument('--day', default='')
    args = ap.parse_args()

    rows, day, days = load_day(args.day)
    nm = names_map()
    by_plat = collections.defaultdict(list)
    for r in rows:
        if r.get('p') == 'm5zoon' and r.get('q') in (999, 9999, 99999):
            r['s'], r['q'] = 'open', None
        key = (r['p'], str(r['id']))
        r['name'] = r.get('n') or nm.get(key) or ''
        by_plat[r['p']].append(r)

    picked = {}
    for plat, _ in PLATFORMS:
        items = [r for r in by_plat.get(plat, []) if r.get('s') != 'gone']
        items.sort(key=lambda r: (0 if isinstance(r.get('q'), (int, float)) and r['s'] != 'open' else 1,
                                  r.get('q') if isinstance(r.get('q'), (int, float)) else 0,
                                  r.get('name') or ''))
        picked[plat] = items[:args.per_platform]

    os.makedirs(os.path.join(ROOT, 'reports'), exist_ok=True)
    csv_path = os.path.join(ROOT, 'reports', f'stock-details-{day}.csv')
    with open(csv_path, 'w', encoding='utf-8-sig', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['المصدر', 'الكود', 'المنتج', 'الستوك', 'السعر', 'الحالة', 'التصنيف'])
        for plat, _ in PLATFORMS:
            for r in picked[plat]:
                q = r.get('q')
                w.writerow([LABEL.get(plat, plat), r['id'], (r.get('name') or '')[:90],
                            '' if q is None else q, r.get('pr') or '',
                            STATE.get(r.get('s'), r.get('s') or ''), r.get('c') or ''])

    # ---------- PDF ----------
    pdf = Report(day, day, args.per_platform)
    pdf.add_page()
    pdf.set_font('Amiri', size=19)
    pdf.set_text_color(*NAVY)
    pdf.cell(0, 11, visual(f'ستوك المنتجات — 8 منصات (آخر قراءة {day})'), align='R',
             new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('Amiri', size=9.5)
    pdf.set_text_color(70, 70, 70)
    totals = []
    for plat, label in PLATFORMS:
        items = picked[plat]
        qty = [r['q'] for r in items if isinstance(r.get('q'), (int, float)) and r.get('s') != 'open']
        totals.append((label, len(items), len(qty), int(sum(qty)), sum(1 for r in items if r.get('s') == 'zero')))
    pdf.cell(0, 6, visual('أقل 100 منتج ستوكًا في كل منصة (الكميات الحقيقية فقط، والمفتوح في الآخر)'),
             align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.ln(2)

    # ملخص سريع
    cols = [('خلص', 20, 'C'), ('إجمالي القطع', 32, 'C'), ('بكمية', 22, 'C'),
            ('عُرض', 20, 'C'), ('المنصة', 46, 'C')]
    y = pdf.get_y()
    x = pdf.w - pdf.r_margin
    pdf.set_fill_color(*NAVY)
    for label, w, _a in cols:
        x -= w
        pdf.rtl_cell(x, y, w, 8, label, size=9, align='C', color=(255, 255, 255), fill=NAVY)
    y += 8
    for i, (label, n, withq, units, zeros) in enumerate(totals):
        fill = (244, 246, 250) if i % 2 else (255, 255, 255)
        vals = [str(zeros), f'{units:,}', str(withq), str(n), label]
        x = pdf.w - pdf.r_margin
        for (h, w, al), val in zip(cols, vals):
            x -= w
            pdf.rtl_cell(x, y, w, 6.5, val, size=9, align=al, fill=fill)
        y += 6.5
    pdf.set_y(y + 4)

    # تفاصيل كل منصة
    tcols = [('الحالة', 22, 'C'), ('السعر', 20, 'C'), ('الستوك', 17, 'C'),
             ('المنتج', 88, 'R'), ('الكود', 27, 'C'), ('#', 8, 'C')]
    head_h, row_h = 8, 5.8
    for plat, label in PLATFORMS:
        items = picked[plat]
        if not items:
            continue
        if pdf.get_y() + 40 > pdf.h - 14:
            pdf.add_page()
        pdf.set_font('Amiri', size=12.5)
        pdf.set_text_color(*NAVY)
        pdf.cell(0, 9, visual(f'{label} — {len(items)} منتج'), align='R', new_x='LMARGIN', new_y='NEXT')
        y = pdf.get_y()
        x = pdf.w - pdf.r_margin
        pdf.set_fill_color(*NAVY)
        for h, w, _a in tcols:
            x -= w
            pdf.rtl_cell(x, y, w, head_h, h, size=8.5, align='C', color=(255, 255, 255), fill=NAVY)
        y += head_h
        for i, r in enumerate(items, 1):
            if y + row_h > pdf.h - 14:
                pdf.add_page()
                y = pdf.get_y()
                x = pdf.w - pdf.r_margin
                for h, w, _a in tcols:
                    x -= w
                    pdf.rtl_cell(x, y, w, head_h, h, size=8.5, align='C', color=(255, 255, 255), fill=NAVY)
                y += head_h
            fill = (244, 246, 250) if i % 2 == 0 else (255, 255, 255)
            q = r.get('q')
            vals = [STATE.get(r.get('s'), ''), (f"{r['pr']:g}" if isinstance(r.get('pr'), (int, float)) else ''),
                    ('' if q is None else str(q)), (r.get('name') or '')[:70], str(r['id'])[:16], str(i)]
            x = pdf.w - pdf.r_margin
            for (h, w, al), val in zip(tcols, vals):
                x -= w
                color = (150, 30, 30) if (h == 'الحالة' and r.get('s') == 'zero') else (0, 0, 0)
                pdf.rtl_cell(x, y, w, row_h, val, size=7.6,
                             align=('R' if h == 'المنتج' else al), color=color, fill=fill)
            y += row_h
        pdf.set_y(y + 5)

    pdf_path = os.path.join(ROOT, 'reports', f'stock-details-{day}.pdf')
    pdf.output(pdf_path)
    print(f'📄 {pdf_path}\n📄 {csv_path}')
    for label, n, withq, units, zeros in totals:
        print(f'{label:10s} عُرض {n:4d} | بكمية {withq:4d} | إجمالي {units:9,d} | خلص {zeros}')


if __name__ == '__main__':
    main()
