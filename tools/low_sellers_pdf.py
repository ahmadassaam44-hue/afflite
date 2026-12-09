#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""PDF بالصور: كل المنتجات اللي اتسحب منها أقل من حد معيّن (افتراضي 300 قطعة)
خلال الفترة المسجّلة — كروت صور بس، مرتّبة من الأعلى مبيعًا للأقل.

    python tools/low_sellers_pdf.py                 # أقل من 300 قطعة
    python tools/low_sellers_pdf.py --max-sold 150  # أقل من 150
    python tools/low_sellers_pdf.py --by-platform   # مرتّب بالمنصة

بيقرأ `reports/stock-flow-images.json` (المنتجات المستبعدة «تصفية مخزن» مش موجودة فيه أصلًا).
بيطلع: reports/low-sellers-<first>_<last>.pdf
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
from stock_exclusions import load as load_excluded  # noqa: E402

NAVY = (31, 42, 68)
GREY = (120, 126, 136)
GREEN = (22, 110, 60)
RED = (150, 30, 30)
SOFT = (244, 246, 250)
LABEL = {'safqa': 'Safqa', 'vendoor': 'Vendoor', 'timehand': 'Time Hand',
         'angazny': 'Angazny', 'shopmart': 'Shopmart', 'm5zoon': 'M5zoon',
         'mnfean': 'Mnfean'}
ORDER = ['safqa', 'vendoor', 'timehand', 'angazny', 'shopmart']
COLS, ROWS = 4, 3


def clean(t):
    return ''.join(ch for ch in str(t) if ord(ch) <= 0x2100).strip()


class Doc(FPDF):
    def __init__(self):
        super().__init__(orientation='L', unit='mm', format='A4')
        self.set_auto_page_break(False)
        self.set_margins(8, 8, 8)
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
        self.set_y(-7.5)
        self.set_font('Amiri', size=6.6)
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


def build(days_filter=None):
    d = json.load(open(os.path.join(REPORTS, 'stock-flow-images.json'), encoding='utf-8'))
    days = [x for x in d['days'] if not days_filter or x in days_filter]
    out = []
    for p in d['products']:
        sold_day = {}
        for i, day in enumerate(days):
            q = p['days'].get(day)
            if q is None:
                continue
            prev = None
            for x in reversed(days[:i]):
                if x in p['days']:
                    prev = p['days'][x]
                    break
            if prev is not None and q < prev:
                sold_day[day] = prev - q
        total = sum(sold_day.values())
        if total <= 0:
            continue
        last = None
        for x in reversed(days):
            if x in p['days']:
                last = p['days'][x]
                break
        out.append({'p': p, 'sold': sold_day, 'total': total, 'avail': last})
    return days, out


def cover(pdf, days, rows, cap):
    banner(pdf, 'المنتجات اللي اتسحب منها أقل من ' + f'{cap:,} قطعة',
           f"من {days[0]} إلى {days[-1]} — بالصور، من الأعلى مبيعًا للأقل")
    W = pdf.w
    m = 8
    y = 20
    head = ['المنصة', 'عدد المنتجات', 'إجمالي القطع المسحوبة']
    plat = collections.Counter()
    units = collections.Counter()
    for r in rows:
        plat[r['p']['plat']] += 1
        units[r['p']['plat']] += r['total']
    widths = [60, 45, 60]
    x = m + (W - 2 * m) - sum(widths)
    for i, h in enumerate(head):
        pdf.set_fill_color(*NAVY)
        pdf.set_text_color(255, 255, 255)
        pdf.set_font('Amiri', size=8.4)
        pdf.set_xy(x, y)
        pdf.cell(widths[i], 6, visual(h), border=1, align='C', fill=True)
        x += widths[i]
    y += 6
    for code in ORDER + [c for c in plat if c not in ORDER]:
        if not plat.get(code):
            continue
        vals = [LABEL.get(code, code), str(plat[code]), f'{units[code]:,}']
        x = m + (W - 2 * m) - sum(widths)
        for i, v in enumerate(vals):
            pdf.set_text_color(0, 0, 0)
            pdf.set_font('Amiri', size=8.2)
            pdf.set_fill_color(*SOFT)
            pdf.set_xy(x, y)
            pdf.cell(widths[i], 5.8, visual(v), border=1, align='C', fill=True)
            x += widths[i]
        y += 5.8
    x = m + (W - 2 * m) - sum(widths)
    vals = ['الإجمالي', str(len(rows)), f'{sum(units.values()):,}']
    for i, v in enumerate(vals):
        pdf.set_text_color(255, 255, 255)
        pdf.set_fill_color(*NAVY)
        pdf.set_font('Amiri', size=8.2)
        pdf.set_xy(x, y)
        pdf.cell(widths[i], 6, visual(v), border=1, align='C', fill=True)
        x += widths[i]
    y += 12
    dist = collections.Counter()
    for r in rows:
        t = r['total']
        k = '1–9' if t < 10 else '10–49' if t < 50 else '50–149' if t < 150 else f'150–{cap - 1}'
        dist[k] += 1
    pdf.set_text_color(*NAVY)
    pdf.set_font('Amiri', size=8.6)
    pdf.set_xy(m, y)
    pdf.cell(W - 2 * m, 5, visual('التوزيع حسب عدد القطع المسحوبة: '
                                  + '  ·  '.join(f'{k}: {v} منتج' for k, v in dist.items())),
             align='R')
    y += 8
    pdf.set_text_color(*GREY)
    pdf.set_font('Amiri', size=7.4)
    pdf.set_xy(m, y)
    pdf.multi_cell(W - 2 * m, 4.6,
                   visual('ملاحظة: عدد القطع = الفرق بين القراءات اليومية (سحب من المخزون)، '
                          'واليوم الأول 5 ديسمبر هو خط الأساس فمبيعاته نفسها مش محسوبة. '
                          'المنتجات المستبعدة (مشكوك إنها تصفية/تحويل مخزن) مش داخلة في الملف ده. '
                          'ترتيب الكروت من الأعلى سحبًا للأقل.'), align='R')


