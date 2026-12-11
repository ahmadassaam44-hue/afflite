/* اختبار سريع محلي بدون نت: بيموّك Supabase وبيتأكد إن الصفحات بترسم فعلاً */
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');

const PRODS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => ({
  uid: 'p#' + i,
  ext_id: 'SKU' + i,
  name: 'منتج تجريبي رقم ' + i,
  price_num: 100 + i * 10,
  price_text: (100 + i * 10) + ' جنيه',
  commission_num: 10,
  stock_num: i === 3 ? 0 : 20 + i,
  images: ['https://example.com/a' + i + '.webp', 'https://example.com/b' + i + '.webp'],
  description: 'وصف تجريبي للمنتج',
  category: i % 3 === 0 ? 'Housewares' : (i % 3 === 1 ? 'إلكترونيات' : 'beauty'),
  rank_num: i,
  updated_at: '2026-12-0' + (i % 9 + 1) + 'T00:00:00Z'
}));

function fakeFetch(url) {
  const u = String(url);
  const body = (obj, headers) => Promise.resolve({
    ok: true,
    status: 200,
    headers: { get: (k) => (headers || {})[String(k).toLowerCase()] || null },
    json: () => Promise.resolve(obj),
    text: () => Promise.resolve(JSON.stringify(obj))
  });
  if (u.includes('/rest/v1/reviews')) return body([]);
  if (u.includes('/rest/v1/rpc/')) {
    if (u.includes('/ai_status')) return body({ base: '', model: '', has_key: false, vision: '' });
    if (u.includes('/categories_all')) return body([
      { key: 'home', label: 'المنزل والمطبخ' }, { key: 'elec', label: 'إلكترونيات' }, { key: 'beauty', label: 'الصحة والجمال' }
    ]);
    if (u.includes('/shipping_rates')) return body([]);
    if (u.includes('/admin_orders')) return body([
      { id: 'o1', order_no: 12, pname: 'خلاط', customer_name: 'أحمد', customer_phone: '01000000000', city: 'القاهرة', total: 400, status: 'قيد التأكيد', created_at: new Date().toISOString() },
      { id: 'o2', order_no: 13, pname: 'مكنسة', customer_name: 'منى', customer_phone: '01100000000', city: 'الجيزة', total: 500, status: 'ملغي', status_reason: 'العميل رفض', created_at: new Date().toISOString() }
    ]);
    if (u.includes('/my_product_requests')) return body([
      { id: 'r1', name: 'مروحة', status: 'قيد المراجعة', note: 'مطلوبة كتير', created_at: new Date().toISOString() }
    ]);
    if (u.includes('/admin_product_requests')) return body([
      { id: 'r1', name: 'مروحة', status: 'قيد المراجعة', note: 'مطلوبة كتير', marketer_name: 'مسوق', created_at: new Date().toISOString() }
    ]);
    if (u.includes('/bot_faq_all')) return body([{ id: 'f1', q: 'إمتى بقبض؟', a: 'بعد التسليم', keywords: 'قبض تحويل', sort: 100 }]);
    if (u.includes('/admin_faq_list')) return body([{ id: 'f1', q: 'إمتى بقبض؟', a: 'بعد التسليم', keywords: 'قبض تحويل', sort: 100, active: true }]);
    if (u.includes('/admin_save_faq')) return body({ id: 'f1' });
    if (u.includes('/my_calc')) return body({});
    return body(null);
  }
  if (u.includes('/rest/v1/marketers')) {
    return body([{ email: 'me@test.dev', ref_code: 'AB12CD', name: 'مسوق تجريبي', status: 'approved', orders_count: 3, clicks_count: 10, pending_commission: 50, confirmed_commission: 120, paid_commission: 0 }]);
  }
  if (u.includes('/rest/v1/shipping_rates')) {
    return body([{ gov: 'القاهرة', price: 50, days: '1-2' }, { gov: 'الجيزة', price: 50, days: '1-2' }, { gov: 'الإسكندرية', price: 60, days: '2-3' }]);
  }
  if (u.includes('/rest/v1/products')) {
    const m = u.match(/uid=eq\.([^&]+)/);
    if (m) {
      const uid = decodeURIComponent(m[1]);
      const p = PRODS.find((x) => x.uid === uid);
      return body(p ? [p] : []);
    }
    const all = /limit=(\d+)/.test(u) ? Number(u.match(/limit=(\d+)/)[1]) : 24;
    return body(PRODS.slice(0, Math.min(all, PRODS.length)), { 'content-range': '0-' + (PRODS.length - 1) + '/' + PRODS.length });
  }
  return body([]);
}

