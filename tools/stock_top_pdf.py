#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""PDF كروت: أكثر 100 منتج مبيعًا في كل منصة بالصورة والسعر والتفاصيل.

    python tools/stock_top_pdf.py --month 2026-12                 # الشهر كله
    python tools/stock_top_pdf.py --month 2026-12 --days 3        # آخر 3 أيام + التوريدات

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


def _fit(pdf, text, width, size):
    """يقصّر النص لعرض العمود بالقياس الحقيقي للخط."""
    pdf.set_font('Amiri', size=size)
    text = clean(text)
    if pdf.get_string_width(visual(text)) <= width:
        return text
    while text and pdf.get_string_width(visual(text + '…')) > width:
        text = text[:-1]
    return text + '…'


def detail_table(pdf, label, items, W, H, margin):
    """صفحات جدول التفاصيل (سعر/فئة/مبيعات/توريد/متاح) بعد كروت المنصة."""
    cols = [('#', 8, 'C'), ('المنتج', 74, 'R'), ('السعر', 20, 'C'), ('الفئة', 30, 'C'),
            ('اتصرف', 20, 'C'), ('توريد', 20, 'C'), ('متاح', 20, 'C')]
    row_h = 4.8
    pdf.add_page()
    pdf.set_fill_color(*NAVY)
    pdf.rect(0, 0, W, 15, 'F')
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', size=12)
    pdf.set_xy(0, 3.5)
    pdf.cell(W, 8, visual(f'{label} — تفاصيل المنتجات'), align='C')

    def head(y):
        x = W - margin
        for text, w, al in cols:
            x -= w
            pdf.rtl_cell(x, y, w, 6.4, text, size=8, align='C',
                         color=(255, 255, 255), fill=NAVY)
        return y + 6.4

    y = head(19)
    for i, p in enumerate(items, 1):
        if y + row_h > H - 14:
            pdf.add_page()
            pdf.set_fill_color(*NAVY)
            pdf.rect(0, 0, W, 15, 'F')
            pdf.set_text_color(255, 255, 255)
            pdf.set_font('Amiri', size=11)
            pdf.set_xy(0, 3.5)
            pdf.cell(W, 8, visual(f'{label} — تفاصيل المنتجات (تابع)'), align='C')
            y = head(19)
        fill = SOFT if i % 2 == 0 else (255, 255, 255)
        restock = int(p.get('restock') or 0)
        vals = [(str(i), NAVY, 'C'),
                (_fit(pdf, p.get('name') or p['id'], 72, 7.2), NAVY, 'R'),
                (money(p.get('price')), GREEN, 'C'),
                (_fit(pdf, p.get('category') or '—', 28, 6.6), GREY, 'C'),
                (str(p['sold']), RED, 'C'),
                (f'+{restock:,}' if restock else '—', GREEN if restock else GREY, 'C'),
                (f'{p["stock"]:,}', NAVY, 'C')]
        x = W - margin
        for (text, color, al), (_t, w, _a) in zip(vals, cols):
            x -= w
            pdf.rtl_cell(x, y, w, row_h, text, size=7.2, align=al, color=color, fill=fill)
        y += row_h


