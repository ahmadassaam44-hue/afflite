#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""تقرير ستوك المنتجات بين تاريخين كـ PDF عربي (RTL).

المصدر: data/stock_history.json  (لكل منتج: قائمة [تاريخ, كمية])
        data/stock_now.json      (أسماء المنتجات والمنصات والأسعار)

    python tools/stock_range_pdf.py --from 2026-12-05
    python tools/stock_range_pdf.py --from 2026-12-05 --to 2026-12-09 --top 80

المتطلبات: fpdf2 + uharfbuzz (لتشكيل العربي) + خط Amiri في tools/assets/.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fpdf import FPDF  # noqa: E402
from stock_pdf import ensure_font  # noqa: E402

NAVY = (19, 27, 38)
INK = (24, 28, 32)
MUTED = (110, 118, 128)
LINE = (214, 219, 226)
SOFT = (244, 246, 248)
GREEN = (12, 122, 85)
RED = (176, 40, 40)
AMBER = (150, 100, 10)
WHITE = (255, 255, 255)

PLAT_AR = {'safqa': 'صفقة', 'vendoor': 'فين-دور', 'timehand': 'تايم هاند',
           'm5zoon': 'مخزون', 'shopmart': 'شوب مارت', 'angazny': 'أنجزني',
           'g2g': 'G2G', 'social': 'سوشيال', 'mnfean': 'منفعان', 'gamsgo': 'جيمزجو',
           'noon': 'نون', 'jumia': 'جوميا', 'amazon': 'أمازون'}


def sgn(n):
    try:
        n = int(round(float(n)))
    except Exception:
        return '0'
    if n == 0:
        return '0'
    return ('+' if n > 0 else '-') + '{:,}'.format(abs(n))


def fmt(n):
    try:
        return '{:,}'.format(int(round(float(n))))
    except Exception:
        return '0'


