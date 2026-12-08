#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""PDF كروت: أكثر 100 منتج مبيعًا في كل منصة بالصورة والسعر والتفاصيل.

بيقرأ `reports/stock-top-images-<YYYY-MM>.json` (اللي بيعمله `tools/stock_top_images.py`
جوه GitHub Actions مع الصور) ويطلع:
    reports/stock-top100-per-platform-<YYYY-MM>.pdf

    python tools/stock_top_pdf.py --month 2026-12
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPORTS = os.path.join(ROOT, 'reports')
sys.path.insert(0, os.path.join(ROOT, 'tools'))

from stock_pdf import Report, visual  # noqa: E402

NAVY = (31, 42, 68)
GREY = (120, 126, 136)
GREEN = (22, 110, 60)
RED = (150, 30, 30)
SOFT = (244, 246, 250)
PLATFORMS = [('safqa', 'Safqa'), ('vendoor', 'Vendoor'), ('timehand', 'Time Hand'),
             ('angazny', 'Angazny'), ('m5zoon', 'M5zoon'), ('mnfean', 'Mnfean'),
             ('shopmart', 'Shopmart'), ('storedooo', 'Storedooo')]


def clean(text):
    """شيل الإيموجي (الخط مش فيه جلايف ليها)."""
    return ''.join(ch for ch in str(text) if ord(ch) <= 0x2100).strip()


