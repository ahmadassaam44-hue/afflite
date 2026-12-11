/* بيحمّل الموقع المنشور فعليًا وينفّذ الـJS كأنه متصفح — نسخة 14 */
const { JSDOM, VirtualConsole, CookieJar, ResourceLoader } = require('jsdom');
const fs = require('fs');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125 Safari/537.36';
const BASE = 'https://egytvpro.ct.ws';

async function raw(url, cookie) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, ...(cookie ? { Cookie: cookie } : {}) }, redirect: 'follow' });
  return { status: res.status, text: await res.text() };
}

async function solve(html, url) {
  const jar = new CookieJar();
  const dom = new JSDOM(html, { url, runScripts: 'dangerously', resources: 'usable', cookieJar: jar, virtualConsole: new VirtualConsole() });
  await new Promise((r) => setTimeout(r, 6000));
  const c = jar.getCookieStringSync(url) || '';
  dom.window.close();
  return c;
}

class CookieLoader extends ResourceLoader {
  constructor(cookie) { super(); this.cookie = cookie; }
  fetch(url, opts) {
    if (/^https:\/\/egytvpro\.ct\.ws|^https:\/\/fonts\./.test(url) === false) return null;
    return fetch(url, { headers: { 'User-Agent': UA, Cookie: this.cookie } })
      .then((r) => r.arrayBuffer())
      .then((b) => Buffer.from(b))
      .catch(() => null);
  }
}

