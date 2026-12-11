/* فحص قابلية التثبيت بكروم حقيقي (Puppeteer + CDP) — نسخة 2 */
const puppeteer = require('puppeteer');
const fs = require('fs');

const BASE = 'https://egytvpro.ct.ws/';

(async () => {
  const out = { at: new Date().toISOString(), base: BASE };
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  const logs = [];
  page.on('pageerror', (e) => logs.push('pageerror: ' + String(e).slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + String(m.text()).slice(0, 160)); });
  await page.evaluateOnNewDocument(() => {
    window.__bip = 0;
    window.addEventListener('beforeinstallprompt', () => { window.__bip = 1; });
  });

  try {
    await page.goto(BASE, { waitUntil: 'networkidle2', timeout: 90000 });
  } catch (e) { out.goto = 'err:' + String(e).slice(0, 120); }
  await new Promise((r) => setTimeout(r, 6000));

  out.title = await page.title().catch(() => '');
  out.beforeinstallprompt = await page.evaluate(() => window.__bip).catch(() => -1);

  out.sw = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return 'unsupported';
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      const ready = await Promise.race([
        navigator.serviceWorker.ready.then(() => 'ready'),
        new Promise((r) => setTimeout(() => r('timeout'), 6000))
      ]);
      return {
        ready,
        controller: !!navigator.serviceWorker.controller,
        count: regs.length,
        scope: regs.map((r) => r.scope),
        active: regs.map((r) => !!(r.active)),
        script: regs.map((r) => (r.active && (r.active.scriptURL || '')) || '')
      };
    } catch (e) { return 'err:' + e.message; }
  }).catch((e) => 'eval-err:' + e.message);

  out.manifestLink = await page.evaluate(() => {
    const l = document.querySelector('link[rel="manifest"]');
    return l ? l.href : 'none';
  }).catch(() => 'err');

  /* هل الـCSS بيتحمّل فعلاً؟ (الميم تايب الغلط بيمنع الستايل) */
  out.styled = await page.evaluate(() => {
    const sheets = [...document.styleSheets].map((s) => {
      let n = -1;
      try { n = s.cssRules ? s.cssRules.length : -2; } catch (e) { n = -3; }
      return { href: (s.href || 'inline').split('/').pop(), rules: n };
    });
    const h1 = document.querySelector('h1');
    const cs = h1 ? getComputedStyle(h1) : null;
    return {
      sheets,
      blocked: sheets.filter((s) => s.rules === -1 || s.rules === -3 || s.rules === 0).length,
      h1_font: cs ? cs.fontFamily.slice(0, 40) : 'none',
      h1_size: cs ? cs.fontSize : 'none',
      body_bg: getComputedStyle(document.body).backgroundColor
    };
  }).catch((e) => 'err:' + e.message);

  const client = await page.createCDPSession();
  await client.send('Page.enable').catch(() => {});
  try {
    out.installability = await client.send('Page.getInstallabilityErrors');
  } catch (e) { out.installability = 'err:' + String(e.message).slice(0, 120); }
  try {
    const m = await client.send('Page.getAppManifest');
    out.appManifest = { url: m.url, errors: m.errors, hasParsed: !!m.parsed };
  } catch (e) { out.appManifest = 'err:' + String(e.message).slice(0, 120); }

  /* probes: أي امتدادات بتعدّي حماية الاستضافة بدون كوكي (زي ما كروم بيجيب المانيفست) */
  const probes = ['manifest.css', 'manifest.webmanifest', 'assets/theme.css', 'sw.js',
                  'assets/icons/icon-192.png', 'robots.txt'];
  out.probes = {};
  for (const pth of probes) {
    try {
      const r = await fetch(BASE + pth, {
        headers: { 'Accept': 'application/manifest+json,application/json,*/*', 'Sec-Fetch-Dest': 'manifest', 'User-Agent': 'Mozilla/5.0 Chrome/125' }
      });
      const t = await r.text();
      out.probes[pth] = { status: r.status, ctype: r.headers.get('content-type'), len: t.length, head: t.slice(0, 45).replace(/\s+/g, ' ') };
    } catch (e) { out.probes[pth] = 'err:' + String(e).slice(0, 60); }
  }

  /* الضغط على زرار التثبيت: لو البرومبت متاح ميفتحش ورقة الشرح */
  out.click = await page.evaluate(() => {
    const b = document.querySelector('#pwaInstall');
    if (!b) return 'no-button';
    b.click();
    return { sheet_opened: !!document.querySelector('#pwaSheet.on') };
  }).catch((e) => 'err:' + e.message);

  /* نسخة /store/ كمان */
  try {
    const p2 = await browser.newPage();
    await p2.evaluateOnNewDocument(() => {
      window.__bip = 0;
      window.addEventListener('beforeinstallprompt', () => { window.__bip = 1; });
    });
    await p2.goto(BASE + 'store/', { waitUntil: 'networkidle2', timeout: 90000 });
    await new Promise((r) => setTimeout(r, 5000));
    const c2 = await p2.createCDPSession();
    await c2.send('Page.enable').catch(() => {});
    out.store_path = {
      bip: await p2.evaluate(() => window.__bip).catch(() => -1),
      installability: await c2.send('Page.getInstallabilityErrors').catch((e) => 'err'),
      manifest: await p2.evaluate(() => { const l = document.querySelector('link[rel=manifest]'); return l ? l.href : 'none'; })
    };
    await p2.close();
  } catch (e) { out.store_path = 'err:' + String(e).slice(0, 120); }

  out.logs = logs.slice(0, 8);
  fs.writeFileSync('data/_pwa_check.json', JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1).slice(0, 4000));
  await browser.close();
})().catch((e) => {
  fs.writeFileSync('data/_pwa_check.json', JSON.stringify({ error: String(e).slice(0, 300) }));
  console.error(e);
  process.exit(0);
});
