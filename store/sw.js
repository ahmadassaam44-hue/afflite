/* Service Worker — لانج: شبكة أولًا للصفحات والأصول حتى لا تظهر أسعار/مخزون قديمة.
   الكاش للصور والأصول المرقّمة بالإصدار فقط؛ صفحات الحساب والسلة والطلب والمسوق والهبوط شبكة فقط. */
var V = 'lang-v20261218a';
var SHELL = [
  './index.html', './products.html', './category.html', './affiliate.html', './how.html',
  './privacy.html', './terms.html', './returns.html', './support.html', './404.html',
  './assets/style.css?v=20261218a', './assets/theme.css?v=20261218a',
  './assets/store.css?v=20261218a', './assets/chrome.css?v=20261218a',
  './assets/sb.js?v=20261218a', './assets/store.js?v=20261218a',
  './assets/lang-plus.js?v=20261218a', './assets/i18n.js?v=20261218a',
  './assets/lang-logo-purple-v3.png?v=20261218a', './manifest.webmanifest'
];
var PRIVATE = /(admin|marketer|account|cart|order|order-view|login|register|forgot|reset|cash|wishlist|shop|l|s)\.html$/;
self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(V).then(function (c) {
    return Promise.all(SHELL.map(function (u) { return c.add(u).catch(function () {}); }));
  }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== V; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (PRIVATE.test(url.pathname)) return;
  if (/\.(png|jpe?g|webp|svg|gif|ico)$/i.test(url.pathname)) {
    e.respondWith(caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (r) {
        if (r && r.ok) { var cp = r.clone(); caches.open(V).then(function (c) { c.put(req, cp); }); }
        return r;
      });
    }));
    return;
  }
  e.respondWith(fetch(req).then(function (r) {
    if (r && r.ok && /\.(css|js)$/i.test(url.pathname)) {
      var cp = r.clone(); caches.open(V).then(function (c) { c.put(req, cp); });
    }
    return r;
  }).catch(function () {
    return caches.match(req).then(function (hit) {
      if (hit) return hit;
      if (req.mode === 'navigate') return caches.match('./404.html');
      return new Response('', { status: 504, statusText: 'Offline' });
    });
  }));
});
