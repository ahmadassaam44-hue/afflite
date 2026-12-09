#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""PDF «الحركة التفصيلية»: إيه اللي اتصرف من المخزون وإيه اللي رجع له، يوم بيوم، لكل منتج.

    python tools/stock_flow_pdf.py --from 2026-12-05 --to 2026-12-08
    python tools/stock_flow_pdf.py --days 4 --min-move 5

بيقرأ `data/stock_daily.jsonl` (القراءات اليومية الحقيقية) وبيطلع:
    reports/stock-flow-<from>_<to>.pdf   (A4 عرضي)
    reports/stock-flow-<from>_<to>.csv

الأعمدة: كمية كل يوم + اتصرف (نقص) + رجع للمخزون (زيادة) + المخزون الحالي.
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

from fpdf import FPDF  # noqa: E402
from stock_pdf import ensure_font, visual  # noqa: E402
from stock_exclusions import keys as excluded_keys  # noqa: E402

NAVY = (31, 42, 68)
GREY = (120, 126, 136)
GREEN = (22, 110, 60)
RED = (150, 30, 30)
SOFT = (244, 246, 250)
LABEL = {'safqa': 'Safqa', 'vendoor': 'Vendoor', 'timehand': 'Time Hand',
         'angazny': 'Angazny', 'm5zoon': 'M5zoon', 'mnfean': 'Mnfean',
         'shopmart': 'Shopmart'}
ORDER = ['safqa', 'vendoor', 'timehand', 'angazny', 'shopmart', 'm5zoon', 'mnfean']


def clean(text):
    return ''.join(ch for ch in str(text) if ord(ch) <= 0x2100).strip()


class Flow(FPDF):
    def __init__(self):
        super().__init__(orientation='L', unit='mm', format='A4')
        self.set_auto_page_break(False)
        self.set_margins(8, 8, 8)
        self.add_font('Amiri', '', ensure_font())
        self.set_text_shaping(False)

    def cell_rtl(self, x, y, w, h, text, size=7.2, align='C', color=(0, 0, 0),
                 fill=None, border=True):
        self.set_font('Amiri', size=size)
        self.set_text_color(*color)
        if fill:
            self.set_fill_color(*fill)
        self.set_xy(x, y)
        self.cell(w, h, visual(text), border=1 if border else 0, align=align,
                  fill=bool(fill), new_x='RIGHT', new_y='TOP')

    def footer(self):
        self.set_y(-8)
        self.set_font('Amiri', size=7)
        self.set_text_color(*GREY)
        self.cell(0, 4, visual(f'صفحة {self.page_no()} — تقرير ستوك المنتجات'), align='C')

    def fit(self, text, width, size):
        self.set_font('Amiri', size=size)
        text = clean(text)
        if self.get_string_width(visual(text)) <= width:
            return text
        while text and self.get_string_width(visual(text + '…')) > width:
            text = text[:-1]
        return text + '…'


def money(v):
    if not isinstance(v, (int, float)):
        return '—'
    return f'{v:,.0f}' if abs(v - round(v)) < 0.01 else f'{v:,.2f}'


def lookup_meta():
    """اسم وسعر كل منتج من كتالوجات المنصات (وإلا من القراءة الحالية)."""
    meta = {}
    for plat in ORDER:
        for fname in (f'{plat}.json', f'lite_{plat}.json'):
            path = os.path.join(DATA, fname)
            if not os.path.isfile(path):
                continue
            try:
                cat = json.load(open(path, encoding='utf-8'))
            except Exception:
                continue
            if isinstance(cat, list) and cat:
                for it in cat:
                    if isinstance(it, dict) and it.get('id') is not None:
                        meta[f"{plat}#{it['id']}"] = {
                            'name': str(it.get('name') or ''),
                            'price': it.get('price')}
                break
    path = os.path.join(DATA, 'stock_now.json')
    if os.path.isfile(path):
        try:
            now = json.load(open(path, encoding='utf-8'))
        except Exception:
            now = {}
        for row in now.get('rows') or []:
            key = f"{row.get('plat')}#{row.get('id')}"
            if key not in meta or not meta[key]['name']:
                meta[key] = {'name': str(row.get('name') or ''),
                             'price': row.get('price')}
    return meta