def cards(pdf, rows, days, cap):
    W, H = pdf.w, pdf.h
    m, gap = 8, 3
    card_w = (W - 2 * m - gap * (COLS - 1)) / COLS
    img_h = 26
    card_h = img_h + 19
    title = f'الأقل من {cap:,} قطعة — بالصور'
    banner(pdf, title)
    y = 15
    idx = 0
    for r in rows:
        col = idx % COLS
        row = (idx % (COLS * ROWS)) // COLS
        if idx and col == 0 and row == 0:
            pdf.add_page()
            banner(pdf, title + ' (تابع)')
            y = 15
        x = m + (W - 2 * m) - card_w - col * (card_w + gap)
        cy = y + row * (card_h + gap)
        p = r['p']
        pdf.set_draw_color(220, 224, 232)
        pdf.rect(x, cy, card_w, card_h, 'D')
        img = os.path.join(REPORTS, p['image']) if p.get('image') else ''
        if img and os.path.isfile(img):
            pdf.image(img, x=x + (card_w - img_h) / 2, y=cy + 1.2, w=img_h, h=img_h)
        else:
            pdf.set_fill_color(*SOFT)
            pdf.rect(x + (card_w - img_h) / 2, cy + 1.2, img_h, img_h, 'F')
            pdf.set_text_color(*GREY)
            pdf.set_font('Amiri', size=6)
            pdf.set_xy(x + (card_w - img_h) / 2, cy + 12)
            pdf.cell(img_h, 3.4, visual('لا صورة'), align='C')
        pdf.set_text_color(*GREY)
        pdf.set_font('Amiri', size=5.6)
        pdf.set_xy(x + 1.2, cy + img_h + 1.2)
        pdf.cell(card_w - 2.4, 2.8, visual(LABEL.get(p['plat'], p['plat'])), align='C')
        pdf.set_text_color(*NAVY)
        name = pdf.fit(p['name'] or p['id'], card_w - 3, 6.2)
        pdf.set_font('Amiri', size=6.2)
        pdf.set_xy(x + 1.2, cy + img_h + 4)
        pdf.cell(card_w - 2.4, 3.2, visual(name), align='C')
        pdf.set_text_color(*RED)
        pdf.set_font('Amiri', size=7.4)
        pdf.set_xy(x + 1.2, cy + img_h + 7.4)
        pdf.cell(card_w / 2, 3.6, visual(f'اتسحب {r["total"]:,}'), align='R')
        pdf.set_text_color(*GREEN)
        pdf.set_font('Amiri', size=6.2)
        pdf.set_xy(x + card_w / 2, cy + img_h + 8)
        pdf.cell(card_w / 2 - 1.2, 3, visual(f'{money(p.get("price"))} ج.م'), align='L')
        pdf.set_text_color(*GREY)
        pdf.set_font('Amiri', size=5.8)
        mini = ' · '.join(f"{d[8:]}:{r['sold'][d]}" for d in days if r['sold'].get(d))
        pdf.set_xy(x + 1.2, cy + img_h + 11.6)
        pdf.cell(card_w - 2.4, 3, visual(pdf.fit(mini, card_w - 2.4, 5.8) if mini else '—'),
                 align='C')
        pdf.set_text_color(*SOFT)
        pdf.set_font('Amiri', size=5.8)
        pdf.set_xy(x + 1.2, cy + img_h + 14.8)
        pdf.set_text_color(*GREY)
        pdf.cell(card_w - 2.4, 3, visual(f'متاح {r["avail"]:,}' if r['avail'] is not None else '—'),
                 align='C')
        idx += 1


