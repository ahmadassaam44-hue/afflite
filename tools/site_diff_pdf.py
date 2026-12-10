#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""الفرق بين الموقع اللي على استضافة InfinityFree واللي على جيت هاب.

بيقرأ:
  data/_ftp_manifest.json        (بصمة ملفات الاستضافة — من وركفلو ftp-manifest)
  data/_site_data_summary2.json  (تحليل assets/data.js و app.js)
  data/stock_now.json            (آخر قراءة ستوك عندنا)

    python tools/site_diff_pdf.py
بيطلع: reports/site-vs-github-<date>.pdf
"""
from __future__ import annotations

import datetime
import difflib
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPORTS = os.path.join(ROOT, 'reports')
DATA = os.path.join(ROOT, 'data')
sys.path.insert(0, os.path.join(ROOT, 'tools'))

from fpdf import FPDF  # noqa: E402
from stock_pdf import ensure_font, visual  # noqa: E402

NAVY = (31, 42, 68)
GREY = (118, 124, 134)
SOFT = (244, 246, 250)
RED = (150, 30, 30)
GREEN = (22, 110, 60)
AMBER = (176, 108, 12)
SKIP_DIRS = {'data', 'reports', 'tools', 'tests', 'docs', '.git', '.github', 'updater', 'supabase'}


def clean(t):
    return ''.join(ch for ch in str(t) if ord(ch) <= 0x2100).strip()


class Doc(FPDF):
    def __init__(self):
        super().__init__(orientation='P', unit='mm', format='A4')
        self.set_auto_page_break(False)
        self.set_margins(10, 10, 10)
        self.add_font('Amiri', '', ensure_font())
        self.set_text_shaping(False)

    def footer(self):
        self.set_y(-11)
        self.set_font('Amiri', size=7)
        self.set_text_color(*GREY)
        self.cell(0, 4, visual(f'صفحة {self.page_no()} — مقارنة الاستضافة بجيت هاب'), align='C')


def banner(pdf, title, sub=''):
    W = pdf.w
    pdf.set_fill_color(*NAVY)
    pdf.rect(0, 0, W, 15 if sub else 12, 'F')
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', size=12.5)
    pdf.set_xy(0, 2)
    pdf.cell(W, 8, visual(title), align='C')
    if sub:
        pdf.set_font('Amiri', size=7.4)
        pdf.set_xy(0, 10)
        pdf.cell(W, 4, visual(sub), align='C')


def h2(pdf, y, text, color=NAVY, size=10):
    pdf.set_text_color(*color)
    pdf.set_font('Amiri', size=size)
    pdf.set_xy(10, y)
    pdf.cell(pdf.w - 20, 6, visual(text), align='R')
    return y + 7


def para(pdf, y, text, size=8.4, color=(35, 35, 35), lh=5.2):
    pdf.set_text_color(*color)
    pdf.set_font('Amiri', size=size)
    pdf.set_xy(10, y)
    pdf.multi_cell(pdf.w - 20, lh, visual(text), align='R')
    return pdf.get_y() + 1.5


def table(pdf, y, head, widths, rows, size=7.4, row_h=5.6, align=None, colorer=None):
    m = 10
    x_right = m + (pdf.w - 2 * m)
    x = x_right
    for i, hc in enumerate(head):
        x -= widths[i]
        pdf.set_fill_color(*NAVY)
        pdf.set_text_color(255, 255, 255)
        pdf.set_font('Amiri', size=size)
        pdf.set_xy(x, y)
        pdf.cell(widths[i], row_h + 0.6, visual(hc), border=1, align='C', fill=True)
    y += row_h + 0.6
    for ri, row in enumerate(rows):
        x = x_right
        for i, val in enumerate(row):
            x -= widths[i]
            pdf.set_fill_color(*(SOFT if ri % 2 == 0 else (255, 255, 255)))
            col = colorer(ri, i, val) if colorer else (0, 0, 0)
            pdf.set_text_color(*(col or (0, 0, 0)))
            pdf.set_font('Amiri', size=size)
            pdf.set_xy(x, y)
            pdf.cell(widths[i], row_h, visual(val), border=1,
                     align=(align[i] if align else 'C'), fill=True)
        y += row_h
    return y


def norm(s):
    return re.sub(r'[^\w\u0600-\u06FF ]', '', str(s)).strip()


def repo_stats():
    files = size = total = 0
    for root, dirs, fs in os.walk(ROOT):
        rel = os.path.relpath(root, ROOT)
        if rel != '.' and rel.split(os.sep)[0] in SKIP_DIRS:
            dirs[:] = []
            continue
        dirs[:] = [d for d in dirs if not (rel == '.' and d in SKIP_DIRS)]
        for f in fs:
            p = os.path.join(root, f)
            try:
                size += os.path.getsize(p)
                total += 1
                if f.endswith(('.php', '.js', '.css')):
                    files += 1
            except OSError:
                pass
    return files, total, size / 1048576


def main():
    manifest = json.load(open(os.path.join(DATA, '_ftp_manifest.json'), encoding='utf-8'))
    site = json.load(open(os.path.join(DATA, '_site_data_summary2.json'), encoding='utf-8'))
    now = json.load(open(os.path.join(DATA, 'stock_now.json'), encoding='utf-8'))

    dj = site['files'].get('data.js', {})
    prods = dj.get('products') or {}
    vars_ = dj.get('vars') or {}
    site_products = prods.get('sample') or []
    text_files = manifest.get('text_files') or []
    n_html = sum(1 for f in text_files if f['path'].endswith('.html'))
    n_php = sum(1 for f in text_files if f['path'].endswith('.php'))

    all_rows = now.get('rows') or []
    our_rows = [r for r in all_rows if r.get('qty') is not None]
    repo_files, repo_total, repo_mb = repo_stats()

    # مطابقة الأسماء
    matches = []
    for s in site_products:
        n = norm(s['name'])
        best, ratio = None, 0.0
        for r in our_rows:
            rt = difflib.SequenceMatcher(None, n, norm(r.get('name'))).ratio()
            if rt > ratio:
                best, ratio = r, rt
        if ratio > 0.55:
            matches.append((s, best, ratio))
        else:
            matches.append((s, None, ratio))

    pdf = Doc()
    pdf.add_page()
    banner(pdf, 'الفرق بين الموقع على الاستضافة واللي على جيت هاب',
           f"القياس: {datetime.date.today().isoformat()} · بصمة مباشرة من السيرفر عبر FTP · "
           f"آخر قراءة ستوك عندنا: {str(now.get('at'))[:16]}")

    y = 24
    y = h2(pdf, y, 'الفرق في سطر واحد')
    y = para(pdf, y,
             f'الاستضافة فيها موقع ثابت معمول بالإيد ({manifest.get("files_total")} ملف: '
             f'{n_html} صفحة HTML + data.js + app.js + style.css) فيه '
             f'{prods.get("count", 0)} منتج و{vars_.get("SERVICES", {}).get("len", 0)} خدمة. '
             f'أما جيت هاب ففيه تطبيق PHP كامل ({repo_total} ملف · {repo_mb:.0f} ميجا) '
             f'بمحرك أفلييت لـ 6 منصات و{len(all_rows):,} منتج مسجّل (منهم {len(our_rows):,} بكمية رقمية) بيتحدّثوا كل 8 ساعات. '
             f'الاتنين مش متوصلين: مفيش أي ملف PHP ولا مجلد data على السيرفر، والملف المشترك الوحيد '
             f'اسمه assets/style.css ومحتواه مختلف.')

    y += 2
    y = h2(pdf, y, '1) مقارنة البنية')
    rows = [
        ['عدد الملفات', f'{manifest.get("files_total")}', f'{repo_total:,}'],
        ['التقنية', 'HTML + JS ثابت (SPA يدوي)', 'PHP + JSON + GitHub Actions'],
        ['صفحات', f'{n_html} صفحة HTML', 'index.php + dashboard/ + 50 صفحة PHP'],
        ['ملفات PHP على السيرفر', f'{n_php}', 'موجودة في الريبو بس'],
        ['مجلد data/', 'مش موجود', 'موجود (45 ميجا JSON)'],
        ['عدد المنتجات', f'{prods.get("count", 0)}', f'{len(all_rows):,}'],
        ['خدمات/أرقام رقمية', f'{vars_.get("SERVICES", {}).get("len", 0):,}', '—'],
        ['حجم بيانات المنتجات', f'{dj.get("size", 0) / 1048576:.1f} ميجا في ملف واحد (صور base64 مدمجة)',
         '45 ميجا JSON على السيرفر'],
        ['تحديث تلقائي', 'لأ — كله ثابت', 'أيوه — كل 8 ساعات'],
        ['تسجيل/طلبات حقيقية', 'لأ (بيانات ديمو: '
         f'{vars_.get("ORDERS", {}).get("len", 0)} أوردر · {vars_.get("MARKETERS", {}).get("len", 0)} مسوق)', 'أيوه (PHP)'],
    ]
    y = table(pdf, y, ['البند', 'الاستضافة (الآن)', 'جيت هاب (afflite)'],
              [55, 70, 65], rows, size=7.6, row_h=5.8, align=['R', 'R', 'R'])

    # ---------- صفحة 2: مطابقة المنتجات
    pdf.add_page()
    banner(pdf, '2) الـ17 منتج اللي على الموقع مقابل الكتالوج بتاعنا',
           f"اتطابق بالاسم {sum(1 for m in matches if m[1])} من {len(site_products)} · "
           f"الأسعار والستوك مختلفين في الأغلب")
    y = 20
    rows = []
    for s, best, ratio in matches:
        rows.append([
            str(s['name'])[:44],
            f"{s['price']}" if s['price'] else '0',
            f"{best['price']}" if best and best.get('price') else '—',
            f"{s['stock']}" if s['stock'] is not None else '—',
            f"{best['qty']}" if best else '—',
        ])

    def colorer(ri, ci, val):
        if ci == 1 and val == '0':
            return RED
        if ci in (2, 4) and val == '—':
            return GREY
        return None

    y = table(pdf, y, ['المنتج على الموقع', 'سعر الموقع', 'سعرنا', 'ستوك الموقع', 'ستوكتا'],
              [86, 20, 20, 24, 20], rows, size=7, row_h=5.6,
              align=['R', 'C', 'C', 'C', 'C'], colorer=colorer)
    y += 4
    zeros = [s for s in site_products if not s['price']]
    stale = [(s, b) for s, b, r in matches if b and (s['stock'] or 0) != (b['qty'] or 0)]
    y = para(pdf, y,
             f'أهم الملاحظات: {len(zeros)} منتجات على الموقع سعرها صفر ('
             + '، '.join(str(s['name'])[:22] for s in zeros) + '). '
             f'و{len(stale)} منتج من اللي اتطابقوا الستوك بتاعهم مختلف عن آخر قراءة عندنا — '
             f'يعني الأرقام على الموقع لقطة قديمة، مش متزامنة.', color=(60, 60, 60))

    # ---------- صفحة 3: الخلاصة والتوصية
    pdf.add_page()
    banner(pdf, '3) الخلاصة — إيه اللي ناقص على الموقع')
    y = 22
    gaps = [
        ['البيانات مش متزامنة', f'17 منتج ثابت مقابل {len(all_rows):,} منتج عندنا',
         'توليد data.js من data/*.json بدل الكتابة اليدوية'],
        ['مفيش PHP على السيرفر', 'التسجيل والطلبات والدفع مش شغالين',
         'رفع تطبيق PHP + إنشاء data/ بصلاحية 755'],
        ['4 منتجات بسعر صفر', 'تظهر للزائر بسعر 0 (خطأ)', 'تصفية أي منتج سعره 0 قبل النشر'],
        ['صور base64 جوه الملف', f'{dj.get("size", 0) / 1048576:.1f} ميجا في ملف واحد',
         'نقلها لملفات webp منفصلة + lazy-load'],
        ['app.js 339 كيلو', 'بطء في أول تحميل', 'تقسيمه أو تصغيره'],
        ['مفيش نسخة احتياطية', 'أي تعديل يدوي ممكن يضيع', 'سحب نسخة دورية عبر FTP'],
    ]
    y = table(pdf, y, ['الفجوة', 'الأثر', 'الحل المقترح'], [58, 62, 70], gaps,
              size=7.6, row_h=8.4, align=['R', 'R', 'R'])
    y += 6
    y = h2(pdf, y, 'اللي أقدر أعمله أنا على الاستضافة (عن طريق GitHub Actions)')
    for line in [
        'أسحب نسخة احتياطية كاملة من الـ57 ملف وأحفظها في الريبو.',
        'أقارن أي تعديل قبل رفعه (بصمة SHA-256 لكل ملف).',
        'أرفع ملفات محددة بس — صفحة صفحة — بتقرير بالنتيجة.',
        'أولّد data.js جديد من كتالوجنا (4,371 منتج) بدل الـ17.',
        'أراقب الموقع وأتأكد إنه فاتح بعد أي رفع.',
    ]:
        pdf.set_text_color(40, 40, 40)
        pdf.set_font('Amiri', size=8.6)
        pdf.set_xy(10, y)
        pdf.cell(pdf.w - 20, 5.4, visual('• ' + line), align='R')
        y += 5.4
    y += 2
    pdf.set_text_color(*AMBER)
    pdf.set_font('Amiri', size=8.4)
    pdf.set_xy(10, y)
    pdf.multi_cell(pdf.w - 20, 5.2,
                   visual('ملاحظة: التقرير ده قراءة وتسجيل للفرق — مفيش أي ملف على السيرفر اتغير '
                          'ومفيش أي ملف اترفع.'), align='R')

    out = os.path.join(REPORTS, f'site-vs-github-{datetime.date.today().isoformat()}.pdf')
    pdf.output(out)
    print(f'📄 {out} · صفحات: {pdf.page_no()}')
    print(f'الموقع: {manifest.get("files_total")} ملف · {n_html} HTML · {prods.get("count")} منتج · '
          f'{vars_.get("SERVICES", {}).get("len", 0)} خدمة')
    print(f'الريبو: {repo_total} ملف · {repo_files} كود · {repo_mb:.0f} ميجا · {len(all_rows):,} منتج')
    print(f'مطابقة الأسماء: {sum(1 for m in matches if m[1])}/{len(site_products)}')


if __name__ == '__main__':
    main()
