#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""صور وبيانات كل المنتجات اللي اتحركت في آخر N يوم (لكل يوم على حدة).

بيشتغل جوه GitHub Actions (محتاج نت لتنزيل الصور) وبيطلع:
    reports/stock-flow-images.json   — كل منتج + كميته في كل يوم + السعر والعمولة والصورة
    reports/img/<plat>/<id>.jpg      — نفس مجلد صور التقارير التانية (بيتشارك)

    python tools/stock_flow_images.py --days 5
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
PLATFORMS = [('safqa', 'Safqa'), ('vendoor', 'Vendoor'), ('timehand', 'Time Hand'),
             ('angazny', 'Angazny'), ('shopmart', 'Shopmart'), ('m5zoon', 'M5zoon'),
             ('mnfean', 'Mnfean')]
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
            items = json.load(open(path, encoding='utf-8'))
        except Exception:
            continue
        if isinstance(items, list) and items:
            return {str(it.get('id')): it for it in items if isinstance(it, dict)}
    return {}


def thumb(url, dest):
    try:
        r = requests.get(url, headers=UA, timeout=25)
        if r.status_code != 200 or not r.content:
            return False
        img = Image.open(io.BytesIO(r.content)).convert('RGB')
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
    ap.add_argument('--days', type=int, default=5)
    ap.add_argument('--no-download', action='store_true',
                    help='ما ينزّلش صور (للشغل المحلي من غير نت)')
    args = ap.parse_args()

    series = collections.defaultdict(dict)
    all_days = set()
    with open(os.path.join(DATA, 'stock_daily.jsonl'), encoding='utf-8') as fh:
        for line in fh:
            try:
                r = json.loads(line)
            except Exception:
                continue
            all_days.add(r['d'])
            q = real(r.get('q'), r['p'])
            if q is not None:
                series[f"{r['p']}#{r['id']}"][r['d']] = int(q)
    days = sorted(all_days)[-args.days:]
    window = set(days)

    catalogs = {code: load_catalog(code) for code, _l in PLATFORMS}
    skip = excluded_keys()          # منتجات مشكوك في حركتها (تصفية مخزن)
    products, jobs = [], []
    for key, pts in series.items():
        if key in skip:
            continue
        sub = {d: q for d, q in pts.items() if d in window}
        if len(sub) < 2:
            continue
        qs = sorted(sub.items())
        sold = sum(a[1] - b[1] for a, b in zip(qs, qs[1:]) if b[1] < a[1])
        restock = sum(b[1] - a[1] for a, b in zip(qs, qs[1:]) if b[1] > a[1])
        if not sold and not restock:
            continue
        plat, _, pid = key.partition('#')
        item = catalogs.get(plat, {}).get(pid, {})
        ex = item.get('extra') if isinstance(item.get('extra'), dict) else {}
        imgs = item.get('images') or []
        if isinstance(imgs, str):
            imgs = [imgs]
        url = (imgs[0] if imgs else item.get('image') or '').strip()
        comm = ex.get('source_commission_original')
        if not isinstance(comm, (int, float)) or comm <= 0:
            comm = item.get('commission') if isinstance(item.get('commission'), (int, float)) else 0
        rec = {'plat': plat, 'id': str(pid), 'name': str(item.get('name') or ''),
               'price': item.get('price'), 'commission': comm or 0,
               'category': item.get('category') or '', 'url': item.get('url') or '',
               'image': f'img/{plat}/{safe(pid)}.jpg' if url else '',
               'image_url': url, 'days': sub,
               'first': qs[0][1], 'last': qs[-1][1],
               'sold': sold, 'restock': restock}
        products.append(rec)
        if url and not args.no_download:
            dest = os.path.join(REPORTS, 'img', plat, f'{safe(pid)}.jpg')
            if not os.path.isfile(dest):
                jobs.append((url, dest))

    ok = fail = 0
    if jobs:
        with ThreadPoolExecutor(max_workers=10) as ex:
            for res in ex.map(lambda j: thumb(*j), jobs):
                ok += 1 if res else 0
                fail += 0 if res else 1
    for rec in products:
        rec['has_image'] = bool(rec['image']) and os.path.isfile(os.path.join(REPORTS, rec['image']))

    out = {'at': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'),
           'days': days, 'products': products}
    path = os.path.join(REPORTS, 'stock-flow-images.json')
    json.dump(out, open(path, 'w', encoding='utf-8'), ensure_ascii=False)
    print(f'📄 {path}')
    print(f'منتجات: {len(products)} · أيام: {days} · صور اتنزلت: {ok} · فشلت: {fail} · '
          f'بصورة: {sum(1 for r in products if r["has_image"])}')


if __name__ == '__main__':
    main()
