#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""حركة الستوك بين كل قراءة واللي قبلها (كل 8 ساعات) — مش بس يوم بيوم.

قبل السحب في الورك فلو بناخد نسخة من `data/stock_now.json` (قراءة الران السابق)
ونحفظها في `data/.stock_prev.json`. بعد السحب الأداة دي بتقارن:

    python tools/stock_readings.py

بتضيف:
    data/stock_readings.jsonl   سطر لكل قراءة (إجمالي كل منصة + اللي اتصرف + اللي رجع)
    data/stock_moves.jsonl      سطر لكل منتج اتغير ستوكه في القراءة (dq سالب = اتصرف)
    reports/stock-readings.md   تقرير آخر القراءات
"""
from __future__ import annotations

import collections
import datetime as dt
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
REPORTS = os.path.join(ROOT, 'reports')
PREV = os.path.join(DATA, '.stock_prev.json')
READINGS = os.path.join(DATA, 'stock_readings.jsonl')
MOVES = os.path.join(DATA, 'stock_moves.jsonl')
PLATFORMS = [('safqa', 'Safqa'), ('vendoor', 'Vendoor'), ('timehand', 'Time Hand'),
             ('angazny', 'Angazny'), ('m5zoon', 'M5zoon'), ('mnfean', 'Mnfean'),
             ('shopmart', 'Shopmart'), ('storedooo', 'Storedooo')]
LABEL = dict(PLATFORMS)


def load_json(path, default=None):
    try:
        with open(path, encoding='utf-8') as fh:
            return json.load(fh)
    except Exception:
        return default


def qty_map(path):
    """{plat#id: qty} من ملف stock_now.json."""
    snap = load_json(path) or {}
    out = {}
    for key, q in (snap.get('products') or {}).items():
        if isinstance(q, (int, float)):
            out[key] = q
    return out, str(snap.get('at') or '')


def main():
    now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    cur, at = qty_map(os.path.join(DATA, 'stock_now.json'))
    prev, prev_at = qty_map(PREV)
    if not cur:
        print('⚠️ مفيش stock_now.json — مفيش قراءة')
        return

    totals = collections.defaultdict(int)
    counts = collections.defaultdict(int)
    per_plat = collections.defaultdict(lambda: {'sold': 0, 'restock': 0, 'items': 0})
    moves = []
    for key, q in cur.items():
        plat = key.split('#')[0]
        totals[plat] += q
        counts[plat] += 1
        if key in prev:
            dq = q - prev[key]
            if dq:
                moves.append({'ts': at or now, 'p': plat, 'id': key.split('#')[1],
                              'dq': int(dq)})
                s = per_plat[plat]
                if dq < 0:
                    s['sold'] += -dq
                    s['items'] += 1
                else:
                    s['restock'] += dq

    sold_total = sum(s['sold'] for s in per_plat.values())
    rec = {'ts': now, 'at': at, 'baseline': not prev,
           'products': len(cur),
           'totals': {k: v for k, v in totals.items()},
           'sold': {k: v['sold'] for k, v in per_plat.items() if v['sold']},
           'restock': {k: v['restock'] for k, v in per_plat.items() if v['restock']},
           'moved': len(moves), 'sold_total': sold_total}

    with open(READINGS, 'a', encoding='utf-8') as fh:
        fh.write(json.dumps(rec, ensure_ascii=False, separators=(',', ':')) + '\n')
    if moves:
        with open(MOVES, 'a', encoding='utf-8') as fh:
            for m in moves:
                fh.write(json.dumps(m, ensure_ascii=False, separators=(',', ':')) + '\n')

    # تقرير
    rows = []
    if os.path.isfile(READINGS):
        with open(READINGS, encoding='utf-8') as fh:
            for line in fh:
                try:
                    rows.append(json.loads(line))
                except Exception:
                    continue
    rows = rows[-40:]
    lines = ['# قراءات الستوك كل 8 ساعات', '',
             f'> آخر قراءة: **{at or now}** · منتجات: **{len(cur):,}** · '
             f'اتصرف في القراءة دي: **{sold_total:,}** قطعة'
             + (' · (أول قراءة = خط أساس)' if not prev else ''), '',
             '| القراءة | منتجات | اتصرف | إعادة تخزين | إجمالي القطع |', '|---|---|---|---|---|']
    for r in reversed(rows):
        lines.append(f"| {r.get('at') or r.get('ts')} | {r.get('products', 0):,} | "
                     f"{r.get('sold_total', 0):,} | {sum((r.get('restock') or {}).values()):,} | "
                     f"{sum((r.get('totals') or {}).values()):,} |")
    if sold_total:
        lines += ['', '## اتصرف في آخر قراءة — أعلى 20', '', '| المنصة | الكود | اتصرف |', '|---|---|---|']
        drops = sorted([m for m in moves if m['dq'] < 0], key=lambda m: m['dq'])[:20]
        for m in drops:
            lines.append(f"| {LABEL.get(m['p'], m['p'])} | {m['id']} | {-m['dq']} |")
    os.makedirs(REPORTS, exist_ok=True)
    with open(os.path.join(REPORTS, 'stock-readings.md'), 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(lines) + '\n')

    if os.path.isfile(PREV):
        os.remove(PREV)

    print(f"📄 {READINGS}\n📄 {REPORTS}/stock-readings.md")
    print(f"قراءة {at or now}: منتجات {len(cur):,} · اتصرف {sold_total:,} · "
          f"إعادة تخزين {sum(s['restock'] for s in per_plat.values()):,} · "
          f"{'خط أساس' if not prev else f'{len(moves)} منتج اتغير'}")
    for plat, label in PLATFORMS:
        if plat in per_plat and (per_plat[plat]['sold'] or per_plat[plat]['restock']):
            s = per_plat[plat]
            print(f"  {label:10s} اتصرف {s['sold']:6,d} · رجع {s['restock']:6,d} · "
                  f"منتجات {s['items']:4d}")


if __name__ == '__main__':
    main()
