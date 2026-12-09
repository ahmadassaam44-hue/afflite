#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""PDF «يوم بيوم»: كل يوم لوحده — الصورة والاسم والسعر والكمية اللي اتسحبت والمتاح،
وكمان إجمالي كل منصة (اتصرف / رجع للمخزون / قيمة المبيعات / الربح التقديري).

    python tools/stock_days_pdf.py                      # كل الأيام في الملف
    python tools/stock_days_pdf.py --days 2026-12-09    # يوم واحد

بيقرأ `reports/stock-flow-images.json` (اللي بيعمله `tools/stock_flow_images.py` جوه Actions).
بيطلع: reports/stock-days-<first>_<last>.pdf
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
AMBER = (176, 108, 12)
SOFT = (244, 246, 250)
LABEL = {'safqa': 'Safqa', 'vendoor': 'Vendoor', 'timehand': 'Time Hand',
         'angazny': 'Angazny', 'shopmart': 'Shopmart', 'm5zoon': 'M5zoon',
         'mnfean': 'Mnfean'}
ORDER = ['safqa', 'vendoor', 'timehand', 'angazny', 'shopmart']
CARDS_PER_PLATFORM = 6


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
    v = round(v)
    if abs(v) >= 1000000:
        return f'{v / 1000000:,.2f}M'
    if abs(v) >= 10000:
        return f'{v / 1000:,.1f}K'
    return f'{v:,}'


def day_moves(products, day, prev_days):
    """حركة يوم واحد: {key: sold/restock} بمقارنة اليوم بالقراءة اللي قبله."""
    out = []
    for p in products:
        q = p['days'].get(day)
        if q is None:
            continue
        prev = None
        for d in reversed(prev_days):
            if d in p['days']:
                prev = p['days'][d]
                break
        if prev is None:
            continue
        sold = max(prev - q, 0)
        restock = max(q - prev, 0)
        if not sold and not restock:
            continue
        susp = sold >= 100 and prev and sold >= 0.7 * prev
        out.append({'p': p, 'qty': q, 'prev': prev, 'sold': sold, 'restock': restock,
                    'susp': susp})
    return out


def banner(pdf, title, sub=''):
    W = pdf.w
    pdf.set_fill_color(*NAVY)
    pdf.rect(0, 0, W, 14 if sub else 12, 'F')
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', size=13)
    pdf.set_xy(0, 2.2)
    pdf.cell(W, 8, visual(title), align='C')
    if sub:
        pdf.set_font('Amiri', size=7.6)
        pdf.set_xy(0, 9.2)
        pdf.cell(W, 4, visual(sub), align='C')


def summary(pdf, day, moves):
    """جدول إجمالي اليوم لكل منصة + الإجمالي."""
    W = pdf.w
    m = 8
    per = collections.defaultdict(collections.Counter)
    for mv in moves:
        p = mv['p']
        row = per[p['plat']]
        row['n_sold'] += 1 if mv['sold'] else 0
        row['n_res'] += 1 if mv['restock'] else 0
        row['sold'] += mv['sold']
        row['res'] += mv['restock']
        if isinstance(p.get('price'), (int, float)):
            row['value'] += mv['sold'] * p['price']
        if isinstance(p.get('commission'), (int, float)):
            row['profit'] += mv['sold'] * p['commission']
    head = ['المنصة', 'منتجات اتصرف منها', 'قطع اتصرفت', 'قطع رجعت للمخزون',
            'قيمة المبيعات ج.م', 'الربح التقديري ج.م']
    widths = [26, 40, 32, 40, 44, 44]
    y = 24
    x = W - m
    for text, w in zip(head, widths):
        x -= w
        pdf.cell_rtl(x, y, w, 6.8, text, size=8.2, color=(255, 255, 255), fill=NAVY)
    y += 6.8
    tot = collections.Counter()
    i = 0
    for plat in ORDER:
        if plat not in per:
            continue
        row = per[plat]
        vals = [(LABEL[plat], NAVY), (str(row['n_sold']), NAVY), (f"{row['sold']:,}", RED),
                (f"+{row['res']:,}", GREEN), (money(row['value']), NAVY),
                (money(row['profit']), GREEN)]
        x = W - m
        for (text, color), w in zip(vals, widths):
            x -= w
            pdf.cell_rtl(x, y, w, 6.4, text, size=8, align='C', color=color,
                         fill=SOFT if i % 2 == 0 else None)
        y += 6.4
        tot.update(row)
        i += 1
    vals = [('الإجمالي', NAVY), (str(tot['n_sold']), NAVY), (f"{tot['sold']:,}", RED),
            (f"+{tot['res']:,}", GREEN), (money(tot['value']), NAVY),
            (money(tot['profit']), GREEN)]
    x = W - m
    for (text, color), w in zip(vals, widths):
        x -= w
        pdf.cell_rtl(x, y, w, 6.8, text, size=8.2, align='C', color=(255, 255, 255),
                     fill=(70, 84, 116))
    susp = [mv for mv in moves if mv.get('susp')]
    s_units = sum(mv['sold'] for mv in susp)
    if susp:
        pdf.set_text_color(*AMBER)
        pdf.set_font('Amiri', size=7.6)
        pdf.set_xy(m, y + 8)
        pdf.multi_cell(W - 2 * m, 4.2,
                       visual(f'تنبيه: {len(susp)} منتج نزلوا 70% أو أكتر في يوم واحد '
                              f'(إجمالي {s_units:,} قطعة) — دي غالبًا تحويل/تصفير مخزن عند المنصة '
                              f'مش مبيعات حقيقية، ومعلّمين بـ * في الجدول. الصافي بعد استبعادهم: '
                              f'{tot["sold"] - s_units:,} قطعة.'), align='R')
    return tot


