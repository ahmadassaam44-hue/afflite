#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""«حسبة المنتج» — صفحة بتوريك منين جت أرقام «اتصرف» و«متبقي» لمنتج واحد.

بيقرأ `data/stock_daily.jsonl` (القراءات اليومية الحقيقية) وبيفكّك الحسبة
قراءة قراءة: كل نقص = مبيعات، كل زيادة = توريد (مش مبيعات سالبة).

    python tools/stock_audit.py --name "المنشر"                 # أول منتج مطابق
    python tools/stock_audit.py --plat safqa --id 673a81b8...   # بالمعرّف
    python tools/stock_audit.py --name "المنشر" --month 2026-12

بيطلع: reports/audit-<plat>-<id>.md  و  reports/audit-<plat>-<id>.pdf
"""
from __future__ import annotations

import argparse
import collections
import datetime as dt
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPORTS = os.path.join(ROOT, 'reports')
DATA = os.path.join(ROOT, 'data')
sys.path.insert(0, os.path.join(ROOT, 'tools'))

from stock_pdf import Report, visual  # noqa: E402

NAVY = (31, 42, 68)
GREY = (120, 126, 136)
GREEN = (22, 110, 60)
RED = (150, 30, 30)
SOFT = (244, 246, 250)
LABEL = {'safqa': 'Safqa', 'vendoor': 'Vendoor', 'timehand': 'Time Hand',
         'angazny': 'Angazny', 'm5zoon': 'M5zoon', 'mnfean': 'Mnfean',
         'shopmart': 'Shopmart', 'storedooo': 'Storedooo'}


def load_daily(month=None):
    """{plat#id: [(day, qty, kind), ...]} من السجل اليومي، مرتّب بالتاريخ."""
    path = os.path.join(DATA, 'stock_daily.jsonl')
    series = collections.defaultdict(list)
    if not os.path.isfile(path):
        return series
    with open(path, encoding='utf-8') as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            try:
                r = json.loads(line)
            except ValueError:
                continue
            day = str(r.get('d') or '')
            if month and not day.startswith(month):
                continue
            if r.get('q') is None:
                continue
            series[f"{r.get('p')}#{r.get('id')}"].append((day, int(r['q']), r.get('s')))
    for key in series:
        series[key].sort()
    return series


def pick(series, plat=None, pid=None, name=None):
    """يدوّر على المنتج: بالمعرّف، ولا بالاسم (أول مطابقة)."""
    if pid:
        key = f'{plat}#{pid}' if plat else next(
            (k for k in series if k.split('#', 1)[1] == str(pid)), None)
        if key and key in series:
            return key
        return None
    if not name:
        return None
    want = name.strip()
    # الاسم مش مخزّن في السجل اليومي — بنجيبه من الكتالوجات
    for code in LABEL:
        path = os.path.join(DATA, f'{code}.json')
        if not os.path.isfile(path) or (plat and code != plat):
            continue
        try:
            cat = json.load(open(path, encoding='utf-8'))
        except (ValueError, OSError):
            continue
        for item in cat:
            if want in str(item.get('name') or ''):
                key = f"{code}#{item.get('id')}"
                if key in series:
                    return key
    # احتياطي: البحث في stock_now
    path = os.path.join(DATA, 'stock_now.json')
    if os.path.isfile(path):
        try:
            now = json.load(open(path, encoding='utf-8'))
        except (ValueError, OSError):
            now = {}
        for row in now.get('rows') or []:
            if want in str(row.get('name') or ''):
                key = f"{row.get('plat')}#{row.get('id')}"
                if key in series:
                    return key
    return None


def analyse(rows):
    """يفكّك السلسلة: قائمة خطوات (يوم، من، إلى، تغير، نوع) + إجماليات."""
    steps, sold, restock = [], 0, 0
    for (d0, q0, _s0), (d1, q1, _s1) in zip(rows, rows[1:]):
        delta = q1 - q0
        if delta < 0:
            kind = 'مبيعات'
            sold += -delta
        elif delta > 0:
            kind = 'توريد'
            restock += delta
        else:
            kind = 'ثابت'
        steps.append((d1, q0, q1, delta, kind))
    return steps, sold, restock


def find_meta(key):
    """اسم/سعر/صورة المنتج من الكتالوج أو stock_now."""
    plat, pid = key.split('#', 1)
    meta = {'plat': plat, 'id': pid, 'name': '', 'price': None, 'url': ''}
    for path in (os.path.join(DATA, f'{plat}.json'),):
        if not os.path.isfile(path):
            continue
        try:
            cat = json.load(open(path, encoding='utf-8'))
        except (ValueError, OSError):
            continue
        for item in cat:
            if str(item.get('id')) == pid:
                meta['name'] = str(item.get('name') or '')
                meta['price'] = item.get('price')
                meta['url'] = str(item.get('url') or '')
                return meta
    path = os.path.join(DATA, 'stock_now.json')
    if os.path.isfile(path):
        try:
            now = json.load(open(path, encoding='utf-8'))
        except (ValueError, OSError):
            now = {}
        for row in now.get('rows') or []:
            if str(row.get('id')) == pid and row.get('plat') == plat:
                meta['name'] = str(row.get('name') or '')
                meta['price'] = row.get('price')
                return meta
    return meta


def money(v):
    if not isinstance(v, (int, float)):
        return ''
    return f'{v:,.0f}' if abs(v - round(v)) < 0.01 else f'{v:,.2f}'


def write_md(path, meta, rows, steps, sold, restock):
    first, last = rows[0], rows[-1]
    out = [f"# حسبة الستوك — {meta['name'] or meta['id']}", '',
           f"- المنصة: {LABEL.get(meta['plat'], meta['plat'])}",
           f"- المعرّف: `{meta['id']}`",
           f"- آخر قراءة: {last[0]} · الكمية {last[1]:,}", '',
           '## القراءات', '', '| اليوم | من | إلى | التغير | النوع |', '|---|---|---|---|---|']
    for d, q0, q1, delta, kind in steps:
        out.append(f'| {d} | {q0:,} | {q1:,} | {delta:+,} | {kind} |')
    out += ['', '## الحسبة', '',
            f"- نقص (مبيعات) = **{sold:,}** قطعة",
            f"- توريد (زيادة) = {restock:,} قطعة",
            f"- صافي التغير = {first[1]:,} → {last[1]:,} = {last[1] - first[1]:+,}", '',
            '> «اتصرف» في التقارير = مجموع الانخفاضات اليومية، مش الفرق بين أول وآخر قراءة. '
            'لو المنتج اترجع للمخزون بعد كده، الكمية الحالية بتزيد لكن المبيعات المسجّلة ما بتقلّش.',
            '']
    open(path, 'w', encoding='utf-8').write('\n'.join(out))


def write_pdf(path, meta, rows, steps, sold, restock):
    pdf = Report('', '', 0)
    pdf.set_auto_page_break(False)
    pdf.add_page()
    W, H = pdf.w, pdf.h
    m = 10

    pdf.set_fill_color(*NAVY)
    pdf.rect(0, 0, W, 26, 'F')
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', size=17)
    pdf.set_xy(0, 7)
    pdf.cell(W, 9, visual('حسبة الستوك — تفصيل الأرقام'), align='C')
    pdf.set_font('Amiri', size=9)
    pdf.set_xy(0, 16.5)
    pdf.cell(W, 6, visual(f"{LABEL.get(meta['plat'], meta['plat'])} · آخر قراءة "
                          f"{rows[-1][0]} · الكمية {rows[-1][1]:,}"), align='C')

    pdf.set_text_color(*NAVY)
    pdf.set_font('Amiri', size=12)
    pdf.set_xy(m, 32)
    pdf.cell(W - 2 * m, 7, visual((meta['name'] or meta['id'])[:90]), align='R')

    y = 42
    head = ['التاريخ', 'من', 'إلى', 'التغير', 'النوع']
    widths = [34, 26, 26, 26, 30]
    x = W - m
    for text, w in zip(head, widths):
        x -= w
        pdf.set_fill_color(*NAVY)
        pdf.rtl_cell(x, y, w, 7, text, size=8.5, align='C', color=(255, 255, 255), fill=NAVY)
    y += 7
    for i, (d, q0, q1, delta, kind) in enumerate(steps):
        fill = SOFT if i % 2 == 0 else (255, 255, 255)
        color = RED if delta < 0 else (GREEN if delta > 0 else GREY)
        vals = [(d, NAVY), (f'{q0:,}', NAVY), (f'{q1:,}', NAVY),
                (f'{delta:+,}', color), (kind, color)]
        x = W - m
        for (text, col), w in zip(vals, widths):
            x -= w
            pdf.rtl_cell(x, y, w, 6.6, text, size=8.2, align='C', color=col, fill=fill)
        y += 6.6

    y += 4
    box_h = 30
    pdf.set_fill_color(*SOFT)
    pdf.rect(m, y, W - 2 * m, box_h, 'F')
    pdf.set_draw_color(220, 224, 232)
    pdf.rect(m, y, W - 2 * m, box_h, 'D')
    pdf.set_text_color(*NAVY)
    pdf.set_font('Amiri', size=10)
    pdf.set_xy(m + 4, y + 3)
    pdf.cell(W - 2 * m - 8, 6, visual(f'نقص (مبيعات) = {sold:,} قطعة   ·   '
                                      f'توريد (زيادة) = {restock:,} قطعة'), align='R')
    pdf.set_font('Amiri', size=9)
    first, last = rows[0], rows[-1]
    pdf.set_xy(m + 4, y + 10)
    pdf.cell(W - 2 * m - 8, 5.6, visual(f'أول قراءة {first[1]:,} · آخر قراءة {last[1]:,} · '
                                        f'صافي التغير {last[1] - first[1]:+,}'), align='R')
    pdf.set_text_color(*GREY)
    pdf.set_xy(m + 4, y + 16)
    pitch = ('القاعدة: «اتصرف» = مجموع الانخفاضات اليومية بين القراءات، مش الفرق بين أول وآخر قراءة. '
             'أي زيادة في الكمية بتتسجل «توريد» وبتزوّد المتاح من غير ما تلغي المبيعات المسجّلة.')
    pdf.multi_cell(W - 2 * m - 8, 4.6, visual(pitch), align='R')

    pdf.set_text_color(*GREY)
    pdf.set_font('Amiri', size=8)
    pdf.set_xy(m, H - 18)
    pdf.multi_cell(W - 2 * m, 4.4, visual(
        'المصدر: data/stock_daily.jsonl — قراءة واحدة كل يوم من API المنصة نفسها. '
        'لو المنصة رجّعت مخزون «مفتوح» (999999) المنتج ما بيتسجّلش برقم.'), align='R')
    pdf.output(path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--plat')
    ap.add_argument('--id')
    ap.add_argument('--name')
    ap.add_argument('--month', default=None)
    args = ap.parse_args()

    series = load_daily(args.month)
    key = pick(series, args.plat, args.id, args.name)
    if not key:
        print('مفيش قراءات للمنتج ده في السجل اليومي.')
        return
    rows = series[key]
    if len(rows) < 2:
        print('قراءة واحدة بس — مش ممكن نحسب تغير.', rows)
        return
    meta = find_meta(key)
    steps, sold, restock = analyse(rows)

    slug = f"{meta['plat']}-{meta['id']}"
    md = os.path.join(REPORTS, f'audit-{slug}.md')
    pdf = os.path.join(REPORTS, f'audit-{slug}.pdf')
    os.makedirs(REPORTS, exist_ok=True)
    write_md(md, meta, rows, steps, sold, restock)
    write_pdf(pdf, meta, rows, steps, sold, restock)

    print(f"{meta['name'] or key}  ({key})")
    for d, q0, q1, delta, kind in steps:
        print(f'  {d}: {q0:,} → {q1:,}  ({delta:+,}) {kind}')
    print(f"نقص (مبيعات) = {sold:,} | توريد = {restock:,} | آخر كمية = {rows[-1][1]:,}")
    print('📄', pdf)
    print('📝', md)


if __name__ == '__main__':
    main()
