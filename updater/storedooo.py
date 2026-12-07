# -*- coding: utf-8 -*-
"""سحب كتالوج «افلييت استوريدو» (storedooo.com) بستوك كل منتج.

الصفحة بتاعة المنتج فيها الأرقام دي بالنص:
    السعر : 550 جنيه مصري
    الربح : 65 جنيه مصري
    حالة المنتج : متوفر: 74        (74 = الكمية المتاحة)
    كود المنتج : نوكيا 105

بيانات الدخول: STOREDOOO_USER / STOREDOOO_PASS، ولو مش موجودة بيستخدم
TIMEHAND_USER / TIMEHAND_PASS (نفس الحساب شغّال على الموقعين).

fetch_all() بترجع ليست بنفس شكل باقي المنصات (id, name, price, commission, stock, …)
عشان تندمج في الكتالوج من غير أي تعديل في update_catalog.
"""
from __future__ import annotations

import html
import http.cookiejar
import json
import os
import re
import urllib.parse
import urllib.request

BASE = 'https://www.storedooo.com'
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124 Safari/537.36',
      'Accept-Language': 'ar,en;q=0.8'}


def _opener():
    jar = http.cookiejar.CookieJar()
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def _get(op, url, timeout=45):
    req = urllib.request.Request(url, headers=UA)
    with op.open(req, timeout=timeout) as resp:
        return resp.read().decode('utf-8', 'replace')


def _post(op, url, data, timeout=45):
    body = urllib.parse.urlencode(data).encode()
    req = urllib.request.Request(url, data=body, headers={**UA, 'Content-Type': 'application/x-www-form-urlencoded'})
    with op.open(req, timeout=timeout) as resp:
        return resp.read().decode('utf-8', 'replace')


def _creds():
    return (os.environ.get('STOREDOOO_USER') or os.environ.get('TIMEHAND_USER') or '',
            os.environ.get('STOREDOOO_PASS') or os.environ.get('TIMEHAND_PASS') or '')


def login(op=None):
    """يدخل بحساب الأفلييت ويرجّع الـopener لو الدخول نجح، وإلا None."""
    user, pw = _creds()
    if not (user and pw):
        return None
    op = op or _opener()
    try:
        _post(op, BASE + '/login.php',
              {'email': user, 'password': pw, 'login': '1', 'remember': 'on'})
        home = _get(op, BASE + '/home-page.php')
    except Exception:
        return None
    return op if 'تسجيل الخروج' in home or 'logout' in home.lower() else None


def _text(raw):
    t = re.sub(r'<script.*?</script>', ' ', raw, flags=re.S | re.I)
    t = re.sub(r'<style.*?</style>', ' ', t, flags=re.S | re.I)
    t = re.sub(r'<[^>]+>', ' ', t)
    return re.sub(r'\s+', ' ', html.unescape(t)).strip()


def _num(pattern, text, default=0.0):
    m = re.search(pattern, text)
    if not m:
        return default
    try:
        return float(m.group(1).replace(',', ''))
    except Exception:
        return default


def parse_detail(pid, raw):
    txt = _text(raw)
    name = ''
    m = re.search(r'<title>(.*?)</title>', raw, re.S | re.I)
    if m:
        name = re.sub(r'\s*-\s*Storedo\s*$', '', html.unescape(m.group(1))).strip()
    price = _num(r'السعر\s*:\s*([\d.,]+)\s*جنيه', txt)
    commission = _num(r'الربح\s*:\s*([\d.,]+)\s*جنيه', txt)
    qty = None
    m = re.search(r'حالة\s*المنتج\s*:\s*([^0-9]{0,20})?(\d+)', txt)
    if m:
        qty = int(m.group(2))
    elif re.search(r'حالة\s*المنتج\s*:\s*غير\s*متوفر', txt):
        qty = 0
    cat = ''
    m = re.search(r'<a[^>]+href="[^"]*products\.php\?category=\d+"[^>]*>(.*?)</a>', raw, re.S | re.I)
    if m:
        cat = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', m.group(1)))).strip()
    images = []
    for u in re.findall(r'(?:src|data-src)="([^"]+\.(?:jpg|jpeg|png|webp))"', raw, re.I):
        if any(bad in u.lower() for bad in ('logo', 'account', '.svg', 'icon', 'placeholder')):
            continue
        if u.startswith('/'):
            u = BASE + u
        elif not u.startswith('http'):
            u = BASE + '/' + u.lstrip('./')
        if u not in images:
            images.append(u)
    return {'id': str(pid), 'name': name, 'price': price, 'commission': commission,
            'stock': qty if qty is not None else 0, 'category': cat, 'images': images[:8],
            'url': f'{BASE}/product-details.php?id={pid}', 'currency': 'جنيه'}


