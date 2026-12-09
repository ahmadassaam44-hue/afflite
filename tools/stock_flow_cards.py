#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""نفس تقرير الحركة التفصيلية بس بالصور: كل منتج بكارت فيه الصورة والاسم والسعر
والكمية في كل يوم + اتصرف + رجع للمخزون + المتاح.

    python tools/stock_flow_cards.py                       # كل الأيام في JSON
    python tools/stock_flow_cards.py --days 2026-12-06 2026-12-09

بيقرأ `reports/stock-flow-images.json` (منتجاته مستبعد منها المشكوك فيهم).
بيطلع: reports/stock-flow-cards-<first>_<last>.pdf
"""
from __future__ import annotations

import argparse
import collections
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPORTS = os.path.join(ROOT, 'reports')
sys.path.insert(0, os.path.join(ROOT, 'tools'))

from fpdf import FPDF  # noqa: E402
from stock_pdf import ensure_font, visual  # noqa: E402

NAVY = (31, 42, 68)
GREY = (120, 126, 136)
GREEN = (22, 110, 60)
RED = (150, 30, 30)
SOFT = (244, 246, 250)
LABEL = {'safqa': 'Safqa', 'vendoor': 'Vendoor', 'timehand': 'Time Hand',
         'angazny': 'Angazny', 'shopmart': 'Shopmart', 'm5zoon': 'M5zoon',
         'mnfean': 'Mnfean'}
ORDER = ['safqa', 'vendoor', 'timehand', 'angazny', 'shopmart']
COLS, ROWS = 5, 4


def clean(t):
    return ''.join(ch for ch in str(t) if ord(ch) <= 0x2100).strip()


class Doc(FPDF):
    def __init__(self):
        super().__init__(orientation='L', unit='mm', format='A4')
        self.set_auto_page_break(False)
        self.set_margins(7, 7, 7)
        self.add_font('Amiri', '', ensure_font())
        self.set_text_shaping(False)

    def fit(self, text, width, size):
        self.set_font('Amiri', size=size)
        text = clean(text)
        if self.get_string_width(visual(text)) <= width:
            return text
        while text and self.get_string_width(visual(text + '…')) > width:
            text = text[:-1]
        return text + '…'

    def footer(self):
        self.set_y(-7)
        self.set_font('Amiri', size=6.4)
        self.set_text_color(*GREY)
        self.cell(0, 4, visual(f'صفحة {self.page_no()}'), align='C')


def money(v):
    if not isinstance(v, (int, float)):
        return '—'
    v = float(v)
    return f'{int(v):,}' if v == int(v) else f'{v:,.2f}'


def banner(pdf, title, sub=''):
    W = pdf.w
    pdf.set_fill_color(*NAVY)
    pdf.rect(0, 0, W, 13 if sub else 11, 'F')
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', size=11.5)
    pdf.set_xy(0, 1.8)
    pdf.cell(W, 6, visual(title), align='C')
    if sub:
        pdf.set_font('Amiri', size=7)
        pdf.set_xy(0, 8)
        pdf.cell(W, 4, visual(sub), align='C')


def build(days_filter):
    data = json.load(open(os.path.join(REPORTS, 'stock-flow-images.json'), encoding='utf-8'))
    days = [d for d in data['days'] if not days_filter or d in days_filter]
    rows, day_sold, day_res = [], collections.Counter(), collections.Counter()
    for p in data['products']:
        sold, res = 0, 0
        for i, day in enumerate(days):
            q = p['days'].get(day)
            if q is None:
                continue
            prev = None
            for x in reversed(days[:i]):
                if x in p['days']:
                    prev = p['days'][x]
                    break
            if prev is None:
                continue
            if q < prev:
                sold += prev - q
                day_sold[day] += prev - q
            elif q > prev:
                res += q - prev
                day_res[day] += q - prev
        if not sold and not res:
            continue
        last = None
        for x in reversed(days):
            if x in p['days']:
                last = p['days'][x]
                break
        rows.append({'p': p, 'sold': sold, 'res': res, 'avail': last})
    rows.sort(key=lambda r: -r['sold'])
    return days, rows, day_sold, day_res


def cover(pdf, days, rows, day_sold, day_res):
    banner(pdf, 'الحركة التفصيلية بالصور: إيه اللي اتصرف وإيه اللي رجع للمخزون',
           f'من {days[0]} لـ {days[-1]} · أيام القراءة: {" · ".join(d[8:] for d in days)}')
    W = pdf.w
    m = 7
    y = 20
    pdf.set_text_color(*NAVY)
    pdf.set_font('Amiri', size=9)
    pdf.set_xy(m, y)
    pdf.cell(W - 2 * m, 5, visual('إجمالي كل منصة'), align='R')
    y += 6
    head = ['المنصة', 'منتجات اتصرف منها', 'قطع اتصرفت', 'منتجات رجع لها مخزون',
            'قطع رجعت للمخزون', 'المتاح (مجموع)']
    widths = [34, 40, 34, 40, 38, 44]
    tot_w = sum(widths)
    x0 = m + (W - 2 * m) - tot_w

    def head_row(y):
        x = x0
        for i, h in enumerate(head):
            pdf.set_fill_color(*NAVY)
            pdf.set_text_color(255, 255, 255)
            pdf.set_font('Amiri', size=7.6)
            pdf.set_xy(x, y)
            pdf.cell(widths[i], 6.2, visual(h), border=1, align='C', fill=True)
            x += widths[i]
        return y + 6.2

    y = head_row(y)
    agg = collections.defaultdict(lambda: [0, 0, 0, 0, 0])
    for r in rows:
        a = agg[r['p']['plat']]
        a[0] += 1 if r['sold'] else 0
        a[1] += r['sold']
        a[2] += 1 if r['res'] else 0
        a[3] += r['res']
        a[4] += r['avail'] or 0
    grand = [0, 0, 0, 0, 0]
    for code in ORDER:
        if code not in agg:
            continue
        vals = [LABEL.get(code, code)] + [f"{v:,}" for v in agg[code]]
        for i, v in enumerate(agg[code]):
            grand[i] += v
        x = x0
        for i, v in enumerate(vals):
            pdf.set_fill_color(*SOFT)
            pdf.set_text_color(*(RED if i == 2 else (0, 0, 0)))
            pdf.set_font('Amiri', size=7.6)
            pdf.set_xy(x, y)
            pdf.cell(widths[i], 5.8, visual(v), border=1, align='C', fill=True)
            x += widths[i]
        y += 5.8
    x = x0
    for i, v in enumerate(['الإجمالي'] + [f"{g:,}" for g in grand]):
        pdf.set_fill_color(*NAVY)
        pdf.set_text_color(255, 255, 255)
        pdf.set_font('Amiri', size=7.6)
        pdf.set_xy(x, y)
        pdf.cell(widths[i], 6.2, visual(v), border=1, align='C', fill=True)
        x += widths[i]
    y += 12

    pdf.set_text_color(*NAVY)
    pdf.set_font('Amiri', size=9)
    pdf.set_xy(m, y)
    pdf.cell(W - 2 * m, 5, visual('حركة كل يوم على حدة'), align='R')
    y += 6
    dwidths = [34] + [24] * (len(days) - 1) + [30]
    dx0 = m + (W - 2 * m) - sum(dwidths)
    heads = ['البند'] + [f'يوم {d[8:]}' for d in days[1:]] + ['الإجمالي']
    x = dx0
    for i, h in enumerate(heads):
        pdf.set_fill_color(*NAVY)
        pdf.set_text_color(255, 255, 255)
        pdf.set_font('Amiri', size=7.4)
        pdf.set_xy(x, y)
        pdf.cell(dwidths[i], 6.2, visual(h), border=1, align='C', fill=True)
        x += dwidths[i]
    y += 6.2
    for label, cnt, color in (('اتصرف', day_sold, RED), ('رجع للمخزون', day_res, GREEN)):
        vals = [label] + [f"{cnt.get(d, 0):,}" for d in days[1:]] + [f"{sum(cnt.values()):,}"]
        x = dx0
        for i, text in enumerate(vals):
            pdf.set_fill_color(*SOFT)
            pdf.set_text_color(*(color if i else NAVY))
            pdf.set_font('Amiri', size=7.8)
            pdf.set_xy(x, y)
            pdf.cell(dwidths[i], 6.2, visual(text), border=1, align='C', fill=True)
            x += dwidths[i]
        y += 6.2

    lines = [
        'الطريقة: كل قراءة يومية بتتقارن باللي قبلها — الكمية اللي نزلت = اتصرف، واللي زادت = رجع للمخزون.',
        'يوم 5 ديسمبر هو خط الأساس، فأول يوم بيتحسب هو 6. الكروت مرتّبة من الأكثر اتصرفًا للأقل.',
        '26 منتج مشكوك إنهم تصفية/تحويل مخزن مستبعدين تمامًا (data/stock_excluded.json).',
        'آخر قراءة 2026-12-09 الساعة 13:15 UTC — يعني يوم 9 ناقص.',
    ]
    pdf.set_text_color(*GREY)
    pdf.set_font('Amiri', size=8)
    for line in lines:
        pdf.set_xy(m, y)
        pdf.cell(W - 2 * m, 5.4, visual(line), align='R')
        y += 5.4


def cards(pdf, rows, days, title):
    W, H = pdf.w, pdf.h
    m, gap = 7, 2.6
    card_w = (W - 2 * m - gap * (COLS - 1)) / COLS
    img_h = 21
    card_h = img_h + 19.5
    banner(pdf, title)
    y0 = 15
    for i, r in enumerate(rows):
        col = i % COLS
        row = (i % (COLS * ROWS)) // COLS
        if i and col == 0 and row == 0:
            pdf.add_page()
            banner(pdf, title + ' (تابع)')
        x = m + (W - 2 * m) - card_w - col * (card_w + gap)
        cy = y0 + row * (card_h + gap)
        p = r['p']
        pdf.set_draw_color(222, 226, 234)
        pdf.rect(x, cy, card_w, card_h, 'D')
        img = os.path.join(REPORTS, p['image']) if p.get('image') else ''
        if img and os.path.isfile(img):
            pdf.image(img, x=x + (card_w - img_h) / 2, y=cy + 1, w=img_h, h=img_h)
        else:
            pdf.set_fill_color(*SOFT)
            pdf.rect(x + (card_w - img_h) / 2, cy + 1, img_h, img_h, 'F')
            pdf.set_text_color(*GREY)
            pdf.set_font('Amiri', size=5.8)
            pdf.set_xy(x + (card_w - img_h) / 2, cy + 10)
            pdf.cell(img_h, 3, visual('لا صورة'), align='C')
        pdf.set_text_color(*GREY)
        pdf.set_font('Amiri', size=5.4)
        pdf.set_xy(x + 1, cy + img_h + 1)
        pdf.cell(card_w - 2, 2.6, visual(LABEL.get(p['plat'], p['plat'])), align='C')
        pdf.set_text_color(*NAVY)
        name = pdf.fit(p['name'] or p['id'], card_w - 2.4, 6)
        pdf.set_font('Amiri', size=6)
        pdf.set_xy(x + 1.2, cy + img_h + 3.6)
        pdf.cell(card_w - 2.4, 3, visual(name), align='C')
        pdf.set_text_color(*RED)
        pdf.set_font('Amiri', size=7)
        pdf.set_xy(x + 1.2, cy + img_h + 6.8)
        pdf.cell(card_w / 2, 3.2, visual(f'اتصرف {r["sold"]:,}'), align='R')
        pdf.set_text_color(*GREEN)
        pdf.set_font('Amiri', size=6)
        pdf.set_xy(x + card_w / 2, cy + img_h + 7.2)
        pdf.cell(card_w / 2 - 1.2, 3, visual(f'رجع +{r["res"]:,}' if r['res'] else ''), align='L')
        pdf.set_text_color(*GREY)
        pdf.set_font('Amiri', size=5.6)
        mini = ' · '.join(f"{d[8:]}:{r['p']['days'][d]:,}"
                          for d in days if d in r['p']['days'])
        pdf.set_xy(x + 1.2, cy + img_h + 10.4)
        pdf.cell(card_w - 2.4, 3, visual(pdf.fit(mini, card_w - 2.4, 5.6)), align='C')
        pdf.set_text_color(*NAVY)
        pdf.set_font('Amiri', size=6)
        pdf.set_xy(x + 1.2, cy + img_h + 13.6)
        price = money(p.get('price'))
        pdf.cell(card_w / 2, 3, visual(f'{price} ج.م'), align='R')
        pdf.set_text_color(*GREY)
        pdf.set_xy(x + card_w / 2, cy + img_h + 13.6)
        pdf.cell(card_w / 2 - 1.2, 3,
                 visual(f"متاح {r['avail']:,}" if r['avail'] is not None else '—'), align='L')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--days', nargs='*')
    args = ap.parse_args()
    days, rows, day_sold, day_res = build(args.days)
    pdf = Doc()
    pdf.add_page()
    cover(pdf, days, rows, day_sold, day_res)
    pdf.add_page()
    cards(pdf, rows, days, 'الحركة التفصيلية بالصور — من الأكثر اتصرفًا للأقل')
    out = os.path.join(REPORTS, f'stock-flow-cards-{days[0]}_{days[-1]}.pdf')
    pdf.output(out)
    print(f'📄 {out}')
    print(f'منتجات: {len(rows):,} · اتصرف: {sum(r["sold"] for r in rows):,} · '
          f'رجع: {sum(r["res"] for r in rows):,} · صفحات: {pdf.page_no()}')


if __name__ == '__main__':
    main()