def safe(x):
    return ''.join(c if (c.isalnum() or c in '-_.') else '_' for c in str(x))[:60]


def prices(plats):
    """سعر كل منتج من كتالوجات data/<plat>.json (للملحق بس)."""
    out = {}
    for plat in plats:
        path = os.path.join(ROOT, 'data', f'{plat}.json')
        if not os.path.isfile(path):
            continue
        try:
            items = json.load(open(path, encoding='utf-8'))
        except Exception:
            continue
        if isinstance(items, dict):
            items = items.get('products') or []
        for it in items:
            if not isinstance(it, dict):
                continue
            pid = str(it.get('id') or '')
            if pid and pid not in out:
                out[f'{plat}#{pid}'] = it.get('price')
    return out


def excerpt_table(pdf):
    """فهرس الـ26 المستبعدين في أول الملف (جدول) — التفاصيل بالصور في الملحق."""
    excl = load_excluded()
    if not excl:
        return 0
    price = prices({v['plat'] for v in excl.values()})
    rows = sorted(excl.items(), key=lambda kv: -kv[1].get('drop', 0))
    W = pdf.w
    m = 8
    banner(pdf, f'المستبعدون ({len(rows)} منتج) — فهرس في أول الملف',
           'مشكوك إنهم تصفية/تحويل مخزن — مش داخلين في أي حساب · الصور في الملحق آخر الملف')
    head = ['رقم', 'المنتج', 'المنصة', 'اليوم', 'من', 'لـ', 'النزول', 'السعر']
    widths = [13, 102, 24, 24, 20, 20, 22, 24]
    total_w = sum(widths)
    x0 = m + (W - 2 * m) - total_w
    y = 20

    def draw_head(y):
        x = x0
        for i, h in enumerate(head):
            pdf.set_fill_color(*NAVY)
            pdf.set_text_color(255, 255, 255)
            pdf.set_font('Amiri', size=7.6)
            pdf.set_xy(x, y)
            pdf.cell(widths[i], 6, visual(h), border=1, align='C', fill=True)
            x += widths[i]
        return y + 6

    y = draw_head(y)
    for n, (key, v) in enumerate(rows, 1):
        if y > pdf.h - 14:
            pdf.add_page()
            y = draw_head(10)
        vals = [str(n), pdf.fit(v.get('name') or key, widths[1] - 3, 6.8),
                LABEL.get(v['plat'], v['plat']), v.get('day', ''), f"{v.get('prev'):,}",
                f"{v.get('qty'):,}", f"−{v.get('drop', 0):,}",
                (f"{money(price.get(key))} ج.م" if price.get(key) else '—')]
        x = x0
        for i, val in enumerate(vals):
            pdf.set_fill_color(*(SOFT if n % 2 else (255, 255, 255)))
            pdf.set_text_color(*(RED if i == 6 else (0, 0, 0)))
            pdf.set_font('Amiri', size=6.8)
            pdf.set_xy(x, y)
            pdf.cell(widths[i], 5.6, visual(val), border=1,
                     align='R' if i == 1 else 'C', fill=True)
            x += widths[i]
        y += 5.6
    pdf.set_text_color(*GREY)
    pdf.set_font('Amiri', size=7)
    pdf.set_xy(m, y + 2)
    pdf.cell(W - 2 * m, 4, visual('«من / لـ» = كمية المخزون قبل وبعد الحركة · '
                                  '«النزول» = القطع اللي نزلت في يوم واحد'), align='R')
    return len(rows)


