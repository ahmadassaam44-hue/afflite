/* ============================================================================
   pixels.js — بيكسل الإعلانات لمتجر المسوّق وصفحات الهبوط
   جوجل (GA4 / Google Ads) + ميتا (Facebook) + تيكتوك (TikTok)
   الاستخدام:
     DSPixels.fire({ google:'G-XXXX', meta:'123456', tiktok:'CXXXX' })
     DSPixels.purchase({ value: 950, id:'DS-12', items: 2 })
   ========================================================================== */
(function () {
  'use strict';
  var fired = '';
  var pageViewed = {};   /* PageView مرة واحدة لكل بيكسل+صفحة */
  var purchased = {};    /* Purchase مرة واحدة لكل رقم طلب */
  function clean(v, max) {
    var s = String(v == null ? '' : v).trim();
    return s.slice(0, max || 80);
  }
  function isGoogle(id) { return /^(AW|G|UA|GT)-[A-Za-z0-9_\-]+$/.test(id); }
  function isMeta(id) { return /^\d{6,20}$/.test(id); }
  function isTikTok(id) { return /^[A-Za-z0-9]{8,30}$/.test(id); }

  function addScript(src, id, async) {
    if (id && document.getElementById(id)) return null;
    var s = document.createElement('script');
    s.async = async !== false;
    if (id) s.id = id;
    s.src = src;
    (document.head || document.documentElement).appendChild(s);
    return s;
  }

  function google(id) {
    if (!isGoogle(id)) return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    if (!pageViewed['g:' + id + ':' + location.pathname]) {
      pageViewed['g:' + id + ':' + location.pathname] = 1;
      window.gtag('js', new Date());
      window.gtag('config', id);
    }
    addScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id), 'pxGtag', true);
  }

  function meta(id) {
    if (!isMeta(id)) return;
    if (!window.fbq) {
      var n = window.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!window._fbq) window._fbq = n;
      n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
      addScript('https://connect.facebook.net/en_US/fbevents.js', 'pxFb', true);
    }
    if (!pageViewed['m:' + id]) { window.fbq('init', id); pageViewed['m:' + id] = 1; }
    var pvKey = 'm:' + id + ':' + location.pathname;
    if (!pageViewed[pvKey]) { pageViewed[pvKey] = 1; window.fbq('track', 'PageView'); }
  }

  function tiktok(id) {
    if (!isTikTok(id)) return;
    if (!window.ttq) {
      var t = window.ttq = window.ttq || [];
      t.methods = ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group', 'enableCookie', 'disableCookie'];
      t.setAndDefer = function (obj, method) {
        obj[method] = function () { obj.push([method].concat(Array.prototype.slice.call(arguments, 0))); };
      };
      for (var i = 0; i < t.methods.length; i++) t.setAndDefer(t, t.methods[i]);
      t.load = function (pid) {
        if (!window.ttq._i) window.ttq._i = {};
        if (window.ttq._i[pid]) return;
        var s = addScript('https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=' + encodeURIComponent(pid) + '&lib=ttq', 'pxTiktok', true);
        if (s) s.onload = function () {
          window.ttq._i = window.ttq._i || {}; window.ttq._i[pid] = window.ttq;
          window.ttq._t = window.ttq._t || {}; window.ttq._t[pid] = Date.now();
          window.ttq.instance = pid;
          window.ttq.load = pid;
          /* PageView مرة واحدة بس — لا هنا ولا بعد التحميل مرتين */
          var k = 't:' + pid + ':' + location.pathname;
          if (!pageViewed[k]) { pageViewed[k] = 1; window.ttq.page(); }
        };
      };
      t.load = t.load.bind(t);
      if (!window.ttq._i) window.ttq._i = {};
    }
    window.ttq.load(id);
    /* لو المكتبة محمّلة أصلًا، page() هنا مرة واحدة؛ ولو لسه بتحمّل، onload هي اللي تبعت */
    if (window.ttq._i && window.ttq._i[id]) {
      var k2 = 't:' + id + ':' + location.pathname;
      if (!pageViewed[k2]) { pageViewed[k2] = 1; window.ttq.page(); }
    }
  }

  function fire(px) {
    px = px || {};
    var g = clean(px.google), m = clean(px.meta), t = clean(px.tiktok);
    var sig = g + '|' + m + '|' + t;
    if (!sig.replace(/\|/g, '') || sig === fired) return;
    fired = sig;
    try { if (g) google(g); } catch (e) {}
    try { if (m) meta(m); } catch (e) {}
    try { if (t) tiktok(t); } catch (e) {}
  }

  /* حدث شراء — بيتنادى بعد نجاح الأوردر */
  function purchase(o) {
    o = o || {};
    /* القيمة = الإجمالي المدفوع فعلًا بعد خصم الكاش باك/الرصيد (المستدعي بيبعت grand) */
    var value = Math.round((Number(o.value != null ? o.value : o.total) || 0) * 100) / 100;
    if (!fired) return;
    var txId = clean(o.id, 40);
    var dedupeKey = txId ? ('tx:' + txId) : ('once:' + location.pathname);
    try {
      if (sessionStorage.getItem('ds_px_purchase:' + dedupeKey)) return;
      sessionStorage.setItem('ds_px_purchase:' + dedupeKey, '1');
    } catch (e) {
      if (purchased[dedupeKey]) return;
      purchased[dedupeKey] = 1;
    }
    try { if (window.gtag) window.gtag('event', 'purchase', { transaction_id: clean(o.id, 40), value: value, currency: 'EGP' }); } catch (e) {}
    try { if (window.fbq) window.fbq('track', 'Purchase', { value: value, currency: 'EGP' }, txId ? { eventID: txId } : undefined); } catch (e) {}
    try { if (window.ttq && window.ttq.track) window.ttq.track('CompletePayment', { value: value, currency: 'EGP', content_id: txId }); } catch (e) {}
  }
  /* مشاهدة منتج */
  function view(o) {
    o = o || {};
    var value = Number(o.value || 0) || 0;
    if (!fired) return;
    try { if (window.fbq) window.fbq('track', 'ViewContent', { content_name: clean(o.name, 90), value: value, currency: 'EGP' }); } catch (e) {}
    try { if (window.ttq && window.ttq.track) window.ttq.track('ViewContent', { content_name: clean(o.name, 90), value: value, currency: 'EGP' }); } catch (e) {}
    try { if (window.gtag) window.gtag('event', 'view_item', { value: value, currency: 'EGP' }); } catch (e) {}
  }

  window.DSPixels = { fire: fire, purchase: purchase, view: view };
})();
