#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""مين ستوكه نقص بين يومين — من سجل `data/stock_history.json`.

الافتراضي: آخر يومين في السجل (امبارح ← النهارده). وينفع تحدد أي مدى:

    python tools/stock_drop.py                       # آخر يومين
    python tools/stock_drop.py --from 2026-12-05 --to 2026-12-06
    python tools/stock_drop.py --days 7              # آخر 7 يوم

بيطلع تقرير `reports/stock-drop-<from>-<to>.md` + CSV بنفس الاسم.
"""
from __future__ import annotations

import csv
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
PLATFORMS = [('safqa', 'Safqa'), ('vendoor', 'Vendoor'), ('timehand', 'Time Hand'),
             ('angazny', 'Angazny'), ('m5zoon', 'M5zoon'), ('mnfean', 'Mnfean'),
             ('shopmart', 'Shopmart'), ('storedooo', 'Storedooo')]
LABEL = dict(PLATFORMS)


def names():
    out = {}
    for plat, _ in PLATFORMS:
        for fname in (f'{plat}.json', f'lite_{plat}.json'):
            try:
                with open(os.path.join(DATA, fname), encoding='utf-8') as fh:
                    for item in json.load(fh):
                        key = f"{plat}#{item.get('id')}"
                        if item.get('name'):
                            out.setdefault(key, item['name'])
            except Exception:
                continue
    # احتياطي: الأسماء اللي اتسجلت في السجل اليومي
    try:
        with open(os.path.join(DATA, 'stock_daily.jsonl'), encoding='utf-8') as fh:
            for line in fh:
                try:
                    row = json.loads(line)
                except Exception:
                    continue
                if row.get('n'):
                    out.setdefault(f"{row['p']}#{row['id']}", row['n'])
    except Exception:
        pass
    return out


def value_on(points, day):
    """آخر قيمة مسجلة في اليوم ده (أو None)."""
    vals = [int(p[1]) for p in points if p[0] == day and p[1] is not None]
    return vals[-1] if vals else None


def main():
    with open(os.path.join(DATA, 'stock_history.json'), encoding='utf-8') as fh:
        hist = json.load(fh)
    days = sorted({p[0] for pts in hist.values() for p in pts if isinstance(p, list) and p})
    args = sys.argv[1:]
    if '--from' in args and '--to' in args:
        day_from, day_to = args[args.index('--from') + 1], args[args.index('--to') + 1]
    elif '--days' in args:
        n = max(2, int(args[args.index('--days') + 1]))
        day_to, day_from = days[-1], days[-min(n, len(days))]
    else:
        if len(days) < 2:
            print('السجل فيه يوم واحد بس — محتاج قراءتين على الأقل.')
            return
        day_from, day_to = days[-2], days[-1]

    top_n = 50
    if '--top' in args:
        try:
            top_n = max(1, int(args[args.index('--top') + 1]))
        except Exception:
            top_n = 50

    nm = names()
    drops, rises, gone, new, same = [], [], [], [], 0
    for key, pts in hist.items():
        a, b = value_on(pts, day_from), value_on(pts, day_to)
        if a is None or b is None:
            continue
        plat, pid = key.split('#', 1)
        row = {'plat': plat, 'id': pid, 'name': nm.get(key, ''),
               'from': a, 'to': b, 'delta': b - a}
        if b < a:
            drops.append(row)
        elif b > a:
            rises.append(row)
        else:
            same += 1

    drops.sort(key=lambda r: r['delta'])
    rises.sort(key=lambda r: -r['delta'])

    csv_path = os.path.join(ROOT, 'reports', f'stock-drop-{day_from}_{day_to}.csv')
    os.makedirs(os.path.dirname(csv_path), exist_ok=True)
    with open(csv_path, 'w', encoding='utf-8-sig', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['المصدر', 'الكود', 'المنتج', f'ستوك {day_from}', f'ستوك {day_to}', 'الفرق', 'نسبة النقص %'])
        for r in drops:
            pct = round(-r['delta'] / r['from'] * 100, 1) if r['from'] else 0
            w.writerow([r['plat'], r['id'], r['name'][:90], r['from'], r['to'], r['delta'], pct])

    per = {}
    for r in drops:
        s = per.setdefault(r['plat'], {'n': 0, 'units': 0, 'zero': 0})
        s['n'] += 1
        s['units'] += -r['delta']
        if r['to'] == 0:
            s['zero'] += 1

    lines = [f'# مين ستوكه نقص: {day_from} ← {day_to}', '',
             f'> من `data/stock_history.json` — المنتجات اللي كانت مسجلة في اليومين. '
             f'إجمالي اللي نقص: **{len(drops)} منتج** بـ **{sum(-r["delta"] for r in drops)} قطعة**.', '',
             '| المصدر | منتجات نقصت | إجمالي القطع الناقصة | خلص خالص |',
             '|---|---|---|---|']
    for plat, label in PLATFORMS:
        s = per.get(plat)
        if s:
            lines.append(f"| {label} | {s['n']} | {s['units']} | {s['zero']} |")
    lines += ['', f'## أكبر {min(top_n, len(drops))} انخفاض', '',
              f'| المصدر | المنتج | {day_from} | {day_to} | الفرق | نقص % |',
              '|---|---|---|---|---|---|']
    for r in drops[:top_n]:
        pct = round(-r['delta'] / r['from'] * 100, 1) if r['from'] else 0
        lines.append(f"| {LABEL.get(r['plat'], r['plat'])} | {r['name'][:55]} | {r['from']} | "
                     f"{r['to']} | {r['delta']} | {pct}% |")
    if not drops:
        lines.append('| — | مفيش أي نقص مسجل بين اليومين | — | — | — | — |')
    lines += ['', f'## اللي خلص خالص ({sum(1 for r in drops if r["to"] == 0)})', '']
    zero_rows = [r for r in drops if r['to'] == 0]
    if zero_rows:
        lines += ['| المصدر | المنتج | كان |', '|---|---|---|']
        for r in zero_rows[:40]:
            lines.append(f"| {LABEL.get(r['plat'], r['plat'])} | {r['name'][:55]} | {r['from']} |")
    else:
        lines.append('_مفيش منتج وصل صفر._')

    md_path = os.path.join(ROOT, 'reports', f'stock-drop-{day_from}_{day_to}.md')
    with open(md_path, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(lines) + '\n')
    print('\n'.join(lines))
    print(f'\n📄 {md_path}\n📄 {csv_path}')


if __name__ == '__main__':
    main()
