#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""المنتجات اللي ستوكها نقص من 05-12-2026 — أكتر 100 منتج في كل منصة (PDF عربي RTL).

المصدر: data/stock_history.json (قراءات الستوك اليومية) + data/stock_now.json (الأسماء)

    python tools/stock_drops_pdf.py
    python tools/stock_drops_pdf.py --top 100 --from 2026-12-05 --plats timehand,angazny,vendoor,shopmart
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from stock_range_pdf import Report, fmt, sgn, short_date, NAVY, INK, MUTED, GREEN, RED, AMBER, SOFT  # noqa: E402

PLAT_AR = {'vendoor': 'فين-دور', 'angazny': 'أنجزني', 'shopmart': 'شوب مارت',
           'timehand': 'تايم هاند', 'safqa': 'صفقة', 'm5zoon': 'مخزون'}
DEFAULT_PLATS = ['safqa', 'vendoor', 'timehand', 'angazny', 'shopmart']


import re

_TASHKEEL = re.compile(r'[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]')

CAT_EXCLUDE = ('احذيه', 'حذاء', 'شوز', 'ملابس', 'slipper', 'shoe', 'clothing', 'clothes',
               'footwear', 'sneaker', 'sandal', 'apparel', 'fashion')

AR_EXCLUDE = (
    # أحذية
    'حذاء', 'احذيه', 'شبشب', 'سليبر', 'صندل', 'كوتشي', 'شوز', 'سنيكر', 'كلوج', 'موكاسان',
    'بالرينا', 'باليه', 'كعب عالي', 'بوت رجالي', 'بوت حريمي', 'جزمه', 'جزمة',
    # ملابس
    'ملابس', 'تيشيرت', 'تيشرت', 'تى شيرت', 'قميص', 'بنطلون', 'بنطال', 'شروال', 'جاكيت', 'جاكت',
    'سويت شيرت', 'هودي', 'هودى', 'ترنج', 'ترينج', 'ترتان', 'بلوزه', 'بلوفر', 'فستان', 'جيبه',
    'عبايه', 'بيجامه', 'بدله', 'سوت ', 'شورت', 'بولو', 'كارديجان', 'كاردونيه', 'فيست', 'توينز',
    'كورسيه', 'لانجيري', 'سوتيان', 'سالوبيت', 'كمونو', 'كافتان', 'تونيك', 'ليجنج', 'بيجاما',
    'هودى', 'اوفر سايز', 'اوفرسايز', 'شيرت', 'بلوزات', 'تونيك',
)

EN_EXCLUDE = (
    'shoes', 'shoe', 'sneakers', 'sneaker', 'slippers', 'slipper', 'slides', 'slide', 'mules', 'mule',
    'clogs', 'clog', 'loafers', 'loafer', 'sandals', 'sandal', 'flip flop', 'crocs', 'boots', 'boot',
    'bootie', 'heels', 'ballerina', 'ballerine', 'oxford', 'derby', 'trainers', 'trainer', 'boat',
    'bomber', 'blazer', 'parka', 'coat', 'jacket', 'hoodie', 'sweatshirt', 'sweater', 'pullover',
    'cardigan', 'shirt', 'tee', 'polo', 'pants', 'trousers', 'jeans', 'cargo', 'shorts', 'skirt',
    'dress', 'gown', 'abaya', 'kaftan', 'kimono', 'suit', 'blouse', 'tank', 'vest', 'bra', 'lingerie',
    'pajama', 'pyjama', 'nightgown', 'robe', 'socks', 'oversized', 'knit', 'half zip', 'body',
    'sweatpants', 'sweatpant', 'trackpants', 'zipper', 'quarter zip', 'samba', 'sapo', 'sneaker',
    'sliders', 'slider', 'slipper', 'flipflop', 'flip-flop', 'pumps', 'wedges', 'espadrille',
    # ماركات بتبيع ملابس/أحذية على المنصات دي
    'adidas', 'nike', 'puma', 'reebok', 'skechers', 'under armour', 'new balance', 'clarks',
    'timberland', 'levis', "levi's", 'zara', 'bershka', 'gucci', 'hermes', 'prada', 'dior',
    'ahly', 'fur comfort', 'sportive',
)
_EN_RX = re.compile(r'\b(' + '|'.join(re.escape(k) for k in EN_EXCLUDE) + r')\b')


