#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ستوك المنتجات الحقيقي — الكمية المتاحة لكل منتج في كل مصدر أفلييت.

المشكلة: الكتالوج بيتحفظ بمخزون مفتوح (999999) عن قصد، فالرقم الحقيقي بيتمسح بعد كل تحديث.
السكربت ده بيقرا الكميات من `extra.stock_rows` / `stock_table` / `variants` / الوصف
بنفس دالة `stock_history.item_qty` اللي المحدّث بيستخدمها، ويطلع تقرير بالستوك الفعلي.

الاستخدام:
    python tools/stock_snapshot.py            # تقرير من الداتا الحالية (من غير شبكة)
    python tools/stock_snapshot.py --fetch     # يسحب من المنصات الأول (محتاج بيانات الدخول في env)
    python tools/stock_snapshot.py --json      # الأرقام JSON بدل الماركداون
"""
from __future__ import annotations

import csv
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
sys.path.insert(0, os.path.join(ROOT, 'updater'))

import stock_history as sh  # noqa: E402

PLATFORMS = [('safqa', 'Safqa'), ('vendoor', 'Vendoor'), ('timehand', 'Time Hand'),
             ('angazny', 'Angazny'), ('m5zoon', 'M5zoon'), ('mnfean', 'Mnfean'),
             ('shopmart', 'Shopmart'), ('storedooo', 'Storedooo')]
OPEN_QTY = sh.OPEN_QTY


def log(msg):
    print(msg, flush=True)


def fetch_from_sources():
    """تشغيل دوال السحب بتاعة المحدّث فقط — من غير نشر ولا مسح للمخزون."""
    import update_catalog as uc

    steps = [('safqa', uc.update_safqa), ('vendoor', uc.update_vendoor),
             ('angazny', uc.update_angazny), ('timehand', uc.update_timehand),
             ('m5zoon', uc.update_m5zoon)]
    done = {}
    for name, fn in steps:
        try:
            fn()
            done[name] = 'ok'
            log(f'✅ {name}: تم السحب')
        except Exception as exc:                     # المصدر يسقط؟ نكمل بالباقي
            done[name] = f'error: {str(exc)[:160]}'
            log(f'❌ {name}: {str(exc)[:160]}')
    # شوب مارت: API رسمي مع ستوك لكل منتج
    try:
        import shopmart
        prods = shopmart.fetch_all()
        if prods:
            keys = ('id', 'name', 'sku', 'price', 'commission', 'stock', 'images',
                    'category', 'sizes', 'url', 'currency')
            with open(os.path.join(DATA, 'shopmart.json'), 'w', encoding='utf-8') as fh:
                json.dump(prods, fh, ensure_ascii=False)
            with open(os.path.join(DATA, 'lite_shopmart.json'), 'w', encoding='utf-8') as fh:
                json.dump([{k: p[k] for k in keys if k in p} for p in prods], fh, ensure_ascii=False)
            done['shopmart'] = 'ok'
            log(f'✅ shopmart: {len(prods)} منتج')
        else:
            done['shopmart'] = 'empty'
    except Exception as exc:
        done['shopmart'] = f'error: {str(exc)[:160]}'
        log(f'❌ shopmart: {str(exc)[:160]}')
    # ستوريدو: importer لوحده (صفحة المنتج فيها الكمية المتاحة)
    try:
        import storedooo
        prods = storedooo.fetch_all()
        if prods:
            for fname in ('storedooo.json', 'lite_storedooo.json'):
                out = prods if fname == 'storedooo.json' else [
                    {k: p[k] for k in ('id', 'name', 'price', 'commission', 'stock',
                                       'images', 'category', 'url', 'currency') if k in p}
                    for p in prods]
                with open(os.path.join(DATA, fname), 'w', encoding='utf-8') as fh:
                    json.dump(out, fh, ensure_ascii=False)
            done['storedooo'] = 'ok'
            log(f'✅ storedooo: {len(prods)} منتج')
        else:
            done['storedooo'] = 'empty'
    except Exception as exc:
        done['storedooo'] = f'error: {str(exc)[:160]}'
        log(f'❌ storedooo: {str(exc)[:160]}')
    return done


def collect():
    """يرجع صفوف: {plat, id, name, qty, price, category, kind}."""
    rows = []
    for plat, _label in PLATFORMS:
        try:
            with open(os.path.join(DATA, f'{plat}.json'), encoding='utf-8') as fh:
                items = json.load(fh)
        except Exception:
            continue
        if not isinstance(items, list):
            continue
        for item in items:
            if not isinstance(item, dict):
                continue
            qty = sh.item_qty(item, plat)
            if qty is None:
                kind = 'open'          # مخزون مفتوح / مفيش رقم حقيقي
            elif qty <= 0:
                kind = 'zero'          # خلص
            elif qty <= 5:
                kind = 'low'           # آخر كام قطعة
            else:
                kind = 'in'
            rows.append({'plat': plat, 'id': str(item.get('id')), 'name': item.get('name') or '',
                         'qty': qty, 'kind': kind, 'price': item.get('price'),
                         'category': item.get('category') or ''})
    return rows


def summarize(rows):
    out = {}
    for plat, label in PLATFORMS:
        sub = [r for r in rows if r['plat'] == plat]
        if not sub:
            continue
        known = [r for r in sub if r['qty'] is not None]
        out[plat] = {
            'label': label,
            'products': len(sub),
            'with_qty': len(known),
            'open_qty': len(sub) - len(known),
            'units': sum(r['qty'] for r in known),
            'zero': sum(1 for r in known if r['kind'] == 'zero'),
            'low': sum(1 for r in known if r['kind'] == 'low'),
        }
    return out


def main():
    if '--fetch' in sys.argv:
        done = fetch_from_sources()
        try:
            with open(os.path.join(DATA, 'stock_fetch_status.json'), 'w', encoding='utf-8') as fh:
                json.dump({'at': __import__('datetime').datetime.now().astimezone().isoformat(timespec='seconds'),
                           'sources': done}, fh, ensure_ascii=False, indent=1)
            log('حالة السحب: ' + json.dumps(done, ensure_ascii=False))
        except Exception as _e:
            log('تعذّر حفظ حالة السحب: ' + str(_e)[:120])
    rows = collect()
    summ = summarize(rows)
    known = [r for r in rows if r['qty'] is not None]

    payload = {'at': __import__('datetime').datetime.now().astimezone().isoformat(timespec='seconds'),
               'summary': summ, 'products': {f"{r['plat']}#{r['id']}": r['qty'] for r in known},
               'rows': rows}
    with open(os.path.join(DATA, 'stock_now.json'), 'w', encoding='utf-8') as fh:
        json.dump(payload, fh, ensure_ascii=False, separators=(',', ':'))

    csv_path = os.path.join(ROOT, 'reports', 'product-stock.csv')
    os.makedirs(os.path.dirname(csv_path), exist_ok=True)
    known_sorted = sorted(known, key=lambda r: (r['qty'], r['plat']))
    with open(csv_path, 'w', encoding='utf-8-sig', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['المصدر', 'الكود', 'المنتج', 'الستوك', 'السعر', 'التصنيف'])
        for r in known_sorted:
            w.writerow([r['plat'], r['id'], r['name'][:80], r['qty'], r['price'], r['category']])

    if '--json' in sys.argv:
        print(json.dumps({'summary': summ, 'lowest': known_sorted[:30]}, ensure_ascii=False, indent=1))
        return

    lines = ['# ستوك المنتجات الحقيقي (الكمية المتاحة)', '']
    lines.append('> الأرقام من `extra.stock_rows` / جدول المخزون في `data/*.json` بنفس منطق '
                 '`stock_history.item_qty`. المنتجات اللي مخزونها «مفتوح» (999999) مش داخلة في الإجمالي.')
    lines.append('')
    lines.append('| المصدر | منتجات | بكمية معروفة | ستوك مفتوح | إجمالي القطع | خلص (0) | آخر 5 قطع |')
    lines.append('|---|---|---|---|---|---|---|')
    for s in summ.values():
        lines.append(f"| {s['label']} | {s['products']} | {s['with_qty']} | {s['open_qty']} | "
                     f"{s['units']} | {s['zero']} | {s['low']} |")
    tot = [f"**{sum(s['products'] for s in summ.values())}**", f"**{sum(s['with_qty'] for s in summ.values())}**",
           f"**{sum(s['open_qty'] for s in summ.values())}**", f"**{sum(s['units'] for s in summ.values())}**",
           f"**{sum(s['zero'] for s in summ.values())}**", f"**{sum(s['low'] for s in summ.values())}**"]
    lines.append('| **الإجمالي** | ' + ' | '.join(tot) + ' |')

    if known_sorted:
        lines += ['', '## أقل 25 منتج في الستوك', '',
                  '| المصدر | المنتج | الستوك |', '|---|---|---|']
        for r in known_sorted[:25]:
            lines.append(f"| {r['plat']} | {r['name'][:60]} | {r['qty']} |")
        lines += ['', '## أعلى 10 منتجات في الستوك', '',
                  '| المصدر | المنتج | الستوك |', '|---|---|---|']
        for r in sorted(known, key=lambda r: -r['qty'])[:10]:
            lines.append(f"| {r['plat']} | {r['name'][:60]} | {r['qty']} |")
    else:
        lines += ['', '_مفيش أي كمية حقيقية في الداتا الحالية — كل الصفوف مخزون مفتوح._']

    md_path = os.path.join(ROOT, 'reports', 'product-stock.md')
    with open(md_path, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(lines) + '\n')
    print('\n'.join(lines))
    log(f'\n📄 {md_path}\n📄 {csv_path}\n📄 {os.path.join(DATA, "stock_now.json")}')


if __name__ == '__main__':
    main()
