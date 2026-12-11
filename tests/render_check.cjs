/* اختبار عرض صفحات المتجر في jsdom مع الاتصال الحقيقي بـ Supabase */
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');

function inline(file) {
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
    try { return '<script>' + fs.readFileSync('store/' + src, 'utf8') + '</script>'; } catch (e) { return ''; }
  });
  html = html.replace(/<link[^>]*href="https?:[^"]*"[^>]*>/g, '');
  return html;
}

async function open(file, query) {
  const dom = new JSDOM(inline(file), {
    url: 'http://localhost/' + file.replace('store/', '') + (query || ''),
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole: new VirtualConsole()
  });
  dom.window.fetch = (...a) => globalThis.fetch(...a);
  dom.window.AbortController = globalThis.AbortController;
  await new Promise((r) => setTimeout(r, 8000));
  return dom.window.document;
}

(async () => {
  const out = { at: new Date().toISOString() };

  const home = await open('store/index.html');
  const cards = [...home.querySelectorAll('#homeGrid .card')];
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
    empty: (home.querySelector('#homeGrid .empty') || {}).textContent || null,
    leaks: (home.body.textContent.match(/صفقة|شوب مارت|أنجزني|فين-دور|تايم هاند/g) || []).slice(0, 5)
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

  const lg = await open('store/login.html');
  out.login = {
    tabs: [...lg.querySelectorAll('.tabs2 button')].map((b) => b.textContent.trim()),
    reset_form: !!lg.querySelector('#formReset'),
    mail: !!lg.querySelector('#inMail')
  };

  const rg = await open('store/register.html');
  out.register = {
    fields: [...rg.querySelectorAll('#regForm input')].map((i) => i.id).filter(Boolean),
    btn: !!rg.querySelector('#regBtn')
  };

  const mk = await open('store/marketer.html', '');
  out.marketer = {
    tabs: [...mk.querySelectorAll('#dashTabs .tab')].map((b) => b.textContent.trim()),
    side: !!mk.querySelector('.dash-side'),
    panes: mk.querySelectorAll('.tabpane').length
  };

  fs.writeFileSync('data/_render_check.json', JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1).slice(0, 2500));
  process.exit(0);
})().catch((e) => {
  console.error('FAIL', e);
  fs.writeFileSync('data/_render_check.json', JSON.stringify({ error: String(e), at: new Date().toISOString() }, null, 1));
  process.exit(0);
});