def restock_pages(pdf, products, W, H, margin, top=80):
    """صفحة «التوريدات» — المنتجات اللي رجع لها مخزون في النافذة."""
    items = [p for p in products if int(p.get('restock') or 0) > 0]
    if not items:
        return
    items.sort(key=lambda p: -int(p['restock']))
    items = items[:top]
    cols = [('#', 8, 'C'), ('المنتج', 66, 'R'), ('المنصة', 24, 'C'),
            ('توريد', 20, 'C'), ('اتصرف', 20, 'C'), ('متاح', 20, 'C')]
    row_h = 5
    pdf.add_page()
    pdf.set_fill_color(*(22, 110, 60))
    pdf.rect(0, 0, W, 15, 'F')
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', size=13)
    pdf.set_xy(0, 3.5)
    pdf.cell(W, 8, visual('التوريدات — منتجات رجع لها مخزون في الفترة'), align='C')

    def head(y):
        x = W - margin
        for text, w, al in cols:
            x -= w
            pdf.rtl_cell(x, y, w, 6.6, text, size=8.2, align='C',
                         color=(255, 255, 255), fill=(22, 110, 60))
        return y + 6.6

    y = head(19)
    for i, p in enumerate(items, 1):
        if y + row_h > H - 14:
            pdf.add_page()
            pdf.set_fill_color(*(22, 110, 60))
            pdf.rect(0, 0, W, 15, 'F')
            pdf.set_text_color(255, 255, 255)
            pdf.set_font('Amiri', size=11)
            pdf.set_xy(0, 3.5)
            pdf.cell(W, 8, visual('التوريدات (تابع)'), align='C')
            y = head(19)
        fill = (240, 248, 242) if i % 2 == 0 else (255, 255, 255)
        vals = [(str(i), NAVY, 'C'),
                (_fit(pdf, p.get('name') or p['id'], 64, 7.4), NAVY, 'R'),
                (p.get('label') or p['plat'], GREY, 'C'),
                (f'+{int(p["restock"]):,}', GREEN, 'C'),
                (str(p['sold']), RED, 'C'),
                (f'{p["stock"]:,}', NAVY, 'C')]
        x = W - margin
        for (text, color, al), (_t, w, _a) in zip(vals, cols):
            x -= w
            pdf.rtl_cell(x, y, w, row_h, text, size=7.4, align=al, color=color, fill=fill)
        y += row_h