def norm(t):
    t = _TASHKEEL.sub('', str(t or ''))
    for a, b in (('أ', 'ا'), ('إ', 'ا'), ('آ', 'ا'), ('ى', 'ي'), ('ة', 'ه'), ('ـ', '')):
        t = t.replace(a, b)
    return t.lower().strip()


def is_clothing(name, category):
    """منتج ملابس أو أحذية؟ (كاتيجوري + اسم، لأن كاتيجوري المنصات مش دقيق)"""
    cat, nm = norm(category), norm(name)
    if cat and any(k in cat for k in CAT_EXCLUDE):
        return True
    if any(k in nm for k in AR_EXCLUDE):
        return True
    if _EN_RX.search(nm):
        return True
    return False


def dm(d):
    """2026-12-05 → 05/12"""
    return '%s/%s' % (d[8:10], d[5:7])


def load_lite_categories():
    """(plat, id) → category من ملفات lite_<plat>.json (أدق من stock_now)"""
    cats = {}
    for plat in ('safqa', 'vendoor', 'timehand', 'angazny', 'shopmart', 'storedooo'):
        fp = os.path.join(ROOT, 'data', 'lite_%s.json' % plat)
        if not os.path.exists(fp):
            continue
        try:
            rows = json.load(open(fp, encoding='utf-8'))
        except Exception:
            continue
        if isinstance(rows, dict):
            rows = list(rows.values())
        for r in rows:
            if not isinstance(r, dict):
                continue
            pid = str(r.get('id') or '')
            cat = (r.get('category') or '').strip()
            if pid and cat:
                cats[(plat, pid)] = cat
    return cats


def load(d_from, d_to=''):
    hist = json.load(open(os.path.join(ROOT, 'data', 'stock_history.json'), encoding='utf-8'))
    now = json.load(open(os.path.join(ROOT, 'data', 'stock_now.json'), encoding='utf-8'))
    meta = {'%s#%s' % (r.get('plat'), r.get('id')): r for r in now.get('rows', [])}
    cats = load_lite_categories()
    for k, r in meta.items():
        c = cats.get((r.get('plat'), str(r.get('id'))))
        if c:
            r = dict(r)
            r['category'] = c
            meta[k] = r
    all_dates = sorted({d for v in hist.values() for d, _q in v})
    dates = [d for d in all_dates if d >= d_from and (not d_to or d <= d_to)]
    return hist, meta, dates


