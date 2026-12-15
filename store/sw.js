/* Service Worker — لانج
   استراتيجية: network-first لكل حاجة (عشان التحديثات تظهر فورًا)، وكاش للطوارئ + صور/أيقونات من الكاش. */
var V = 'ds-v105';
var SHELL = [
  './account.html', './admin.html', './affiliate.html', './cart.html', './cash.html',
  './category.html', './forgot.html', './how.html', './index.html', './l.html', './login.html',
  './marketer.html', './order-view.html', './order.html', './privacy.html', './product.html',
  './products.html', './register.html', './reset.html', './returns.html', './s.html', './shop.html',
  './support.html', './terms.html', './wishlist.html', './assets/theme.css', './assets/chrome.css', './assets/dash.css',
  './assets/sb.js', './assets/store.js', './assets/dash.js',
  './assets/icon-192-245355.png', './assets/icon-512-ae92bf.png', './assets/logo-affiliate-0b89e3.png', './manifest.webmanifest'
];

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

  /* الصور والأيقونات: كاش أولًا */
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

  /* الباقي: نتورك أولًا ثم كاش */
  e.respondWith(fetch(req).then(function (r) {
    if (r && r.ok) { var cp = r.clone(); caches.open(V).then(function (c) { c.put(req, cp); }); }
    return r;
  }).catch(function () {
    return caches.match(req).then(function (hit) { return hit || caches.match('./index.html'); });
  }));
});
/* build: 2026-11-11 i18n corps */
