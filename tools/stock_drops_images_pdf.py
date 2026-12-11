#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""أكتر 100 منتج نقص ستوكه في كل منصة — بالصور + الستوك اللي كان واللي بقى.

المصادر: data/stock_history.json · data/stock_now.json · reports/img/<plat>/<id>.jpg

    python tools/stock_drops_images_pdf.py
    python tools/stock_drops_images_pdf.py --top 100 --from 2026-12-05
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from stock_range_pdf import Report, fmt, NAVY, INK, MUTED, GREEN, RED, AMBER, SOFT, LINE  # noqa: E402
from stock_drops_pdf import PLAT_AR, DEFAULT_PLATS, dm  # noqa: E402

IMG_DIR = os.path.join(ROOT, 'reports', 'img')
EXTS = ('.jpg', '.jpeg', '.png', '.webp')


def find_image(plat, pid):
    for ext in EXTS:
        p = os.path.join(IMG_DIR, plat, pid + ext)
        if os.path.exists(p):
            return p
    return None


def collect(d_from, plats):
    hist = json.load(open(os.path.join(ROOT, 'data', 'stock_history.json'), encoding='utf-8'))
    now = json.load(open(os.path.join(ROOT, 'data', 'stock_now.json'), encoding='utf-8'))
    meta = {'%s#%s' % (r.get('plat'), r.get('id')): r for r in now.get('rows', [])}
    dates = [d for d in sorted({x for v in hist.values() for x, _q in v}) if d >= d_from]

    out = defaultdict(list)
    stats = defaultdict(lambda: {'n': 0, 'drop': 0, 'zero': 0, 'q0': 0, 'q1': 0})
    for key, pts in hist.items():
        plat = key.split('#', 1)[0]
        if plat not in plats:
            continue
        m = {d: q for d, q in pts if d in dates}
        if len(m) < 2:
            continue
        ds = [d for d in dates if d in m]
        q0, q1 = m[ds[0]], m[ds[-1]]
        st = stats[plat]
        st['n'] += 1
        st['q0'] += q0
        st['q1'] += q1
        if q1 == 0:
            st['zero'] += 1
        if q1 >= q0:
            continue
        pid = key.split('#', 1)[1]
        info = meta.get(key) or {}
        out[plat].append({
            'id': pid, 'q0': q0, 'q1': q1, 'drop': q0 - q1,
            'pct': (100.0 * (q0 - q1) / q0) if q0 else 0.0,
            'name': (info.get('name') or pid).strip(),
            'price': info.get('price') or '',
            'img': find_image(plat, pid),
            'vals': [m.get(d) for d in dates],
        })
        st['drop'] += q0 - q1
    for p in out:
        out[p].sort(key=lambda r: -r['drop'])
    return out, stats, dates


class CardReport(Report):
    def card(self, x, y, w, h, item, rank):
        self.set_draw_color(*LINE)
        self.set_fill_color(255, 255, 255)
        self.rect(x, y, w, h, 'DF')

        box_w, box_h = w - 6, 21
        bx, by = x + 3, y + 3
        self.set_fill_color(*SOFT)
        self.rect(bx, by, box_w, box_h, 'F')

        if item['img']:
            try:
                from PIL import Image
                with Image.open(item['img']) as im:
                    iw, ih = im.size
                scale = min(box_w / iw, box_h / ih)
                dw, dh = iw * scale, ih * scale
                self.image(item['img'], bx + (box_w - dw) / 2, by + (box_h - dh) / 2, dw, dh)
            except Exception:
                self.placeholder(bx, by, box_w, box_h)
        else:
            self.placeholder(bx, by, box_w, box_h)

        # الترتيب
        self.set_font('Amiri', '', 6.2)
        self.set_text_color(*MUTED)
        self.set_xy(x + w - 9, y + 1.2)
        self.cell(6, 3, str(rank), align='L')

        # الاسم
        self.set_font('Amiri', '', 5.9)
        self.set_text_color(*INK)
        self.set_xy(x + 2, y + 24.6)
        name = item['name']
        n_chars = max(14, int((w - 6) / 1.35))
        if len(name) > n_chars:
            name = name[:n_chars - 1] + '…'
        self.cell(w - 4, 3.4, name, align='R')

        # الستوك: كان → بقى
        self.set_font('Amiri', '', 6.6)
        self.set_text_color(*MUTED)
        self.set_xy(x + 2, y + 28.4)
        self.cell(w - 4, 3.4, 'كان', align='R')
        self.set_xy(x + 2, y + 28.4)
        self.set_text_color(*INK)
        self.cell(w - 4, 3.4, fmt(item['q0']), align='C')

        self.set_text_color(*MUTED)
        self.set_xy(x + 2, y + 31.8)
        self.cell(w - 4, 3.4, 'بقى', align='R')
        self.set_xy(x + 2, y + 31.8)
        if item['q1'] == 0:
            self.set_text_color(*RED)
            self.cell(w - 4, 3.4, 'خلص', align='C')
        else:
            self.set_text_color(*AMBER if item['q1'] <= 5 else INK)
            self.cell(w - 4, 3.4, fmt(item['q1']), align='C')

        # النقص
        self.set_font('Amiri', '', 7.4)
        self.set_text_color(*RED)
        self.set_xy(x + 2, y + h - 5.4)
        self.cell(w - 4, 4.2, '−' + fmt(item['drop']), align='L')

    def placeholder(self, x, y, w, h):
        self.set_draw_color(*LINE)
        self.set_text_color(*MUTED)
        self.set_font('Amiri', '', 5.4)
        self.set_xy(x, y + h / 2 - 2)
        self.cell(w, 4, 'مفيش صورة', align='C')


