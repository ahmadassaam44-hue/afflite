# -*- coding: utf-8 -*-
"""سجل المخزون الحقيقي لكل منتج — «الكمية اللي نزلت» مقابل «الموجودة دلوقتي».

المشكلة اللي بيحلها: الكتالوج بيتحفظ بمخزون مفتوح (999999) عن قصد عشان المخزون
ما يمنعش البيع. فالكمية الحقيقية اللي جاية من المنصة كانت بتضيع كل تحديث.

الحل: قبل ما force_open_production يمسح الأرقام، بنسجّل هنا:
    data/stock_history.json  →  { "safqa#6a6f...": [[ "2026-12-05", 140 ], ...] }

- نقطة واحدة لكل منتج كل يوم (آخر قراءة في اليوم بتستبدل اللي قبله).
- أول نقطة بتحفظ للأبد (خط الأساس)، وآخر 90 نقطة تتحدث.
- المنتجات اللي مخزونها «غير محدود» (999999) مابتتسجلش لأنها مش رقم حقيقي.
"""

import json
import os
import re
import datetime

OPEN_QTY = 999999
MAX_POINTS = 90
HIST_FILE = 'stock_history.json'
TRACKED = ('safqa', 'vendoor', 'timehand', 'angazny', 'm5zoon', 'mnfean', 'shopmart', 'storedooo')

_ROW_KEYS = ('qty', 'quantity', 'stock', 'available_qty', 'available')
# بعض المنصات بتحط رقم ثابت معناه «مفتوح» — مش كمية حقيقية
OPEN_PLACEHOLDERS = {'m5zoon': {999, 9999, 99999}}
# جدول المخزون اللي بييجي جوه وصف المنتج: «اسود 4 3% 100» → 100 قطعة
_DESC_QTY = re.compile(r'(\d{1,3})\s*%\s*(\d{1,5})')


def _sum_rows(rows):
    """يجمع كمية صفوف المخزون لو كلها أرقام حقيقية. بيرجع None لو فيها «غير محدود»."""
    if not isinstance(rows, list) or not rows:
        return None
    total = 0
    seen = False
    for row in rows:
        if not isinstance(row, dict):
            continue
        val = None
        for key in _ROW_KEYS:
            if key in row:
                try:
                    val = int(float(row[key]))
                except (TypeError, ValueError):
                    val = None
                break
        if val is None:
            continue
        if val >= OPEN_QTY:
            return None          # صف مفتوح → الرقم الكلي مالوش معنى
        total += max(val, 0)
        seen = True
    return total if seen else None


def _desc_qty(desc):
    """آخر حل: بعض المنصات بتحط جدول المخزون في نص الوصف (لون مقاس نسبة كمية)."""
    if not desc or not isinstance(desc, str):
        return None
    vals = [int(b) for _a, b in _DESC_QTY.findall(desc) if int(b) <= 200]
    if len(vals) < 2:
        return None
    return sum(vals)


def _table_qty(table):
    """جدول المخزون المختصر: {'sizes': [...], 'quantities': [12, 5, 0]}."""
    if not isinstance(table, dict):
        return None
    vals = table.get('quantities')
    if not isinstance(vals, list) or not vals:
        return None
    total = 0
    for v in vals:
        try:
            q = int(float(v))
        except (TypeError, ValueError):
            return None
        if q >= OPEN_QTY:
            return None
        total += max(q, 0)
    return total


def item_qty(item, plat=None):
    """أدق كمية متاحة للمنتج: صفوف المخزون ← جدول المخزون ← المتغيرات ← حقل stock ← الوصف."""
    qty = _item_qty_raw(item)
    if qty is not None and plat and qty in OPEN_PLACEHOLDERS.get(plat, ()):
        return None
    return qty


def _item_qty_raw(item):
    if not isinstance(item, dict):
        return None
    ex = item.get('extra') if isinstance(item.get('extra'), dict) else {}
    qty = _sum_rows(ex.get('stock_rows'))
    if qty is not None:
        return qty
    qty = _table_qty(ex.get('stock_table'))
    if qty is not None:
        return qty
    qty = _sum_rows(ex.get('variants_detailed'))
    if qty is not None:
        return qty
    try:
        stock = int(float(item.get('stock')))
    except (TypeError, ValueError):
        stock = None
    # صفر من غير جدول مخزون = «مفيش بيانات» مش «خلص» — بنتجاهله عشان ما يلوّثش خط الأساس
    if stock is not None and 0 < stock < OPEN_QTY:
        return stock
    return _desc_qty(item.get('desc'))


def _path(data_dir):
    return os.path.join(data_dir, HIST_FILE)


def load(data_dir):
    path = _path(data_dir)
    if not os.path.isfile(path):
        return {}
    try:
        with open(path, encoding='utf-8') as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def save(data_dir, hist):
    path = _path(data_dir)
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(hist, f, ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, path)


def record(plat, items, data_dir, day=None, hist=None):
    """يسجّل نقطة مخزون لكل منتج في المنصة. بيرجع (عدد المسجّل، تاريخ اليوم)."""
    day = day or datetime.datetime.now(datetime.timezone.utc).astimezone().strftime('%Y-%m-%d')
    own = hist is None
    if own:
        hist = load(data_dir)
    saved = 0
    for item in items or []:
        if not isinstance(item, dict):
            continue
        pid = str(item.get('id') or '')
        if not pid:
            continue
        qty = item_qty(item, plat)
        if qty is None:
            continue
        key = f'{plat}#{pid}'
        points = hist.get(key)
        if not isinstance(points, list):
            points = []
        # بنسجّل نقطة بس لما الرقم يتغيّر — الملف يفضل صغير والفرق هو اللي يبان
        if points and isinstance(points[-1], list) and len(points[-1]) >= 2 and points[-1][1] == qty:
            continue
        if points and isinstance(points[-1], list) and points[-1] and points[-1][0] == day:
            points[-1][1] = qty
        else:
            points.append([day, qty])
        if len(points) > MAX_POINTS:
            points = [points[0]] + points[-(MAX_POINTS - 1):]   # نحتفظ بخط الأساس
        hist[key] = points
        saved += 1
    if own:
        save(data_dir, hist)
    return saved, day


def record_all(data_dir, platforms=TRACKED, day=None):
    """يسجّل كل المنصات المتابَعة من ملفات data/<plat>.json. بيرجع تقرير مختصر."""
    hist = load(data_dir)
    day = day or datetime.datetime.now(datetime.timezone.utc).astimezone().strftime('%Y-%m-%d')
    out = {}
    for plat in platforms:
        path = os.path.join(data_dir, plat + '.json')
        if not os.path.isfile(path):
            continue
        try:
            with open(path, encoding='utf-8') as f:
                rows = json.load(f)
        except Exception:
            continue
        if not isinstance(rows, list):
            continue
        n, _ = record(plat, rows, data_dir, day=day, hist=hist)
        out[plat] = n
    save(data_dir, hist)
    out['_day'] = day
    out['_products'] = len(hist)
    return out


if __name__ == '__main__':
    import sys
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    print(json.dumps(record_all(os.path.join(here, 'data')), ensure_ascii=False))
