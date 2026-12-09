#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""قائمة المنتجات المستبعدة من التقارير لأن حركتها مشكوك إنها «تصفية/تحويل مخزن»
مش مبيعات حقيقية.

    python tools/stock_exclusions.py --build     # يبني القائمة من السجل اليومي
    python tools/stock_exclusions.py --show      # يعرضها

القاعدة: المنتج نزل 70% أو أكتر في يوم واحد بكمية 100 قطعة أو أكتر،
والمخزون ما رجعش يزيد تاني بعد كده في الفترة المسجّلة.
لو رجع المخزون بعدها (زي «المنشر العامودي» 404 ← 52 ← 255) يبقى مبيعات حقيقية ومش مستبعد.

الملف: `data/stock_excluded.json` — تقدر تشيل أي منتج منه يدويًا ويرجع للتقارير.
"""
from __future__ import annotations

import argparse
import json
import os
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
PATH = os.path.join(DATA, 'stock_excluded.json')
LABEL = {'safqa': 'Safqa', 'vendoor': 'Vendoor', 'timehand': 'Time Hand',
         'angazny': 'Angazny', 'shopmart': 'Shopmart', 'm5zoon': 'M5zoon',
         'mnfean': 'Mnfean'}


def load():
    """{ 'plat#id': {...} } — القائمة الحالية."""
    if not os.path.isfile(PATH):
        return {}
    try:
        data = json.load(open(PATH, encoding='utf-8'))
    except Exception:
        return {}
    return data.get('products') or {}


def keys():
    return set(load())


def is_excluded(key):
    return key in load()


def build(drop_ratio=0.7, min_drop=100):
    """يبني القائمة من `data/stock_daily.jsonl` ويحفظها."""
    series = defaultdict(dict)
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
    out = {}
    for key, pts in series.items():
        days = sorted(pts)
        for i, day in enumerate(days):
            q = pts[day]
            prev = None
            for x in reversed(days[:i]):
                if x in pts:
                    prev = pts[x]
                    break
            if prev is None or q >= prev:
                continue
            drop = prev - q
            if drop < min_drop or drop < drop_ratio * prev:
                continue
            later = [pts[x] for x in days[i + 1:]]
            if any(v > q for v in later):        # رجع المخزون → مبيعات حقيقية
                continue
            plat = key.split('#', 1)[0]
            out[key] = {'plat': plat, 'label': LABEL.get(plat, plat),
                        'name': names.get(key, ''), 'day': day, 'prev': prev,
                        'qty': q, 'drop': drop,
                        'reason': f'نزل {drop:,} قطعة ({drop / prev:.0%}) في يوم واحد '
                                  f'والمخزون ما رجعش — مشكوك إنه تحويل/تصفية مخزن'}
    json.dump({'updated': __import__('datetime').datetime.now(
        __import__('datetime').timezone.utc).isoformat(timespec='seconds'),
        'rule': f'هبوط ≥ {drop_ratio:.0%} و ≥ {min_drop} قطعة في يوم واحد بدون رجوع للمخزون',
        'products': out}, open(PATH, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--build', action='store_true')
    ap.add_argument('--show', action='store_true')
    ap.add_argument('--drop-ratio', type=float, default=0.7)
    ap.add_argument('--min-drop', type=int, default=100)
    args = ap.parse_args()
    if args.build:
        out = build(args.drop_ratio, args.min_drop)
        print(f'اتحفظ {len(out)} منتج في {PATH}')
    cur = load()
    if args.show or not args.build:
        for key, v in sorted(cur.items(), key=lambda kv: -kv[1].get('drop', 0)):
            print(f"{v.get('label', ''):9s} {v.get('name', '')[:46]:46s} "
                  f"{v.get('day', '')} {v.get('prev')} → {v.get('qty')}")
        print(f'الإجمالي: {len(cur)} منتج · '
              f"{sum(v.get('drop', 0) for v in cur.values()):,} قطعة")


if __name__ == '__main__':
    main()
