#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""PDF «باع في أنهي يوم»: لكل منتج، مبيعاته في كل يوم لوحده (5 · 6 · 7 · 8 · 9).

    python tools/sell_days_pdf.py
    python tools/sell_days_pdf.py --days 2026-12-06 2026-12-07

بيقرأ `reports/stock-flow-images.json` (صور + كميات كل يوم) وبيعمل:
    1) ملخص: كل يوم باع فيه كام منتج وكام قطعة + توزيع المنتجات على عدد أيام البيع
    2) جدول المصفوفة: المنتج × الأيام (باع كام في كل يوم) + عدد أيام البيع + الإجمالي
    3) أعلى المنتجات مبيعًا في كل يوم بالصورة

    reports/sell-days-<first>_<last>.pdf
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


def banner(pdf, title, sub='', color=NAVY, h=14):
    W = pdf.w
    pdf.set_fill_color(*color)
    pdf.rect(0, 0, W, h, 'F')
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', size=13)
    pdf.set_xy(0, 2.4)
    pdf.cell(W, 8, visual(title), align='C')
    if sub:
        pdf.set_font('Amiri', size=7.4)
        pdf.set_xy(0, h - 4.6)
        pdf.cell(W, 4, visual(sub), align='C')


def money(v):
    if not isinstance(v, (int, float)):
        return '—'
    return f'{round(v):,}'


def build(data, days):
    """لكل منتج: باع كام في كل يوم (بمقارنة اليوم بالقراءة اللي قبله)."""
    rows = []
    all_days = data['days']
    for p in data['products']:
        sold_by_day = {}
        restock_by_day = {}
        susp_by_day = {}
        for i, d in enumerate(all_days):
            if d not in days or i == 0:
                continue
            q = p['days'].get(d)
            if q is None:
                continue
            prev = None
            for x in reversed(all_days[:i]):
                if x in p['days']:
                    prev = p['days'][x]
                    break
            if prev is None:
                continue
            if q < prev:
                sold_by_day[d] = prev - q
                if prev - q >= 100 and (prev - q) >= 0.7 * prev:
                    susp_by_day[d] = True
            elif q > prev:
                restock_by_day[d] = q - prev
        if not sold_by_day:
            continue
        rows.append({'p': p, 'sold': sold_by_day, 'restock': restock_by_day,
                     'susp': susp_by_day,
                     'ndays': len(sold_by_day),
                     'total': sum(sold_by_day.values())})
    rows.sort(key=lambda r: (-r['ndays'], -r['total']))
    return rows


def summary(pdf, rows, days):
    W = pdf.w
    m = 8
    per_day = collections.Counter()
    prod_day = collections.Counter()
    for r in rows:
        for d, v in r['sold'].items():
            per_day[d] += v
            prod_day[d] += 1
    dist = collections.Counter(r['ndays'] for r in rows)

    head = ['البند'] + [f'يوم {d[8:]}' for d in days] + ['الإجمالي']
    widths = [40] + [34] * len(days) + [34]
    y = 38
    x = W - m
    for text, w in zip(head, widths):
        x -= w
        pdf.cell_rtl(x, y, w, 6.8, text, size=8.4, color=(255, 255, 255), fill=NAVY)
    y += 6.8
    for label, cnt, color in (('منتجات باعت', prod_day, NAVY),
                              ('قطع اتباعت', per_day, RED)):
        vals = [(label, NAVY)] + [(f'{cnt.get(d, 0):,}', color) for d in days] + \
               [(f'{sum(cnt.get(d, 0) for d in days):,}', NAVY)]
        x = W - m
        for i, ((text, col), w) in enumerate(zip(vals, widths)):
            x -= w
            pdf.cell_rtl(x, y, w, 6.6, text, size=8.2, align='C', color=col,
                         fill=SOFT if i else None)
        y += 6.6

    y += 6
    pdf.set_text_color(*NAVY)
    pdf.set_font('Amiri', size=10)
    pdf.set_xy(m, y)
    pdf.cell(W - 2 * m, 5.5,
             visual('توزيع المنتجات على عدد أيام البيع: ' + '   ·   '.join(
                 f'{k} يوم: {dist.get(k, 0)} منتج' for k in sorted(dist, reverse=True))),
             align='R')
    y += 8
    pdf.set_text_color(*GREY)
    pdf.set_font('Amiri', size=8.4)
    pdf.set_xy(m, y)
    pdf.multi_cell(W - 2 * m, 4.6,
                   visual('كل يوم بيتقارن بالقراءة اللي قبله: النقص = باع، الزيادة = رجع للمخزون. '
                          'يوم 5 هو أول قراءة عندنا فمفيش قراءة قبله — عشان كده مبيعات «يوم 5» نفسها '
                          'مش محسوبة، وأول يوم بنقدر نحسبه هو يوم 6 (الفرق بين 5 و6). '
                          'M5zoon مخزونه مفتوح فمش داخل الحسبة. علامة * على الرقم = المنتج نزل 70% أو '
                          'أكتر في يوم واحد بكمية 100+ — دي غالبًا تحويل/تصفير مخزن عند المنصة مش '
                          'مبيعات حقيقية (أشهر مثال: منتجات مخزن Te1 عند Vendoor يوم 9).'), align='R')