def collect(hist, meta, dates, plats, drop_fashion=False):
    """يرجّع {منصة: [صفوف]} مرتبة بأكبر نقص."""
    out = defaultdict(list)
    zeros = defaultdict(list)
    stats = defaultdict(lambda: {'n': 0, 'q0': 0, 'q1': 0, 'up': 0, 'upn': 0, 'zero': 0, 'low': 0, 'skip': 0})
    for key, pts in hist.items():
        plat = key.split('#', 1)[0]
        if plats and plat not in plats:
            continue
        m = {}
        for d, q in pts:
            if d in dates:
                try:
                    m[d] = int(q)
                except Exception:
                    m[d] = 0
        if len(m) < 2:
            continue
        ds = [d for d in dates if d in m]
        q0, q1 = m[ds[0]], m[ds[-1]]
        info_c = meta.get(key) or {}
        if drop_fashion and is_clothing(info_c.get('name') or '', info_c.get('category') or ''):
            stats[plat]['skip'] += 1
            continue
        st = stats[plat]
        st['n'] += 1
        st['q0'] += q0
        st['q1'] += q1
        info0 = meta.get(key) or {}
        nm = (info0.get('name') or key.split('#', 1)[-1]).strip()
        pid = key.split('#', 1)[-1]
        if q1 == 0:
            st['zero'] += 1
        if 0 < q1 <= 5:
            st['low'] += 1
        # أول يوم وصل فيه للصفر
        zd = next((d for d in ds if m[d] == 0), None)
        if zd:
            zeros[plat].append({'name': nm, 'id': pid, 'q0': q0, 'q1': q1,
                                'zero_date': zd, 'restocked': q1 > 0, 'low': False,
                                'vals': [m.get(d) for d in dates]})
        elif 0 < q1 <= 5:
            zeros[plat].append({'name': nm, 'id': pid, 'q0': q0, 'q1': q1,
                                'zero_date': None, 'restocked': False, 'low': True,
                                'vals': [m.get(d) for d in dates]})
        if q1 > q0:
            st['up'] += q1 - q0
            st['upn'] += 1
        if q1 >= q0:
            continue
        info = meta.get(key) or {}
        out[plat].append({
            'key': key,
            'name': (info.get('name') or key.split('#', 1)[-1]).strip(),
            'id': key.split('#', 1)[-1],
            'q0': q0, 'q1': q1, 'drop': q0 - q1,
            'pct': (100.0 * (q0 - q1) / q0) if q0 else 0.0,
            'vals': [m.get(d) for d in dates],
            'price': info.get('price') or 0,
            'category': info.get('category') or '',
        })
    for p in out:
        out[p].sort(key=lambda r: (-r['drop'], r['name']))
    for p in zeros:
        zeros[p].sort(key=lambda r: (r['restocked'], r['q1'], -r['q0']))
    return out, stats, zeros


