#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""حركة الستوك من أول يوم اتسجل لحد آخر قراءة: الأكثر مبيعًا + اللي خلص.

    python tools/stock_movement.py                 # كل الفترة، أعلى 100 بائع
    python tools/stock_movement.py --top 150

بيقرأ `data/stock_history.json` (سلسلة كل منتج يوم بيوم) و`data/stock_daily.jsonl`
(الأسماء والحالة والسعر)، وبيعتبر «المبيعات» = مجموع النقص في الكمية بين قراءتين
متتاليتين (إعادة التخزين مبتخبّيش النقص اللي حصل).
بيطلع reports/stock-movement-<from>_<to>.csv و .pdf
"""
from __future__ import annotations

import argparse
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
PLACEHOLDER = {999999, 9999999, 999}
NAVY = (31, 42, 68)
RED = (150, 30, 30)


def real(q, plat=''):
    """الكمية لو حقيقية، وإلا None (مخزون مفتوح/علامة مش كمية)."""
    if not isinstance(q, (int, float)):
        return None
    if plat == 'm5zoon' and q in (999, 9999, 99999):
        return None
    if q >= 999999:
        return None
    return q


def meta_map():
    """أسماء/أسعار/تصنيفات من السجل اليومي وملفات الكتالوج."""
    out = {}
    try:
        with open(os.path.join(DATA, 'stock_daily.jsonl'), encoding='utf-8') as fh:
            for line in fh:
                try:
                    r = json.loads(line)
                except Exception:
                    continue
                key = f"{r['p']}#{r['id']}"
                e = out.setdefault(key, {})
                if r.get('n'):
                    e['name'] = r['n']
                if r.get('pr'):
                    e['price'] = r['pr']
                if r.get('c'):
                    e['cat'] = r['c']
                e['state'] = r.get('s')
                if r['d'] >= e.get('day', ''):
                    e['day'] = r['d']
    except Exception:
        pass
    for plat, _ in PLATFORMS:
        for fname in (f'{plat}.json', f'lite_{plat}.json'):
            try:
                with open(os.path.join(DATA, fname), encoding='utf-8') as fh:
                    for item in json.load(fh):
                        key = f"{plat}#{item.get('id')}"
                        e = out.setdefault(key, {})
                        e.setdefault('name', item.get('name') or '')
            except Exception:
                continue
    return out


def load_history():
    with open(os.path.join(DATA, 'stock_history.json'), encoding='utf-8') as fh:
        return json.load(fh)


def analyse(hist):
    per_plat = collections.defaultdict(lambda: {'products': 0, 'moved': 0, 'sold': 0,
                                                'zeroed': 0, 'restocked': 0})
    products = []
    for key, series in hist.items():
        plat, _, pid = key.partition('#')
        pts = [(d, real(q, plat)) for d, q in series if real(q, plat) is not None]
        if not pts:
            continue
        pts.sort()
        first_d, first_q = pts[0]
        last_d, last_q = pts[-1]
        sold = dropped = restocked = 0
        for (d0, q0), (d1, q1) in zip(pts, pts[1:]):
            if q1 < q0:
                sold += q0 - q1
                dropped += 1
            elif q1 > q0:
                restocked += q1 - q0
        st = per_plat[plat]
        st['products'] += 1
        st['sold'] += sold
        st['restocked'] += restocked
        if sold:
            st['moved'] += 1
        if last_q == 0:
            st['zeroed'] += 1
        products.append({'key': key, 'plat': plat, 'id': pid, 'first_d': first_d,
                         'first_q': first_q, 'last_d': last_d, 'last_q': last_q,
                         'sold': sold, 'restocked': restocked, 'drops': dropped,
                         'net': first_q - last_q, 'days': len(pts),
                         'was_zero': first_q == 0})
    return products, per_plat


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--top', type=int, default=100)
    ap.add_argument('--sellers-file', action='store_true',
                    help='ملف مستقل بأعلى N منتج مبيعًا بس (PDF/CSV/MD)')
    args = ap.parse_args()

    hist = load_history()
    meta = meta_map()
    products, per_plat = analyse(hist)
    for p in products:
        m = meta.get(p['key'], {})
        p['name'] = (m.get('name') or '').strip()
        p['price'] = m.get('price')
        p['cat'] = m.get('cat') or ''

    dates = sorted({p['first_d'] for p in products} | {p['last_d'] for p in products})
    day0, day1 = dates[0], dates[-1]

    sellers = sorted([p for p in products if p['sold'] > 0],
                     key=lambda p: (-p['sold'], p['name']))[:args.top]
    zeroed = sorted([p for p in products if p['last_q'] == 0],
                    key=lambda p: (p['was_zero'], p['plat'], p['name']))
    sold_total = sum(s['sold'] for s in per_plat.values())

    os.makedirs(REPORTS, exist_ok=True)
    csv_path = os.path.join(REPORTS, f'stock-movement-{day0}_{day1}.csv')
    with open(csv_path, 'w', encoding='utf-8-sig', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['النوع', 'المصدر', 'الكود', 'المنتج', 'أول كمية', 'آخر كمية',
                    'إجمالي النقص', 'صافي الفرق', 'أول يوم', 'آخر يوم', 'السعر', 'التصنيف'])
        for p in sellers:
            w.writerow(['الأكثر مبيعًا', LABEL.get(p['plat'], p['plat']), p['id'], p['name'][:90],
                        p['first_q'], p['last_q'], p['sold'], p['net'], p['first_d'], p['last_d'],
                        p['price'] or '', p['cat']])
        for p in zeroed:
            w.writerow(['خلص' if p['last_q'] == 0 else 'خلص', LABEL.get(p['plat'], p['plat']), p['id'], p['name'][:90],
                        p['first_q'], p['last_q'], p['sold'], p['net'], p['first_d'], p['last_d'],
                        p['price'] or '', p['cat']])

    md = [f'# حركة الستوك {day0} - {day1}', '',
          f'> إجمالي اللي نقص: **{sold_total:,} قطعة** · منتجات متسجّلة: **{len(products):,}** · '
          f'خلصوا خالص: **{len(zeroed)}**', '',
          '| المنصة | منتجات | حركوا | إجمالي النقص | إعادة تخزين | خلصوا |', '|---|---|---|---|---|---|']
    for plat, label in PLATFORMS:
        st = per_plat.get(plat)
        if st:
            md.append(f"| {label} | {st['products']} | {st['moved']} | {st['sold']:,} | "
                      f"{st['restocked']:,} | {st['zeroed']} |")
    md += ['', f'## الأكثر مبيعًا — أعلى {len(sellers)}', '',
           '| # | المنصة | المنتج | أول كمية | آخر كمية | نقص |', '|---|---|---|---|---|---|']
    for i, p_ in enumerate(sellers, 1):
        md.append(f"| {i} | {LABEL.get(p_['plat'], p_['plat'])} | {p_['name'][:70]} | "
                  f"{p_['first_q']} | {p_['last_q']} | {p_['sold']} |")
    md += ['', f'## منتجات خلصت ({len(zeroed)})', '', '| المنصة | المنتج | أول كمية | آخر يوم |', '|---|---|---|---|']
    for p_ in zeroed:
        md.append(f"| {LABEL.get(p_['plat'], p_['plat'])} | {p_['name'][:70]} | "
                  f"{p_['first_q']}{' (كان صفر)' if p_.get('was_zero') else ''} | {p_['last_d']} |")
    md_path = os.path.join(REPORTS, f'stock-movement-{day0}_{day1}.md')
    with open(md_path, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(md) + '\n')

    # ---------- PDF ----------
    try:
        from stock_pdf import Report, visual
    except Exception as exc:  # fpdf مش مثبت (زي بيئة CI)
        print('⚠️ PDF متخطّى:', exc)
        print(f'📄 {csv_path}')
        return

    pdf = Report(f'{day0} → {day1}', f'{day0} → {day1}', args.top)
    pdf.add_page()
    pdf.set_font('Amiri', size=18)
    pdf.set_text_color(*NAVY)
    pdf.cell(0, 11, visual(f'حركة الستوك {day0} - {day1}'), align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('Amiri', size=10)
    pdf.set_text_color(70, 70, 70)
    pdf.cell(0, 6, visual(f'منتجات متسجّلة: {len(products):,} · إجمالي اللي نقص: {sold_total:,} قطعة · '
                          f'خلصوا: {len(zeroed)}'), align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.ln(3)

    cols = [('خلصوا', 20, 'C'), ('إجمالي النقص', 34, 'C'), ('حركوا', 20, 'C'),
            ('منتجات', 22, 'C'), ('المنصة', 46, 'C')]
    y = pdf.get_y()
    x = pdf.w - pdf.r_margin
    for h, w, _a in cols:
        x -= w
        pdf.rtl_cell(x, y, w, 8, h, size=9, align='C', color=(255, 255, 255), fill=NAVY)
    y += 8
    for i, (plat, label) in enumerate(PLATFORMS):
        s = per_plat.get(plat)
        if not s:
            continue
        vals = [str(s['zeroed']), f"{s['sold']:,}", str(s['moved']), str(s['products']), label]
        x = pdf.w - pdf.r_margin
        fill = (244, 246, 250) if i % 2 else (255, 255, 255)
        for (h, w, al), v in zip(cols, vals):
            x -= w
            pdf.rtl_cell(x, y, w, 6.5, v, size=9, align=al, fill=fill)
        y += 6.5
    pdf.set_y(y + 2)
    pdf.set_font('Amiri', size=8.5)
    pdf.set_text_color(90, 90, 90)
    pdf.cell(0, 5, visual('M5zoon و Mnfean مخزونهم «مفتوح» من غير كمية رقمية، فمش داخلين في حساب الحركة.'),
             align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.set_y(pdf.get_y() + 4)

    def table(title, items, money=False):
        if not items:
            return
        pdf.set_font('Amiri', size=12.5)
        pdf.set_text_color(*NAVY)
        if pdf.get_y() + 30 > pdf.h - 14:
            pdf.add_page()
        pdf.cell(0, 9, visual(title), align='R', new_x='LMARGIN', new_y='NEXT')
        heads = [('الحالة', 20, 'C'), ('السعر', 18, 'C'), ('آخر', 17, 'C'),
                 ('نقص', 18, 'C'), ('المنتج', 84, 'R'), ('الكود', 24, 'C'), ('#', 8, 'C')]
        y = pdf.get_y()
        x = pdf.w - pdf.r_margin
        for h, w, _a in heads:
            x -= w
            pdf.rtl_cell(x, y, w, 8, h, size=8.5, align='C', color=(255, 255, 255), fill=NAVY)
        y += 8
        for i, p in enumerate(items, 1):
            if y + 5.8 > pdf.h - 14:
                pdf.add_page()
                y = pdf.get_y()
                x = pdf.w - pdf.r_margin
                for h, w, _a in heads:
                    x -= w
                    pdf.rtl_cell(x, y, w, 8, h, size=8.5, align='C', color=(255, 255, 255), fill=NAVY)
                y += 8
            fill = (244, 246, 250) if i % 2 == 0 else (255, 255, 255)
            if p['last_q'] == 0:
                state = 'كان صفر' if p.get('was_zero') else 'خلص'
            else:
                state = 'آخر كمية' if p['last_q'] <= 5 else 'متاح'
            vals = [state, (f"{p['price']:g}" if isinstance(p['price'], (int, float)) else ''),
                    str(p['last_q']), str(p['sold']), p['name'][:64], str(p['id'])[:14], str(i)]
            x = pdf.w - pdf.r_margin
            for (h, w, al), v in zip(heads, vals):
                x -= w
                color = RED if (h == 'الحالة' and p['last_q'] == 0) else (0, 0, 0)
                pdf.rtl_cell(x, y, w, 5.8, v, size=7.6,
                             align=('R' if h == 'المنتج' else al), color=color, fill=fill)
            y += 5.8
        pdf.set_y(y + 6)

    table(f'الأكثر مبيعًا — أعلى {len(sellers)} منتج', sellers)
    if not args.sellers_file:
        table(f'منتجات خلصت خالص ({len(zeroed)})', zeroed)


    pdf_path = os.path.join(REPORTS, f'stock-movement-{day0}_{day1}.pdf')
    if args.sellers_file:
        pdf_path = os.path.join(REPORTS, f'stock-top{len(sellers)}-{day0}_{day1}.pdf')
        csv_path = os.path.join(REPORTS, f'stock-top{len(sellers)}-{day0}_{day1}.csv')
        md_path = os.path.join(REPORTS, f'stock-top{len(sellers)}-{day0}_{day1}.md')
        with open(csv_path, 'w', encoding='utf-8-sig', newline='') as fh:
            w = csv.writer(fh)
            w.writerow(['#', 'المنصة', 'المنتج', 'الكود', 'أول كمية', 'آخر كمية', 'نقص',
                        'السعر', 'التصنيف', 'أول يوم', 'آخر يوم'])
            for i, p_ in enumerate(sellers, 1):
                w.writerow([i, LABEL.get(p_['plat'], p_['plat']), p_['name'][:90], p_['id'],
                            p_['first_q'], p_['last_q'], p_['sold'], p_['price'] or '',
                            p_['cat'], p_['first_d'], p_['last_d']])
        lines = [f'# أعلى {len(sellers)} منتج مبيعًا ({day0} - {day1})', '',
                 '> المبيعات = مجموع نقص الستوك بين كل قراءتين متتاليتين.', '',
                 '| # | المنتج | المنصة | أول كمية | آخر كمية | نقص |', '|---|---|---|---|---|---|']
        for i, p_ in enumerate(sellers, 1):
            lines.append(f"| {i} | {p_['name'][:70]} | {LABEL.get(p_['plat'], p_['plat'])} | "
                         f"{p_['first_q']} | {p_['last_q']} | **{p_['sold']}** |")
        with open(md_path, 'w', encoding='utf-8') as fh:
            fh.write('\n'.join(lines) + '\n')
    pdf.output(pdf_path)
    print(f'📄 {pdf_path}')
    print(f'📄 {csv_path}')
    print(f'منتجات {len(products):,} · إجمالي النقص {sold_total:,} · خلصوا {len(zeroed)}')
    for plat, label in PLATFORMS:
        s = per_plat.get(plat)
        if s:
            print(f'  {label:10s} منتجات {s["products"]:5d} | حركوا {s["moved"]:5d} | '
                  f'نقص {s["sold"]:8,d} | إعادة تخزين {s["restocked"]:7,d} | خلصوا {s["zeroed"]:3d}')


if __name__ == '__main__':
    main()