def cards(pdf, day, moves, start_y):
    """كروت أعلى المنتجات حركة في اليوم (بالصورة)."""
    W, H = pdf.w, pdf.h
    m = 8
    gap = 3
    cols = 4
    card_w = (W - 2 * m - gap * (cols - 1)) / cols
    img_h = 22
    card_h = img_h + 17
    y = start_y
    x = m + (W - 2 * m) - card_w  # نبدأ من اليمين
    pdf.set_text_color(*NAVY)
    pdf.set_font('Amiri', size=9.6)
    pdf.set_xy(m, y - 6)
    pdf.cell(W - 2 * m, 5, visual('أعلى المنتجات حركة في اليوم (بالصورة)'), align='R')

    for i, mv in enumerate(moves, 1):
        p = mv['p']
        if (i - 1) % cols == 0 and i > 1:
            x = m + (W - 2 * m) - card_w
            y += card_h + gap
        if (i - 1) % cols == 0 and y + card_h > H - 10:
            pdf.add_page()
            banner(pdf, f'{day} — أعلى المنتجات حركة (تابع)')
            y = 20
            x = m + (W - 2 * m) - card_w
        pdf.set_draw_color(220, 224, 232)
        pdf.rect(x, y, card_w, card_h, 'D')
        img = os.path.join(REPORTS, p['image']) if p.get('image') else ''
        if img and os.path.isfile(img):
            pdf.image(img, x=x + (card_w - img_h) / 2, y=y + 1.2, w=img_h, h=img_h)
        else:
            pdf.set_fill_color(*SOFT)
            pdf.rect(x + (card_w - img_h) / 2, y + 1.2, img_h, img_h, 'F')
            pdf.set_text_color(*GREY)
            pdf.set_font('Amiri', size=6.2)
            pdf.set_xy(x + (card_w - img_h) / 2, y + 10)
            pdf.cell(img_h, 3.6, visual('لا صورة'), align='C')
        # الاسم
        pdf.set_text_color(*NAVY)
        pdf.set_font('Amiri', size=6.4)
        name = pdf.fit(p['name'] or p['id'], card_w - 3, 6.4)
        pdf.set_xy(x + 1.2, y + img_h + 1.6)
        pdf.cell(card_w - 2.4, 3.2, visual(name), align='C')
        # السعر
        pdf.set_text_color(*GREEN)
        pdf.set_font('Amiri', size=6.6)
        pdf.set_xy(x + 1.2, y + img_h + 5)
        comm = p.get('commission') or 0
        label = (f'{money(p.get("price"))} ج.م · عمولة {money(comm)}'
                 if comm else f'{money(p.get("price"))} ج.م')
        pdf.cell(card_w - 2.4, 3.2, visual(label), align='C')
        # اتصرف / متاح
        pdf.set_text_color(*RED)
        pdf.set_font('Amiri', size=6.4)
        pdf.set_xy(x + 1.2, y + img_h + 9)
        pdf.cell(card_w / 2, 3.2, visual(f'اتسحب {mv["sold"]}'), align='R')
        pdf.set_text_color(*GREY)
        pdf.set_xy(x + card_w / 2, y + img_h + 9)
        pdf.cell(card_w / 2 - 1.2, 3.2, visual(f'متاح {mv["qty"]:,}'), align='L')
        if mv['restock']:
            pdf.set_text_color(*GREEN)
            pdf.set_xy(x + 1.2, y + img_h + 12.6)
            pdf.cell(card_w - 2.4, 3, visual(f'رجع للمخزون +{mv["restock"]:,}'), align='C')
        pdf.set_text_color(*NAVY)
        x -= card_w + gap
    return y + card_h + 6