def day_span(month):
    """أول/آخر يوم مسجّل فعليًا لكل منصة في الشهر (عشان ما نقولش «أول الشهر» غلط)."""
    span = {}
    path = os.path.join(os.path.dirname(REPORTS), 'data', 'stock_daily.jsonl')
    if not os.path.isfile(path):
        return span
    with open(path, encoding='utf-8') as fh:
        for line in fh:
            try:
                r = json.loads(line)
            except Exception:
                continue
            d = str(r.get('d') or '')
            if not d.startswith(month):
                continue
            p = r.get('p')
            f, l = span.get(p, (d, d))
            span[p] = (min(f, d), max(l, d))
    return span


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--month', default=dt.date.today().strftime('%Y-%m'))
    ap.add_argument('--per-platform', type=int, default=100)
    ap.add_argument('--days', type=int, default=0,
                    help='نافذة آخر N يوم (0 = الشهر كله)')
    ap.add_argument('--tables', dest='tables', action='store_true', default=True,
                    help='صفحات جدول تفاصيل بعد كروت كل منصة')
    ap.add_argument('--no-tables', dest='tables', action='store_false')
    ap.add_argument('--out')
    args = ap.parse_args()

    suffix = f'-{args.days}d' if args.days else ''
    src = os.path.join(REPORTS, f'stock-top-images-{args.month}{suffix}.json')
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
    img_h = 26
    card_h = img_h + 23

    # ---------- غلاف ----------
    pdf.set_fill_color(*NAVY)
    pdf.rect(0, 0, W, 46, 'F')
    pdf.set_text_color(255, 255, 255)
    win = data.get('window') or []
    windowed = bool(args.days)
    head = (f'أكثر {args.per_platform} منتج مبيعًا في كل منصة — آخر {args.days} أيام'
            if windowed else f'أكثر {args.per_platform} منتج مبيعًا في كل منصة')
    pdf.set_font('Amiri', size=19 if windowed else 21)
    pdf.set_xy(0, 12)
    pdf.cell(W, 12, visual(head), align='C')
    pdf.set_font('Amiri', size=11)
    pdf.set_xy(0, 25)
    spans = day_span(args.month)
    first_day = min((v[0] for v in spans.values()), default='')
    last_day = max((v[1] for v in spans.values()), default='')
    if len(win) == 2:
        span = f'قراءات {win[0]} ← {win[1]} — مبيعات وتوريدات'
    elif first_day:
        span = f'قراءات {first_day} ← {last_day} — مبيعات وتوريدات'
    else:
        span = 'مبيعات وتوريدات'
    pdf.cell(W, 7, visual(f'بالصورة والسعر والكمية والتفاصيل — {span}'), align='C')
    pdf.set_font('Amiri', size=9)
    pdf.set_xy(0, 32)
    at = str(data.get('at') or '')[:16].replace('T', ' ')
    pdf.cell(W, 6, visual(f'آخر تحديث {at} UTC'), align='C')

    totals = []
    for code, label in PLATFORMS:
        items = by_plat.get(code, [])[:args.per_platform]
        totals.append((label, len(items), sum(p['sold'] for p in items),
                       sum(int(p.get('restock') or 0) for p in items)))

    pdf.set_text_color(*NAVY)
    col_w = (W - 2 * margin - gap * 2) / 2
    for i, (label, n, sold, restock) in enumerate(totals):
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
        pdf.cell(col_w - 38, 5.4,
                 visual(f'{n} منتج · اتصرف {sold:,} · توريد {restock:,}'), align='L')

    pdf.set_text_color(*NAVY)
    pdf.set_font('Amiri', size=9)
    pdf.set_xy(margin, 106)
    pdf.multi_cell(W - 2 * margin, 4.6,
                   visual(('الترتيب = مجموع الانخفاضات اليومية (اللي خرج من المخزون) '
                           + (f'خلال آخر {args.days} أيام. ' if windowed
                              else f'من أول قراءة مسجّلة ({first_day or "—"}) لآخر قراءة. ')
                           + 'أي زيادة في الكمية بتتسجّل «توريد» وبتظهر جنب كل منتج. «متاح» = الكمية في '
                           'آخر قراءة، فلو المنتج اترجع للمخزون الرقم بيتحدّث. M5zoon و Mnfean مخزونهم '
                           'مفتوح من غير كمية رقمية فمش ممكن ترتيبهم.')), align='R')

    for code, label in PLATFORMS:
        items = by_plat.get(code, [])[:args.per_platform]
        if not items:
            continue
        pdf.add_page()
        pdf.set_fill_color(*NAVY)
        pdf.rect(0, 0, W, 15, 'F')
        pdf.set_text_color(255, 255, 255)
        pdf.set_font('Amiri', size=14)
        pdf.set_xy(0, 3)
        pdf.cell(W, 8, visual(f'{label} — أعلى {len(items)} منتج مبيعًا'), align='C')
        sp = spans.get(code)
        if sp:
            pdf.set_font('Amiri', size=7.4)
            pdf.set_text_color(235, 238, 245)
            pdf.set_xy(0, 9.6)
            pdf.cell(W, 4.4, visual(f'قراءات من {sp[0]} لـ {sp[1]}'), align='C')
            pdf.set_text_color(255, 255, 255)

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
            # السعر والمبيعات والتوريد
            pdf.set_font('Amiri', size=7.2)
            pdf.set_text_color(*GREEN)
            pdf.set_xy(x + 1.5, y + card_h - 12.4)
            pdf.cell(card_w - 3, 3.4, visual(f'{money(p.get("price"))} ج.م'), align='C')
            pdf.set_font('Amiri', size=6.4)
            pdf.set_text_color(*RED)
            pdf.set_xy(x + 1.5, y + card_h - 9)
            pdf.cell(card_w / 2, 3.2, visual(f'اتصرف {p["sold"]}'), align='R')
            pdf.set_text_color(*GREY)
            pdf.set_xy(x + card_w / 2, y + card_h - 9)
            pdf.cell(card_w / 2 - 1.5, 3.2, visual(f'متاح {p["stock"]}'), align='L')
            if int(p.get('restock') or 0) > 0:
                pdf.set_text_color(*GREEN)
                pdf.set_xy(x + 1.5, y + card_h - 5.6)
                pdf.cell(card_w - 3, 3, visual(f'توريد +{int(p["restock"]):,}'),
                         align='C')
            x += card_w + gap

        if args.tables:
            detail_table(pdf, label, items, W, H, margin)

    if args.tables:
        restock_pages(pdf, products, W, H, margin)

    out = args.out or os.path.join(
        REPORTS,
        f'stock-top100-per-platform-{args.month}.pdf' if not windowed else
        f'affiliate-top{args.per_platform}-{args.days}days-{args.month}.pdf')
    pdf.output(out)
    print(f'📄 {out}')
    print('منصات:', ', '.join(f'{label} {len(by_plat.get(code, []))}' for code, label in PLATFORMS))


if __name__ == '__main__':
    main()
