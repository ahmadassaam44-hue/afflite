/* Service Worker — لانج: كاش للصفحات العامة والأصول فقط، ممنوع صفحات الحساب والأدمن والمسوق. */
var V = 'lang-v20261216c';
var SHELL = [
  './index.html', './products.html', './product.html', './category.html', './shop.html',
  './affiliate.html', './how.html', './privacy.html', './terms.html', './returns.html',
  './assets/style.css', './assets/theme.css', './assets/store.css', './404.html', './assets/chrome.css?v=20261215g',
  './assets/sb.js', './assets/store.js?v=20261215g', './assets/lang-logo-purple.png?v=20261215f', './assets/lang-logo-purple-footer.png?v=20261215g', './manifest.webmanifest'
];
var PRIVATE = /(admin|marketer|account|cart|order|order-view|login|register|forgot|reset|cash|l|s)\.html$/;
self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(V).then(function (c) { return c.addAll(SHELL).catch(function () {}); }));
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
  if (PRIVATE.test(url.pathname)) return; /* شبكة فقط، من غير كاش */
  if (/\.(png|jpe?g|webp|svg|gif|ico)$/i.test(url.pathname)) {
    e.respondWith(caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (r) {
        var cp = r.clone();
        caches.open(V).then(function (c) { c.put(req, cp); });
        return r;
      }).catch(function () { return hit; });
    }));
    return;
  }
  e.respondWith(fetch(req).then(function (r) {
    if (r && r.ok) { var cp = r.clone(); caches.open(V).then(function (c) { c.put(req, cp); }); }
    return r;
  }).catch(function () {
    return caches.match(req).then(function (hit) { return hit || caches.match('./index.html'); });
  }));
});