class Report(FPDF):
    def __init__(self, meta):
        super().__init__(orientation='P', unit='mm', format='A4')
        self.meta = meta
        self.set_auto_page_break(auto=False)
        self.add_font('Amiri', '', ensure_font())
        self.set_font('Amiri', '', 9.5)
        try:
            self.set_text_shaping(True)     # تشكيل عربي + اتجاه RTL تلقائي
        except Exception:
            pass

    # ---------- عناصر ----------
    def band(self, y, h=20):
        self.set_fill_color(*NAVY)
        self.rect(0, y, 210, h, 'F')

    def header_block(self):
        self.band(0, 26)
        self.set_text_color(*WHITE)
        self.set_font('Amiri', '', 17)
        self.set_xy(12, 6)
        self.cell(186, 9, 'تقرير ستوك المنتجات', align='R')
        self.set_font('Amiri', '', 9.5)
        self.set_text_color(214, 222, 232)
        self.set_xy(12, 15)
        self.cell(186, 6, self.meta['subtitle'], align='R')
        self.set_y(32)

    def kpi(self, x, y, w, value, label, color):
        self.set_fill_color(*SOFT)
        self.set_draw_color(*LINE)
        self.rect(x, y, w, 17, 'DF')
        self.set_fill_color(*color)
        self.rect(x + w - 1.4, y, 1.4, 17, 'F')
        self.set_text_color(*INK)
        self.set_font('Amiri', '', 13)
        self.set_xy(x, y + 2.2)
        self.cell(w - 3, 7, value, align='C')
        self.set_text_color(*MUTED)
        self.set_font('Amiri', '', 7.6)
        self.set_xy(x, y + 9.6)
        self.cell(w - 3, 5, label, align='C')

    def sec(self, y, text, note=''):
        self.set_text_color(*INK)
        self.set_font('Amiri', '', 11.5)
        self.set_xy(12, y)
        self.cell(150, 7, text, align='R')
        if note:
            self.set_font('Amiri', '', 8)
            self.set_text_color(*MUTED)
            self.set_xy(12, y)
            self.cell(186, 7, note, align='L')

    def table(self, y, cols, rows, sizes=None, aligns=None, header_fill=NAVY):
        """cols: [(عنوان, عرض)] — الرسم من اليمين لليسار."""
        total_w = sum(c[1] for c in cols)
        x0 = 12 + (186 - total_w) / 2
        row_h = 6.2
        self.set_draw_color(*LINE)
        self.set_fill_color(*header_fill)
        self.set_text_color(*WHITE)
        self.set_font('Amiri', '', 7.8)
        x = x0 + total_w
        for i, (title, w) in enumerate(cols):
            x -= w
            self.rect(x, y, w, 7, 'DF')
            self.set_xy(x, y + 0.6)
            self.cell(w, 6, title, align='C')
        y += 7
        for ri, row in enumerate(rows):
            if y + row_h > 276:
                self.add_page()
                y = 18
                self.set_draw_color(*LINE)
                self.set_fill_color(*header_fill)
                self.set_text_color(*WHITE)
                self.set_font('Amiri', '', 7.8)
                x = x0 + total_w
                for title, w in cols:
                    x -= w
                    self.rect(x, y, w, 7, 'DF')
                    self.set_xy(x, y + 0.6)
                    self.cell(w, 6, title, align='C')
                y += 7
            fill = SOFT if ri % 2 == 0 else (255, 255, 255)
            self.set_fill_color(*fill)
            x = x0 + total_w
            for i, (title, w) in enumerate(cols):
                val, color = row[i] if isinstance(row[i], tuple) else (row[i], INK)
                x -= w
                self.rect(x, y, w, row_h, 'DF')
                size = (sizes[i] if sizes else 7.4)
                self.set_font('Amiri', '', size)
                self.set_text_color(*color)
                al = aligns[i] if aligns else 'C'
                self.set_xy(x, y + 0.9)
                self.cell(w, row_h - 1.6, str(val), align=al)
            y += row_h
        return y

    def footer(self):
        self.set_y(-12)
        self.set_draw_color(*LINE)
        self.line(12, 285, 198, 285)
        self.set_font('Amiri', '', 7.2)
        self.set_text_color(*MUTED)
        self.set_xy(12, 286)
        self.cell(120, 5, self.meta['footer'], align='R')
        self.set_xy(140, 286)
        self.cell(58, 5, 'صفحة %d' % self.page_no(), align='L')


def load(d_from, d_to, top_n):
    hist = json.load(open(os.path.join(ROOT, 'data', 'stock_history.json'), encoding='utf-8'))
    now = json.load(open(os.path.join(ROOT, 'data', 'stock_now.json'), encoding='utf-8'))
    meta = {}
    for r in now.get('rows', []):
        meta['%s#%s' % (r.get('plat'), r.get('id'))] = r

    all_dates = sorted({d for v in hist.values() for d, _q in v})
    dates = [d for d in all_dates if d >= d_from and (not d_to or d <= d_to)]
    if not dates:
        raise SystemExit('مفيش قراءات في المدى المطلوب')

    rows = []
    per_day = {d: {'total': 0, 'active': 0, 'zero': 0} for d in dates}
    per_plat = defaultdict(lambda: {d: 0 for d in dates})

    for key, points in hist.items():
        m = {}
        for d, q in points:
            if d in per_day:
                try:
                    m[d] = int(q)
                except Exception:
                    m[d] = 0
        if not m:
            continue
        first_d = next(d for d in dates if d in m)
        last_d = next(d for d in reversed(dates) if d in m)
        q0, q1 = m[first_d], m[last_d]
        info = meta.get(key, {})
        plat = key.split('#', 1)[0]
        rows.append({
            'key': key,
            'name': (info.get('name') or key).strip(),
            'plat': plat,
            'q0': q0, 'q1': q1, 'delta': q1 - q0,
            'vals': [m.get(d) for d in dates],
            'price': info.get('price') or 0,
        })
        for d in dates:
            if d in m:
                per_day[d]['total'] += m[d]
                per_day[d]['active'] += 1 if m[d] > 0 else 0
                per_day[d]['zero'] += 1 if m[d] == 0 else 0
                per_plat[plat][d] += m[d]

    changed = [r for r in rows if r['delta'] != 0]
    ups = [r for r in changed if r['delta'] > 0]
    downs = [r for r in changed if r['delta'] < 0]
    zeroed = [r for r in rows if r['q1'] == 0]
    zeroed_real = [r for r in zeroed if r['q0'] > 0]      # كان فيه ستوك ونزل لصفر
    zeroed_always = [r for r in zeroed if r['q0'] == 0]   # كان صفر من الأول
    movers = sorted(changed, key=lambda r: -abs(r['delta']))[:top_n]

    return {
        'dates': dates, 'rows': rows, 'per_day': per_day, 'per_plat': per_plat,
        'changed': changed, 'ups': ups, 'downs': downs, 'zeroed': zeroed, 'zeroed_real': zeroed_real, 'zeroed_always': zeroed_always, 'movers': movers,
        'last': dates[-1], 'first': dates[0],
    }


