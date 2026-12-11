#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""الأكثر مبيعًا لكل منصة — تقرير PDF عربي (RTL).

المصدر: data/_sales_by_product.json
        (بيتولّد من .github/workflows/sb-sales.yml عن طريق قراءة
         app_docs → orders.json من Supabase، وتجميعه بدون أي بيانات عملاء)

    python tools/best_sellers_pdf.py
    python tools/best_sellers_pdf.py --top 8 --out reports/best-sellers.pdf
"""
from __future__ import annotations

import argparse
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from stock_range_pdf import Report, fmt, NAVY, INK, MUTED, GREEN, RED, AMBER, SOFT  # noqa: E402

PLAT_AR = {
    'safqa': 'صفقة', 'vendoor': 'فين-دور', 'timehand': 'تايم هاند',
    'm5zoon': 'مخزون', 'shopmart': 'شوب مارت', 'angazny': 'أنجزني',
    'manual': 'إدخال يدوي', 'cezma': 'سيزما', 'g2g': 'G2G', 'social': 'سوشيال',
}


def plat_name(p):
    return PLAT_AR.get(p, p)


def pct(a, b):
    return ('%d%%' % round(100.0 * a / b)) if b else '—'


def load(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def build(data, out_path, top_n):
    rows = data['rows']
    plats = data['platforms']
    total_orders = data['n_orders']
    st = data['status_all']
    delivered = sum(p['delivered'] for p in plats.values())
    dead = sum(p['dead'] for p in plats.values())
    delivered_rev = sum(p.get('delivered_rev', 0) for p in plats.values())

    by_plat = {}
    for r in rows:
        by_plat.setdefault(r['plat'], []).append(r)
    for p in by_plat:
        by_plat[p].sort(key=lambda r: (-r['delivered_qty'], -r['qty'], -r['revenue']))

    order = sorted(plats, key=lambda p: (-plats[p]['delivered'], -plats[p]['orders']))

    meta = {'footer': 'Daily Store — تقرير المبيعات — المصدر: app_docs/orders.json — %s'
                      % data['at'][:10]}
    pdf = Report(meta)
    pdf.set_auto_page_break(auto=False)
    pdf.add_page()

    # ---------- الغلاف ----------
    pdf.band(0, 24)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', '', 18)
    pdf.set_xy(12, 4)
    pdf.cell(186, 9, 'المنتجات الأكثر مبيعًا لكل منصة', align='R')
    pdf.set_font('Amiri', '', 9)
    pdf.set_text_color(205, 213, 224)
    pdf.set_xy(12, 13.5)
    pdf.cell(186, 6, '%d طلب · %d منصة · تجميع بتاريخ %s' % (total_orders, len(plats), data['at'][:10]),
             align='R')

    y = 32
    w = (186 - 4 * 3) / 5
    kpis = [
        (fmt(total_orders), 'إجمالي الطلبات', NAVY),
        (fmt(delivered), 'اتسلّم فعلاً', GREEN),
        (fmt(dead), 'ملغي / مرتجع', RED),
        (pct(delivered, total_orders), 'نسبة التسليم', AMBER),
        (fmt(delivered_rev) + ' ج', 'إيراد المسلَّم', NAVY),
    ]
    for i, (val, label, color) in enumerate(reversed(kpis)):
        pdf.kpi(12 + (w + 3) * i, y, w, val, label, color)
    y += 24

    # ---------- ملخص المنصات ----------
    pdf.sec(y, 'ملخص المنصات', '%d منصة' % len(plats))
    cols = [('المنصة', 40), ('طلبات', 20), ('اتسلّم', 20), ('ملغي/مرتجع', 26),
            ('كمية', 20), ('إيراد (ج)', 32), ('أعلى منتج', 28)]
    trows = []
    for p in order:
        s = plats[p]
        best = by_plat.get(p, [{}])
        bn = best[0].get('name', '—') if best else '—'
        trows.append([plat_name(p), fmt(s['orders']), (fmt(s['delivered']), GREEN),
                      (fmt(s['dead']), RED), fmt(s['qty']), fmt(s['revenue']), bn[:22]])
    trows.append([('الإجمالي', INK), ('%d' % total_orders), (fmt(delivered), GREEN),
                  (fmt(dead), RED), fmt(sum(s['qty'] for s in plats.values())),
                  fmt(sum(s['revenue'] for s in plats.values())), ''])
    y = pdf.table(y + 9, cols, trows, sizes=[7.4] * 6 + [6.2],
                  aligns=['R', 'C', 'C', 'C', 'C', 'C', 'R'])

    # ---------- ملاحظة المصدر ----------
    pdf.set_font('Amiri', '', 7.6)
    pdf.set_text_color(*MUTED)
    pdf.set_xy(12, y + 3)
    pdf.multi_cell(186, 5.4,
                   'الترتيب معتمد على الطلبات اللي حالتها "اتسلّم" الأول، وبعدها الكمية المطلوبة. '
                   'جدول الطلبات الفعلي في قاعدة البيانات (public.orders) فاضي — الأرقام دي جاية من أرشيف الطلبات '
                   'المحفوظ في app_docs/orders.json.', align='R')

    # ---------- تفصيل كل منصة ----------
    for p in order:
        lst = by_plat.get(p, [])
        if not lst:
            continue
        if y > 200:
            pdf.add_page()
            y = 18
        else:
            y += 12
        s = plats[p]
        pdf.sec(y, 'منصة %s' % plat_name(p),
                '%d طلب · %d اتسلّم · إيراد %s ج' % (s['orders'], s['delivered'], fmt(s['revenue'])))
        cols = [('#', 8), ('المنتج', 84), ('طلبات', 18), ('كمية', 18),
                ('اتسلّم', 18), ('إيراد (ج)', 24), ('إلغاء', 20)]
        trows = []
        for i, r in enumerate(lst[:top_n], 1):
            trows.append([
                str(i), r['name'][:64], fmt(r['orders']), fmt(r['qty']),
                (fmt(r['delivered_qty']), GREEN if r['delivered_qty'] else RED),
                fmt(r['revenue']), pct(r['dead'], r['orders']),
            ])
        y = pdf.table(y + 9, cols, trows, sizes=[6.8] * 6 + [6.6],
                      aligns=['C', 'R', 'C', 'C', 'C', 'C', 'C'])

    # ---------- الأفضل على مستوى المتجر ----------
    agg = {}
    for r in rows:
        a = agg.setdefault(r['name'], {'dq': 0, 'q': 0, 'n': 0, 'rev': 0, 'dead': 0, 'plats': set()})
        a['dq'] += r['delivered_qty']; a['q'] += r['qty']; a['n'] += r['orders']
        a['rev'] += r['revenue']; a['dead'] += r['dead']; a['plats'].add(plat_name(r['plat']))
    top_all = sorted(agg.items(), key=lambda kv: (-kv[1]['dq'], -kv[1]['q'], -kv[1]['rev']))[:15]
    if y > 180:
        pdf.add_page()
        y = 18
    else:
        y += 12
    pdf.sec(y, 'الأفضل على مستوى المتجر كله', 'أول %d منتج' % len(top_all))
    cols = [('#', 6), ('المنتج', 58), ('المنصات', 30), ('طلبات', 15), ('كمية', 15),
            ('اتسلّم', 15), ('إيراد (ج)', 22), ('إلغاء', 17)]
    trows = []
    for i, (nm, a) in enumerate(top_all, 1):
        trows.append([str(i), nm[:60], '، '.join(sorted(a['plats']))[:26], fmt(a['n']), fmt(a['q']),
                      (fmt(a['dq']), GREEN if a['dq'] else RED), fmt(a['rev']), pct(a['dead'], a['n'])])
    y = pdf.table(y + 9, cols, trows, sizes=[6.8, 6.6, 6.4, 6.6, 6.6, 6.6, 6.6, 6.6],
                  aligns=['C', 'R', 'C', 'C', 'C', 'C', 'C', 'C'])

    pdf.output(out_path)
    return out_path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=os.path.join(ROOT, 'data', '_sales_by_product.json'))
    ap.add_argument('--top', type=int, default=8)
    ap.add_argument('--out', default=os.path.join(ROOT, 'reports', 'best-sellers-by-platform.pdf'))
    args = ap.parse_args()
    data = load(args.src)
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    build(data, args.out, args.top)
    print('PDF:', args.out)
    print('طلبات: %d | منصات: %d | صفوف: %d' % (data['n_orders'], len(data['platforms']), len(data['rows'])))


if __name__ == '__main__':
    main()