function inline(file) {
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
    try { return '<script>' + fs.readFileSync('store/' + src.split('?')[0], 'utf8') + '</script>'; } catch (e) { return ''; }
  });
  html = html.replace(/<link[^>]*href="https?:[^"]*"[^>]*>/g, '');
  return html;
}

async function open(file, query, wait, seed) {
  const errs = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errs.push(String(e.message || e)));
  const dom = new JSDOM(inline(file), {
    url: 'http://localhost/' + file.replace('store/', '') + (query || ''),
    runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.fetch = fakeFetch; w.AbortController = globalThis.AbortController;
      if (seed) { try { Object.keys(seed).forEach((k) => w.localStorage.setItem(k, seed[k])); } catch (e) {} }
    }
  });
  await new Promise((r) => setTimeout(r, wait || 1500));
  return { d: dom.window.document, errs };
}

(async () => {
  const out = {};
  const home = await open('store/index.html');
  out.home_copy = {
    cta_removed: !/عندك صفحة أو جروب/.test(home.d.body.innerHTML),
    banner_hidden: (home.d.querySelector('#sbBanner') || {}).hidden !== false,
    footer_text: /أسعار واضحة/.test((home.d.querySelector('#siteFoot') || {}).textContent || '')
  };
  out.home = {
    sections: [...home.d.querySelectorAll('#homeSections .sec-title h2')].map((h) => h.textContent.trim()),
    cards: home.d.querySelectorAll('#homeSections .card').length,
    cats: home.d.querySelectorAll('#homeCats .cat-tile').length,
    errs: home.errs.filter((e) => /not defined|is not a function/.test(e)).slice(0, 3)
  };
  const pwaBtn = home.d.querySelector('#pwaInstall');
  let pwaSheetShown = false;
  if (pwaBtn) {
    pwaBtn.click();
    pwaSheetShown = !!home.d.querySelector('#pwaSheet.on');
  }
  let sheetClosed = false;
  const xBtn = home.d.querySelector('#pwaX');
  if (xBtn) { xBtn.click(); sheetClosed = !home.d.querySelector('#pwaSheet.on'); }
  out.pwa_click = { clicked: !!pwaBtn, sheet: pwaSheetShown, closes: sheetClosed,
    errs: home.errs.filter((e) => /not defined|is not a function/.test(e)).slice(0, 3) };
  out.pwa = {
    manifest: !!home.d.querySelector('link[rel="manifest"]'),
    theme: (home.d.querySelector('meta[name="theme-color"]') || {}).content,
    install_btn: !!home.d.querySelector('#pwaInstall'),
    apple_icon: !!home.d.querySelector('link[rel="apple-touch-icon"]'),
    cam_btns: home.d.querySelectorAll('.search .cam-btn').length
  };

  const prods = await open('store/products.html');
  out.products = { cards: prods.d.querySelectorAll('#prodGrid .card').length, errs: prods.errs.filter((e) => /not defined|is not a function/.test(e)).slice(0, 3) };

  const cart0 = await open('store/cart.html', '', 1500);
  out.cart = {
    empty: !!cart0.d.querySelector('#cartList .empty'),
    govs: cart0.d.querySelectorAll('#cGov option').length,
    errs: cart0.errs.filter((e) => /not defined|is not a function/.test(e)).slice(0, 3)
  };

  const wish0 = await open('store/wishlist.html', '', 1500);
  out.wishlist = {
    empty: !!wish0.d.querySelector('#wishGrid .empty'),
    errs: wish0.errs.filter((e) => /not defined|is not a function/.test(e)).slice(0, 3)
  };

  const adm = await open('store/admin.html', '', 1500);
  out.admin = {
    guard: !!(adm.d.querySelector('#admGuard') && !adm.d.querySelector('#admGuard').hidden),
    errs: adm.errs.filter((e) => /not defined|is not a function/.test(e)).slice(0, 3)
  };

  const cat = await open('store/category.html', '?c=home');
  out.category = {
    title: (cat.d.querySelector('#catTitle') || {}).textContent,
    cards: cat.d.querySelectorAll('#catGrid .card').length,
    tiles_hidden: !!(cat.d.querySelector('#allCats') || {}).hidden,
    tiles: cat.d.querySelectorAll('#allCats .cat-tile').length,
    has_other: /منتجات متنوعة/.test((cat.d.querySelector('#catChips') || {}).innerHTML || '')
  };
  const catAll = await open('store/category.html', '', 2500);
  out.category_all = {
    tiles: catAll.d.querySelectorAll('#allCats .cat-tile').length,
    other_tile: /منتجات متنوعة/.test((catAll.d.querySelector('#allCats') || {}).innerHTML || '')
  };

  const token = Buffer.from('p#5').toString('base64url');
  const prod = await open('store/product.html', '?p=' + token, 2500);
  out.product = {
    title: (prod.d.querySelector('.pd-title') || {}).textContent,
    buy: !!prod.d.querySelector('#pdOrder'),
    specs: prod.d.querySelectorAll('.spec-list li').length,
    info_cards: prod.d.querySelectorAll('.pd-ic').length,
    review_form: !!prod.d.querySelector('#revForm'),
    bundle: prod.d.querySelectorAll('.bundle-item').length,
    related: prod.d.querySelectorAll('#relGrid .card').length,
    errs: prod.errs.filter((e) => /not defined|is not a function/.test(e)).slice(0, 3)
  };

  const reg = await open('store/register.html');
  out.register = {
    govs: reg.d.querySelectorAll('#regGov option').length,
    city_before: reg.d.querySelectorAll('#regCity option').length
  };
  reg.d.querySelector('#regGov').value = 'القاهرة';
  reg.d.querySelector('#regGov').dispatchEvent(new reg.d.defaultView.Event('change'));
  out.register.city_after_cairo = reg.d.querySelectorAll('#regCity option').length;

  // صفحات الحساب واللوحة والطلب
  for (const [name, file, q] of [
    ['login', 'store/login.html', ''],
    ['forgot', 'store/forgot.html', ''],
    ['reset', 'store/reset.html', ''],
    ['order', 'store/order.html', '?name=x&price=10'],
    ['marketer', 'store/marketer.html', ''],
    ['returns', 'store/returns.html', ''],
    ['terms', 'store/terms.html', ''],
    ['privacy', 'store/privacy.html', ''],
    ['affiliate', 'store/affiliate.html', '']
  ]) {
    const pg = await open(file, q, 1800);
    out[name] = {
      heads: pg.d.querySelectorAll('.page-head').length,
      crumb: (pg.d.querySelector('.crumb') || {}).textContent,
      titles: pg.d.querySelectorAll('.page-title').length,
      h1: pg.d.querySelectorAll('h1').length,
      foot: !!pg.d.querySelector('#siteFoot'),
      doc: pg.d.querySelectorAll('.doc').length,
      errs: pg.errs.filter((e) => /not defined|is not a function/.test(e)).slice(0, 3)
    };
  }

  // صفحة الطلب: اسم المنتج + الصورة + السعر التقريبي + ملاحظات
  const ord = await open('store/order.html', '?name=خلاط&price=350', 1800);
  out.order_form = {
    name: (ord.d.querySelector('#oProdNameInput') || {}).value,
    price: (ord.d.querySelector('#oMarketPrice') || {}).value,
    has_img: !!ord.d.querySelector('#oImgUrl'),
    has_note: !!ord.d.querySelector('#oFindNote'),
    contact_fields: ord.d.querySelectorAll('#oName,#oPhone,#oGov,#oCity').length,
    contact_slot: !!ord.d.querySelector('#oContact'),
    errs: ord.errs.filter((e) => /not defined|is not a function/.test(e)).slice(0, 3)
  };

  // لوحة الأدمن: تابات + تغيير حالة + سبب الإلغاء
  const sess = JSON.stringify({ user: { email: 'mk@test.com', user_metadata: { full_name: 'مسوق تجريبي' } }, access_token: 'x' });
  const adm2 = await open('store/admin.html', '', 2200, { ds_sb_session: sess });
  out.admin_dash = {
    tabs: adm2.d.querySelectorAll('.adm-tab').length,
    tabs_hidden: !!adm2.d.querySelector('#admTabs').hidden,
    rows: adm2.d.querySelectorAll('#admOrdTable tbody tr[data-id]').length,
    reason_inputs: adm2.d.querySelectorAll('.adm-reason').length,
    cats: adm2.d.querySelectorAll('#prCat option').length,
    requests: adm2.d.querySelectorAll('#admReqList .req-item').length,
    faq_form: !!adm2.d.querySelector('#faqForm'),
    faq_list: adm2.d.querySelectorAll('#faqList .req-item').length,
    faq_tab: !!adm2.d.querySelector('.adm-tab[data-t="faq"]'),
    errs: adm2.errs.filter((e) => /not defined|is not a function/.test(e)).slice(0, 3)
  };

  // لوحة المسوق: سايد بار جانبي مستقل
  const mk = await open('store/marketer.html', '', 2600, { ds_sb_session: sess });
  const calcEls = ['#cOrders', '#cPrice', '#cComm', '#cDeliv'].map((x) => !!mk.d.querySelector(x));
  mk.d.querySelector('#newOrderBtn') && mk.d.querySelector('#newOrderBtn').click();
  await new Promise((r) => setTimeout(r, 300));
  const dlgOpen = mk.d.querySelector('#ordDialog') && !mk.d.querySelector('#ordDialog').hidden;
  out.order_dialog = {
    open: !!dlgOpen,
    govs: mk.d.querySelectorAll('#ofGov option').length,
    sum_rows: mk.d.querySelectorAll('#ofSum .of-sum-row').length,
    has_total: /الإجمالي/.test((mk.d.querySelector('#ofSum') || {}).innerHTML || ''),
    calc_fields: calcEls,
    calc_zero: ((mk.d.querySelector('#cTotal') || {}).textContent || '').indexOf('0') === 0,
    tabs: [...mk.d.querySelectorAll('.ds-tab[data-tab]')].map((b) => b.getAttribute('data-tab'))
  };
  out.marketer_dash = {
    sidebar: mk.d.querySelectorAll('.dash-side').length,
    tabs: mk.d.querySelectorAll('.ds-tab[data-tab]').length,
    panes: mk.d.querySelectorAll('.pane').length,
    has_store_header: !!mk.d.querySelector('header.site'),
    crumb: !!mk.d.querySelector('.page-head'),
    ref_value: (mk.d.querySelector('#refInput') || {}).value,
    kpi: mk.d.querySelectorAll('.kpi').length,
    errs: mk.errs.filter((e) => /not defined|is not a function/.test(e)).slice(0, 4)
  };

  // كتالوج المنتجات في لوحة المسوق: عمولة + تفاصيل + طلب مباشر
  await new Promise((r) => setTimeout(r, 900));
  const catCards = mk.d.querySelectorAll('#catList .mcat');
  const mkOrd = {};
  const ordBtn = mk.d.querySelector('#catList [data-corder]');
  if (ordBtn) {
    ordBtn.click();
    await new Promise((r) => setTimeout(r, 260));
    mkOrd.open = mk.d.querySelector('#ordDialog') && !mk.d.querySelector('#ordDialog').hidden;
    mkOrd.name = (mk.d.querySelector('#ofName') || {}).value || '';
    mkOrd.price = (mk.d.querySelector('#ofPrice') || {}).value || '';
    mkOrd.markup = (mk.d.querySelector('#ofMarkup') || {}).value || '';
    mkOrd.sum = ((mk.d.querySelector('#ofSum') || {}).textContent || '').replace(/\s+/g, ' ').slice(0, 120);
    mkOrd.prod_strip = !!mk.d.querySelector('#ofProd') && !mk.d.querySelector('#ofProd').hidden;
    mkOrd.strip_text = ((mk.d.querySelector('#ofProd') || {}).textContent || '').replace(/\s+/g, ' ').slice(0, 80);
    mkOrd.nav_count = ((mk.d.querySelector('#navCatalog') || {}).textContent || '');
    const closeBtn = mk.d.querySelector('#ordDialog [data-close]');
    if (closeBtn) closeBtn.click();
  }
  const viewBtn = mk.d.querySelector('#catList [data-cview]');
  if (viewBtn) { viewBtn.click(); await new Promise((r) => setTimeout(r, 200)); }
  out.marketer_catalog = {
    cards: catCards.length,
    chips: mk.d.querySelectorAll('#catChips .chip').length,
    first_price: ((mk.d.querySelector('#catList .mcat-money b') || {}).textContent || ''),
    first_comm: ((mk.d.querySelector('#catList .mcat-comm b') || {}).textContent || ''),
    kpi_total: ((mk.d.querySelector('#mcTotal') || {}).textContent || ''),
    kpi_top: ((mk.d.querySelector('#mcTop') || {}).textContent || ''),
    order: mkOrd,
    pv_open: !!(mk.d.querySelector('#prodView') && !mk.d.querySelector('#prodView').hidden),
    pv_rows: mk.d.querySelectorAll('#prodViewBody .ov-row').length,
    pv_has_order: !!mk.d.querySelector('#prodViewBody [data-corder]'),
    errs: mk.errs.filter((e) => /not defined|is not a function/.test(e)).slice(0, 4)
  };

  // المساعد الذكي + كود التتبع + اختيار المنتج + صفحات جوه اللوحة
  await new Promise((r) => setTimeout(r, 600));
  const aiPicks = mk.d.querySelectorAll('#aiPicks .mcat');
  const aiChips = mk.d.querySelectorAll('#aiSugg .ai-chip');
  const aiMsgs = mk.d.querySelectorAll('#aiChat .ai-msg');
  const selOpts = mk.d.querySelectorAll('#ofProdSel option');
  mk.d.querySelector('[data-go="catalog"]') && mk.d.querySelector('[data-go="catalog"]').click();
  await new Promise((r) => setTimeout(r, 150));
  const catalogueOn = !!((mk.d.querySelector('#pane-catalog') || {}).classList || { contains: () => false }).contains('on');
  mk.d.querySelector('.ds-tab[data-tab="ai"]') && mk.d.querySelector('.ds-tab[data-tab="ai"]').click();
  await new Promise((r) => setTimeout(r, 150));
  const aiOn = !!((mk.d.querySelector('#pane-ai') || {}).classList || { contains: () => false }).contains('on');
  out.marketer_ai = {
    pane: !!mk.d.querySelector('#pane-ai'),
    intro_msgs: aiMsgs.length,
    chips: aiChips.length,
    picks: aiPicks.length,
    pick_reason: ((mk.d.querySelector('#aiPicks .ai-reason') || {}).textContent || '').slice(0, 40),
    mic: !!mk.d.querySelector('#aiMic'),
    voice_btn: !!mk.d.querySelector('#aiVoiceToggle'),
    open_on_click: aiOn,
    catalog_from_top: catalogueOn,
    errs: mk.errs.filter((e) => /not defined|is not a function/.test(e)).slice(0, 4)
  };
  out.marketer_track = {
    box: !!mk.d.querySelector('#trackBox'),
    code: ((mk.d.querySelector('#refCodeBig') || {}).textContent || ''),
    short: ((mk.d.querySelector('#refShort') || {}).value || ''),
    copy_btn: !!mk.d.querySelector('#copyShort'),
    card_short: !!mk.d.querySelector('#catList [data-scopy]'),
    short_is_short: /s\.html/.test(((mk.d.querySelector('#refShort') || {}).value || ''))
  };
  out.order_picker = {
    options: selOpts.length,
    has_search: !!mk.d.querySelector('#ofProdSearch'),
    price_hidden: ((mk.d.querySelector('#ofPrice') || {}).type || ''),
    no_price_label: !/سعر القطعة \(جنيه\)/.test(mk.d.body.innerHTML)
  };

  // صفحة اللينك القصير: بتخزّن كود التتبع
  const shortPg = await open('store/s.html', '?p=' + Buffer.from('p#1').toString('base64url') + '&r=AB12CD&pr=345', 400);
  out.short_page = {
    ref_saved: (() => { try { return shortPg.d.defaultView.localStorage.getItem('ds_ref'); } catch (e) { return null; } })(),
    has_box: !!shortPg.d.querySelector('.sl-box'),
    code_path: /short_code=eq/.test(shortPg.d.documentElement.innerHTML)
  };

  // توحيد الرأس في كل الصفحات
  out.consistent = {};
  for (const [name, file] of [['home', 'store/index.html'], ['products', 'store/products.html'], ['category', 'store/category.html'],
    ['product', 'store/product.html'], ['order', 'store/order.html'], ['register', 'store/register.html'],
    ['login', 'store/login.html'], ['forgot', 'store/forgot.html'], ['reset', 'store/reset.html'],
    ['returns', 'store/returns.html'], ['terms', 'store/terms.html'], ['privacy', 'store/privacy.html'], ['affiliate', 'store/affiliate.html']]) {
    const pg = await open(file, name === 'product' ? '?p=' + token : (name === 'order' ? '?name=x&price=10' : ''), 1600);
    const d = pg.d;
    out.consistent[name] = {
      heads: d.querySelectorAll('.page-head').length,
      h1: d.querySelectorAll('h1').length,
      foot: !!d.querySelector('#siteFoot'),
      nav: d.querySelectorAll('#mainNav a').length,
      same_wrap: !!d.querySelector('.wrap')
    };
  }

  console.log(JSON.stringify(out, null, 1));
  const bad = JSON.stringify(out).match(/not defined|is not a function/g);
  process.exit(bad ? 1 : 0);
})();
