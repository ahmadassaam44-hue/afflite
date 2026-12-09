#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""PDF «المنتجات المتشابهة»: تجميع المنتجات اللي اسمها بيدل على نفس المنتج
(على منصات مختلفة أو مكرر على نفس المنصة) — ومعاهم اللي مخزونهم خلص.

    python tools/similar_products_pdf.py
    python tools/similar_products_pdf.py --min-jaccard 0.70 --only-cross

بيطلع:
    reports/similar-products.pdf
    reports/similar-products.csv   (كل الأعضاء بالـgroup)

الطريقة: تطبيع الاسم (شيل الأكواد بين أقواس، توحيد الهمزات/التاء/الياء، شيل كلمات
زي «مخزن / قطعة / باندل»)، ثم تشابه Jaccard على كلمات الاسم + شرط إن السعرين
قريبين من بعض، وتجميع بشرط إن كل عضو متشابه مع كل أعضاء المجموعة (مش تسلسل).
"""
from __future__ import annotations

import argparse
import collections
import csv
import json
import os
import re
import sys
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
REPORTS = os.path.join(ROOT, 'reports')
sys.path.insert(0, os.path.join(ROOT, 'tools'))

from fpdf import FPDF  # noqa: E402
from stock_pdf import ensure_font, visual  # noqa: E402
from stock_exclusions import keys as excluded_keys  # noqa: E402

NAVY = (31, 42, 68)
GREY = (120, 126, 136)
GREEN = (22, 110, 60)
RED = (150, 30, 30)
AMBER = (176, 108, 12)
SOFT = (244, 246, 250)
LABEL = {'safqa': 'Safqa', 'vendoor': 'Vendoor', 'timehand': 'Time Hand',
         'angazny': 'Angazny', 'shopmart': 'Shopmart', 'm5zoon': 'M5zoon',
         'mnfean': 'Mnfean'}
ORDER = ['safqa', 'vendoor', 'timehand', 'angazny', 'shopmart', 'm5zoon', 'mnfean']
STOP = {'مخزن', 'مخزون', 'قطعة', 'قطعه', 'قطع', 'عدد', 'العدد', 'باكدج', 'باندل',
        'عرض', 'عروض', 'تخفيضات', 'جملة', 'جمله', 'مصنع', 'الاصلي', 'اصلي', 'جديد',
        'الجديد', 'سعر', 'خاص', 'توفير', 'هدية', 'هديه', 'مجانا', 'كيت', 'طقم',
        'مجموعه', 'مجموعة', 'سيت', 'حجم'}


def clean(t):
    return ''.join(ch for ch in str(t) if ord(ch) <= 0x2100).strip()


class Doc(FPDF):
    def __init__(self):
        super().__init__(orientation='L', unit='mm', format='A4')
        self.set_auto_page_break(False)
        self.set_margins(8, 8, 8)
        self.add_font('Amiri', '', ensure_font())
        self.set_text_shaping(False)

    def cell_rtl(self, x, y, w, h, text, size=7.4, align='C', color=(0, 0, 0),
                 fill=None, border=True):
        self.set_font('Amiri', size=size)
        self.set_text_color(*color)
        if fill:
            self.set_fill_color(*fill)
        self.set_xy(x, y)
        self.cell(w, h, visual(text), border=1 if border else 0, align=align,
                  fill=bool(fill), new_x='RIGHT', new_y='TOP')

    def fit(self, text, width, size):
        self.set_font('Amiri', size=size)
        text = clean(text)
        if self.get_string_width(visual(text)) <= width:
            return text
        while text and self.get_string_width(visual(text + '…')) > width:
            text = text[:-1]
        return text + '…'

    def footer(self):
        self.set_y(-8)
        self.set_font('Amiri', size=7)
        self.set_text_color(*GREY)
        self.cell(0, 4, visual(f'صفحة {self.page_no()} — تقرير ستوك المنتجات'), align='C')


def money(v):
    if not isinstance(v, (int, float)):
        return '—'
    v = round(v)
    return f'{v:,}'


def norm(name):
    s = unicodedata.normalize('NFKC', str(name or ''))
    s = re.sub(r'\([^)]*\)', ' ', s)
    s = re.sub(r'[\u064B-\u0652\u0640]', '', s)
    s = s.replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا').replace('ى', 'ي').replace('ة', 'ه')
    s = re.sub(r'[^\w\u0600-\u06FF]+', ' ', s)
    return {t for t in s.lower().split() if len(t) > 1 and t not in STOP}


def load_pool():
    """كل المنتجات: الكتالوجات + القراءة الحالية + أيام السجل (عشان اللي خرج من الكتالوج)."""
    pool = {}

    def put(plat, pid, name, price):
        key = f'{plat}#{pid}'
        cur = pool.get(key)
        if cur is None or (not cur['name'] and name):
            pool[key] = {'plat': plat, 'id': str(pid), 'name': str(name or ''),
                         'price': price if isinstance(price, (int, float)) else None}

    for plat in ORDER:
        for fname in (f'{plat}.json', f'lite_{plat}.json'):
            path = os.path.join(DATA, fname)
            if not os.path.isfile(path):
                continue
            try:
                cat = json.load(open(path, encoding='utf-8'))
            except Exception:
                continue
            if isinstance(cat, list) and cat:
                for it in cat:
                    if isinstance(it, dict):
                        put(plat, it.get('id'), it.get('name'), it.get('price'))
                break

    path = os.path.join(DATA, 'stock_now.json')
    now_at, now = '', {}
    if os.path.isfile(path):
        try:
            data = json.load(open(path, encoding='utf-8'))
        except Exception:
            data = {}
        now_at = str(data.get('at') or '')
        for row in data.get('rows') or []:
            put(row.get('plat'), row.get('id'), row.get('name'), row.get('price'))
            now[f"{row.get('plat')}#{row.get('id')}"] = row

    series = collections.defaultdict(dict)
    names = {}
    with open(os.path.join(DATA, 'stock_daily.jsonl'), encoding='utf-8') as fh:
        for line in fh:
            try:
                r = json.loads(line)
            except Exception:
                continue
            key = f"{r['p']}#{r['id']}"
            if r.get('q') is not None:
                series[key][r['d']] = int(r['q'])
            if r.get('n'):
                names[key] = r['n']
            if r.get('pr') is not None:
                put(r['p'], r['id'], names.get(key, ''), r.get('pr'))
            else:
                put(r['p'], r['id'], names.get(key, ''), None)
    for key, nm in names.items():
        if key in pool and not pool[key]['name']:
            pool[key]['name'] = nm
    return pool, now, series, now_at


def all_pairs(items, price_lo=0.55, price_hi=1.8):
    """{(a,b): jaccard} لكل زوج عنده كلمتين مشتركين على الأقل."""
    inv = collections.defaultdict(list)
    for i, it in enumerate(items):
        for t in it['toks']:
            inv[t].append(i)
    cand = collections.Counter()
    for t, ids in inv.items():
        if len(ids) > 80:
            continue
        for a in range(len(ids)):
            for b in range(a + 1, len(ids)):
                cand[(ids[a], ids[b])] += 1

    out = {}
    for (a, b), shared in cand.items():
        if shared < 2:
            continue
        A, B = items[a], items[b]
        inter = len(A['toks'] & B['toks'])
        if not inter:
            continue
        pa, pb = A['price'], B['price']
        if isinstance(pa, (int, float)) and isinstance(pb, (int, float)) and pa > 0 and pb > 0:
            if not (price_lo <= pa / pb <= price_hi):
                continue
        out[(a, b)] = inter / len(A['toks'] | B['toks'])
    return out


def build_clusters(items, min_jaccard, price_lo=0.55, price_hi=1.8):
    pmap = all_pairs(items, price_lo, price_hi)

    def sim(a, b):
        j = pmap.get((a, b)) or pmap.get((b, a)) or 0.0
        if not j:
            return 0.0
        A, B = items[a], items[b]
        inter = len(A['toks'] & B['toks'])
        c = inter / min(len(A['toks']), len(B['toks']))
        if j >= min_jaccard or (inter >= 4 and c >= 0.7):
            return j
        return 0.0

    pairs = [(sim(a, b), a, b) for (a, b) in pmap if sim(a, b) > 0]
    pairs.sort(reverse=True)
    clusters, assign = [], {}
    gate = max(0.55, min_jaccard - 0.03)
    for s, a, b in pairs:
        ca, cb = assign.get(a), assign.get(b)
        if ca is None and cb is None:
            cid = len(clusters)
            clusters.append([a, b])
            assign[a] = assign[b] = cid
        elif ca is not None and cb is None:
            if all(sim(a, m) >= gate for m in clusters[ca]):
                clusters[ca].append(b)
                assign[b] = ca
        elif cb is not None and ca is None:
            if all(sim(b, m) >= gate for m in clusters[cb]):
                clusters[cb].append(a)
                assign[a] = cb
        elif ca != cb:
            if all(sim(x, y) >= gate for x in clusters[ca] for y in clusters[cb]):
                clusters[ca] += clusters[cb]
                for m in clusters[cb]:
                    assign[m] = ca
                clusters[cb] = []
    return [c for c in clusters if len(c) > 1]


def status_of(row):
    if not row:
        return 'مش متاح', None
    kind = str(row.get('kind') or '')
    if kind == 'zero':
        return 'خلص', 0
    if kind == 'low':
        return 'قرب يخلص', row.get('qty')
    if kind == 'open':
        return 'مفتوح', None
    qty = row.get('qty')
    return ('متاح', qty) if qty is not None else ('مفتوح', None)


def pairs_section(pdf, items, now, series, lo=0.5, hi=0.68, top=250):
    """أزواج متشابهة (نفس نوع المنتج) على منصات مختلفة — للمقارنة."""
    pmap = all_pairs(items)
    cand = []
    for (a, b), j in pmap.items():
        if not (lo <= j < hi):
            continue
        A, B = items[a], items[b]
        if A['plat'] == B['plat']:
            continue
        if len(A['toks'] & B['toks']) < 3:
            continue
        cand.append((j, a, b))
    cand.sort(reverse=True)
    if not cand:
        return
    W, H = pdf.w, pdf.h
    m = 8
    cols = [('#', 7), ('تشابه', 13), ('المنتج', 72), ('المنصة', 17), ('السعر', 15),
            ('الحالة', 19), ('الكمية', 17), ('المنتج المقابل', 72), ('المنصة', 17),
            ('السعر', 15), ('الحالة', 19), ('الكمية', 17)]
    row_h = 4.8

    def head(y, title):
        pdf.set_fill_color(*(22, 110, 60))
        pdf.rect(0, 0, W, 11, 'F')
        pdf.set_text_color(255, 255, 255)
        pdf.set_font('Amiri', size=10.5)
        pdf.set_xy(0, 2)
        pdf.cell(W, 7, visual(title), align='C')
        x = W - m
        for text, w in cols:
            x -= w
            pdf.cell_rtl(x, y, w, 5.6, text, size=7.2, color=(255, 255, 255),
                         fill=(22, 110, 60))
        return y + 5.6

    def row_of(it):
        key = f"{it['plat']}#{it['id']}"
        st, qty = status_of(now.get(key))
        return st, qty

    pdf.add_page()
    y = head(13, f'متشابهة (نفس نوع المنتج) على منصات مختلفة — أعلى {min(top, len(cand))}')
    for i, (j, a, b) in enumerate(cand[:top], 1):
        if y + row_h > H - 9:
            pdf.add_page()
            y = head(13, 'متشابهة على منصات مختلفة — تابع')
        A, B = items[a], items[b]
        sa, qa = row_of(A)
        sb, qb = row_of(B)
        ca = RED if sa == 'خلص' else (GREY if sa in ('مفتوح', 'مش متاح') else
                                      (AMBER if sa == 'قرب يخلص' else GREEN))
        cb = RED if sb == 'خلص' else (GREY if sb in ('مفتوح', 'مش متاح') else
                                      (AMBER if sb == 'قرب يخلص' else GREEN))
        vals = [(str(i), NAVY, 'C'), (f'{j*100:.0f}%', GREY, 'C'),
                (pdf.fit(A['name'], 70, 6.8), NAVY, 'R'),
                (LABEL.get(A['plat'], A['plat']), GREY, 'C'),
                (money(A['price']), GREEN, 'C'), (sa, ca, 'C'),
                (f'{qa:,}' if qa is not None else '—', NAVY, 'C'),
                (pdf.fit(B['name'], 70, 6.8), NAVY, 'R'),
                (LABEL.get(B['plat'], B['plat']), GREY, 'C'),
                (money(B['price']), GREEN, 'C'), (sb, cb, 'C'),
                (f'{qb:,}' if qb is not None else '—', NAVY, 'C')]
        x = W - m
        for (text, color, al), (_t, w) in zip(vals, cols):
            x -= w
            pdf.cell_rtl(x, y, w, row_h, text, size=6.8, align=al, color=color,
                         fill=SOFT if i % 2 == 0 else None)
        y += row_h
    print(f'أزواج متشابهة معروضة: {min(top, len(cand))} من {len(cand)}')


def zero_section(pdf, items, now, series, top=200):
    """كل المنتجات اللي مخزونها خلص (صفر) — حتى لو مش ليها شبيه."""
    zeroes = []
    for it in items:
        key = f"{it['plat']}#{it['id']}"
        st, qty = status_of(now.get(key))
        if st != 'خلص':
            continue
        qs = sorted(series.get(key, {}).items())
        prev = next(((d, q) for d, q in reversed(qs) if q > 0), None)
        zeroes.append({'it': it, 'prev': prev})
    if not zeroes:
        return 0
    zeroes.sort(key=lambda z: -(z['prev'][1] if z['prev'] else 0))
    W, H = pdf.w, pdf.h
    m = 8
    cols = [('#', 7), ('المنتج', 120), ('المنصة', 20), ('السعر', 18),
            ('الحالة', 20), ('آخر كمية قبل كده', 30), ('اليوم', 24)]
    row_h = 4.9

    def head(y, title):
        pdf.set_fill_color(*RED)
        pdf.rect(0, 0, W, 11, 'F')
        pdf.set_text_color(255, 255, 255)
        pdf.set_font('Amiri', size=10.5)
        pdf.set_xy(0, 2)
        pdf.cell(W, 7, visual(title), align='C')
        x = W - m
        for text, w in cols:
            x -= w
            pdf.cell_rtl(x, y, w, 5.6, text, size=7.4, color=(255, 255, 255), fill=RED)
        return y + 5.6

    pdf.add_page()
    y = head(13, f'منتجات مخزونها خلص ({len(zeroes)}) — حتى لو مش ليها شبيه')
    for i, z in enumerate(zeroes[:top], 1):
        if y + row_h > H - 9:
            pdf.add_page()
            y = head(13, 'منتجات مخزونها خلص — تابع')
        it = z['it']
        prev = z['prev']
        vals = [(str(i), NAVY, 'C'), (pdf.fit(it['name'], 118, 7.2), NAVY, 'R'),
                (LABEL.get(it['plat'], it['plat']), GREY, 'C'),
                (money(it['price']), GREEN, 'C'), ('خلص', RED, 'C'),
                (f'{prev[1]:,}' if prev else '—', NAVY, 'C'),
                (prev[0] if prev else '—', NAVY, 'C')]
        x = W - m
        for (text, color, al), (_t, w) in zip(vals, cols):
            x -= w
            pdf.cell_rtl(x, y, w, row_h, text, size=7, align=al, color=color,
                         fill=SOFT if i % 2 == 0 else None)
        y += row_h
    return len(zeroes)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--min-jaccard', type=float, default=0.68)
    ap.add_argument('--only-cross', action='store_true')
    ap.add_argument('--max-groups', type=int, default=400)
    args = ap.parse_args()

    pool, now, series, now_at = load_pool()
    skip = excluded_keys()
    items = [it for it in pool.values() if len(norm(it['name'])) >= 2
             and f"{it['plat']}#{it['id']}" not in skip]
    for it in items:
        it['toks'] = norm(it['name'])
    clusters = build_clusters(items, args.min_jaccard)
    clusters.sort(key=lambda c: (-len({items[i]['plat'] for i in c}), -len(c)))

    groups = []
    for c in clusters:
        members = [items[i] for i in c]
        plats = {m['plat'] for m in members}
        if args.only_cross and len(plats) < 2:
            continue
        rows = []
        for m in members:
            key = f"{m['plat']}#{m['id']}"
            st, qty = status_of(now.get(key))
            pts = series.get(key, {})
            qs = sorted(pts.items())
            sold = sum(a[1] - b[1] for a, b in zip(qs, qs[1:]) if b[1] < a[1])
            rest = sum(b[1] - a[1] for a, b in zip(qs, qs[1:]) if b[1] > a[1])
            rows.append({'plat': m['plat'], 'id': m['id'], 'name': m['name'],
                         'price': m['price'], 'status': st, 'qty': qty,
                         'sold': sold, 'restock': rest, 'days': len(qs)})
        rows.sort(key=lambda r: (ORDER.index(r['plat']) if r['plat'] in ORDER else 9,
                                 -(r['price'] or 0)))
        prices = [r['price'] for r in rows if isinstance(r['price'], (int, float)) and r['price']]
        groups.append({'rows': rows, 'plats': len(plats),
                       'min': min(prices) if prices else None,
                       'max': max(prices) if prices else None,
                       'sold': sum(r['sold'] for r in rows),
                       'zero': sum(1 for r in rows if r['status'] == 'خلص')})
    groups = groups[:args.max_groups]

    pdf = Doc()
    W, H = pdf.w, pdf.h
    m = 8
    # ---------- غلاف ----------
    pdf.add_page()
    pdf.set_fill_color(*NAVY)
    pdf.rect(0, 0, W, 30, 'F')
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', size=19)
    pdf.set_xy(0, 7)
    pdf.cell(W, 10, visual('المنتجات المتشابهة — كل المنصات وكل الأيام'), align='C')
    pdf.set_font('Amiri', size=9.6)
    pdf.set_xy(0, 19)
    pdf.cell(W, 6, visual(f'{len(groups)} مجموعة · {sum(len(g["rows"]) for g in groups)} منتج '
                          f'· قراءة {now_at[:16].replace("T", " ")} UTC'), align='C')

    cross = [g for g in groups if g['plats'] > 1]
    zeros = sum(g['zero'] for g in groups)
    pdf.set_text_color(*NAVY)
    pdf.set_font('Amiri', size=10)
    pdf.set_xy(m, 38)
    pdf.multi_cell(W - 2 * m, 5,
                   visual(f'متشابهة على أكتر من منصة: {len(cross)} مجموعة   ·   '
                          f'متشابهة على نفس المنصة: {len(groups) - len(cross)} مجموعة   ·   '
                          f'أعضاء مخزونهم خلص: {zeros} منتج'), align='R')
    pdf.set_text_color(*GREY)
    pdf.set_font('Amiri', size=8.4)
    pdf.set_xy(m, 48)
    pdf.multi_cell(W - 2 * m, 4.6,
                   visual('إزاي بنحكم إن منتجين متشابهين: اسم المنتج بعد شيل الأكواد بين أقواس '
                          'وتوحيد الهمزات/التاء/الياء وشيل كلمات زي «مخزن/قطعة/باندل»، وبعدين '
                          'نسبة تطابق الكلمات 68% أو أكتر + السعرين قريبين من بعض. التجميع بيشترط إن '
                          'كل عضو متشابه مع كل أعضاء المجموعة (مش سلسلة). «خلص» = الكمية صفر في '
                          'آخر قراءة، و«مش متاح» = المنتج مش في القراءة الحالية خالص.'), align='R')

    # ---------- المجموعات ----------
    cols = [('#', 7), ('المنتج', 100), ('المنصة', 20), ('السعر', 17),
            ('الحالة', 22), ('الكمية الحالية', 24), ('اتسحب في الفترة', 24),
            ('رجع للمخزون', 22), ('أيام مسجّلة', 20)]
    row_h = 4.7

    def head(y, title):
        pdf.set_fill_color(*NAVY)
        pdf.rect(0, 0, W, 11, 'F')
        pdf.set_text_color(255, 255, 255)
        pdf.set_font('Amiri', size=10.5)
        pdf.set_xy(0, 2)
        pdf.cell(W, 7, visual(title), align='C')
        x = W - m
        for text, w in cols:
            x -= w
            pdf.cell_rtl(x, y, w, 5.6, text, size=7.2, color=(255, 255, 255), fill=NAVY)
        return y + 5.6

    pdf.add_page()
    y = head(13, 'المجموعات المتشابهة — كل عضو بالسعر والحالة')
    for gi, g in enumerate(groups, 1):
        need = row_h * (len(g['rows']) + 1) + 2
        if y + need > H - 9:
            pdf.add_page()
            y = head(13, f'المجموعات المتشابهة — تابع ({gi})')
        # هيدر المجموعة
        title = (f'مجموعة {gi} · {len(g["rows"])} منتج · '
                 f'{g["plats"]} منصة · سعر من {money(g["min"])} لـ {money(g["max"])}')
        if g['zero']:
            title += f' · خلص منها {g["zero"]}'
        pdf.set_fill_color(232, 236, 244)
        pdf.rect(m, y, W - 2 * m, 5.4, 'F')
        pdf.set_text_color(*NAVY)
        pdf.set_font('Amiri', size=8)
        pdf.set_xy(m + 3, y + 0.8)
        pdf.cell(W - 2 * m - 6, 4, visual(title), align='R')
        y += 5.4
        for i, r in enumerate(g['rows'], 1):
            color = RED if r['status'] == 'خلص' else (AMBER if r['status'] == 'قرب يخلص'
                                                      else (GREY if r['status'] in ('مفتوح', 'مش متاح')
                                                            else GREEN))
            vals = [(str(i), NAVY, 'C'),
                    (pdf.fit(r['name'], 98, 6.9), NAVY, 'R'),
                    (LABEL.get(r['plat'], r['plat']), GREY, 'C'),
                    (money(r['price']), GREEN, 'C'),
                    (r['status'], color, 'C'),
                    (f"{r['qty']:,}" if r['qty'] is not None else '—', NAVY, 'C'),
                    (str(r['sold']) if r['sold'] else '—', RED if r['sold'] else GREY, 'C'),
                    (f"+{r['restock']:,}" if r['restock'] else '—',
                     GREEN if r['restock'] else GREY, 'C'),
                    (str(r['days']), NAVY, 'C')]
            x = W - m
            for (text, col, al), (_t, w) in zip(vals, cols):
                x -= w
                pdf.cell_rtl(x, y, w, row_h, text, size=6.9, align=al, color=col,
                             fill=SOFT if i % 2 == 0 else None)
            y += row_h
        y += 1.5

    pairs_section(pdf, items, now, series)
    n_zero = zero_section(pdf, items, now, series)

    out = os.path.join(REPORTS, 'similar-products.pdf')
    pdf.output(out)
    with open(os.path.join(REPORTS, 'similar-products.csv'), 'w',
              encoding='utf-8-sig', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['المجموعة', 'المنصة', 'الاسم', 'السعر', 'الحالة', 'الكمية_الحالية',
                    'اتسحب_في_الفترة', 'رجع_للمخزون', 'أيام_مسجّلة', 'المعرّف'])
        for gi, g in enumerate(groups, 1):
            for r in g['rows']:
                w.writerow([gi, LABEL.get(r['plat'], r['plat']), r['name'], r['price'],
                            r['status'], r['qty'], r['sold'], r['restock'], r['days'], r['id']])
    print('📄', out)
    print('📊', out.replace('.pdf', '.csv'))
    print(f'مجموعات: {len(groups)} · أعضاء: {sum(len(g["rows"]) for g in groups)} · '
          f'على أكتر من منصة: {len(cross)} · خلص: {zeros}')


if __name__ == '__main__':
    main()
