#!/usr/bin/env python3
"""تقرير أعداد المنتجات لكل مصدر أفلييت.

يبني جدولين من ملفات data/ نفسها (مفيش أي طلبات شبكة):

1) المصدر: عدد المنتجات المتاحة دلوقتي + الرقم اللي نزل من الأول (أعلى ID متسلسل)
   + اللي اتشال من المصدر (purge_archive) + اللي شفناه في أي وقت (اتحاد الحالي والمشال).
2) الكتالوج بتاعنا: كام منتج فعليًا ظاهر عندنا (من data/catalog_counts.json).

الاستخدام:
    python tools/catalog_counts_report.py            # ماركداون على الشاشة
    python tools/catalog_counts_report.py --json     # نفس الأرقام JSON
"""
from __future__ import annotations

import collections
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')

PLATFORMS = [
    ('vendoor', 'Vendoor'),
    ('safqa', 'Safqa'),
    ('timehand', 'Time Hand'),
    ('angazny', 'Angazny'),
    ('m5zoon', 'M5zoon'),
    ('mnfean', 'Mnfean'),
    ('shopmart', 'Shopmart'),
    ('storedooo', 'Storedooo'),
]


def jload(name, default):
    try:
        with open(os.path.join(DATA, name), encoding='utf-8') as fh:
            return json.load(fh)
    except Exception:
        return default


def seq_id(value):
    """أول رقم في الـID لو كان متسلسل (vendoor 6056 / m5zoon 5191-AE / angazny 2955)."""
    m = re.match(r'^\s*(\d{2,7})(?:\D*)$', str(value))
    return int(m.group(1)) if m else None


def main():
    purge = collections.defaultdict(set)
    for row in jload('purge_archive.json', []):
        if isinstance(row, dict):
            purge[str(row.get('plat'))].add(str(row.get('id')))

    priced = collections.defaultdict(set)
    for key in jload('price_history.json', {}):
        if '#' in str(key):
            plat, pid = str(key).split('#', 1)
            priced[plat].add(pid)

    counts = jload('catalog_counts.json', {})
    in_catalog = counts.get('physical_platforms', {}) or {}

    out = []
    for plat, label in PLATFORMS:
        items = jload(f'{plat}.json', [])
        cur = {str(x.get('id')) for x in items if isinstance(x, dict)}
        ids = [i for i in (seq_id(v) for v in cur) if i is not None]
        ever = cur | purge[plat] | priced[plat]
        out.append({
            'plat': plat,
            'label': label,
            'live': len(items),
            'live_unique': len(cur),
            'in_catalog': int(in_catalog.get(plat, 0) or 0),
            'purged': len(purge[plat] - cur),
            'ever_seen': len(ever),
            'id_min': min(ids) if ids else None,
            'id_max': max(ids) if ids else None,
            'id_span': (max(ids) - min(ids) + 1) if ids else None,
            'coverage': round(len(set(ids)) / (max(ids) - min(ids) + 1) * 100, 1) if ids else None,
        })

    if '--json' in sys.argv:
        print(json.dumps(out, ensure_ascii=False, indent=1))
        return

    print('## المتاح دلوقتي مقابل اللي نزل من الأول\n')
    print('| المصدر | متاح دلوقتي | أعلى ID | من أول ID | نسبة الظهور | اتشال من المصدر | شفناه في أي وقت |')
    print('|---|---|---|---|---|---|---|')
    for r in out:
        print('| {label} | {live} | {id_max} | {id_min} | {coverage}% | {purged} | {ever_seen} |'.format(
            label=r['label'],
            live=r['live'],
            id_max=r['id_max'] if r['id_max'] is not None else '—',
            id_min=r['id_min'] if r['id_min'] is not None else '—',
            coverage=r['coverage'] if r['coverage'] is not None else '—',
            purged=r['purged'],
            ever_seen=r['ever_seen'],
        ))

    print('\n## الظاهر في الكتالوج بتاعنا\n')
    print('| المصدر | عند المصدر | ظاهر عندنا |')
    print('|---|---|---|')
    total_src = total_ours = 0
    for r in out:
        total_src += r['live']
        total_ours += r['in_catalog']
        print(f"| {r['label']} | {r['live']} | {r['in_catalog']} |")
    print(f'| **الإجمالي** | **{total_src}** | **{total_ours}** |')


if __name__ == '__main__':
    main()
