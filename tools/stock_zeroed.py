#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""المنتجات اللي كان ليها ستوك وصفّرت + اللي على وشك الخلاص.

    python tools/stock_zeroed.py

بيقرأ `data/stock_history.json` و`data/stock_daily.jsonl` ويطلع:
reports/stock-zeroed-<day>.pdf / .csv / .md
"""
from __future__ import annotations

import collections
import csv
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


def meta_map():
    out = {}
    try:
        with open(os.path.join(DATA, 'stock_daily.jsonl'), encoding='utf-8') as fh:
            for line in fh:
                try:
                    r = json.loads(line)
                except Exception:
                    continue
                e = out.setdefault(f"{r['p']}#{r['id']}", {})
                if r.get('n'):
                    e['name'] = r['n']
                if r.get('pr'):
                    e['price'] = r['pr']
    except Exception:
        pass
    for plat, _ in PLATFORMS:
        for fname in (f'{plat}.json', f'lite_{plat}.json'):
            try:
                with open(os.path.join(DATA, fname), encoding='utf-8') as fh:
                    for item in json.load(fh):
                        out.setdefault(f"{plat}#{item.get('id')}", {}).setdefault(
                            'name', item.get('name') or '')
            except Exception:
                continue
    return out


def main():
    hist = json.load(open(os.path.join(DATA, 'stock_history.json'), encoding='utf-8'))
    meta = meta_map()

    zeroed, restocked, near = [], [], []
    for key, series in hist.items():
        plat, _, pid = key.partition('#')
        pts = sorted((d, real(q, plat)) for d, q in series if real(q, plat) is not None)
        if not pts:
            continue
        m = meta.get(key, {})
        rec = {'plat': plat, 'id': pid, 'name': (m.get('name') or '').strip(),
               'price': m.get('price')}
        last_d, last_q = pts[-1]
        rec['last_q'] = last_q

        first_zero = next((i for i, (_d, q) in enumerate(pts) if q == 0), None)
        had = [p for p in pts if p[1] > 0]
        if first_zero is not None:
            before = [(d, q) for d, q in pts[:first_zero] if q > 0]
            if before:
                rec['qty_before'] = before[-1][1]
                rec['before_d'] = before[-1][0]
                rec['zero_d'] = pts[first_zero][0]
                rec['sold'] = sum(max(0, q0 - q1) for (_d0, q0), (_d1, q1) in zip(pts, pts[1:])
                                  if q1 < q0)
                if last_q > 0:
                    rec['final'] = last_q
                    restocked.append(rec)
                else:
                    zeroed.append(rec)
            elif last_q == 0:
                rec['was_zero'] = True
                rec['first_d'] = pts[0][0]
                rec['sold'] = 0
                near.append({**rec, '_was_zero': True})
        if last_q is not None and 0 < last_q <= 5 and not rec.get('_was_zero'):
            near.append({**rec, '_was_zero': False})

    zeroed.sort(key=lambda r: (-r['qty_before'], r['name']))
    restocked.sort(key=lambda r: (-r['qty_before'], r['name']))
    near.sort(key=lambda r: (r['last_q'], r['plat'], r['name']))
    asof = max((r['last_d'] for r in
                [{'last_d': v[-1][0]} for v in hist.values() if v]), default='')
    day = asof

    os.makedirs(REPORTS, exist_ok=True)
    csv_path = os.path.join(REPORTS, f'stock-zeroed-{day}.csv')
    with open(csv_path, 'w', encoding='utf-8-sig', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['النوع', 'المنصة', 'المنتج', 'الكود', 'الكمية قبل', 'تاريخ آخر كمية',
                    'تاريخ الصفر', 'الكمية الحالية', 'السعر'])
        for r in zeroed:
            w.writerow(['كان فيه ستوك وصفّر', LABEL.get(r['plat'], r['plat']), r['name'][:90],
                        r['id'], r['qty_before'], r['before_d'], r['zero_d'], 0, r['price'] or ''])
        for r in restocked:
            w.writerow(['صفّر ورجع', LABEL.get(r['plat'], r['plat']), r['name'][:90], r['id'],
                        r['qty_before'], r['before_d'], r['zero_d'], r['final'], r['price'] or ''])
        for r in near:
            w.writerow(['على وشك الخلاص' if not r['_was_zero'] else 'كان صفر من الأول',
                        LABEL.get(r['plat'], r['plat']), r['name'][:90], r['id'],
                        '', r.get('before_d', ''), r.get('zero_d', r.get('first_d', '')),
                        r['last_q'], r['price'] or ''])

    md = [f'# منتجات صفّرت — حتى {day}', '',
          f'> اللي كان فيهم ستوك وصفّروا: **{len(zeroed)}** · صفّروا ورجعوا: **{len(restocked)}** · '
          f'على وشك الخلاص (5 قطع أو أقل): **{sum(1 for r in near if not r["_was_zero"])}**', '']
    if zeroed:
        md += ['## كان فيهم ستوك وصفّروا', '', '| المنصة | المنتج | الكمية قبل | صفّر في |', '|---|---|---|---|']
        md += [f"| {LABEL.get(r['plat'], r['plat'])} | {r['name'][:70]} | {r['qty_before']} | {r['zero_d']} |"
               for r in zeroed]
        md.append('')
    if restocked:
        md += ['## صفّروا ورجعوا بعدين', '', '| المنصة | المنتج | الكمية قبل | صفّر في | الكمية الحالية |',
               '|---|---|---|---|---|']
        md += [f"| {LABEL.get(r['plat'], r['plat'])} | {r['name'][:70]} | {r['qty_before']} | "
               f"{r['zero_d']} | {r['final']} |" for r in restocked]
        md.append('')
    nz = [r for r in near if not r['_was_zero']]
    if nz:
        md += [f'## على وشك الخلاص — {len(nz)} منتج (5 قطع أو أقل)', '',
               '| المنصة | المنتج | المتبقي | السعر |', '|---|---|---|---|']
        md += [f"| {LABEL.get(r['plat'], r['plat'])} | {r['name'][:70]} | {r['last_q']} | "
               f"{r['price'] or ''} |" for r in nz]
    md_path = os.path.join(REPORTS, f'stock-zeroed-{day}.md')
    with open(md_path, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(md) + '\n')
    print(f'📄 {md_path}\n📄 {csv_path}')

    try:
        from stock_pdf import Report, visual
    except Exception as exc:
        print('⚠️ PDF متخطّى:', exc)
        return

    pdf = Report(day, day, 0)
    pdf.add_page()
    pdf.set_font('Amiri', size=18)
    pdf.set_text_color(*NAVY)
    pdf.cell(0, 11, visual('منتجات صفّرت وستوك على وشك الخلاص'), align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('Amiri', size=10)
    pdf.set_text_color(70, 70, 70)
    pdf.cell(0, 6, visual(f'حتى {day} · كان فيهم ستوك وصفّروا: {len(zeroed)} · صفّروا ورجعوا: {len(restocked)} · '
                          f'على وشك الخلاص: {sum(1 for r in near if not r["_was_zero"])}'),
             align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.ln(3)

    def table(title, items, cols, rowfn):
        if not items:
            return
        pdf.set_font('Amiri', size=12.5)
        pdf.set_text_color(*NAVY)
        if pdf.get_y() + 30 > pdf.h - 14:
            pdf.add_page()
        pdf.cell(0, 9, visual(title), align='R', new_x='LMARGIN', new_y='NEXT')
        y = pdf.get_y()
        x = pdf.w - pdf.r_margin
        for _h, w, _a in cols:
            x -= w
        x = pdf.w - pdf.r_margin
        for h, w, _a in cols:
            x -= w
            pdf.rtl_cell(x, y, w, 8, h, size=8.5, align='C', color=(255, 255, 255), fill=NAVY)
        y += 8
        for i, p in enumerate(items, 1):
            if y + 5.8 > pdf.h - 14:
                pdf.add_page()
                y = pdf.get_y()
                x = pdf.w - pdf.r_margin
                for h, w, _a in cols:
                    x -= w
                    pdf.rtl_cell(x, y, w, 8, h, size=8.5, align='C', color=(255, 255, 255), fill=NAVY)
                y += 8
            fill = (244, 246, 250) if i % 2 == 0 else (255, 255, 255)
            vals = rowfn(p, i)
            x = pdf.w - pdf.r_margin
            for (h, w, al), v in zip(cols, vals):
                x -= w
                color = RED if (h == 'المتبقي' and str(v) in ('0', '1')) else (0, 0, 0)
                pdf.rtl_cell(x, y, w, 5.8, str(v), size=7.6,
                             align=('R' if h == 'المنتج' else al), color=color, fill=fill)
            y += 5.8
        pdf.set_y(y + 5)

    table('كان فيهم ستوك وصفّروا', zeroed,
          [('صفّر في', 26, 'C'), ('الكمية قبل', 22, 'C'), ('المنتج', 104, 'R'), ('المنصة', 28, 'C'), ('#', 8, 'C')],
          lambda p, i: [p['zero_d'], p['qty_before'], p['name'][:70],
                        LABEL.get(p['plat'], p['plat']), i])

    table('صفّروا ورجعوا بعدين', restocked,
          [('الحالي', 20, 'C'), ('صفّر في', 26, 'C'), ('الكمية قبل', 22, 'C'), ('المنتج', 84, 'R'),
           ('المنصة', 28, 'C'), ('#', 8, 'C')],
          lambda p, i: [p['final'], p['zero_d'], p['qty_before'], p['name'][:60],
                        LABEL.get(p['plat'], p['plat']), i])

    table('على وشك الخلاص (5 قطع أو أقل)', [r for r in near if not r['_was_zero']],
          [('المتبقي', 20, 'C'), ('السعر', 20, 'C'), ('المنتج', 104, 'R'), ('المنصة', 30, 'C'), ('#', 8, 'C')],
          lambda p, i: [p['last_q'], (f"{p['price']:g}" if isinstance(p['price'], (int, float)) else ''),
                        p['name'][:70], LABEL.get(p['plat'], p['plat']), i])

    wz = [r for r in near if r['_was_zero']]
    table('كانوا صفر من أول قراءة (خلصوا قبل ما يبدأ التسجيل)', wz,
          [('السعر', 20, 'C'), ('المنتج', 104, 'R'), ('المنصة', 30, 'C'), ('#', 8, 'C')],
          lambda p, i: [(f"{p['price']:g}" if isinstance(p['price'], (int, float)) else ''),
                        p['name'][:70], LABEL.get(p['plat'], p['plat']), i])

    pdf_path = os.path.join(REPORTS, f'stock-zeroed-{day}.pdf')
    pdf.output(pdf_path)
    print(f'📄 {pdf_path}')
    print(f'صفّروا: {len(zeroed)} · رجعوا: {len(restocked)} · على وشك الخلاص: '
          f'{sum(1 for r in near if not r["_was_zero"])} · كانوا صفر: {len(wz)}')


if __name__ == '__main__':
    main()