(async () => {
  const out = { at: new Date().toISOString(), base: BASE };
  const first = await raw(BASE + '/');
  out.first_bytes = Buffer.byteLength(first.text);
  out.challenge = /toNumbers/.test(first.text);
  let cookie = '';
  if (out.challenge) {
    cookie = await solve(first.text, BASE + '/');
    out.cookie_len = cookie.length;
  }
  const page = await raw(BASE + '/', cookie);
  out.page_bytes = Buffer.byteLength(page.text);
  out.page_title = (page.text.match(/<title[^>]*>([\s\S]{0,120}?)<\/title>/i) || [])[1] || null;

  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push('jsdomError: ' + String(e.message || e).slice(0, 200)));
  vc.on('error', (...a) => errors.push('console.error: ' + a.map(String).join(' ').slice(0, 200)));

  const dom = new JSDOM(page.text, {
    url: BASE + '/',
    runScripts: 'dangerously',
    resources: new CookieLoader(cookie),
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(w) {
      w.fetch = (...a) => globalThis.fetch(...a);           // زي المتصفح
      w.AbortController = globalThis.AbortController;
      w.Headers = globalThis.Headers;
      w.Request = globalThis.Request;
      w.Response = globalThis.Response;
    }
  });

  await new Promise((r) => setTimeout(r, 14000));
  const d = dom.window.document;
  out.rendered = {
    sections: [...d.querySelectorAll('#homeSections .sec-title h2')].map((h) => h.textContent.trim()),
    cards: d.querySelectorAll('#homeSections .card').length,
    cats: d.querySelectorAll('#homeCats .cat-tile').length,
    empty: (d.querySelector('#homeSections .empty') || {}).textContent || null,
    nav: [...d.querySelectorAll('#mainNav a')].map((a) => a.textContent.trim()),
    hero: (d.querySelector('#heroCount') || {}).textContent,
    shop_icons: d.querySelectorAll('.shop-bar .ic-btn').length,
    cats: d.querySelectorAll('#homeCats .cat-tile').length,
    cta_removed: !/عندك صفحة أو جروب/.test(d.body.innerHTML),
    banner_hidden: (d.querySelector('#sbBanner') || {}).hidden !== false,
    footer_ok: /أسعار واضحة/.test((d.querySelector('#siteFoot') || {}).textContent || ''),
    manifest: !!d.querySelector('link[rel="manifest"]'),
    install_btn: !!d.querySelector('#pwaInstall'),
    cam_btn: d.querySelectorAll('.search .cam-btn').length,
    login_btns: d.querySelectorAll('#navActions a[href="login.html"],#navActions a[href="register.html"]').length,
    firstHref: (d.querySelector('#homeSections a.card-img') || {}).getAttribute
      ? d.querySelector('#homeSections a.card-img').getAttribute('href') : null
  };
  out.errors = errors.slice(0, 8);
  out.scripts_loaded = [...d.querySelectorAll('script[src]')].map((s) => s.getAttribute('src'));

  // صفحة منتج حقيقية
  try {
    const href = (out.rendered && out.rendered.firstHref) || null;
    if (href) {
      const path = '/' + href;
      const pg = await raw(BASE + path, cookie);
      const dom3 = new JSDOM(pg.text, {
        url: BASE + path, runScripts: 'dangerously', resources: new CookieLoader(cookie),
        pretendToBeVisual: true, virtualConsole: new VirtualConsole(),
        beforeParse(w) { w.fetch = (...a) => globalThis.fetch(...a); w.AbortController = globalThis.AbortController; }
      });
      await new Promise((r) => setTimeout(r, 11000));
      const dd = dom3.window.document;
      out.product_page = {
        title: (dd.querySelector('.pd-title') || {}).textContent,
        reviews: dd.querySelectorAll('.rev-item').length,
        has_review_form: !!dd.querySelector('#revForm'),
        bundle_items: dd.querySelectorAll('.bundle-item').length,
        info_cards: dd.querySelectorAll('.pd-ic').length,
        buy: !!dd.querySelector('#pdOrder'),
        add_to_cart: !!dd.querySelector('#pdCart'),
        wish_btn: !!dd.querySelector('#pdWish'),
        supplier_price_removed: !/السعر المسجّل عند المورد/.test(pg.text)
      };
      dom3.window.close();
    }
  } catch (e) { out.product_page = { error: String(e).slice(0, 140) }; }

  // صفحة الأقسام + قسم واحد
  for (const path of ['/category.html', '/category.html?c=home']) {
    try {
      const pg = await raw(BASE + path, cookie);
      const dom2 = new JSDOM(pg.text, {
        url: BASE + path, runScripts: 'dangerously', resources: new CookieLoader(cookie),
        pretendToBeVisual: true, virtualConsole: new VirtualConsole(),
        beforeParse(w) { w.fetch = (...a) => globalThis.fetch(...a); w.AbortController = globalThis.AbortController; }
      });
      await new Promise((r) => setTimeout(r, 9000));
      const dd = dom2.window.document;
      out[path] = {
        tiles_hidden: !!(dd.querySelector('#allCats') || {}).hidden,
        other_cat: /منتجات متنوعة/.test(dd.body.innerHTML),
        title: (dd.querySelector('#catTitle') || {}).textContent,
        count: (dd.querySelector('#catCount') || {}).textContent,
        tiles: dd.querySelectorAll('#allCats .cat-tile').length,
        cards: dd.querySelectorAll('#catGrid .card').length
      };
      dom2.window.close();
    } catch (e) { out[path] = { error: String(e).slice(0, 120) }; }
  }
  // صفحة التسجيل: محافظات ومدن + واتساب اختياري
  try {
    const pg = await raw(BASE + '/register.html', cookie);
    const dom4 = new JSDOM(pg.text, {
      url: BASE + '/register.html', runScripts: 'dangerously', resources: new CookieLoader(cookie),
      pretendToBeVisual: true, virtualConsole: new VirtualConsole(),
      beforeParse(w) { w.fetch = (...a) => globalThis.fetch(...a); w.AbortController = globalThis.AbortController; }
    });
    await new Promise((r) => setTimeout(r, 8000));
    const dd = dom4.window.document;
    const gov = dd.querySelector('#regGov'), city = dd.querySelector('#regCity');
    const reg = { govs: gov ? gov.options.length : 0, city_before: city ? city.options.length : 0, has_wa: !!dd.querySelector('#regWa') };
    if (gov) {
      gov.value = 'القاهرة';
      gov.dispatchEvent(new dom4.window.Event('change'));
      await new Promise((r) => setTimeout(r, 300));
      reg.city_after_cairo = city ? city.options.length : 0;
    }
    out.register_page = reg;
    dom4.window.close();
  } catch (e) { out.register_page = { error: String(e).slice(0, 140) }; }

  // توحيد الشكل: نفس رأس الصفحة في كل صفحة
  out.pages = {};
  for (const path of ['/products.html', '/order.html', '/login.html', '/forgot.html', '/reset.html',
    '/returns.html', '/terms.html', '/privacy.html', '/affiliate.html', '/cart.html', '/wishlist.html']) {
    try {
      const pg = await raw(BASE + path, cookie);
      const dom5 = new JSDOM(pg.text, {
        url: BASE + path, runScripts: 'dangerously', resources: new CookieLoader(cookie),
        pretendToBeVisual: true, virtualConsole: new VirtualConsole(),
        beforeParse(w) { w.fetch = (...a) => globalThis.fetch(...a); w.AbortController = globalThis.AbortController; }
      });
      await new Promise((r) => setTimeout(r, 6000));
      const dd = dom5.window.document;
      out.pages[path] = {
        head: dd.querySelectorAll('.page-head').length,
        crumb: (dd.querySelector('.crumb') || {}).textContent,
        title: (dd.querySelector('.page-title') || {}).textContent,
        h1: dd.querySelectorAll('h1').length,
        foot: !!dd.querySelector('#siteFoot'),
        nav: dd.querySelectorAll('#mainNav a').length,
        doc: dd.querySelectorAll('.doc').length,
        links: [...dd.querySelectorAll('.doc a, .docnav a')].length
      };
      dom5.window.close();
    } catch (e) { out.pages[path] = { error: String(e).slice(0, 120) }; }
  }

  // لوحة المسوّق المستقلة (سايد بار)
  try {
    const pg = await raw(BASE + '/marketer.html', cookie);
    const domM = new JSDOM(pg.text, {
      url: BASE + '/marketer.html', runScripts: 'dangerously', resources: new CookieLoader(cookie),
      pretendToBeVisual: true, virtualConsole: new VirtualConsole(),
      beforeParse(w) { w.fetch = (...a) => globalThis.fetch(...a); w.AbortController = globalThis.AbortController; }
    });
    await new Promise((r) => setTimeout(r, 5000));
    const dd = domM.window.document;
    out.marketer_dash = {
      sidebar: dd.querySelectorAll('.dash-side').length,
      tabs: [...dd.querySelectorAll('.ds-tab[data-tab]')].map((b) => b.getAttribute('data-title')),
      top_icons: dd.querySelectorAll('.dash-top .ic-btn').length,
      reports_merged: !!dd.querySelector('#repKpis'),
      newprods_removed: !dd.querySelector('#newProds'),
      no_link_tab: !dd.querySelector('.ds-tab[data-tab="link"]'),
      no_notifs_tab: !dd.querySelector('.ds-tab[data-tab="notifs"]'),
      requests_tab: !!dd.querySelector('.ds-tab[data-tab="requests"]'),
      quick_buttons: !!dd.querySelector('#newOrderBtn') && !!dd.querySelector('#reqProductBtn'),
      team_pane: !!dd.querySelector('#pane-team'),
      panes: dd.querySelectorAll('.pane').length,
      has_store_header: !!dd.querySelector('header.site'),
      css_loaded: [...dd.querySelectorAll('link[rel=stylesheet]')].map((l) => l.getAttribute('href')).some((h) => /dash\.css/.test(h || '')),
      catalog_pane: !!dd.querySelector('#pane-catalog'),
      catalog_ui: !!dd.querySelector('#catList') && !!dd.querySelector('#catSort') && !!dd.querySelector('#catChips') && !!dd.querySelector('#catMore'),
      catalog_cards: dd.querySelectorAll('#catList .mcat').length,
      catalog_kpis: dd.querySelectorAll('#pane-catalog .kpi').length,
      pv_modal: !!dd.querySelector('#prodView') && !!dd.querySelector('#prodViewBody'),
      catalog_btn_copy: !!dd.querySelector('#catList [data-copy]'),
      ai_pane: !!dd.querySelector('#pane-ai'),
      ai_chat: !!dd.querySelector('#aiChat') && !!dd.querySelector('#aiMic') && !!dd.querySelector('#aiVoiceToggle'),
      ai_picks_box: !!dd.querySelector('#aiPicks'),
      track_box: !!dd.querySelector('#trackBox') && !!dd.querySelector('#refShort'),
      order_picker: !!dd.querySelector('#ofProdSel') && !!dd.querySelector('#ofProdSearch'),
      price_is_hidden: ((dd.querySelector('#ofPrice') || {}).type || '') === 'hidden',
      info_sheet: !!dd.querySelector('#infoSheet') && !!dd.querySelector('#infoBody'),
      top_products_internal: !!dd.querySelector('[data-go="catalog"]') && !dd.querySelector('.dash-top a[href="products.html"]'),
      faq_policy_buttons: dd.querySelectorAll('[data-info]').length,
      short_copy_btn: !!dd.querySelector('#copyShort'),
      prod_strip: !!dd.querySelector('#ofProd'),
      nav_count: !!dd.querySelector('#navCatalog'),
      tab_label: ((dd.querySelector('.ds-tab[data-tab="catalog"] span:last-child') || {}).textContent || ''),
      mkcss_styled: dd.defaultView.getComputedStyle(dd.querySelector('#catList') || dd.body).display
    };
    domM.window.close();
  } catch (e) { out.marketer_dash = { error: String(e).slice(0, 140) }; }

  // اللينك القصير: الصفحة موجودة وبتقرأ الكود
  try {
    const sp = await raw(BASE + '/s.html?r=TEST01', cookie);
    out.short_page = {
      status: sp.status,
      len: sp.text.length,
      has_logic: /short_code=eq/.test(sp.text),
      has_ref: /ds_ref/.test(sp.text),
      is_html: /<html/i.test(sp.text)
    };
  } catch (e) { out.short_page = { error: String(e).slice(0, 120) }; }

  // صفحة الطلب: اسم + صورة + سعر تقريبي + ملاحظات
  try {
    const pg = await raw(BASE + '/order.html?name=%D8%AE%D9%84%D8%A7%D8%B7&price=350', cookie);
    const dom6 = new JSDOM(pg.text, {
      url: BASE + '/order.html', runScripts: 'dangerously', resources: new CookieLoader(cookie),
      pretendToBeVisual: true, virtualConsole: new VirtualConsole(),
      beforeParse(w) { w.fetch = (...a) => globalThis.fetch(...a); w.AbortController = globalThis.AbortController; }
    });
    await new Promise((r) => setTimeout(r, 6000));
    const dd = dom6.window.document;
    out.order_form = {
      name: (dd.querySelector('#oProdNameInput') || {}).value,
      price: (dd.querySelector('#oMarketPrice') || {}).value,
      image_field: !!dd.querySelector('#oImgUrl'),
      markup_field: !!dd.querySelector('#oMarkup'),
      contact_fields: dd.querySelectorAll('#oName,#oPhone,#oGov,#oCity').length,
      no_price_hint: !/مش لازم تعرف السعر/.test(pg.text),
      no_form_note: !/بالضغط على «تأكيد الطلب» بيتم/.test(pg.text),
      note_field: !!dd.querySelector('#oFindNote'),
      govs: dd.querySelectorAll('#oGov option').length,
      crumb: (dd.querySelector('.crumb') || {}).textContent,
      title: (dd.querySelector('.page-title') || {}).textContent
    };
    dom6.window.close();
  } catch (e) { out.order_form = { error: String(e).slice(0, 140) }; }

  /* ملفات التثبيت (PWA) بعد تخطي حماية الاستضافة بالكوكي اللي اتحل */
  try {
    const rows = { cookie_ok: !!cookie };
    const test = async (rel, headers) => {
      const r = await fetch(BASE + '/' + rel, { headers: Object.assign({ 'User-Agent': UA, Cookie: cookie }, headers || {}) });
      const buf = Buffer.from(await r.arrayBuffer());
      return { status: r.status, ctype: r.headers.get('content-type'), bytes: buf.length, body: buf };
    };
    const mf = await test('manifest.webmanifest');
    let mj = null; try { mj = JSON.parse(mf.body.toString('utf8')); } catch (e) {}
    rows.manifest = { status: mf.status, ctype: mf.ctype, bytes: mf.bytes,
      name: mj && mj.name, icons: mj ? (mj.icons || []).length : 0, display: mj && mj.display,
      start_url: mj && mj.start_url, scope: mj && mj.scope, id: mj && mj.id };
    const sw = await test('sw.js');
    rows.sw = { status: sw.status, ctype: sw.ctype, bytes: sw.bytes,
      is_js: /addEventListener\('install'/.test(sw.body.toString('utf8')) };
    const js = await fetch(BASE + '/assets/store.js', { headers: { 'User-Agent': UA, Cookie: cookie } });
    const jst = await js.text();
    rows.store_js = {
      status: js.status,
      ctype: js.headers.get('content-type'),
      early_prompt: /window\.addEventListener\('beforeinstallprompt'/.test(jst),
      direct_prompt: /function doInstall/.test(jst),
      sw_register: /serviceWorker\.register\('sw\.js'\)/.test(jst)
    };
    const ico = await test('assets/icons/icon-192.png');
    rows.icon192 = { status: ico.status, ctype: ico.ctype, png: ico.body.slice(1, 4).toString() === 'PNG' };
    const ico512 = await test('assets/icons/icon-512.png');
    rows.icon512 = { status: ico512.status, ctype: ico512.ctype, bytes: ico512.bytes };
    out.pwa_files = rows;
  } catch (e) { out.pwa_files = { error: String(e).slice(0, 160) }; }

  fs.writeFileSync('data/_live_render.json', JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1).slice(0, 2500));
  process.exit(0);
})().catch((e) => {
  fs.writeFileSync('data/_live_render.json', JSON.stringify({ error: String(e) }));
  console.error(e);
  process.exit(0);
});