def build_rows(day_from, day_to):
    """كل منتج: كميات الأيام + اتصرف + رجع للمخزون + المخزون الحالي."""
    series = collections.defaultdict(dict)
    days = set()
    with open(os.path.join(DATA, 'stock_daily.jsonl'), encoding='utf-8') as fh:
        for line in fh:
            try:
                r = json.loads(line)
            except Exception:
                continue
            d = str(r.get('d') or '')
            if not (day_from <= d <= day_to):
                continue
            if r.get('q') is None:
                continue
            plat = str(r.get('p'))
            if plat not in LABEL:
                continue
            series[f"{plat}#{r.get('id')}"][d] = int(r['q'])
            days.add(d)
    days = sorted(days)
    meta = lookup_meta()
    rows = []
    for key, pts in series.items():
        qs = sorted(pts.items())
        sold = sum(a[1] - b[1] for a, b in zip(qs, qs[1:]) if b[1] < a[1])
        restock = sum(b[1] - a[1] for a, b in zip(qs, qs[1:]) if b[1] > a[1])
        if not sold and not restock:
            continue
        plat, _, pid = key.partition('#')
        info = meta.get(key, {})
        max_rise = max((b[1] - a[1] for a, b in zip(qs, qs[1:]) if b[1] > a[1]), default=0)
        max_drop = max((a[1] - b[1] for a, b in zip(qs, qs[1:]) if b[1] < a[1]), default=0)
        rows.append({'plat': plat, 'id': pid, 'max_rise': max_rise, 'max_drop': max_drop,
                     'name': info.get('name') or pid,
                     'price': info.get('price'),
                     'q': pts, 'sold': sold, 'restock': restock,
                     'first': qs[0][1], 'last': qs[-1][1]})
    rows.sort(key=lambda r: (-r['sold'], -r['restock'], r['name']))
    return days, rows