def matrix(pdf, rows, days):
    W, H = pdf.w, pdf.h
    m = 8
    cols = [('#', 7), ('المنتج', 88), ('المنصة', 17), ('السعر', 15)]
    cols += [(f'باع {d[8:]}', 17) for d in days]
    cols += [('أيام البيع', 19), ('إجمالي باع', 20), ('رجع', 16), ('متاح', 17)]
    row_h = 4.7

    def head(y, title):
        banner(pdf, title, color=NAVY, h=11)
        x = W - m
        for text, w in cols:
            x -= w
            pdf.cell_rtl(x, y, w, 5.6, text, size=7.2, color=(255, 255, 255), fill=NAVY)
        return y + 5.6

    pdf.add_page()
    y = head(13, f'باع في أنهي يوم — {len(rows)} منتج')
    for i, r in enumerate(rows, 1):
        if y + row_h > H - 9:
            pdf.add_page()
            y = head(13, f'باع في أنهي يوم — تابع ({i})')
        p = r['p']
        vals = [(str(i), NAVY, 'C'),
                (pdf.fit(p['name'] or p['id'], 86, 6.9), NAVY, 'R'),
                (LABEL.get(p['plat'], p['plat']), GREY, 'C'),
                (money(p.get('price')), GREEN, 'C')]
        for d in days:
            v = r['sold'].get(d)
            vals.append(((str(v) + (' *' if r['susp'].get(d) else '')) if v else '—',
                         RED if v else GREY, 'C'))
        nd = r['ndays']
        nd_color = GREEN if nd >= max(3, len(days) - 1) else (AMBER if nd == 2 else GREY)
        vals += [(f'{nd} / {len(days)}', nd_color, 'C'),
                 (str(r['total']), RED, 'C'),
                 (f"+{sum(r['restock'].values()):,}" if r['restock'] else '—',
                  GREEN if r['restock'] else GREY, 'C'),
                 (f"{p['last']:,}", NAVY, 'C')]
        x = W - m
        for (text, color, al), (_t, w) in zip(vals, cols):
            x -= w
            pdf.cell_rtl(x, y, w, row_h, text, size=6.9, align=al, color=color,
                         fill=SOFT if i % 2 == 0 else None)
        y += row_h


