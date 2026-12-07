#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""تفاصيل الشهر: من أول الشهر لحد آخر قراءة — يوم بيوم، منصة بمنصة، والأكثر حركة.

    python tools/stock_month.py                        # الشهر الحالي
    python tools/stock_month.py --month 2026-12 --top 50

المصدر: `data/stock_daily.jsonl` (سطر لكل منتج لكل يوم).
بيطلع reports/stock-month-<YYYY-MM>.pdf / .csv / .md
"""
from __future__ import annotations

import argparse
import collections
import csv
import datetime as dt
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
REPORTS = os.path.join(ROOT, 'reports')
sys.path.insert(0, os.path.join(ROOT, 'tools'))

PLATFORMS = [('safqa', 'Safqa'), ('vendoor', 'Vendoor'), ('timehand', 'Time Hand'),
             ('angazny', 'Angazny'), ('m5zoon', 'M5zoon'), ('mnfean', 'Mnfean'),
             ('shopmart', 'Shopmart'), ('storedooo', 'Storedooo')]
LABEL = dict(PLATFORMS)
NAVY = (31, 42, 68)
RED = (150, 30, 30)


def real(q, plat=''):
    if not isinstance(q, (int, float)):
        return None
    if plat == 'm5zoon' and q in (999, 9999, 99999):
        return None
    if q >= 999999:
        return None
    return q


def load(month):
    rows, names = [], {}
    with open(os.path.join(DATA, 'stock_daily.jsonl'), encoding='utf-8') as fh:
        for line in fh:
            try:
                r = json.loads(line)
            except Exception:
                continue
            if r.get('n'):
                names[f"{r['p']}#{r['id']}"] = r['n']
            if r['d'].startswith(month):
                rows.append(r)
    for plat, _ in PLATFORMS:      # أسماء إضافية من الكتالوج
        for fname in (f'{plat}.json', f'lite_{plat}.json'):
            try:
                with open(os.path.join(DATA, fname), encoding='utf-8') as fh:
                    for item in json.load(fh):
                        names.setdefault(f"{plat}#{item.get('id')}", item.get('name') or '')
            except Exception:
                continue
    return rows, names


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--month', default=dt.date.today().strftime('%Y-%m'))
    ap.add_argument('--top', type=int, default=40)
    args = ap.parse_args()
    month = args.month

    rows, names = load(month)
    if not rows:
        print('مفيش قراءات في الشهر ده')
        return
    days = sorted({r['d'] for r in rows})
    day_first, day_last = days[0], days[-1]

    # تجميع: يوم ← منصة ← إحصائيات
    daily = collections.defaultdict(lambda: collections.defaultdict(
        lambda: {'n': 0, 'units': 0, 'zero': 0, 'low': 0, 'open': 0, 'gone': 0}))
    series = collections.defaultdict(dict)     # key → {day: (qty, state)}
    meta = {}
    for r in rows:
        key = f"{r['p']}#{r['id']}"
        q = real(r.get('q'), r['p'])
        s = daily[r['d']][r['p']]
        s['n'] += 1
        if r.get('s') == 'gone':
            s['gone'] += 1
            continue
        if q is None:
            s['open'] += 1
        else:
            s['units'] += q
            if q == 0:
                s['zero'] += 1
            elif q <= 5:
                s['low'] += 1
        series[key][r['d']] = (q, r.get('s'))
        e = meta.setdefault(key, {})
        if r.get('pr'):
            e['price'] = r['pr']
        if r.get('c'):
            e['cat'] = r['c']

    # حركة الشهر لكل منتج
    moves = []
    for key, pts in series.items():
        plat, _, pid = key.partition('#')
        seq = sorted(pts.items())
        qs = [(d, q) for d, (q, _s) in seq if q is not None]
        if not qs:
            continue
        sold = sum(a[1] - b[1] for a, b in zip(qs, qs[1:]) if b[1] < a[1])
        restock = sum(b[1] - a[1] for a, b in zip(qs, qs[1:]) if b[1] > a[1])
        moves.append({'key': key, 'plat': plat, 'id': pid,
                      'name': names.get(key, ''), 'first_d': qs[0][0], 'first_q': qs[0][1],
                      'last_d': qs[-1][0], 'last_q': qs[-1][1], 'sold': sold,
                      'restock': restock, 'new': qs[0][0] != day_first,
                      'price': meta.get(key, {}).get('price'),
                      'cat': meta.get(key, {}).get('cat', '')})

    per_plat = collections.defaultdict(lambda: {'products': 0, 'moved': 0, 'sold': 0,
                                                'restock': 0, 'zeroed': 0, 'new': 0})
    for m in moves:
        p = per_plat[m['plat']]
        p['products'] += 1
        p['sold'] += m['sold']
        p['restock'] += m['restock']
        if m['sold']:
            p['moved'] += 1
        if m['last_q'] == 0:
            p['zeroed'] += 1
        if m['new']:
            p['new'] += 1

    sellers = sorted([m for m in moves if m['sold'] > 0], key=lambda m: -m['sold'])[:args.top]
    zeroed = [m for m in moves if m['last_q'] == 0]
    zeroed_during = [m for m in zeroed if m['first_q'] > 0]
    near = sorted([m for m in moves if m['last_q'] and m['last_q'] <= 5],
                  key=lambda m: (m['last_q'], m['plat']))[:args.top]
    fresh = sorted([m for m in moves if m['new']], key=lambda m: -(m['last_q'] or 0))[:args.top]
    sold_total = sum(p['sold'] for p in per_plat.values())

    # ---------- CSV ----------
    os.makedirs(REPORTS, exist_ok=True)
    csv_path = os.path.join(REPORTS, f'stock-month-{month}.csv')
    with open(csv_path, 'w', encoding='utf-8-sig', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['النوع', 'المنصة', 'المنتج', 'الكود', 'أول كمية', 'آخر كمية',
                    'نقص', 'إعادة تخزين', 'السعر', 'التصنيف'])
        for tag, items in (('الأكثر مبيعًا', sellers), ('خلص في الشهر', zeroed_during),
                           ('على وشك الخلاص', near), ('منتج جديد', fresh)):
            for m in items:
                w.writerow([tag, LABEL.get(m['plat'], m['plat']), m['name'][:90], m['id'],
                            m['first_q'], m['last_q'], m['sold'], m['restock'],
                            m['price'] or '', m['cat']])

    # ---------- Markdown ----------
    md = [f'# تفاصيل شهر {month} (من {day_first} لـ {day_last})', '',
          f'> قراءات: **{len(days)}** يوم ({", ".join(d[-2:] for d in days)}) · '
          f'منتجات: **{len(moves):,}** · إجمالي اللي نقص: **{sold_total:,}** قطعة', '',
          '| اليوم | منتجات | إجمالي القطع | خلص | آخر كمية | مفتوح |']
    md.append('|---|---|---|---|---|---|')
    for d in days:
        tot = [sum(s[k] for s in daily[d].values()) for k in ('n', 'units', 'zero', 'low', 'open')]
        md.append(f'| {d} | {tot[0]} | {tot[1]:,} | {tot[2]} | {tot[3]} | {tot[4]} |')
    md += ['', f'## آخر يوم — {day_last}', '',
           '| المنصة | منتجات | إجمالي القطع | خلص | آخر كمية | مفتوح |', '|---|---|---|---|---|---|']
    for plat, label in PLATFORMS:
        s = daily[day_last].get(plat)
        if s:
            md.append(f"| {label} | {s['n']} | {s['units']:,} | {s['zero']} | {s['low']} | {s['open']} |")
    md += ['', '## حركة الشهر لكل منصة', '',
           '| المنصة | منتجات | حركوا | نقص | إعادة تخزين | صفر حاليًا | جديد |',
           '|---|---|---|---|---|---|---|']
    for plat, label in PLATFORMS:
        p = per_plat.get(plat)
        if p:
            md.append(f"| {label} | {p['products']} | {p['moved']} | {p['sold']:,} | "
                      f"{p['restock']:,} | {p['zeroed']} | {p['new']} |")
    md += ['', f'## الأكثر مبيعًا — أعلى {len(sellers)}', '',
           '| # | المنتج | المنصة | نقص | آخر كمية |', '|---|---|---|---|---|']
    md += [f"| {i} | {m['name'][:70]} | {LABEL.get(m['plat'], m['plat'])} | **{m['sold']}** | {m['last_q']} |"
           for i, m in enumerate(sellers, 1)]
    md += ['', f'## خلص في الشهر ({len(zeroed_during)})', '', '| المنصة | المنتج | كان | صفّر في |', '|---|---|---|---|']
    md += [f"| {LABEL.get(m['plat'], m['plat'])} | {m['name'][:70]} | {m['first_q']} | {m['last_d']} |"
           for m in zeroed_during]
    md_path = os.path.join(REPORTS, f'stock-month-{month}.md')
    with open(md_path, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(md) + '\n')
    print(f'📄 {md_path}\n📄 {csv_path}')

    # ---------- PDF ----------
    try:
        from stock_pdf import Report, visual
    except Exception as exc:
        print('⚠️ PDF متخطّى:', exc)
        return

    pdf = Report(month, month, args.top)
    pdf.add_page()
    pdf.set_font('Amiri', size=18)
    pdf.set_text_color(*NAVY)
    pdf.cell(0, 11, visual(f'تفاصيل شهر {month} — من {day_first} لـ {day_last}'),
             align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('Amiri', size=9.5)
    pdf.set_text_color(70, 70, 70)
    pdf.cell(0, 6, visual(f'قراءات: {len(days)} يوم · منتجات: {len(moves):,} · '
                          f'إجمالي اللي نقص: {sold_total:,} قطعة · خلصوا في الشهر: {len(zeroed_during)}'),
             align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.ln(2)

    def grid(title, cols, table_rows, widths_note=''):
        if not table_rows:
            return
        if pdf.get_y() + 26 > pdf.h - 14:
            pdf.add_page()
        pdf.set_font('Amiri', size=11.5)
        pdf.set_text_color(*NAVY)
        pdf.cell(0, 8, visual(title), align='R', new_x='LMARGIN', new_y='NEXT')
        y = pdf.get_y()
        x = pdf.w - pdf.r_margin
        for _h, w in cols:
            x -= w
        x = pdf.w - pdf.r_margin
        for h, w in cols:
            x -= w
            pdf.rtl_cell(x, y, w, 7.5, h, size=8.2, align='C', color=(255, 255, 255), fill=NAVY)
        y += 7.5
        for i, vals in enumerate(table_rows, 1):
            if y + 5.6 > pdf.h - 14:
                pdf.add_page()
                y = pdf.get_y()
                x = pdf.w - pdf.r_margin
                for h, w in cols:
                    x -= w
                    pdf.rtl_cell(x, y, w, 7.5, h, size=8.2, align='C', color=(255, 255, 255), fill=NAVY)
                y += 7.5
            fill = (244, 246, 250) if i % 2 == 0 else (255, 255, 255)
            x = pdf.w - pdf.r_margin
            for (h, w), v in zip(cols, vals):
                x -= w
                red = h in ('خلص', 'المتبقي') and str(v) in ('0', '1')
                pdf.rtl_cell(x, y, w, 5.6, str(v), size=7.6,
                             align=('R' if h in ('المنتج', 'اليوم') else 'C'),
                             color=(RED if red else (0, 0, 0)), fill=fill)
            y += 5.6
        pdf.set_y(y + 5)

    grid('اليوميات', [('مفتوح', 20), ('آخر كمية', 20), ('خلص', 16), ('إجمالي القطع', 30),
                   ('منتجات', 20), ('اليوم', 26)],
         [[sum(s[k] for s in daily[d].values()) for k in ('open', 'low', 'zero')] +
          [f"{sum(s['units'] for s in daily[d].values()):,}",
           sum(s['n'] for s in daily[d].values()), d] for d in days][::-1])

    grid(f'آخر يوم ({day_last}) — منصة بمنصة',
         [('مفتوح', 18), ('آخر كمية', 18), ('خلص', 15), ('إجمالي القطع', 26),
          ('منتجات', 18), ('المنصة', 40)],
         [[daily[day_last][pl]['open'], daily[day_last][pl]['low'], daily[day_last][pl]['zero'],
           f"{daily[day_last][pl]['units']:,}", daily[day_last][pl]['n'], lb]
          for pl, lb in PLATFORMS if pl in daily[day_last]])

    grid('حركة الشهر لكل منصة',
         [('جديد', 16), ('صفر حاليًا', 20), ('إعادة تخزين', 26), ('إجمالي النقص', 28),
          ('حركوا', 18), ('منتجات', 18), ('المنصة', 34)],
         [[per_plat[pl]['new'], per_plat[pl]['zeroed'], f"{per_plat[pl]['restock']:,}",
           f"{per_plat[pl]['sold']:,}", per_plat[pl]['moved'], per_plat[pl]['products'], lb]
          for pl, lb in PLATFORMS if pl in per_plat])

    grid(f'الأكثر مبيعًا — أعلى {len(sellers)}',
         [('آخر كمية', 18), ('نقص', 18), ('المنتج', 74), ('المنصة', 28), ('#', 8)],
         [[m['last_q'], m['sold'], m['name'][:52], LABEL.get(m['plat'], m['plat']), i]
          for i, m in enumerate(sellers, 1)])

    grid(f'خلص في الشهر ({len(zeroed_during)})',
         [('صفّر في', 24), ('كان', 16), ('المنتج', 80), ('المنصة', 28), ('#', 8)],
         [[m['last_d'], m['first_q'], m['name'][:58], LABEL.get(m['plat'], m['plat']), i]
          for i, m in enumerate(zeroed_during, 1)])

    grid(f'على وشك الخلاص — أعلى {len(near)}',
         [('المتبقي', 18), ('السعر', 18), ('المنتج', 76), ('المنصة', 28), ('#', 8)],
         [[m['last_q'], (f"{m['price']:g}" if isinstance(m['price'], (int, float)) else ''),
           m['name'][:54], LABEL.get(m['plat'], m['plat']), i] for i, m in enumerate(near, 1)])

    grid(f'منتجات جديدة ظهرت في الشهر — أعلى {len(fresh)}',
         [('الستوك', 18), ('أول ظهور', 24), ('المنتج', 78), ('المنصة', 28), ('#', 8)],
         [[m['last_q'], m['first_d'], m['name'][:56], LABEL.get(m['plat'], m['plat']), i]
          for i, m in enumerate(fresh, 1)])

    pdf_path = os.path.join(REPORTS, f'stock-month-{month}.pdf')
    pdf.output(pdf_path)
    print(f'📄 {pdf_path}')
    print(f'أيام {len(days)} · منتجات {len(moves):,} · نقص {sold_total:,} · '
          f'خلصوا {len(zeroed_during)} · على وشك {len(near)} · جديد {len(fresh)}')


if __name__ == '__main__':
    main()
