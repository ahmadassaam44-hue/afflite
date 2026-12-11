#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""تنزيل صور المنتجات اللي ستوكها نقص (أكتر N في كل منصة) لمجلد reports/img/<plat>/.

بيقرا: data/stock_history.json, data/stock_now.json, data/lite_<plat>.json (فيه روابط الصور)
بيكتب: reports/img/<plat>/<id>.jpg   (بس اللي ناقص، مش بينزل اللي موجود)

    python tools/fetch_top_images.py --top 100
    python tools/fetch_top_images.py --top 100 --plats safqa,timehand
"""
from __future__ import annotations

import argparse
import io
import json
import os
import sys
import urllib.request
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG_DIR = os.path.join(ROOT, 'reports', 'img')
PLATS = ['safqa', 'vendoor', 'timehand', 'angazny', 'shopmart']
EXTS = ('.jpg', '.jpeg', '.png', '.webp')


def top_drops(d_from, top_n, plats):
    hist = json.load(open(os.path.join(ROOT, 'data', 'stock_history.json'), encoding='utf-8'))
    dates = [d for d in sorted({x for v in hist.values() for x, _q in v}) if d >= d_from]
    out = defaultdict(list)
    for key, pts in hist.items():
        plat = key.split('#', 1)[0]
        if plat not in plats:
            continue
        m = {d: q for d, q in pts if d in dates}
        if len(m) < 2:
            continue
        ds = [d for d in dates if d in m]
        q0, q1 = m[ds[0]], m[ds[-1]]
        if q1 >= q0:
            continue
        out[plat].append({'id': key.split('#', 1)[1], 'drop': q0 - q1, 'q0': q0, 'q1': q1})
    for p in out:
        out[p].sort(key=lambda r: -r['drop'])
    return {p: v[:top_n] for p, v in out.items()}


def sb_image_urls():
    """uid → أول رابط صورة من كاش Supabase (data/_sb_images.json) لو موجود."""
    fp = os.path.join(ROOT, 'data', '_sb_images.json')
    if not os.path.exists(fp):
        return {}
    try:
        return json.load(open(fp, encoding='utf-8'))
    except Exception:
        return {}


def image_urls(plat, sb=None):
    """id → أول رابط صورة من ملف lite_<plat>.json (+ كاش Supabase)"""
    fp = os.path.join(ROOT, 'data', 'lite_%s.json' % plat)
    urls = {}
    if not os.path.exists(fp):
        return urls
    try:
        rows = json.load(open(fp, encoding='utf-8'))
    except Exception:
        return urls
    if isinstance(rows, dict):
        rows = list(rows.values())
    for r in rows:
        if not isinstance(r, dict):
            continue
        pid = str(r.get('id') or '')
        imgs = r.get('images') or r.get('image') or []
        if isinstance(imgs, str):
            imgs = [imgs]
        if pid and imgs:
            urls[pid] = imgs[0]
    for uid, url in (sb or {}).items():
        if uid.startswith(plat + '#') and url:
            urls.setdefault(uid.split('#', 1)[1], url)
    return urls


def have_image(plat, pid):
    for ext in EXTS:
        if os.path.exists(os.path.join(IMG_DIR, plat, pid + ext)):
            return True
    return False


def download(url, dest, timeout=25):
    req = urllib.request.Request(url, headers={
        'User-Agent': 'Mozilla/5.0 (compatible; DailyStore/1.0)',
        'Accept': 'image/*,*/*',
    })
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = r.read()
    if len(data) < 800:
        raise ValueError('ملف صغير')
    try:
        from PIL import Image
        im = Image.open(io.BytesIO(data))
        im = im.convert('RGB')
        im.thumbnail((420, 420))
        im.save(dest, 'JPEG', quality=82)
    except Exception:
        with open(dest, 'wb') as f:
            f.write(data)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--from', dest='d_from', default='2026-12-05')
    ap.add_argument('--top', type=int, default=100)
    ap.add_argument('--plats', default=','.join(PLATS))
    args = ap.parse_args()

    plats = [p.strip() for p in args.plats.split(',') if p.strip()]
    want = top_drops(args.d_from, args.top, plats)
    sb = sb_image_urls()
    total_ok = total_new = total_fail = total_nourl = 0
    for p in plats:
        urls = image_urls(p, sb)
        os.makedirs(os.path.join(IMG_DIR, p), exist_ok=True)
        ok = new = fail = nourl = 0
        for r in want.get(p, []):
            pid = r['id']
            if have_image(p, pid):
                ok += 1
                continue
            url = urls.get(pid)
            if not url:
                nourl += 1
                continue
            dest = os.path.join(IMG_DIR, p, pid + '.jpg')
            try:
                download(url, dest)
                new += 1
            except Exception as e:
                fail += 1
                print('  FAIL %s/%s %s' % (p, pid, str(e)[:60]))
        print('%-9s مطلوب %3d | موجود %3d | نزل جديد %3d | فشل %2d | مفيش رابط %2d'
              % (p, len(want.get(p, [])), ok, new, fail, nourl))
        total_ok += ok; total_new += new; total_fail += fail; total_nourl += nourl
    print('الإجمالي: موجود %d | جديد %d | فشل %d | مفيش رابط %d'
          % (total_ok, total_new, total_fail, total_nourl))

    # كشف سريع للتغطية
    gaps = {}
    for p in plats:
        miss = [r['id'] for r in want.get(p, []) if not have_image(p, r['id'])]
        if miss:
            gaps[p] = len(miss)
    json.dump({'at': __import__('time').strftime('%Y-%m-%dT%H:%M:%SZ', __import__('time').gmtime()),
               'requested': {p: len(want.get(p, [])) for p in plats}, 'missing': gaps},
              open(os.path.join(ROOT, 'data', '_img_gaps.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    if total_fail or total_nourl:
        print('ملاحظة: اللي فشل أو ملهوش رابط مصدره مفيش صورة (مش مشكلة في الكود)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