def build(data, stats, zeros, dates, out_path, top_n, plats):
    first, last = dates[0], dates[-1]
    meta = {'footer': 'Daily Store — نقص الستوك — المصدر: stock_history.json — %s' % first}
    pdf = Report(meta)
    pdf.set_auto_page_break(auto=False)
    pdf.add_page()

    # ---------- الغلاف ----------
    pdf.band(0, 24)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', '', 18)
    pdf.set_xy(12, 4)
    pdf.cell(186, 9, 'المنتجات اللي ستوكها نقص — أكتر %d في كل منصة (من غير ملابس وأحذية)' % top_n, align='R')
    pdf.set_font('Amiri', '', 9)
    pdf.set_text_color(205, 213, 224)
    pdf.set_xy(12, 13.5)
    pdf.cell(186, 6, 'من أول يوم تسجيل للستوك %s لحد %s · %d منصة'
             % (dm(first), dm(last), len(plats)), align='R')

    # ---------- ملخص ----------
    y = 32
    tot_drop = sum(sum(r['drop'] for r in data.get(p, [])) for p in plats)
    tot_n = sum(len(data.get(p, [])) for p in plats)
    biggest = max((r for p in plats for r in data.get(p, [])), key=lambda r: r['drop'], default=None)
    w = (186 - 3 * 3) / 4
    kpis = [
        (fmt(tot_drop), 'إجمالي الوحدات اللي نقصت', NAVY),
        (fmt(tot_n), 'منتج ستوكه نزل', AMBER),
        (fmt(len(plats)), 'منصة', NAVY),
        (fmt(biggest['drop'] if biggest else 0), 'أكبر نقص لمنتج واحد', RED),
    ]
    for i, (val, label, color) in enumerate(reversed(kpis)):
        pdf.kpi(12 + (w + 3) * i, y, w, fmt(val) if str(val).isdigit() else val, label, color)
    y += 24

    pdf.sec(y, 'ملخص المنصات', 'مرتّب بأكبر نقص')
    cols = [('المنصة', 28), ('منتجات', 18), ('منها نزل', 18), ('كمية نزلت', 24),
            ('كمية طلعت', 22), ('صافي التغيير', 26), ('صفّر', 16), ('قرب يخلص', 22)]
    rows = []
    tot_all = tot_up = 0
    for p in sorted(plats, key=lambda x: -sum(r['drop'] for r in data.get(x, []))):
        lst = data.get(p, [])
        st = stats.get(p) or {'n': 0, 'q0': 0, 'up': 0}
        tot_all += st['n']
        tot_up += st.get('up', 0)
        dn = sum(r['drop'] for r in lst)
        rows.append([PLAT_AR.get(p, p), fmt(st['n']), (fmt(len(lst)), AMBER), (fmt(dn), RED),
                     (fmt(st.get('up', 0)), GREEN), (sgn(st.get('up', 0) - dn), RED if st.get('up', 0) - dn < 0 else GREEN),
                     (fmt(st.get('zero', 0)), RED), fmt(st.get('low', 0))])
    tot_zero = sum(st.get('zero', 0) for st in stats.values())
    tot_low = sum(st.get('low', 0) for st in stats.values())
    rows.append([('الإجمالي', INK), fmt(tot_all), fmt(tot_n), (fmt(tot_drop), RED), (fmt(tot_up), GREEN),
                 (sgn(tot_up - tot_drop), RED if tot_up < tot_drop else GREEN),
                 (fmt(tot_zero), RED), fmt(tot_low)])
    y = pdf.table(y + 9, cols, rows, sizes=[7.4] * 8, aligns=['R', 'C', 'C', 'C', 'C', 'C', 'C', 'C'])

    pdf.set_font('Amiri', '', 7.6)
    pdf.set_text_color(*MUTED)
    pdf.set_xy(12, y + 3)
    pdf.multi_cell(186, 5.2,
                   'الطريقة: بنقارن أول قراءة ستوك وآخر قراءة في الفترة لكل منتج، والترتيب بأكبر فرق نازل. '
                   'عمود "كمية طلعت" معناه منتجات ستوكها زاد في نفس الفترة (تزويد أو إعادة توزيع مقاسات)، '
                   'وصافي التغيير = طلع − نزل. منصة مخزون مستبعدة لأن قراءاتها اتوقفت من 08-12.',
                   align='R')

    # ---------- تفصيل كل منصة ----------
    for idx, p in enumerate(plats):
        lst = data.get(p, [])[:top_n]
        total = sum(r['drop'] for r in data.get(p, []))
        if idx == 0:
            y0 = y + 12
            if y0 > 250:
                pdf.add_page()
                y0 = 18
        else:
            pdf.add_page()
            y0 = 18
        pdf.sec(y0, 'منصة %s — أكتر %d منتج نقص ستوكه' % (PLAT_AR.get(p, p), top_n),
                'أكتر %d من %d منتج · إجمالي النقص %s وحدة' % (len(lst), len(data.get(p, [])), fmt(total)))
        nd = len(dates)
        date_w = 14 if nd <= 5 else (12.5 if nd == 6 else 11.4)
        code_w = 22 if nd <= 5 else 18
        name_w = 186 - 8 - code_w - date_w * nd - 16 - 13
        cols = [('#', 8), ('المنتج', name_w), ('كود', code_w)] + [(dm(d), date_w) for d in dates] \
               + [('النقص', 16), ('%', 13)]
        max_name = max(18, int(name_w / 1.55))
        rows = []
        for i, r in enumerate(lst, 1):
            vals = [('—' if v is None else fmt(v), INK) for v in r['vals']]
            rows.append([str(i), r['name'][:max_name], r['id'][-12:]] + vals
                        + [(fmt(r['drop']), RED), ('%d%%' % round(r['pct']), MUTED)])
        y = pdf.table(y0 + 9, cols, rows, sizes=[6.5, 6.3, 6.0] + [6.0] * nd + [6.4, 6.0],
                      aligns=['C', 'R', 'C'] + ['C'] * nd + ['C', 'C'])

        # منتجات المنصة اللي الستوك بتاعها خلص أو قرب يخلص
        zl = zeros.get(p, [])
        if zl:
            if y > 215:
                pdf.add_page()
                y = 18
            else:
                y += 10
            dead = sum(1 for r in zl if r['q1'] == 0 and r['q0'] > 0)
            soon = sum(1 for r in zl if r['low'])
            never = sum(1 for r in zl if r['q1'] == 0 and r['q0'] == 0)
            pdf.sec(y, 'منتجات %s اللي ستوكها خلص أو قرب يخلص' % PLAT_AR.get(p, p),
                    'خلص %d · باقي 5 أو أقل %d · كان صفر من الأول %d' % (dead, soon, never))
            cols = [('#', 8), ('المنتج', 70), ('كود', 18), ('كان', 16), ('صفّر يوم', 20),
                    ('آخر قراءة', 18), ('الحالة', 36)]
            rows = []
            for i, r in enumerate(zl[:60], 1):
                if r['q1'] == 0 and r['q0'] == 0:
                    state = ('كان صفر من الأول', MUTED)
                elif r['q1'] == 0:
                    state = ('خلص من الستوك', RED)
                elif r['restocked']:
                    state = ('رجعت الكمية', GREEN)
                else:
                    state = ('باقي %s بس' % fmt(r['q1']), AMBER)
                rows.append([str(i), r['name'][:62], r['id'][-13:], fmt(r['q0']),
                             (dm(r['zero_date']) if (r['zero_date'] and r['q0'] > 0) else '—'),
                             (('0', RED) if r['q1'] == 0 else (fmt(r['q1']), AMBER)), state])
            y = pdf.table(y + 9, cols, rows, sizes=[6.8, 6.6, 6.4, 6.6, 6.6, 6.6, 6.4],
                          aligns=['C', 'R', 'C', 'C', 'C', 'C', 'C'])

    pdf.output(out_path)
    return out_path