def short_date(d):
    return d[5:].replace('-', '/')


def build(data, out_path):
    dates = data['dates']
    first, last = data['first'], data['last']
    meta = {
        'subtitle': 'من %s إلى %s · %d قراءات · %s منتج' % (
            first, last, len(dates), fmt(len(data['rows']))),
        'footer': 'Daily Store — تقرير ستوك · المصدر: قراءات الستوك اليومية (data/stock_history.json)',
    }
    pdf = Report(meta)
    pdf.add_page()
    pdf.header_block()

    last_day = data['per_day'][last]
    y = 34
    w = (186 - 4 * 3) / 5
    kpis = [
        (fmt(last_day['total']), 'إجمالي الوحدات (%s)' % short_date(last), NAVY),
        (fmt(len(data['changed'])), 'منتج اتغير ستوكه', AMBER),
        (fmt(len(data['downs'])), 'منتج نزل', RED),
        (fmt(len(data['ups'])), 'منتج طلع', GREEN),
        (fmt(len(data['zeroed_real'])), 'منتج نزل لصفر', RED),
    ]
    for i, (val, label, color) in enumerate(reversed(kpis)):   # RTL: الأول يمين
        pdf.kpi(12 + (w + 3) * i, y, w, val, label, color)
    y += 24

    # 1) الإجمالي اليومي
    pdf.sec(y, 'الإجمالي اليومي')
    y += 8
    rows = []
    for d in dates:
        p = data['per_day'][d]
        rows.append([d, fmt(p['total']), fmt(p['active']), fmt(p['zero'])])
    y = pdf.table(y, [('التاريخ', 40), ('إجمالي الوحدات', 44), ('منتجات عليها ستوك', 50), ('منتجات صفر', 40)],
                  rows, aligns=['C', 'C', 'C', 'C'])
    y += 8

    # 2) حسب المنصة
    pdf.sec(y, 'الستوك حسب المنصة')
    y += 8
    cols = [('المنصة', 26)] + [(short_date(d), 17) for d in dates] + [('الفرق', 20)]
    rows = []
    plats = sorted(data['per_plat'].keys(), key=lambda p: -data['per_plat'][p][last])
    for p in plats:
        vals = [data['per_plat'][p][d] for d in dates]
        delta = vals[-1] - vals[0]
        rows.append([PLAT_AR.get(p, p)]
                    + [(fmt(v), INK) for v in vals]
                    + [((sgn(delta)), GREEN if delta > 0 else (RED if delta < 0 else MUTED))])
    tot = [sum(data['per_plat'][p][d] for p in data['per_plat']) for d in dates]
    rows.append([('الإجمالي', INK)] + [(fmt(v), INK) for v in tot]
                + [((sgn(tot[-1] - tot[0])), GREEN if tot[-1] > tot[0] else (RED if tot[-1] < tot[0] else MUTED))])
    y = pdf.table(y, cols, rows, sizes=[7.4] + [7.0] * len(dates) + [7.2])

    # ملاحظة عن المنصات اللي اختفت قراءاتها في آخر الفترة
    gone = [p for p in data['per_plat']
            if data['per_plat'][p][last] == 0 and sum(data['per_plat'][p][d] for d in dates[:-1]) > 0]
    if gone:
        names = '، '.join(PLAT_AR.get(p, p) for p in gone)
        missing = [d for d in dates if all(data['per_plat'][p][d] == 0 for p in gone)]
        span = ('من %s لـ %s' % (short_date(missing[0]), short_date(missing[-1]))) if len(missing) > 1 else ('يوم %s' % short_date(missing[0]))
        pdf.set_font('Amiri', '', 7.6)
        pdf.set_text_color(*MUTED)
        pdf.set_xy(12, y + 3)
        pdf.multi_cell(186, 5.5, 'ملاحظة: منصة %s مفيش لها قراءات %s، عشان كده إجمالي الوحدات نزل — مش لأنه اتباع.'
                      % (names, span), align='R')

    # 3) أكبر التغييرات
    pdf.add_page()
    pdf.sec(18, 'أكبر %d تغيير في الستوك' % len(data['movers']), 'مرتّبة حسب حجم التغيير')
    cols = [('#', 8), ('المنتج', 62), ('المنصة', 20)] + [(short_date(d), 14) for d in dates] + [('الفرق', 16)]
    rows = []
    for i, r in enumerate(data['movers'], 1):
        vals = [('—' if v is None else fmt(v), INK) for v in r['vals']]
        d = r['delta']
        rows.append([str(i), r['name'][:52], PLAT_AR.get(r['plat'], r['plat'])] + vals
                    + [((sgn(d)), GREEN if d > 0 else RED)])
    y = pdf.table(18 + 9, cols, rows, sizes=[6.6, 6.5, 6.5] + [6.4] * len(dates) + [6.8],
                  aligns=['C', 'R', 'C'] + ['C'] * len(dates) + ['C'])

    # 4) اللي نزل لصفر خلال الفترة
    real = sorted(data['zeroed_real'], key=lambda r: -r['q0'])
    if real:
        if y > 200:
            pdf.add_page()
            y = 18
        else:
            y += 10
        pdf.sec(y, 'منتجات نزلت لصفر خلال الفترة', '%d منتج' % len(real))
        cols = [('#', 8), ('المنتج', 96), ('المنصة', 26), ('كان', 22), ('بقى', 18), ('نزل بـ', 24)]
        rows = []
        for i, r in enumerate(real[:150], 1):
            rows.append([str(i), r['name'][:72], PLAT_AR.get(r['plat'], r['plat']),
                         fmt(r['q0']), ('0', RED), (sgn(-r['q0']), RED)])
        y = pdf.table(y + 9, cols, rows, sizes=[6.6, 6.5, 6.5, 6.5, 6.5, 6.5],
                      aligns=['C', 'R', 'C', 'C', 'C', 'C'])
        if data['zeroed_always']:
            pdf.set_font('Amiri', '', 7.6)
            pdf.set_text_color(*MUTED)
            pdf.set_xy(12, y + 3)
            pdf.cell(186, 6, 'وفيه كمان %s منتج ستوكهم كان صفر من أول الفترة' % fmt(len(data['zeroed_always'])), align='R')

    pdf.output(out_path)
    return out_path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--from', dest='d_from', default='2026-12-05')
    ap.add_argument('--to', dest='d_to', default='')
    ap.add_argument('--top', type=int, default=80)
    ap.add_argument('--out', default='')
    args = ap.parse_args()

    data = load(args.d_from, args.d_to, args.top)
    out = args.out or os.path.join(ROOT, 'reports', 'stock-%s_%s.pdf' % (data['first'], data['last']))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    build(data, out)
    print('PDF:', out)
    print('أيام:', data['dates'])
    print('منتجات: %d | اتغير: %d | نزل: %d | طلع: %d | صفر: %d' % (
        len(data['rows']), len(data['changed']), len(data['downs']), len(data['ups']), len(data['zeroed'])))


if __name__ == '__main__':
    main()
