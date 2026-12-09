#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""PDF «حالة المخزون دلوقتي»: كل منتج بكميته الحالية + المنتجات اللي خلصت واللي قربت تخلص.

    python tools/stock_status_pdf.py                 # من آخر قراءة
    python tools/stock_status_pdf.py --only-zero     # اللي خلص بس

بيقرأ `data/stock_now.json` (آخر قراءة) + `data/stock_daily.jsonl` (تاريخ اليوم اللي خلص فيه).
بيطلع: reports/stock-status-<at>.pdf
"""
from __future__ import annotations

import argparse
import collections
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
AMBER = (176, 108, 12)
SOFT = (244, 246, 250)
LABEL = {'safqa': 'Safqa', 'vendoor': 'Vendoor', 'timehand': 'Time Hand',
         'angazny': 'Angazny', 'shopmart': 'Shopmart', 'm5zoon': 'M5zoon',
         'mnfean': 'Mnfean'}
ORDER = ['safqa', 'vendoor', 'timehand', 'angazny', 'shopmart', 'm5zoon', 'mnfean']
KIND_AR = {'in': 'متاح', 'low': 'قرب يخلص', 'zero': 'خلص', 'open': 'مفتوح'}


def clean(t):
    return ''.join(ch for ch in str(t) if ord(ch) <= 0x2100).strip()


class Doc(FPDF):
    def __init__(self):
        super().__init__(orientation='L', unit='mm', format='A4')
        self.set_auto_page_break(False)
        self.set_margins(8, 8, 8)
        self.add_font('Amiri', '', ensure_font())
        self.set_text_shaping(False)

    def cell_rtl(self, x, y, w, h, text, size=7.4, align='C', color=(0, 0, 0),
                 fill=None, border=True):
        self.set_font('Amiri', size=size)
        self.set_text_color(*color)
        if fill:
            self.set_fill_color(*fill)
        self.set_xy(x, y)
        self.cell(w, h, visual(text), border=1 if border else 0, align=align,
                  fill=bool(fill), new_x='RIGHT', new_y='TOP')

    def fit(self, text, width, size):
        self.set_font('Amiri', size=size)
        text = clean(text)
        if self.get_string_width(visual(text)) <= width:
            return text
        while text and self.get_string_width(visual(text + '…')) > width:
            text = text[:-1]
        return text + '…'

    def footer(self):
        self.set_y(-8)
        self.set_font('Amiri', size=7)
        self.set_text_color(*GREY)
        self.cell(0, 4, visual(f'صفحة {self.page_no()} — تقرير ستوك المنتجات'), align='C')


def money(v):
    if not isinstance(v, (int, float)):
        return '—'
    return f'{v:,.0f}' if abs(v - round(v)) < 0.01 else f'{v:,.2f}'


def prev_reading():
    """{key: (يوم القراءة السابقة، كميتها)} — القراءة اللي قبل آخر قراءة في السجل."""
    series = collections.defaultdict(dict)
    path = os.path.join(DATA, 'stock_daily.jsonl')
    if not os.path.isfile(path):
        return {}
    with open(path, encoding='utf-8') as fh:
        for line in fh:
            try:
                r = json.loads(line)
            except Exception:
                continue
            if r.get('q') is None:
                continue
            series[f"{r.get('p')}#{r.get('id')}"][r['d']] = int(r['q'])
    out = {}
    for key, pts in series.items():
        qs = sorted(pts.items())
        if len(qs) >= 2:
            out[key] = qs[-2]
        elif qs:
            # قراءة واحدة بس: لو المنتج خلص دلوقتي، القراءة الوحيدة هي آخر كمية قبل كده
            out[key] = qs[-1]
    return out


def table(pdf, rows, title, days_note=''):
    W, H = pdf.w, pdf.h
    m = 8
    cols = [('#', 7), ('المنتج', 108), ('المنصة', 20), ('السعر', 18),
            ('الكمية دلوقتي', 26), ('الحالة', 22), ('آخر كمية قبل كده', 28),
            ('اليوم', 20)]
    row_h = 4.7

    def head(title_text, y=0):
        pdf.set_fill_color(*NAVY)
        pdf.rect(0, 0, W, 12, 'F')
        pdf.set_text_color(255, 255, 255)
        pdf.set_font('Amiri', size=11)
        pdf.set_xy(0, 2.5)
        pdf.cell(W, 7, visual(title_text), align='C')

    def cols_head(y):
        x = W - m
        for text, w in cols:
            x -= w
            pdf.cell_rtl(x, y, w, 5.8, text, size=7.4, color=(255, 255, 255), fill=NAVY)
        return y + 5.8

    pdf.add_page()
    head(title)
    y = cols_head(14)
    for i, r in enumerate(rows, 1):
        if y + row_h > H - 10:
            pdf.add_page()
            head(f'{title} — تابع ({i})')
            y = cols_head(14)
        fill = SOFT if i % 2 == 0 else None
        kind = r['kind']
        kcolor = RED if kind == 'zero' else (AMBER if kind == 'low' else
                                             (GREY if kind == 'open' else GREEN))
        vals = [(str(i), NAVY, 'C'),
                (pdf.fit(r['name'] or r['id'], 106, 7), NAVY, 'R'),
                (LABEL.get(r['plat'], r['plat']), GREY, 'C'),
                (money(r.get('price')), GREEN, 'C'),
                (f"{r['qty']:,}" if r['qty'] is not None else '—', kcolor, 'C'),
                (KIND_AR.get(kind, kind), kcolor, 'C'),
                (f"{r.get('last_qty'):,}" if r.get('last_qty') else '—', NAVY, 'C'),
                (r.get('last_day') or '—', NAVY, 'C')]
        x = W - m
        for (text, color, al), (_t, w) in zip(vals, cols):
            x -= w
            pdf.cell_rtl(x, y, w, row_h, text, size=7.2, align=al, color=color, fill=fill)
        y += row_h


def cover(pdf, at, rows, hist):
    W, H = pdf.w, pdf.h
    m = 8
    pdf.add_page()
    pdf.set_fill_color(*NAVY)
    pdf.rect(0, 0, W, 30, 'F')
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', size=20)
    pdf.set_xy(0, 7)
    pdf.cell(W, 10, visual('حالة المخزون دلوقتي — كل المنتجات'), align='C')
    pdf.set_font('Amiri', size=10)
    pdf.set_xy(0, 19)
    pdf.cell(W, 6, visual(f'آخر قراءة {str(at)[:16].replace("T", " ")} UTC'), align='C')

    head = ['المنصة', 'المنتجات', 'متاح', 'قرب يخلص', 'خلص', 'مفتوح (بدون كمية)',
            'إجمالي القطع', 'قيمة المخزون ج.م']
    widths = [26, 24, 22, 26, 20, 42, 34, 40]
    y = 38
    x = W - m
    for text, w in zip(head, widths):
        x -= w
        pdf.cell_rtl(x, y, w, 7.2, text, size=8.4, color=(255, 255, 255), fill=NAVY)
    y += 7.2
    per = collections.defaultdict(lambda: collections.Counter())
    for r in rows:
        p = per[r['plat']]
        p['n'] += 1
        p[r['kind']] += 1
        if r['qty']:
            p['units'] += r['qty']
            if isinstance(r.get('price'), (int, float)):
                p['value'] += r['qty'] * r['price']
    tot = collections.Counter()
    for i, plat in enumerate([p for p in ORDER if p in per]):
        p = per[plat]
        vals = [(LABEL[plat], NAVY), (str(p['n']), NAVY), (str(p['in']), GREEN),
                (str(p['low']), AMBER), (str(p['zero']), RED), (str(p['open']), GREY),
                (f"{p['units']:,}", NAVY), (money(p['value']), NAVY)]
        x = W - m
        for (text, color), w in zip(vals, widths):
            x -= w
            pdf.cell_rtl(x, y, w, 6.8, text, size=8, align='C', color=color,
                         fill=SOFT if i % 2 == 0 else None)
        y += 6.8
        tot.update(p)
    vals = [('الإجمالي', NAVY), (str(tot['n']), NAVY), (str(tot['in']), GREEN),
            (str(tot['low']), AMBER), (str(tot['zero']), RED), (str(tot['open']), GREY),
            (f"{tot['units']:,}", NAVY), (money(tot['value']), NAVY)]
    x = W - m
    for (text, color), w in zip(vals, widths):
        x -= w
        pdf.cell_rtl(x, y, w, 7.2, text, size=8.4, align='C', color=(255, 255, 255),
                     fill=(70, 84, 116))

    zero = [r for r in rows if r['kind'] == 'zero']
    low = [r for r in rows if r['kind'] == 'low']
    y += 14
    pdf.set_text_color(*NAVY)
    pdf.set_font('Amiri', size=11)
    pdf.set_xy(m, y)
    pdf.cell(W - 2 * m, 6,
             visual(f'خلصوا فعليًا: {len(zero)} منتج   ·   قربوا يخلصوا (5 قطع أو أقل): {len(low)} منتج   ·   '
                    f'مفتوح بدون كمية رقمية: {tot["open"]} منتج'), align='R')
    pdf.set_text_color(*GREY)
    pdf.set_font('Amiri', size=8.6)
    pdf.set_xy(m, y + 9)
    pdf.multi_cell(W - 2 * m, 5,
                   visual('«خلص» = الكمية وصلت صفر في آخر قراءة. «مفتوح» = المنصة بترجّع 999999 '
                          '(مخزون غير محدود) فمفيش كمية نقدر نحسبها — زي كل M5zoon و Mnfean. '
                          'عمود «آخر كمية قبل كده» بيوريك آخر رقم حقيقي كان للمنتج واليوم اللي كان فيه.'),
                   align='R')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only-zero', action='store_true')
    args = ap.parse_args()

    now = json.load(open(os.path.join(DATA, 'stock_now.json'), encoding='utf-8'))
    at = now.get('at')
    hist = prev_reading()
    skip = excluded_keys()
    rows = []
    for r in now.get('rows') or []:
        plat = r.get('plat')
        if plat not in LABEL:
            continue
        key = f"{plat}#{r.get('id')}"
        if key in skip:
            continue
        qty = r.get('qty')
        item = {'plat': plat, 'id': str(r.get('id')), 'name': str(r.get('name') or ''),
                'price': r.get('price'), 'qty': qty, 'kind': str(r.get('kind') or 'open')}
        h = hist.get(key)
        if h:
            item['last_day'], item['last_qty'] = h
        rows.append(item)

    pdf = Doc()
    cover(pdf, at, rows, hist)

    zero = [r for r in rows if r['kind'] == 'zero']
    zero.sort(key=lambda r: (-(r.get('last_qty') or 0), r['name']))
    if zero:
        table(pdf, zero, f'المنتجات اللي خلصت ({len(zero)})')

    if not args.only_zero:
        low = [r for r in rows if r['kind'] == 'low']
        low.sort(key=lambda r: (r['qty'] if r['qty'] is not None else 9e9, r['name']))
        if low:
            table(pdf, low, f'المنتجات اللي قربت تخلص — 5 قطع أو أقل ({len(low)})')

        avail = [r for r in rows if r['kind'] == 'in']
        for plat in ORDER:
            chunk = [r for r in avail if r['plat'] == plat]
            if not chunk:
                continue
            chunk.sort(key=lambda r: (-(r['qty'] or 0), r['name']))
            table(pdf, chunk, f'{LABEL[plat]} — المنتجات المتاحة ({len(chunk)})')

    stamp = str(at or '')[:10]
    out = os.path.join(REPORTS, f'stock-status-{stamp}.pdf')
    pdf.output(out)
    print('📄', out)
    print(f"منتجات: {len(rows)} · خلص: {len(zero)} · قرب يخلص: "
          f"{sum(1 for r in rows if r['kind'] == 'low')} · "
          f"متاح: {sum(1 for r in rows if r['kind'] == 'in')} · "
          f"مفتوح: {sum(1 for r in rows if r['kind'] == 'open')}")


if __name__ == '__main__':
    main()