def table(pdf, day, moves, start_y):
    """جدول كل المنتجات اللي اتحركت في اليوم."""
    W, H = pdf.w, pdf.h
    m = 8
    cols = [('#', 7), ('المنتج', 92), ('المنصة', 19), ('السعر', 16), ('العمولة', 16),
            ('قبل', 16), ('اتسحب', 16), ('رجع', 16), ('متاح', 16),
            ('قيمة', 20), ('ربح', 18)]
    row_h = 4.6
    y = start_y
    pdf.set_text_color(*NAVY)
    pdf.set_font('Amiri', size=9.6)
    pdf.set_xy(m, y - 6)
    pdf.cell(W - 2 * m, 5, visual(f'كل المنتجات اللي اتحركت في {day} ({len(moves)})'), align='R')

    def head(y):
        x = W - m
        for text, w in cols:
            x -= w
            pdf.cell_rtl(x, y, w, 5.6, text, size=7.2, color=(255, 255, 255), fill=NAVY)
        return y + 5.6

    y = head(y)
    for i, mv in enumerate(moves, 1):
        if y + row_h > H - 9:
            pdf.add_page()
            banner(pdf, f'{day} — تفاصيل المنتجات (تابع من {i})')
            y = head(17)
        p = mv['p']
        value = mv['sold'] * p['price'] if isinstance(p.get('price'), (int, float)) else None
        profit = mv['sold'] * p['commission'] if isinstance(p.get('commission'), (int, float)) else None
        vals = [(str(i), NAVY, 'C'),
                (pdf.fit(p['name'] or p['id'], 90, 6.8), NAVY, 'R'),
                (LABEL.get(p['plat'], p['plat']), GREY, 'C'),
                (money(p.get('price')), GREEN, 'C'),
                (money(p.get('commission')), GREEN, 'C'),
                (f"{mv['prev']:,}", NAVY, 'C'),
                ((str(mv['sold']) + (' *' if mv.get('susp') else '')) if mv['sold'] else '—',
                 RED if mv['sold'] else GREY, 'C'),
                (f"+{mv['restock']:,}" if mv['restock'] else '—',
                 GREEN if mv['restock'] else GREY, 'C'),
                (f"{mv['qty']:,}", NAVY, 'C'),
                (money(value), NAVY, 'C'),
                (money(profit), GREEN, 'C')]
        x = W - m
        for (text, color, al), (_t, w) in zip(vals, cols):
            x -= w
            pdf.cell_rtl(x, y, w, row_h, text, size=6.9, align=al, color=color,
                         fill=SOFT if i % 2 == 0 else None)
        y += row_h
    return y


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--days', nargs='*', help='أيام محددة YYYY-MM-DD')
    args = ap.parse_args()

    src = os.path.join(REPORTS, 'stock-flow-images.json')
    if not os.path.isfile(src):
        print('مفيش ملف:', src, '— شغّل tools/stock_flow_images.py في Actions الأول.')
        return
    data = json.load(open(src, encoding='utf-8'))
    all_days = data['days']
    products = data['products']
    days = args.days or all_days

    pdf = Doc()
    # غلاف
    pdf.add_page()
    W = pdf.w
    pdf.set_fill_color(*NAVY)
    pdf.rect(0, 0, W, 34, 'F')
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', size=20)
    pdf.set_xy(0, 8)
    pdf.cell(W, 10, visual('تقرير يوم بيوم — اللي اتسحب واللي رجع للمخزون والأرباح'), align='C')
    pdf.set_font('Amiri', size=10)
    pdf.set_xy(0, 21)
    pdf.cell(W, 6, visual(f'الأيام: {" · ".join(d[5:] for d in days)}'), align='C')
    pdf.set_font('Amiri', size=8.2)
    pdf.set_xy(0, 27)
    pdf.cell(W, 5, visual(f'آخر تحديث {str(data.get("at"))[:16].replace("T", " ")} UTC'), align='C')

    pdf.set_text_color(*NAVY)
    pdf.set_font('Amiri', size=9.4)
    pdf.set_xy(10, 42)
    pdf.multi_cell(W - 20, 5,
                   visual('كل يوم لوحده: أول صفحة إجمالي المنصات (قطع اتسحبت · قطع رجعت للمخزون · '
                          'قيمة المبيعات · الربح التقديري = عمولة القطعة × الكمية المسحوبة)، وبعدها '
                          'كروت أعلى المنتجات حركة بالصورة، وبعدها جدول بكل المنتجات اللي اتحركت '
                          'في اليوم بالسعر والعمولة والكمية قبل وبعد. المنتجات اللي ملهاش صورة عندنا '
                          'بتظهر «لا صورة».'), align='R')

    for day in days:
        prev_days = [d for d in all_days if d < day]
        moves = day_moves(products, day, prev_days)
        if not moves:
            continue
        moves.sort(key=lambda m: (-m['sold'], -m['restock']))
        pdf.add_page()
        banner(pdf, f'يوم {day}', 'الكمية «قبل» = آخر قراءة سابقة · «اتسحب» = الفرق اللي نزل · '
                                  '«رجع» = الفرق اللي زاد')
        tot = summary(pdf, day, moves)
        top = [m for m in moves if m['sold'] > 0][:CARDS_PER_PLATFORM * len(ORDER)]
        y = cards(pdf, day, top, 84)
        table(pdf, day, moves, max(y, 60))
        print(f'{day}: {len(moves)} منتج · اتسحب {tot["sold"]:,} · رجع {tot["res"]:,} · '
              f'قيمة {tot["value"]:,.0f} · ربح {tot["profit"]:,.0f}')

    out = os.path.join(REPORTS, f'stock-days-{days[0]}_{days[-1]}.pdf')
    pdf.output(out)
    print('📄', out)


if __name__ == '__main__':
    main()
