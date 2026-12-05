#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""مقارنة ستوك المنتج: أول قراءة مسجّلة مقابل الكمية الموجودة دلوقتي.

المشكلة اللي بيحلها: المحدّث بيحفظ الكتالوج بمخزون مفتوح (999999)، فالكمية الحقيقية
كانت بتمسح كل تحديث ومفيش خط أساس نقارن بيه. الملف `data/stock_history.json`
هو المكان الرسمي للسجل، والسكربت ده بيبنيه من:

  --backfill-git : إصدارات `data/<plat>.json` القديمة في git (أي قراءة حقيقية اتسجلت قبل كده)
  --seed-now     : قراءة النهارده من `data/stock_now.json` (خط أساس للمنتجات اللي عندها سجل فاضي)

وبعدها التقرير الافتراضي بيطلع: أول كمية معروفة لكل منتج ← الكمية الحالية ← الفرق ← نسبة النفاد.

الاستخدام:
    python tools/stock_compare.py --backfill-git          # يبني السجل من تاريخ git
    python tools/stock_compare.py --seed-now              # يضيف قراءة النهارده كخط أساس
    python tools/stock_compare.py                         # التقرير (md + csv)
"""
from __future__ import annotations

import csv
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
sys.path.insert(0, os.path.join(ROOT, 'updater'))

import stock_history as sh  # noqa: E402

PLATFORMS = [('safqa', 'Safqa'), ('vendoor', 'Vendoor'), ('timehand', 'Time Hand'),
             ('angazny', 'Angazny'), ('m5zoon', 'M5zoon'), ('mnfean', 'Mnfean')]
LABEL = dict(PLATFORMS)


def git(*args):
    return subprocess.run(['git', *args], cwd=ROOT, capture_output=True, text=True).stdout


def add_point(hist, key, day, qty):
    """يضيف قراءة (بتستبدل قراءة نفس اليوم) — أول نقطة محفوظة للأبد زي باقي السجل."""
    points = hist.setdefault(key, [])
    for p in points:
        if p[0] == day:
            p[1] = qty
            return False
    points.append([day, qty])
    points.sort(key=lambda p: p[0])
    return True


def backfill_git():
    """يسجل أي كمية حقيقية ظهرت في إصدارات الكتالوج القديمة (git history)."""
    hist = sh.load(DATA)
    added = 0
    for plat, _label in PLATFORMS:
        out = git('log', '--reverse', '--format=%H %ad', '--date=short', '--', f'data/{plat}.json')
        for line in out.splitlines():
            parts = line.split()
            if len(parts) != 2:
                continue
            sha, day = parts
            raw = subprocess.run(['git', 'show', f'{sha}:data/{plat}.json'],
                                 cwd=ROOT, capture_output=True).stdout
            try:
                items = json.loads(raw)
            except Exception:
                continue
            for item in items:
                qty = sh.item_qty(item)
                if qty is None:
                    continue
                if add_point(hist, f"{plat}#{item.get('id')}", day, qty):
                    added += 1
    sh.save(DATA, hist)
    print(f'📚 backfill من git: {added} قراءة جديدة، إجمالي المنتجات في السجل = {len(hist)}')


def seed_now():
    """يضيف قراءة النهارده لكل منتج عنده كمية حقيقية (خط أساس لو مفيش سجل)."""
    with open(os.path.join(DATA, 'stock_now.json'), encoding='utf-8') as fh:
        snap = json.load(fh)
    day = str(snap.get('at') or '')[:10]
    hist = sh.load(DATA)
    added = 0
    for key, qty in (snap.get('products') or {}).items():
        if qty is None:
            continue
        if add_point(hist, key, day, int(qty)):
            added += 1
    sh.save(DATA, hist)
    print(f'🌱 خط أساس {day}: {added} قراءة جديدة، إجمالي المنتجات في السجل = {len(hist)}')


def names():
    out = {}
    for plat, _label in PLATFORMS:
        try:
            with open(os.path.join(DATA, f'{plat}.json'), encoding='utf-8') as fh:
                for item in json.load(fh):
                    out[f"{plat}#{item.get('id')}"] = item.get('name') or ''
        except Exception:
            continue
    return out


def report():
    hist = sh.load(DATA)
    nm = names()
    rows = []
    per_plat = {}
    for key, points in hist.items():
        plat = key.split('#')[0]
        pts = [p for p in points if isinstance(p, list) and len(p) >= 2]
        if not pts:
            continue
        pts.sort(key=lambda p: p[0])
        first_day, first_qty = pts[0][0], int(pts[0][1])
        last_day, last_qty = pts[-1][0], int(pts[-1][1])
        stat = per_plat.setdefault(plat, {'products': 0, 'two_plus': 0, 'dropped': 0, 'units_lost': 0})
        stat['products'] += 1
        if len(pts) >= 2:
            stat['two_plus'] += 1
        delta = last_qty - first_qty
        if delta < 0:
            stat['dropped'] += 1
            stat['units_lost'] += -delta
        pct = round((-delta) / first_qty * 100, 1) if first_qty else 0.0
        rows.append({'key': key, 'plat': plat, 'name': nm.get(key, ''), 'points': len(pts),
                     'first_day': first_day, 'first_qty': first_qty,
                     'last_day': last_day, 'last_qty': last_qty,
                     'delta': delta, 'pct': pct})

    rows.sort(key=lambda r: (-r['pct'], r['last_qty']))
    csv_path = os.path.join(ROOT, 'reports', 'stock-initial-vs-now.csv')
    os.makedirs(os.path.dirname(csv_path), exist_ok=True)
    with open(csv_path, 'w', encoding='utf-8-sig', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['المصدر', 'الكود', 'المنتج', 'أول قراءة', 'ستوك أول قراءة',
                    'آخر قراءة', 'الستوك الحالي', 'الفرق', 'نسبة النفاد %', 'عدد القراءات'])
        for r in rows:
            w.writerow([r['plat'], r['key'].split('#', 1)[1], r['name'][:80], r['first_day'],
                        r['first_qty'], r['last_day'], r['last_qty'], r['delta'], r['pct'], r['points']])

    lines = ['# ستوك أول قراءة مقابل الستوك الحالي', '',
             '> السجل: `data/stock_history.json` — نقطة لكل منتج كل يوم. '
             '«أول قراءة» هي أقدم كمية حقيقية مسجّلة للمنتج؛ لو المنتج نزل بعد ما بدأنا نسجل، '
             'دي بتبقى كمية أول يوم ظهر فيه.', '']
    lines += ['| المصدر | منتجات في السجل | عندها قراءتين أو أكتر | ناقص ستوكها | إجمالي القطع الناقصة |',
              '|---|---|---|---|---|']
    for plat, label in PLATFORMS:
        s = per_plat.get(plat)
        if not s:
            continue
        lines.append(f"| {label} | {s['products']} | {s['two_plus']} | {s['dropped']} | {s['units_lost']} |")
    cmp_rows = [r for r in rows if r['points'] >= 2]
    lines += ['', f'## المنتجات اللي ليها قراءتين أو أكتر ({len(cmp_rows)})', '']
    if cmp_rows:
        lines += ['| المصدر | المنتج | أول قراءة | الستوك الأول | الحالي | الفرق | نفاد % |',
                  '|---|---|---|---|---|---|---|']
        for r in cmp_rows[:40]:
            lines.append(f"| {LABEL.get(r['plat'], r['plat'])} | {r['name'][:55]} | {r['first_day']} | "
                         f"{r['first_qty']} | {r['last_qty']} | {r['delta']} | {r['pct']}% |")
    else:
        lines.append('_مفيش منتج عنده قراءتين لسه — السجل بدأ النهارده وهيكمل مع كل تشغيل._')

    md_path = os.path.join(ROOT, 'reports', 'stock-initial-vs-now.md')
    with open(md_path, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(lines) + '\n')
    print('\n'.join(lines))
    print(f'\n📄 {md_path}\n📄 {csv_path}')


def main():
    if '--backfill-git' in sys.argv:
        backfill_git()
        return
    if '--seed-now' in sys.argv:
        seed_now()
        return
    report()


if __name__ == '__main__':
    main()