def day_cards(pdf, rows, days, per_day=8):
    """أعلى المنتجات مبيعًا في كل يوم بالصورة."""
    W, H = pdf.w, pdf.h
    m = 8
    gap = 3
    cols = 4
    card_w = (W - 2 * m - gap * (cols - 1)) / cols
    img_h = 24
    card_h = img_h + 15

    for d in days:
        top = sorted([r for r in rows if r['sold'].get(d)],
                     key=lambda r: -r['sold'][d])[:per_day]
        if not top:
            continue
        pdf.add_page()
        banner(pdf, f'أعلى المنتجات مبيعًا في يوم {d[8:]}', color=(70, 84, 116))
        y = 20
        x = m + (W - 2 * m) - card_w
        for i, r in enumerate(top):
            if i and i % cols == 0:
                x = m + (W - 2 * m) - card_w
                y += card_h + gap
            p = r['p']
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
                pdf.set_xy(x + (card_w - img_h) / 2, y + 11)
                pdf.cell(img_h, 3.6, visual('لا صورة'), align='C')
            pdf.set_text_color(*NAVY)
            pdf.set_xy(x + 1.2, y + img_h + 1.4)
            pdf.cell(card_w - 2.4, 3.2, visual(pdf.fit(p['name'] or p['id'], card_w - 3, 6.4)),
                     align='C')
            pdf.set_text_color(*GREEN)
            pdf.set_font('Amiri', size=6.6)
            pdf.set_xy(x + 1.2, y + img_h + 4.8)
            pdf.cell(card_w - 2.4, 3.2, visual(f'{money(p.get("price"))} ج.م'), align='C')
            pdf.set_text_color(*RED)
            pdf.set_font('Amiri', size=6.4)
            pdf.set_xy(x + 1.2, y + img_h + 8.4)
            pdf.cell(card_w / 2, 3.2, visual(f'باع {r["sold"][d]}'), align='R')
            pdf.set_text_color(*GREY)
            pdf.set_xy(x + card_w / 2, y + img_h + 8.4)
            pdf.cell(card_w / 2 - 1.2, 3.2, visual(f'متاح {p["last"]:,}'), align='L')
            pdf.set_text_color(*NAVY)
            pdf.set_font('Amiri', size=6)
            pdf.set_xy(x + 1.2, y + img_h + 11.6)
            pdf.cell(card_w - 2.4, 3,
                     visual(f'باع في {r["ndays"]} يوم · إجمالي {r["total"]}'), align='C')
            x -= card_w + gap


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--days', nargs='*')
    args = ap.parse_args()

    src = os.path.join(REPORTS, 'stock-flow-images.json')
    if not os.path.isfile(src):
        print('مفيش ملف:', src)
        return
    data = json.load(open(src, encoding='utf-8'))
    all_days = data['days']
    days = args.days or all_days[1:]
    days = [d for d in all_days if d in days]
    rows = build(data, days)
    if not rows:
        print('مفيش مبيعات في الفترة دي.')
        return

    pdf = Doc()
    W = pdf.w
    pdf.add_page()
    pdf.set_fill_color(*NAVY)
    pdf.rect(0, 0, W, 30, 'F')
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', size=20)
    pdf.set_xy(0, 7)
    pdf.cell(W, 10, visual('كل منتج باع في أنهي يوم — يوم بيوم'), align='C')
    pdf.set_font('Amiri', size=10)
    pdf.set_xy(0, 19)
    pdf.cell(W, 6, visual('أيام الحساب: ' + ' · '.join(d[8:] for d in days) +
                          ' (يوم 5 = خط الأساس)'), align='C')
    pdf.set_font('Amiri', size=8.4)
    pdf.set_xy(0, 25.5)
    pdf.cell(W, 5, visual(f'آخر تحديث {str(data.get("at"))[:16].replace("T", " ")} UTC'),
             align='C')
    summary(pdf, rows, days)
    matrix(pdf, rows, days)
    day_cards(pdf, rows, days)

    out = os.path.join(REPORTS, f'sell-days-{days[0]}_{days[-1]}.pdf')
    pdf.output(out)
    print('📄', out)
    print('منتجات باعت:', len(rows))
    for d in days:
        n = sum(1 for r in rows if r['sold'].get(d))
        u = sum(r['sold'].get(d, 0) for r in rows)
        print(f'  {d}: {n} منتج · {u:,} قطعة')
    dist = collections.Counter(r['ndays'] for r in rows)
    print('عدد أيام البيع:', dict(sorted(dist.items(), reverse=True)))


if __name__ == '__main__':
    main()
