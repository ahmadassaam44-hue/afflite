#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""المنتجات اللي ستوكها نقص من 05-12-2026 — أكتر 100 منتج في كل منصة (PDF عربي RTL).

المصدر: data/stock_history.json (قراءات الستوك اليومية) + data/stock_now.json (الأسماء)

    python tools/stock_drops_pdf.py
    python tools/stock_drops_pdf.py --top 100 --from 2026-12-05 --plats timehand,angazny,vendoor,shopmart
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from stock_range_pdf import Report, fmt, sgn, short_date, NAVY, INK, MUTED, GREEN, RED, AMBER, SOFT  # noqa: E402

PLAT_AR = {'vendoor': 'فين-دور', 'angazny': 'أنجزني', 'shopmart': 'شوب مارت',
           'timehand': 'تايم هاند', 'safqa': 'صفقة', 'm5zoon': 'مخزون'}
DEFAULT_PLATS = ['vendoor', 'angazny', 'shopmart', 'timehand']


def dm(d):
    """2026-12-05 → 05/12"""
    return '%s/%s' % (d[8:10], d[5:7])


def load(d_from, d_to):
    hist = json.load(open(os.path.join(ROOT, 'data', 'stock_history.json'), encoding='utf-8'))
    now = json.load(open(os.path.join(ROOT, 'data', 'stock_now.json'), encoding='utf-8'))
    meta = {'%s#%s' % (r.get('plat'), r.get('id')): r for r in now.get('rows', [])}
    all_dates = sorted({d for v in hist.values() for d, _q in v})
    dates = [d for d in all_dates if d >= d_from and (not d_to or d <= d_to)]
    return hist, meta, dates


def collect(hist, meta, dates, plats):
    """يرجّع {منصة: [صفوف]} مرتبة بأكبر نقص."""
    out = defaultdict(list)
    stats = defaultdict(lambda: {'n': 0, 'q0': 0, 'q1': 0, 'up': 0, 'upn': 0})
    for key, pts in hist.items():
        plat = key.split('#', 1)[0]
        if plats and plat not in plats:
            continue
        m = {}
        for d, q in pts:
            if d in dates:
                try:
                    m[d] = int(q)
                except Exception:
                    m[d] = 0
        if len(m) < 2:
            continue
        ds = [d for d in dates if d in m]
        q0, q1 = m[ds[0]], m[ds[-1]]
        st = stats[plat]
        st['n'] += 1
        st['q0'] += q0
        st['q1'] += q1
        if q1 > q0:
            st['up'] += q1 - q0
            st['upn'] += 1
        if q1 >= q0:
            continue
        info = meta.get(key) or {}
        out[plat].append({
            'key': key,
            'name': (info.get('name') or key.split('#', 1)[-1]).strip(),
            'id': key.split('#', 1)[-1],
            'q0': q0, 'q1': q1, 'drop': q0 - q1,
            'pct': (100.0 * (q0 - q1) / q0) if q0 else 0.0,
            'vals': [m.get(d) for d in dates],
            'price': info.get('price') or 0,
            'category': info.get('category') or '',
        })
    for p in out:
        out[p].sort(key=lambda r: (-r['drop'], r['name']))
    return out, stats