def list_ids(op):
    page = _get(op, BASE + '/products.php')
    return list(dict.fromkeys(re.findall(r'product-details\.php\?id=(\d+)', page, re.I)))


def _category_from_text(txt, name):
    """اسم التصنيف بيظهر في نص الصفحة قبل اسم المنتج مباشرة: «...جهازك الكترونيات واجهزة موبايل نوكيا 105»."""
    idx = txt.find('جهازك')
    if idx < 0 or not name:
        return ''
    rest = txt[idx + len('جهازك'):].strip()
    pos = rest.find(name[:25])
    if pos <= 0:
        return ''
    cand = rest[:pos].strip(' :-،')
    if not cand or len(cand) > 40 or re.search(r'\d', cand):
        return ''
    return cand


def categories(op):
    """كل تصنيف في الموقع: [(id, اسم)] من قائمة الفئات."""
    page = _get(op, BASE + '/products.php')
    out = []
    for cid, label in re.findall(r'href="[^"]*products\.php\?category=(\d+)[^"]*"[^>]*>(.*?)</a>',
                                 page, re.S | re.I):
        name = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', label))).strip()
        if name and (cid, name) not in out:
            out.append((cid, name))
    return out


def category_map(op):
    """{product_id: اسم التصنيف} — بيسحب صفحة كل تصنيف مرة واحدة."""
    mapping = {}
    for cid, name in categories(op):
        try:
            page = _get(op, f'{BASE}/products.php?category={cid}')
        except Exception:
            continue
        for pid in set(re.findall(r'product-details\.php\?id=(\d+)', page, re.I)):
            mapping.setdefault(pid, name)
    return mapping


def fetch_all(limit=0, dialogs=True):
    """يرجّع كل منتجات الحساب مع الكمية المتاحة والسعر والربح."""
    op = login()
    if op is None:
        raise RuntimeError('Storedooo: login failed (check STOREDOOO_USER/PASS or TIMEHAND_USER/PASS)')
    ids = list_ids(op)
    if limit:
        ids = ids[:limit]
    cats = {}
    out = []
    for pid in ids:
        try:
            raw = _get(op, f'{BASE}/product-details.php?id={pid}')
            item = parse_detail(pid, raw)
            if not item.get('category'):
                item['category'] = _category_from_text(_text(raw), item.get('name') or '')
        except Exception:
            continue
        if not item['name']:
            continue
        if not item.get('category') and cats:
            item['category'] = cats.get(str(pid), '')
        out.append(item)
    return out


def _cli():
    prods = fetch_all(limit=int(os.environ.get('STOREDOOO_LIMIT') or 0))
    data_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data')
    os.makedirs(data_dir, exist_ok=True)
    with open(os.path.join(data_dir, 'storedooo.json'), 'w', encoding='utf-8') as fh:
        json.dump(prods, fh, ensure_ascii=False)
    in_stock = [p for p in prods if p.get('stock')]
    print(f'Storedooo: {len(prods)} منتج — {len(in_stock)} بكمية معروفة، '
          f'إجمالي {sum(p["stock"] for p in in_stock)} قطعة')
    for p in prods[:3]:
        print(' ', p['id'], p['name'][:40], '| السعر', p['price'], '| الربح', p['commission'], '| ستوك', p['stock'])


if __name__ == '__main__':
    _cli()