def write_csv(data, plats, dates, outdir):
    os.makedirs(outdir, exist_ok=True)
    paths = []
    for p in plats:
        fp = os.path.join(outdir, 'stock-drops-%s.csv' % p)
        with open(fp, 'w', encoding='utf-8-sig', newline='') as f:
            w = csv.writer(f)
            w.writerow(['المنتج', 'الكود', 'المنصة'] + [dm(d) for d in dates] + ['النقص', 'نسبة النقص %'])
            for r in data.get(p, []):
                w.writerow([r['name'], r['id'], PLAT_AR.get(p, p)]
                           + ['' if v is None else v for v in r['vals']]
                           + [r['drop'], round(r['pct'], 1)])
        paths.append(fp)
    return paths


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--from', dest='d_from', default='2026-12-05')
    ap.add_argument('--to', dest='d_to', default='')
    ap.add_argument('--top', type=int, default=100)
    ap.add_argument('--plats', default=','.join(DEFAULT_PLATS))
    ap.add_argument('--keep-clothing', action='store_true', help='متستبعدش الملابس والأحذية')
    ap.add_argument('--out', default='')
    args = ap.parse_args()

    plats = [p.strip() for p in args.plats.split(',') if p.strip()]
    hist, meta, dates = load(args.d_from, args.d_to)
    if not dates:
        raise SystemExit('مفيش قراءات في المدى المطلوب')
    data, stats, zeros = collect(hist, meta, dates, plats, drop_fashion=not args.keep_clothing)
    out = args.out or os.path.join(ROOT, 'reports', 'stock-drops-%s_%s.pdf' % (dates[0], dates[-1]))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    build(data, stats, zeros, dates, out, args.top, plats)
    csvs = write_csv(data, plats, dates, os.path.join(ROOT, 'reports'))
    print('PDF:', out)
    print('أيام:', dates)
    for p in plats:
        lst = data.get(p, [])
        print('%-9s نزل: %4d | نقص: %6d | صفّر: %3d | قرب يخلص: %3d | مستبعد ملابس: %3d | أول 3: %s'
              % (p, len(lst), sum(r['drop'] for r in lst), (stats.get(p) or {}).get('zero', 0),
                 (stats.get(p) or {}).get('low', 0), (stats.get(p) or {}).get('skip', 0),
                 ' / '.join('%s (%d)' % (r['name'][:22], r['drop']) for r in lst[:3])))
    print('CSV:', ', '.join(os.path.basename(c) for c in csvs))


if __name__ == '__main__':
    main()