def cover(pdf, day_from, day_to, days, rows):
    W, H = pdf.w, pdf.h
    m = 8
    pdf.add_page()
    pdf.set_fill_color(*NAVY)
    pdf.rect(0, 0, W, 30, 'F')
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', size=20)
    pdf.set_xy(0, 7)
    pdf.cell(W, 10, visual('الحركة التفصيلية: إيه اللي اتصرف وإيه اللي رجع للمخزون'), align='C')
    pdf.set_font('Amiri', size=10)
    pdf.set_xy(0, 19)
    pdf.cell(W, 6, visual(f'من {day_from} لـ {day_to} · أيام القراءة: '
                          f'{" · ".join(d[8:] for d in days)}'), align='C')

    # ---------- ملخص المنصات ----------
    head = ['المنصة', 'منتجات اتصرف منها', 'قطع اتصرفت', 'منتجات رجع لها مخزون',
            'قطع رجعت للمخزون', 'صافي التغير']
    widths = [28, 44, 34, 46, 40, 32]
    y = 38
    x = W - m
    for text, w in zip(head, widths):
        x -= w
        pdf.cell_rtl(x, y, w, 7.2, text, size=8.6, color=(255, 255, 255), fill=NAVY)
    y += 7.2
    per = collections.defaultdict(lambda: collections.Counter())
    for r in rows:
        p = per[r['plat']]
        p['sold'] += r['sold']
        p['restock'] += r['restock']
        p['n_sold'] += 1 if r['sold'] else 0
        p['n_res'] += 1 if r['restock'] else 0
    tot = collections.Counter()
    for i, plat in enumerate([p for p in ORDER if p in per]):
        p = per[plat]
        vals = [(LABEL[plat], NAVY), (str(p['n_sold']), NAVY), (f"{p['sold']:,}", RED),
                (str(p['n_res']), NAVY), (f"+{p['restock']:,}", GREEN),
                (f"{p['sold'] - p['restock']:+,}", NAVY)]
        x = W - m
        for (text, color), w in zip(vals, widths):
            x -= w
            pdf.cell_rtl(x, y, w, 6.8, text, size=8, align='C', color=color,
                         fill=SOFT if i % 2 == 0 else None)
        y += 6.8
        tot.update(p)
    vals = [('الإجمالي', NAVY), (str(tot['n_sold']), NAVY), (f"{tot['sold']:,}", RED),
            (str(tot['n_res']), NAVY), (f"+{tot['restock']:,}", GREEN),
            (f"{tot['sold'] - tot['restock']:+,}", NAVY)]
    x = W - m
    for (text, color), w in zip(vals, widths):
        x -= w
        pdf.cell_rtl(x, y, w, 7.2, text, size=8.4, align='C', color=(255, 255, 255),
                     fill=(70, 84, 116))

    # ---------- حركة اليوم ----------
    y += 14
    pdf.set_text_color(*NAVY)
    pdf.set_font('Amiri', size=11)
    pdf.set_xy(m, y)
    pdf.cell(W - 2 * m, 6, visual('حركة كل يوم على حدة'), align='R')
    y += 8
    day_sold = collections.Counter()
    day_res = collections.Counter()
    for r in rows:
        qs = sorted((d, q) for d, q in r['q'].items())
        for a, b in zip(qs, qs[1:]):
            if b[1] < a[1]:
                day_sold[b[0]] += a[1] - b[1]
            elif b[1] > a[1]:
                day_res[b[0]] += b[1] - a[1]
    head = ['إلى يوم'] + [d for d in days[1:]]
    widths = [30] + [34] * (len(days) - 1)
    x = W - m
    for text, w in zip(head, widths):
        x -= w
        pdf.cell_rtl(x, y, w, 6.8, text, size=8.4, color=(255, 255, 255), fill=NAVY)
    y += 6.8
    for label, cnt, color in (('اتصرف', day_sold, RED), ('رجع للمخزون', day_res, GREEN)):
        vals = [(label, NAVY)] + [(f"{cnt.get(d, 0):,}", color) for d in days[1:]]
        x = W - m
        for (text, col), w in zip(vals, widths):
            x -= w
            pdf.cell_rtl(x, y, w, 6.8, text, size=8, align='C', color=col, fill=SOFT)
        y += 6.8

    pdf.set_text_color(*GREY)
    pdf.set_font('Amiri', size=8.4)
    pdf.set_xy(m, y + 6)
    lines = [
        'الطريقة: كل قراءة يومية بتتقارن باللي قبلها — الكمية اللي نزلت = اتصرف، واللي زادت = رجع للمخزون.',
        'يوم 5 ديسمبر هو خط الأساس، فأول يوم بيتحسب هو 6. الصفحات الجاية فيها كل منتج بالكمية في كل يوم، واتصرف كام، ورجع له كام، والمخزون الحالي.',
        '26 منتج مشكوك إنهم تصفية/تحويل مخزن مستبعدين تمامًا (data/stock_excluded.json) · M5zoon مخزونه مفتوح فمش داخل الحساب.',
        'علامة * = المنتج نزل 70% أو أكتر بكمية 100 قطعة أو أكتر في يوم واحد.',
        'آخر قراءة 2026-12-09 الساعة 13:15 UTC — يعني يوم 9 ناقص، وأرقامه هتزيد في القراءة الجاية.',
    ]
    for line in lines:
        pdf.set_xy(m, y + 4)
        pdf.cell(W - 2 * m, 5.6, visual(line), align='R')
        y += 5.6