def build(data, stats, dates, out_path, top_n, plats):
    first, last = dates[0], dates[-1]
    meta = {'footer': 'Daily Store — نقص الستوك بالصور — المصدر: stock_history.json — %s' % last}
    pdf = CardReport(meta)
    pdf.set_auto_page_break(auto=False)
    pdf.add_page()

    pdf.band(0, 24)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', '', 18)
    pdf.set_xy(12, 4)
    pdf.cell(186, 9, 'أكتر %d منتج نقص ستوكه في كل منصة — بالصور' % top_n, align='R')
    pdf.set_font('Amiri', '', 9)
    pdf.set_text_color(205, 213, 224)
    pdf.set_xy(12, 13.5)
    pdf.cell(186, 6, 'من %s لـ %s · %d قراءة · كان ← بقى' % (dm(first), dm(last), len(dates)), align='R')

    # ملخص
    y = 32
    tot = sum(sum(r['drop'] for r in data.get(p, [])) for p in plats)
    w = (186 - 3 * 3) / 4
    kpis = [
        (fmt(tot), 'وحدة نقصت', NAVY),
        (fmt(sum(len(data.get(p, [])) for p in plats)), 'منتج نزل ستوكه', AMBER),
        (fmt(sum(1 for p in plats for r in data.get(p, []) if r['q1'] == 0)), 'خلص من الستوك', RED),
        (fmt(len(plats)), 'منصة', NAVY),
    ]
    for i, (val, label, color) in enumerate(reversed(kpis)):
        pdf.kpi(12 + (w + 3) * i, y, w, val, label, color)
    y += 22

    cols = [('المنصة', 34), ('منتجات', 20), ('منها نزل', 22), ('كمية نقصت', 28), ('خلص صفر', 24), ('ستوك البداية', 34)]
    rows = []
    for p in plats:
        st = stats.get(p) or {}
        rows.append([PLAT_AR.get(p, p), fmt(st.get('n', 0)), (fmt(len(data.get(p, []))), AMBER),
                     (fmt(st.get('drop', 0)), RED), (fmt(st.get('zero', 0)), RED), fmt(st.get('q0', 0))])
    y = pdf.table(y, cols, rows, sizes=[8] * 6, aligns=['R', 'C', 'C', 'C', 'C', 'C'])

    pdf.set_font('Amiri', '', 7.4)
    pdf.set_text_color(*MUTED)
    pdf.set_xy(12, y + 2)
    pdf.multi_cell(186, 5, 'الترتيب بأكبر نقص في الوحدات من أول قراءة لآخر قراءة. "خلص" معناه آخر ستوك = صفر.', align='R')

    # أعلى 8 على مستوى المتجر كله (تمهيدي في الغلاف)
    all_items = sorted((it for p in plats for it in data.get(p, [])), key=lambda r: -r['drop'])[:8]
    cw, ch, gap = 45, 40, 2.0
    per_row = 4
    if all_items:
        pdf.sec(y + 8, 'أعلى 8 على مستوى المتجر كله', 'بالوحدات')
        y2 = y + 17
        for i, item in enumerate(all_items):
            row, col = divmod(i, per_row)
            x = 12 + (186 - (per_row * cw + (per_row - 1) * gap)) / 2 + (per_row - 1 - col) * (cw + gap)
            pdf.card(x, y2 + row * (ch + gap), cw, ch, item, i + 1)

    # كروت لكل منصة
    for p in plats:
        lst = data.get(p, [])[:top_n]
        if not lst:
            continue
        pdf.add_page()
        pdf.band(0, 14)
        pdf.set_text_color(255, 255, 255)
        pdf.set_font('Amiri', '', 12)
        pdf.set_xy(12, 3.4)
        pdf.cell(120, 7, 'منصة %s — أكتر %d منتج نقص' % (PLAT_AR.get(p, p), len(lst)), align='R')
        pdf.set_font('Amiri', '', 8)
        pdf.set_text_color(200, 209, 220)
        pdf.set_xy(120, 3.4)
        pdf.cell(78, 7, 'إجمالي النقص %s وحدة' % fmt(sum(r['drop'] for r in lst)), align='L')

        y = 20
        n = 0
        while n < len(lst):
            row_items = lst[n:n + per_row]
            for i, item in enumerate(row_items):
                x = 12 + (186 - (per_row * cw + (per_row - 1) * gap)) / 2 + (per_row - 1 - i) * (cw + gap)
                pdf.card(x, y, cw, ch, item, n + i + 1)
            n += per_row
            y += ch + gap
            if n < len(lst) and y + ch > 282:
                pdf.add_page()
                y = 18

    pdf.output(out_path)
    return out_path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--from', dest='d_from', default='2026-12-05')
    ap.add_argument('--to', dest='d_to', default='')
    ap.add_argument('--top', type=int, default=100)
    ap.add_argument('--plats', default=','.join(DEFAULT_PLATS))
    ap.add_argument('--out', default='')
    args = ap.parse_args()

    plats = [p.strip() for p in args.plats.split(',') if p.strip()]
    data, stats, dates = collect(args.d_from, plats)
    dates = [d for d in dates if not args.d_to or d <= args.d_to]
    out = args.out or os.path.join(ROOT, 'reports', 'stock-drops-images-%s_%s.pdf' % (dates[0], dates[-1]))
    build(data, stats, dates, out, args.top, plats)
    print('PDF:', out)
    for p in plats:
        lst = data.get(p, [])[:args.top]
        with_img = sum(1 for r in lst if r['img'])
        print('%-9s %3d كارت | بصور %3d | من غير صورة %2d | نقص %6d | خلص %d'
              % (p, len(lst), with_img, len(lst) - with_img,
                 sum(r['drop'] for r in lst), sum(1 for r in lst if r['q1'] == 0)))


if __name__ == '__main__':
    main()
