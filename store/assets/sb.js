/* ============================================================================
   sb.js — طبقة الاتصال بـ Supabase للمتجر (على السكيما القديمة)
   الجداول القديمة: products (uid, plat, id, name, category, price_num…) / orders
   (product_id, pname, customer_name, marketer_ref…) / marketers (ref_code…) /
   commissions (marketer_ref…) / payouts.
   لو Supabase مش متاح بترجع لوضع المعاينة (DEMO).
   ========================================================================== */

  /* ---------------- دومين واحد للموقع ----------------
     أي حد يفتح من الدومين القديم بيتحوّل تلقائي للدومين الجديد. */
  var CANON = 'https://lang.great-site.net';
  (function () {
    try {
      var h = String(location.hostname || '').toLowerCase();
      if (!h || h === 'localhost' || h === '127.0.0.1') return;
      var isNew = /(^|\.)lang\.great-site\.net$/.test(h);
      var isOld = /(^|\.)egtvpro\.ct\.ws$/.test(h);
      if (!isNew && isOld) {
        var path = location.pathname.replace(/^\/store(?=\/)/, '');
        location.replace(CANON + path + location.search + location.hash);
      }
    } catch (e) {}
  })();

  /* ---------------- حرس باراميتر السعر ----------------
     سعر مثبّت في الرابط (price/pr) مشروع بس في رابط مسوّق (ref/r).
     زائر عادي يضيف price=1 بنفسه: بنشيل الباراميتر قبل ما أي صفحة تقراه،
     والسعر ييجي من بيانات المنتج الحالية. السيرفر كمان بيتحقق عند الطلب. */
  (function () {
    try {
      var q = new URLSearchParams(location.search);
      if ((q.has('price') || q.has('pr')) && !q.get('ref') && !q.get('r')) {
        q.delete('price');
        q.delete('pr');
        var qs = q.toString();
        history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
      }
    } catch (e) {}
  })();

  /* ---------------- حرس الصفحة البيضا ----------------
     لو الصفحة ما اترندرش (خطأ JS أو النت قطع) بنعرض كارت واضح بدل شاشة بيضا. */
  (function () {
    if (window.__dsGuardOn) return;
    window.__dsGuardOn = true;
    var fired = false;
    function visibleBoot() {
      var b = document.querySelector('.boot, .adm-boot, .dash-boot, #admBoot, #boot');
      if (!b) return false;
      try { return b.offsetParent !== null && !b.hidden; } catch (e) { return false; }
    }
    function showCard() {
      if (fired) return;
      var body = document.body;
      if (!body) return;
      var txt = String(body.innerText || body.textContent || '').replace(/\s+/g, '');
      if (txt.length > 120 || visibleBoot()) return;
      fired = true;
      var d = document.createElement('div');
      d.id = 'dsGuard';
      d.innerHTML =
        '<div class="dsg-card">' +
          '<span class="dsg-ic">⚠️</span>' +
          '<b>الصفحة مش راضية تفتح</b>' +
          '<p>ممكن النت يكون قطع، أو الصفحة محتاجة تحديث. جرّب تاني — بياناتك محفوظة.</p>' +
          '<button type="button" id="dsgReload">🔄 جرّب تاني</button>' +
          '<a href="index.html">رجوع للمتجر</a>' +
        '</div>';
      body.appendChild(d);
      var b2 = d.querySelector('#dsgReload');
      if (b2) b2.onclick = function () { location.reload(); };
    }
    window.addEventListener('error', function () { setTimeout(showCard, 2500); });
    window.addEventListener('unhandledrejection', function () { setTimeout(showCard, 4000); });
    function arm() { setTimeout(showCard, 12000); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arm);
    else arm();
  })();

