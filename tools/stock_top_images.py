#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""أكثر 100 منتج مبيعًا في كل منصة + صورهم (بينزل الصور ويصغّرها).

بيشتغل جوه GitHub Actions (محتاج إنترنت للمنصات) وبينتج:
    reports/img/<platform>/<product>.jpg   صورة مصغّرة 160×160
    reports/stock-top-images-<YYYY-MM>.json بيانات كل منتج (اسم/سعر/عمولة/ستوك/مبيعات/صورة)

    python tools/stock_top_images.py --per-platform 100 --month 2026-12
"""
from __future__ import annotations

import argparse
import collections
import datetime as dt
import io
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import requests
from PIL import Image
from stock_exclusions import keys as excluded_keys  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
REPORTS = os.path.join(ROOT, 'reports')
IMGDIR = os.path.join(REPORTS, 'img')
PLATFORMS = [('safqa', 'Safqa'), ('vendoor', 'Vendoor'), ('timehand', 'Time Hand'),
             ('angazny', 'Angazny'), ('m5zoon', 'M5zoon'), ('mnfean', 'Mnfean'),
             ('shopmart', 'Shopmart')]
UA = {'User-Agent': 'Mozilla/5.0 (compatible; catalog-bot/1.0)'}
SIZE = 160


def safe(name):
    return ''.join(c if (c.isalnum() or c in '-_.') else '_' for c in str(name))[:60]


def real(q, plat):
    if not isinstance(q, (int, float)):
        return None
    if plat == 'm5zoon' and q in (999, 9999, 99999):
        return None
    if q >= 999999:
        return None
    return q


def load_catalog(plat):
    for fname in (f'{plat}.json', f'lite_{plat}.json'):
        path = os.path.join(DATA, fname)
        if not os.path.isfile(path):
            continue
        try:
            with open(path, encoding='utf-8') as fh:
                items = json.load(fh)
            if isinstance(items, list) and items:
                return {str(it.get('id')): it for it in items if isinstance(it, dict)}
        except Exception:
            continue
    return {}


def live_now(month):
    """القراءة الحالية من stock_now.json {(plat#id): (day, qty)} — عشان «المتاح» ما يبقاش قديم."""
    path = os.path.join(DATA, 'stock_now.json')
    if not os.path.isfile(path):
        return {}
    try:
        now = json.load(open(path, encoding='utf-8'))
    except Exception:
        return {}
    day = str(now.get('at') or '')[:10]
    if not day or not day.startswith(month):
        return {}
    out = {}
    for row in now.get('rows') or []:
        q = real(row.get('qty'), row.get('plat'))
        if q is None:
            continue
        out[f"{row.get('plat')}#{row.get('id')}"] = (day, q)
    return out


def window_days(month, days=None):
    """أيام النافذة (آخر N يوم من السجل، أو الشهر كله لو days=None)."""
    seen = set()
    with open(os.path.join(DATA, 'stock_daily.jsonl'), encoding='utf-8') as fh:
        for line in fh:
            try:
                r = json.loads(line)
            except Exception:
                continue
            if r['d'].startswith(month):
                seen.add(r['d'])
    days_sorted = sorted(seen)
    return set(days_sorted[-days:]) if days and days > 0 else seen


def movement(month, days=None):
    """{plat#id: {'sold':n,'restock':r,'last':q,'days':k}} من السجل اليومي."""
    window = window_days(month, days)
    series = collections.defaultdict(dict)
    with open(os.path.join(DATA, 'stock_daily.jsonl'), encoding='utf-8') as fh:
        for line in fh:
            try:
                r = json.loads(line)
            except Exception:
                continue
            if r['d'] not in window:
                continue
            q = real(r.get('q'), r['p'])
            if q is None:
                continue
            series[f"{r['p']}#{r['id']}"][r['d']] = q
    # القراءة الحالية بتغطّي قراءة نفس اليوم في السجل (السجل بيتكتب في آخر الران،
    # ساعات بيفضل فيه رقم أقدم من نفس اليوم وده بيخلي «المتاح» غلط).
    live = live_now(month)
    for key, (day, qty) in live.items():
        series[key][day] = qty
    out = {}
    for key, pts in series.items():
        qs = sorted(pts.items())
        sold = sum(a[1] - b[1] for a, b in zip(qs, qs[1:]) if b[1] < a[1])
        restock = sum(b[1] - a[1] for a, b in zip(qs, qs[1:]) if b[1] > a[1])
        out[key] = {'sold': sold, 'restock': restock, 'last': qs[-1][1],
                    'days': len(qs), 'first': qs[0][1]}
    return out


def thumb(url, dest):
    try:
        r = requests.get(url, headers=UA, timeout=25)
        if r.status_code != 200 or not r.content:
            return False
        img = Image.open(io.BytesIO(r.content))
        img = img.convert('RGB')
        img.thumbnail((SIZE, SIZE), Image.LANCZOS)
        canvas = Image.new('RGB', (SIZE, SIZE), (255, 255, 255))
        canvas.paste(img, ((SIZE - img.width) // 2, (SIZE - img.height) // 2))
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        canvas.save(dest, 'JPEG', quality=72, optimize=True)
        return True
    except Exception:
        return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--per-platform', type=int, default=100)
    ap.add_argument('--month', default=dt.date.today().strftime('%Y-%m'))
    ap.add_argument('--days', type=int, default=0,
                    help='نافذة آخر N يوم (0 = الشهر كله)')
    ap.add_argument('--no-download', action='store_true',
                    help='ما ينزّلش صور (للبيانات المحلية من غير نت)')
    args = ap.parse_args()

    mv = movement(args.month, args.days or None)
    for key in list(mv):
        if key in excluded_keys():      # تصفية/تحويل مخزن → مش مبيعات
            mv.pop(key)

    records, jobs = [], []
    for plat, label in PLATFORMS:
        cat = load_catalog(plat)
        # ترتيب بسيط ومباشر
        cand = []
        for key, d in mv.items():
            p, _, pid = key.partition('#')
            if p != plat or d['sold'] <= 0:
                continue
            cand.append((key, pid, d))
        cand.sort(key=lambda t: -t[2]['sold'])
        cand = cand[:args.per_platform]

        for key, pid, d in cand:
            item = cat.get(str(pid), {})
            imgs = item.get('images') or []
            if isinstance(imgs, str):
                imgs = [imgs]
            url = (imgs[0] if imgs else item.get('image') or '').strip()
            rec = {'plat': plat, 'label': label, 'id': str(pid),
                   'name': (item.get('name') or '').strip(),
                   'price': item.get('price'), 'commission': item.get('commission'),
                   'category': item.get('category') or '', 'stock': d['last'],
                   'sold': d['sold'], 'restock': d['restock'], 'image_url': url,
                   'image': f'img/{plat}/{safe(pid)}.jpg' if url else '',
                   'url': item.get('url') or ''}
            records.append(rec)
            if url and not args.no_download:
                dest = os.path.join(REPORTS, 'img', plat, f'{safe(pid)}.jpg')
                if not os.path.isfile(dest):
                    jobs.append((url, dest))

    ok = fail = 0
    if jobs:
        with ThreadPoolExecutor(max_workers=8) as ex:
            for res in ex.map(lambda j: thumb(*j), jobs):
                ok += 1 if res else 0
                fail += 0 if res else 1
    for rec in records:
        rec['has_image'] = bool(rec['image']) and os.path.isfile(os.path.join(REPORTS, rec['image']))

    win = sorted(window_days(args.month, args.days or None))
    out = {'at': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'),
           'month': args.month, 'per_platform': args.per_platform,
           'window_days': args.days or 0, 'window': [win[0], win[-1]] if win else [],
           'products': records}
    suffix = f'-{args.days}d' if args.days else ''
    path = os.path.join(REPORTS, f'stock-top-images-{args.month}{suffix}.json')
    with open(path, 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False)
    print(f'📄 {path}')
    print(f'منتجات: {len(records)} · صور اتنزلت: {ok} · فشلت: {fail} · '
          f'بصورة: {sum(1 for r in records if r["has_image"])}')
    for plat, label in PLATFORMS:
        n = sum(1 for r in records if r['plat'] == plat)
        m = sum(1 for r in records if r['plat'] == plat and r['has_image'])
        print(f'  {label:10s} {n:4d} منتج · صور {m:4d}')


if __name__ == '__main__':
    main()
