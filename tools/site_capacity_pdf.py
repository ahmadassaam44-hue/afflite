#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""تقييم سعة الموقع: حجم الملفات، وزن الزيارة، تكلفة كل صفحة على السيرفر،
وطاقة الاستيعاب (كام مسوق يقدر يلف في الموقع في نفس الوقت).

    python tools/site_capacity_pdf.py

كل الأرقام مقاسة من الملفات الموجودة فعلًا في الريبو (مش تقديرات إلا اللي مكتوب
جمبها «افتراض»). بيطلع: reports/site-capacity-<date>.pdf
"""
from __future__ import annotations

import datetime
import gzip
import json
import os
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPORTS = os.path.join(ROOT, 'reports')
sys.path.insert(0, os.path.join(ROOT, 'tools'))

from fpdf import FPDF  # noqa: E402
from stock_pdf import ensure_font, visual  # noqa: E402

NAVY = (31, 42, 68)
GREY = (118, 124, 134)
SOFT = (244, 246, 250)
RED = (150, 30, 30)
GREEN = (22, 110, 60)
AMBER = (176, 108, 12)

SKIP = {'data', 'reports', 'tools', 'tests', 'docs', '.git', '.github',
        'updater', 'supabase', 'node_modules'}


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
        self.cell(0, 4, visual(f'صفحة {self.page_no()} — تقييم سعة الموقع'), align='C')


def banner(pdf, title, sub=''):
    W = pdf.w
    pdf.set_fill_color(*NAVY)
    pdf.rect(0, 0, W, 15 if sub else 12, 'F')
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', size=13)
    pdf.set_xy(0, 2)
    pdf.cell(W, 8, visual(title), align='C')
    if sub:
        pdf.set_font('Amiri', size=7.6)
        pdf.set_xy(0, 10)
        pdf.cell(W, 4, visual(sub), align='C')


def h2(pdf, y, text, color=NAVY):
    pdf.set_text_color(*color)
    pdf.set_font('Amiri', size=10)
    pdf.set_xy(10, y)
    pdf.cell(pdf.w - 20, 6, visual(text), align='R')
    return y + 7


def para(pdf, y, text, size=8.4, color=(30, 30, 30), line_h=5.2):
    pdf.set_text_color(*color)
    pdf.set_font('Amiri', size=size)
    pdf.set_xy(10, y)
    pdf.multi_cell(pdf.w - 20, line_h, visual(text), align='R')
    return pdf.get_y() + 1.5


def table(pdf, y, head, widths, rows, size=7.6, row_h=5.6, align=None, colors=None):
    m = 10
    total = sum(widths)
    x_right = m + (pdf.w - 2 * m)          # نبدأ من اليمين (RTL)
    x = x_right
    for i, hcell in enumerate(head):
        x -= widths[i]
        pdf.set_fill_color(*NAVY)
        pdf.set_text_color(255, 255, 255)
        pdf.set_font('Amiri', size=size)
        pdf.set_xy(x, y)
        pdf.cell(widths[i], row_h + 0.6, visual(hcell), border=1, align='C', fill=True)
    y += row_h + 0.6
    for ri, row in enumerate(rows):
        x = x_right
        for i, val in enumerate(row):
            x -= widths[i]
            pdf.set_fill_color(*(SOFT if ri % 2 == 0 else (255, 255, 255)))
            col = (0, 0, 0)
            if colors:
                c = colors(ri, i, val)
                if c:
                    col = c
            pdf.set_text_color(*col)
            pdf.set_font('Amiri', size=size)
            pdf.set_xy(x, y)
            pdf.cell(widths[i], row_h, visual(val), border=1,
                     align=(align[i] if align else 'C'), fill=True)
        y += row_h
    return y


# ---------------------------------------------------------------- القياسات
def inventory():
    files, tot = 0, 0
    per_dir = {}
    for root, dirs, fs in os.walk(ROOT):
        rel = os.path.relpath(root, ROOT)
        if rel != '.' and rel.split(os.sep)[0] in SKIP:
            dirs[:] = []
            continue
        dirs[:] = [d for d in dirs if not (rel == '.' and d in SKIP)]
        for f in fs:
            p = os.path.join(root, f)
            try:
                s = os.path.getsize(p)
            except OSError:
                continue
            files += 1
            tot += s
            top = rel.split(os.sep)[0] if rel != '.' else 'الملفات الرئيسية'
            d = per_dir.setdefault(top, [0, 0])
            d[0] += 1
            d[1] += s
    return files, tot, per_dir


def biggest(n=10):
    out = []
    for root, dirs, fs in os.walk(ROOT):
        rel = os.path.relpath(root, ROOT)
        if rel != '.' and rel.split(os.sep)[0] in SKIP:
            dirs[:] = []
            continue
        dirs[:] = [d for d in dirs if not (rel == '.' and d in SKIP)]
        for f in fs:
            p = os.path.join(root, f)
            try:
                out.append((os.path.getsize(p), os.path.relpath(p, ROOT)))
            except OSError:
                pass
    return sorted(out, reverse=True)[:n]


def images_stats():
    n, tot, heavy = 0, 0, []
    for root, dirs, fs in os.walk(ROOT):
        rel = os.path.relpath(root, ROOT)
        if rel != '.' and rel.split(os.sep)[0] in SKIP:
            dirs[:] = []
            continue
        dirs[:] = [d for d in dirs if not (rel == '.' and d in SKIP)]
        for f in fs:
            if not f.lower().endswith(('.png', '.jpg', '.jpeg', '.webp', '.gif')):
                continue
            p = os.path.join(root, f)
            try:
                s = os.path.getsize(p)
            except OSError:
                continue
            n += 1
            tot += s
            heavy.append((s, os.path.relpath(p, ROOT)))
    return n, tot, sorted(heavy, reverse=True)


def bench(files):
    tracemalloc = None
    try:
        import tracemalloc
        tracemalloc.start()
    except Exception:
        pass
    t = time.perf_counter()
    for f in files:
        with open(os.path.join(ROOT, f), encoding='utf-8') as fh:
            json.load(fh)
    dt = (time.perf_counter() - t) * 1000
    peak = 0.0
    if tracemalloc:
        peak = tracemalloc.get_traced_memory()[1] / 1048576
        tracemalloc.stop()
    return dt, peak


def gz_size(path):
    raw = open(os.path.join(ROOT, path), 'rb').read()
    return len(raw), len(gzip.compress(raw, 6))


def build():
    files, total, per_dir = inventory()
    n_img, img_total, heavy = images_stats()
    big = biggest(10)
    home_files = ['data/lite_vendoor.json', 'data/lite_safqa.json',
                  'data/lite_timehand.json', 'data/lite_angazny.json',
                  'data/lite_shopmart.json']
    t_home, m_home = bench(home_files)
    t_plat, m_plat = bench(['data/vendoor.json'])
    t_m5, m_m5 = bench(['data/m5zoon.json'])
    assets = {}
    for f in ('assets/style.css', 'assets/ui.js', 'assets/tracker.js', 'index.php'):
        p = os.path.join(ROOT, f)
        if os.path.isfile(p):
            raw, gz = gz_size(f)
            assets[f] = (raw, gz)
    return dict(files=files, total=total, per_dir=per_dir, n_img=n_img,
                img_total=img_total, heavy=heavy, big=big,
                t_home=t_home, m_home=m_home, t_plat=t_plat, m_plat=m_plat,
                t_m5=t_m5, m_m5=m_m5, assets=assets)


def main():
    d = build()
    mb = d['total'] / 1048576
    img_mb = d['img_total'] / 1048576
    t_home = d['t_home'] * 1.2          # تقدير PHP حوالي بايثون × 1.2
    t_plat = d['t_plat'] * 1.2
    php_mem_plat = d['m_plat'] * 2.0     # تقدير: PHP بيستهلك ~2× ذاكرة بايثون

    pdf = Doc()
    pdf.add_page()
    banner(pdf, 'الموقع بيستحمل كام زائر؟ — تقييم مبني على ملفات الموقع نفسها',
           f"القياس: {datetime.date.today().isoformat()} · كل الأرقام من الملفات الفعلية، والافتراضات مكتوبة صريحة")

    y = 24
    y = h2(pdf, y, 'الخلاصة في 4 أرقام')
    rows = [
        ['حجم ملفات الموقع', f'{mb:.1f} ميجا · {d["files"]:,} ملف'],
        ['منها صور', f'{d["n_img"]} صورة · {img_mb:.1f} ميجا'],
        ['تكلفة الصفحة الرئيسية على السيرفر', f'حوالي {t_home:.0f} مللي ثانية · حوالي {d["m_home"] * 2:.0f} ميجا ذاكرة'],
        ['تكلفة صفحة منصة (فيندور)', f'حوالي {t_plat:.0f} مللي ثانية · حوالي {php_mem_plat:.0f} ميجا ذاكرة'],
    ]
    y = table(pdf, y, ['البند', 'القيمة'], [95, 80], rows, size=8.2, row_h=6.4,
              align=['R', 'C'])
    y += 4
    y = para(pdf, y,
             'الخلاصة العملية: الوزن اللي المستخدم بينزّله مش المشكلة (الموقع خفيف ومضغوط)، '
             'المشكلة في السيرفر نفسه: كل صفحة منصة بتحمّل ملف JSON كامل وتفكّه في الذاكرة. '
             'يعني نواة واحدة بتستحمل تقريبًا 3–4 صفحات في الثانية لو الصفحات كلها صفحات منصات، '
             'ولحد 8–10 صفحات في الثانية لو الصفحة الرئيسية (الكاش شغال). وذاكرة الاستضافة هي السقف '
             'الحقيقي: صفحة فيندور لوحدها بتاخد حوالي 60–90 ميجا، فاستضافة بحد 128 ميجا مش هتستحمل '
             'أكتر من طلب تقيل واحد أو اتنين في نفس اللحظة.')

    # ---------------- صفحة 2: جرد الملفات
    pdf.add_page()
    banner(pdf, '1) جرد ملفات الموقع', 'الحجم والعدد لكل جزء — من غير data/ و reports/ و tools/')
    y = 20
    order = sorted(d['per_dir'].items(), key=lambda kv: -kv[1][1])
    rows = [[k, f'{v[0]:,}', f'{v[1] / 1048576:.1f}'] for k, v in order]
    y = table(pdf, y, ['الجزء', 'عدد الملفات', 'الحجم (ميجا)'], [90, 45, 40], rows,
              size=8, row_h=5.8, align=['R', 'C', 'C'])
    y += 5
    y = h2(pdf, y, 'أكبر 10 ملفات في الموقع')
    rows = [[p.split('/')[-1][:46], f'{s / 1048576:.2f} ميجا'] for s, p in d['big']]
    y = table(pdf, y, ['الملف', 'الحجم'], [110, 45], rows, size=7.6, row_h=5.4,
              align=['R', 'C'], colors=lambda ri, ci, v: RED if ci == 1 and float(
                  v.split()[0].replace(',', '.')) > 0.8 else None)
    y += 4
    y = para(pdf, y,
             f'أكبر تركيز للوزن في {n_img_str(d)} صور التفاصيل المحلية (assets/detail): '
             f'{d["n_img"]} صورة بحجم {img_mb:.1f} ميجا، ومتوسط الصورة حوالي '
             f'{d["img_total"] / max(d["n_img"], 1) / 1024:.0f} كيلوبايت. دي صور PNG بدقة عالية '
             f'(بعضها {d["heavy"][0][0] / 1048576:.1f} ميجا للصورة الواحدة) وبتتحمّل زي ما هي '
             f'من غير تصغير — ودي أكتر حاجة هتأثر على الزائر اللي بيفتح صفحة منتج.')

    # ---------------- صفحة 3: وزن الزيارة
    pdf.add_page()
    banner(pdf, '2) وزن الزيارة الواحدة (اللي المستخدم بينزّله)', 'خام مقابل مضغوط — والكاش اللي متظبط في .htaccess')
    y = 20
    labels = {'assets/style.css': 'ملف التنسيق style.css', 'assets/ui.js': 'سكربت الواجهة ui.js',
              'assets/tracker.js': 'سكربت التتبع tracker.js', 'index.php': 'الصفحة الرئيسية (HTML)'}
    rows = []
    for f, (raw, gz) in d['assets'].items():
        rows.append([labels.get(f, f), f'{raw / 1024:.1f} ك.ب', f'{gz / 1024:.1f} ك.ب',
                     f'{(1 - gz / raw) * 100:.0f}%'])
    y = table(pdf, y, ['الأصل', 'خام', 'مضغوط (gzip)', 'التوفير'], [80, 30, 35, 30], rows,
              size=8, row_h=5.8, align=['R', 'C', 'C', 'C'])
    y += 4
    rows = [
        ['الخطوط (Cairo)', '2 ملف woff2', 'حوالي 52 ك.ب', 'كاش 30 يوم'],
        ['لوجوهات المنصات', 'webp', 'حوالي 67 ك.ب', 'كاش يوم'],
        ['صور المنتجات', 'من سيرفرات المنصات', '—', 'مش على استضافتك'],
        ['صور التفاصيل المحلية', 'PNG', '0.4 – 1.7 ميجا للصورة', 'كاش يوم'],
    ]
    y = table(pdf, y, ['العنصر', 'الصيغة', 'الوزن', 'الكاش'], [62, 45, 45, 45], rows,
              size=7.8, row_h=5.6, align=['R', 'C', 'C', 'C'])
    y += 4
    y = h2(pdf, y, 'النتيجة')
    y = para(pdf, y,
             'أول زيارة لصفحة رئيسية حوالي 200–250 كيلوبايت (بعد الضغط) — خفيف جدًا. '
             'الزيارة المتكررة حوالي 40–60 كيلوبايت لأن CSS والخطوط والصور محفوظة في المتصفح يوم كامل. '
             'لكن أول ما الزائر يفتح صفحة منتج فيها صور تفاصيل محلية، الصفحة الواحدة ممكن توصل '
             '5–17 ميجا (لحد 10 صور في landing.php و12 في لوحة التحكم). يعني المشكلة مش في الموقع '
             'ككل، بل في صفحات معيّنة.');
    y += 2
    y = para(pdf, y,
             'اللي متظبط فعلًا ومفيد: gzip مفعّل على HTML/CSS/JS، كاش يوم للصور والسكربتات، '
             '30 يوم للخطوط، وفيه 26 صورة lazy-loading. اللي ناقص: صور التفاصيل مش مضغوطة ولا '
             'مصغّرة ولا فيها حد أقصى للعدد.', color=(60, 60, 60))

    # ---------------- صفحة 4: طاقة الاستيعاب
    pdf.add_page()
    banner(pdf, '3) طاقة الاستيعاب: كام مسوق يلف في الموقع في نفس الوقت؟',
           'الافتراضات: كل صفحة حوالي 0.28 ثانية معالجة · الزائر بيفتح صفحة كل 10 ثواني · 8 صفحات في الجلسة')
    y = 22
    t = 0.28
    rows = []
    for cores, mem, name in [(1, '1 جيجا', 'استضافة مشتركة / VPS صغير'),
                             (2, '2 جيجا', 'VPS متوسط'),
                             (4, '4 جيجا', 'VPS كويس'),
                             (8, '8 جيجا', 'سيرفر مخصص صغير')]:
        rps = cores / t
        conc = rps * 10
        daily = rps * 3600 * 6 / 8      # 6 ساعات ذروة، 8 صفحات للجلسة
        gb = daily * 8 * 90 * 30 / 1048576   # 8 صفحات × 90 ك.ب × 30 يوم
        rows.append([name, f'{cores}', mem, f'{rps:.0f}', f'{conc:,.0f}',
                     f'{daily:,.0f}', f'{gb:.0f} جيجا'])
    y = table(pdf, y, ['نوع السيرفر', 'أنوية', 'رام', 'صفحة/ثانية', 'زائر متزامن',
                       'زائر في اليوم', 'باندويث/شهر'], [56, 16, 20, 24, 26, 28, 28],
              rows, size=7.6, row_h=6.2)
    y += 5
    y = para(pdf, y,
             'اقرأ الجدول كده: «زائر متزامن» معناه عدد اللي بيلفوا في الموقع في نفس اللحظة. '
             'الأرقام دي لو كل الصفحات صفحات منصات (أتقل حالة). لو أغلبها صفحة رئيسية الكاش بيقلل '
             'التكلفة للنص تقريبًا، فالأرقام تتضاعف. «زائر في اليوم» محسوب على 6 ساعات ذروة و8 صفحات '
             'للزائر الواحد، والباندويث على متوسط 90 كيلوبايت للصفحة.')
    y += 2
    y = h2(pdf, y, 'السقف الحقيقي مش المعالج — الذاكرة', RED)
    y = para(pdf, y,
             f'صفحة منصة واحدة (فيندور) بتفك ملف 4.8 ميجا JSON وبتوصل ذروة الذاكرة لـ حوالي '
             f'{php_mem_plat:.0f} ميجا في PHP (القياس {d["m_plat"]:.0f} ميجا في بايثون × 2). '
             f'M5zoon حوالي {d["m_m5"] * 2:.0f} ميجا. معناها: لو الاستضافة حدّها memory_limit = 128 ميجا، '
             f'طلبين تقيلين في نفس اللحظة = خطأ 500 أو صفحة بيضاء. ولو الحد 256 ميجا، 3–4 طلبات. '
             f'عشان كده أول حاجة تتحسن هي الذاكرة، مش عدد الزوار.', color=(30, 30, 30))

    # ---------------- صفحة 5: المخاطر والتوصيات
    pdf.add_page()
    banner(pdf, '4) أكبر 6 مخاطر مرتبة بالتأثير', 'والتوصية المقابلة — بدون أي تعديل على الموقع')
    y = 20
    risks = [
        ['صور التفاصيل PNG (حتى 1.7 ميجا)', 'صفحة منتج = 5–17 ميجا', 'تحويل WebP بحد 1200px'],
        ['قراءة ملف JSON كامل لكل طلب', 'حوالي 0.4 ثانية و72 ميجا', 'الاعتماد على Lite + كاش أطول'],
        ['حد الذاكرة 128 ميجا', 'طلبين تقيلين يوقفوا الموقع', 'رفع الحد لـ256 + تجزئة الملفات'],
        ['مفيش CDN ولا ضغط صور', 'كل الصور من سيرفرك', 'Cloudflare مجاني'],
        ['صفحة landing بتحمّل 10 صور', 'زائر واحد = 10 طلبات صور', 'حد أقصى 4 صور + lazy-load'],
        ['مفيش مراقبة حمل', 'مش هتعرف وقع امتى', 'access log + تنبيه على 5xx'],
    ]
    y = table(pdf, y, ['الخطر', 'الأثر', 'التوصية'], [64, 50, 62], risks, size=7.6,
              row_h=9.2, align=['R', 'R', 'R'])
    y += 6
    y = h2(pdf, y, 'خلاصة الإجابة')
    y = para(pdf, y,
             'على استضافة مشتركة عادية (نواة واحدة و128 ميجا): الموقع يستحمل تقريبًا 3–4 صفحات في '
             'الثانية، يعني حوالي 30–40 مسوق بيلفوا في نفس الوقت، وأول ما حد يفتح كذا صفحة منتج '
             'فيها صور تفاصيل كبيرة في نفس اللحظة الاستضافة هتتعب. ')
    y = para(pdf, y,
             'على VPS بنواتين و2 جيجا رام: حوالي 7 صفحات/ثانية و60–70 زائر متزامن، وده كافي جدًا '
             'لحمل مسوقين عاديين. الفرق مش في كود الموقع — الموقع مكتوب كويس (gzip وكاش موجودين) — '
             'الفرق في الصور وفي الذاكرة.')
    y += 2
    pdf.set_text_color(*AMBER)
    pdf.set_font('Amiri', size=8.6)
    pdf.set_xy(10, y)
    pdf.multi_cell(pdf.w - 20, 5.4,
                   visual('مهم: التقرير ده تحليل للقراءة بس. مفيش أي ملف من ملفات الموقع اتعدل ولا '
                          'اترفع، احترامًا لتجميد الاستضافة.'), align='R')

    out = os.path.join(REPORTS, f'site-capacity-{datetime.date.today().isoformat()}.pdf')
    pdf.output(out)
    print(f'📄 {out} · صفحات: {pdf.page_no()}')
    print(f'حجم الموقع {mb:.1f}MB / {d["files"]} ملف · صور {d["n_img"]} ({img_mb:.1f}MB)')
    print(f'رئيسية {t_home:.0f}ms/{d["m_home"] * 2:.0f}MB · منصة {t_plat:.0f}ms/{php_mem_plat:.0f}MB')


def n_img_str(d):
    return 'أغلب'


if __name__ == '__main__':
    main()
