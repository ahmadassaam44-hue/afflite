/* فحص الموقع الحقيقي: بيعدّي حماية InfinityFree (aes.js) ويقرا المحتوى الفعلي */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125 Safari/537.36';

async function raw(url, cookie) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, ...(cookie ? { Cookie: cookie } : {}) },
    redirect: 'follow'
  });
  const text = await res.text();
  return { status: res.status, text, headers: res.headers };
}

/* بيشغّل نص التحدي عشان يطلّع الكوكي */
async function solve(html, url) {
  const cookies = {};
  const dom = new JSDOM(html, { url, runScripts: 'dangerously' });
  const w = dom.window;
  Object.defineProperty(w.document, 'cookie', {
    get() { return Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '); },
    set(v) {
      const [pair] = String(v).split(';');
      const i = pair.indexOf('=');
      if (i > 0) cookies[pair.slice(0, i).trim()] = pair.slice(i + 1).trim();
    }
  });
  try { w.location.reload = () => {}; } catch (e) {}
  await new Promise((r) => setTimeout(r, 1500));
  dom.window.close();
  return Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; ');
}

async function probe(url) {
  const out = { url };
  const first = await raw(url);
  out.first_status = first.status;
  out.first_bytes = Buffer.byteLength(first.text);
  if (!/aes\.js|toNumbers/.test(first.text)) {
    out.bypassed = true;
    out.text = first.text;
  } else {
    out.challenge = true;
    const cookie = await solve(first.text, url);
    out.cookie_len = cookie.length;
    const second = await raw(url, cookie);
    out.bypassed = second.status === 200 && !/toNumbers/.test(second.text);
    out.status = second.status;
    out.bytes = Buffer.byteLength(second.text);
    out.text = second.text;
  }
  const t = out.text || '';
  delete out.text;
  out.title = (t.match(/<title[^>]*>([\s\S]{0,120}?)<\/title>/i) || [])[1] || null;
  out.markers = {
    new_home: /منتجات بيتها|بسعر واضح وطلب في دقيقة/.test(t),
    new_link_product: /product\.html\?id=/.test(t),
    old_services: /سوق الخدمات/.test(t),
    old_product_pages: /product-1\.html/.test(t),
    store_link: /href="store\/"/.test(t)
  };
  out.snippet = t.replace(/\s+/g, ' ').slice(0, 400);
  return out;
}

(async () => {
  const urls = [
    'https://egytvpro.ct.ws/',
    'https://egytvpro.ct.ws/index.html',
    'https://egytvpro.ct.ws/product.html?id=test',
    'https://egytvpro.ct.ws/assets/store.js',
    'https://wafirinhalk.ct.ws/',
    'https://wafirinhalk.ct.ws/login.html'
  ];
  const out = { at: new Date().toISOString(), results: [] };
  for (const u of urls) {
    try { out.results.push(await probe(u)); }
    catch (e) { out.results.push({ url: u, error: String(e).slice(0, 200) }); }
  }
  fs.writeFileSync('data/_site_probe2.json', JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1).slice(0, 3000));
  process.exit(0);
})().catch((e) => {
  fs.writeFileSync('data/_site_probe2.json', JSON.stringify({ error: String(e) }));
  console.error(e);
  process.exit(0);
});
