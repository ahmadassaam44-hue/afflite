# -*- coding: utf-8 -*-
"""سحب كتالوج «Aff Shopmart» بستوك كل منتج من الـ API الرسمي.

    POST {API}/api/auth/login   {"email","password"}  → data.accessToken
    GET  {API}/api/products?page=N&limit=100          → data.items + data.meta

كل منتج بيرجّع: title, productCode, stock, basePriceMinorUnits (بالقروش),
commissionMinorUnits, categoryName, mainImage, variants[].stockQuantity.

بيانات الدخول: SHOPMART_USER / SHOPMART_PASS.
"""
from __future__ import annotations

import json
import os
import urllib.request

API = 'https://api.aff-shopmart.com'
HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124 Safari/537.36',
           'Accept': 'application/json', 'Content-Type': 'application/json'}


def _req(path, token=None, data=None, timeout=60):
    hdr = dict(HEADERS)
    if token:
        hdr['Authorization'] = 'Bearer ' + token
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(API + path, data=body, headers=hdr)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode('utf-8', 'replace'))


def login():
    user, pw = os.environ.get('SHOPMART_USER', ''), os.environ.get('SHOPMART_PASS', '')
    if not (user and pw):
        raise RuntimeError('Shopmart: no SHOPMART_USER/SHOPMART_PASS')
    d = _req('/api/auth/login', data={'email': user, 'password': pw})
    token = ((d.get('data') or {}).get('accessToken') or (d.get('data') or {}).get('token') or '')
    if not token:
        raise RuntimeError('Shopmart: login failed — ' + str(d)[:160])
    return token


def _egp(minor):
    try:
        return round(float(minor) / 100.0, 2)
    except (TypeError, ValueError):
        return 0.0


def _item(raw):
    variants = raw.get('variants') or []
    stock = raw.get('stock')
    if stock is None:
        stock = sum(int(v.get('stockQuantity') or 0) for v in variants) if variants else None
    sizes = []
    for v in variants:
        for opt in (v.get('options') or []):
            label = str(opt.get('label') or '').strip()
            if label and label not in sizes:
                sizes.append(label)
    return {
        'id': str(raw.get('id') or ''),
        'name': raw.get('title') or '',
        'sku': raw.get('productCode') or '',
        'price': _egp(raw.get('finalPriceMinorUnits') or raw.get('basePriceMinorUnits')),
        'commission': _egp(raw.get('commissionMinorUnits')),
        'stock': int(stock) if isinstance(stock, (int, float)) else 0,
        'images': [raw['mainImage']] if raw.get('mainImage') else [],
        'category': raw.get('categoryName') or '',
        'sizes': sizes[:30],
        'url': '',
        'currency': 'جنيه',
        'status': raw.get('status') or '',
    }


def fetch_all(limit_pages=40):
    token = login()
    items, page = [], 1
    while page <= limit_pages:
        d = _req(f'/api/products?page={page}&limit=100', token=token)
        payload = d.get('data') or {}
        batch = payload.get('items') or []
        if not batch:
            break
        items.extend(batch)
        meta = payload.get('meta') or {}
        total_pages = int(meta.get('totalPages') or 1)
        if page >= total_pages:
            break
        page += 1
    out = [_item(x) for x in items if x.get('id')]
    return [p for p in out if p['name']]


def _cli():
    prods = fetch_all()
    data_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data')
    os.makedirs(data_dir, exist_ok=True)
    with open(os.path.join(data_dir, 'shopmart.json'), 'w', encoding='utf-8') as fh:
        json.dump(prods, fh, ensure_ascii=False)
    with open(os.path.join(data_dir, 'lite_shopmart.json'), 'w', encoding='utf-8') as fh:
        keys = ('id', 'name', 'sku', 'price', 'commission', 'stock', 'images', 'category',
                'sizes', 'url', 'currency')
        json.dump([{k: p[k] for k in keys if k in p} for p in prods], fh, ensure_ascii=False)
    total = sum(p['stock'] for p in prods)
    print(f'Shopmart: {len(prods)} منتج — إجمالي {total} قطعة، صفر ستوك: {sum(1 for p in prods if not p["stock"])}')
    for p in prods[:3]:
        print(' ', p['sku'], p['name'][:40], '| سعر', p['price'], '| عمولة', p['commission'], '| ستوك', p['stock'])


if __name__ == '__main__':
    _cli()