def tables(pdf, days, rows, title, limit=None):
    W, H = pdf.w, pdf.h
    m = 8
    cols = [('#', 7), ('المنتج', 100), ('المنصة', 20), ('السعر', 17)]
    cols += [(d[5:], 14) for d in days]
    cols += [('اتصرف', 18), ('رجع للمخزون', 24), ('المخزون', 19)]
    row_h = 4.7

    def page_head(title, y=0):
        pdf.set_fill_color(*NAVY)
        pdf.rect(0, 0, W, 12, 'F')
        pdf.set_text_color(255, 255, 255)
        pdf.set_font('Amiri', size=11)
        pdf.set_xy(0, 2.5)
        pdf.cell(W, 7, visual(title), align='C')

    def col_head(y):
        x = W - m
        for text, w in cols:
            x -= w
            pdf.cell_rtl(x, y, w, 5.8, text, size=7.4, color=(255, 255, 255), fill=NAVY)
        return y + 5.8

    pdf.add_page()
    page_head(title)
    y = col_head(14)
    for i, r in enumerate(rows[:limit] if limit else rows, 1):
        if y + row_h > H - 11:
            pdf.add_page()
            page_head(f'تابع ({i})')
            y = col_head(14)
        fill = SOFT if i % 2 == 0 else None
        vals = [(str(i), NAVY, 'C'),
                (pdf.fit(r['name'], 98, 7), NAVY, 'R'),
                (LABEL.get(r['plat'], r['plat']), GREY, 'C'),
                (money(r['price']), GREEN, 'C')]
        for d in days:
            q = r['q'].get(d)
            vals.append((f'{q:,}' if q is not None else '—', NAVY if q is not None else GREY, 'C'))
        vals += [(str(r['sold']) if r['sold'] else '—', RED if r['sold'] else GREY, 'C'),
                 ((f"+{r['restock']:,}" + (' *' if r.get('max_rise', 0) > 1000 else ''))
                  if r['restock'] else '—',
                  GREEN if r['restock'] else GREY, 'C'),
                 (f"{r['last']:,}", NAVY, 'C')]
        x = W - m
        for (text, color, al), (_t, w) in zip(vals, cols):
            x -= w
            pdf.cell_rtl(x, y, w, row_h, text, size=7.2, align=al, color=color, fill=fill)
        y += row_h


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--from', dest='day_from')
    ap.add_argument('--to', dest='day_to')
    ap.add_argument('--days', type=int, default=4, help='آخر N يوم لو مفيش --from/--to')
    ap.add_argument('--min-move', type=int, default=1,
                    help='أقل حركة (اتصرف أو رجع) عشان المنتج يظهر')
    args = ap.parse_args()

    all_days = set()
    with open(os.path.join(DATA, 'stock_daily.jsonl'), encoding='utf-8') as fh:
        for line in fh:
            try:
                all_days.add(json.loads(line)['d'])
            except Exception:
                continue
    all_days = sorted(all_days)
    day_from = args.day_from or all_days[-args.days]
    day_to = args.day_to or all_days[-1]

    days, rows = build_rows(day_from, day_to)
    skip = excluded_keys()
    rows = [r for r in rows if f"{r['plat']}#{r['id']}" not in skip]
    rows = [r for r in rows if max(r['sold'], r['restock']) >= args.min_move]
    if not rows:
        print('مفيش حركة في الفترة دي.')
        return

    pdf = Flow()
    cover(pdf, day_from, day_to, days, rows)
    sold_rows = [r for r in rows if r['sold'] > 0]
    sold_rows.sort(key=lambda r: (-r['sold'], r['name']))
    tables(pdf, days, sold_rows,
           'اللي اتصرف من المخزون (مرتّب من الأكبر) — الكمية كل يوم · اتصرف · المخزون')
    res_rows = [r for r in rows if r['restock'] > 0]
    res_rows.sort(key=lambda r: (-r['restock'], r['name']))
    tables(pdf, days, res_rows,
           f'اللي رجع للمخزون (أكبر {min(200, len(res_rows))} منتج) — الكمية كل يوم · رجع · المخزون',
           limit=200)

    name = f'stock-flow-{day_from}_{day_to}'
    out = os.path.join(REPORTS, f'{name}.pdf')
    pdf.output(out)
    with open(os.path.join(REPORTS, f'{name}.csv'), 'w', encoding='utf-8-sig', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['المنصة', 'المنتج', 'السعر'] + days +
                   ['اتصرف', 'رجع_للمخزون', 'المخزون_الحالي'])
        for r in rows:
            w.writerow([LABEL.get(r['plat'], r['plat']), r['name'], r['price']] +
                       [r['q'].get(d, '') for d in days] +
                       [r['sold'], r['restock'], r['last']])
    print('📄', out)
    print('📊', out.replace('.pdf', '.csv'))
    print(f'منتجات: {len(rows)} · أيام: {days}')
    print(f"اتصرف: {sum(r['sold'] for r in rows):,} · رجع للمخزون: {sum(r['restock'] for r in rows):,}")


if __name__ == '__main__':
    main()