(function (w) {
  'use strict';

  var CONFIG = {
    url: 'https://hbhuxhphlpgwqynstytw.supabase.co',
    anon: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhiaHV4aHBobHBnd3F5bnN0eXR3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY4OTA3NTAsImV4cCI6MjA5MjQ2Njc1MH0.THAVZoJvoZYAqDUFCk3JCuRXq2-gPa0gvtRbzrZHkqg'
  };

  var SESSION_KEY = 'ds_sb_session';
  var state = { mode: 'unknown', error: null };

  /* ---------------- أدوات ---------------- */
  function jget(k, d) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; }
  }
  function jset(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  }
  function money(n) {
    n = Number(n) || 0;
    return n.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ج';
  }
  /* ---------------- شبكة أمان للتحميل ----------------
     مهلة زمنية + إعادة محاولة + كاش محلي، عشان المنتجات تظهر دايمًا. */
  function fetchTO(url, opts, ms) {
    opts = opts || {};
    if (typeof AbortController === 'undefined' || opts.signal) return fetch(url, opts);
    var ac = new AbortController();
    opts.signal = ac.signal;
    var t = setTimeout(function () { try { ac.abort(); } catch (e) {} }, ms || 18000);
    return fetch(url, opts).then(function (r) { clearTimeout(t); return r; },
      function (e) { clearTimeout(t); throw e; });
  }
  function retry(fn, tries, delay) {
    tries = tries || 1; delay = delay || 700;
    return fn().catch(function (e) {
      if (tries <= 1) throw e;
      return new Promise(function (res) { setTimeout(res, delay); })
        .then(function () { return retry(fn, tries - 1, delay * 2); });
    });
  }
  /* لو بيئة Supabase لسه ما حدّثتش schema cache لعمود Hot، ما نوقفش تحميل الكتالوج كله. */
  function fetchProductsResponse(url, opts, ms) {
    return fetchTO(url, opts, ms).then(function (r) {
      if (r.ok) return r;
      return r.clone().text().catch(function () { return ''; }).then(function (body) {
        var missingHot = r.status === 400 && /hot/i.test(body) && /column|schema cache|42703|PGRST204/i.test(body);
        if (!missingHot) return r;
        var fallbackUrl = url.replace(/,hot(?=,|&)/i, '');
        if (fallbackUrl === url) return r;
        return fetchTO(fallbackUrl, opts, ms);
      });
    });
  }
  function cacheGet(k) {
    try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return (v && v.at) ? v : null; } catch (e) { return null; }
  }
  function cacheSet(k, v) {
    try { localStorage.setItem(k, JSON.stringify({ at: Date.now(), v: v })); } catch (e) {}
  }

  function uid() {
    return 'ds-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  }
  function visitorId() {
    var v = null;
    try { v = localStorage.getItem('ds_visitor'); } catch (e) {}
    if (!v) {
      v = uid();
      try { localStorage.setItem('ds_visitor', v); } catch (e) {}
    }
    return v;
  }

  /* ---------------- الجلسة (تذكرني: localStorage / من غيرها: sessionStorage) ---------------- */
  function readSession(store) {
    try { var v = store.getItem(SESSION_KEY); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  }
  function getSession() {
    var s = readSession(localStorage) || readSession(sessionStorage);
    if (s && (s.demo || !s.access_token)) { clearSession(); return null; }
    return s;
  }
  /* إعادة توجيه داخلية فقط: صفحة .html نسبية بلا دومين ولا // ولا مخطط */
  function safeNext(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s || s.indexOf('\\') >= 0 || s.indexOf('//') === 0) return '';
    return /^[A-Za-z0-9_-]+\.html(\?[^#\s]*)?(#[^\s]*)?$/.test(s) ? s : '';
  }
  function safeUrl(v) {
    var raw = String(v == null ? '' : v).trim();
    if (!raw || raw.indexOf('\\') >= 0) return '';
    try {
      var u = new URL(raw, location.href);
      return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : '';
    } catch (e) { return ''; }
  }
  function setSession(s, remember) {
    try {
      if (remember === false) { localStorage.removeItem(SESSION_KEY); sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); return; }
      if (remember === true) { sessionStorage.removeItem(SESSION_KEY); localStorage.setItem(SESSION_KEY, JSON.stringify(s)); return; }
      if (readSession(sessionStorage)) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
      else localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    } catch (e) {}
  }
  function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
  }
  function remembered() { return !!readSession(localStorage); }
  function user() { var s = getSession(); return (s && s.user) || null; }
  function signOut() {
    var s = getSession();
    if (s && s.access_token && state.mode === 'online') {
      fetch(CONFIG.url + '/auth/v1/logout', {
        method: 'POST',
        headers: { apikey: CONFIG.anon, Authorization: 'Bearer ' + s.access_token }
      }).catch(function () {});
    }
    clearSession();
    /* جهاز مشترك: امسح نوع الحساب والإحالة والسلة والمفضلة وتأكيدات واتساب
       وسجل النشاط وأسعار المسوّق والحاسبة ومحادثة المساعد من الجهاز */
    try {
      ['ds_acct', 'ds_ref', 'ds_cart', 'ds_wish', 'ds_wa_confirm', 'ds_admin_activity',
       'ds_mk_prices', 'ds_demo_orders', 'ds_oauth_next', 'ds_oauth_err'].forEach(function (k) {
        try { localStorage.removeItem(k); } catch (e) {}
        try { sessionStorage.removeItem(k); } catch (e) {}
      });
      var drop = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k2 = localStorage.key(i) || '';
        if (/^(ds_calc_v1:|ds_aihist_v1:)/.test(k2)) drop.push(k2);
      }
      drop.forEach(function (k3) { try { localStorage.removeItem(k3); } catch (e) {} });
      document.cookie = 'ds_ref=; Max-Age=0; path=/';
    } catch (e) {}
    profileCache = null;
    commissionCache = null;
    if (allCache) allCache.forEach(function (p) { if (p) p.commission = 0; });
  }

  /* ---------------- تجديد الجلسة (JWT expired) ---------------- */
  var refreshing = null;
  function sessionExpired() {
    var s = getSession();
    if (!s || !s.access_token) return false;
    if (!s.expires_at) return false;
    return (Date.now() / 1000) > (Number(s.expires_at) - 30);
  }
  function refreshSession() {
    var s = getSession();
    if (!s || !s.refresh_token) return Promise.reject(new Error('الجلسة انتهت — سجّل دخول تاني'));
    if (refreshing) return refreshing;
    refreshing = fetch(CONFIG.url + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { apikey: CONFIG.anon, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: s.refresh_token })
    }).then(function (r) {
      return r.text().then(function (t) {
        var d = null;
        try { d = JSON.parse(t); } catch (e) { d = null; }
        if (!r.ok || !d || !d.access_token) throw new Error('الجلسة انتهت — سجّل دخول تاني');
        var ns = {
          access_token: d.access_token,
          refresh_token: d.refresh_token || s.refresh_token,
          expires_at: d.expires_at || (Math.floor(Date.now() / 1000) + (Number(d.expires_in) || 3600)),
          user: d.user || s.user
        };
        setSession(ns);
        profileCache = null;
        return ns;
      });
    }).catch(function (e) {
      /* مش بنمسح الجلسة على طول — بنعلّم إنها انتهت ونطلب تسجيل دخول بشكل واضح */
      state.sessionDead = true;
      throw (e && e.message ? e : new Error('الجلسة انتهت — سجّل دخول تاني'));
    });
    refreshing.then(function () { refreshing = null; }, function () { refreshing = null; });
    return refreshing;
  }
  function ensureToken() {
    if (!sessionExpired()) return Promise.resolve(getSession());
    return refreshSession().then(function (s) { return s; }).catch(function () { return getSession(); });
  }
  /* fetch بيجدد التوكن لو السيرفر رجّع 401 (JWT expired) ويعيد المحاولة مرة واحدة */
  function apiFetch(url, build) {
    /* مهلة زمنية على كل طلب — عشان الصفحة ما تعلّقش لو السيرفر بطيء */
    function go() { var o = build(); return fetchTO(url, o, 20000); }
    return ensureToken().then(go).then(function (r) {
      if (r.status !== 401) return r;
      /* التوكن بايت؟ بنجدده مرة، ولو فشل بنكمّل بالتوكن العام */
      return refreshSession().then(go, function () {}).then(function (r2) {
        if (r2 && r2.status !== 401) return r2;
        try { clearSession(); } catch (e) {}
        var o = build();
        o.headers = o.headers || {};
        o.headers.Authorization = 'Bearer ' + CONFIG.anon;
        return fetchTO(url, o, 20000);
      });
    });
  }

  /* ---------------- REST ---------------- */
  function headersAnon(extra) {
    var h = { apikey: CONFIG.anon, Authorization: 'Bearer ' + CONFIG.anon };
    if (extra) { for (var k in extra) h[k] = extra[k]; }
    return h;
  }
  function headers(extra) {
    var s = getSession();
    var h = { apikey: CONFIG.anon, Authorization: 'Bearer ' + ((s && s.access_token) || CONFIG.anon) };
    if (extra) { for (var k in extra) h[k] = extra[k]; }
    return h;
  }

  function rest(path, opts) {
    opts = opts || {};
    return apiFetch(CONFIG.url + '/rest/v1/' + path, function () {
      /* مهم: لازم Content-Type: application/json — من غيره fetch بيبعت text/plain
         وSupabase بيرفض الطلب بـ «Content-Type not acceptable: text/plain» */
      var extra = { Accept: 'application/json' };
      if (opts.body !== undefined && opts.body !== null) extra['Content-Type'] = 'application/json';
      if (opts.headers) { for (var k in opts.headers) if (opts.headers[k] != null) extra[k] = opts.headers[k]; }
      return {
        method: opts.method || 'GET',
        headers: headers(extra),
        body: (opts.body !== undefined && opts.body !== null) ? JSON.stringify(opts.body) : undefined
      };
    }).then(function (r) {
      return r.text().then(function (t) {
        var data = null;
        try { data = t ? JSON.parse(t) : null; } catch (e) { data = t; }
        if (!r.ok) {
          var msg = (data && (data.message || data.hint || data.error_description || data.details)) || ('HTTP ' + r.status);
          if (r.status === 401 || /jwt|expired|invalid claim|token/i.test(String(msg))) {
            msg = 'الجلسة انتهت — سجّل دخول تاني';
          } else {
            msg = humanErr(msg);
          }
          var err = new Error(msg); err.status = r.status; err.data = data; throw err;
        }
        return data;
      });
    });
  }

  function totalFrom(r) {
    var cr = r.headers.get('content-range') || '';
    return parseInt((cr.split('/')[1] || '0'), 10) || 0;
  }

  /* ---------------- فحص الاتصال ---------------- */
  function ping(tryNo) {
    /* الوضع المحسوب بيفضل صالح 45 ثانية بس — عشان لو النت فصل لحظة الصفحة مترجعش فاضية للآخر */
    if (state.mode !== 'unknown' && state.modeAt && (Date.now() - state.modeAt) < 45000) {
      return Promise.resolve(state.mode);
    }
    tryNo = tryNo || 1;
    return fetchTO(CONFIG.url + '/rest/v1/products?select=uid&limit=1', { headers: headersAnon() }, 12000)
      .then(function (r) {
        /* أي رد من السيرفر (حتى 401/403) معناها الاتصال شغّال */
        state.mode = (r.ok || r.status === 401 || r.status === 403 || r.status === 400 || r.status === 416) ? 'online' : 'demo';
        state.modeAt = Date.now();
        if (!r.ok) state.error = 'HTTP ' + r.status;
        return state.mode;
      })
      .catch(function (e) {
        state.error = (e && e.message) || 'لا يوجد اتصال';
        if (tryNo >= 3) { state.mode = 'demo'; state.modeAt = Date.now(); return state.mode; }
        /* محاولة تانية وتالتة قبل ما نحكم إنه أوفلاين */
        return new Promise(function (res) { setTimeout(res, 700 * tryNo); }).then(function () { return ping(tryNo + 1); });
      });
  }

  /* ---------------- المنتجات (السكيما الحقيقية: products) ---------------- */
  var PLAT_AR = {}; /* مفيش أسماء متاجر في الكود */

  function platName(k) { return PLAT_AR[k] || k || 'متجر'; }

  function mapProduct(p) {
    var imgs = Array.isArray(p.images) ? p.images.filter(Boolean) : [];
    return {
      key: p.uid,
      uid: p.uid,
      bundle_uids: p.bundle_uids || [],
      name: p.name,
      cat: '',
      plat: '',
      price: p.price_num,
      price_text: p.price_text,
      old_price: (Number(p.old_price) > 0 ? Number(p.old_price) : null),
      qty_offers: (Array.isArray(p.qty_offers) ? p.qty_offers : []),
      discount_pct: (Number(p.old_price) > Number(p.price_num) && Number(p.price_num) > 0
        ? Math.round(100 * (1 - Number(p.price_num) / Number(p.old_price))) : null),
      stock: (p.stock_num != null ? p.stock_num : (p.in_stock === false || p.stock_state === 'out' ? 0 : (p.stock_state === 'low' ? 5 : 999))),
      in_stock: p.in_stock !== false && p.stock_state !== 'out',
      stock_state: p.stock_state || '',
      image_url: imgs[0] || '',
      description: p.description || '',
      /* العمولة مش في استعلامات الزائر أصلاً؛ بتتدمج بعدين للمسوّق/الأدمن بس */
      commission: Number(p.commission) || 0,
      /* الكاش باك حاجة زيادة ومنفصلة تمامًا عن العمولة */
      cashback: Number(p.cashback != null ? p.cashback : p.cashback_extra_num) || 0,
      category: p.category || '',
      rank: p.rank_num,
      updated_at: p.updated_at || '',
      hot: p.hot === true || p.hot === 'true'
    };
  }

  /* عمولة المنتجات: السيرفر مبيطلّعهاش للزائر ولا العميل العادي.
     المسوّق/الأدمن بيجيبها من RPC مخصوصة وبتتدمج في المنتجات بعد التحميل،
     ومبتتحفظش في كاش localStorage. */
  var commissionCache = null;
  function productCommissions() {
    if (!user()) return Promise.resolve({});
    if (commissionCache) return Promise.resolve(commissionCache);
    return rpc('my_product_commissions', {}).then(function (rows) {
      var map = {};
      (rows || []).forEach(function (r) { map[String(r.uid)] = Number(r.commission) || 0; });
      commissionCache = map;
      return map;
    }).catch(function () { return {}; });
  }
  function attachCommissions(rows) {
    rows = rows || [];
    if (!user() || !rows.length) return Promise.resolve(rows);
    return productCommissions().then(function (map) {
      rows.forEach(function (p) {
        if (p && map[String(p.uid || p.key)] != null) p.commission = map[String(p.uid || p.key)];
      });
      return rows;
    }).catch(function () { return rows; });
  }

  /* أرقام المبيعات والتقييمات لكل منتج (للترتيب في صفحة المنتجات) */
  /* عدّاد مشاهدات المنتج — مرة واحدة لكل منتج كل ساعة في نفس الجهاز */
  function productHit(uid) {
    var k = String(uid || '').trim();
    if (!k) return Promise.resolve(0);
    var ck = 'ds_hit:' + k;
    try {
      var last = Number(localStorage.getItem(ck) || 0);
      if (last && (Date.now() - last) < 3600000) return Promise.resolve(0);
      localStorage.setItem(ck, String(Date.now()));
    } catch (e) {}
    return ping().then(function (mode) {
      if (mode === 'demo') return 0;
      return fetch(CONFIG.url + '/rest/v1/rpc/product_hit', {
        method: 'POST', headers: headers({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ p_uid: k })
      }).then(function (r) { return r.ok ? r.json() : 0; }).catch(function () { return 0; });
    }).catch(function () { return 0; });
  }

  function productsStats() {
    return ping().then(function (mode) {
      if (mode === 'demo') return [];
      return fetch(CONFIG.url + '/rest/v1/rpc/products_stats', {
        method: 'POST', headers: headers({ 'Content-Type': 'application/json' }), body: '{}'
      }).then(function (r) { return r.ok ? r.json() : []; })
        .then(function (rows) { return Array.isArray(rows) ? rows : []; })
        .catch(function () { return []; });
    });
  }

  function countProducts() {
    return ping().then(function (mode) {
      if (mode === 'demo') return 0;
      return fetch(CONFIG.url + '/rest/v1/products?select=uid', {
        headers: headers({ Prefer: 'count=exact', Range: '0-0' })
      }).then(totalFrom).catch(function () { return 0; });
    });
  }

  var prodPlatCache = null;

  function productPlats() {
    if (prodPlatCache) return Promise.resolve(prodPlatCache);
    return ping().then(function (mode) {
      if (mode === 'demo') { prodPlatCache = {}; return prodPlatCache; }
      var c = jget('ds_prod_plats', null);
      if (c && Date.now() - (c.at || 0) < 36e5) { prodPlatCache = c.data; return prodPlatCache; }
      prodPlatCache = {};
      return prodPlatCache;
    });
  }

  function listProducts(o) {
    o = o || {};
    var limit = o.limit || 24, offset = o.offset || 0;
    var ck = 'ds_list_' + limit + '_' + offset + '_' + (o.q || '');
    var hit = cacheGet(ck);
    if (hit && !o.fresh && (Date.now() - hit.at) < 180000) {
      return attachCommissions(hit.v.rows || []).then(function () { return hit.v; });
    }
    var run = function () {
      return ping().then(function (mode) {
        if (mode === 'demo') return { rows: [], total: 0, demo: true };
        return rpc('public_products', { p_limit: 600, p_offset: 0, p_q: o.q || null }).then(function (all) {
          all = (Array.isArray(all) ? all : []).filter(function (x) { return x.is_active !== false; });
          var rows = all.slice(offset, offset + limit);
          return { rows: rows.map(function (raw) {
            var p = mapProduct(raw);
            p.active = true;
            return p;
          }), total: all.length, demo: false };
        });
      });
    };
    return retry(run, 3, 700).then(function (res) {
      if (res && !res.demo) cacheSet(ck, res); /* الكاش قبل دمج العمولة: العمولة مبتتحفظش محليًا */
      return attachCommissions(res.rows || []).then(function () { return res; });
    }).catch(function (e) {
      if (hit) return attachCommissions(hit.v.rows || []).then(function () { return hit.v; });
      throw e;
    });
  }

  /* ---------------- منتج واحد + منتجات مشابهة ---------------- */
  var allCache = null, allCacheAt = 0;
  var ALL_KEY = 'ds_all_products_v4'; /* v4: من غير عمولة في الكاش المحلي */
  /* كاش المنتجات قصير العمر: بعد 5 دقايق الأسعار والمخزون لازم يتجابوا من جديد،
     عشان مفيش سعر/مخزون قديم يفضل ظاهر بعد أول زيارة. */
  var ALL_TTL = 5 * 60 * 1000;
  function allProductsCached() {
    if (allCache && (Date.now() - allCacheAt) < ALL_TTL) return allCache;
    var hit = cacheGet(ALL_KEY);
    if (hit && hit.v && hit.v.length && (Date.now() - hit.at) < ALL_TTL) {
      allCache = hit.v; allCacheAt = hit.at; return allCache;
    }
    return null;
  }
  function allProducts(force) {
    if (!force && allCache && (Date.now() - allCacheAt) < ALL_TTL) return attachCommissions(allCache);
    var run = function () {
      return ping().then(function (mode) {
        if (mode === 'demo') throw new Error('الاتصال مقطوع دلوقتي — المنتجات ما اتحمّلتش، اتأكد من النت وجرّب تاني.');
        return rpc('public_products', { p_limit: 600, p_offset: 0, p_q: null })
          .then(function (rows) { return Array.isArray(rows) ? rows : []; });
      });
    };
    return retry(run, 3, 800).then(function (rows) {
      rows = (rows || []).filter(function (r) { return r.is_active !== false; });
      allCache = rows.map(function (raw) {
        var p = mapProduct(raw);
        p.images = (Array.isArray(raw.images) ? raw.images : []).filter(Boolean);
        p.short_code = raw.short_code || '';
        p.colors = (Array.isArray(raw.colors) ? raw.colors : []).filter(Boolean);
        p.sizes = (Array.isArray(raw.sizes) ? raw.sizes : []).filter(Boolean);
        p.material = raw.material || '';
        p.warranty = raw.warranty || '';
        p.active = raw.is_active !== false;
        return p;
      });
      allCacheAt = Date.now();
      cacheSet(ALL_KEY, allCache); /* قبل دمج العمولة */
      return attachCommissions(allCache);
    }).catch(function (e) {
      /* فشل النت: نعرض النسخة المحفوظة بس لو لسه جوه مدة الصلاحية،
         وإلا نرجّع الخطأ عشان الواجهة تعرضه مع زرار إعادة محاولة
         بدل أسعار/مخزون قديمة أو فراغ صامت. */
      var hit = cacheGet(ALL_KEY);
      if (hit && hit.v && hit.v.length && (Date.now() - hit.at) < ALL_TTL) {
        allCache = hit.v; allCacheAt = hit.at; return attachCommissions(allCache);
      }
      throw e;
    });
  }

  function getProduct(uid) {
    if (/^mkp:\d+$/.test(String(uid || ''))) {
      return rpc('order_check_store', { p_ids: [Number(String(uid).slice(4))] }).then(function (rows) {
        var r = (rows || [])[0];
        if (!r) return null;
        return {
          key: 'mkp:' + r.id, uid: 'mkp:' + r.id, id: r.id, name: r.name,
          price: Number(r.price) || 0, old_price: r.old_price, stock: (r.stock != null ? r.stock : (r.in_stock === false || r.stock_state === 'out' ? 0 : (r.stock_state === 'low' ? 5 : 999))),
          images: (Array.isArray(r.images) ? r.images : []).filter(Boolean),
          image_url: r.image_url || '', description: r.description || '',
          colors: (Array.isArray(r.colors) ? r.colors : []).filter(Boolean),
          sizes: (Array.isArray(r.sizes) ? r.sizes : []).filter(Boolean),
          qty_offers: Array.isArray(r.qty_offers) ? r.qty_offers : [],
          cashback: Number(r.cashback) || 0, commission: 0,
          active: r.active !== false, category: r.category || ''
        };
      });
    }
    return ping().then(function (mode) {
      if (mode === 'demo') return null;
      return rpc('public_product', { p_uid: String(uid) })
        .then(function (raw) {
          if (!raw) return null;
          var p = mapProduct(raw);
          p.images = (Array.isArray(raw.images) ? raw.images : []).filter(Boolean);
          p.description = raw.description || '';
          p.category = raw.category || '';
          p.rank = raw.rank_num;
          p.ext_id = raw.ext_id;
          p.updated_at = raw.updated_at;
          p.price_text = raw.price_text;
          p.video_url = raw.video_url || '';
          p.drive_url = raw.drive_url || '';
          p.specs = raw.specs || null;
          p.sizes = (Array.isArray(raw.sizes) ? raw.sizes : []).filter(Boolean);
          p.colors = (Array.isArray(raw.colors) ? raw.colors : []).filter(Boolean);
          p.details = raw.details || '';
          p.notes = raw.notes || '';
          p.material = raw.material || '';
          p.warranty = raw.warranty || '';
          p.bundle_uids = raw.bundle_uids || [];
          /* الكاش باك الحقيقي = كاش باك القطعة الإضافي (منفصل عن العمولة) */
          p.cashback = Number(raw.cashback) || 0;
          p.active = raw.is_active !== false;
          /* عمولة صفحة المنتج للمسوّق/الأدمن من RPC العمولات.
             زائر رابط مسوّق: السيرفر بيرجع سعر البيع النهائي بس (من غير حقل عمولة)،
             والفرق فوق سعر الكتالوج هو اللي بيتحسب عمولة عند الطلب على السيرفر. */
          return attachCommissions([p]).then(function () {
            var ref = '';
            try {
              var q = new URLSearchParams(location.search);
              ref = (q.get('ref') || q.get('r') || '').trim();
              if (q.get('price')) ref = '';
            } catch (e) {}
            if (!ref || Number(p.commission) > 0) return p;
            return rpc('public_product_sell', { p_uid: p.uid, p_ref: ref }).then(function (sell) {
              var s = Number(sell) || 0;
              if (s > Number(p.price)) p.commission = s - Number(p.price);
              return p;
            }).catch(function () { return p; });
          });
        });
    });
  }

  /* ---------------- تقييمات المنتج ---------------- */
  function productReviews(uid) {
    if (!uid) return Promise.resolve([]);
    return ping().then(function (mode) {
      if (mode === 'demo') return [];
      return fetch(CONFIG.url + '/rest/v1/reviews?select=id,user_name,rating,comment,created_at,verified' +
        '&product_uid=eq.' + encodeURIComponent(uid) + '&order=created_at.desc&limit=60', { headers: headers() })
        .then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
    });
  }

  /* أحدث التقييمات في كل المتجر — بتظهر في «آراء العملاء» بالصفحة الرئيسية */
  function latestReviews(n) {
    return ping().then(function (mode) {
      if (mode === 'demo') return [];
      return fetch(CONFIG.url + '/rest/v1/reviews?select=id,user_name,rating,comment,created_at,verified' +
        '&order=created_at.desc&limit=' + (Number(n) || 9), { headers: headers() })
        .then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
    });
  }

  function addReview(uid, name, rating, comment) {
    return ping().then(function (mode) {
      if (mode === 'demo') return { demo: true };
      return fetch(CONFIG.url + '/rest/v1/reviews', {
        method: 'POST',
        headers: headers({ Prefer: 'return=representation', 'Content-Type': 'application/json' }),
        body: JSON.stringify([{ product_uid: uid, user_name: name, rating: Number(rating) || 5, comment: comment }])
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) {
          var m = t;
          try { var d = JSON.parse(t); m = d.message || d.hint || d.details || t; } catch (e) {}
          throw new Error('مقدرناش نحفظ التقييم: ' + humanErr(m));
        });
        return r.json();
      });
    });
  }

  function relatedProducts(plat, exclude, limit) {
    return listProducts({ plat: plat, limit: (limit || 8) + 4 }).then(function (r) {
      return (r.rows || []).filter(function (x) { return x.key !== exclude; }).slice(0, limit || 8);
    }).catch(function () { return []; });
  }

  /* استعادة كلمة السر بالكود (نفس نظام الموقع القديم) */
  function resetPassword(email) {
    return authCall('recover', { email: email });
  }

  function verifyRecovery(email, token) {
    return fetch(CONFIG.url + '/auth/v1/verify', {
      method: 'POST',
      headers: { apikey: CONFIG.anon, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'recovery', email: email, token: token })
    }).then(function (r) {
      return r.text().then(function (t) {
        var d = null;
        try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
        if (!r.ok) {
          var m = (d && (d.error_description || d.msg || d.message)) || ('HTTP ' + r.status);
          if (/expired|invalid/i.test(m)) m = 'الكود غلط أو انتهت صلاحيته — اطلب كود جديد واكتب آخر كود وصلك';
          throw new Error(m);
        }
        if (d && d.access_token) setSession({ access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at || (Math.floor(Date.now() / 1000) + (Number(d.expires_in) || 3600)), user: d.user });
        return d;
      });
    });
  }


  /* ---------------- سياسة كلمة السر القوية ----------------
     جوجل (Password Manager) بيحذّر المستخدم لو كلمة السر اتسرّبت قبل كده،
     فبنمنع من الأساس الكلمات المشهورة/المتسرّبة والقصيرة.
     بترجع '' لو الكلمة مقبولة، أو رسالة عربية تشرح المطلوب. */
  var WEAK_PW = ['password','passw0rd','p@ssword','123456','1234567','12345678','123456789','1234567890',
    'qwerty','qwerty123','1q2w3e4r','1qaz2wsx','zaq12wsx','asdfghjkl','abc123','abcd1234','a1234567',
    'iloveyou','iloveyou1','admin','admin123','administrator','welcome','welcome1','letmein','monkey',
    'dragon','sunshine','princess','football','baseball','superman','batman','master','shadow','michael',
    'jordan23','000000','111111','666666','123123','112233','121212','test','test1','test12','test123',
    'test1234','test12345','test123456','tester123','demo1234','demo12345','qwertyuiop','pass1234',
    'egypt123','cairo123','lang1234','shop1234','store123','marketer1','user1234','aaa111','abc12345'];

  function pwProblem(pw, email, phone) {
    var v = String(pw == null ? '' : pw);
    var low = v.toLowerCase();
    if (v.length < 10) return 'كلمة السر لازم 10 حروف على الأقل (متصفحك بيحذّر من الكلمات القصيرة)';
    if (!/[A-Za-z\u0600-\u06FF]/.test(v) || !/[0-9]/.test(v)) return 'خلي كلمة السر فيها حروف وأرقام مع بعض';
    if (WEAK_PW.indexOf(low) >= 0) return 'كلمة السر دي مشهورة وموجودة في قوايم التسريبات — اختار كلمة تانية';
    if (/^(.)\1+$/.test(v)) return 'كلمة السر كلها نفس الحرف — ضعيفة جدًا';
    if (/(.)\1{2,}/.test(v)) return 'ممنوع نفس الحرف يتكرر 3 مرات ورا بعض';
    var BAD_SUB = ['password', 'passw0rd', 'p@ssword', '123456', '1234567', 'qwerty', 'iloveyou',
      'welcome', 'letmein', 'monkey', 'dragon', 'admin', 'abcdef', 'aaa111', 'abc123', 'abcd1234',
      '000000', '111111', '666666', 'asdfgh', 'zxcvbn', 'test123', 'test12', 'demo123', 'egypt123',
      'cairo123', 'lang1234', 'marketer', 'qwertyuiop'];
    for (var bi = 0; bi < BAD_SUB.length; bi++) {
      if (low.indexOf(BAD_SUB[bi]) >= 0) {
        return 'كلمة السر فيها جزء مشهور وموجود في التسريبات (' + BAD_SUB[bi] + ') — غيّره';
      }
    }
    if (/(0123456789|1234567890|9876543210|0987654321)/i.test(low)) return 'ممنوع أرقام متسلسلة زي 1234567890';
    if (/^[0-9]+$/.test(v)) return 'كلمة السر كلها أرقام — ضعيفة جدًا';
    var em = String(email || '').split('@')[0].toLowerCase();
    if (em && em.length >= 4 && low.indexOf(em) >= 0) return 'متحطش إيميلك جوه كلمة السر';
    var phn = String(phone || '').replace(/\D/g, '');
    if (phn && phn.length >= 8 && low.indexOf(phn) >= 0) return 'متحطش رقم موبايلك جوه كلمة السر';
    if (low.indexOf('test') >= 0 || low.indexOf('demo') >= 0) return 'كلمة السر دي شكلها تجريبية ومتسرّبة — اختار كلمة أقوى';
    return '';
  }

  function updatePassword(pass) {
    var s = getSession();
    if (!s || !s.access_token) return Promise.reject(new Error('مفيش جلسة استعادة — ابدأ من صفحة نسيت كلمة السر'));
    return fetch(CONFIG.url + '/auth/v1/user', {
      method: 'PUT',
      headers: { apikey: CONFIG.anon, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pass })
    }).then(function (r) {
      return r.text().then(function (t) {
        var d = null;
        try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
        if (!r.ok) {
          var m = (d && (d.error_description || d.msg || d.message)) || ('HTTP ' + r.status);
          if (/weak|characters/i.test(m)) m = 'كلمة السر ضعيفة — 6 حروف على الأقل';
          throw new Error(m);
        }
        return d;
      });
    });
  }

  /* ---------------- البروفايل (صف المسوّق القديم) ---------------- */
  var profileCache = null;

  function myProfile() {
    var u = user();
    if (!u || !u.email) return Promise.resolve(null);
    if (profileCache) return Promise.resolve(profileCache);
    return ping().then(function (mode) {
      if (mode === 'demo') throw new Error('الاتصال بالسيرفر مقطوع — مقدرناش نحمّل بيانات حسابك');
      return rest('marketers?select=*&email=eq.' + encodeURIComponent(u.email)).then(function (rows) {
        profileCache = (rows && rows[0]) || null;
        return profileCache;
      }).catch(function () { return null; });
    });
  }

  /* تحويل الحساب لحساب مسوّق (بيتعمل بس لما المستخدم يطلب كده) */
  function ensureMarketer() {
    var u = user();
    if (!u || !u.email) return Promise.reject(new Error('سجّل دخول الأول'));
    return rpc('my_ensure_marketer', {}).then(function (row) {
      row = row || profileCache;
      if (row && row.ref_code) {
        profileCache = row;
        setAccountType('marketer');
        /* احفظ نفس نوع الحساب في الجلسة والميتاداتا حتى لا يرجع للواجهة العادية. */
        return updateUserMeta({ account_type: 'marketer' }).then(function () { return row; });
      }
      return row;
    });
  }

  /* نوع الحساب اللي المستخدم اختاره في التسجيل */
  function accountType() {
    var u = user(), meta = (u && u.user_metadata) || {};
    if (meta.account_type === 'marketer' || meta.account_type === 'customer') return meta.account_type;
    var ls = '';
    try { ls = localStorage.getItem('ds_acct') || ''; } catch (e) {}
    return (ls === 'marketer' || ls === 'customer') ? ls : '';
  }
  function setAccountType(t) {
    try { localStorage.setItem('ds_acct', t === 'marketer' ? 'marketer' : 'customer'); } catch (e) {}
  }
  /* الدور الحقيقي: admin / marketer / customer / guest */
  function role() {
    var u = user();
    if (!u) return Promise.resolve('guest');
    return amIAdmin().then(function (adm) {
      if (adm) return 'admin';
      return myProfile().then(function (pr) {
        if (pr && pr.ref_code) return 'marketer';
        /* ds_acct بقايا جهاز مشترك لا تنشئ حساب مسوّق — التحويل بتأكيد صريح فقط */
        return 'customer';
      }).catch(function () { return 'customer'; });
    }).catch(function () { return 'customer'; });
  }
  function homeFor(r) {
    return r === 'admin' ? 'admin.html' : (r === 'marketer' ? 'marketer.html' : 'account.html');
  }

  function clearProfileCache() { profileCache = null; }
  function saveProfile(o) {
    o = o || {};
    return rpc('my_save_profile', {
      p_name: o.name == null ? null : String(o.name),
      p_phone: o.phone == null ? null : String(o.phone),
      p_whatsapp: o.whatsapp == null ? null : String(o.whatsapp),
      p_gov: o.gov == null ? null : String(o.gov),
      p_city: o.city == null ? null : String(o.city)
    }).then(function (row) {
      profileCache = row || profileCache;
      return row;
    });
  }

  /* ---------------- بيانات الموقع (دعم/تواصل) ---------------- */
  var siteCache = null;
  function siteInfo() {
    if (siteCache) return Promise.resolve(siteCache);
    if (state.mode === 'demo') { siteCache = { site_name: 'لانج-lang', support_wa: '', support_email: '', site_phone: '' }; return Promise.resolve(siteCache); }
    return fetch(CONFIG.url + '/rest/v1/rpc/site_info', {
      method: 'POST', headers: headers({ 'Content-Type': 'application/json' }), body: '{}'
    }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (v) {
        siteCache = v || { site_name: 'لانج-lang' };
        /* مواعيد الصرف: نص عام محايد لو لسه متحددتش من الأدمن، من غير placeholder داخلي */
        if (!siteCache.payout_schedule || /قابل للتعديل من الأدمن/.test(siteCache.payout_schedule)) {
          siteCache.payout_schedule = 'مواعيد صرف العمولات بتتحدد من إدارة لانج وبتتعلن هنا — تابع الصفحة دي لأي تحديث.';
        }
        return siteCache;
      }).catch(function () { return { site_name: 'لانج-lang' }; });
  }
  function mergeWaMaps(a, b) {
    var out = {};
    [a || {}, b || {}].forEach(function (m) {
      Object.keys(m).forEach(function (k) {
        var cur = out[k], nxt = m[k] || {};
        var curAt = cur ? Number(cur.updated_at || cur.sent_at || 0) : -1;
        var nxtAt = Number(nxt.updated_at || nxt.sent_at || 0);
        if (!cur || nxtAt >= curAt) out[k] = nxt;
      });
    });
    return out;
  }
  function mergeActivityRows(a, b) {
    var seen = {}, rows = [];
    (a || []).concat(b || []).forEach(function (e) {
      if (!e) return;
      var k = (e.at || '') + '|' + (e.text || '') + '|' + (e.who || '');
      if (!seen[k]) { seen[k] = 1; rows.push(e); }
    });
    rows.sort(function (x, y) { return String(y.at || '').localeCompare(String(x.at || '')); });
    return rows.slice(0, 200);
  }
  function adminSaveSite(key, value) {
    /* تأكيد الواتساب وسجل النشاط مش إعدادات عامة: بيتحفظوا على السيرفر بصلاحياتهم
       (واتساب: أدمن/مسوّق، سجل نشاط: أدمن بس) بدل الرفض الصامت القديم.
       قبل الحفظ نقرأ أحدث نسخة من السيرفر وندمج، فتعديل متزامن ما يتمسحش. */
    if (key === 'wa_confirmations' || key === 'admin_activity_log') {
      var mine = null;
      try { mine = JSON.parse(value || 'null'); } catch (e) { mine = null; }
      return rpc('ops_state', {}).then(function (st) {
        st = st || {};
        var merged = key === 'wa_confirmations'
          ? mergeWaMaps(st.wa_confirmations || {}, mine || {})
          : mergeActivityRows(st.admin_activity_log || [], Array.isArray(mine) ? mine : []);
        try {
          jset(key === 'wa_confirmations' ? 'ds_wa_confirm' : 'ds_admin_activity', merged);
        } catch (e) {}
        return rpc('save_ops_state', { p_key: key, p_value: JSON.stringify(merged) })
          .then(function () { return merged; });
      });
    }
    return rpc('admin_save_site', { p_key: key, p_value: value == null ? '' : String(value) })
      .then(function (v) { siteCache = null; return v; });
  }
  /* مزامنة حالة تأكيد الواتساب وسجل النشاط من السيرفر للمتصفح (دمج، مش استبدال):
     اللي اتسجل محليًا وماوصلش السيرفر قبل كده بيترفع، واللي على السيرفر بينزل. */
  var opsSynced = false;
  function syncOpsState() {
    if (opsSynced || !user()) return Promise.resolve(false);
    opsSynced = true;
    return Promise.all([amIAdmin(), isMarketer()]).then(function (r) {
      if (!r[0] && !r[1]) return false;
      return rpc('ops_state', {}).then(function (st) {
        st = st || {};
        var localWa = jget('ds_wa_confirm', {});
        var mergedWa = mergeWaMaps(st.wa_confirmations || {}, localWa || {});
        jset('ds_wa_confirm', mergedWa);
        if (JSON.stringify(mergedWa) !== JSON.stringify(st.wa_confirmations || {})) {
          rpc('save_ops_state', { p_key: 'wa_confirmations', p_value: JSON.stringify(mergedWa) }).catch(function () {});
        }
        if (r[0] && Array.isArray(st.admin_activity_log)) {
          var rows = mergeActivityRows(st.admin_activity_log, jget('ds_admin_activity', []) || []);
          jset('ds_admin_activity', rows);
          if (JSON.stringify(rows) !== JSON.stringify(st.admin_activity_log)) {
            rpc('save_ops_state', { p_key: 'admin_activity_log', p_value: JSON.stringify(rows) }).catch(function () {});
          }
        }
        return true;
      });
    }).catch(function () { return false; });
  }

  function refCode() {
    var ls = '';
    try { ls = localStorage.getItem('ds_ref') || ''; } catch (e) {}
    /* إحالة 30 يوم من أول زيارة: بعدها الكود بيتمسح ومبيتحسبش في أي طلب */
    try {
      var at = Number(localStorage.getItem('ds_ref_at')) || 0;
      if (ls && at && (Date.now() - at) > 30 * 86400000) {
        localStorage.removeItem('ds_ref'); localStorage.removeItem('ds_ref_at');
        document.cookie = 'ds_ref=;path=/;max-age=0;SameSite=Lax';
        ls = '';
      }
    } catch (e) {}
    if (ls) return String(ls).toUpperCase();
    try {
      var m = /(?:^|;\s*)ds_ref=([^;]+)/.exec(document.cookie || '');
      if (m && m[1]) return decodeURIComponent(m[1]).toUpperCase();
    } catch (e) {}
    var p = profileCache;
    if (p && p.ref_code) return p.ref_code;
    return '';
  }

  /* ---------------- الأوردرات (أعمدة السكيما القديمة) ---------------- */
  /* إعادة تحقق من بيانات المنتج الحالية قبل قبول الطلب:
     سعر أقل من سعر الكتالوج الحالي (أو عرض الكمية) بيترفض، وكاش باك أعلى
     من كاش باك المنتج بيتقص، وبنود السلة بسعر قديم/ملعوب بتتصحح لفوق.
     ده خط دفاع أول؛ السيرفر بيتحقق تاني بتريجر قبل الحفظ. */
  function revalidateOrder(o, row) {
    var items = Array.isArray(row.items) ? row.items : [];
    var singleId = String(row.product_id || '');
    /* منتج متجر مسوّق / صفحة هبوط: تحقق سعر ومخزون من السيرفر قبل القبول */
    if (/^mkp:\d+$/.test(singleId) || /^lp:/.test(singleId)) {
      var chk = /^mkp:/.test(singleId)
        ? rpc('order_check_store', { p_ids: [Number(singleId.slice(4))] }).then(function (rows) { return normStock((rows || [])[0] || null); })
        : rpc('order_check_landing', { p_code: singleId.slice(3) }).then(normStock);
      return chk.then(function (r) {
        if (!r || r.active === false) throw new Error('المنتج ده مش متاح للطلب حاليًا');
        var qty = Math.max(1, Number(row.qty) || 1);
        if (r.stock != null && !(Number(r.stock) > 0)) throw new Error('المنتج نفدت كميته ومش متاح للطلب حاليًا');
        if (r.stock != null && qty > Number(r.stock)) throw new Error('الكمية دي أكبر من المتاح — قلّل الكمية وجرّب تاني');
        var floor = Number(r.price) || 0;
        (Array.isArray(r.qty_offers) ? r.qty_offers : []).forEach(function (t) {
          if (Number(t.qty) === qty && Number(t.price) > 0) floor = Math.min(floor, Number(t.price));
        });
        /* أوردر فيه إضافات (أبسل): unit_price سعر المنتج الأساسي بس */
        if (Number(row.unit_price) < floor - 0.01) throw new Error('سعر المنتج اتغيّر — حدّث الصفحة وجرّب تاني');
        var cbCap = (Number(r.cashback) || 0) * qty;
        if (Number(row.cashback_amount) > cbCap) row.cashback_amount = cbCap;
        return row;
      });
    }
    /* بنود سلة من متجر مسوّق (uid = mkp:<id>) */
    var mkpItems = items.filter(function (it) { return it && /^mkp:\d+$/.test(String(it.uid || '')); });
    if (mkpItems.length) {
      return rpc('order_check_store', {
        p_ids: mkpItems.map(function (it) { return Number(String(it.uid).slice(4)); })
      }).then(function (rows) {
        rows = normStock(rows || []);
        var byId = {};
        (rows || []).forEach(function (r) { byId[String(r.id)] = r; });
        var cbCap = 0;
        mkpItems.forEach(function (it) {
          var r = byId[String(it.uid).slice(4)];
          var iq = Math.max(1, Number(it.qty) || 1);
          if (!r || r.active === false || (r.stock != null && !(Number(r.stock) > 0))) {
            throw new Error('فيه منتج في السلة نفدت كميته: ' + (it.name || '') + ' — شيله وجرّب تاني');
          }
          if (r.stock != null && iq > Number(r.stock)) {
            throw new Error('الكمية أكبر من المتاح في: ' + (it.name || '') + ' — قلّلها وجرّب تاني');
          }
          var fl = (Number(r.price) || 0) * (1 + (iq - 1) * 0.93) / iq;
          if (Number(it.price) < fl - 0.01) throw new Error('سعر منتج في السلة اتغيّر — حدّث الصفحة وجرّب تاني');
          cbCap += (Number(r.cashback) || 0) * iq;
        });
        /* سقف الكاش باك لبنود المتجر بس؛ بنود الكتالوج بتتغطى تحت */
        var catalogItems = items.filter(function (it) { return it && it.uid && !/^mkp:/.test(String(it.uid)); });
        if (!catalogItems.length && Number(row.cashback_amount) > cbCap) row.cashback_amount = cbCap;
        return row;
      }).then(function (r2) {
        /* كمّل تحقق بنود الكتالوج لو السلة مخلوطة */
        var rest = items.filter(function (it) { return it && it.uid && !/^mkp:/.test(String(it.uid)); });
        if (!rest.length) return r2;
        return revalidateCatalogItems(rest, row);
      });
    }
    return revalidateCatalogItems(items, row);
  }
  function revalidateCatalogItems(items, row) {
    var uids = [];
    items.forEach(function (it) { if (it && it.uid) uids.push(String(it.uid)); });
    var single = String(row.product_id || '');
    var isCatalogSingle = single && !/^(cart:|lp:|mkp:)/.test(single) && row.market_price == null && items.length <= 1;
    if (isCatalogSingle && uids.indexOf(single) < 0) uids.push(single);
    if (!uids.length) return Promise.resolve(row);
    return rpc('public_products', { p_limit: 600, p_offset: 0, p_q: null }).then(function (rows) {
      rows = (Array.isArray(rows) ? rows : []).filter(function (r) { return uids.indexOf(String(r.uid)) >= 0; });
      var byUid = {};
      (rows || []).forEach(function (r) { byUid[String(r.uid)] = r; });
      function floorOf(r, qty) {
        var base = Number(r.price_num) || 0, floor = base;
        (Array.isArray(r.qty_offers) ? r.qty_offers : []).forEach(function (t) {
          if (Number(t.qty) === Number(qty) && Number(t.price) > 0) floor = Math.min(floor, Number(t.price));
        });
        return floor;
      }
      if (isCatalogSingle && byUid[single] && Number(byUid[single].price_num) > 0) {
        var r0 = byUid[single];
        var qty0 = Math.max(1, Number(row.qty) || 1);
        var floor0 = floorOf(r0, qty0);
        /* أوردر لوحة المسوّق: unit_price متوسط بعد خصم كمية 7% */
        if (items.length >= 1) floor0 = floor0 * (1 + (qty0 - 1) * 0.93) / qty0;
        if (Number(row.unit_price) < floor0 - 0.01) {
          throw new Error('سعر المنتج اتغيّر — حدّث الصفحة وجرّب تاني');
        }
        var cbCap = Math.max(0, Number(r0.cashback) || 0) * qty0;
        if (Number(row.cashback_amount) > cbCap) row.cashback_amount = cbCap;
        return row;
      }
      var delta = 0, cbCapTotal = 0, sawCatalog = false;
      items.forEach(function (it) {
        var r = it && byUid[String(it.uid)];
        if (!r || !(Number(r.price_num) > 0)) return;
        sawCatalog = true;
        var iq = Math.max(1, Number(it.qty) || 1);
        var iFloor = floorOf(r, iq) * (1 + (iq - 1) * 0.93) / iq;
        if (Number(it.price) < iFloor - 0.01) {
          delta += (iFloor - Number(it.price)) * iq;
          it.price = Math.round(iFloor * 100) / 100;
        }
        cbCapTotal += Math.max(0, Number(r.cashback) || 0) * iq;
      });
      if (delta > 0) row.total = Math.round((Number(row.total) + delta) * 100) / 100;
      if (sawCatalog && Number(row.cashback_amount) > cbCapTotal) row.cashback_amount = cbCapTotal;
      return row;
    }).catch(function (e) {
      if (e && /سعر المنتج اتغيّر/.test(e.message || '')) throw e;
      return row; /* فشل التحقق المحلي مش بيوقف الطلب؛ السيرفر بيتحقق قبل الحفظ */
    });
  }

  function createOrder(o) {
    var u = user();
    var row = {
      user_email: (u && u.email) || (o.email || 'guest@store'),
      platform: o.platform || 'store',
      product_id: o.key || o.product_id || '',
      pname: o.name,
      qty: o.qty || 1,
      unit_price: o.price || 0,
      ship_fee: o.shipping || 0,
      total: o.total || 0,
      customer_name: o.customer_name || o.name_customer || '',
      customer_phone: o.phone || '',
      city: o.city || o.gov || '',
      gov: o.gov || '',
      address: o.address || '',
      note: o.note || '',
      color: o.color ? String(o.color).slice(0, 40) : null,
      size: o.size ? String(o.size).slice(0, 40) : null,
      image_url: o.image_url || null,
      market_price: o.market_price != null ? o.market_price : null,
      markup: o.markup || 0,
      commission: o.commission || 0,
      comm_unit: o.comm_unit == null || o.comm_unit === '' ? null : (Number(o.comm_unit) || 0),
      cashback_mode: o.cashback_mode || 'self',
      cashback_amount: Number(o.cashback_amount) || 0,
      cb_pay_info: o.cb_pay_info ? String(o.cb_pay_info).trim() : null,
      order_group: o.order_group || null,
      items: Array.isArray(o.items) ? o.items : [],
      marketer_ref: o.ref || refCode() || null,
      visitor_id: visitorId(),
      idempotency_key: o.idempotency_key || ('ord-' + visitorId() + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,10)),
      status: 'جديد'
    };
    return ping().then(function (mode) {
      if (mode === 'demo') {
        /* مفيش نجاح وهمي: الاتصال واقع = الطلب ما اتسجلش */
        throw new Error('الاتصال مقطوع دلوقتي والطلب ما اتسجلش — اتأكد من النت وجرّب تاني، طلبك لسه ما اتبعتش.');
      }
      /* لو السكيما ناقصة عمود، منخليش الأوردر يضيع: نشيل العمود ونجرّب تاني */
      var attempt = function (r, left) {
        return rpc('create_order_rpc', { p_row: r }).then(function (res) { return [res]; })
          .catch(function (e) {
            var msg = String((e && e.message) || e || '');
            var m = msg.match(/['"]([a-zA-Z_][a-zA-Z0-9_]*)['"]\s+column/i) ||
                    msg.match(/column\s+['"]?([a-zA-Z_][a-zA-Z0-9_]*)['"]?\s+does not exist/i) ||
                    msg.match(/Could not find the '([a-zA-Z_][a-zA-Z0-9_]*)' column/i);
            if (m && left > 0 && Object.prototype.hasOwnProperty.call(r, m[1])) {
              delete r[m[1]];
              return attempt(r, left - 1);
            }
            throw e;
          });
      };
      return revalidateOrder(o, row).then(function () { return attempt(row, 6); })
        .then(function (res) {
          var saved = (res && res[0]) || row;
          // تسجيل الحدث في نظام التحليلات القديم (اختياري — لو فشل مش بيوقف الطلب)
          fetch(CONFIG.url + '/rest/v1/rpc/track_event_rpc', {
            method: 'POST',
            headers: headers({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
              p_type: 'order', p_visitor_id: visitorId(), p_product_id: row.product_id || null,
              p_marketer_id: row.marketer_ref || null, p_referrer: location.href
            })
          }).catch(function () {});
          return { row: saved, demo: false };
        });
    });
  }

  function mapOrder(o) {
    return {
      code: o.id ? ('DS-' + o.id) : (o.order_no ? 'DS-' + o.order_no : ''),
      customer_name: o.customer_name,
      total: o.total,
      status: o.status,
      created_at: o.created_at,
      items: (Array.isArray(o.items) && o.items.length) ? o.items : [{ name: o.pname, qty: o.qty, price: o.unit_price }],
      order_group: o.order_group || '',
      mk_confirmed: !!o.mk_confirmed,
      mk_confirmed_at: o.mk_confirmed_at || null,
      mk_ship_liability: Number(o.mk_ship_liability || 0),
      ship_eta_days: o.ship_eta_days == null ? null : Number(o.ship_eta_days),
      ship_fee: Number(o.ship_fee || 0),
      cashback_mode: o.cashback_mode || 'self',
      cashback_amount: o.cashback_amount || 0,
      cb_pay_info: o.cb_pay_info || '',
      comm_unit: o.comm_unit == null ? null : (Number(o.comm_unit) || 0),
      pname: o.pname || '',
      qty: o.qty || 1,
      unit_price: o.unit_price || 0,
      city: o.city || '',
      phone: o.customer_phone || '',
      ref: o.marketer_ref || '',
      commission: o.commission || 0,
      markup: o.markup || 0,
      id: o.id || '',
      order_no: o.order_no || null,
      status_reason: o.status_reason || '',
      ship_fee: o.ship_fee || 0,
      address: o.address || '',
      note: o.note || '',
      gov: o.gov || o.city || ''
    };
  }

  function myOrders() {
    var u = user();
    if (!u) return Promise.resolve([]);
    return ping().then(function (mode) {
      if (mode === 'demo') throw new Error('الاتصال بالسيرفر مقطوع — مقدرناش نحمّل الطلبات');
      return myProfile().then(function (p) {
        if (!p || !p.ref_code) return [];
        return rest('orders?select=*&marketer_ref=eq.' + encodeURIComponent(p.ref_code) +
          '&order=created_at.desc&limit=200').then(function (rows) {
          return (rows || []).map(mapOrder);
        });
      });
    });
  }

  function myStats() {
    var u = user();
    if (!u) return Promise.resolve(null);
    var empty = { orders_count: 0, orders_total: 0, delivered_count: 0, earned: 0, pending: 0, clicks: 0 };
    return ping().then(function (mode) {
      if (mode === 'demo') throw new Error('الاتصال بالسيرفر مقطوع — مقدرناش نحمّل إحصائياتك');
      return Promise.all([myProfile(), myOrders()]).then(function (r) {
        var p = r[0] || {}, os = r[1] || [];
        return {
          orders_count: p.orders_count != null ? Number(p.orders_count) : os.length,
          orders_total: os.reduce(function (a, o) { return a + (Number(o.total) || 0); }, 0),
          delivered_count: os.filter(function (o) { return o.status === 'تم التسليم' || o.status === 'delivered'; }).length,
          earned: (Number(p.confirmed_commission) || 0) + (Number(p.paid_commission) || 0),
          pending: Number(p.pending_commission) || 0,
          clicks: Number(p.clicks_count) || 0
        };
      });
    });
  }

  var COMM_STATUS = {
    pending: 'قيد المراجعة', confirmed: 'معتمدة', paid: 'مدفوعة', cancelled: 'ملغية'
  };

  function myCommissions() {
    var u = user();
    if (!u) return Promise.resolve([]);
    return ping().then(function (mode) {
      if (mode === 'demo') throw new Error('الاتصال بالسيرفر مقطوع — مقدرناش نحمّل العمولات');
      return myProfile().then(function (p) {
        if (!p || !p.ref_code) return [];
        return rest('commissions?select=id,order_id,amount,status,type,created_at&marketer_ref=eq.' +
          encodeURIComponent(p.ref_code) + '&order=created_at.desc&limit=100')
          .then(function (rows) {
            return (rows || []).map(function (c) {
              return { order_id: c.order_id, amount: c.amount, status: c.status,
                       status_ar: COMM_STATUS[c.status] || c.status, type: c.type };
            });
          });
      });
    });
  }

  /* تعليم الإشعارات كمقروءة (كلها أو واحد) */
  function notifsRead(id) {
    var body = (id == null) ? {} : { p_id: Number(id) };
    return rpc('my_notifs_read', body);
  }
  /* الأدمن: إشعار لكل المسوّقين أو لواحد بعينه */
  function adminNotify(title, body, email) {
    return rpc('admin_notify', {
      p_title: String(title || ''),
      p_body: body == null ? '' : String(body),
      p_email: email ? String(email) : null
    });
  }

  function myNotifs() {
    var u = user();
    if (!u || !u.email) return Promise.resolve([]);
    return ping().then(function (mode) {
      if (mode === 'demo') throw new Error('الاتصال بالسيرفر مقطوع — مقدرناش نحمّل الإشعارات');
      /* الإشعارات بقت من دالة آمنة: بترجّع إشعارات الحساب الحالي بس (كل مسوّق لوحده) */
      return rpc('my_notifs', { p_limit: 50 }).then(function (rows) {
        if (rows && rows.length !== undefined) return rows;
        return [];
      }).catch(function (e) {
        return rest('notifications?select=id,title,body,read,created_at,link&user_email=eq.' +
          encodeURIComponent(u.email) + '&order=created_at.desc&limit=50');
      });
    });
  }

  /* ---------------- Auth ---------------- */
  function authCall(path, body) {
    return fetch(CONFIG.url + '/auth/v1/' + path, {
      method: 'POST',
      headers: { apikey: CONFIG.anon, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.text().then(function (t) {
        var d = null;
        try { d = t ? JSON.parse(t) : null; } catch (e) { d = t; }
        if (!r.ok) {
          var m = (d && (d.error_description || d.msg || d.message)) || ('HTTP ' + r.status);
          if (/Invalid login credentials/i.test(m)) m = 'الإيميل أو كلمة السر غلط';
          if (/Email not confirmed/i.test(m)) m = 'الإيميل مش متأكد منه — راجع بريدك';
          throw new Error(m);
        }
        return d;
      });
    });
  }

  function signIn(email, pass, remember) {
    var keep = remember !== false;
    return ping().then(function (mode) {
      if (mode === 'demo') { clearSession(); throw new Error('الاتصال بالسيرفر مقطوع — مقدرناش نسجّل دخولك، اتأكد من النت وجرّب تاني'); }
      return authCall('token?grant_type=password', { email: email, password: pass }).then(function (d) {
        var s = { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at || (Math.floor(Date.now() / 1000) + (Number(d.expires_in) || 3600)), user: d.user };
        setSession(s, keep);
        return s;
      });
    });
  }

  function signUp(email, pass, name, phone, extra) {
    extra = extra || {};
    return ping().then(function (mode) {
      if (mode === 'demo') { clearSession(); throw new Error('الاتصال بالسيرفر مقطوع — الحساب ما اتعملش، اتأكد من النت وجرّب تاني'); }
      return authCall('signup', { email: email, password: pass, data: {
        full_name: name, phone: phone || '', whatsapp: extra.whatsapp || '',
        gov: extra.gov || '', city: extra.city || '',
        account_type: extra.account_type === 'marketer' ? 'marketer' : (extra.account_type === 'customer' ? 'customer' : ''),
        parent_ref: extra.parent_ref || '' } })
        .then(function (d) {
          if (d && d.access_token) {
            setSession({ access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at || (Math.floor(Date.now() / 1000) + (Number(d.expires_in) || 3600)), user: d.user });
          }
          return d;
        });
    });
  }

  /* ---------------- الدخول/التسجيل بجوجل (OAuth) ---------------- */
  /* إعدادات المصادقة من السيرفر — بنعرف منها إذا مزوّد جوجل مفعّل ولا لأ */
  var settingsCache = null;
  function authSettings() {
    if (settingsCache) return Promise.resolve(settingsCache);
    return fetch(CONFIG.url + '/auth/v1/settings', {
      headers: { apikey: CONFIG.anon, Authorization: 'Bearer ' + CONFIG.anon }
    }).then(function (r) { return r.json(); }).then(function (j) {
      settingsCache = j || {};
      return settingsCache;
    }).catch(function () { return {}; });
  }
  function googleReady() {
    return authSettings().then(function (st) {
      var ext = (st && st.external) || {};
      return !!(ext.google || ext.google_enabled);
    });
  }
  function siteBase() {
    return location.origin + location.pathname.replace(/[^/]*$/, '');
  }
  function oauthNextKey() { return 'ds_oauth_next'; }
  /* إعادة توجيه next: صفحات داخلية معروفة بس — أي رابط خارجي أو
     javascript: أو //host بيترفض ويرجع فاضي (الواجهة تروح للرئيسية/الحساب). */
  var NEXT_OK = ['index.html','products.html','category.html','product.html','cart.html',
    'wishlist.html','account.html','marketer.html','admin.html','order.html','order-view.html',
    'cash.html','support.html','affiliate.html','how.html','shop.html','l.html','terms.html',
    'privacy.html','returns.html'];
  function safeNext(v) {
    var s = String(v || '').trim();
    if (!s || s.indexOf('\\') >= 0) return '';
    var m = /^(?:\.\/)?([a-z0-9-]+\.html)(\?[^#]*)?(#[a-z0-9_-]*)?$/i.exec(s);
    if (!m || NEXT_OK.indexOf(m[1].toLowerCase()) < 0) return '';
    return m[1].toLowerCase() + (m[2] || '') + (m[3] || '');
  }
  /* اللينك اللي جوجل هيرجعنا عليه: login.html (نفس المجلد) */
  function googleUrl(next) {
    next = safeNext(next);
    /* ثبّت الرجوع على الدومين الحالي الرسمي بدل أي دومين استضافة قديم أو موقوف. */
    var back = CANON + '/login.html?google=1';
    if (next) back += '&next=' + encodeURIComponent(next);
    return CONFIG.url + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(back);
  }
  /* بيمسك أي هاش فيه توكن (رجوع من جوجل) ويحوّله لجلسة محفوظة */
  function adoptHashSession() {
    var h = String(location.hash || '').replace(/^#/, '');
    if (!h) return Promise.resolve(null);
    var p = {};
    h.split('&').forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i > 0) p[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' '));
    });
    if (!p.access_token) {
      if (p.error) {
        var msg = p.error_description || p.error;
        if (/provider is not enabled|not enabled|unsupported provider/i.test(msg)) msg = 'الدخول بجوجل مش مفعّل دلوقتي — استخدم الإيميل وكلمة السر، أو كلّم صاحب الموقع يفعّله.';
        try { localStorage.setItem('ds_oauth_err', msg); } catch (e) {}
        try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      }
      return Promise.resolve(null);
    }
    var s = {
      access_token: p.access_token,
      refresh_token: p.refresh_token || null,
      expires_at: Number(p.expires_at) || (p.expires_in ? (Math.floor(Date.now() / 1000) + Number(p.expires_in)) : null),
      user: null
    };
    return fetch(CONFIG.url + '/auth/v1/user', {
      headers: { apikey: CONFIG.anon, Authorization: 'Bearer ' + s.access_token }
    }).then(function (r) { return r.json(); }).then(function (u) {
      if (u && u.id) s.user = u;
    }).catch(function () {}).then(function () {
      setSession(s, true);
      profileCache = null;
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      return s;
    });
  }
  /* تحديث بيانات المستخدم (بنستخدمها لتسجيل كود التيم على حساب جوجل) */
  function updateUserMeta(data) {
    var s = getSession();
    if (!s || !s.access_token) return Promise.reject(new Error('سجّل دخول الأول'));
    return fetch(CONFIG.url + '/auth/v1/user', {
      method: 'PUT',
      headers: { apikey: CONFIG.anon, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: data || {} })
    }).then(function (r) { return r.text(); }).then(function (t) {
      var updated = null;
      try { updated = JSON.parse(t); } catch (e) {}
      /* حدّث نسخة الجلسة فورًا؛ وإلا تظل metadata القديمة (customer) تغلب نوع الحساب المحفوظ محليًا. */
      var s = getSession();
      if (s && s.user) {
        s.user = updated && updated.id ? updated : s.user;
        s.user.user_metadata = Object.assign({}, (s.user.user_metadata || {}), data || {});
        setSession(s);
      }
      return updated;
    }).catch(function () { return null; });
  }
  /* زرار «كمّل بجوجل» — بيرجع رسالة عربية لو المزوّد مش مفعّل */
  function signInWithGoogle(next) {
    next = safeNext(next);
    try { localStorage.setItem(oauthNextKey(), String(next || '')); } catch (e) {}
    return googleReady().then(function (ok) {
      if (!ok) throw new Error('الدخول بجوجل مش مفعّل على السيرفر دلوقتي — استخدم الإيميل وكلمة السر، وصاحب الموقع يفعّله من إعدادات Supabase.');
      location.href = googleUrl(next);
      return true;
    });
  }
  function oauthError() {
    var v = null;
    try { v = localStorage.getItem('ds_oauth_err'); } catch (e) {}
    if (v) { try { localStorage.removeItem('ds_oauth_err'); } catch (e) {} }
    return v;
  }
  function oauthNext() {
    var v = '';
    try { v = localStorage.getItem(oauthNextKey()) || ''; localStorage.removeItem(oauthNextKey()); } catch (e) {}
    return safeNext(v);
  }

  /* ---------------- بانر الحالة ---------------- */
  function banner() {
    /* مفيش بانر معاينة خلاص — الصفحة بتشتغل عادي من غير أي رسالة */
    var el = document.getElementById('sbBanner');
    if (el) { el.hidden = true; el.innerHTML = ''; }
  }

  /* ---------------- خصم الكمية: 7% من القطعة التانية ---------------- */
  function qtyTotal(price, qty, pct) {
    var p = Number(price) || 0, q = Math.max(1, Number(qty) || 1);
    var off = pct == null ? 7 : Number(pct);
    return p + (q - 1) * p * (1 - off / 100);
  }
  function qtyLine(price, qty, pct) {
    var p = Number(price) || 0, q = Math.max(1, Number(qty) || 1);
    var total = qtyTotal(p, q, pct);
    return { total: total, full: p * q, save: p * q - total };
  }

  /* ---------------- أسعار الشحن ---------------- */
  function shippingRates() {
    return ping().then(function (mode) {
      if (mode === 'demo') throw new Error('الاتصال بالسيرفر مقطوع — مقدرناش نحمّل أسعار الشحن');
      return rest('shipping_rates?select=gov,price,days&order=price.asc');
    });
  }

  /* ---------------- تيم/ليدر ---------------- */
  function teamMembers() {
    return myProfile().then(function (p) {
      if (!p || !p.ref_code) return [];
      return rest('marketers?select=email,name,ref_code,parent_ref,orders_count,pending_commission,confirmed_commission,paid_commission,created_at&parent_ref=eq.' +
        encodeURIComponent(p.ref_code) + '&order=created_at.desc&limit=200').catch(function () { return []; });
    });
  }

  function teamStats() {
    return ping().then(function (mode) {
      if (mode === 'demo') throw new Error('الاتصال بالسيرفر مقطوع — مقدرناش نحمّل بيانات الفريق');
      return fetch(CONFIG.url + '/rest/v1/rpc/team_stats', {
        method: 'POST', headers: headers({ 'Content-Type': 'application/json' }), body: '{}'
      }).then(function (r) {
        if (!r.ok) throw new Error('مقدرناش نحمّل بيانات الفريق (HTTP ' + r.status + ')');
        return r.json();
      });
    });
  }

  /* ---------------- الـAI (مفتاح محفوظ في القاعدة، مش ظاهر لأي زمن) ---------------- */
  /* نداء بمهلة قصوى: أي fetch يعلّق بيتلغي بدل ما يجمّد الواجهة للأبد */
  function aiFetch(url, body, ms) {
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, ms || 12000) : null;
    var opts = {
      method: 'POST', headers: headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body || {})
    };
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(url, opts).then(function (r) {
      if (timer) clearTimeout(timer);
      return r;
    }, function (e) {
      if (timer) clearTimeout(timer);
      throw e;
    });
  }
  function aiChat(prompt, max) {
    return ping().then(function (mode) {
      if (mode === 'demo') return '';
      return aiFetch(CONFIG.url + '/rest/v1/rpc/ai_chat',
        { p_prompt: prompt, p_max: max || 400 }, 60000)
      .then(function (r) { return r.text(); }).then(function (t) {
        try { var v = JSON.parse(t); return typeof v === 'string' ? v : ''; } catch (e) { return ''; }
      }).catch(function () { return ''; });
    });
  }
  /* ---------------- مساعد المسوّق: أسئلة وأجوبة + لينك قصير ---------------- */
  function allFaq() {
    return rpc('bot_faq_all', {}).then(function (v) { return Array.isArray(v) ? v : []; })
      .catch(function () { return []; });
  }
  function adminFaqList() {
    return rpc('admin_faq_list', {}).then(function (v) { return Array.isArray(v) ? v : []; });
  }
  function adminSaveFaq(o) {
    return rpc('admin_save_faq', {
      p_q: String((o && o.q) || ''), p_a: String((o && o.a) || ''),
      p_keywords: String((o && o.keywords) || ''), p_sort: Number((o && o.sort) || 100),
      p_id: (o && o.id) || null, p_active: (o && o.active) !== false
    });
  }
  function adminToggleFaq(id, active) {
    return rpc('admin_toggle_faq', { p_id: id, p_active: !!active });
  }
  function productByCode(code) {
    return rpc('product_by_code', { p_code: String(code || '') }).catch(function () { return null; });
  }

  /* ---------------- المحفظة والسحوبات ---------------- */
  /* ---------------- عملاء المسوّق + تفاصيل الأوردر والشات ---------------- */
  function myCustomers() { return rpc('my_customers', {}).catch(function () { return []; }); }
  function customerSave(o) {
    o = o || {};
    return rpc('my_customer_save', { p_phone: String(o.phone || ''), p_name: o.name == null ? null : String(o.name),
      p_note: o.note == null ? null : String(o.note) });
  }
  function orderDetail(id) { return rpc('order_detail', { p_id: Number(id) }); }
  function orderMsgSend(id, body) { return rpc('order_message_send', { p_id: Number(id), p_body: String(body || '') }); }
  function adminUnreadMsgs() { return rpc('admin_unread_msgs', {}); }

  /* ---------------- متجر المسوّق + صفحات الهبوط ---------------- */
  function myStore() { return rpc('my_store', {}); }
  function storeSave(o) {
    o = o || {};
    return rpc('my_store_save', { p_name: o.name == null ? null : String(o.name),
      p_tagline: o.tagline == null ? null : String(o.tagline),
      p_support_phone: o.support_phone == null ? null : String(o.support_phone),
      p_support_wa: o.support_wa == null ? null : String(o.support_wa),
      p_theme: o.theme == null ? null : String(o.theme) });
  }
  /* فوتر المتجر + بيكسل الإعلانات (متجر المسوّق) */
  function storeExtras(footer, pixels) {
    return rpc('my_store_extras', {
      p_footer: footer === undefined ? null : (footer === null ? {} : footer),
      p_pixels: pixels === undefined ? null : (pixels === null ? {} : pixels)
    });
  }
  /* بيكسل صفحة هبوط معيّنة */
  function landingPixels(id, px) {
    return rpc('my_landing_pixels', { p_id: Number(id), p_pixels: px || {} });
  }
  function productSave(o) {
    o = o || {};
    return rpc('my_product_save', {
      p_id: o.id ? Number(o.id) : null,
      p_name: o.name == null ? null : String(o.name),
      p_price: o.price == null || o.price === '' ? null : Number(o.price),
      p_old_price: o.old_price == null || o.old_price === '' ? null : Number(o.old_price),
      p_image_url: o.image_url == null ? null : String(o.image_url),
      p_description: o.description == null ? null : String(o.description),
      p_color: o.color == null ? null : String(o.color),
      p_active: o.active == null ? null : !!o.active,
      p_images: Array.isArray(o.images) ? o.images : null,
      p_stock: o.stock == null || o.stock === '' ? null : Number(o.stock),
      p_bullets: Array.isArray(o.bullets) ? o.bullets : null,
      p_source_uid: o.source_uid == null ? null : String(o.source_uid)
    });
  }
  function productDelete(id) { return rpc('my_product_delete', { p_id: Number(id) }); }
  /* مكان المنتج في متجر المسوّق: latest | best | viewed */
  function productPlace(id, place) {
    return rpc('my_product_place', { p_id: Number(id), p_place: String(place || 'latest') });
  }
  /* إحصائيات المتجر وصفحات الهبوط: مشاهدات/طلبات/مبيعات */
  function myStoreStats() { return rpc('my_store_stats', {}).then(function (v) { return v || {}; }); }
  /* تسجيل مشاهدة — مش بيوقف الصفحة لو فشل */
  function storeView(ref, kind, id) {
    var r = String(ref || '').trim();
    if (!r) return Promise.resolve(null);
    return rpc('store_view', { p_ref: r, p_kind: kind || 'store', p_id: id == null ? null : Number(id) })
      .catch(function () { return null; });
  }
  function storeMedia(images, banner) {
    return rpc('my_store_media', {
      p_images: images === undefined ? null : (images || []),
      p_banner: banner === undefined ? null : (banner || [])
    });
  }
  function adminCustomers(q) {
    return rpc('admin_customers', { p_query: q == null || q === '' ? null : String(q) })
      .then(function (v) { return v || []; });
  }
  /* ---------------- الأدمن: تحكّم كامل ---------------- */
  function amIAdmin() {
    return rpc('am_i_admin').then(function (v) { return v === true || v === 'true'; }).catch(function () { return false; });
  }
  function adminProduct(uid) { return rpc('admin_product', { p_uid: uid }); }
  function adminProductSave(uid, data) {
    return rpc('admin_product_save', { p_uid: uid || null, p: data || {} });
  }
  function adminProductDelete(uid) { return rpc('admin_product_delete', { p_uid: uid }); }
  /* علامة «مسوّق متأكد» — بتتحط مرة واحدة بعد التحقق من السيرفر، والواجهة بتعتمد عليها */
  var _mktOk = null;
  function isMktConfirmed() { return _mktOk === true; }
  function confirmMarketer() {
    if (_mktOk !== null) return Promise.resolve(_mktOk);
    return isMarketer().then(function (yes) {
      _mktOk = !!yes;
      try { document.body.classList.toggle('is-mkt', _mktOk); } catch (e) {}
      if (_mktOk && accountType() !== 'marketer') {
        setAccountType('marketer');
        updateUserMeta({ account_type: 'marketer' }).catch(function () {});
      }
      return _mktOk;
    }).catch(function () { _mktOk = false; return false; });
  }
  function isMarketer() {
    return rpc('am_i_marketer').then(function (v) { return v === true || v === 'true'; }).catch(function () { return false; });
  }
  /* بنبعت الخطأ للوحة عشان تعرضه بدل ما الصفحة تفضل فاضية */
  function adminOverview() { return rpc('admin_overview', {}).then(function (v) { return v || {}; }); }
  function adminStores() { return rpc('admin_stores', {}).then(function (v) { return v || []; }); }
  function adminLandings() { return rpc('admin_landings', {}).then(function (v) { return v || []; }); }
  function adminOrdersFull() { return rpc('admin_orders_full', {}).then(function (v) { return v || []; }); }
  function adminProductsImport(rows) { return rpc('admin_products_import', { p_rows: rows || [] }); }
  function adminUsersList(q) { return rpc('admin_users_list', { p_query: q == null || q === '' ? null : String(q) }).then(function (v) { return v || []; }); }
  function adminUserSave(o) {
    o = o || {};
    return rpc('admin_user_save', {
      p_email: o.email || '', p_phone: o.phone || '', p_name: o.name || '',
      p_password: o.password || '', p_is_admin: !!o.is_admin
    });
  }
  function adminUserDelete(email) { return rpc('admin_user_delete', { p_email: email }); }

  function adminMarketers(q) {
    return rpc('admin_marketers', { p_query: q == null || q === '' ? null : String(q) }).then(function (v) { return v || []; });
  }
  function adminMarketerDelete(email) { return rpc('admin_marketer_delete', { p_email: email }); }
  function adminOrderDelete(id) { return rpc('admin_order_delete', { p_id: Number(id) }); }

  function landingSave(o) {
    o = o || {};
    return rpc('my_landing_save', {
      p_id: o.id ? Number(o.id) : null,
      p_product_id: o.product_id ? Number(o.product_id) : null,
      p_title: o.title == null ? null : String(o.title),
      p_headline: o.headline == null ? null : String(o.headline),
      p_sub: o.sub == null ? null : String(o.sub),
      p_price: o.price == null || o.price === '' ? null : Number(o.price),
      p_old_price: o.old_price == null || o.old_price === '' ? null : Number(o.old_price),
      p_image_url: o.image_url == null ? null : String(o.image_url),
      p_bullets: Array.isArray(o.bullets) ? o.bullets : null,
      p_offer_text: o.offer_text == null ? null : String(o.offer_text),
      p_discount_pct: o.discount_pct == null || o.discount_pct === '' ? null : Number(o.discount_pct),
      p_active: o.active == null ? null : !!o.active,
      p_wa_phone: o.wa_phone == null ? null : String(o.wa_phone),
      p_gallery: Array.isArray(o.gallery) ? o.gallery : null,
      p_video_url: o.video_url == null ? null : String(o.video_url),
      p_features: Array.isArray(o.features) ? o.features : null,
      p_qty_offers: Array.isArray(o.qty_offers) ? o.qty_offers : null
    });
  }
  function landingDelete(id) { return rpc('my_landing_delete', { p_id: Number(id) }); }
  function normStock(x) { if (Array.isArray(x)) { x.forEach(normStock); return x; } if (x && typeof x === 'object') { if (x.stock == null && ('in_stock' in x || 'stock_state' in x)) x.stock = (x.in_stock === false || x.stock_state === 'out' ? 0 : (x.stock_state === 'low' ? 5 : 999)); Object.keys(x).forEach(function (k) { normStock(x[k]); }); } return x; }
  function shopPublic(code) { return rpc('shop_public', { p_code: String(code || '') }).then(normStock); }
  function landingPublic(code) { return rpc('landing_public', { p_code: String(code || '') }).then(normStock); }

  function myWallet() { return rpc('my_wallet', {}); }
  /* جولة 59: ملخص الفلوس الأوتوماتيكي (يومي/شهري/سنوي + كاش باك) */
  function myMoneySummary() { return rpc('my_money_summary', {}); }
  function custMoneySummary() { return rpc('cust_money_summary', {}); }
  function myBonus() { return rpc('my_bonus', {}); }
  function bonusTiers() { return rpc('bonus_tiers_list', {}).then(function (v) { return v || []; }); }
  function requestPayout(amount, method, account, accountName) {
    return rpc('request_payout', { p_amount: Number(amount) || 0, p_method: method || '',
                                   p_account: account || '', p_account_name: accountName || null });
  }
  function myPayouts() { return rpc('my_payouts', {}).then(function (v) { return v || []; }); }
  function savePayment(o) {
    o = o || {};
    return rpc('my_save_payment', { p_wallet: o.wallet || '', p_instapay: o.instapay || '',
                                    p_bank: o.bank || '', p_bank_name: o.bankName || '', p_holder: o.holder || '' });
  }
  function adminPayouts() { return rpc('admin_payouts', {}).then(function (v) { return v || []; }); }
  function adminSetPayout(id, status, note) {
    return rpc('admin_set_payout', { p_id: id, p_status: status, p_note: note || null });
  }

  /* ---------------- إدارة المنتجات والأقسام (أدمن) ---------------- */
  function adminCheck() { return rpc('am_i_admin', {}).then(function (ok) { if (!ok) throw new Error('not admin'); return true; }); }
  function adminProducts(q) { return rpc('admin_products', { p_query: q || null }).then(function (v) { return v || []; }); }
  function adminUpdateProduct(o) {
    o = o || {};
    return rpc('admin_update_product', {
      p_uid: o.uid, p_name: o.name == null ? null : String(o.name),
      p_price: o.price == null ? null : Number(o.price),
      p_stock: o.stock == null ? null : Number(o.stock),
      p_commission: o.commission == null ? null : Number(o.commission),
      p_cashback: o.cashback == null ? null : Number(o.cashback),
      p_category: o.category == null ? null : String(o.category),
      p_active: o.active == null ? null : !!o.active
    });
  }
  /* خصم على منتج: السعر الجديد + السعر قبل الخصم (0 = شيل الخصم) */
  function adminSetDiscount(o) {
    o = o || {};
    return rpc('admin_set_discount', {
      p_uid: o.uid,
      p_price: o.price == null || o.price === '' ? null : Number(o.price),
      p_old_price: o.old_price == null || o.old_price === '' ? null : Number(o.old_price)
    });
  }
  /* عروض الكمية على منتج: [{qty:2, price:550}, ...] */
  function adminSetQtyOffers(uid, offers) {
    return rpc('admin_set_qty_offers', {
      p_uid: String(uid || ''),
      p_offers: Array.isArray(offers) ? offers : []
    });
  }
  function adminDeleteCategory(key) { return rpc('admin_delete_category', { p_key: key }); }
  function adminRenameCategory(key, label) { return rpc('admin_rename_category', { p_key: key, p_label: label }); }

  /* ---------------- AI غير متزامن (start + poll) ---------------- */
  function aiChatStart(prompt, max) {
    return aiFetch(CONFIG.url + '/rest/v1/rpc/ai_chat_start',
      { p_prompt: String(prompt || ''), p_max: max || 400 }, 15000)
    .then(function (r) { return r.text(); }).then(function (t) {
      try { return JSON.parse(t) || {}; } catch (e) { return { error: 'رد غير مفهوم من السيرفر' }; }
    }).catch(function (e) { return { error: 'مش قادر أوصل للمساعد — اتأكد من النت وجرّب تاني' }; });
  }
  function aiChatPoll(id) {
    return aiFetch(CONFIG.url + '/rest/v1/rpc/ai_chat_poll', { p_id: id }, 10000)
    .then(function (r) { return r.text(); }).then(function (t) {
      try { return JSON.parse(t) || {}; } catch (e) { return { status: 'pending' }; }
    }).catch(function (e) { return { status: 'pending' }; }); /* قطع لحظي = كمّل استطلاع، مش خطأ نهائي */
  }
  /* بيرجع نص الرد، أو رسالة بادئة بـ⚠️ لو حصل خطأ.
     مضمون إنه مايقفش: سقف زمني ~24 ثانية، وبعدها محاولة تانية سريعة لو الفشل جه بدرّي. */
  /* جولة 59: تنضيف أي اسم موديل أو تفاصيل تقنية من رد المساعد */
  function aiClean(t) {
    var out = String(t == null ? '' : t);
    out = out.replace(/\b(gemini|llama|meta-llama|qwen|deepseek|mistral|mixtral|phi|gpt|claude|gemma|openrouter|gemini-flash|flash-latest)[-\w.:/]*/gi, '');
    out = out.replace(/الموديل/g, 'المساعد').replace(/\bmodel\b/gi, '');
    out = out.replace(/[ \t]{2,}/g, ' ').replace(/\s+([،.!؟])/g, '$1').replace(/^[\s:،-]+/, '');
    return out.trim();
  }
  function aiAsk(prompt, max, onTick) {
    var p = String(prompt == null ? '' : prompt);
    if (!p.trim()) return Promise.resolve('⚠️ السؤال فاضي');
    function attempt() {
      var startedAt = Date.now();
      return aiChatStart(p, max).then(function (st) {
        if (!st || st.error) return { error: (st && st.error) || 'مش قادر أبدأ الطلب', quick: Date.now() - startedAt < 6000 };
        /* رد من الكاش → فوري من غير polling */
        if (st.cached && st.text) return { text: st.text };
        return new Promise(function (resolve) {
          /* سلسلة الموديلات على السيرفر ممكن تاخد ~50 ثانية لما موديل يعلّق
             ويتبدل ببديل، فالمهلة 105 ثواني بدل 45 اللي كانت بتقطع الرد قبل ما يوصل */
          var tries = 0, deadline = Date.now() + 105000, wait = 900;
          function tick() {
            tries++;
            aiChatPoll(st.id).then(function (res) {
              if (res && res.status === 'done' && res.text) return resolve({ text: res.text });
              if (res && res.status === 'error') return resolve({ error: res.text || 'مفيش رد', quick: Date.now() - startedAt < 20000 });
              if (onTick) { try { onTick(res || {}); } catch (e) {} }
              if (Date.now() > deadline) return resolve({ error: 'المساعد بطيء شوية — جرّب تاني', quick: false });
              wait = Math.min(2500, Math.round(wait * 1.25)); /* تراجع تدريجي بدل ضرب السيرفر كل 700ms */
              setTimeout(tick, wait);
            }).catch(function () {
              if (Date.now() > deadline) return resolve({ error: 'النت اتقطع', quick: false });
              setTimeout(tick, 1500);
            });
          }
          setTimeout(tick, 350);
        });
      }).catch(function (e) { return { error: String((e && e.message) || e), quick: true }; });
    }
    return attempt().then(function (r1) {
      if (r1 && r1.text) return aiClean(r1.text);
      if (!r1 || !r1.quick) return '⚠️ ' + aiClean((r1 && r1.error) || 'مفيش رد');
      /* فشل سريع (موديل وقع/rate limit): استنى لحظة وجرّب مرة كمان — السيرفر بيبدّل موديل بديل */
      return new Promise(function (res) { setTimeout(res, 1800); }).then(attempt).then(function (r2) {
        if (r2 && r2.text) return aiClean(r2.text);
        return '⚠️ ' + aiClean((r2 && r2.error) || (r1 && r1.error) || 'مفيش رد');
      });
    });
  }

  function aiDiag() {
    return aiFetch(CONFIG.url + '/rest/v1/rpc/ai_diag', {}, 90000).then(function (r) { return r.text(); }).then(function (t) {
      try { return JSON.parse(t); } catch (e) { return { ok: false, error: 'رد غير مفهوم' }; }
    }).catch(function (e) { return { ok: false, error: String(e.message || e) }; });
  }

  /* ---------------- حقول الموبايل: أرقام بس وبحد أقصى 11 رقم ---------------- */
  (function phoneGuard() {
    if (window.__phoneGuardOn) return;
    window.__phoneGuardOn = true;
    function isPhone(el) {
      if (!el || el.tagName !== 'INPUT') return false;
      if (el.type === 'tel') return true;
      var id = String(el.id || '');
      var ph = String(el.getAttribute('placeholder') || '');
      if (/iban|payaccount|account/i.test(id) || /IBAN|آيبان/i.test(ph)) return false;
      if (/phone|mobile|whats/i.test(id)) return true;
      if (/(^|\b)(wa|wb)$/i.test(id)) return true;
      return /01x|موبايل|واتساب|تليفون/.test(ph);
    }
    document.addEventListener('input', function (e) {
      var el = e.target;
      if (!isPhone(el)) return;
      var v = String(el.value || '').replace(/[^0-9]/g, '').slice(0, 11);
      if (v !== el.value) el.value = v;
    }, true);
    document.addEventListener('keydown', function (e) {
      var el = e.target;
      if (!isPhone(el)) return;
      if (e.key && e.key.length === 1 && !/[0-9]/.test(e.key) && !e.ctrlKey && !e.metaKey) {
        if (!/[+\s-]/.test(e.key)) e.preventDefault();
      }
    }, true);
  })();

  /* ---------------- RPC موحّد ---------------- */
  /* تحويل أخطاء السيرفر (إنجليزي/تقني) لرسالة عربية مفهومة تظهر للمستخدم */
  function humanErr(m) {
    m = String(m == null ? '' : m).trim();
    var low = m.toLowerCase();
    if (!m) return 'حصل خطأ غير متوقع — جرّب تاني';
    if (/only the main account/.test(low)) return 'الحساب الأساسي بس هو اللي يقدر يعمل ده';
    if (/not admin/.test(low)) {
      var _s = getSession();
      var dead = state.sessionDead || !_s || !_s.access_token || _s.access_token === CONFIG.anon;
      return dead
        ? 'جلستك انتهت — سجّل دخول تاني واضغط حفظ من جديد'
        : 'العملية دي للأدمن بس — سجّل دخول بحساب الأدمن';
    }
    if (/login required|الجلسة انتهت/.test(low)) return 'جلستك انتهت — سجّل دخول تاني';
    if (/login required|jwt expired|invalid claim|session/.test(low)) return 'سجّل دخولك الأول';
    if (/not allowed/.test(low)) return 'مش مسموح لك بالعملية دي';
    if (/column .* does not exist|function .* does not exist|relation .* does not exist|is not unique|schema cache/.test(low)) {
      return 'السيرفر محتاج تحديث — ابعت الرسالة دي للدعم: ' + m.slice(0, 120);
    }
    if (/not found|does not exist/.test(low)) return 'العنصر مش موجود — حدّث الصفحة وجرّب تاني';
    if (/duplicate key|already exists|already registered/.test(low)) return 'الاسم أو الإيميل ده مستخدم بالفعل';
    if (/permission denied|row-level security|rls|insufficient/.test(low)) return 'مش مسموح لك بالعملية دي';
    if (/invalid input syntax|invalid text representation/.test(low)) return 'في بيانات غلط في الخانات — راجعها وجرّب تاني';
    if (/violates|constraint/.test(low)) return 'البيانات مش مكتملة أو فيها قيمة غير مسموحة';
    if (/content-type|failed to fetch|networkerror|load failed|network request failed/.test(low)) {
      return 'مشكلة في الاتصال بالسيرفر — اتأكد من النت وجرّب تاني';
    }
    if (/timeout|timed out|abort/.test(low)) return 'السيرفر اتأخر في الرد — جرّب تاني';
    if (/^http 5\d\d/.test(low)) return 'مشكلة مؤقتة في السيرفر — جرّب تاني بعد شوية';
    if (/^[\x00-\x7F]*$/.test(m)) return 'مقدرناش نكمل العملية — جرّب تاني (' + m.slice(0, 60) + ')';
    return m;
  }

  function rpc(name, body) {
    return ping().then(function (mode) {
      if (mode === 'demo') throw new Error('الاتصال بالسيرفر مقطوع — العملية ما اتنفذتش، اتأكد من النت وجرّب تاني');
      return apiFetch(CONFIG.url + '/rest/v1/rpc/' + name, function () {
        return {
          method: 'POST',
          headers: headers({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(body || {})
        };
      }).then(function (r) {
        return r.text().then(function (t) {
          var v = null;
          try { v = t ? JSON.parse(t) : null; } catch (e) { v = t; }
          if (!r.ok) {
            var msg = (v && (v.message || v.hint || v.details)) || ('خطأ ' + r.status);
            throw new Error(humanErr(msg));
          }
          return v;
        });
      });
    });
  }

  function aiStatus() {
    return aiFetch(CONFIG.url + '/rest/v1/rpc/ai_status', {}, 20000).then(function (r) { return r.text(); }).then(function (t) {
      try { return JSON.parse(t); } catch (e) { return null; }
    }).catch(function () { return null; });
  }
  function saveAi(base, key, model) {
    return aiFetch(CONFIG.url + '/rest/v1/rpc/admin_save_ai',
      { p_base: base, p_key: key, p_model: model }, 20000).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(t.slice(0, 200)); });
      return true;
    });
  }
  function saveVision(model) {
    return fetch(CONFIG.url + '/rest/v1/rpc/admin_save_vision', {
      method: 'POST', headers: headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ p_model: model || '' })
    }).then(function (r) { return r.ok; }).catch(function () { return false; });
  }
  /* claim_admin أُزيل من الواجهة 2026-12-15: منح الأدمن من لوحة Supabase فقط. */
  function setBundle(uid, uids) {
    return fetch(CONFIG.url + '/rest/v1/rpc/admin_set_bundle', {
      method: 'POST', headers: headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ p_uid: uid, p_uids: uids })
    }).then(function (r) { return r.ok; }).catch(function () { return false; });
  }
  function productsByUids(uids) {
    if (!uids || !uids.length) return Promise.resolve([]);
    return rpc('public_products', { p_limit: 600, p_offset: 0, p_q: null })
      .then(function (rows) {
        return (Array.isArray(rows) ? rows : []).filter(function (r) {
          return uids.map(String).indexOf(String(r.uid)) >= 0;
        }).map(function (r) {
          return { uid: r.uid, name: r.name, price: r.price_num,
            stock: (r.in_stock === false || r.stock_state === 'out' ? 0 : (r.stock_state === 'low' ? 5 : 999)),
            images: r.images || [], category: r.category || '', is_active: r.is_active !== false,
            cashback: Number(r.cashback) || 0, colors: r.colors || [], sizes: r.sizes || [] };
        });
      }).catch(function () { return []; });
  }

  /* ---------------- طلبات المنتجات (مسوّق → أدمن) ---------------- */
  function requestProduct(o) {
    return rpc('request_product', {
      p_name: o.name || '', p_link: o.link || '', p_image: o.image || '', p_note: o.note || ''
    });
  }
  function myProductRequests() { return rpc('my_product_requests', {}).then(function (v) { return v || []; }); }
  function adminProductRequests() { return rpc('admin_product_requests', {}).then(function (v) { return v || []; }); }
  function replyRequest(id, status, reply) {
    return rpc('admin_reply_request', { p_id: id, p_status: status || '', p_reply: reply || '' });
  }

  /* ---------------- الأوردرات (أدمن) ---------------- */
  function adminOrders() { return rpc('admin_orders', {}).then(function (v) { return v || []; }); }
  /* كاش باك العميل: استعلام + طلب استلام (بدون تسجيل) */
  function custCbLookup(phone, orderNo) {
    return rpc('cust_cb_lookup', { p_phone: String(phone || ''), p_order_no: orderNo ? String(orderNo) : null })
      .then(function (v) { return v || {}; });
  }
  function custCbClaim(phone, method, info, orderNo) {
    return rpc('cust_cb_claim', { p_phone: String(phone || ''), p_method: String(method || ''),
                                  p_info: String(info || ''), p_order_no: orderNo ? String(orderNo) : null })
      .then(function (v) { return v || {}; });
  }
  function adminMarkCbPaid(id, paid) {
    return rpc('admin_mark_cb_paid', { p_id: Number(id) || 0, p_paid: paid !== false });
  }
  /* ---------------- المالك (الحساب الأساسي) والتفويض ---------------- */
  function isOwner() {
    return rpc('is_owner', {}).then(function (v) { return v === true; }).catch(function () { return false; });
  }
  function ownerAdmins() { return rpc('owner_admins', {}); }
  function ownerGrantAdmin(email) { return rpc('owner_grant_admin', { p_email: String(email || '') }); }
  function ownerRevokeAdmin(email) { return rpc('owner_revoke_admin', { p_email: String(email || '') }); }

  /* ---------------- حساب العميل (منفصل عن المسوّق) ---------------- */
  function custMe() { return rpc('cust_me', {}); }
  function custProfileSave(name, phone) {
    return rpc('cust_profile_save', { p_name: name == null ? null : String(name), p_phone: phone == null ? null : String(phone) });
  }
  function custWithdraw(amount, method, account) {
    return rpc('cust_withdraw', { p_amount: Number(amount) || 0, p_method: method || 'wallet', p_account: account || '' });
  }
  function custRequest(title, note, link) {
    return rpc('cust_request', { p_title: title || '', p_note: note || null, p_link: link || null });
  }
  function custUseBalance(orderId, amount) {
    return rpc('cust_use_balance', { p_order_id: Number(orderId) || 0, p_amount: Number(amount) || 0 });
  }
  function adminCustQueue() { return rpc('admin_cust_queue', {}); }
  function adminCustSet(kind, id, status, note) {
    return rpc('admin_cust_set', { p_kind: kind, p_id: Number(id) || 0, p_status: status || null, p_note: note || null });
  }

  function adminCustomerCashback(q) { return rpc('admin_customer_cashback', { p_query: q == null ? null : String(q) }).then(function (v) { return v || []; }); }
  /* المسوّق يأكّد الأوردر بنفسه (بدون تأكيد العميل) */
  function marketerConfirmOrder(id) {
    return rpc('marketer_confirm_order', { p_id: Number(id) || 0 });
  }
  /* خصومات الشحن اللي اتحمّلها المسوّق */
  function myShipCharges() {
    return rpc('my_ship_charges', {}).then(function (v) { return v || { count: 0, amount: 0, orders: [] }; });
  }
  /* نسبة الكاش باك على منتجات المسوّق: 4% لحد 500 · 3% من 600 لـ1000 */
  function cashbackOf(price) {
    var p = Number(price) || 0;
    if (p <= 0) return 0;
    return Math.round(p * (p <= 599 ? 0.04 : 0.03));
  }
  function setOrderStatus(id, status, reason) {
    return rpc('admin_set_order_status', { p_id: id, p_status: status, p_reason: reason || null });
  }

  /* ---------------- الأقسام والمنتجات ---------------- */
  function categoriesAll() { return rpc('categories_all', {}).then(function (v) { return v || []; }); }
  function addCategory(label) { return rpc('admin_add_category', { p_label: label }); }
  function addProduct(o) {
    return rpc('admin_add_product', {
      p_name: o.name || '', p_price: Number(o.price) || 0, p_image: o.image || '',
      p_category: o.category || '', p_desc: o.desc || ''
    });
  }

  /* ---------------- الشحن والحاسبة ---------------- */
  function saveShipping(gov, price, days) {
    return rpc('admin_save_shipping', { p_gov: gov, p_price: Number(price) || 0, p_days: days || null });
  }
  function saveCalc(o) {
    return rpc('save_calc', { p_orders: Math.round(Number(o.orders) || 0), p_price: Number(o.price) || 0,
                              p_comm: Number(o.comm) || 0, p_deliv: Number(o.deliv) || 0 });
  }
  function myCalc() { return rpc('my_calc', {}).then(function (v) { return v || {}; }); }

  w.SB = {
    config: CONFIG,
    state: state,
    ping: ping,
    banner: banner,
    get mode() { return state.mode; },
    session: getSession,
    user: user,
    signIn: signIn,
    signUp: signUp,
    signOut: signOut,
    remembered: remembered,
    authSettings: authSettings,
    googleReady: googleReady,
    signInWithGoogle: signInWithGoogle,
    adoptHashSession: adoptHashSession,
    updateUserMeta: updateUserMeta,
    oauthError: oauthError,
    oauthNext: oauthNext,
    safeNext: safeNext,
    listProducts: listProducts,
    getProduct: getProduct,
    allProducts: allProducts,
    relatedProducts: relatedProducts,
    productReviews: productReviews,
    latestReviews: latestReviews,
    addReview: addReview,
    resetPassword: resetPassword,
    verifyRecovery: verifyRecovery,
    updatePassword: updatePassword,
    pwProblem: pwProblem,
    countProducts: countProducts,
    productsStats: productsStats,
    productHit: productHit,
    productPlats: productPlats,
    platName: platName,
    myProfile: myProfile,
    ensureMarketer: ensureMarketer,
    accountType: accountType,
    setAccountType: setAccountType,
    role: role,
    homeFor: homeFor,
    clearProfileCache: clearProfileCache,
    saveProfile: saveProfile,
    siteInfo: siteInfo,
    adminSaveSite: adminSaveSite,
    syncOpsState: syncOpsState,
    productCommissions: productCommissions,
    refCode: refCode,
    createOrder: createOrder,
    myOrders: myOrders,
    myStats: myStats,
    myCommissions: myCommissions,
    myNotifs: myNotifs,
    isMktConfirmed: isMktConfirmed,
    confirmMarketer: confirmMarketer,
    allProductsCached: allProductsCached,
    retry: retry,
    notifsRead: notifsRead,
    adminNotify: adminNotify,
    visitorId: visitorId,
    CAT_AR: { home: 'المنزل والمطبخ', elec: 'إلكترونيات', health: 'الصحة والجمال', tools: 'أدوات' },
    money: money,
    uid: uid,
    qtyTotal: qtyTotal,
    qtyLine: qtyLine,
    shippingRates: shippingRates,
    teamMembers: teamMembers,
    teamStats: teamStats,
    myWallet: myWallet,
    myMoneySummary: myMoneySummary,
    custMoneySummary: custMoneySummary,
    myCustomers: myCustomers, customerSave: customerSave,
    orderDetail: orderDetail, orderMsgSend: orderMsgSend, adminUnreadMsgs: adminUnreadMsgs,
    adminCustomerCashback: adminCustomerCashback,
    custCbLookup: custCbLookup,
    custCbClaim: custCbClaim,
    adminMarkCbPaid: adminMarkCbPaid,
    myStore: myStore, storeSave: storeSave, storeExtras: storeExtras, landingPixels: landingPixels,
    marketerConfirmOrder: marketerConfirmOrder, myShipCharges: myShipCharges, cashbackOf: cashbackOf,
    isOwner: isOwner, ownerAdmins: ownerAdmins, ownerGrantAdmin: ownerGrantAdmin, ownerRevokeAdmin: ownerRevokeAdmin,
    custMe: custMe, custProfileSave: custProfileSave, custWithdraw: custWithdraw, custRequest: custRequest,
    custUseBalance: custUseBalance, adminCustQueue: adminCustQueue, adminCustSet: adminCustSet,
    productSave: productSave, productDelete: productDelete, productPlace: productPlace,
    myStoreStats: myStoreStats, storeView: storeView, storeMedia: storeMedia, adminCustomers: adminCustomers,
    amIAdmin: amIAdmin, isMarketer: isMarketer, adminOverview: adminOverview,
    adminStores: adminStores, adminLandings: adminLandings, adminOrdersFull: adminOrdersFull,
    adminProduct: adminProduct, adminProductSave: adminProductSave,
    adminProductDelete: adminProductDelete, adminMarketers: adminMarketers,
    adminMarketerDelete: adminMarketerDelete, adminOrderDelete: adminOrderDelete,
    adminProductsImport: adminProductsImport, adminUsersList: adminUsersList,
    adminUserSave: adminUserSave, adminUserDelete: adminUserDelete,
    landingSave: landingSave, landingDelete: landingDelete,
    shopPublic: shopPublic, landingPublic: landingPublic,
    orderCheckStore: function (ids) { return rpc('order_check_store', { p_ids: ids || [] }).then(normStock); },
    orderCheckLanding: function (code) { return rpc('order_check_landing', { p_code: String(code || '') }).then(normStock); },
    myBonus: myBonus,
    bonusTiers: bonusTiers,
    requestPayout: requestPayout,
    myPayouts: myPayouts,
    savePayment: savePayment,
    adminPayouts: adminPayouts,
    adminSetPayout: adminSetPayout,
    adminCheck: adminCheck,
    adminProducts: adminProducts,
    adminUpdateProduct: adminUpdateProduct,
    adminSetDiscount: adminSetDiscount,
    adminSetQtyOffers: adminSetQtyOffers,
    adminDeleteCategory: adminDeleteCategory,
    adminRenameCategory: adminRenameCategory,
    aiChat: aiChat,
    aiAsk: aiAsk,
    aiChatStart: aiChatStart,
    aiChatPoll: aiChatPoll,
    aiDiag: aiDiag,
    allFaq: allFaq,
    adminFaqList: adminFaqList,
    adminSaveFaq: adminSaveFaq,
    adminToggleFaq: adminToggleFaq,
    productByCode: productByCode,
    aiStatus: aiStatus,
    saveAi: saveAi,
    saveVision: saveVision,
    setBundle: setBundle,
    productsByUids: productsByUids,
    rpc: rpc,
    humanErr: humanErr,
    safeNext: safeNext,
    safeUrl: safeUrl,
    requestProduct: requestProduct,
    myProductRequests: myProductRequests,
    adminProductRequests: adminProductRequests,
    replyRequest: replyRequest,
    adminOrders: adminOrders,
    setOrderStatus: setOrderStatus,
    categoriesAll: categoriesAll,
    addCategory: addCategory,
    addProduct: addProduct,
    saveShipping: saveShipping,
    saveCalc: saveCalc,
    myCalc: myCalc
  };

  /* حالة تأكيد الواتساب وسجل النشاط من السيرفر (مسوّق/أدمن بس) */
  try { if (user()) syncOpsState(); } catch (e) {}

  /* رجعنا من جوجل؟ الهاش فيه التوكن → نحوّله لجلسة، نثبّت كود التيم لو موجود،
     وبعدين نروح للصفحة اللي كان بيحاول يدخلها. */
  var _hash = String(location.hash || '');
  if (/(^|[#&])access_token=/.test(_hash)) {
    w.__googleBusy = true;
    adoptHashSession().then(function (sess) {
      if (!sess) { w.__googleBusy = false; return; }
      /* استعادة كلمة السر (type=recovery) أو صفحة إعادة التعيين: نفضل في مكاننا */
      if (/(^|[#&])type=recovery/.test(_hash) || /reset\.html/i.test(location.pathname)) {
        w.__googleBusy = false;
        return;
      }
      var ref = '';
      try { ref = refCode() || ''; } catch (e) {}
      /* نوع الحساب من ميتاداتا الحساب نفسه بس — ds_acct على الجهاز لا يحوّل حد لمسوّق */
      var uMeta = (sess.user && sess.user.user_metadata) || {};
      var want = (uMeta.account_type === 'marketer' || uMeta.account_type === 'customer') ? uMeta.account_type : '';
      var meta = {};
      if (want) meta.account_type = want;
      if (ref) meta.parent_ref = String(ref).toUpperCase();
      return (Object.keys(meta).length ? updateUserMeta(meta).catch(function () { return null; }) : Promise.resolve(null)).then(function () {
        return null; /* إنشاء حساب مسوّق بتأكيد صريح من صفحة الحساب/التسجيل فقط */
      }).then(function () {
        var next = oauthNext();
        if (next) { location.href = next; return; }
        return role().then(function (r) { location.href = homeFor(r); })
          .catch(function () { location.href = want === 'marketer' ? 'marketer.html' : 'account.html'; });
      }).then(function () { w.__googleBusy = false; }, function () { w.__googleBusy = false; });
    });
  } else if (/(^|[#&])error=/.test(_hash)) {
    adoptHashSession();
  }
})(window);