def money(v):
    if not isinstance(v, (int, float)):
        return ''
    return f'{v:,.0f}' if abs(v - round(v)) < 0.01 else f'{v:,.2f}'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--month', default=dt.date.today().strftime('%Y-%m'))
    ap.add_argument('--per-platform', type=int, default=100)
    args = ap.parse_args()

    src = os.path.join(REPORTS, f'stock-top-images-{args.month}.json')
    if not os.path.isfile(src):
        print('مفيش ملف صور:', src)
        return
    data = json.load(open(src, encoding='utf-8'))
    products = data.get('products') or []
    by_plat = {code: [p for p in products if p['plat'] == code] for code, _l in PLATFORMS}
    for code in by_plat:
        by_plat[code].sort(key=lambda p: -p['sold'])

    pdf = Report(args.month, args.month, args.per_platform)
    pdf.set_auto_page_break(False)
    pdf.add_page()
    W, H = pdf.w, pdf.h
    margin = 9
    gap = 3.5
    cols = 4
    card_w = (W - 2 * margin - gap * (cols - 1)) / cols
    img_h = 27
    card_h = img_h + 20.5

    # ---------- غلاف ----------
    pdf.set_fill_color(*NAVY)
    pdf.rect(0, 0, W, 46, 'F')
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', size=21)
    pdf.set_xy(0, 12)
    pdf.cell(W, 12, visual('أكثر 100 منتج مبيعًا في كل منصة'), align='C')
    pdf.set_font('Amiri', size=11)
    pdf.set_xy(0, 25)
    pdf.cell(W, 7, visual('بالصورة والسعر والكمية والتفاصيل — من أول الشهر لآخر قراءة'), align='C')
    pdf.set_font('Amiri', size=9)
    pdf.set_xy(0, 32)
    at = str(data.get('at') or '')[:16].replace('T', ' ')
    pdf.cell(W, 6, visual(f'آخر تحديث {at} UTC'), align='C')

    totals = []
    for code, label in PLATFORMS:
        items = by_plat.get(code, [])[:args.per_platform]
        totals.append((label, len(items), sum(p['sold'] for p in items),
                       sum(1 for p in items if p.get('has_image'))))

    pdf.set_text_color(*NAVY)
    col_w = (W - 2 * margin - gap * 2) / 2
    for i, (label, n, sold, imgs) in enumerate(totals):
        col = i // 4
        row = i % 4
        x = margin + col * (col_w + gap * 2)
        y = 58 + row * 10
        pdf.set_fill_color(*(SOFT if i % 2 == 0 else (255, 255, 255)))
        pdf.rect(x, y, col_w, 9, 'F')
        pdf.set_font('Amiri', size=9.5)
        pdf.set_text_color(*NAVY)
        pdf.set_xy(x + col_w - 34, y + 1.8)
        pdf.cell(30, 5.4, visual(label), align='R')
        pdf.set_font('Amiri', size=8.4)
        pdf.set_text_color(*GREY)
        pdf.set_xy(x + 2, y + 1.8)
        pdf.cell(col_w - 38, 5.4, visual(f'{n} منتج · {sold:,} قطعة'), align='L')

    pdf.set_text_color(*NAVY)
    pdf.set_font('Amiri', size=9)
    pdf.set_xy(margin, 106)
    pdf.multi_cell(W - 2 * margin, 4.6,
                   visual('الترتيب = مجموع الانخفاضات اليومية (اللي خرج من المخزون) من أول الشهر لآخر قراءة. '
                          'أي زيادة في الكمية بتتسجّل «توريد» ومش بتلغي المبيعات. «متاح» = الكمية في آخر '
                          'قراءة، فلو المنتج اترجع للمخزون الرقم بيتحدّث. M5zoon و Mnfean مخزونهم مفتوح '
                          'من غير كمية رقمية فمش ممكن ترتيبهم.'), align='R')

    for code, label in PLATFORMS:
        items = by_plat.get(code, [])[:args.per_platform]
        if not items:
            continue
        pdf.add_page()
        pdf.set_fill_color(*NAVY)
        pdf.rect(0, 0, W, 15, 'F')
        pdf.set_text_color(255, 255, 255)
        pdf.set_font('Amiri', size=14)
        pdf.set_xy(0, 3.5)
        pdf.cell(W, 8, visual(f'{label} — أعلى {len(items)} منتج مبيعًا'), align='C')

        x0, y0 = margin, 19
        x, y = x0, y0
        for i, p in enumerate(items, 1):
            if x + card_w > W - margin + 0.5:
                x = x0
                y += card_h + gap
            if y + card_h > H - 12:
                pdf.add_page()
                pdf.set_fill_color(*NAVY)
                pdf.rect(0, 0, W, 15, 'F')
                pdf.set_text_color(255, 255, 255)
                pdf.set_font('Amiri', size=12)
                pdf.set_xy(0, 3.5)
                pdf.cell(W, 8, visual(f'{label} — تابع ({i})'), align='C')
                x, y = x0, 19
            # إطار الكارت
            pdf.set_draw_color(220, 224, 232)
            pdf.set_fill_color(255, 255, 255)
            pdf.rect(x, y, card_w, card_h, 'DF')
            # الصورة
            img = os.path.join(REPORTS, p['image']) if p.get('image') else ''
            if img and os.path.isfile(img):
                pdf.image(img, x=x + (card_w - img_h) / 2, y=y + 1.5, w=img_h, h=img_h)
            else:
                pdf.set_fill_color(*SOFT)
                pdf.rect(x + (card_w - img_h) / 2, y + 1.5, img_h, img_h, 'F')
                pdf.set_font('Amiri', size=6.5)
                pdf.set_text_color(*GREY)
                pdf.set_xy(x + (card_w - img_h) / 2, y + 13)
                pdf.cell(img_h, 4, visual('لا صورة'), align='C')
            # رقم الترتيب
            pdf.set_fill_color(*NAVY)
            pdf.rect(x, y, 7.5, 6, 'F')
            pdf.set_text_color(255, 255, 255)
            pdf.set_font('Amiri', size=6.4)
            pdf.set_xy(x, y + 1)
            pdf.cell(7.5, 4, str(i), align='C')
            # الاسم
            pdf.set_text_color(*NAVY)
            pdf.set_font('Amiri', size=6.6)
            name = clean(p.get('name') or '') or p['id']
            lines, cur = [], ''
            for word in name.split():
                trial = (cur + ' ' + word).strip()
                if pdf.get_string_width(visual(trial)) <= card_w - 4 or not cur:
                    cur = trial
                else:
                    lines.append(cur)
                    cur = word
                if len(lines) == 2:
                    break
            if cur and len(lines) < 2:
                lines.append(cur)
            ty = y + img_h + 2.2
            for ln in lines[:2]:
                pdf.set_xy(x + 1.5, ty)
                pdf.cell(card_w - 3, 3.1, visual(ln[:46]), align='C')
                ty += 3.1
            # السعر والمبيعات
            pdf.set_font('Amiri', size=7.2)
            pdf.set_text_color(*GREEN)
            pdf.set_xy(x + 1.5, y + card_h - 8.4)
            pdf.cell(card_w - 3, 3.4, visual(f'{money(p.get("price"))} ج.م'), align='C')
            pdf.set_font('Amiri', size=6.4)
            pdf.set_text_color(*RED)
            pdf.set_xy(x + 1.5, y + card_h - 5)
            pdf.cell(card_w / 2, 3.2, visual(f'اتصرف {p["sold"]}'), align='R')
            pdf.set_text_color(*GREY)
            pdf.set_xy(x + card_w / 2, y + card_h - 5)
            pdf.cell(card_w / 2 - 1.5, 3.2, visual(f'متاح {p["stock"]}'), align='L')
            x += card_w + gap

    out = os.path.join(REPORTS, f'stock-top100-per-platform-{args.month}.pdf')
    pdf.output(out)
    print(f'📄 {out}')
    print('منصات:', ', '.join(f'{label} {len(by_plat.get(code, []))}' for code, label in PLATFORMS))


if __name__ == '__main__':
    main()
