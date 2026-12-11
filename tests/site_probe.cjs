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

/* بيشغّل التحدي كامل (بيحمّل /aes.js) ويطلّع الكوكيز الحقيقية */
async function solve(html, url) {
  const { CookieJar } = require('jsdom');
  const jar = new CookieJar();
  const vc = new VirtualConsole(); // بيمسك تحذيرات التنقل
  const dom = new JSDOM(html, {
    url,
    runScripts: 'dangerously',
    resources: 'usable',
    cookieJar: jar,
    virtualConsole: vc
  });
  await new Promise((r) => setTimeout(r, 6000));
  const list = jar.getCookieStringSync(url) || '';
  dom.window.close();
  return list;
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
    out.cache_control = second.headers.get('cache-control') || '';
    out.content_type = second.headers.get('content-type') || '';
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
  out.snippet = t.replace(/\s+/g, ' ').slice(0, 300);
  out.md5 = require('crypto').createHash('md5').update(t).digest('hex');
  out.bytes2 = Buffer.byteLength(t);
  out.has_theme = /theme\.css/.test(t);
  out.has_sections = /homeSections/.test(t);
  out.h1 = (t.match(/<h1[^>]*>([\s\S]{0,120}?)<\/h1>/i) || [])[1] || null;
  return out;
}

(async () => {
  const urls = [
    'https://egytvpro.ct.ws/',
    'https://egytvpro.ct.ws/index.html',
    'https://www.egytvpro.ct.ws/',
    'https://egytvpro.ct.ws/?v=1'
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