def build(data, stats, dates, out_path, top_n, plats):
    first, last = dates[0], dates[-1]
    meta = {'footer': 'Daily Store — نقص الستوك — المصدر: stock_history.json — %s' % first}
    pdf = Report(meta)
    pdf.set_auto_page_break(auto=False)
    pdf.add_page()

    # ---------- الغلاف ----------
    pdf.band(0, 24)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', '', 18)
    pdf.set_xy(12, 4)
    pdf.cell(186, 9, 'المنتجات اللي ستوكها نقص — أكتر %d في كل منصة' % top_n, align='R')
    pdf.set_font('Amiri', '', 9)
    pdf.set_text_color(205, 213, 224)
    pdf.set_xy(12, 13.5)
    pdf.cell(186, 6, 'من أول يوم تسجيل للستوك %s لحد %s · %d منصة'
             % (dm(first), dm(last), len(plats)), align='R')

    # ---------- ملخص ----------
    y = 32
    tot_drop = sum(sum(r['drop'] for r in data.get(p, [])) for p in plats)
    tot_n = sum(len(data.get(p, [])) for p in plats)
    biggest = max((r for p in plats for r in data.get(p, [])), key=lambda r: r['drop'], default=None)
    w = (186 - 3 * 3) / 4
    kpis = [
        (fmt(tot_drop), 'إجمالي الوحدات اللي نقصت', NAVY),
        (fmt(tot_n), 'منتج ستوكه نزل', AMBER),
        (fmt(len(plats)), 'منصة', NAVY),
        (fmt(biggest['drop'] if biggest else 0), 'أكبر نقص لمنتج واحد', RED),
    ]
    for i, (val, label, color) in enumerate(reversed(kpis)):
        pdf.kpi(12 + (w + 3) * i, y, w, fmt(val) if str(val).isdigit() else val, label, color)
    y += 24

    pdf.sec(y, 'ملخص المنصات', 'مرتّب بأكبر نقص')
    cols = [('المنصة', 30), ('منتجات', 20), ('منها نزل', 20), ('كمية نزلت', 26),
            ('كمية طلعت', 24), ('صافي التغيير', 30), ('أكبر نقص', 26)]
    rows = []
    tot_all = tot_up = 0
    for p in sorted(plats, key=lambda x: -sum(r['drop'] for r in data.get(x, []))):
        lst = data.get(p, [])
        st = stats.get(p) or {'n': 0, 'q0': 0, 'up': 0}
        tot_all += st['n']
        tot_up += st.get('up', 0)
        dn = sum(r['drop'] for r in lst)
        rows.append([PLAT_AR.get(p, p), fmt(st['n']), (fmt(len(lst)), AMBER), (fmt(dn), RED),
                     (fmt(st.get('up', 0)), GREEN), (sgn(st.get('up', 0) - dn), RED if st.get('up', 0) - dn < 0 else GREEN),
                     (fmt(max((r['drop'] for r in lst), default=0)), RED)])
    rows.append([('الإجمالي', INK), fmt(tot_all), fmt(tot_n), (fmt(tot_drop), RED), (fmt(tot_up), GREEN),
                 (sgn(tot_up - tot_drop), RED if tot_up < tot_drop else GREEN),
                 (fmt(biggest['drop'] if biggest else 0), RED)])
    y = pdf.table(y + 9, cols, rows, sizes=[7.6] * 7, aligns=['R', 'C', 'C', 'C', 'C', 'C', 'C'])

    pdf.set_font('Amiri', '', 7.6)
    pdf.set_text_color(*MUTED)
    pdf.set_xy(12, y + 3)
    pdf.multi_cell(186, 5.2,
                   'الطريقة: بنقارن أول قراءة ستوك وآخر قراءة في الفترة لكل منتج، والترتيب بأكبر فرق نازل. '
                   'عمود "كمية طلعت" معناه منتجات ستوكها زاد في نفس الفترة (تزويد أو إعادة توزيع مقاسات)، '
                   'وصافي التغيير = طلع − نزل. منصة مخزون مستبعدة لأن قراءاتها اتوقفت من 08-12.',
                   align='R')

    # ---------- تفصيل كل منصة ----------
    for idx, p in enumerate(plats):
        lst = data.get(p, [])[:top_n]
        total = sum(r['drop'] for r in data.get(p, []))
        if idx == 0:
            y0 = y + 12
            if y0 > 250:
                pdf.add_page()
                y0 = 18
        else:
            pdf.add_page()
            y0 = 18
        pdf.sec(y0, 'منصة %s — أكتر %d منتج نقص ستوكه' % (PLAT_AR.get(p, p), top_n),
                'أكتر %d من %d منتج · إجمالي النقص %s وحدة' % (len(lst), len(data.get(p, [])), fmt(total)))
        cols = [('#', 8), ('المنتج', 66), ('كود', 22)] + [(dm(d), 14) for d in dates] \
               + [('النقص', 16), ('%', 14)]
        rows = []
        for i, r in enumerate(lst, 1):
            vals = [('—' if v is None else fmt(v), INK) for v in r['vals']]
            rows.append([str(i), r['name'][:56], r['id'][-14:]] + vals
                        + [(fmt(r['drop']), RED), ('%d%%' % round(r['pct']), MUTED)])
        pdf.table(y0 + 9, cols, rows, sizes=[6.6, 6.4, 6.2] + [6.2] * len(dates) + [6.6, 6.2],
                  aligns=['C', 'R', 'C'] + ['C'] * len(dates) + ['C', 'C'])

    pdf.output(out_path)
    return out_path


def write_csv(data, plats, dates, outdir):
    os.makedirs(outdir, exist_ok=True)
    paths = []
    for p in plats:
        fp = os.path.join(outdir, 'stock-drops-%s.csv' % p)
        with open(fp, 'w', encoding='utf-8-sig', newline='') as f:
            w = csv.writer(f)
            w.writerow(['المنتج', 'الكود', 'المنصة'] + [dm(d) for d in dates] + ['النقص', 'نسبة النقص %'])
            for r in data.get(p, []):
                w.writerow([r['name'], r['id'], PLAT_AR.get(p, p)]
                           + ['' if v is None else v for v in r['vals']]
                           + [r['drop'], round(r['pct'], 1)])
        paths.append(fp)
    return paths


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--from', dest='d_from', default='2026-12-05')
    ap.add_argument('--to', dest='d_to', default='')
    ap.add_argument('--top', type=int, default=100)
    ap.add_argument('--plats', default=','.join(DEFAULT_PLATS))
    ap.add_argument('--out', default='')
    args = ap.parse_args()

    plats = [p.strip() for p in args.plats.split(',') if p.strip()]
    hist, meta, dates = load(args.d_from, args.d_to)
    if not dates:
        raise SystemExit('مفيش قراءات في المدى المطلوب')
    data, stats = collect(hist, meta, dates, plats)
    out = args.out or os.path.join(ROOT, 'reports', 'stock-drops-%s_%s.pdf' % (dates[0], dates[-1]))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    build(data, stats, dates, out, args.top, plats)
    csvs = write_csv(data, plats, dates, os.path.join(ROOT, 'reports'))
    print('PDF:', out)
    print('أيام:', dates)
    for p in plats:
        lst = data.get(p, [])
        print('%-9s نزل ستوكه: %4d | إجمالي النقص: %6d | أول 3: %s'
              % (p, len(lst), sum(r['drop'] for r in lst),
                 ' / '.join('%s (%d)' % (r['name'][:22], r['drop']) for r in lst[:3])))
    print('CSV:', ', '.join(os.path.basename(c) for c in csvs))


if __name__ == '__main__':
    main()
