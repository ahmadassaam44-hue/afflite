/* اختبار عرض صفحات المتجر في jsdom مع الاتصال الحقيقي بـ Supabase */
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');

function inline(file) {
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
    try { return '<script>' + fs.readFileSync('store/' + src.split('?')[0], 'utf8') + '</script>'; } catch (e) { return ''; }
  });
  html = html.replace(/<link[^>]*href="https?:[^"]*"[^>]*>/g, '');
  return html;
}

async function open(file, query) {
  const errs = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errs.push(String(e.message || e).slice(0, 160)));
  vc.on('error', (m) => errs.push(String(m).slice(0, 160)));
  const dom = new JSDOM(inline(file), {
    url: 'http://localhost/' + file.replace('store/', '') + (query || ''),
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole: vc
  });
  dom.window.__errs = errs;
  dom.window.fetch = (...a) => globalThis.fetch(...a);
  dom.window.AbortController = globalThis.AbortController;
  await new Promise((r) => setTimeout(r, 8000));
  const d = dom.window.document;
  d.__consoleErrors = errs;
  return d;
}

(async () => {
  const out = { at: new Date().toISOString() };

  const home = await open('store/index.html');
  const cards = [...home.querySelectorAll('#homeSections .card')];
  const firstA = cards[0] ? cards[0].querySelector('a.card-img') : null;
  out.home = {
    hero: (home.querySelector('#heroCount') || {}).textContent,
    count_line: (home.querySelector('#homeCount') || {}).textContent,
    cards: cards.length,
    first: cards[0] ? {
      name: (cards[0].querySelector('.card-name') || {}).textContent,
      price: (cards[0].querySelector('.price') || {}).textContent,
      img: !!cards[0].querySelector('.card-img img'),
      href: firstA ? firstA.getAttribute('href') : null
    } : null,
    empty: (home.querySelector('#homeSections .empty') || {}).textContent || null,
    sections: [...home.querySelectorAll('#homeSections .sec-title h2')].map((h) => h.textContent.trim()),
    per_section: [...home.querySelectorAll('#homeSections .grid')].map((g) => g.querySelectorAll('.card').length),
    cats: [...home.querySelectorAll('#homeCats .cat-tile b')].map((b) => b.textContent.trim()),
    topbar_links: [...home.querySelectorAll('.topbar .tb-links a')].map((a) => a.textContent.trim()),
    leaks: (home.body.textContent.match(/صفقة|شوب مارت|أنجزني|فين-دور|تايم هاند/g) || []).slice(0, 5),
    nav: [...home.querySelectorAll('#mainNav a')].map((a) => a.textContent.trim()),
    hero_cta: [...home.querySelectorAll('.hero-cta a')].map((a) => a.textContent.trim()),
    banned: (home.body.textContent.match(/وفر وقت فلوس الشحن|تصفح المنتجات|سعر مثبّت على لينك المسوّق/g) || []).slice(0, 5),
    errors: home.__consoleErrors || [],
    wish_buttons: home.querySelectorAll('.card-actions .btn-wish').length,
    card_order_dialog: [...home.querySelectorAll('.card-actions .btn-add')].slice(0, 1).map((a) => a.getAttribute('href')),
    bot: !!(home.querySelector('#botFab') && home.querySelector('#shopBot')),
    footer_cols: home.querySelectorAll('#siteFoot .foot-col').length,
    wa_fab: !!home.querySelector('#waFab'),
    brand_title: home.title,
    top_links: [...home.querySelectorAll('.topbar .tb-links a')].map((a) => a.textContent.trim())
  };

  if (out.home.first && out.home.first.href) {
    const q = '?' + out.home.first.href.split('?')[1];
    const d = await open('store/product.html', q);
    const orderBtn = d.querySelector('#pdOrder');
    out.product = {
      title: (d.querySelector('.pd-title') || {}).textContent,
      price: (d.querySelector('.pd-price') || {}).textContent,
      thumbs: d.querySelectorAll('.thumbs img').length,
      main_img: ((d.querySelector('#pdMain') || {}).getAttribute ? d.querySelector('#pdMain').getAttribute('src') : '') || '',
      specs: d.querySelectorAll('.spec-list li').length,
      order_href: orderBtn ? (orderBtn.getAttribute('href') || '') : null,
      related: d.querySelectorAll('#relGrid .card').length,
      qty_stepper: !!(d.querySelector('#pdMinus') && d.querySelector('#pdPlus')),
      empty: (d.querySelector('#productDetail .empty') || {}).textContent || null,
      reviews_box: !!d.querySelector('#pdReviews'),
      review_form: !!d.querySelector('#revForm'),
      bundle: !!d.querySelector('#pdBundle .bundle-items'),
      media_box: !!d.querySelector('#pdMedia'),
      order_is_button: orderBtn ? orderBtn.tagName : null,
      cust_dialog: !!d.querySelector('#custOrd'),
      cust_fields: ['coName', 'coPhone', 'coGov', 'coCity', 'coQty', 'coAddr', 'coNote', 'coSum', 'coSave'].filter((id) => !d.querySelector('#' + id)),
      bundle_title: (d.querySelector('#pdBundle .sec-title h2') || {}).textContent || null,
      pin_text: (d.body.textContent.match(/سعر مثبّت على لينك المسوّق/g) || []).length,
      info_cards: d.querySelectorAll('.pd-info-cards').length,
      bundle_btn: (d.querySelector('#pdBundle [data-bundle-order]') || {}).tagName || null,
      bundle_order_anchor: d.querySelectorAll('#pdBundle a[href*="order.html"]').length,
      errors: d.__consoleErrors || [],
      leaks: (d.body.textContent.match(/صفقة|شوب مارت|أنجزني|فين-دور|تايم هاند/g) || []).slice(0, 5)
    };
  }

  if (out.product && out.product.main_img) {
    try {
      const r = await fetch(out.product.main_img, { method: 'GET', headers: { 'User-Agent': 'Mozilla/5.0' } });
      out.product.img_status = r.status;
      out.product.img_host = new URL(out.product.main_img).host;
    } catch (e) { out.product.img_status = 'ERR ' + String(e).slice(0, 60); }
  }

  // صفحة الطلب: صورة واسم المنتج
  if (out.home.first && out.home.first.href) {
    const token = out.home.first.href.split('p=')[1];
    const od = await open('store/order.html', '?prod=' + token + '&name=x&price=1');
    out.order = {
      name: (od.querySelector('#oProdName') || {}).textContent,
      price: (od.querySelector('#oProdPrice') || {}).textContent,
      img: !!((od.querySelector('#oProdImg') || {}).src || '').length,
      readonly: od.querySelector('#oService') ? od.querySelector('#oService').hasAttribute('readonly') : null,
      value: (od.querySelector('#oService') || {}).value
    };
  }

  const lg = await open('store/login.html');
  out.login = {
    mail: !!lg.querySelector('#inMail'),
    forgot_link: !!lg.querySelector('a[href="forgot.html"]'),
    register_link: !!lg.querySelector('a[href="register.html"]'),
    tabs: lg.querySelectorAll('.tabs2').length
  };
  const fg = await open('store/forgot.html');
  out.forgot = { mail: !!fg.querySelector('#fgMail'), btn: !!fg.querySelector('#fgBtn') };
  const rs = await open('store/reset.html', '?e=' + Buffer.from('test@mail.com').toString('base64url'));
  out.reset = {
    code: !!rs.querySelector('#rsCode'),
    pass: !!rs.querySelector('#rsPass'),
    who: (rs.querySelector('#rsWho') || {}).textContent
  };

  const rg = await open('store/register.html');
  out.register = {
    fields: [...rg.querySelectorAll('#regForm input')].map((i) => i.id).filter(Boolean),
    gov_options: rg.querySelectorAll('#regGov option').length,
    city_options: rg.querySelectorAll('#regCity option').length,
    btn: !!rg.querySelector('#regBtn')
  };

  const mk = await open('store/marketer.html', '');
  out.marketer = {
    tabs: [...mk.querySelectorAll('#dashTabs .tab')].map((b) => b.textContent.trim()),
    side: !!mk.querySelector('.dash-side'),
    panes: mk.querySelectorAll('.tabpane').length,
    wallet: ['payForm', 'payoutRows', 'commRows', 'wAvailable'].map((id) => !!mk.querySelector('#' + id)),
    pm_form: !!mk.querySelector('#pmForm'),
    dash_foot: (mk.querySelector('.dash-foot') || {}).textContent,
    pay_methods: mk.querySelectorAll('#payMethod option').length,
    admin_link: mk.querySelectorAll('a[href="admin.html"]').length,
    overview_kpis: mk.querySelectorAll('#kpis .kpi').length,
    reports_has: ['kOrders', 'kSales', 'kPending', 'kEarned'].map((id) => !!mk.querySelector('#' + id)),
    catalog_kpis: mk.querySelectorAll('#pane-catalog > .kpi-grid .kpi').length,
    catalog_h3: !!mk.querySelector('#pane-catalog h3'),
    voice_label: (mk.querySelector('#aiVoiceToggle') || {}).textContent,
    support_tab: !!mk.querySelector('#supportTab'),
    gate_or_side: mk.querySelector('#dashSide') ? (mk.querySelector('#dashSide').hidden ? 'gate' : 'side') : 'none',
    guide: !!mk.querySelector('#pane-guide'),
    videos: mk.querySelectorAll('#pane-guide .vid-card').length,
    cash_mode: !!mk.querySelector('#ofCashMode'),
    bonus_table: !!mk.querySelector('#bonusTable'),
    errors: mk.__consoleErrors || []
  };

  const sp = await open('store/support.html', '');
  out.support = {
    title: (sp.querySelector('.page-title') || {}).textContent,
    cards: sp.querySelectorAll('.sup-card').length,
    faq: sp.querySelectorAll('.faq details').length,
    wa_btn: !!sp.querySelector('#supWa'),
    mail_btn: !!sp.querySelector('#supMail'),
    fab: !!sp.querySelector('#waFab'),
    footer_support_link: !!sp.querySelector('a[href="support.html"]'),
    errors: sp.__consoleErrors || []
  };

  const ad = await open('store/admin.html', '');
  out.admin = {
    tabs: [...ad.querySelectorAll('.adm-tab')].map((b) => b.textContent.trim()),
    panes: [...ad.querySelectorAll('.adm-pane')].map((p) => p.id),
    manage: !!ad.querySelector('#mgTable'),
    payouts: !!ad.querySelector('#admPayList'),
    cats: !!ad.querySelector('#ctTable'),
    pdf: !!ad.querySelector('a[href="files/hosting-compare-2026-11.pdf"]'),
    site_fields: ['stName', 'stWa', 'stMail', 'stPhone'].filter((id) => !ad.querySelector('#' + id)),
    shell: !!ad.querySelector('.adm-shell') && !!ad.querySelector('.adm-side'),
    side_tabs: ad.querySelectorAll('.adm-side .adm-tab').length,
    errors: ad.__consoleErrors || []
  };

  fs.writeFileSync('data/_render_check.json', JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1).slice(0, 2500));
  process.exit(0);
})().catch((e) => {
  console.error('FAIL', e);
  fs.writeFileSync('data/_render_check.json', JSON.stringify({ error: String(e), at: new Date().toISOString() }, null, 1));
  process.exit(0);
});
