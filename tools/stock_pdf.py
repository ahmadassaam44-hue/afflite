#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""تقرير نقص الستوك كـ PDF عربي (RTL) من ملف CSV اللي بيطلعه `tools/stock_drop.py`.

    python tools/stock_pdf.py                                  # أكبر 60 + اللي صفّروا
    python tools/stock_pdf.py --top 60 --csv reports/stock-drop-2026-12-05_2026-12-06.csv

المتطلبات: fpdf2 + arabic-reshaper + خط عربي TTF (بيتنزّل مرة واحدة من GitHub لو مش موجود).
"""
from __future__ import annotations

import argparse
import csv
import glob
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT_PATH = os.path.join(ROOT, 'tools', 'assets', 'Amiri-Regular.ttf')
FONT_REMOTE = 'ofl/amiri/Amiri-Regular.ttf'

from fpdf import FPDF  # noqa: E402
import arabic_reshaper  # noqa: E402

MIRROR = {'(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{',
          '<': '>', '>': '<', '«': '»', '»': '«'}
NAVY = (31, 42, 68)
DARK_RED = (122, 31, 31)
GREY_LINE = (200, 205, 214)


def ensure_font():
    """خط Amiri (تغطية عربي كاملة + أرقام ولاتيني) — بيتنزّل من GitHub مرة واحدة."""
    if os.path.isfile(FONT_PATH) and os.path.getsize(FONT_PATH) > 100000:
        return FONT_PATH
    os.makedirs(os.path.dirname(FONT_PATH), exist_ok=True)
    try:
        out = subprocess.run(['gh', 'api', '-H', 'Accept: application/vnd.github.raw',
                              f'repos/google/fonts/contents/{FONT_REMOTE}'],
                             capture_output=True, check=True).stdout
        with open(FONT_PATH, 'wb') as fh:
            fh.write(out)
    except Exception as exc:                      # لو التنزيل فشل نكمل بخط النظام لو موجود
        print('⚠️ تعذّر تنزيل الخط:', str(exc)[:120], file=sys.stderr)
        for cand in ('/tmp/Amiri-Regular.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'):
            if os.path.isfile(cand):
                return cand
        raise
    return FONT_PATH


def _kind(ch):
    return 'ar' if (0x0600 <= ord(ch) <= 0x06FF or 0xFB50 <= ord(ch) <= 0xFEFF) else 'lat'


def _is_ar_letter(ch):
    cp = ord(ch)
    return (0x0621 <= cp <= 0x064A) or (0x0660 <= cp <= 0x06D3) or (0xFB50 <= cp <= 0xFEFF)


def _char_runs(text):
    runs = []
    for ch in text:
        k = 'ar' if _is_ar_letter(ch) else 'lat'
        if runs and runs[-1][0] == k:
            runs[-1][1].append(ch)
        else:
            runs.append([k, [ch]])
    return [(k, ''.join(parts)) for k, parts in runs]


def _visual_word(word):
    """كلمة واحدة: نقلب ترتيب مقاطعها ونشكّل العربي بس."""
    out = []
    for kind, chunk in _char_runs(word):
        if kind == 'ar':
            out.append(''.join(MIRROR.get(c, c) for c in arabic_reshaper.reshape(chunk))[::-1])
        else:
            out.append(''.join(MIRROR.get(c, c) for c in chunk))
    return ''.join(reversed(out))


def visual(text):
    """يرتّب النص بصريًا للعرض من اليمين لليسار.

    الكلمات بتتجمّع في مقاطع حسب نوعها، وترتيب المقاطع بيتقلب، والعربي بيتقلب
    حروفه وكلماته، واللاتيني/الأرقام بتفضل بترتيبها الطبيعي (bidi سليم).
    """
    s = str(text or '')
    if not s.strip():
        return ''
    runs = []
    for word in s.split(' '):
        kind = 'ar' if any(_is_ar_letter(c) for c in word) else 'lat'
        if runs and runs[-1][0] == kind:
            runs[-1][1].append(word)
        else:
            runs.append([kind, [word]])

    out = []
    for kind, words in runs:
        if kind == 'ar':
            out.append(' '.join(_visual_word(w) for w in reversed(words)))
        else:
            out.append(' '.join(_visual_word(w) if any(_is_ar_letter(c) for c in w)
                                else ''.join(MIRROR.get(c, c) for c in w) for w in words))
    return ' '.join(reversed(out))


class Report(FPDF):
    def __init__(self, day_from, day_to, top_n):
        super().__init__(orientation='P', unit='mm', format='A4')
        self.day_from, self.day_to, self.top_n = day_from, day_to, top_n
        self.set_auto_page_break(True, margin=12)
        self.set_margins(10, 10, 10)
        self.add_font('Amiri', '', ensure_font())
        self.set_text_shaping(False)      # التشكيل بنعمله بنفسنا (arabic_reshaper)

    def rtl_cell(self, x, y, w, h, text, size=8, align='R', color=(0, 0, 0), fill=False, border=True):
        self.set_font('Amiri', size=size)
        self.set_text_color(*color)
        if fill:
            self.set_fill_color(*fill if isinstance(fill, tuple) else (255, 255, 255))
        self.set_xy(x, y)
        self.cell(w, h, visual(text), border=1 if border else 0, align=align,
                  fill=bool(fill), new_x='RIGHT', new_y='TOP')

    def footer(self):
        self.set_y(-12)
        self.set_font('Amiri', size=7)
        self.set_text_color(120, 120, 120)
        self.cell(0, 6, visual(f'صفحة {self.page_no()} — تقرير ستوك المنتجات'), align='C')


def build(rows, zeros, out_path, day_from, day_to, top_n):
    pdf = Report(day_from, day_to, top_n)
    pdf.add_page()

    title = f'أكبر {top_n} منتج نقص ستوكه'
    pdf.set_font('Amiri', size=20)
    pdf.set_text_color(*NAVY)
    pdf.cell(0, 11, visual(title), align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('Amiri', size=10)
    pdf.set_text_color(70, 70, 70)
    pdf.cell(0, 7, visual(f'مقارنة الستوك: من {day_from} إلى {day_to} — كل المنصات'),
             align='R', new_x='LMARGIN', new_y='NEXT')
    total = int(sum(-float(r['الفرق']) for r in rows))
    pdf.cell(0, 7, visual(f'إجمالي المنتجات اللي نقص ستوكها: {len(rows)} منتج — بنقص {total} قطعة'),
             align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.cell(0, 7, visual('المصدر: ملف stock_history.json — قراءة مسجّلة لكل منتج كل يوم'),
             align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.ln(3)

    cols = [('نقص %', 17, 'C'), ('الفرق', 17, 'C'), ('النهارده', 19, 'C'), ('أمس', 16, 'C'),
            ('المصدر', 21, 'C'), ('المنتج', 76, 'R'), ('#', 8, 'C')]
    right = pdf.w - pdf.r_margin
    head_h, row_h = 8, 6.2

    def draw_head(y):
        x = right
        pdf.set_fill_color(*NAVY)
        for label, w, _a in cols:
            x -= w
            pdf.rtl_cell(x, y, w, head_h, label, size=9, align='C', color=(255, 255, 255), fill=NAVY)
        return y + head_h

    y = draw_head(pdf.get_y())
    for i, r in enumerate(rows, 1):
        if y + row_h > pdf.h - 16:
            pdf.add_page()
            y = draw_head(pdf.get_y())
        fill = (244, 246, 250) if i % 2 == 0 else (255, 255, 255)
        name = (r['المنتج'] or '').strip() or f"منتج {r['الكود']}"
        vals = [f"{r['نسبة النقص %']}%", str(r['الفرق']), str(r['ستوك 2026-12-06']),
                str(r['ستوك 2026-12-05']), r['المصدر'].title(), name, str(i)]
        x = right
        for (label, w, al), val in zip(cols, vals):
            x -= w
            size = 8 if label == 'المنتج' else 8.5
            pdf.rtl_cell(x, y, w, row_h, val, size=size, align=('R' if label == 'المنتج' else al),
                         color=(0, 0, 0), fill=fill)
        y += row_h

    # جدول اللي صفّروا
    if zeros:
        pdf.set_y(y + 10)
        if pdf.get_y() + 45 > pdf.h - 16:
            pdf.add_page()
        pdf.set_font('Amiri', size=13)
        pdf.set_text_color(*DARK_RED)
        pdf.cell(0, 8, visual(f'اللي كان فيهم ستوك وصفّروا — {len(zeros)} منتجات'), align='R',
                 new_x='LMARGIN', new_y='NEXT')
        zcols = [('الفرق', 18, 'C'), ('النهارده', 19, 'C'), ('كان', 16, 'C'),
                 ('المصدر', 21, 'C'), ('المنتج', 96, 'R'), ('#', 8, 'C')]
        y = pdf.get_y()
        x = right
        pdf.set_fill_color(*DARK_RED)
        for label, w, _a in zcols:
            x -= w
            pdf.rtl_cell(x, y, w, head_h, label, size=9, align='C', color=(255, 255, 255), fill=DARK_RED)
        y += head_h
        for i, r in enumerate(zeros, 1):
            if y + row_h > pdf.h - 16:
                pdf.add_page()
                y = pdf.get_y()
                x = right
                for label, w, _a in zcols:
                    x -= w
                    pdf.rtl_cell(x, y, w, head_h, label, size=9, align='C', color=(255, 255, 255), fill=DARK_RED)
                y += head_h
            fill = (253, 243, 243) if i % 2 == 0 else (255, 255, 255)
            name = (r['المنتج'] or '').strip() or r['الكود']
            vals = [str(r['الفرق']), '0', str(r['ستوك 2026-12-05']), r['المصدر'].title(), name, str(i)]
            x = right
            for (label, w, al), val in zip(zcols, vals):
                x -= w
                pdf.rtl_cell(x, y, w, row_h, val, size=8,
                             align=('R' if label == 'المنتج' else al), fill=fill)
            y += row_h
        pdf.set_y(y + 4)

    pdf.set_y(pdf.get_y() + 8)
    pdf.set_font('Amiri', size=8)
    pdf.set_text_color(110, 110, 110)
    pdf.multi_cell(0, 5.5, visual('التقرير الكامل والملف النصي موجودين في مجلد reports — '
                                  'والسجل اليومي لكل منتج محفوظ في ملفات البيانات'),
                   align='R')

    pdf.output(out_path)
    return out_path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--csv', default='')
    ap.add_argument('--top', type=int, default=60)
    ap.add_argument('--out', default='')
    args = ap.parse_args()

    csv_path = args.csv
    if not csv_path:
        files = sorted(glob.glob(os.path.join(ROOT, 'reports', 'stock-drop-*.csv')))
        if not files:
            print('مفيش CSV — شغّل tools/stock_drop.py الأول')
            sys.exit(1)
        csv_path = files[-1]

    with open(csv_path, encoding='utf-8-sig') as fh:
        rows = list(csv.DictReader(fh))
    if not rows:
        print('الـCSV فاضي')
        sys.exit(1)

    base = os.path.basename(csv_path)[len('stock-drop-'):-4]
    day_from, day_to = (base.split('_', 1) + [''])[:2] if '_' in base else ('', '')
    col_from = f'ستوك {day_from}'
    for r in rows:                        # نوحّد أسماء الأعمدة لو الملف بتاريخ تاني
        r['ستوك 2026-12-05'] = r.get(col_from, r.get('ستوك 2026-12-05', ''))
        r['ستوك 2026-12-06'] = r.get(f'ستوك {day_to}', r.get('ستوك 2026-12-06', ''))

    top = rows[:args.top]
    zeros = [r for r in rows if str(r['ستوك 2026-12-06']).strip() in ('0', '0.0')]
    out = args.out or os.path.join(ROOT, 'reports', f'stock-drop-{day_from}_{day_to}.pdf')
    build(top, zeros, out, day_from, day_to, args.top)
    print(f'📄 {out}')


if __name__ == '__main__':
    main()
