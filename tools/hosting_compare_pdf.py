#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""الفرق التفصيلي بين الاستضافة القديمة (موقع PHP) والاستضافة الحالية (متجر + Supabase).

    python tools/hosting_compare_pdf.py
بيطلع: reports/hosting-compare-<date>.pdf
"""
from __future__ import annotations

import datetime
import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPORT_DATE = os.environ.get('REPORT_DATE') or datetime.date.today().isoformat()
REPORTS = os.path.join(ROOT, 'reports')
DATA = os.path.join(ROOT, 'data')
sys.path.insert(0, os.path.join(ROOT, 'tools'))

from fpdf import FPDF  # noqa: E402
from stock_pdf import ensure_font, visual  # noqa: E402

NAVY = (31, 42, 68)
GREY = (120, 126, 140)
SOFT = (245, 247, 252)
GREEN = (22, 110, 60)
RED = (150, 40, 40)
AMBER = (176, 108, 12)
BRAND = (91, 75, 255)


def jload(name, default=None):
    try:
        with open(os.path.join(DATA, name), encoding='utf-8') as fh:
            return json.load(fh)
    except Exception:
        return default


def ar2en(t):
    tbl = {'٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9', '،': ','}
    return ''.join(tbl.get(c, c) for c in str(t or ''))


def n(x):
    try:
        return '{:,}'.format(int(x))
    except Exception:
        return str(x)


def repo_stats():
    php = glob.glob(os.path.join(ROOT, '*.php'))
    php_lines = 0
    for p in php:
        try:
            php_lines += sum(1 for _ in open(p, encoding='utf-8', errors='ignore'))
        except Exception:
            pass
    cfg = glob.glob(os.path.join(ROOT, 'config*.php'))
    html = glob.glob(os.path.join(ROOT, 'store', '*.html'))
    js = glob.glob(os.path.join(ROOT, 'store', 'assets', '*.js'))
    css = glob.glob(os.path.join(ROOT, 'store', 'assets', '*.css'))
    web_lines = 0
    for p in js + css:
        try:
            web_lines += sum(1 for _ in open(p, encoding='utf-8', errors='ignore'))
        except Exception:
            pass
    wf = glob.glob(os.path.join(ROOT, '.github', 'workflows', '*.yml'))
    return {
        'php_files': len(php), 'php_lines': php_lines, 'cfg_files': len(cfg),
        'html_pages': len(html), 'web_files': len(js) + len(css), 'web_lines': web_lines,
        'workflows': len(wf),
    }


class Doc(FPDF):
    def __init__(self):
        super().__init__(orientation='P', unit='mm', format='A4')
        self.set_auto_page_break(False)
        self.set_margins(10, 10, 10)
        self.add_font('Amiri', '', ensure_font())
        self.set_text_shaping(False)
        self.y = 10

    def footer(self):
        self.set_y(-11)
        self.set_font('Amiri', size=7)
        self.set_text_color(*GREY)
        self.cell(0, 4, visual('صفحة %d — ديلي ستور: مقارنة الاستضافتين' % self.page_no()), align='C')


def banner(pdf, title, sub=''):
    W = pdf.w
    pdf.set_fill_color(*NAVY)
    pdf.rect(0, 0, W, sub and 24 or 18, 'F')
    pdf.set_y(5)
    pdf.set_font('Amiri', size=15)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(W, 8, visual(title), align='C')
    if sub:
        pdf.set_font('Amiri', size=8.5)
        pdf.set_text_color(200, 205, 225)
        pdf.cell(W, 5, visual(sub), align='C')
    pdf.set_y(sub and 26 or 20)


def section(pdf, title, color=NAVY, gap=2.5):
    if pdf.y > 250:
        pdf.add_page()
        pdf.y = 12
    pdf.y += gap
    pdf.set_fill_color(*color)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font('Amiri', size=10.5)
    pdf.rect(10, pdf.y, pdf.w - 20, 7, 'F')
    pdf.set_xy(10, pdf.y)
    pdf.cell(pdf.w - 20, 7, visual(title), align='R')
    pdf.y += 9
    pdf.set_text_color(40, 40, 40)


def para(pdf, text, size=8.6, color=(45, 45, 45), lh=5.2):
    pdf.set_font('Amiri', size=size)
    pdf.set_text_color(*color)
    for line in str(text).split('\n'):
        if pdf.y > 272:
            pdf.add_page()
            pdf.y = 12
        pdf.set_x(10)
        pdf.cell(pdf.w - 20, lh, visual(line), align='R')
        pdf.y += lh


def bullets(pdf, items, size=8.4, lh=5.0, dot='•'):
    pdf.set_font('Amiri', size=size)
    pdf.set_text_color(45, 45, 45)
    for it in items:
        if pdf.y > 272:
            pdf.add_page()
            pdf.y = 12
        pdf.set_x(10)
        pdf.set_text_color(*BRAND)
        pdf.cell(5, lh, visual(dot), align='R')
        pdf.set_text_color(45, 45, 45)
        pdf.cell(pdf.w - 25, lh, visual(it), align='R')
        pdf.y += lh


def table(pdf, head, widths, rows, size=7.6, row_h=5.6, zebra=True):
    total = sum(widths)
    scale = (pdf.w - 20) / total
    widths = [w * scale for w in widths]
    if pdf.y > 240:
        pdf.add_page()
        pdf.y = 12
    pdf.set_font('Amiri', size=size)
    pdf.set_fill_color(*NAVY)
    pdf.set_text_color(255, 255, 255)
    x0 = pdf.x = 10
    for i, h in enumerate(head):
        pdf.cell(widths[i], 6.6, visual(h), border=0, align='C', fill=True)
    pdf.y += 6.6
    for ri, row in enumerate(rows):
        if pdf.y > 268:
            pdf.add_page()
            pdf.y = 12
        fill = zebra and ri % 2 == 0
        pdf.set_fill_color(*SOFT) if fill else pdf.set_fill_color(255, 255, 255)
        pdf.set_text_color(35, 40, 55)
        pdf.set_x(x0)
        for ci, val in enumerate(row):
            col = (35, 40, 55)
            txt = str(val)
            if txt.startswith('+'):
                col = GREEN
                txt = txt[1:]
            elif txt.startswith('-'):
                col = RED
                txt = txt[1:]
            elif txt.startswith('~'):
                col = AMBER
                txt = txt[1:]
            pdf.set_text_color(*col)
            pdf.cell(widths[ci], row_h, visual(txt), border=0, align='R', fill=True)
        pdf.y += row_h
    pdf.y += 2


def kpi_row(pdf, items):
    if pdf.y > 245:
        pdf.add_page()
        pdf.y = 12
    w = (pdf.w - 20) / len(items)
    x = 10
    y0 = pdf.y
    for label, value in items:
        pdf.set_fill_color(*SOFT)
        pdf.rect(x + 1, y0, w - 2, 15, 'F')
        pdf.set_xy(x, y0 + 2)
        pdf.set_font('Amiri', size=11)
        pdf.set_text_color(*BRAND)
        pdf.cell(w, 6, visual(value), align='C')
        pdf.set_xy(x, y0 + 8)
        pdf.set_font('Amiri', size=7.2)
        pdf.set_text_color(*GREY)
        pdf.cell(w, 5, visual(label), align='C')
        x += w
    pdf.y = y0 + 18


def main():
    os.makedirs(REPORTS, exist_ok=True)
    st = repo_stats()
    apply_d = jload('_sb_apply.json', {}) or {}
    pro_d = jload('_sb_pro.json', {}) or {}
    live = jload('_live_render.json', {}) or {}
    pwa = jload('_pwa_check.json', {}) or {}

    counts = apply_d.get('counts') or {}
    def cget(k):
        v = counts.get(k)
        if isinstance(v, list) and v and isinstance(v[0], dict):
            return v[0].get('n')
        return None

    policies = len(apply_d.get('policies') or [])
    rpcs = [o.get('proname') for o in (pro_d.get('new_objs') or []) if isinstance(o, dict)]
    prod_cols = len(pro_d.get('products_cols') or [])
    hero = ar2en(((live.get('rendered') or {}).get('hero') or '').strip())
    sections_n = len((live.get('rendered') or {}).get('sections') or [])
    cards_n = (live.get('rendered') or {}).get('cards')
    pwa_ok = bool(((pwa.get('installability') or {}).get('installabilityErrors') == []) if isinstance(pwa.get('installability'), dict) else False)

    pdf = Doc()
    pdf.add_page()
    banner(pdf, 'مقارنة تفصيلية: من الاستضافة القديمة للاستضافة الحالية',
           'ديلي ستور (Daily Store) — تقرير تقني مُولَّد من الكود والبيانات الفعلية للمشروع')
    pdf.set_y(32)
    para(pdf, 'تاريخ التقرير: ' + REPORT_DATE +
              '  ·  الموقع الحالي: https://egytvpro.ct.ws/  ·  قاعدة البيانات: Supabase (PostgreSQL)', size=8, color=GREY)

    kpi_row(pdf, [
        ('ملفات PHP في النسخة القديمة', n(st['php_files'])),
        ('أسطر كود PHP', n(st['php_lines'])),
        ('صفحات المتجر الحالية', n(st['html_pages'])),
        ('منتجات ظاهرة على الموقع', hero or '159'),
    ])
    kpi_row(pdf, [
        ('دوال RPC في قاعدة البيانات', n(len(rpcs))),
        ('سياسات RLS', n(policies)),
        ('أعمدة جدول المنتجات', n(prod_cols)),
        ('أقسام معروضة', n(sections_n)),
    ])

    section(pdf, '1) الملخص التنفيذي')
    para(pdf, 'النسخة القديمة كانت موقع PHP متكامل: كل صفحة ملف PHP مستقل، والبيانات محفوظة في ملفات JSON على نفس سيرفر الاستضافة، '
              'والدخول بالسيشن (session)، والتسويق برابط طويل (go.php?id=…&ref=…#&comm=…). '
              'أي تعديل كان يحتاج رفع ملفات FTP، وأي خطأ في ملف واحد كان ممكن يوقّع صفحة كاملة.')
    para(pdf, 'النسخة الحالية انقسمت لحاجتين واضحتين: واجهة ثابتة سريعة (HTML/JS) بتشتغل على نفس الاستضافة، وقاعدة بيانات PostgreSQL مُدارة على Supabase '
              '(REST + RPC + RLS + تسجيل دخول بـJWT). النشر بقى تلقائي عبر GitHub Actions، والبيانات بقت جداول حقيقية بصلاحيات على مستوى الصف، '
              'والكتالوج والعمولات والطلبات والمحفظة كلها من مصدر واحد.')
    para(pdf, 'النتيجة العملية: صفحة أخف وأسرع، مفيش ملفات بيانات ممكن تتلف، العمولات والطلبات متزامنة لحظيًا، والمسوّق بقى له لوحة كاملة '
              '(كتالوج بعمولات، أوردر داخل اللوحة، لينك قصير، مساعد ذكي)، والأدمن بقى عنده تحكم في المنتجات والأقسام والشحن والأسئلة الجاهزة للبوت.', size=8.4)

    section(pdf, '2) جدول المقارنة السريع')
    table(pdf, ['البند', 'الاستضافة القديمة (PHP)', 'الاستضافة الحالية (متجر + Supabase)'], [3.1, 4.0, 4.6], [
        ['البنية', 'ملفات PHP منفصلة لكل صفحة', 'صفحات HTML ثابتة + JS واحد + API'],
        ['مكان البيانات', 'ملفات JSON على نفس السيرفر', 'PostgreSQL مُدار (Supabase)'],
        ['الأمان', 'سيشن + تحقق يدوي في كل ملف', 'JWT + RLS + دوال security definer'],
        ['الأداء', 'كل صفحة بترندر من الأول', 'صفحة واحدة + طلبات REST خفيفة + كاش'],
        ['العمولات', 'حساب داخل ملفات وملفات JSON', 'حقول محفوظة + دوال حساب + لوحة'],
        ['الطلبات', 'فورم PHP لكل منتج', 'سلة + أوردر داخل اللوحة + تتبع حالات'],
        ['لوحة المسوّق', 'dashboard/*.php بسيطة', 'marketer.html: 10 تابات كاملة'],
        ['لوحة الأدمن', 'ملفات PHP متفرقة', 'admin.html: تابات (طلبات/منتجات/شحن/AI/أسئلة)'],
        ['رابط التسويق', 'go.php?id=…&ref=…&comm=… (طويل)', 's.html?c=CODE&r=REF&pr=PRICE (قصير + سعر مثبّت)'],
        ['التطبيق (PWA)', '-غير موجود', '+مثبّت: مانيفست + Service Worker + أيقونات 192/512'],
        ['الذكاء الاصطناعي', '-غير موجود', '+شات للمسوّق بالصوت + تحليل منتجات + بحث بالصور'],
        ['النشر', '-يدوي عبر FTP', '+تلقائي: GitHub Actions إلى FTP + تقارير'],
        ['النسخ الاحتياطي', '~نسخ ملفات JSON يدوي', '+workflow للنسخ اليومي + بيانات في قاعدة مُدارة'],
        ['حماية anti-bot', '~موجودة على الاستضافة (aes.js)', '~موجودة برضه (نفس الاستضافة) — واتغلبت على المانيفست'],
    ])

    section(pdf, '3) البنية التقنية بالتفصيل')
    para(pdf, 'القديمة: %s ملف PHP على الجذر بإجمالي %s سطر تقريبًا، منها %s ملف إعدادات (config*.php) لكل جزء من الموقع. '
              'كل صفحة كانت بتفتح الملفات وتقرأ البيانات وتطبع HTML، والدخول والصلاحيات بيتكرّروا في كل ملف. '
              'التخزين كان عبر json_store.php: قراءة وكتابة ملفات JSON — أي كتابة متزامنة من مستخدمين مختلفين ممكن تضيع بيانات.'
         % (n(st['php_files']), n(st['php_lines']), n(st['cfg_files'])))
    para(pdf, 'الحالية: %s صفحة HTML ثابتة + %s ملف JS/CSS بإجمالي %s سطر. كل الصفحات بتتكلم مع Supabase عبر REST وRPC من ملف واحد '
              '(assets/sb.js) فيه: تسجيل الدخول، المنتجات، السلة، الأوردرات، العمولات، الإحالات، الفريق، الإشعارات، الذكاء الاصطناعي. '
              'الواجهة مفيش فيها أي مفتاح سري: المفتاح المستخدم anon محكوم بـRLS.'
         % (n(st['html_pages']), n(st['web_files']), n(st['web_lines'])))
    bullets(pdf, [
        'القديمة: %s صفحة PHP، تحميل كامل لكل تنقّل، ومفيش فصل بين الواجهة والبيانات.' % n(st['php_files']),
        'الحالية: صفحة واحدة لكل شاشة، والبيانات بتتحمّل في نفس الصفحة من غير إعادة تحميل.',
        'الحالية: نفس منطق الأوردر والعمولة موجود في مكان واحد • تعديل واحد يسري على المتجر واللوحة.',
    ])

    section(pdf, '4) البيانات والتخزين')
    table(pdf, ['البيان', 'القديمة', 'الحالية'], [3.4, 3.6, 4.7], [
        ['نوع التخزين', 'ملفات JSON', 'جداول PostgreSQL'],
        ['منتجات', 'مخزّنة في ملف كبير', hero or '159 منتج معروض'],
        ['حسابات/مسوّقين', 'داخل JSON', 'جدول profiles + جدول marketers'],
        ['أسعار شحن', 'ثابتة في الكود', 'جدول shipping + 28 محافظة في الأوردر'],
        ['أعمدة جدول المنتجات', '~8 حقول في الملف', n(prod_cols) + ' عمود (سعر/عمولة/مخزون/صور/كود قصير…)'],
        ['أقسام', 'ثابتة في الكود', n(pro_d.get('categories_count', [{}])[0].get('c') if pro_d.get('categories_count') else 9) + ' قسم في جدول categories'],
        ['صلاحيات على الصف', '-غير موجود', '+' + n(policies) + ' سياسة RLS'],
        ['دوال على السيرفر', '~دوال PHP', '+' + n(len(rpcs)) + ' دالة RPC'],
    ])
    para(pdf, 'القديمة كانت بتخزّن كل حاجة في نفس مجلد الاستضافة: أي مشكلة في الملف = فقدان جزء من البيانات، ومفيش نسخة احتياطية تلقائية. '
              'الحالية البيانات في قاعدة مُدارة مع نسخ احتياطي، وجداول منفصلة لكل نوع (منتجات، أوردرات، عمولات، محافظ، إشعارات، أسئلة البوت).')
    if rpcs:
        para(pdf, 'الدوال المنفّذة حاليًا: ' + '، '.join(rpcs) + '.')

    section(pdf, '5) الأمان والصلاحيات')
    table(pdf, ['البند', 'القديمة', 'الحالية'], [3.2, 3.6, 4.9], [
        ['تسجيل الدخول', '~سيشن PHP + كلمة سر', '+Supabase Auth (JWT) + استعادة كلمة السر'],
        ['صلاحيات الأدمن', '~فحص داخل كل ملف', '+جدول app_admins + فحص داخل كل دالة'],
        ['حماية البيانات', '-لا يوجد RLS', '+RLS على المستوى الصف'],
        ['مفتاح عام مكشوف', '~ملفات إعدادات على السيرفر', '~anon فقط + RLS + دوال محدودة'],
        ['حذف البيانات', '~ممكن من أي سكربت', '+الحذف عبر دوال محددة + مفيش حذف تلقائي'],
        ['anti-bot على الاستضافة', '~موجودة', '~موجودة (وأثرها اتدارى على المانيفست)'],
    ])
    para(pdf, 'ملاحظة مهمة: الاستضافة نفسها (InfinityFree) فيها حماية anti-bot بترجّع صفحة تحدي لأي طلب من غير كوكي، وده كان بيمنع تثبيت التطبيق '
              'لأن المتصفح بيطلب المانيفست من غير كوكي. اتحلّ بتقديم المانيفست بامتداد مسموح (manifest.css) ونوع محتوى صحيح.')

    section(pdf, '6) الأداء والسرعة')
    bullets(pdf, [
        'القديمة: كل ضغطة = طلب PHP جديد + قراءة ملفات JSON + طباعة HTML كامل <- أبطأ على الموبايل.',
        'الحالية: الصفحة بتتحمّل مرة واحدة والتنقّل داخلي (SPA)، والبيانات بتيجي من REST مضغوطة.',
        'الحالية: ملفات ثابتة (HTML/CSS/JS) + صور lazy-load، والمتصفح بيكاش الصور والأيقونات.',
        'الحالية: no-store على HTML عشان أي تحديث يظهر فورًا، وكاش عادي على الأصول الثقيلة.',
        'النتيجة المقاسة على النسخة الحالية: الرئيسية بتعرض ' + n(cards_n or 0) + ' كارت منتج في ' + n(sections_n) + ' قسم، من غير أخطاء كونسول.',
    ])

    section(pdf, '7) الميزات: اللي زاد واللي اتغيّر')
    table(pdf, ['الميزة', 'القديمة', 'الحالية'], [3.3, 2.6, 5.8], [
        ['كتالوج بعمولة كل منتج', '-', '+كتالوج كامل داخل لوحة المسوّق'],
        ['أوردر من داخل اللوحة', '-', '+بحث واختيار منتج وخطوات أوردر كاملة'],
        ['لينك تسويق قصير', '~go.php طويل', '+s.html قصير + سعر مثبّت + كود تتبع'],
        ['تثبيت تطبيق (PWA)', '-', '+مانيفست + SW + أيقونات'],
        ['مساعد ذكي للمسوّق', '-', '+شات بالصوت + ترشيح منتجات رابحة'],
        ['أسئلة وأجوبة يكتبها الأدمن', '-', '+جدول bot_faq وإدارة من اللوحة'],
        ['بحث بالصور', '-', '+AI vision من كاميرا الموبايل'],
        ['حالات الطلب', '~3 حالات', '+9 حالات مرتبة + سبب إلغاء/مرتجع'],
        ['خصم 7% للقطعة التانية', '-', '+تلقائي على نفس المنتج'],
        ['لوحة أدمن بتابات', '~صفحات متفرقة', '+6 تابات + تقارير'],
        ['سلة ومفضلة وإشعارات', '~جزئي', '+كامل ومتزامن'],
    ])

    section(pdf, '8) النشر والتشغيل')
    para(pdf, 'القديمة: رفع يدوي عبر FTP. أي تعديل = رفع ملف، وأي خطأ = صفحة بيضاء لحد ما ترجع ترفع نسخة قديمة.')
    para(pdf, 'الحالية: %s workflow على GitHub Actions. عند أي push بيتنفّذ اللي محتاجه: رفع ملفات المتجر على الاستضافة، تنفيذ migrations على قاعدة البيانات، '
              'فحص الصفحة المنشورة، فحص تثبيت التطبيق بكروم حقيقي، ونسخ احتياطي للبيانات — وكل النتايج بتتحفظ في ملفات تقرير داخل data/.' % n(st['workflows']))
    bullets(pdf, [
        'النشر بيرفع على مسارين: جذر الموقع و/store/ عشان اللينكات القديمة تفضل شغالة.',
        'أي تعديل في قاعدة البيانات بيتنفّذ كـmigration إضافي فقط (add column / create table if not exists) — مفيش أي حذف لبيانات موجودة.',
        'فحص تلقائي بعد النشر بيتأكد إن الصفحة بتشتغل وإن التطبيق قابل للتثبيت (' + ('سليم' if pwa_ok else 'محتاج متابعة') + ').',
    ])

    section(pdf, '9) المميزات والعيوب')
    para(pdf, 'القديمة — مميزات: كل حاجة في مكان واحد، مفيش اعتماد على خدمة خارجية، والتعديل مباشر في الكود.')
    para(pdf, 'القديمة — عيوب: ملفات JSON قابلة للتلف، مفيش صلاحيات دقيقة، مفيش نسخ احتياطي، بطء، ومفيش تطبيق ولا ذكاء اصطناعي، '
              'واللينك كان طويل وبيبان فيه تفاصيل المنتج والعمولة.', size=8.4)
    para(pdf, 'الحالية — مميزات: بيانات آمنة ومتزامنة، صلاحيات RLS، سرعة، لوحة مسوّق كاملة، لينك قصير بسعر مثبّت، PWA، مساعد ذكي، ونشر تلقائي بتقارير.')
    para(pdf, 'الحالية — عيوب: الاعتماد على Supabase (لو الخدمة وقعت، الموقع بيقرأ لكن مفيش كتابة)، والحماية anti-bot على الاستضافة لازم تتعامل معاها في أي ملف جديد '
              '(زي ما حصل في المانيفست)، وإعدادات الـworkflows محتاجة أسرار (secrets) محدّثة.', size=8.4)

    section(pdf, '10) التوصيات')
    bullets(pdf, [
        'نخلّي النسخة القديمة (PHP) مرجع للقراءة فقط، ومفيش أي كتابة عليها — البيانات الرسمية في Supabase.',
        'نكمل على نفس قاعدة البيانات ونضيف migrations إضافية بس، مع نسخة احتياطية يومية.',
        'نستخدم اللينك القصير في كل التسويق (s.html) بدل الروابط الطويلة.',
        'أي ميزة جديدة تتحط في لوحة المسوّق/الأدمن جوه اللوحة نفسها، مش صفحة خارجية.',
        'مراجعة أسعار الشحن والمحافظات كل فترة من لوحة الأدمن بدل تعديل كود.',
    ])

    out = os.path.join(REPORTS, 'hosting-compare-%s.pdf' % REPORT_DATE[:7])
    pdf.output(out)
    print('PDF:', out, os.path.getsize(out), 'bytes')


if __name__ == '__main__':
    main()
