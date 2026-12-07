#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""سجل يومي لكل منتج على كل المنصات: الستوك والسعر والحالة يوم بيوم.

بيقرا القراءة الحالية من `data/stock_now.json` (اللي `tools/stock_snapshot.py` بيطلعها)
وبيضيف سطر لكل منتج في `data/stock_daily.jsonl` — سطر واحد لكل منتج لكل يوم:

    {"d":"2026-12-05","p":"vendoor","id":"6056","n":"NEW BALANCE","q":150,"pr":499,"s":"in","c":"أحذية"}

الحالات: in = متاح · low = آخر 5 قطع أو أقل · zero = خلص · open = ستوك مفتوح (مفيش رقم)
        gone = كان موجود قبل كده واختفى من المنصة.

- إعادة التشغيل في نفس اليوم بتستبدل سطور اليوم (مش بتكررها).
- بيحتفظ بآخر 180 يوم وبيحذف الأقدم.
- التقرير: `reports/stock-daily.md` (ملخص كل يوم لكل منصة + آخر التحركات).

الاستخدام:
    python tools/stock_daily.py            # يسجل النهارده + يحدّث التقرير
    python tools/stock_daily.py --report   # التقرير بس
"""
from __future__ import annotations

import collections
import datetime
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
DAILY = os.path.join(DATA, 'stock_daily.jsonl')
KEEP_DAYS = 60
PLATFORMS = [('safqa', 'Safqa'), ('vendoor', 'Vendoor'), ('timehand', 'Time Hand'),
             ('angazny', 'Angazny'), ('m5zoon', 'M5zoon'), ('mnfean', 'Mnfean'),
             ('shopmart', 'Shopmart'), ('storedooo', 'Storedooo')]
LABEL = dict(PLATFORMS)


def load_lines():
    if not os.path.isfile(DAILY):
        return []
    out = []
    with open(DAILY, encoding='utf-8') as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            try:
                row = json.loads(line)
            except Exception:
                continue
            if isinstance(row, dict) and row.get('d') and row.get('p'):
                out.append(row)
    return out


def save_lines(rows):
    rows.sort(key=lambda r: (r['d'], r['p'], str(r['id'])))
    tmp = DAILY + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as fh:
        for row in rows:
            fh.write(json.dumps(row, ensure_ascii=False, separators=(',', ':')) + '\n')
    os.replace(tmp, DAILY)


def snapshot():
    with open(os.path.join(DATA, 'stock_now.json'), encoding='utf-8') as fh:
        return json.load(fh)


def record():
    snap = snapshot()
    day = str(snap.get('at') or '')[:10] or datetime.datetime.now().strftime('%Y-%m-%d')
    rows = [r for r in load_lines() if r['d'] != day]

    # آخر يوم قبل النهارده: عشان نعرف مين اختفى ومين جديد
    prev_day = max((r['d'] for r in rows), default='')
    prev_keys = {f"{r['p']}#{r['id']}" for r in rows if r['d'] == prev_day}
    today_keys = set()

    for item in snap.get('rows') or []:
        key = f"{item['plat']}#{item['id']}"
        today_keys.add(key)
        row = {'d': day, 'p': item['plat'], 'id': str(item['id']), 'q': item.get('qty'),
               'pr': item.get('price'), 's': item.get('kind') or 'open'}
        # الاسم بيتسجل أول يوم بس (بيوفر ~40% من حجم الملف) — والباقي بياخده من الكتالوج
        if key not in prev_keys:
            row['n'] = (item.get('name') or '')[:90]
            row['c'] = item.get('category') or ''
        rows.append(row)

    # اللي كان موجود امبارح ومش موجود النهارده = اتشال من المنصة
    for r in rows:
        if r['d'] != prev_day:
            continue
        if f"{r['p']}#{r['id']}" not in today_keys:
            rows.append({'d': day, 'p': r['p'], 'id': str(r['id']), 'n': r.get('n', ''),
                         'q': 0, 'pr': r.get('pr'), 's': 'gone'})

    # تقليم الأيام القديمة
    days = sorted({r['d'] for r in rows})
    if len(days) > KEEP_DAYS:
        cutoff = set(days[:len(days) - KEEP_DAYS])
        rows = [r for r in rows if r['d'] not in cutoff]

    save_lines(rows)
    n_today = sum(1 for r in rows if r['d'] == day)
    print(f'🗓️ {day}: {n_today} سطر ({len(rows)} سطر إجمالي في السجل)')
    return day


def report():
    rows = load_lines()
    if not rows:
        print('السجل فاضي — شغّل tools/stock_snapshot.py --fetch الأول')
        return
    by_day = collections.defaultdict(lambda: collections.defaultdict(lambda: collections.Counter()))
    for r in rows:
        c = by_day[r['d']][r['p']]
        c['products'] += 1
        c[r.get('s') or 'open'] += 1
        if isinstance(r.get('q'), (int, float)) and r.get('s') in ('in', 'low', 'zero'):
            c['units'] += int(r['q'])
    days = sorted(by_day)[-14:]

    lines = ['# سجل الستوك والمنتجات — يوم بيوم', '',
             f'> المصدر: `data/stock_daily.jsonl` — سطر لكل منتج لكل يوم. '
             f'عدد الأيام المسجلة: {len({r["d"] for r in rows})} · عدد السطور: {len(rows)}.', '']
    lines += ['## إجمالي المنصات كل يوم', '',
              '| اليوم | منتجات | متاح | آخر 5 قطع | خلص | ستوك مفتوح | اتشال | إجمالي القطع |',
              '|---|---|---|---|---|---|---|---|']
    for day in days:
        agg = collections.Counter()
        for plat, c in by_day[day].items():
            agg.update(c)
        lines.append(f"| {day} | {agg['products']} | {agg['in']} | {agg['low']} | {agg['zero']} | "
                     f"{agg['open']} | {agg['gone']} | {agg['units']} |")

    lines += ['', '## آخر يوم — تفصيل بالمنصة', '',
              '| المنصة | منتجات | متاح | آخر 5 قطع | خلص | ستوك مفتوح | اتشال | إجمالي القطع |',
              '|---|---|---|---|---|---|---|---|']
    for plat, label in PLATFORMS:
        c = by_day[days[-1]].get(plat)
        if not c:
            continue
        lines.append(f"| {label} | {c['products']} | {c['in']} | {c['low']} | {c['zero']} | "
                     f"{c['open']} | {c['gone']} | {c['units']} |")

    # المنتجات اللي نزلت أو خلصت في آخر يوم
    if len(days) >= 2:
        today, prev = days[-1], days[-2]
        today_keys = {(r['p'], str(r['id'])): r for r in rows if r['d'] == today}
        prev_keys = {(r['p'], str(r['id'])): r for r in rows if r['d'] == prev}
        new = [r for k, r in today_keys.items() if k not in prev_keys and r.get('s') != 'gone']
        gone = [r for r in today_keys.values() if r.get('s') == 'gone']
        zero = [r for r in today_keys.values() if r.get('s') == 'zero']
        names = {}
        for r in rows:
            if r.get('n'):
                names[(r['p'], str(r['id']))] = r['n']
        lines += ['', f'## تحركات {prev} ← {today}', '',
                  f'- منتجات جديدة ظهرت: **{len(new)}**',
                  f'- منتجات اتشالت من المنصة: **{len(gone)}**',
                  f'- منتجات خلص ستوكها: **{len(zero)}**']
        for title, items in (('أحدث المنتجات', new[:15]), ('اللي اتشال', gone[:15]), ('اللي خلص', zero[:15])):
            if not items:
                continue
            lines += ['', f'### {title}', '', '| المنصة | المنتج |', '|---|---|']
            for r in items:
                nm = names.get((r['p'], str(r['id']))) or r.get('n') or ''
                lines.append(f"| {LABEL.get(r['p'], r['p'])} | {str(nm)[:60]} |")

    md = os.path.join(ROOT, 'reports', 'stock-daily.md')
    with open(md, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(lines) + '\n')
    print('\n'.join(lines))
    print(f'\n📄 {md}')


def main():
    if '--report' not in sys.argv:
        record()
    report()


if __name__ == '__main__':
    main()