def appendix(pdf, cap):
    """الملحق: المنتجات المستبعدة (تصفية مخزن) — في آخر الملف."""
    excl = load_excluded()
    if not excl:
        return 0
    W, H = pdf.w, pdf.h
    m, gap = 8, 3
    card_w = (W - 2 * m - gap * (COLS - 1)) / COLS
    img_h = 26
    card_h = img_h + 19
    price = prices({v['plat'] for v in excl.values()})
    rows = sorted(excl.items(), key=lambda kv: -kv[1].get('drop', 0))
    title = f'ملحق: المنتجات المستبعدة ({len(rows)}) — مشكوك إنها تصفية مخزن'
    sub = 'مش داخلة في أي حساب فوق — دي حركات تحويل/تصفير مخزن مش مبيعات'
    for i, (key, v) in enumerate(rows):
        col = i % COLS
        row = (i % (COLS * ROWS)) // COLS
        if i == 0 or (col == 0 and row == 0):
            pdf.add_page()
            banner(pdf, title, sub)
            y = 18
        x = m + (W - 2 * m) - card_w - col * (card_w + gap)
        cy = y + row * (card_h + gap)
        img = os.path.join(REPORTS, 'img', v['plat'], safe(key.split('#', 1)[1]) + '.jpg')
        pdf.set_draw_color(214, 190, 190)
        pdf.rect(x, cy, card_w, card_h, 'D')
        if os.path.isfile(img):
            pdf.image(img, x=x + (card_w - img_h) / 2, y=cy + 1.2, w=img_h, h=img_h)
        else:
            pdf.set_fill_color(*SOFT)
            pdf.rect(x + (card_w - img_h) / 2, cy + 1.2, img_h, img_h, 'F')
            pdf.set_text_color(*GREY)
            pdf.set_font('Amiri', size=6)
            pdf.set_xy(x + (card_w - img_h) / 2, cy + 12)
            pdf.cell(img_h, 3.4, visual('لا صورة'), align='C')
        pdf.set_text_color(*RED)
        pdf.set_font('Amiri', size=5.6)
        pdf.set_xy(x + 1.2, cy + img_h + 1.2)
        pdf.cell(card_w - 2.4, 2.8, visual(f"مستبعد · {LABEL.get(v['plat'], v['plat'])}"),
                 align='C')
        name = pdf.fit(v.get('name') or key, card_w - 3, 6.2)
        pdf.set_text_color(*NAVY)
        pdf.set_font('Amiri', size=6.2)
        pdf.set_xy(x + 1.2, cy + img_h + 4)
        pdf.cell(card_w - 2.4, 3.2, visual(name), align='C')
        pdf.set_text_color(*RED)
        pdf.set_font('Amiri', size=7.4)
        pdf.set_xy(x + 1.2, cy + img_h + 7.4)
        pdf.cell(card_w - 2.4, 3.6, visual(f"من {v.get('prev'):,} لـ {v.get('qty'):,}"), align='C')
        pdf.set_text_color(*GREY)
        pdf.set_font('Amiri', size=6)
        pdf.set_xy(x + 1.2, cy + img_h + 11.2)
        pdf.cell(card_w - 2.4, 3, visual(f"−{v.get('drop', 0):,} قطعة في {v.get('day', '')}"),
                 align='C')
        pr = price.get(key)
        pdf.set_text_color(*GREEN)
        pdf.set_font('Amiri', size=6)
        pdf.set_xy(x + 1.2, cy + img_h + 14.4)
        pdf.cell(card_w - 2.4, 3, visual(f'{money(pr)} ج.م' if pr else '—'), align='C')
    return len(rows)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--max-sold', type=int, default=300)
    ap.add_argument('--min-sold', type=int, default=1)
    ap.add_argument('--by-platform', action='store_true')
    ap.add_argument('--days', nargs='*')
    args = ap.parse_args()
    days, rows = build(args.days)
    rows = [r for r in rows if args.min_sold <= r['total'] < args.max_sold]
    if args.by_platform:
        rows.sort(key=lambda r: (ORDER.index(r['p']['plat']) if r['p']['plat'] in ORDER
                                 else 9, -r['total']))
    else:
        rows.sort(key=lambda r: -r['total'])
    pdf = Doc()
    pdf.add_page()
    cover(pdf, days, rows, args.max_sold)
    pdf.add_page()
    excerpt_table(pdf)
    pdf.add_page()
    cards(pdf, rows, days, args.max_sold)
    n_ex = appendix(pdf, args.max_sold)
    out = os.path.join(REPORTS, f'low-sellers-{days[0]}_{days[-1]}.pdf')
    pdf.output(out)
    print(f'📄 {out}')
    print(f'منتجات: {len(rows):,} · قطع: {sum(r["total"] for r in rows):,} · '
          f'ملحق المستبعدين: {n_ex} · صفحات: {pdf.page_no()}')


if __name__ == '__main__':
    main()
