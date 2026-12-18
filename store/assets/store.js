/* ============================================================================
   store.js — لوجيك صفحات المتجر (الواجهة + المنتجات + الطلب + لوحة المسوّق)
   ========================================================================== */
(function () {
  'use strict';

  function T(k, dflt) {
    try { var v = window.I18N && window.I18N.t(k); return v || dflt || ''; } catch (e) { return dflt || ''; }
  }
  var NAV = [
    { href: 'index.html', key: 'nav.home', label: 'الرئيسية' },
    { href: 'category.html', key: 'nav.cats', label: 'الأقسام' },
    { href: 'account.html', key: 'nav.account', label: 'حسابي' },
    { href: 'marketer.html', key: 'nav.marketer', label: 'لوحة المسوّق' }
  ];
  var productsCount = null;

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function qs(k) { return new URLSearchParams(location.search).get(k) || ''; }

  /* رابط آمن للعرض: http/https أو صفحة داخلية بس — javascript:/data: بتترفض */
  function safeUrl(u) {
    var s = String(u || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    if (/^[a-z0-9-]+\.html([?#]|$)/i.test(s)) return s;
    return '';
  }
  /* صيغ جمع عربية سليمة للأعداد اللي بتظهر للعميل */
  function prodWord(n) { n = Number(n) || 0; return n === 1 ? 'منتج واحد' : n === 2 ? 'منتجين' : (n >= 3 && n <= 10 ? n + ' منتجات' : n + ' منتج'); }
  function pieceWord(n) { n = Number(n) || 0; return n === 1 ? 'قطعة واحدة' : n === 2 ? 'قطعتين' : (n >= 3 && n <= 10 ? n + ' قطع' : n + ' قطعة'); }
  function intQty(v, max) {
    var q = Math.floor(Number(v) || 0);
    if (!(q >= 1)) q = 1;
    if (max != null && Number(max) > 0) q = Math.min(q, Math.floor(Number(max)));
    return q;
  }

  /* هوية المنتج في الروابط بشكل مشفّر — مفيش أي اسم متجر بيبان */
  function encId(v) {
    try {
      return btoa(unescape(encodeURIComponent(String(v || ''))))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch (e) { return encodeURIComponent(String(v || '')); }
  }
  function decId(t) {
    if (!t) return '';
    try {
      var s = t.replace(/-/g, '+').replace(/_/g, '/');
      while (s.length % 4) s += '=';
      return decodeURIComponent(escape(atob(s)));
    } catch (e) { return t; }
  }

  /* بحث عربي تقريبي: توحيد الهمزات والتاء المربوطة والألف المقصورة والتشكيل */
  function normAr(v) {
    return String(v || '').toLowerCase()
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[إأآا]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[^\w\u0600-\u06FF]+/g, ' ').trim();
  }
  function lev(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 99;
    var dp = [], i, j;
    for (i = 0; i <= b.length; i++) dp[i] = i;
    for (i = 1; i <= a.length; i++) {
      var prev = dp[0]; dp[0] = i;
      for (j = 1; j <= b.length; j++) {
        var cur = dp[j];
        dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = cur;
      }
    }
    return dp[b.length];
  }
  /* درجة مصطلح واحد ضد نص: تطابق/بداية كلمة قوي، احتواء أضعف،
     وغلطة حرف واحد بس للكلمات الطويلة — من غير ما كلمة قصيرة
     جوه كلمة البحث (زي «في») تجيب منتجات ملهاش علاقة. */
  function termScore(hay, t) {
    var words = normAr(hay).split(/\s+/).filter(Boolean), best = 0;
    words.forEach(function (w) {
      if (w === t) best = Math.max(best, 10);
      else if (t.length >= 3 && w.indexOf(t) === 0) best = Math.max(best, 7);
      else if (t.length >= 4 && w.indexOf(t) >= 0) best = Math.max(best, 5);
      else if (t.length >= 5 && Math.abs(w.length - t.length) <= 1 && lev(w, t) <= 1) best = Math.max(best, 4);
    });
    return best;
  }
  function fuzzyScore(hay, terms) {
    var score = 0;
    for (var i = 0; i < terms.length; i++) {
      var s = termScore(hay, terms[i]);
      if (!s) return 0; /* كل كلمات البحث لازم تطابق — مفيش نتائج لا علاقة لها */
      score += s;
    }
    return score;
  }
  /* مقاسات صور Supabase Storage عند دعم التحويل، وإلا الصورة الأصلية */
  function imgSrcset(url) {
    var u = String(url || '');
    if (u.indexOf('/storage/v1/object/public/') < 0) return '';
    var base = u.replace('/storage/v1/object/public/', '/storage/v1/render/image/public/');
    var sep = base.indexOf('?') >= 0 ? '&' : '?';
    return [320, 480, 720].map(function (w) {
      return base + sep + 'width=' + w + '&quality=75 ' + w + 'w';
    }).join(', ');
  }
  var LOW_STOCK = 5; /* حد شارة «باقي قليل» */

  function inStock(p) { return Number(p && p.stock) > 0; }
  /* اللي نفدت كميتهم ينزلوا آخر أي عرض، مع الحفاظ على ترتيب الباقيين */
  function sinkOut(rows) {
    var ok = [], out = [];
    (rows || []).forEach(function (p) { (inStock(p) ? ok : out).push(p); });
    return ok.concat(out);
  }
  /* مؤشر تحميل بنفس ستايل الموقع (كروت هيكلية) بدل الفراغ الأبيض */
  function skeletonHtml(n) {
    var s = '';
    for (var i = 0; i < (n || 6); i++) s += '<div class="sk-card" aria-hidden="true"></div>';
    return s;
  }
  /* إنشاء طلب من غير نجاح وهمي: لو الاتصال واقع (وضع demo في sb.js بيحفظ
     محليًا) بنوقف قبل الحفظ وبنرجّع خطأ واضح بدل «تم إرسال طلبك». */
  function createOrderChecked(o) {
    var offline = function () {
      throw new Error('الاتصال مقطوع دلوقتي والطلب ما اتسجلش — اتأكد من النت وجرّب تاني، طلبك لسه ما اتبعتش.');
    };
    var go = function () {
      return window.SB.createOrder(o).then(function (res) {
        if (res && res.demo) {
          /* شيل النسخة المحلية الوهمية لو اتحفظت رغم الفحص */
          try {
            var db = JSON.parse(localStorage.getItem('ds_demo_orders') || '[]');
            if (Array.isArray(db)) {
              var rid = res.row && res.row.id;
              localStorage.setItem('ds_demo_orders', JSON.stringify(db.filter(function (x) { return x.id !== rid; })));
            }
          } catch (e) {}
          offline();
        }
        return res;
      });
    };
    if (window.SB && window.SB.ping) {
      return window.SB.ping().then(function (mode) {
        if (mode === 'demo') offline();
        return go();
      });
    }
    return go();
  }

  /* خصم رصيد العميل بعد نجاح الطلب المؤكد بس، مع إعادة محاولة مرة.
     لو فشل الخصم بنرجّع false عشان الواجهة تقول للعميل صراحة إن الرصيد
     ما اتخصمش وإن المستحق زاد بقيمته — مش نجاح صامت ولا خصم وهمي.
     (الإصلاح الجذري خصم ذري مع إنشاء الطلب في السيرفر.) */
  function deductBalance(orderId, amount) {
    amount = Number(amount) || 0;
    if (!(amount > 0)) return Promise.resolve(true);
    if (!window.SB.custUseBalance || !orderId) return Promise.resolve(false);
    var once = function () {
      return window.SB.custUseBalance(orderId, amount).then(function (r) {
        if (r && r.error) throw new Error(r.error);
        if (r === null) throw new Error('offline');
        return true;
      });
    };
    return once().catch(function () {
      return new Promise(function (res) { setTimeout(res, 800); }).then(once);
    }).catch(function () { return false; });
  }

  /* كود الإحالة: بيتحفظ أول ما حد ييجي من رابط مسوّق، وبيفضل معاه في كل طلب */
  function refCode() {
    var r = qs('ref') || qs('r');
    if (r && /^[A-Z0-9-]{4,20}$/i.test(String(r))) {
      r = String(r).toUpperCase();
      try {
        if (localStorage.getItem('ds_ref') !== r) localStorage.setItem('ds_ref_at', String(Date.now()));
        localStorage.setItem('ds_ref', r);
      } catch (e) {}
      try { document.cookie = 'ds_ref=' + encodeURIComponent(r) + ';path=/;max-age=' + (30 * 86400) + ';SameSite=Lax'; } catch (e) {}
      return r;
    }
    try {
      var ls = localStorage.getItem('ds_ref');
      var at = Number(localStorage.getItem('ds_ref_at')) || 0;
      if (ls && at && (Date.now() - at) > 30 * 86400000) {
        localStorage.removeItem('ds_ref'); localStorage.removeItem('ds_ref_at');
        document.cookie = 'ds_ref=;path=/;max-age=0;SameSite=Lax';
        return '';
      }
      if (ls && !at) localStorage.setItem('ds_ref_at', String(Date.now()));
      if (ls) return String(ls).toUpperCase();
    } catch (e) {}
    try {
      var m = /(?:^|;\s*)ds_ref=([^;]+)/.exec(document.cookie || '');
      if (m && m[1]) return decodeURIComponent(m[1]).toUpperCase();
    } catch (e) {}
    return '';
  }

  /* روابط التنقل الداخلية من المتجر الرئيسي مبتشيلش ref: وجوده في رابط
     المنتج بيفتحه بهوية متجر المسوّق وبسعر مضاف عليه العمولة. الإحالة
     محفوظة أصلاً في localStorage والكوكيز (ds_ref) وبتتحسب في الأوردر
     من refCode()، وروابط المسوّق الخارجية اللي جاية بـref صريح من بره
     بتفضل شغالة زي ما هي بهوية متجره. */
  function withReferral(href) {
    return href;
  }

  function toast(msg) {
    var t = $('#toast2');
    if (!t) { t = document.createElement('div'); t.id = 'toast2'; t.className = 'toast2'; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  /* ---------------- الهيدر والفوتر ---------------- */
  var chromeDone = false;

  /* ---------------- السلة / المفضلة / الإشعارات ---------------- */
  var CART_KEY = 'ds_cart', WISH_KEY = 'ds_wish';

  function readJSON(k, def) {
    try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? def : v; }
    catch (e) { return def; }
  }
  function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function cartRead() { var a = readJSON(CART_KEY, []); return Array.isArray(a) ? a : []; }
  function cartWrite(a) { writeJSON(CART_KEY, a); paintShopBadges(); }
  function cartCount() { return cartRead().reduce(function (t, i) { return t + (Number(i.qty) || 1); }, 0); }
  function cartAdd(prod, qty, variant) {
    if (prod && prod.stock != null && !(Number(prod.stock) > 0)) {
      toast2('المنتج نفدت كميته ومش متاح للطلب حاليًا');
      return false;
    }
    var a = cartRead(), q = intQty(qty);
    var id = prod.uid || prod.key;
    /* حد المخزون على مجموع نفس المنتج بكل ألوانه ومقاساته، مش كل بند لوحده */
    if (prod.stock != null && Number(prod.stock) > 0) {
      var inCart = a.filter(function (x) { return x.uid === id; })
        .reduce(function (t, x) { return t + intQty(x.qty); }, 0);
      if (inCart + q > Math.floor(Number(prod.stock))) {
        toast2(inCart ? 'دي أكبر كمية متاحة من المنتج ده (في سلتك ' + pieceWord(inCart) + ')' : 'الكمية دي أكبر من المتاح');
        return false;
      }
    }
    var color = (variant && variant.color) || '', size = (variant && variant.size) || '';
    /* نفس المنتج بلون/مقاس مختلف = بند منفصل، عشان الاختيار ميضيعش */
    var i = a.filter(function (x) {
      return x.uid === id && (x.color || '') === color && (x.size || '') === size;
    })[0];
    if (i) i.qty = (Number(i.qty) || 1) + q;
    else a.push({
      uid: id, name: prod.name, price: Number(prod.pinned || prod.price) || 0,
      pinned: !!prod.pinned,
      cashback: cbOfProduct(prod), commission: Number(prod.commission) || 0,
      image: (prod.images && prod.images[0]) || prod.image_url || '', qty: q,
      color: color, size: size
    });
    cartWrite(a);
    toast2((prod.name || 'المنتج') + ' اتضاف للسلة 🛒');
    return true;
  }
  function cartSetQty(uid, q) {
    var a = cartRead();
    a.forEach(function (i) { if (i.uid === uid) i.qty = intQty(q); });
    cartWrite(a);
  }
  function cartRemove(uid) {
    cartWrite(cartRead().filter(function (i) { return i.uid !== uid; }));
  }
  function cartClear() { cartWrite([]); }

  /* صيغة موحدة للمفضلة: مصفوفة أكواد نصية بس (uid أو mkp:<id>) —
     أي صيغة قديمة (كائنات من متجر مسوّق) بتتحول لنفس الصيغة عند القراءة */
  function wishRead() {
    var a = readJSON(WISH_KEY, []);
    if (!Array.isArray(a)) return [];
    var seen = {}, out = [];
    a.forEach(function (x) {
      var id = (x && typeof x === 'object') ? String(x.uid || x.key || '') : String(x || '');
      if (id && !seen[id]) { seen[id] = 1; out.push(id); }
    });
    return out;
  }
  function wishHas(uid) { return wishRead().indexOf(uid) >= 0; }
  function wishToggle(prod) {
    var a = wishRead();
    var id = prod.uid || prod.key;
    var i = a.indexOf(id);
    if (i >= 0) { a.splice(i, 1); toast2('اتشال من المفضلة'); }
    else { a.push(id); toast2('اتضاف للمفضلة ❤️'); }
    writeJSON(WISH_KEY, a);
    paintShopBadges();
    return i < 0;
  }

  function toast2(msg) {
    var t = $('#toast2');
    if (!t) { t = document.createElement('div'); t.id = 'toast2'; t.className = 'toast2'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  function paintShopBadges() {
    paintBottomBadges();
    var c = $('#cartBadge') || $('#shopCartN'), w = $('#wishBadge') || $('#shopWishN');
    if (c) { var n = cartCount(); c.textContent = n ? n.toLocaleString('en-US') : '0'; c.classList.toggle('on', n > 0); }
    if (w) { var m = wishRead().length; w.textContent = m ? m.toLocaleString('en-US') : '0'; w.classList.toggle('on', m > 0); }
  }

  function shopBarHtml(skipNotif) {
    return '<div class="shop-bar">' +
      '<a class="ic-btn" href="cart.html" aria-label="سلة التسوق" title="سلة التسوق">🛒' +
        '<em class="ic-badge" id="cartBadge"></em></a>' +
      '<a class="ic-btn" href="wishlist.html" aria-label="المفضلة" title="المفضلة">❤️' +
        '<em class="ic-badge" id="wishBadge"></em></a>' +
      /* الإشعارات اتشالت من المتجر — موجودة في لوحة المسوّق بس */

    '</div>';
  }

  function wireShop() {
    paintShopBadges();
    var btn = $('#notifBtn'), pop = $('#notifPop');
    if (!btn || !pop) return;
    var NOTIFS = [];
    function fmtWhen(v) {
      if (!v) return '';
      var d = new Date(v);
      if (isNaN(d.getTime())) return '';
      var mins = Math.round((Date.now() - d.getTime()) / 60000);
      if (mins < 1) return 'دلوقتي';
      if (mins < 60) return 'قبل ' + mins.toLocaleString('en-US') + ' دقيقة';
      if (mins < 1440) return 'قبل ' + Math.round(mins / 60).toLocaleString('en-US') + ' ساعة';
      return d.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' });
    }
    function listView() {
      pop.innerHTML = '<div class="np-head">الإشعارات</div><div class="np-body">' +
        (NOTIFS.length ? NOTIFS.slice(0, 20).map(function (n, i) {
          return '<button type="button" class="np-item' + (n.read ? '' : ' new') + '" data-ni="' + i + '">' +
            '<b>' + esc(n.title || 'إشعار') + '</b>' +
            '<span>' + esc(String(n.body || '').slice(0, 80)) + '</span>' +
            '<i class="np-when">' + esc(fmtWhen(n.created_at)) + '</i></button>';
        }).join('')
          : '<div class="empty" style="padding:1rem">مفيش إشعارات جديدة لحد دلوقتي.</div>') +
        '<a class="np-more" href="marketer.html">لوحة المسوّق ‹</a></div>';
    }
    function notifLink(n) {
      if (!n) return '';
      var l = safeUrl(n.link);
      if (l) return l;
      var t = String((n.title || '') + ' ' + (n.body || ''));
      if (/سحب|محفظة|تحويل|بونص/.test(t)) return 'marketer.html#wallet';
      if (/منتج|كتالوج/.test(t)) return 'marketer.html#catalog';
      if (/طلب|أوردر|اوردر|شحن|حالة/.test(t)) return 'marketer.html#orders';
      return 'marketer.html';
    }
    function detailView(idx) {
      var n = NOTIFS[idx] || {};
      pop.innerHTML = '<div class="np-head np-head2"><button type="button" class="np-back" id="npBack" aria-label="رجوع">›</button>' +
        '<span>تفاصيل الإشعار</span></div>' +
        '<div class="np-body np-detail">' +
          '<b class="np-t">' + esc(n.title || 'إشعار') + '</b>' +
          '<i class="np-when">' + esc(fmtWhen(n.created_at)) + '</i>' +
          '<p class="np-full">' + esc(String(n.body || 'مفيش تفاصيل إضافية.')).replace(/\n/g, '<br>') + '</p>' +
          '<div class="np-acts">' +
            (notifLink(n) ? '<a class="btn btn-brand btn-sm np-go" href="' + esc(notifLink(n)) + '">افتح الصفحة ‹</a>' : '') +
            '<button type="button" class="btn btn-soft btn-sm np-ok" id="npOk">تم</button>' +
          '</div>' +
        '</div>';
      var back = document.getElementById('npBack');
      var ok = document.getElementById('npOk');
      if (back) back.onclick = listView;
      if (ok) ok.onclick = function () { pop.hidden = true; };
      if (n.id && !n.read) {
        n.read = true;
        try { window.SB.notifsRead(n.id); } catch (e) {}
        var un = NOTIFS.filter(function (x) { return !x.read; }).length;
        var nb = $('#notifBadge');
        if (nb) { nb.textContent = un ? un.toLocaleString('en-US') : ''; nb.classList.toggle('on', un > 0); }
      }
    }
    pop.addEventListener('click', function (e) {
      var it = e.target.closest ? e.target.closest('[data-ni]') : null;
      if (it) { detailView(Number(it.getAttribute('data-ni'))); return; }
    });
    btn.onclick = function (e) {
      e.stopPropagation();
      pop.hidden = !pop.hidden;
      if (!pop.hidden) {
        pop.innerHTML = '<div class="np-head">الإشعارات</div><div class="np-body"><div class="empty" style="padding:1rem">بنحمّل…</div></div>';
        var u = window.SB.user();
        var done = function (rows) {
          NOTIFS = (rows || []).map(function (n) {
            return { id: n.id, title: n.title, body: n.body, read: !!n.read, created_at: n.created_at };
          });
          listView();
        };
        if (!u) return done([]);
        window.SB.myNotifs().then(function (rows) {
          var unread = (rows || []).filter(function (n) { return !n.read; }).length;
          var nb = $('#notifBadge');
          if (nb) { nb.textContent = unread ? unread.toLocaleString('en-US') : ''; nb.classList.toggle('on', unread > 0); }
          done(rows || []);
        }).catch(function () {
          pop.innerHTML = '<div class="np-head">الإشعارات</div><div class="np-body">' +
            '<div class="empty" style="padding:1rem">تعذّر تحميل الإشعارات — اتأكد من النت وجرّب تاني.</div></div>';
        });
      }
    };
    document.addEventListener('click', function (e) {
      if (!pop.hidden && !pop.contains(e.target) && e.target !== btn && !btn.contains(e.target)) pop.hidden = true;
    });
    if (window.SB.user()) {
      window.SB.myNotifs().then(function (rows) {
        var unread = (rows || []).filter(function (n) { return !n.read; }).length;
        var nb = $('#notifBadge');
        if (nb) { nb.textContent = unread ? unread.toLocaleString('en-US') : ''; nb.classList.toggle('on', unread > 0); }
      }).catch(function () {});
    }
  }

  /* مفضلة بكود المنتج (للكروت) */
  function wishToggleKey(id) {
    if (!id) return false;
    var a = wishRead();
    var i = a.indexOf(id);
    if (i >= 0) { a.splice(i, 1); toast2('اتشال من المفضلة'); }
    else { a.push(id); toast2('اتضاف للمفضلة ❤️'); }
    writeJSON(WISH_KEY, a);
    paintShopBadges();
    return i < 0;
  }

  /* حارس المفضلة (shop.js): النافد ميتحطش في السلة من هناك كمان،
     واللي له لون/مقاس يختار من صفحة المنتج الأول */
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var add = t.closest('#wishGrid [data-add]');
    if (!add) return;
    var key = add.getAttribute('data-add');
    var prod = (window.__all || []).filter(function (p) { return String(p.key || p.uid) === String(key); })[0];
    if (!prod) return; /* البيانات لسه ما وصلتش — السلة هتعيد التحقق قبل الطلب */
    if (!inStock(prod)) {
      e.preventDefault(); e.stopPropagation();
      toast2('المنتج نفدت كميته ومش متاح للطلب حاليًا');
    } else if (((prod.colors || []).filter(Boolean).length) || ((prod.sizes || []).filter(Boolean).length)) {
      e.preventDefault(); e.stopPropagation();
      toast2('اختار اللون/المقاس الأول من صفحة المنتج');
      location.href = 'product.html?p=' + encId(prod.key || prod.uid);
    }
  }, true);

  /* أي زرار في الموقع: البندل بيفتح ديالوج الطلب، والقلب بيضيف للمفضلة */
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var b = t.closest('[data-bundle-order]');
    if (b) {
      e.preventDefault();
      if (b.disabled || b.getAttribute('data-bundle-out') === '1') return toast2('البندل مش متاح — منتج منه نفدت كميته');
      toast2('افتح صفحة المنتج واختار بنود البندل من هناك');
      return;
    }
    var addCart = t.closest('[data-cart-add]');
    if (addCart) {
      e.preventDefault();
      if (addCart.disabled) return toast2('المنتج نفدت كميته ومش متاح للطلب حاليًا');
      var cartKey = addCart.getAttribute('data-cart-add');
      var cartProduct = (window.__all || []).filter(function (p) { return String(p.key || p.uid) === String(cartKey); })[0];
      if (!cartProduct || !(Number(cartProduct.stock) > 0)) return toast2('المنتج غير متاح حاليًا');
      /* له لون/مقاس؟ لازم يختار من صفحة المنتج عشان الاختيار ميضيعش في السلة */
      if (((cartProduct.colors || []).filter(Boolean).length) || ((cartProduct.sizes || []).filter(Boolean).length)) {
        toast2('اختار اللون/المقاس الأول من صفحة المنتج');
        location.href = 'product.html?p=' + encId(cartProduct.key || cartProduct.uid);
        return;
      }
      if (cartAdd(cartProduct, 1)) location.href = 'cart.html';
      return;
    }
    var w = t.closest('[data-wish]');
    if (w) {
      e.preventDefault();
      var on = wishToggleKey(w.getAttribute('data-wish'));
      w.textContent = on ? '❤️' : '🤍';
      w.classList.toggle('on', !!on);
      return;
    }
  });

  /* روابط الهيدر العلوي: بتختفي أزرار الدخول والتسجيل لما العميل يكون داخل بحسابه */
  function paintTopLinks() {
    /* الشريط العلوي بقى شريط متحرك — مفيش لينكات دخول/تسجيل/واتساب فيه */
    return;
    var bar = document.querySelector('.topbar .tb-links');
    if (!bar) return;
    var u = window.SB.user();
    var nm = (u && u.user_metadata && u.user_metadata.full_name) || (u && u.email) || '';
    bar.innerHTML = u
      ? '<a href="marketer.html">' + esc(T('nav.marketer', 'لوحة المسوّق')) + '</a>' +
        '<a class="tb-join" href="#" id="tbLogout" title="' + esc(nm) + '">' + esc(T('nav.logout', 'خروج')) + '</a>'
      : '<a href="login.html">' + esc(T('nav.login', 'تسجيل الدخول')) + '</a><a class="tb-join" href="register.html">' + esc(T('nav.join', 'سجّل كمسوق')) + '</a>';
    /* لينك لوحة الأدمن اتشال من الواجهة — الدخول من admin.html مباشرة */
    if (window.SB.siteInfo && !document.getElementById('tbSupport')) {
      window.SB.siteInfo().then(function (si) {
        var wa = String((si && si.support_wa) || '').replace(/\D/g, '');
        var line = document.querySelector('.topbar .tb-links');
        if (!line || !wa || document.getElementById('tbSupport')) return;
        var a = document.createElement('a');
        a.id = 'tbSupport';
        a.className = 'tb-support';
        a.target = '_blank';
        a.rel = 'noopener';
        a.href = 'https://wa.me/' + (wa.charAt(0) === '0' ? '2' + wa : wa);
        a.textContent = '💬 كلمنا واتساب';
        line.appendChild(a);
      }).catch(function () {});
    }
    var out = document.getElementById('tbLogout');
    if (out) out.onclick = function (ev) {
      ev.preventDefault();
      window.SB.signOut();
      location.reload();
    };
  }

  /* «حسابي» يفتح صفحة العميل دائمًا؛ لوحة المسوّق لها رابط مستقل في القائمة. */
  function hubUrl() { return 'account.html'; }

  /* ---------- الشريط العلوي: شريط متحرك بلون واحد ---------- */
  var _mqDone = false;
  function marqueeTopbar() {
    var bar = document.querySelector('.topbar') || document.querySelector('.promo-strip');
    if (!bar || _mqDone) return;
    var promo = bar.querySelector('.tb-promo');
    var links = bar.querySelector('.tb-links');
    /* تسجيل الدخول / سجّل كمسوق / واتساب اتشالوا من الشريط */
    if (links && links.parentNode) links.parentNode.removeChild(links);
    if (!promo) return;
    _mqDone = true;
    var html = promo.innerHTML;
    /* كل نسخة في غلاف واحد بعرض ثابت، وعدد زوجي: نص الشريط نسخة طبق الأصل من النص التاني */
    var copy = '<span class="mq-copy">' + html + '</span>';
    promo.innerHTML = copy + copy;
    promo.classList.add('mq-track');
    bar.classList.add('mq-bar');
    /* القياس بعد تطبيق كلاس الشريط، ونزود نسخ لحد ما نص الشريط يغطي عرض الشاشة كله */
    var copies = 2;
    while (promo.getBoundingClientRect().width / 2 < (bar.clientWidth || 0) && copies < 40) {
      promo.innerHTML += copy + copy; copies += 2;
    }
    /* سرعة ثابتة: الدورة تخلص وتبدأ على طول من غير فراغ أو انتظار */
    var half = promo.getBoundingClientRect().width / 2;
    if (half > 0) promo.style.setProperty('animation-duration', Math.max(6, half / 110) + 's', 'important');
  }

  /* ---------- لينك المسوّق في القائمة: «سجّل كمسوق» قبل التسجيل ---------- */
  var _mktNavState = null;
  function markNavMarketer() {
    var apply = function (isMkt) {
      _mktNavState = !!isMkt;
      var currentUser = !!(window.SB && window.SB.user && window.SB.user());
      var acct = currentUser && window.SB.accountType ? window.SB.accountType() : '';
      var upgrade = currentUser && !isMkt && acct === 'customer';
      var links = document.querySelectorAll('#mainNav a[href="marketer.html"], .shop-bottom-nav a[href="marketer.html"]');
      Array.prototype.forEach.call(links, function (a) {
        a.textContent = isMkt ? 'لوحة المسوّق' : (upgrade ? 'حوّل حسابك لمسوّق' : 'سجّل كمسوق');
        a.setAttribute('href', isMkt ? 'marketer.html' : (upgrade ? 'account.html?upgrade=marketer' : 'register.html?as=marketer'));
      });
      /* المسوّق يتعامل مع رصيده من لوحته؛ لا نعرض له صفحة كاش باك العميل. */
      if (isMkt) Array.prototype.forEach.call(document.querySelectorAll('a[href^="cash.html"]'), function (a) {
        a.href = 'marketer.html#wallet';
        var b = a.querySelector('b'), span = a.querySelector('span');
        if (b) b.textContent = '💰 اسحب أرباحك';
        else a.textContent = '💰 محفظة المسوّق';
        if (span) span.textContent = ' من لوحة المسوّق';
      });
      /* كارت «حسابي»: التسجيل للزائر، والتحويل بنفس البيانات للعميل المسجّل. */
      var accBtn = document.getElementById('accMktCta');
      if (accBtn) {
        accBtn.textContent = isMkt ? 'افتح لوحة المسوّق ‹' : (upgrade ? 'حوّل حسابك لمسوّق ‹' : 'سجّل كمسوق مجانًا ‹');
        accBtn.setAttribute('href', isMkt ? 'marketer.html' : (upgrade ? 'account.html?upgrade=marketer' : 'register.html?as=marketer'));
        accBtn.hidden = false;
      }
    };
    if (!window.SB || !window.SB.user || !window.SB.user()) { apply(false); return; }
    if (_mktNavState !== null) { apply(_mktNavState); return; }
    if (window.SB.isMarketer) window.SB.isMarketer().then(apply).catch(function () { apply(false); });
  }

  function paintActions() {
    paintTopLinks();
    var u0 = window.SB.user();
    var heroJoin = document.querySelector('.hero-cta a[href="register.html"]');
    if (heroJoin) heroJoin.hidden = !!u0;
    var acts = $('#navActions');
    if (!acts) { paintShopBadges(); return; }
    var u = window.SB.user();
    var isHome = (document.body.getAttribute('data-page') === 'home');
    /* مش بنعيد بناء الهيدر لو موجود — التحديث بيبقى على العدادات بس (مفيش رفة) */
    if (!acts.querySelector('.shop-bar')) {
      acts.innerHTML = shopBarHtml(isHome);
      wireShop();
    }
    paintShopBadges();
    marqueeTopbar();
    markNavMarketer();
    /* الإشعارات للمسوّق المسجّل بس — العميل العادي والزائر مبيشوفهاش */
    var nw = document.querySelector('.notif-wrap');
    if (nw) {
      nw.style.display = 'none';
      var uu = window.SB.user ? window.SB.user() : null;
      if (uu && window.SB.confirmMarketer) {
        window.SB.confirmMarketer().then(function (yes) {
          nw.style.display = yes ? '' : 'none';
        }).catch(function () {});
      }
    }
  }

  /* حفظ كود الإحالة اللي جاي في اللينك — 30 يوم من أول زيارة زي المعلن */
  (function captureRef() {
    try {
      var r = (qs('ref') || qs('r') || '').toUpperCase();
      if (r && /^[A-Z0-9-]{4,20}$/.test(r)) {
        if (localStorage.getItem('ds_ref') !== r) localStorage.setItem('ds_ref_at', String(Date.now()));
        localStorage.setItem('ds_ref', r);
        document.cookie = 'ds_ref=' + encodeURIComponent(r) + ';path=/;max-age=' + (30 * 86400) + ';SameSite=Lax';
      } else { refCode(); } /* يمسح إحالة عدّى عليها 30 يوم حتى لو الصفحة من غير lang-plus */
    } catch (e) {}
  })();

  /* علامة body.with-fabs: بندّي مساحة تحت المحتوى عشان الأزرار العائمة */
  function markFabs() {
    try { document.body.classList.add('with-fabs'); } catch (e) {}
  }

  /* شريط تنقل سفلي للموبايل (زي المتاجر الكبيرة) */
  function renderBottomNav() {
    if (document.querySelector('.shop-bottom-nav')) return;
    if (document.body.getAttribute('data-page') === 'landing') return;
    /* بس صفحات المتجر اللي فيها الهيدر — مش لوحة الأدمن/المسوّق */
    if (!document.querySelector('header.site')) return;
    var u = window.SB && window.SB.user ? window.SB.user() : null;
    var nav = document.createElement('nav');
    nav.className = 'shop-bottom-nav';
    nav.setAttribute('aria-label', 'تنقل سريع');
    nav.innerHTML =
      '<a href="index.html"><span>🏠</span>الرئيسية</a>' +
      '<a href="products.html"><span>🗂️</span>الأقسام</a>' +
      '<a href="cart.html" class="bn-cart"><span>🛒</span>السلة<i class="bn-badge" id="bnCartN">0</i></a>' +
      '<a href="wishlist.html"><span>❤️</span>المفضلة</a>' +
      '<a href="' + (u ? hubUrl() : 'login.html') + '"><span>👤</span>حسابي</a>';
    document.body.classList.add('has-bottom-nav');
    markFabs();
    document.body.appendChild(nav);
    paintBottomBadges();
  }
  function paintBottomBadges() {
    var b = document.getElementById('bnCartN');
    if (!b) return;
    var n = cartCount();
    b.textContent = n ? String(n) : '';
    b.style.display = n ? 'grid' : 'none';
  }

  function renderChrome() {
    if (chromeDone) { paintActions(); return; }
    chromeDone = true;
    renderBottomNav();
    markFabs();

    var here = (location.pathname.split('/').pop() || 'index.html');
    var nav = $('#mainNav');
    if (nav) {
      nav.innerHTML = NAV.filter(function (n) { return !n.optional || productsCount > 0; }).map(function (n) {
        var active = n.href === here ? ' active' : '';
        return '<a class="navlink' + active + '" href="' + n.href + '">' + esc(T(n.key, n.label)) + '</a>';
      }).join('');
    }
    paintActions();

    var foot = $('#siteFoot');
    if (foot) {
      foot.innerHTML =
        '<div class="foot-top wrap">' +
          '<div class="foot-brand">' +
            '<a class="foot-logo" href="index.html"><img src="assets/lang-logo-purple-v3.png?v=20261218d" alt="لانج Lang — الرئيسية" class="foot-logo-img" width="76" height="56" />' +
              '</a>' +
            '<p id="footNote">منتجات بيتية وإلكترونيات ومستلزمات بأسعار واضحة. طلب في دقيقة وتوصيل لباب البيت.</p>' +
          '</div>' +
          '<div class="foot-col"><h4>' + esc(T('foot.store', 'المتجر')) + '</h4>' +
            '<a href="index.html">الرئيسية</a><a href="category.html">الأقسام</a>' +
            '<a href="cart.html">سلة التسوق</a><a href="wishlist.html">المفضلة</a></div>' +
          '<div class="foot-col"><h4>' + esc(T('foot.marketers', 'للمسوّقين')) + '</h4>' +
            '<a href="marketer.html">لوحة المسوّق</a>' +
            '<a href="affiliate.html">برنامج المسوّقين</a>' +
            '<a href="register.html?as=marketer">حساب مسوّق جديد</a>' +
            '<a href="terms.html">شروط العمولة</a></div>' +
          '<div class="foot-col"><h4>' + esc(T('foot.help', 'المساعدة')) + '</h4>' +
            '<a href="cash.html">استلام الكاش باك</a>' +
            '<a href="support.html">الدعم والمساعدة</a>' +
            '<a href="#" id="footWa">الدعم على واتساب</a>' +
            '<a href="#" id="footMail">راسلنا بالإيميل</a>' +
            '<a href="returns.html">الاستبدال والاسترجاع</a>' +
            '<a href="privacy.html">الخصوصية</a>' +
            '<a href="terms.html">سياسة الاستخدام</a></div>' +
        '</div>' +
        '<div class="foot-bottom wrap"><span>© 2026 لانج-lang — كل الحقوق محفوظة</span></div>';
      if (window.SB.siteInfo) {
        window.SB.siteInfo().then(function (si) {
          si = si || {};
          var waNum = String(si.support_wa || '').replace(/\D/g, '');
          var mailAddr = String(si.support_email || '').trim();
          /* سطر الشريط العلوي والفوتر من إعدادات الأدمن */
          if (si.foot_note) {
            var fn = document.getElementById('footNote');
            if (fn) fn.textContent = si.foot_note;
          }
          if (!document.getElementById('waFab') && document.body.getAttribute('data-page') !== 'support') {
            var fab = document.createElement('a');
            fab.id = 'waFab';
            fab.className = 'wa-fab';
            fab.innerHTML = '<span class="wa-ic">💬</span><span class="wa-tx">الدعم</span>';
            if (waNum) {
              fab.href = 'https://wa.me/' + (waNum.charAt(0) === '0' ? '2' + waNum : waNum) + '?text=' + encodeURIComponent('مرحبًا، محتاج مساعدة');
              fab.target = '_blank';
              fab.rel = 'noopener';
              fab.setAttribute('aria-label', 'الدعم على واتساب');
            } else if (mailAddr) {
              fab.href = 'mailto:' + mailAddr;
              fab.setAttribute('aria-label', 'راسل الدعم');
            } else {
              fab.href = 'support.html';
              fab.setAttribute('aria-label', 'صفحة الدعم');
            }
            document.body.appendChild(fab);
          }
        }).catch(function () {});
      }
      if (window.SB.siteInfo) {
        window.SB.siteInfo().then(function (si) {
          si = si || {};
          var wa = String(si.support_wa || '').replace(/\D/g, '');
          var mail = String(si.support_email || '').trim();
          var a = document.getElementById('footWa');
          if (a) {
            if (wa) a.href = 'https://wa.me/' + (wa.charAt(0) === '0' ? '2' + wa : wa);
            else a.remove();
          }
          var m = document.getElementById('footMail');
          if (m) { if (mail) m.href = 'mailto:' + mail; else m.remove(); }
        }).catch(function () {});
      }
    }

    window.SB.ping().then(function (m) {
      window.SB.banner();
      document.body.setAttribute('data-mode', m || 'online');
      paintActions();
      return window.SB.countProducts();
    }).then(function (n) {
      /* عدد المنتجات مش بيغير شكل القائمة — منعًا لإعادة الرسم المتكرر */
      productsCount = n || 0;
    });
  }

  /* ---------------- إحصائيات حقيقية ---------------- */

  /* ---------------- صفحة الرئيسية ---------------- */
  /* ---------- كاتيجوريهات موحّدة (من غير أي اسم متجر) ---------- */
  var CATS = [
    { key: 'home',   label: 'المنزل والمطبخ',      m: ['housewares', 'home', 'المنزل', 'مطبخ', 'kitchen', 'أدوات منزلية'] },
    { key: 'elec',   label: 'إلكترونيات',          m: ['electron', 'إلكترون', 'الكترون', 'تكنولوجيا'] },
    { key: 'beauty', label: 'الصحة والجمال',       m: ['beauty', 'health', 'العناية', 'تجميل', 'صحة'] },
    { key: 'kids',   label: 'مستلزمات الأطفال',    m: ['nursing', 'baby', 'أطفال', 'اطفال', 'رضاعة'] },
    { key: 'fun',    label: 'ألعاب وترفيه',        m: ['entertainment', 'games', 'لعبة', 'ألعاب', 'ترفيه'] },
    { key: 'sport',  label: 'رياضة',               m: ['sport', 'رياض'] },
    { key: 'car',    label: 'مستلزمات السيارات',   m: ['car', 'سيار'] },
    { key: 'acc',    label: 'إكسسوارات وشنط',      m: ['accessor', 'إكسسوار', 'bag', 'شنط', 'حقيب'] },
    { key: 'gift',   label: 'هدايا',               m: ['gift', 'هدايا'] }
  ];
  var CAT_OTHER = { key: 'other', label: 'منتجات متنوعة' };

  /* الأقسام القادمة من قاعدة البيانات (تقدر تضيف قسم جديد من لوحة الأدمن) */
  function loadCats() {
    if (!window.SB || !SB.categoriesAll) return Promise.resolve();
    return SB.categoriesAll().then(function (rows) {
      (rows || []).forEach(function (c) {
        if (!c || !c.label) return;
        var exists = c.key === CAT_OTHER.key || c.label === CAT_OTHER.label ||
          CATS.some(function (x) { return x.key === c.key || x.label === c.label; });
        if (!exists) CATS.push({ key: c.key, label: c.label, m: [String(c.label).toLowerCase()] });
      });
    }).catch(function () {});
  }

  function catOf(p) {
    var raw = String((p && p.category) || '').trim().toLowerCase();
    if (!raw) return CAT_OTHER;
    var all = CATS.concat([CAT_OTHER]);
    /* تطابق تام مع مفتاح/اسم القسم الأول — عشان أعداد الأقسام تبقى صح
       ومفيش قسم يسرق منتجات قسم تاني بمطابقة جزئية */
    for (var k = 0; k < all.length; k++) {
      if (raw === String(all[k].key).toLowerCase() || raw === String(all[k].label).toLowerCase()) return all[k];
    }
    for (var i = 0; i < CATS.length; i++) {
      for (var j = 0; j < CATS[i].m.length; j++) {
        if (raw.indexOf(String(CATS[i].m[j]).toLowerCase()) >= 0) return CATS[i];
      }
    }
    return CAT_OTHER;
  }

  /* الأقسام اللي فيها منتجات فعلًا (بما فيها «منتجات متنوعة») بعدّادها */
  function catsPresent(all) {
    var counts = {};
    (all || []).forEach(function (p) { var c = catOf(p); counts[c.key] = (counts[c.key] || 0) + 1; });
    var list = CATS.concat([CAT_OTHER]).filter(function (c) { return counts[c.key]; })
      .map(function (c) { return { key: c.key, label: c.label, n: counts[c.key] }; });
    return { counts: counts, list: list };
  }

  function sectionHtml(title, rows, moreHref) {
    if (!rows || !rows.length) return '';
    return '<div class="sec-title"><h2>' + esc(title) + '</h2>' +
      (moreHref ? '<a href="' + moreHref + '">شوف الكل ‹</a>' : '') + '</div>' +
      '<div class="grid">' + rows.map(productCard).join('') + '</div>';
  }

  /* لو الصفحة اتكاشت عند الزائر بنسخة أقدم، بنصنع الأقسام مكانها تلقائيًا */
  function ensureBox(id, afterSelector) {
    var el = document.getElementById(id);
    if (el) return el;
    el = document.createElement('div');
    el.id = id;
    if (id === 'homeCats') el.className = 'cat-grid';
    var stepsTitle = null;
    var titles = document.querySelectorAll('.sec-title h2');
    for (var i = 0; i < titles.length; i++) {
      if (/الطلب بيمشي/.test(titles[i].textContent)) { stepsTitle = titles[i].closest('.sec-title'); break; }
    }
    var ref = stepsTitle || document.querySelector('.steps3') || document.querySelector('main');
    if (ref && ref.parentNode) ref.parentNode.insertBefore(el, ref);
    else document.body.appendChild(el);
    return el;
  }

  function pageHome() {
    var box = ensureBox('homeSections');
    box.innerHTML = '<div class="sk-row" role="status" aria-label="بنحمّل المنتجات">' + skeletonHtml(5) + '</div>';

    /* سلايدر الصورة/المنتج: بدون نصوص تسويقية، ويدعم صور الإدارة أو منتجات مختارة. */
    var heroSettings = {};
    function findHeroProduct(all, id) {
      id = String(id || '').trim().toLowerCase();
      if (!id) return null;
      for (var i = 0; i < all.length; i++) {
        var p = all[i];
        if ([p.key, p.uid, p.id, p.short_code].some(function (v) { return String(v || '').toLowerCase() === id; })) return p;
      }
      return null;
    }
    function heroUrl(src) {
      src = String(src || '').trim();
      if (!src) return '';
      try { return new URL(src, location.href).href; } catch (e) { return src; }
    }
    function paintHero(all) {
      var hero = document.getElementById('homeHero');
      var track = document.getElementById('heroSlides');
      if (!hero || !track) return;
      all = all || [];
      if (track._heroTimer) { clearInterval(track._heroTimer); track._heroTimer = null; }
      /* إعادة الرسم تنظف مستمعات اللمس القديمة حتى لا تتكرر الحركة. */
      if (track.parentNode) {
        var freshTrack = track.cloneNode(false);
        track.parentNode.replaceChild(freshTrack, track);
        track = freshTrack;
      }
      var slides = [], picked = [];
      var lines = String(heroSettings.hero_items || '').split(/\n+/);
      lines.forEach(function (line) {
        line = String(line || '').trim();
        if (!/^(product|p):/i.test(line)) return;
        var p = findHeroProduct(all, line.replace(/^(product|p):/i, ''));
        var key = p && String(p.key || p.uid || p.id || '');
        if (p && p.image_url && key && inStock(p) && picked.indexOf(key) < 0) {
          slides.push({ type: 'image', product: true, src: heroUrl(p.image_url), href: withReferral('product.html?p=' + encId(p.key || p.uid || p.id)) });
          picked.push(key);
        }
      });
      /* تعرض شريط صور منتجات فقط: من غير بانر مكتوب أو عناصر فوق المنتج. */
      var seenHeroSrc = {};
      slides.forEach(function (slide) { if (slide.src) seenHeroSrc[slide.src] = true; });
      all.forEach(function (p) {
        if (slides.length >= 3 || !p || !p.image_url || !inStock(p)) return;
        var key = String(p.key || p.uid || p.id || ''), src = heroUrl(p.image_url);
        if (!key || picked.indexOf(key) >= 0 || seenHeroSrc[src]) return;
        slides.push({ type: 'image', product: true, src: src, href: withReferral('product.html?p=' + encId(p.key || p.uid || p.id)) });
        picked.push(key); seenHeroSrc[src] = true;
      });
      if (slides.length > 3) slides = slides.slice(0, 3);

      track.innerHTML = slides.map(function (item, i) {
        return '<a class="hero-slide hero-image-slide' + (item.product ? ' hero-product-slide' : '') + '" href="' + esc(item.href || 'products.html') + '" aria-label="عرض المنتج">' +
          '<img src="' + esc(item.src) + '" alt="منتج من لانج" ' + (i === 0 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"') + ' /></a>';
      }).join('');
      hero.hidden = !slides.length;
      track.scrollLeft = 0;
      var badHeroImages = {};
      function syncHero() {
        var w = track.clientWidth || 1, slideNodes = track.querySelectorAll('.hero-slide'), count = slideNodes.length;
        var index = Math.max(0, Math.min(count - 1, Math.round(Math.abs(track.scrollLeft) / w)));
        currentIndex = index;
        var activeImage = slideNodes[index] && slideNodes[index].querySelector('img');
        if (activeImage && activeImage.naturalWidth && activeImage.naturalHeight) {
          /* تقليل ارتفاع الإطار قليلًا مع الإبقاء على الصورة كاملة دون قص. */
          hero.style.setProperty('--hero-ratio', activeImage.naturalWidth + ' / ' + (activeImage.naturalHeight * 0.96));
        }
      }
      function refreshHeroControls() {
        var remaining = track.querySelectorAll('.hero-slide').length;
        hero.hidden = !remaining;
        syncHero();
      }
      function bindHeroImage(img) {
        img.onload = syncHero;
        if (img.complete && img.naturalWidth) syncHero();
        img.onerror = function () {
          var failedSrc = heroUrl(img.getAttribute('src') || img.src);
          badHeroImages[failedSrc] = true;
          var slide = img.closest('.hero-slide');
          if (slide && slide.parentNode) slide.parentNode.removeChild(slide);
          if (!track.querySelector('.hero-slide')) {
            var fallback = null;
            for (var i = 0; i < all.length; i++) {
              var p = all[i], src = p && p.image_url ? heroUrl(p.image_url) : '';
              var fallbackId = p && (p.key || p.uid || p.id);
              if (src && fallbackId && inStock(p) && !badHeroImages[src]) {
                fallback = { src: src, href: withReferral('product.html?p=' + encId(fallbackId)) }; break;
              }
            }
            if (fallback) {
              var a = document.createElement('a');
              a.className = 'hero-slide hero-image-slide hero-product-slide';
              a.href = fallback.href;
              a.setAttribute('aria-label', 'عرض الصورة');
              a.innerHTML = '<img src="' + esc(fallback.src) + '" alt="منتج من لانج" loading="eager" />';
              track.appendChild(a);
              bindHeroImage(a.querySelector('img'));
            }
          }
          refreshHeroControls();
        };
      }
      Array.prototype.forEach.call(track.querySelectorAll('.hero-image-slide img'), bindHeroImage);
      var currentIndex = 0;
      function goToSlide(index, smooth) {
        var count = track.querySelectorAll('.hero-slide').length;
        if (count < 2) return;
        currentIndex = (Number(index) % count + count) % count;
        var left = -currentIndex * (track.clientWidth || 1);
        if (typeof track.scrollTo === 'function') track.scrollTo({ left: left, behavior: smooth ? 'smooth' : 'auto' });
        else track.scrollLeft = left;
      }
      var touchStart = null, suppressSlideClickUntil = 0;
      track.addEventListener('touchstart', function (e) {
        var t = e.touches && e.touches[0];
        if (t) touchStart = { x: t.clientX, y: t.clientY };
      }, { passive: true });
      track.addEventListener('touchend', function (e) {
        if (!touchStart || !e.changedTouches || !e.changedTouches[0]) return;
        var t = e.changedTouches[0], dx = t.clientX - touchStart.x, dy = t.clientY - touchStart.y;
        touchStart = null;
        if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.15) return;
        suppressSlideClickUntil = Date.now() + 650;
        goToSlide(currentIndex + (dx < 0 ? -1 : 1), true);
      }, { passive: true });
      track.addEventListener('click', function (e) {
        if (Date.now() < suppressSlideClickUntil) { e.preventDefault(); e.stopPropagation(); }
      }, true);
      track.onscroll = syncHero;
      syncHero();
      if (track.querySelectorAll('.hero-slide').length > 1) {
        track._heroTimer = setInterval(function () {
          if (!document.hidden) goToSlide(currentIndex + 1, true);
        }, 30000);
      }
    }
    if (window.SB && window.SB.siteInfo) {
      window.SB.siteInfo().then(function (si) { heroSettings = si || {}; paintHero(window.__homeAll || []); }).catch(function () {});
    }

    /* 1) بنعرض آخر نسخة محفوظة فورًا — الصفحة مش بتفضل فاضية */
    try {
      var cachedHome = window.SB.allProductsCached ? window.SB.allProductsCached() : null;
      if (cachedHome && cachedHome.length) { window.__homeAll = cachedHome; }
      else box.innerHTML = '<div class="sk-row" role="status" aria-label="بنحمّل المنتجات">' + skeletonHtml(5) + '</div>';
    } catch (e0) {}

    var homeStats = null; /* uid → {sold, views} الحقيقية من الأوردرات/المشاهدات */
    if (window.SB && window.SB.productsStats) {
      window.SB.productsStats().then(function (rows) {
        homeStats = {};
        (rows || []).forEach(function (r) { homeStats[String(r.uid)] = r; });
        if (window.__homeAll && window.__homeAll.length) paintHome(window.__homeAll);
      }).catch(function () { homeStats = {}; });
    }
    function paintHome(all) {
      all = (all || []).filter(Boolean);
      window.__homeAll = all;
      paintHero(all);
      if ($('#heroCount')) $('#heroCount').textContent = (all.length || 159).toLocaleString('en-US');
      if (!all.length) { box.innerHTML = '<div class="empty">مفيش منتجات متاحة حاليًا.</div>'; return; }

      /* شرائح عامة: أحدث / الأكثر مبيعاً / الأكثر مشاهدة */
      function slideSec(title, rows, moreHref, moreLabel) {
        if (!rows.length) return '';
        return '<div class="cat-sec">' +
          '<div class="sec-title"><h2>' + esc(title) + '</h2>' +
            '<a href="' + moreHref + '">' + esc(moreLabel || 'كل المنتجات') + ' ‹</a></div>' +
          '<div class="hslide">' +
            '<button type="button" class="hs-btn hs-prev" aria-label="تقديم المنتجات">‹</button>' +
            '<div class="hs-track">' + rows.map(productCard).join('') + '</div>' +
            '<button type="button" class="hs-btn hs-next" aria-label="رجوع المنتجات">›</button>' +
          '</div>' +
        '</div>';
      }
      /* الأقسام العلوية للمتاح بس — النافد ميتصدّرش الرئيسية */
      var avail = all.filter(inStock);
      var byNew = avail.slice().sort(function (a, b) {
        return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
      }).slice(0, 10);
      /* مبيعات/مشاهدات حقيقية بس: لو مفيش بيانات، تسمية صادقة من غير ادّعاء */
      var statOf = function (p, k) { return Number(((homeStats || {})[String(p.uid || p.key)] || {})[k]) || 0; };
      var hasSold = avail.some(function (p) { return statOf(p, 'sold') > 0; });
      var hasViews = avail.some(function (p) { return statOf(p, 'views') > 0; });
      var bySold = hasSold
        ? avail.filter(function (p) { return statOf(p, 'sold') > 0; })
            .sort(function (a, b) { return statOf(b, 'sold') - statOf(a, 'sold'); }).slice(0, 10)
        : avail.slice().sort(function (a, b) {
            return Number(a.rank == null ? 9999 : a.rank) - Number(b.rank == null ? 9999 : b.rank);
          }).slice(0, 10);
      var byViews = hasViews
        ? avail.filter(function (p) { return statOf(p, 'views') > 0; })
            .sort(function (a, b) { return statOf(b, 'views') - statOf(a, 'views'); }).slice(0, 10)
        : avail.filter(function (p) { return p.hot === true; }).slice(0, 10);

      var topHtml =
        slideSec('أحدث المنتجات', byNew, 'products.html?sort=new', 'كل المنتجات') +
        slideSec(hasSold ? 'الأكثر مبيعاً' : 'اختيارات مميزة', bySold,
          hasSold ? 'products.html?sort=sold' : 'products.html?sort=hot', 'كل المنتجات') +
        slideSec(hasViews ? 'الأكثر مشاهدة' : 'منتجات مختارة ليك', byViews,
          hasViews ? 'products.html?sort=views' : 'products.html?sort=hot', 'كل المنتجات');

      /* كل كاتيجوري: سلايدر بحد أقصى 10 منتجات + «اكتشف المزيد» */
      var groups = {}, order = [];
      all.forEach(function (p) {
        var c = catOf(p);
        if (!groups[c.key]) { groups[c.key] = { cat: c, rows: [] }; order.push(c.key); }
        groups[c.key].rows.push(p);
      });
      var seq = CATS.concat([CAT_OTHER]).map(function (c) { return c.key; }).filter(function (k) { return groups[k]; });

      box.innerHTML = topHtml + seq.map(function (k) {
        var g = groups[k];
        var rows = sinkOut(g.rows).slice(0, 10);
        return '<div class="cat-sec">' +
          '<div class="sec-title"><h2>' + esc(g.cat.label) + '</h2>' +
            '<a href="category.html?c=' + encodeURIComponent(k) + '">اكتشف المزيد (' +
            g.rows.length.toLocaleString('en-US') + ') ‹</a></div>' +
          '<div class="hslide">' +
            '<button type="button" class="hs-btn hs-prev" aria-label="تقديم المنتجات">‹</button>' +
            '<div class="hs-track">' + rows.map(productCard).join('') + '</div>' +
            '<button type="button" class="hs-btn hs-next" aria-label="رجوع المنتجات">›</button>' +
          '</div>' +
        '</div>';
      }).join('');

      wireSliders(box);
    }

    function loadHome(force) {
      return window.SB.allProducts(force).then(paintHome).catch(function (e) {
        if (window.__homeAll && window.__homeAll.length) { paintHome(window.__homeAll); return; }
        box.innerHTML = '<div class="empty">المنتجات مش راضية تتحمل دلوقتي — اتأكد من النت وجرّب تاني.' +
          '<br><button type="button" class="btn btn-brand btn-sm" id="homeRetry" style="margin-top:.6rem">جرّب تاني</button></div>';
        var b = document.getElementById('homeRetry');
        if (b) b.onclick = function () { loadHome(true); };
      });
    }
    if (window.__homeAll && window.__homeAll.length) paintHome(window.__homeAll);
    loadHome(false);
  }

  /* أسهم السلايدرات الأفقية */
  function wireSliders(root) {
    Array.prototype.forEach.call((root || document).querySelectorAll('.hslide'), function (hs) {
      if (hs.dataset.wired) return;
      hs.dataset.wired = '1';
      var track = hs.querySelector('.hs-track');
      var prev = hs.querySelector('.hs-prev'), next = hs.querySelector('.hs-next');
      if (!track) return;
      /* ترتيب RTL: أول منتج يبدأ من اليمين، والسهم الأيسر يقدّم للسحب لليسار. */
      track.setAttribute('dir', 'rtl');
      function step(dir) {
        var card = track.querySelector('.card');
        var w = card ? card.getBoundingClientRect().width + 14 : 240;
        var by = dir * w * 2.2;
        if (typeof track.scrollBy === 'function') track.scrollBy({ left: by, behavior: 'smooth' });
        else track.scrollLeft = (track.scrollLeft || 0) + by;
      }
      /* RTL: السهم الأيسر يقدّم بصريًا إلى المنتجات التالية عبر قيمة scroll سالبة. */
      prev && prev.addEventListener('click', function () { step(-1); });
      next && next.addEventListener('click', function () { step(1); });
      function upd() {
        var max = Math.max(0, track.scrollWidth - track.clientWidth - 4);
        /* أزرار التقديم على اليمين والرجوع على اليسار في ترتيب RTL. */
        var sl = track.scrollLeft;
        var atStart = Math.abs(sl) <= 4;
        var atEnd = Math.abs(Math.abs(sl) - max) <= 4 || Math.abs(sl) >= max - 4;
        if (prev) prev.classList.toggle('off', atEnd);
        if (next) next.classList.toggle('off', atStart);
      }
      track.addEventListener('scroll', upd);
      setTimeout(upd, 300);
    });
  }

  /* ---------------- تقييمات المنتج (زي أمازون) ---------------- */
  function starsHtml(n) {
    n = Math.round(Number(n) || 0);
    var out = '';
    for (var i = 1; i <= 5; i++) out += '<span class="st' + (i <= n ? ' on' : '') + '">★</span>';
    return out;
  }

  function renderReviews(p) {
    var box = $('#pdReviews');
    if (!box) return;
    box.innerHTML = '<div class="rev-head"><h3>' + T('pd.reviews','تقييمات العملاء') + '</h3><span class="hint">' + T('pd.loading','بنحمّل…') + '</span></div>';
    window.SB.productReviews(p.key).then(function (rows) {
      var count = rows.length;
      var avg = count ? rows.reduce(function (a, r) { return a + (Number(r.rating) || 0); }, 0) / count : 0;
      var dist = [5, 4, 3, 2, 1].map(function (st) {
        var c = rows.filter(function (r) { return Math.round(Number(r.rating) || 0) === st; }).length;
        var pct = count ? Math.round(c / count * 100) : 0;
        return '<div class="rev-bar"><span>' + st + ' ★</span><i><b style="width:' + pct + '%"></b></i><em>' + c + '</em></div>';
      }).join('');

      var list = rows.map(function (r) {
        var nm = esc(r.user_name || 'عميل');
        var dt = (r.created_at || '').slice(0, 10);
        return '<div class="rev-item">' +
           '<div class="rev-top"><b>' + nm + '</b>' + (r.verified === true ? '<small>شراء موثّق</small>' : '') + '<span class="rev-stars">' + starsHtml(r.rating) + '</span></div>' +
          '<p>' + esc(r.comment || '') + '</p>' +
          '<small>' + dt + '</small>' +
        '</div>';
      }).join('');

      box.innerHTML =
        '<div class="rev-head"><h3>' + T('pd.reviews','تقييمات العملاء') + '</h3></div>' +
        '<div class="rev-summary">' +
          '<div class="rev-avg"><b>' + (count ? avg.toFixed(1) : '—') + '</b>' +
            '<span class="rev-stars">' + starsHtml(avg) + '</span>' +
            '<small>' + count.toLocaleString('en-US') + ' تقييم</small></div>' +
          '<div class="rev-dist">' + dist + '</div>' +
        '</div>' +
        (count ? '<div class="rev-list">' + list + '</div>'
               : '<div class="empty">' + T('pd.noreviews','لسه مفيش تقييمات — كن أول واحد يقيّم المنتج.') + '</div>') +
        '<form class="rev-form" id="revForm">' +
          '<h4>اكتب تقييمك</h4>' +
          '<div class="rev-form-row">' +
            '<input id="revName" type="text" placeholder="اسمك" required />' +
            '<select id="revStars">' +
              [5, 4, 3, 2, 1].map(function (n) { return '<option value="' + n + '">' + n + ' نجوم</option>'; }).join('') +
            '</select>' +
          '</div>' +
          '<textarea id="revText" rows="3" placeholder="إيه اللي عجبك أو ماعجبكش؟ (اختياري)"></textarea>' +
          '<div class="err-line" id="revErr"></div>' +
          '<button class="btn btn-brand" type="submit">انشر التقييم</button>' +
        '</form>';

      var f = $('#revForm');
      if (f) f.onsubmit = function (e) {
        e.preventDefault();
        var err = $('#revErr'); err.textContent = '';
        var nm = ($('#revName').value || '').trim();
        var tx = ($('#revText').value || '').trim();
        if (nm.length < 2) return (err.textContent = 'اكتب اسمك');
        /* التعليق اختياري — كفاية النجوم */
        var btn = f.querySelector('button');
        btn.disabled = true; btn.textContent = 'بننشر…';
        window.SB.addReview(p.key, nm, $('#revStars').value, tx).then(function () {
          toast('شكراً! اتضاف تقييمك');
          renderReviews(p);
        }).catch(function (x) {
          btn.disabled = false; btn.textContent = 'انشر التقييم';
          err.textContent = x.message;
        });
      };
    }).catch(function () {
      box.innerHTML = '<div class="rev-head"><h3>' + T('pd.reviews','تقييمات العملاء') + '</h3></div>' +
        '<div class="empty">تعذّر تحميل التقييمات دلوقتي — اتأكد من النت وحدّث الصفحة.</div>';
    });
  }

  /* ---------------- فيديو / درايف المنتج ---------------- */
  function renderMedia(p) {
    var box = $('#pdMedia');
    if (!box) return;
    var drive = safeUrl(p.drive_url);
    var video = safeUrl(p.video_url);
    if (!drive && !video) { box.innerHTML = ''; return; }
    var embed = function (u) {
      var m = String(u).match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]+)/);
      if (m) return 'https://drive.google.com/file/d/' + m[1] + '/preview';
      var y = String(u).match(/(?:youtu\.be\/|v=)([\w-]{6,})/);
      if (y) return 'https://www.youtube.com/embed/' + y[1];
      return /^https:\/\//i.test(String(u)) ? u : '';
    };
    box.innerHTML = '<div class="pd-media"><h3>' + T('pd.media','فيديو وتفاصيل المنتج') + '</h3>' +
      (video ? '<div class="pd-video"><iframe src="' + esc(embed(video)) + '" title="فيديو المنتج" loading="lazy" allowfullscreen></iframe></div>' : '') +
      (drive ? '<a class="btn btn-soft" target="_blank" rel="noopener" href="' + esc(drive) + '">📁 ' + T('pd.drive','تفاصيل المنتج وفيديوهاته على درايف') + ' ›</a>' : '') +
      '</div>';
  }

  /* ---------------- بندل: اطلبه مع… ----------------
     البندل المعروض هو اللي صاحب المتجر حدده في بيانات المنتج (bundle_uids) بس —
     مفيش بندل تلقائي بمنتجات من نفس القسم. الطلب بيتبعت ببنوده كلها
     (uid/كمية/لون/مقاس/سعر/كاش باك) بنفس مسار السلة cart: عشان المخزون
     والعمولة والكاش باك يتحسبوا على كل بند، مش المنتج الأساسي بس. */
  function renderBundle(p, sell) {
    var box = $('#pdBundle');
    if (!box) return;
    if (!inStock(p)) {
      box.innerHTML = '<div class="empty">البندل مش متاح حاليًا — المنتج الأساسي نفدت كميته.</div>';
      return;
    }
    var saved = [];
    try { saved = Array.isArray(p.bundle_uids) ? p.bundle_uids : (typeof p.bundle_uids === 'string' ? JSON.parse(p.bundle_uids) : []); } catch (e) { saved = []; }
    saved = saved.filter(function (x) { return x && String(x) !== String(p.uid || p.key); });
    if (!saved.length) {
      box.innerHTML = '<div class="empty">مفيش بندل محدد للمنتج ده حاليًا.</div>';
      return;
    }
    box.innerHTML = '<div class="empty">بنحمّل البندل…</div>';
    window.SB.productsByUids(saved).then(function (rows) {
      var byId = {};
      (rows || []).forEach(function (x) { byId[String(x.uid)] = x; });
      var missing = saved.filter(function (id) { return !byId[String(id)]; });
      if (missing.length) {
        box.innerHTML = '<div class="empty">البندل مش متاح حاليًا — منتج منه مش موجود. كلّم الدعم أو اطلب المنتج لوحده.</div>';
        return;
      }
      var items = [{
        uid: p.uid || p.key, name: p.name, price: Number(sell) || Number(p.price) || 0,
        stock: Number(p.stock) || 0, image: (p.images && p.images[0]) || p.image_url || '',
        colors: (p.colors || []).filter(Boolean), sizes: (p.sizes || []).filter(Boolean),
        cashback: cbOfProduct(p), commission: Number(p.commission) || 0, qty: 1, main: true, color: '', size: ''
      }].concat(saved.map(function (id) {
        var x = byId[String(id)];
        return {
          uid: x.uid, name: x.name, price: Number(x.price) || 0,
          stock: Number(x.stock) || 0, image: (x.images && x.images[0]) || '',
          colors: (Array.isArray(x.colors) ? x.colors : []).filter(Boolean),
          sizes: (Array.isArray(x.sizes) ? x.sizes : []).filter(Boolean),
          cashback: Math.max(0, Number(x.cashback) || 0), commission: 0,
          qty: 1, main: false, color: '', size: '', active: x.is_active !== false
        };
      }));
      function totals() {
        var total = 0, cb = 0;
        items.forEach(function (x) { total += x.price * x.qty; cb += x.cashback * x.qty; });
        return { total: total, cb: cb };
      }
      function paint() {
        var t = totals();
        var out = items.some(function (x) { return x.active === false || !(x.stock > 0) || x.qty > x.stock; });
        box.innerHTML =
          '<div class="bundle-items">' +
            items.map(function (x, i) {
              var sel = function (list, kind, label) {
                if (!list.length) return '';
                return '<label style="display:block;font-size:.78rem;font-weight:800;margin-top:.3rem">' + label +
                  '<select data-bvar="' + kind + '" data-bi="' + i + '" style="width:100%;margin-top:.2rem;border:1px solid #e6e9f5;border-radius:10px;padding:.45rem">' +
                  '<option value="">اختار ' + label + '</option>' +
                  list.map(function (v) { return '<option' + (x[kind] === v ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('') +
                  '</select></label>';
              };
              return '<div class="bundle-item">' +
                (x.image ? '<img src="' + esc(x.image) + '" alt="' + esc(x.name) + '" loading="lazy" onerror="this.style.display=\'none\'" />'
                         : '<span class="p-ph" role="img" aria-label="مفيش صورة مسجلة للمنتج ده">🛍️</span>') +
                '<div><b>' + esc(x.name) + '</b><span>' + window.SB.money(x.price) + ' للقطعة' +
                  (x.cashback > 0 ? ' · كاش باك +' + window.SB.money(x.cashback) : '') + '</span>' +
                  (!(x.stock > 0) || x.active === false ? '<small style="color:#b42318;font-weight:800">نفدت الكمية — شيله من البندل عشان تكمل</small>' : '') +
                  sel(x.colors, 'color', 'اللون') + sel(x.sizes, 'size', 'المقاس') +
                  '<div class="qty-stepper" style="margin-top:.35rem">' +
                    '<button type="button" data-bplus="' + i + '" aria-label="زيادة كمية ' + esc(x.name) + '"' + (x.qty >= x.stock ? ' disabled' : '') + '>+</button>' +
                    '<span>' + x.qty + '</span>' +
                    '<button type="button" data-bminus="' + i + '" aria-label="تقليل كمية ' + esc(x.name) + '"' + (x.qty <= 1 ? ' disabled' : '') + '>−</button></div>' +
                  (x.main ? '' : '<button type="button" class="btn btn-ghost2 btn-sm" data-bremove="' + i + '" style="margin-top:.35rem">إزالة من البندل</button>') +
                '</div></div>';
            }).join('<span class="bundle-plus">+</span>') +
          '</div>' +
          '<div class="bundle-foot">' +
            '<div><small>إجمالي البندل (من غير الشحن)</small><b>' + window.SB.money(t.total) + '</b>' +
            (t.cb > 0 ? '<small style="display:block">كاش باك البندل: +' + window.SB.money(t.cb) + '</small>' : '') + '</div>' +
            '<button type="button" class="btn-add" id="bundleOrderBtn"' + (out ? ' disabled style="opacity:.55"' : '') + '>' +
              (out ? 'البندل مش متاح — منتج منه نفدت كميته' : 'اطلب البندل كله') + '</button>' +
          '</div>';
        Array.prototype.forEach.call(box.querySelectorAll('[data-bvar]'), function (el) {
          el.onchange = function () { items[Number(el.getAttribute('data-bi'))][el.getAttribute('data-bvar')] = el.value; };
        });
        Array.prototype.forEach.call(box.querySelectorAll('[data-bplus]'), function (b) {
          b.onclick = function () { var x = items[Number(b.getAttribute('data-bplus'))]; x.qty = intQty(x.qty + 1, x.stock); paint(); };
        });
        Array.prototype.forEach.call(box.querySelectorAll('[data-bminus]'), function (b) {
          b.onclick = function () { var x = items[Number(b.getAttribute('data-bminus'))]; x.qty = intQty(x.qty - 1); paint(); };
        });
        Array.prototype.forEach.call(box.querySelectorAll('[data-bremove]'), function (b) {
          b.onclick = function () { items.splice(Number(b.getAttribute('data-bremove')), 1); paint(); };
        });
        var ob = document.getElementById('bundleOrderBtn');
        if (ob) ob.onclick = function () {
          for (var i = 0; i < items.length; i++) {
            var x = items[i];
            if (x.colors.length && !x.color) return toast2('اختار لون «' + x.name + '» الأول');
            if (x.sizes.length && !x.size) return toast2('اختار مقاس «' + x.name + '» الأول');
            if (!(x.stock > 0) || x.qty > x.stock) return toast2('«' + x.name + '» مش متاح بالكمية دي');
          }
          if (!CUST.open) return toast2('استنى لحظة وجرّب تاني');
          CUST.open({ bundleItems: items.map(function (x) { return Object.assign({}, x); }) });
        };
      }
      paint();
    }).catch(function () {
      box.innerHTML = '<div class="empty">تعذّر تحميل البندل دلوقتي — اتأكد من النت وحدّث الصفحة. تقدر تطلب المنتج لوحده.</div>';
    });
  }

  /* ---------------- شيبس مواصفات المنتج في الكارت (ألوان / مقاسات / خامة / ضمان) ---------------- */
  var COLOR_HEX = {
    'اسود': '#111827', 'أسود': '#111827', 'black': '#111827',
    'ابيض': '#f8fafc', 'أبيض': '#f8fafc', 'white': '#f8fafc',
    'احمر': '#e11d48', 'أحمر': '#e11d48', 'red': '#e11d48',
    'ازرق': '#2563eb', 'أزرق': '#2563eb', 'blue': '#2563eb',
    'اخضر': '#16a34a', 'أخضر': '#16a34a', 'green': '#16a34a',
    'اصفر': '#eab308', 'أصفر': '#eab308', 'yellow': '#eab308',
    'رمادي': '#6b7280', 'gray': '#6b7280', 'grey': '#6b7280',
    'بني': '#92400e', 'brown': '#92400e',
    'بيج': '#e7d3b3', 'beige': '#e7d3b3',
    'وردي': '#ec4899', 'pink': '#ec4899',
    'بنفسجي': '#8b5cf6', 'purple': '#8b5cf6',
    'تركواز': '#14b8a6', 'teal': '#14b8a6',
    'ذهبي': '#d4af37', 'gold': '#d4af37',
    'فضي': '#c0c4cc', 'silver': '#c0c4cc',
    'كحلي': '#1e293b', 'nabi': '#1e293b', 'navy': '#1e293b',
    'برتقالي': '#f97316', 'orange': '#f97316',
    'سماوي': '#38bdf8', 'sky blue': '#38bdf8', 'لبني': '#7dd3fc', 'بينك': '#ec4899',
    'موف': '#c084fc', 'نبيتي': '#881337', 'زيتي': '#4d7c0f', 'كريمي': '#fef3c7',
    'navy blue': '#1e293b', 'silvery': '#c0c4cc'
  };
  function colorHex(v) {
    var k = String(v == null ? '' : v).replace(/[ًٌٍَُِّْـ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (COLOR_HEX[k]) return COLOR_HEX[k];
    for (var name in COLOR_HEX) { if (k.indexOf(name) >= 0) return COLOR_HEX[name]; }
    return '';
  }
  function chipsOf(list, max, withDot) {
    var arr = (Array.isArray(list) ? list : []).map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean);
    if (!arr.length) return '';
    var seen = {}, out = [];
    for (var i = 0; i < arr.length; i++) { var k = arr[i].toLowerCase(); if (!seen[k]) { seen[k] = 1; out.push(arr[i]); } }
    var head = out.slice(0, max || 3);
    var rest = out.length - head.length;
    var cls = withDot ? 'card-chip dot' : 'card-chip';
    return head.map(function (x) {
      var hex = withDot ? colorHex(x) : '';
      var label = withDot && window.I18N && window.I18N.color ? window.I18N.color(x) : x;
      return '<span class="' + cls + '"' + (hex ? ' style="--c:' + hex + '"' : '') + '>' + esc(label) + '</span>';
    }).join('') + (rest > 0 ? '<span class="card-chip more">+' + rest + '</span>' : '');
  }
  function cardSpecs(p) {
    if (!p) return '';
    var rows = [];
    var colors = chipsOf(p.colors, 3, true);
    if (colors) rows.push('<span class="card-chip lbl">' + T('pd.colors', 'الألوان') + '</span>' + colors);
    var sizes = chipsOf(p.sizes, 4, false);
    if (sizes) rows.push('<span class="card-chip lbl">' + T('pd.sizes', 'المقاسات') + '</span>' + sizes);
    if (p.material && String(p.material).trim()) {
      rows.push('<span class="card-chip lbl">' + T('pd.material', 'الخامة') + '</span><span class="card-chip soft">' + esc(String(p.material).trim()) + '</span>');
    }
    if (p.warranty && String(p.warranty).trim()) {
      rows.push('<span class="card-chip lbl">' + T('pd.warranty', 'الضمان') + '</span><span class="card-chip soft">' + esc(String(p.warranty).trim()) + '</span>');
    }
    if (!rows.length) return '';
    rows = rows.slice(0, 3);
    return '<div class="card-specs">' + rows.map(function (r) { return '<div class="card-spec-row">' + r + '</div>'; }).join('') + '</div>';
  }

  /* نسبة الخصم: من old_price أو من discount_pct الجاي من السيرفر */
  function offOf(p) {
    var price = Number(p && p.price) || 0;
    var oldp = Number(p && p.old_price) || 0;
    if (price > 0 && oldp > price) return Math.round(100 * (1 - price / oldp));
    var pct = Number(p && p.discount_pct) || 0;
    return (pct > 0 && pct < 100) ? Math.round(pct) : 0;
  }
  /* كاش باك المنتج: القيمة المسجّلة للمنتج بس. لو صفر مفيش كاش باك —
     ممنوع اختراع نسبة من السعر. */
  function cbOfProduct(p) {
    var c = Number(p && p.cashback) || 0;
    if (c > 0) return c;
    var n = Number(p && (p.cashback_num || p.cashback_extra)) || 0;
    return n > 0 ? n : 0;
  }

  function productCard(p) {
    var href = withReferral('product.html?p=' + encId(p.key));
    var orderHref = withReferral('order.html?prod=' + encId(p.key) +
      '&name=' + encodeURIComponent(p.name) + '&price=' + encodeURIComponent(p.price));
    var img = p.image_url
      ? '<img src="' + esc(p.image_url) + '"' + (imgSrcset(p.image_url) ? ' srcset="' + esc(imgSrcset(p.image_url)) + '" sizes="(max-width:640px) 50vw, 320px"' : '') + ' alt="' + esc(p.name) + '" loading="lazy" onerror="this.style.display=\'none\';this.parentNode.classList.add(\'img-failed\')" />'
      : '<span class="p-ph" role="img" aria-label="مفيش صورة مسجلة للمنتج ده">🛍️</span>';
    var stock = Number(p.stock) || 0;
    var offPct = offOf(p);
    return '<article class="card" data-puid="' + esc(p.key) + '">' +
      '<div class="card-media">' +
        '<a class="card-img" href="' + href + '" aria-label="' + esc(p.name) + '">' + img +
          (stock <= 0 ? '<span class="badge-off" style="background:#6b7280">نفدت</span>'
            : (offPct ? '<span class="badge-off">-' + offPct + '%</span>' : '')) +
          '<span class="card-quick">عرض سريع</span></a>' +
        '<button type="button" class="btn-wish-heart' + (wishHas(p.key) ? ' on' : '') + '" data-wish="' + esc(p.key) + '" aria-label="أضف للمفضلة" title="المفضلة">' +
          (wishHas(p.key) ? '❤️' : '🤍') + '</button>' +
      '</div>' +
      '<div class="card-body" style="height:auto;min-height:0;max-height:none;overflow:visible">' +
        '<span class="card-cat2">' + esc(catOf(p).label) + '</span>' +
        '<h3 class="card-name"><a href="' + href + '">' + esc(p.name) + '</a></h3>' +
        cardSpecs(p) +
        '<div class="stock ' + (stock > 0 ? 'ok' : 'out') + '">' +
          (stock > 0 ? 'متاح' + (stock <= LOW_STOCK ? ' <b style="color:#dc2626">· باقي قليل 🔥</b>' : '') : 'نفدت الكمية') +
          ' <span class="card-sold" data-sold-for="' + esc(p.key) + '"></span>' +
          ' <span class="card-sold" data-rating-for="' + esc(p.key) + '"></span></div>' +
        '<div class="price-row" style="flex-wrap:wrap;overflow:visible;height:auto;min-height:0;max-height:none"><span class="price">' + window.SB.money(p.price) + '</span>' +
          (offPct ? '<s class="price-old">' + window.SB.money(p.old_price) + '</s>' : '') +
          (cbOfProduct(p) > 0 ? '<span class="badge-cash" style="max-width:none;white-space:normal;overflow:visible;text-overflow:clip">كاش باك +' + window.SB.money(cbOfProduct(p)) + '</span>' : '') + '</div>' +
        '<div class="card-actions" style="height:auto;min-height:42px;flex-wrap:nowrap">' +
          (stock > 0
            ? '<a class="btn-add" href="' + href + '&order=1" style="white-space:normal;text-align:center">اطلب الآن</a>'
            : '<span class="btn-add" aria-disabled="true" style="white-space:normal;text-align:center;opacity:.55;cursor:not-allowed;pointer-events:none">نفدت الكمية</span>') +
          '<a class="btn-view" href="' + href + '">التفاصيل</a>' +
          '<button type="button" class="btn-card-cart" data-cart-add="' + esc(p.key) + '" title="أضف للسلة" aria-label="أضف للسلة"' + (stock > 0 ? '' : ' disabled') + '>🛒</button>' +
        '</div>' +
      '</div></article>';
  }

  /* ---------------- صفحة المنتج (زي أمازون/نون) ---------------- */
  function pageProduct() {
    var box = $('#productDetail');
    /* صفحة تفاصيل المنتج من غير بلوك الفلترة/المسح (خصوصًا في متجر المسوّق) */
    Array.prototype.forEach.call(
      document.querySelectorAll('#filtCard, #filtToggle, .filt-card, .filt-toggle, .filt-clear, .pl-wrap'),
      function (el) { if (el && el.parentNode) el.parentNode.removeChild(el); }
    );
    var uid = decId(qs('p') || '') || qs('id') || qs('uid');
    if (!box) return;
    if (!uid) { box.innerHTML = '<div class="empty">اختار منتج من <a href="products.html">المنتجات</a>.</div>'; return; }
    box.innerHTML = '<div class="sk-row" role="status" aria-label="بنحمّل المنتج">' + skeletonHtml(3) + '</div>';

    var pinned = Number(qs('price')) || 0;
    /* متجر المسوّق: نفس صفحة المنتج بالظبط، بس المنتج بيتجاب من متجر المسوّق */
    var storeRef = (qs('r') || qs('ref') || '').toUpperCase();
    var storeData = null;
    var loader = storeRef && window.SB.shopPublic
      ? window.SB.shopPublic(storeRef).then(function (st) {
          storeData = st || null;
          var list = (st && st.products) || [];
          var hit = list.filter(function (x) {
            return String(x.id) === String(uid) || String(x.uid) === String(uid);
          })[0];
          /* لو المنتج مش من منتجات متجر المسوّق: نجيبه من كتالوج لانج ونضيف عمولته */
          if (!hit) return window.SB.getProduct(uid);
          return {
            key: 'mkp:' + hit.id, uid: 'mkp:' + hit.id, ext_id: '',
            name: hit.name, price: hit.price, old_price: hit.old_price,
            images: (hit.images || []), image_url: hit.image_url,
            description: hit.description, details: hit.details, bullets: hit.bullets,
            category: hit.category || '', stock: hit.stock,
            cashback: cbOfProduct(hit), commission: 0,
            colors: Array.isArray(hit.colors) ? hit.colors : (hit.color ? [hit.color] : []),
            sizes: Array.isArray(hit.sizes) ? hit.sizes : [],
            material: hit.material || '', warranty: hit.warranty || '',
            qty_offers: Array.isArray(hit.qty_offers) ? hit.qty_offers : [],
            _storeName: (st && st.name) || ''
          };
        })
      : window.SB.getProduct(uid);
    loader.then(function (p) {
      if (!p) { box.innerHTML = '<div class="empty">المنتج مش موجود — يمكن اتشال. <a href="products.html">شوف المنتجات</a></div>'; return; }
      /* عدّاد المشاهدات: بيخلّي ترتيب «الأكثر مشاهدة» حقيقي */
      try { if (window.SB.productHit) window.SB.productHit(p.uid || p.key || uid); } catch (e) {}
      if (pinned > 0) p.pinned = pinned;
      /* العميل اللي برا (لينك مسوّق) بيشوف السعر + العمولة الاسترشادية.
         المسوّق من جوه لوحته بيشوف السعر الأساسي والعمولة منفصلين. */
      var isMarketerLink = !!((qs('r') || qs('ref') || '').trim());
      var commExtra = isMarketerLink ? (Number(p.commission) || 0) : 0;
      var basePrice = Number(p.price) || 0;
      var sell = pinned > 0 ? pinned : (basePrice + commExtra);
      try { if (window.DSPixels) window.DSPixels.view({ name: p.name, value: sell }); } catch (e) {}
      var siteLabel = p._storeName || 'لانج-lang';
      document.title = p.name + ' | ' + siteLabel;
      if (p._storeName && qs('ref')) {
        var sn = document.getElementById('shopName');
        if (sn) sn.textContent = p._storeName;
        var br = document.getElementById('prdBrand');
        if (br) br.setAttribute('href', 'shop.html?ref=' + encodeURIComponent(qs('ref')));
        /* صفحة منتج جوه متجر مسوّق: بيكسل إعلاناته.
           الوضع بقى بهيدر متجر المسوّق وبدون فوتر (storemode.js بيخفيه). */
        if (window.StoreFoot && storeData && !window.__storeMode) {
          var sf2 = document.getElementById('shopFoot');
          if (sf2) window.StoreFoot.paint(sf2, storeData);
        }
        try { if (window.DSPixels && storeData) window.DSPixels.fire(storeData.pixels); } catch (e) {}
      }
      (function () {
        function setMeta(attr, key, val) {
          if (!val) return;
          var el = document.querySelector('meta[' + attr + '="' + key + '"]');
          if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
          el.setAttribute('content', val);
        }
        var imgsSeo = (p.images && p.images.length ? p.images : [p.image_url]).filter(Boolean);
        var descSeo = ((p.description || p.name) + ' — السعر ' + sell + ' ج.م، الدفع عند الاستلام وشحن لكل محافظات مصر من لانج-lang.').slice(0, 160);
        setMeta('name', 'description', descSeo);
        setMeta('property', 'og:type', 'product');
        setMeta('property', 'og:title', p.name + ' | لانج-lang');
        setMeta('property', 'og:description', descSeo);
        setMeta('property', 'og:url', location.href.split('&ref=')[0].split('?ref=')[0]);
        if (imgsSeo[0]) setMeta('property', 'og:image', imgsSeo[0]);
        var ld = document.getElementById('ldProduct');
        if (!ld) { ld = document.createElement('script'); ld.type = 'application/ld+json'; ld.id = 'ldProduct'; document.head.appendChild(ld); }
        ld.textContent = JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: p.name,
          description: descSeo,
          image: imgsSeo.slice(0, 4),
          offers: {
            '@type': 'Offer',
            price: Number(sell) || 0,
            priceCurrency: 'EGP',
            availability: (Number(p.stock) || 0) > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'
          }
        });
      })();
      var imgs = (p.images && p.images.length ? p.images : [p.image_url]).filter(Boolean);
      var main = imgs[0] || '';
      var thumbs = imgs.length > 1
        ? '<div class="thumbs">' + imgs.slice(0, 8).map(function (g, i) {
            return '<img src="' + esc(g) + '" data-full="' + esc(g) + '"' + (i === 0 ? ' class="sel"' : '') +
              ' alt="' + esc(p.name) + '" loading="lazy" />';
          }).join('') + '</div>'
        : (main ? '<div class="thumbs"><img src="' + esc(main) + '" class="sel" alt="' + esc(p.name) + '" /></div>' : '');
      var orderHref = 'order.html?prod=' + encId(p.key) +
        '&name=' + encodeURIComponent(p.name) + '&price=' + encodeURIComponent(sell) +
        (refCode() ? '&ref=' + encodeURIComponent(refCode()) : '');
      var stock = Number(p.stock) || 0;
      var specs = [
        ['المتجر', 'لانج'],
        ['كود المنتج', p.ext_id || p.key || '—'],
        ['القسم', catOf(p).label],
        [T('pd.stock','المخزون'), stock > 0 ? (stock <= LOW_STOCK ? 'باقي قليل 🔥' : 'متاح') : T('prod.out','نفدت الكمية')],
        [T('pd.pay','الدفع'), T('pd.cod','عند الاستلام')],
        [T('pd.ship','التوصيل'), T('pd.allgov','لكل محافظات مصر')],
        [T('pd.updated','آخر تحديث'), (p.updated_at || '').slice(0, 10) || '—']
      ];
      if (p.material) specs.push([T('pd.material','الخامة'), p.material]);
      if (p.warranty) specs.push([T('pd.warranty','الضمان'), p.warranty]);
      if ((p.colors || []).filter(Boolean).length) specs.push([T('pd.colors','الألوان'), p.colors.filter(Boolean).join('، ')]);
      if ((p.sizes || []).filter(Boolean).length) specs.push([T('pd.sizes','المقاسات'), p.sizes.filter(Boolean).join('، ')]);
      /* مواصفات مسجلة في بيانات المنتج نفسه (specs) — من غير نص عام مخترع */
      (function () {
        var sp = p.specs;
        if (!sp) return;
        if (typeof sp === 'string') { try { sp = JSON.parse(sp); } catch (e) { if (sp.trim()) specs.push(['مواصفات', sp.trim()]); return; } }
        if (Array.isArray(sp)) sp.forEach(function (r) {
          if (r && typeof r === 'object') {
            var k = r.k || r.key || r.name || r.label, v = r.v || r.value || r.text;
            if (k && v) specs.push([String(k), String(v)]);
          } else if (r) specs.push(['مواصفة', String(r)]);
        });
        else if (typeof sp === 'object') Object.keys(sp).forEach(function (k) {
          if (sp[k] != null && String(sp[k]).trim()) specs.push([k, String(sp[k])]);
        });
      })();
      var specsHtml = specs.map(function (r) {
        return '<li><b>' + esc(r[0]) + '</b><span>' + esc(String(r[1])) + '</span></li>';
      }).join('');

      /* ===== صفحة منتج بشكل المتاجر الكبيرة: صورة يمين + شراء شمال ===== */
      /* لو السعر مثبّت من لينك المسوّق: منعرضش نسبة خصم محسوبة على سعر الكتالوج */
      var offP = pinned > 0 ? 0 : offOf(p);
      var saveAmt = offP ? Math.max(0, (Number(p.old_price) || 0) - Number(sell) || 0) : 0;
      var facts =
        '<ul class="pdp-facts">' +
          '<li><span>التوفر</span><b>' + (stock > 0 ? (stock <= LOW_STOCK ? 'باقي قليل 🔥' : 'متاح') : 'نفدت') + '</b></li>' +
          '<li><span>مدة التوصيل</span><b>2 – 5 أيام</b></li>' +
          (p.warranty ? '<li><span>الضمان</span><b>' + esc(p.warranty) + '</b></li>' : '') +
        '</ul>';
      var sizesHtml = (p.sizes && p.sizes.length)
        ? '<div class="pdp-opts"><b>' + T('pd.sizes','المقاسات') + '</b>' + p.sizes.map(function (x) {
            return '<button type="button" class="pdp-chip" data-var-size="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>' : '';
      var colorsHtml = (p.colors && p.colors.length)
        ? '<div class="pdp-opts"><b>' + T('pd.colors','الألوان') + '</b>' + p.colors.map(function (x) {
            var hx = colorHex(x);
            return '<button type="button" class="pdp-chip" data-var-color="' + esc(x) + '">' + (hx ? '<span class="pdp-dot" style="background:' + hx + '"></span>' : '') + esc(x) + '</button>'; }).join('') + '</div>' : '';
      var faq = [
        ['إزاي أطلب المنتج؟', 'اختار الكمية اللي تحبها واضغط «اطلب الآن»، اكتب اسمك ورقمك ومحافظتك، وإحنا بنكلمك لتأكيد الطلب.'],
        ['الدفع إزاي؟', 'الدفع عند الاستلام — مفيش دفع أونلاين ولا فيزا. بتدفع للمندوب لما المنتج يوصلك.'],
        ['الشحن بكام؟', 'الشحن حسب محافظتك وبيبان بالظبط في ديالوج الطلب قبل ما تأكّد.'],
        ['التوصيل بياخد كام يوم؟', 'من 2 لـ 5 أيام عمل حسب المحافظة.'],
        ['لو المنتج وصلي فيه مشكلة؟', 'كلّم الدعم وهنستبدله أو نرجّع فلوسك — راجع سياسة الاستبدال.']
      ];
      if (p.warranty) faq.push(['الضمان قد إيه؟', 'الضمان المسجل للمنتج ده: ' + p.warranty + '.']);
      var faqHtml = faq.map(function (f) {
        return '<details class="pdp-q"><summary>' + esc(f[0]) + '</summary><p>' + esc(f[1]) + '</p></details>';
      }).join('');

      box.innerHTML =
        '<div class="pdp-crumb">' +
          '<a href="index.html">' + T('nav.home','الرئيسية') + '</a><i>‹</i>' +
          '<a href="products.html">' + T('nav.products','المنتجات') + '</a><i>‹</i>' +
          '<a href="category.html?c=' + encodeURIComponent(catOf(p).key) + '">' + esc(catOf(p).label) + '</a>' +
        '</div>' +

        '<div class="pdp">' +
          '<div class="pdp-media">' +
            '<div class="pdp-imgwrap">' +
              (main ? '<img class="pdp-img" id="pdMain" src="' + esc(main) + '" alt="' + esc(p.name) + '" onerror="this.style.display=\'none\';this.parentNode.classList.add(\'img-failed\')" />'
                    : '<span class="p-ph" role="img" aria-label="مفيش صورة مسجلة للمنتج ده">🛍️</span>') +
              (stock <= 0 ? '<span class="pdp-badge out">نفدت الكمية</span>'
                : (offP ? '<span class="pdp-badge">-' + offP + '%</span>' : '')) +
            '</div>' +
            thumbs +
          '</div>' +

          '<div class="pdp-buy">' +
            '<span class="pdp-cat">' + esc(catOf(p).label) + '</span>' +
            '<h1 class="pdp-title">' + esc(p.name) + '</h1>' +
            '<div class="pdp-sub">كود المنتج: <b>' + esc(String(p.ext_id || p.key || '—').slice(0, 18)) + '</b>' +
              ' · ' + (stock > 0 ? 'متاح للطلب' : 'غير متاح حاليًا') + '</div>' +

            '<div class="pdp-pricebox">' +
              '<div class="pdp-prices">' +
                '<span class="pdp-now">' + window.SB.money(sell) + '</span>' +
                (offP ? '<s class="pdp-was">' + window.SB.money(p.old_price) + '</s>' +
                  '<span class="pdp-off">-' + offP + '%</span>' : '') +
              '</div>' +
              (saveAmt > 0 ? '<div class="pdp-save">وفّر ' + window.SB.money(saveAmt) + '</div>' : '') +
            '</div>' +

            facts +
            colorsHtml + sizesHtml +

            (cbOfProduct(p) > 0 ? '<div class="pdp-cash">💚 ' + T('pd.cashback','كاش باك') + ' <b>' + window.SB.money(cbOfProduct(p)) + '</b> على القطعة</div>' : '') +
            '<div class="pd-comm" id="pdComm" hidden></div>' +
            '<div class="pd-tiers" id="pdTiers" hidden></div>' +

            '<div class="pdp-qtyrow"><span>الكمية</span><span class="qty-stepper">' +
              '<button type="button" id="pdPlus" aria-label="زيادة الكمية"' + (stock > 0 ? '' : ' disabled') + '>+</button>' +
              '<span id="pdQtyVal">1</span>' +
              '<button type="button" id="pdMinus" aria-label="تقليل الكمية" disabled>−</button></span></div>' +

            '<div class="pd-line-total" id="pdLineTotal"></div>' +

            '<button type="button" class="pdp-cta" id="pdOrder"' + (stock > 0 ? '' : ' disabled') + '>' +
              (stock > 0 ? 'اطلب الآن — الدفع عند الاستلام' : 'نفدت الكمية') + '</button>' +
            '<div class="pdp-actions">' +
              '<button type="button" class="pdp-cart" id="pdCart"' + (stock > 0 ? '' : ' disabled') + '>' +
                (stock > 0 ? '🛒 أضف للسلة' : 'نفدت الكمية') + '</button>' +
              '<button type="button" class="pdp-wish" id="pdWish">' + (wishHas(p.key) ? '❤️ في المفضلة' : '🤍 المفضلة') + '</button>' +
            '</div>' +
            '<div class="pdp-perks">' +
              '<span>🚚 توصيل لباب البيت خلال 2–5 أيام</span><span>💵 كاش عند الاستلام</span><span>↩️ استبدال خلال 14 يوم</span>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="pdp-tabs">' +
          '<div class="pdp-tabbar" id="pdTabbar">' +
            '<button type="button" class="on" data-tab="desc">الوصف</button>' +
            '<button type="button" data-tab="specs">المواصفات</button>' +
            '<button type="button" data-tab="ship">الشحن والدفع</button>' +
            '<button type="button" data-tab="faq">الأسئلة الشائعة</button>' +
          '</div>' +
          '<div class="pdp-panel" data-panel="desc">' +
            (p.description ? '<p class="pdp-p">' + esc(p.description) + '</p>' : '<p class="pdp-p">مفيش وصف مسجل للمنتج ده لسه — اسأل الدعم عن أي تفاصيل قبل الطلب.</p>') +
            (p.details ? '<div class="pdp-note"><b>' + T('pd.details','تفاصيل المنتج') + '</b><p>' + esc(p.details) + '</p></div>' : '') +
            (p.notes ? '<div class="pdp-note"><b>' + T('pd.notes','ملاحظات') + '</b><p>' + esc(p.notes) + '</p></div>' : '') +
            '<div id="pdMedia"></div>' +
          '</div>' +
          '<div class="pdp-panel" data-panel="specs" hidden><ul class="spec-list">' + specsHtml + '</ul></div>' +
          '<div class="pdp-panel" data-panel="ship" hidden>' +
            '<ul class="pdp-ship">' +
              '<li><b>الشحن</b><span>لكل محافظات مصر — السعر بيتحدد حسب محافظتك ويظهر في ديالوج الطلب.</span></li>' +
              '<li><b>الدفع</b><span>عند الاستلام فقط — مفيش دفع أونلاين.</span></li>' +
              '<li><b>المدة</b><span>من 2 لـ 5 أيام عمل حسب المحافظة.</span></li>' +
              '<li><b>الاستبدال</b><span>لو وصلك فيه مشكلة كلّم الدعم وهنستبدله — راجع صفحة الاستبدال.</span></li>' +
            '</ul>' +
          '</div>' +
          '<div class="pdp-panel" data-panel="faq" hidden><div class="pdp-faq">' + faqHtml + '</div></div>' +
        '</div>' +

        '<div class="pdp-lower">' +
          '<div id="pdReviews" class="pdp-revs"></div>' +
        '</div>' +

        '<div class="sec-title"><h2>' + T('pd.bundle','اطلبهم مع بعض (بندل)') + '</h2></div>' +
        '<div class="bundle-box" id="pdBundle"><div class="empty">' + T('pd.loadbundle','بنحمّل البندل…') + '</div></div>' +
        '<div class="sec-title"><h2>' + T('sec.related','منتجات مشابهة') + '</h2><a href="products.html">' + T('btn.seeAll','كل المنتجات') + ' ‹</a></div>' +
        '<div class="grid" id="relGrid" role="status" aria-label="بنحمّل منتجات مشابهة">' + skeletonHtml(4) + '</div>';

      /* العمولة بتظهر للمسوّق المسجّل بس — الزائر أو العميل العادي مش بيشوفها خالص */
      if (window.SB.isMarketer && window.SB.user && window.SB.user()) {
        window.SB.isMarketer().then(function (yes) {
          var el = $('#pdComm');
          if (!yes || !el) return;
          if (!window.SB.user()) return;
          /* لو اللينك بسعر مثبّت: عمولته = السعر اللي حدده - سعر الكتالوج (نفس حساب السيرفر) */
          var c = Number(p.commission) || 0, cb = cbOfProduct(p);
          if (pinned > 0) c = Math.min(Math.max(0, Math.round(pinned - basePrice)), Math.round(basePrice) * 2);
          if (!c && !cb) return;
          el.innerHTML = '🧑‍💼 عمولتك: <b>' + window.SB.money(c) + '</b> للقطعة' +
            (cb ? ' · كاش باك العميل <b>' + window.SB.money(cb) + '</b>' : '');
          el.hidden = false;
        }).catch(function () {});
      }

      /* تبويبات صفحة المنتج */
      var tb = $('#pdTabbar');
      if (tb) {
        Array.prototype.forEach.call(tb.querySelectorAll('[data-tab]'), function (b) {
          b.onclick = function () {
            var k = b.getAttribute('data-tab');
            Array.prototype.forEach.call(tb.querySelectorAll('[data-tab]'), function (x) { x.classList.toggle('on', x === b); });
            Array.prototype.forEach.call(document.querySelectorAll('#productDetail .pdp-panel'), function (pn) {
              pn.hidden = pn.getAttribute('data-panel') !== k;
            });
          };
        });
      }

      $$('#productDetail .thumbs img').forEach(function (im) {
        im.onclick = function () {
          $$('#productDetail .thumbs img').forEach(function (x) { x.classList.remove('sel'); });
          im.classList.add('sel');
          if ($('#pdMain')) $('#pdMain').src = im.getAttribute('data-full') || im.src;
        };
      });

      var qty = 1;
      /* عروض الكمية اللي الأدمن بيحددها للمنتج: [{qty:2, price:550}] */
      var tierList = (Array.isArray(p.qty_offers) ? p.qty_offers : []).filter(function (t) {
        return t && Number(t.qty) > 1 && Number(t.price) > 0;
      }).map(function (t) { return { qty: Number(t.qty), price: Number(t.price) + commExtra }; })
        .sort(function (a, b) { return a.qty - b.qty; });
      function tierOf(n) {
        var hit = tierList.filter(function (t) { return t.qty === Number(n); })[0];
        return hit || null;
      }
      function lineOf(n) {
        var t = tierOf(n);
        if (t) return { total: t.price * n, save: Math.max(0, (sell - t.price) * n), unit: t.price };
        var l = window.SB.qtyLine(sell, n);
        return { total: l.total, save: l.save, unit: sell };
      }
      function paintTiers() {
        var box2 = $('#pdTiers');
        if (!box2) return;
        if (!tierList.length) { box2.hidden = true; box2.innerHTML = ''; return; }
        box2.hidden = false;
        var tiers = [{ qty: 1, price: sell }].concat(tierList);
        box2.innerHTML = '<b class="pd-tiers-h">' + T('pd.offer','اختر العرض') + '</b>' + tiers.map(function (t) {
          var save = sell > 0 ? Math.round(100 * (1 - t.price / sell)) : 0;
          return '<button type="button" class="pd-tier" data-tq="' + t.qty + '"' +
            (stock > 0 && t.qty <= stock ? '' : ' disabled') + '>' +
            'اشتري ' + t.qty + '<span>' + window.SB.money(t.price) + '/قطعة</span>' +
            (save > 0 ? '<em>وفّر ' + save + '%</em>' : '') + '</button>';
        }).join('');
        Array.prototype.forEach.call(box2.querySelectorAll('[data-tq]'), function (b) {
          b.onclick = function () {
            if (stock <= 0) return toast2('المنتج نفدت كميته ومش متاح للطلب حاليًا');
            setQty(Number(b.getAttribute('data-tq')) || 1);
            Array.prototype.forEach.call(box2.querySelectorAll('.pd-tier'), function (x) { x.classList.remove('on'); });
            b.classList.add('on');
          };
        });
      }
      function upd() {
        qty = intQty(qty, stock > 0 ? stock : 1);
        var a = $('#pdOrder'); if (a) a.setAttribute('data-qty', qty);
        if ($('#pdQtyVal')) $('#pdQtyVal').textContent = qty;
        if ($('#pdMinus')) $('#pdMinus').disabled = qty <= 1;
        if ($('#pdPlus')) $('#pdPlus').disabled = stock <= 0 || qty >= stock;
        var lt = $('#pdLineTotal');
        if (lt) {
          var line = lineOf(qty);
          lt.innerHTML = qty > 1
            ? 'الإجمالي لـ ' + pieceWord(qty) + ': <b>' + window.SB.money(line.total) + '</b>' +
              ' <small>(توفير ' + window.SB.money(line.save) + ')</small>'
            : '';
        }
      }
      /* اختيار اللون/المقاس من صفحة المنتج — بيروح للسلة ولديالوج الطلب */
      $$('#productDetail [data-var-color], #productDetail [data-var-size]').forEach(function (chip) {
        chip.onclick = function () {
          var attr = chip.hasAttribute('data-var-color') ? 'data-var-color' : 'data-var-size';
          $$('#productDetail [' + attr + ']').forEach(function (x) {
            x.classList.remove('sel'); x.style.borderColor = ''; x.style.background = ''; x.style.color = '';
          });
          chip.classList.add('sel');
          chip.style.borderColor = '#5b4bff'; chip.style.background = '#efeaff'; chip.style.color = '#3b2fd6';
        };
      });
      function pickedVariant() {
        var c = $('#productDetail [data-var-color].sel'), z = $('#productDetail [data-var-size].sel');
        return { color: c ? c.getAttribute('data-var-color') : '', size: z ? z.getAttribute('data-var-size') : '' };
      }
      if ($('#pdCart')) $('#pdCart').onclick = function () {
        if (stock <= 0) return toast2('المنتج نفدت كميته ومش متاح للطلب حاليًا');
        var v = pickedVariant();
        if ((p.colors || []).filter(Boolean).length && !v.color) return toast2('اختار اللون الأول');
        if ((p.sizes || []).filter(Boolean).length && !v.size) return toast2('اختار المقاس الأول');
        cartAdd(p, qty, v);
      };
      if ($('#pdWish')) $('#pdWish').onclick = function () {
        var on = wishToggle(p);
        this.textContent = on ? '❤️ في المفضلة' : '🤍 المفضلة';
      };
      function setQty(n) { if (stock <= 0) { qty = 1; upd(); return; } qty = Math.max(1, Math.min(stock, n)); upd(); }
      paintTiers();
      if ($('#pdMinus')) $('#pdMinus').onclick = function () { setQty(qty - 1); };
      if ($('#pdPlus')) $('#pdPlus').onclick = function () { setQty(qty + 1); };
      upd();
      if (stock <= 0 && $('#pdOrder')) $('#pdOrder').disabled = true;

      renderReviews(p);
      renderMedia(p);
      renderBundle(p, sell);
      initCustOrder(p, sell, stock, tierList);
      if (qs('order') === '1' && stock > 0 && CUST.open) {
        setTimeout(function () { CUST.open(null); }, 400);
      }

      window.SB.allProducts().then(function (all) {
        var g = $('#relGrid');
        if (!g) return;
        var same = (all || []).filter(function (x) { return x.key !== p.key && catOf(x).key === catOf(p).key; });
        var rest = (all || []).filter(function (x) { return x.key !== p.key && catOf(x).key !== catOf(p).key; });
        var rows = sinkOut(same.concat(rest)).slice(0, 8);
        g.innerHTML = rows.length ? rows.map(productCard).join('')
          : '<div class="empty" style="grid-column:1/-1">' + T('pd.norel','مفيش منتجات مشابهة حاليًا.') + '</div>';
      }).catch(function () {
        var g2 = $('#relGrid');
        if (g2) g2.innerHTML = '<div class="empty" style="grid-column:1/-1">تعذّر تحميل المنتجات المشابهة — اتأكد من النت وحدّث الصفحة.</div>';
      });
    }).catch(function (e) {
      box.innerHTML = '<div class="empty">تعذّر تحميل المنتج: ' + esc(e.message) + '</div>';
    });
  }


  /* ---------------- ديالوج طلب المنتج للعميل (زي ديالوج المسوّق) ---------------- */
  var CUST = { open: null, setBundle: null };

  function initCustOrder(p, sell, stock, tierList) {
    tierList = Array.isArray(tierList) ? tierList : [];
    /* نفس حساب عروض الكمية المعروض في صفحة المنتج بالظبط */
    function tierOf(n) {
      return tierList.filter(function (t) { return t.qty === Number(n); })[0] || null;
    }
    function lineFor(price, qty, bundle) {
      var t = bundle ? null : tierOf(qty);
      if (t) return { total: t.price * qty, save: Math.max(0, (price - t.price) * qty), unit: t.price, tier: true };
      var l = window.SB.qtyLine(price, qty);
      return { total: l.total, save: l.save, unit: price, tier: false };
    }
    var modal = $('#custOrd');
    if (!modal) return;
    var curName = p.name, curPrice = sell, curImg = p.image_url || ((p.images && p.images[0]) || '');
    var isBundle = false, bundleItems = [];
    var VAR = { color: '', size: '' };   /* اختيارات الطلب: اللون والمقاس */
    var isMarketerOrder = !!(window.SB.isMktConfirmed && window.SB.isMktConfirmed()) ||
      (window.SB.accountType && window.SB.accountType() === 'marketer');
    var marketerRef = '';
    var roleChecked = !window.SB.user();
    var roleReady = roleChecked ? Promise.resolve(false) : window.SB.isMarketer().then(function (yes) {
      roleChecked = true;
      isMarketerOrder = !!yes;
      if (!isMarketerOrder) return false;
      return window.SB.myProfile().then(function (profile) {
        marketerRef = profile && profile.ref_code ? profile.ref_code : '';
        if (window.SB.setAccountType) window.SB.setAccountType('marketer');
        return true;
      }).catch(function () { return true; });
    }).catch(function () { roleChecked = true; return isMarketerOrder; });
    var cbUnit = Math.max(0, cbOfProduct(p));
    if ($('#coCbBox')) {
      $('#coCbBox').hidden = !(cbUnit > 0);
      if ($('#coCbVal')) $('#coCbVal').textContent = window.SB.money(cbUnit);
    }
    var cashMode = function () {
      if (isMarketerOrder) return 'marketer';
      var r = document.querySelector('input[name="coCashMode"]:checked');
      return (r && r.value) || 'discount';
    };
    roleReady.then(function () {
      if ($('#coCashMarketerNote')) $('#coCashMarketerNote').hidden = !isMarketerOrder;
      if (isMarketerOrder) {
        document.querySelectorAll('.co-cash-opt, #coPayBox, #coBalBox').forEach(function (el) { el.hidden = true; });
        if ($('#coCbBox')) $('#coCbBox').hidden = !(cbUnit > 0);
      }
      paint();
    });
    var payBox = function () {
      var b = $('#coPayBox');
      if (!b) return;
      b.style.display = cashMode() === 'customer' ? '' : 'none';
      if (cashMode() !== 'customer' && $('#coPayInfo')) $('#coPayInfo').value = '';
    };
    var SHIP = {};
    var shipOf = function (g) { return Number(SHIP[g]) || 0; };
    if (window.SB.shippingRates) {
      window.SB.shippingRates().then(function (rows) {
        (rows || []).forEach(function (r) { SHIP[r.gov] = Number(r.price) || 0; });
        paint();
      }).catch(function () {});
    }
    function paintProd() {
      if (!$('#coProd')) return;
      var vars = [VAR.color ? ('اللون: ' + VAR.color) : '', VAR.size ? ('المقاس: ' + VAR.size) : '']
        .filter(Boolean).join(' · ');
      $('#coProd').innerHTML = (curImg ? '<img src="' + esc(curImg) + '" alt="' + esc(curName) + '" onerror="this.style.display=\'none\'" />' : '') +
        '<div><b>' + esc(curName) + '</b><small>' + window.SB.money(curPrice) + ' · الدفع عند الاستلام' +
        (vars ? '<br><span class="co-var-line">' + esc(vars) + '</span>' : '') + '</small></div>';
    }
    paintProd();

    /* ---------------- اللون والمقاس (لو المنتج فيه اختيارات) ---------------- */
    function paintVariants() {
      var host = $('#coVariants');
      if (!host) return;
      var cols = (p.colors || []).filter(Boolean);
      var szs = (p.sizes || []).filter(Boolean);
      if (!cols.length && !szs.length) { host.hidden = true; host.innerHTML = ''; return; }
      host.hidden = false;
      var opts = function (arr) {
        return arr.map(function (x) {
          var v = String(typeof x === 'object' ? (x.name || x.value || x.label || '') : x);
          return '<option value="' + esc(v) + '">' + esc(v) + '</option>';
        }).join('');
      };
      host.innerHTML =
        (cols.length ? '<label>اللون<select id="coColor"><option value="">اختار اللون</option>' + opts(cols) + '</select></label>' : '') +
        (szs.length ? '<label>المقاس<select id="coSize"><option value="">اختار المقاس</option>' + opts(szs) + '</select></label>' : '');
      if ($('#coColor')) $('#coColor').onchange = function () { VAR.color = this.value; paintProd(); };
      if ($('#coSize')) $('#coSize').onchange = function () { VAR.size = this.value; paintProd(); };
    }
    paintVariants();

    fillGovs($('#coGov'));
    if ($('#coCity')) fillCities($('#coCity'), '');
    if ($('#coGov')) $('#coGov').onchange = function () {
      fillCities($('#coCity'), this.value);
      paint();
    };
    if ($('#coQty')) $('#coQty').oninput = paint;
    Array.prototype.forEach.call(document.querySelectorAll('input[name="coCashMode"]'), function (r) {
      r.onchange = function () { payBox(); paint(); };
    });

    var u = window.SB.user();
    var meta = (u && u.user_metadata) || {};

    /* رصيد العميل (كاش باك متاح) — يتستخدم كخصم على الأوردر */
    var BAL = 0;
    if (u && window.SB.custMe) {
      window.SB.custMe().then(function (d) {
        BAL = Math.max(0, Number(d && d.wallet && d.wallet.available) || 0);
        if (BAL > 0 && $('#coBalBox')) {
          $('#coBalBox').hidden = false;
          if ($('#coBalVal')) $('#coBalVal').textContent = window.SB.money(BAL);
          paint();
        }
      }).catch(function () {});
      if ($('#coUseBal')) $('#coUseBal').onchange = paint;
    }
    if (u) {
      window.SB.myProfile().then(function (pr) {
        if ($('#coName') && !$('#coName').value) $('#coName').value = (pr && pr.name) || meta.full_name || '';
        /* رقم الموبايل مبيتملاش أوتوماتيك — العميل هو اللي يكتب رقمه بإيده */
        if ($('#coGov') && meta.gov) { $('#coGov').value = meta.gov; fillCities($('#coCity'), meta.gov, meta.city || ''); }
        paint();
      }).catch(function () {});
    }

    function bundleTotals() {
      var total = 0, cb = 0, units = 0;
      bundleItems.forEach(function (x) {
        total += (Number(x.price) || 0) * intQty(x.qty);
        cb += (Number(x.cashback) || 0) * intQty(x.qty);
        units += intQty(x.qty);
      });
      return { total: total, cb: cb, units: units };
    }
    function paint() {
      var box = $('#coSum');
      if (!box) return;
      var qty = isBundle ? 1 : intQty(($('#coQty') || {}).value);
      if (!isBundle && $('#coQty') && String($('#coQty').value) !== String(qty) && document.activeElement !== $('#coQty')) $('#coQty').value = qty;
      var bt = isBundle ? bundleTotals() : null;
      var line = isBundle ? { total: bt.total, unit: bt.total, save: 0, tier: false } : lineFor(curPrice, qty, false);
      var ship = shipOf((($('#coGov') || {}).value) || '');
      var mode = cashMode();
      var cbTotal = isBundle ? bt.cb : cbUnit * qty;
      var disc = mode === 'discount' ? cbTotal : 0;
      var useBal = ($('#coUseBal') && $('#coUseBal').checked)
        ? Math.min(BAL, Math.max(0, line.total + ship - disc)) : 0;
      var total = Math.max(0, line.total + ship - disc - useBal);
      box.innerHTML = (isBundle
        ? bundleItems.map(function (x) {
            return esc(x.name) + ' × ' + intQty(x.qty) +
              ((x.color || x.size) ? ' (' + esc([x.color ? 'لون ' + x.color : '', x.size ? 'مقاس ' + x.size : ''].filter(Boolean).join(' — ')) + ')' : '') +
              ': <b>' + window.SB.money((Number(x.price) || 0) * intQty(x.qty)) + '</b><br>';
          }).join('') + 'مجموع البندل: <b>' + window.SB.money(bt.total) + '</b>'
        : 'سعر القطعة: <b>' + window.SB.money(line.unit) + '</b> × ' + qty) +
        (line.tier && line.save ? ' · عرض الكمية وفّر: <b>-' + window.SB.money(line.save) + '</b>'
          : (line.save ? ' · خصم 7% على القطعة التانية: <b>-' + window.SB.money(line.save) + '</b>' : '')) +
        '<br>الشحن: <b>' + (ship ? window.SB.money(ship) : 'بيتحدد بالمحافظة') + '</b>' +
        (disc ? '<br>خصم كاش باك المنتج: <b>-' + window.SB.money(disc) + '</b>' : '') +
        (useBal ? '<br>خصم من رصيدك: <b>-' + window.SB.money(useBal) + '</b>' : '') +
        '<br>الإجمالي: <b>' + window.SB.money(total) + '</b>';
      box.setAttribute('data-bal', String(useBal));
      box.setAttribute('data-total', String(total));
    }

    var open = function () {
      modal.hidden = false;
      document.body.style.overflow = 'hidden';
      payBox();
      paint();
      if ($('#coName') && !$('#coName').value) $('#coName').focus();
      else if ($('#coPhone') && !$('#coPhone').value) $('#coPhone').focus();
    };
    var close = function () { modal.hidden = true; document.body.style.overflow = ''; };

    if ($('#pdQtyVal') && $('#coQty')) $('#coQty').value = ($('#pdQtyVal') || {}).textContent || 1;
    CUST.open = function (bundle) {
      if (!(stock > 0)) { toast2('المنتج نفدت كميته ومش متاح للطلب حاليًا'); return; }
      if (bundle && Array.isArray(bundle.bundleItems) && bundle.bundleItems.length) {
        bundleItems = bundle.bundleItems;
        isBundle = true;
        curName = 'بندل: ' + bundleItems.map(function (x) { return x.name + ' ×' + intQty(x.qty); }).join(' + ');
        curPrice = bundleItems.reduce(function (a, x) { return a + (Number(x.price) || 0) * intQty(x.qty); }, 0);
        var mainIt = bundleItems.filter(function (x) { return x.main; })[0] || bundleItems[0];
        VAR.color = mainIt.color || ''; VAR.size = mainIt.size || '';
        if ($('#coColor')) $('#coColor').value = VAR.color;
        if ($('#coSize')) $('#coSize').value = VAR.size;
        if ($('#coCbBox')) $('#coCbBox').hidden = !(bundleItems.some(function (x) { return Number(x.cashback) > 0; }));
        paintProd();
        if ($('#coQty')) { $('#coQty').value = 1; $('#coQty').disabled = true; }
      } else {
        isBundle = false; bundleItems = [];
        if ($('#coCbBox')) $('#coCbBox').hidden = !(cbUnit > 0);
        curName = p.name; curPrice = sell;
        /* اللون/المقاس المختارين في صفحة المنتج ييجوا معاه للديالوج */
        var pc = $('#productDetail [data-var-color].sel'), pz = $('#productDetail [data-var-size].sel');
        if (pc) { VAR.color = pc.getAttribute('data-var-color'); if ($('#coColor')) $('#coColor').value = VAR.color; }
        if (pz) { VAR.size = pz.getAttribute('data-var-size'); if ($('#coSize')) $('#coSize').value = VAR.size; }
        paintProd();
        if ($('#coQty')) { $('#coQty').disabled = false; $('#coQty').max = stock; }
      }
      paint();
      open();
    };
    if ($('#pdOrder')) $('#pdOrder').onclick = function (e) {
      e.preventDefault();
      if (!(stock > 0)) return toast2('المنتج نفدت كميته ومش متاح للطلب حاليًا');
      var q = ($('#pdQtyVal') || {}).textContent;
      if (q && $('#coQty')) $('#coQty').value = Number(q) || 1;
      CUST.open(null);
    };
    modal.querySelectorAll('[data-close]').forEach(function (b) { b.onclick = close; });
    modal.onclick = function (e) { if (e.target === modal) close(); };

    var form = $('#custOrdForm');
    if (!form) return;
    form.onsubmit = function (e) {
      e.preventDefault();
      if (!roleChecked) {
        if ($('#coErr')) $('#coErr').textContent = 'بنتأكد من نوع الحساب…';
        roleReady.then(function () { if (form.requestSubmit) form.requestSubmit(); });
        return;
      }
      var err = $('#coErr'), btn = $('#coSave');
      if (err) err.innerHTML = '';
      var nm = ($('#coName') || {}).value || '';
      var ph = String(($('#coPhone') || {}).value || '').replace(/\D/g, '');
      var gov = ($('#coGov') || {}).value || '';
      var city = cityValue($('#coCity'));
      var addr = ($('#coAddr') || {}).value || '';
      var qty = isBundle ? 1 : intQty(($('#coQty') || {}).value);
      var note = ($('#coNote') || {}).value || '';
      var fail = function (m) { if (err) err.textContent = m; };
      if (nm.trim().length < 3) return fail('اكتب اسمك بالكامل');
      if (!/^01[0-9]{9}$/.test(ph)) return fail('رقم الموبايل لازم 11 رقم ويبدأ بـ 01');
      if (!gov) return fail('اختار المحافظة');
      if (!city) return fail('اختار المدينة / المنطقة — أو اختار «أخرى» واكتبها');
      if (!(stock > 0)) return fail('المنتج نفدت كميته ومش متاح للطلب حاليًا');
      if (!isBundle && qty > stock) return fail('الكمية دي أكبر من المتاح — قلّل الكمية وجرّب تاني');
      if (isBundle) {
        for (var bi = 0; bi < bundleItems.length; bi++) {
          var bx = bundleItems[bi];
          if ((bx.colors || []).length && !bx.color) return fail('اختار لون «' + bx.name + '» من البندل الأول');
          if ((bx.sizes || []).length && !bx.size) return fail('اختار مقاس «' + bx.name + '» من البندل الأول');
        }
      }
      /* اللون والمقاس: لازم يختار لو المنتج فيه اختيارات */
      var hasCols = !isBundle && !!((p.colors || []).filter(Boolean).length);
      var hasSizes = !isBundle && !!((p.sizes || []).filter(Boolean).length);
      if (hasCols) {
        VAR.color = ($('#coColor') || {}).value || '';
        if (!VAR.color) { var se = $('#coColor'); if (se) se.focus(); return fail('اختار اللون الأول'); }
      }
      if (hasSizes) {
        VAR.size = ($('#coSize') || {}).value || '';
        if (!VAR.size) { var se2 = $('#coSize'); if (se2) se2.focus(); return fail('اختار المقاس الأول'); }
      }
      var payInfo = ($('#coPayInfo') ? ($('#coPayInfo').value || '').trim() : '');
      var cbAny = isBundle ? bundleItems.some(function (x) { return Number(x.cashback) > 0; }) : cbUnit > 0;
      if (!isMarketerOrder && cbAny && cashMode() === 'customer' && payInfo.length < 4) {
        return fail('اكتب رقم المحفظة أو انستا باي اللي تستلم عليه الكاش باك');
      }
      var bt2 = isBundle ? bundleTotals() : null;
      var line = isBundle ? { total: bt2.total, unit: bt2.total } : lineFor(curPrice, qty, false);
      var unitPrice = isBundle ? Math.round((bt2.total / (bt2.units || 1)) * 100) / 100 : line.unit;
      var ship = shipOf(gov);
      var mode = cashMode();
      var cbTotal = isBundle ? bt2.cb : cbUnit * qty;
      var disc = mode === 'discount' ? cbTotal : 0;
      var useBalSubmit = (!isMarketerOrder && $('#coUseBal') && $('#coUseBal').checked)
        ? Math.min(BAL, Math.max(0, line.total + ship - disc)) : 0;
      var grand = Math.max(0, line.total + ship - disc - useBalSubmit);
      if (isMarketerOrder && !marketerRef) return fail('مش قادرين نتحقق من كود المسوّق الآن. جرّب تاني بعد لحظات.');
      if (btn) { btn.disabled = true; btn.textContent = 'بنأكد الطلب…'; }
      /* البندل: إعادة فحص كل بند من السيرفر لحظة الطلب قبل الإرسال */
      var preCheck = isBundle
        ? window.SB.productsByUids(bundleItems.map(function (x) { return x.uid; })).then(function (rows) {
            var byId = {};
            (rows || []).forEach(function (r) { byId[String(r.uid)] = r; });
            bundleItems.forEach(function (x) {
              var r = byId[String(x.uid)];
              if (!r || r.is_active === false || !(Number(r.stock) > 0)) throw new Error('«' + x.name + '» نفدت كميته — شيله من البندل وجرّب تاني');
              if (intQty(x.qty) > Number(r.stock)) throw new Error('كمية «' + x.name + '» أكبر من المتاح — قلّلها وجرّب تاني');
              if (!x.main && Number(r.price) !== Number(x.price)) throw new Error('سعر «' + x.name + '» اتغيّر — حدّث الصفحة وجرّب تاني');
            });
          })
        : Promise.resolve();
      preCheck.then(function () { return createOrderChecked(isBundle ? {
        key: 'cart:' + Date.now(), platform: 'store', name: curName,
        qty: bt2.units, price: unitPrice, shipping: ship, total: grand,
        items: bundleItems.map(function (x) {
          return { uid: x.uid, name: x.name, qty: intQty(x.qty), price: Number(x.price) || 0,
            color: x.color || null, size: x.size || null,
            cashback: (Number(x.cashback) || 0) * intQty(x.qty),
            commission: (Number(x.commission) || 0) * intQty(x.qty),
            image_url: x.image || '' };
        }),
        customer_name: nm.trim(), phone: ph,
        color: VAR.color || null, size: VAR.size || null,
        gov: gov, city: gov + ' — ' + city, address: addr,
        note: [note, 'بندل: ' + bundleItems.map(function (x) {
          return x.name + ' ×' + intQty(x.qty) + ((x.color || x.size) ? ' (' + [x.color ? 'لون ' + x.color : '', x.size ? 'مقاس ' + x.size : ''].filter(Boolean).join(' — ') + ')' : '');
        }).join(' + ')].filter(Boolean).join(' | '),
        image_url: p.image_url || '', markup: 0,
        commission: bundleItems.reduce(function (a, x) { return a + (Number(x.commission) || 0) * intQty(x.qty); }, 0),
        cashback_amount: cbTotal, cashback_mode: isMarketerOrder ? 'self' : (cbTotal > 0 ? mode : 'self'),
        cb_pay_info: (!isMarketerOrder && mode === 'customer' ? payInfo : null),
        ref: isMarketerOrder ? marketerRef : (refCode() || null)
      } : {
        key: p.key, name: curName, qty: qty, price: unitPrice, shipping: ship,
        total: grand, customer_name: nm.trim(), phone: ph,
        color: VAR.color || null, size: VAR.size || null,
        gov: gov, city: gov + ' — ' + city, address: addr, note: note,
        image_url: p.image_url || '', markup: 0, commission: 0,
        cashback_amount: cbTotal, cashback_mode: isMarketerOrder ? 'self' : (cbTotal > 0 ? mode : 'self'),
        cb_pay_info: (!isMarketerOrder && mode === 'customer' ? payInfo : null),
        ref: isMarketerOrder ? marketerRef : (refCode() || null)
      }); }).then(function (o) {
        modal.hidden = true; document.body.style.overflow = '';
        var ord = (o && o.row) ? o.row : (o || {});
        try { if (window.DSPixels) window.DSPixels.purchase({ value: grand, id: ord.order_no || ord.id || '' }); } catch (e) {}
        /* خصم الرصيد بعد نجاح الطلب المؤكد، وبنستنى تأكيده */
        var balPromise = deductBalance(ord.id || ord.order_no, useBalSubmit);
        var box = $('#productDetail');
        if (box) {
          box.insertAdjacentHTML('afterbegin',
            '<div class="ok-box">تم إرسال طلبك ✅ رقم الطلب: <b>#' +
            esc(ord.order_no || ord.id || '') + '</b><br>هنتواصل معاك على ' +
            esc(ph) + ' لتأكيد الطلب قبل الشحن.' +
            ((VAR.color || VAR.size)
              ? '<br>الاختيارات: ' + esc([VAR.color ? ('لون ' + VAR.color) : '', VAR.size ? ('مقاس ' + VAR.size) : ''].filter(Boolean).join(' — '))
              : '') +
            (cbTotal > 0
              ? (isMarketerOrder
                  ? '<br>كاش باك المنتج <b>' + window.SB.money(cbTotal) + '</b> هيتسجل في محفظة المسوّق بعد استحقاقه.'
                  : (mode === 'discount'
                    ? '<br>كاش باك المنتج اتخصم من قيمة الأوردر ✅'
                    : '<br>كاش باك المنتج <b>' + window.SB.money(cbTotal) + '</b> بيتاح في محفظتك بعد 14 يوم من التسليم.'))
              : '') + '</div>');
          box.scrollIntoView({ behavior: 'smooth', block: 'start' });
          balPromise.then(function (okBal) {
            if (!okBal && useBalSubmit > 0) {
              box.insertAdjacentHTML('afterbegin',
                '<div class="ok-box" style="border-color:#b42318;color:#b42318">⚠️ خصم الرصيد (' +
                window.SB.money(useBalSubmit) + ') ما اتأكدش — رصيدك لسه زي ما هو، والمستحق عند الاستلام بقى <b>' +
                window.SB.money(grand + useBalSubmit) + '</b>. كلّم الدعم برقم الطلب لو عايز تظبطها.</div>');
            }
          });
        }

      }).catch(function (x) {
        if (btn) { btn.disabled = false; btn.textContent = 'تأكيد الطلب'; }
        fail('⚠️ الطلب ما اتسجلش: ' + (x.message || x));
      });
    };
  }

  function pageProducts() {
    var state = { q: qs('q'), cat: qs('cat'), min: 0, max: 0, sort: qs('sort') || (qs('q') ? 'relevance' : 'new') };
    if (state.sort === 'best') state.sort = 'sold'; /* اسم قديم لنفس الترتيب */
    var form = $('#prodSearch');
    var grid = $('#prodGrid');
    var stats = {};   /* uid → صفحة عرض على دفعات: مش بنرندر 600 كارت مرة واحدة */
    var PAGE = 24, SHOWN = 24;

    if (form) form.onsubmit = function (e) {
      e.preventDefault();
      state.q = ($('#qInput').value || '').trim();
      /* البحث بيترتب بالصلة صراحة — مش ترتيب تاني شغال في الخلفية */
      if (state.q) { state.sort = 'relevance'; if ($('#sortSel')) $('#sortSel').value = 'relevance'; }
      SHOWN = PAGE;
      paint();
    };
    if ($('#qInput') && state.q) $('#qInput').value = state.q;
    if ($('#sortSel')) {
      $('#sortSel').value = state.sort;
      $('#sortSel').onchange = function () { state.sort = this.value; SHOWN = PAGE; paint(); };
    }

    /* 1) لو فيه نسخة محفوظة بنرسمها فورًا (الصفحة مش بتفضل فاضية) */
    var cached = window.SB.allProductsCached ? window.SB.allProductsCached() : null;
    if (cached && cached.length) { window.__all = cached; paint(); }
    else if (grid && !grid.children.length) {
      grid.innerHTML = skeletonHtml(6);
    }
    /* 2) بنجيب الأحدث؛ لو النت وقع بنعرض زرار إعادة المحاولة */
    function loadProducts(force) {
      if (grid && !grid.querySelector('.card')) {
        grid.innerHTML = skeletonHtml(6);
      }
      return window.SB.allProducts(force).then(function (all) {
        window.__all = all || []; paint();
      }).catch(function (e) {
        grid.innerHTML = '<div class="empty" style="grid-column:1/-1">المنتجات مش راضية تتحمل دلوقتي — اتأكد من النت وجرّب تاني.' +
          '<br><button type="button" class="btn btn-brand btn-sm" id="prodRetry" style="margin-top:.6rem">جرّب تاني</button></div>';
        var b = document.getElementById('prodRetry');
        if (b) b.onclick = function () { loadProducts(true); };
      });
    }
    loadProducts(false);
    /* أرقام المبيعات/المشاهدات/التقييمات الحقيقية للترتيب.
       لو مفيش بيانات فعلية، التسمية بتتظبط بدل ادّعاء «الأكثر». */
    function honestSortLabels() {
      var sel = $('#sortSel');
      if (!sel) return;
      var anySold = Object.keys(stats).some(function (k) { return Number(stats[k].sold) > 0; });
      var anyViews = Object.keys(stats).some(function (k) { return Number(stats[k].views) > 0; });
      var anyRate = Object.keys(stats).some(function (k) { return Number(stats[k].reviews) > 0; });
      Array.prototype.forEach.call(sel.options, function (o) {
        if (o.value === 'sold') o.textContent = anySold ? 'الأكثر مبيعًا' : 'المبيعات (لسه مفيش بيانات)';
        if (o.value === 'views') o.textContent = anyViews ? 'الأكثر مشاهدة' : 'المشاهدات (لسه مفيش بيانات)';
        if (o.value === 'rate') {
          o.textContent = anyRate ? 'الأعلى تقييمًا' : 'التقييم (لسه مفيش تقييمات)';
          o.disabled = !anyRate;
        }
      });
      if (state.sort === 'rate' && !anyRate) { state.sort = 'new'; sel.value = 'new'; }
    }
    function paintRatings() {
      Array.prototype.forEach.call(document.querySelectorAll('[data-rating-for]'), function (el) {
        var st = stats[el.getAttribute('data-rating-for')] || {};
        var n = Number(st.reviews) || 0;
        el.textContent = n > 0 ? '· ★ ' + (Number(st.rating) || 0).toFixed(1) + ' (' + n.toLocaleString('en-US') + ' تقييم)' : '';
      });
    }
    if (window.SB.productsStats) {
      window.SB.productsStats().then(function (rows) {
        (rows || []).forEach(function (r) { stats[String(r.uid)] = r; });
        honestSortLabels(); paintRatings();
        if (state.sort === 'rate' || state.sort === 'views' || state.sort === 'sold') paint();
      }).catch(function () { honestSortLabels(); });
    }

    ['#filtMin', '#filtMax'].forEach(function (sel) {
      var el = $(sel);
      if (!el) return;
      el.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); applyPrice(); } });
    });
    function applyPrice() {
      state.min = Math.max(0, Number(($('#filtMin') || {}).value) || 0);
      state.max = Math.max(0, Number(($('#filtMax') || {}).value) || 0);
      /* نطاق معكوس (من أكبر من إلى): بنبدّلهم ونوري العميل بدل نتيجة فاضية مضللة */
      if (state.min > 0 && state.max > 0 && state.min > state.max) {
        var tmp = state.min; state.min = state.max; state.max = tmp;
        if ($('#filtMin')) $('#filtMin').value = state.min;
        if ($('#filtMax')) $('#filtMax').value = state.max;
        toast2('نطاق السعر كان معكوس — بدّلناه من ' + state.min + ' إلى ' + state.max + ' ج');
      }
      SHOWN = PAGE;
      paint();
    }
    function resetPage() { SHOWN = PAGE; }
    if ($('#filtApply')) $('#filtApply').onclick = function () { resetPage(); applyPrice(); };
    if ($('#moreBtn')) $('#moreBtn').onclick = function () {
      SHOWN += PAGE;
      paint();
    };
    if ($('#filtClear')) $('#filtClear').onclick = function () {
      state.cat = ''; state.min = 0; state.max = 0; state.q = ''; SHOWN = PAGE;
      if (state.sort === 'relevance') { state.sort = 'new'; if ($('#sortSel')) $('#sortSel').value = 'new'; }
      if ($('#filtMin')) $('#filtMin').value = '';
      if ($('#filtMax')) $('#filtMax').value = '';
      if ($('#qInput')) $('#qInput').value = '';
      paint();
    };
    if ($('#filtToggle')) $('#filtToggle').onclick = function () {
      var card = $('#filtCard');
      if (!card) return;
      var on = card.classList.toggle('open');
      this.setAttribute('aria-expanded', on ? 'true' : 'false');
    };

    function sortRows(rows) {
      var by = state.sort;
      if (by === 'hot') return rows.sort(function (a, b) {
        return Number(a.rank == null ? 999 : a.rank) - Number(b.rank == null ? 999 : b.rank);
      });
      if (by === 'high') return rows.sort(function (a, b) { return (Number(b.price) || 0) - (Number(a.price) || 0); });
      if (by === 'low') return rows.sort(function (a, b) { return (Number(a.price) || 0) - (Number(b.price) || 0); });
      if (by === 'new') return rows.sort(function (a, b) {
        return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
      });
      if (by === 'cashback') return rows.sort(function (a, b) {
        return cbOfProduct(b) - cbOfProduct(a) ||
               (Number(b.price) || 0) - (Number(a.price) || 0);
      });
      if (by === 'rate') return rows.sort(function (a, b) {
        var ra = stats[a.uid] || {}, rb = stats[b.uid] || {};
        return (Number(rb.rating) || 0) - (Number(ra.rating) || 0) ||
               (Number(rb.reviews) || 0) - (Number(ra.reviews) || 0);
      });
      /* الأكثر مشاهدة: عدد مشاهدات المنتج الحقيقية */
      if (by === 'views') return rows.sort(function (a, b) {
        var va = Number((stats[a.uid] || {}).views) || 0, vb = Number((stats[b.uid] || {}).views) || 0;
        return vb - va || String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
      });
      /* الأكثر مبيعًا: مبيعات الموقع الحقيقية (من الأوردرات) */
      return rows.sort(function (a, b) {
        var sa = stats[a.uid] || {}, sb2 = stats[b.uid] || {};
        return (Number(sb2.sold) || 0) - (Number(sa.sold) || 0) ||
               (Number(sb2.views) || 0) - (Number(sa.views) || 0) ||
               (Number(a.rank == null ? 999 : a.rank) - Number(b.rank == null ? 999 : b.rank));
      });
    }

    function paint() {
      var all = window.__all || [];
      var terms = normAr(state.q).split(/\s+/).filter(function (t) { return t.length > 1; });
      var rows = [], baseRows = [];
      var anyHot = all.some(function (p) { return p.hot === true; });
      all.forEach(function (p) {
        if (state.sort === 'hot' && anyHot && p.hot !== true) return;
        var pr = Number(p.price) || 0;
        if (state.min > 0 && pr < state.min) return;
        if (state.max > 0 && pr > state.max) return;
        if (terms.length) {
          /* الصلة من الاسم والقسم أساسًا؛ الوصف بيكسر التعادل بس ومبيجيبش منتج لوحده */
          var hits = fuzzyScore(String(p.name || '') + ' ' + catOf(p).label + ' ' + String(p.category || ''), terms);
          if (!hits) return;
          p.__hits = hits + Math.min(2, fuzzyScore(String(p.description || ''), terms) / 10);
        }
        baseRows.push(p);
        if (state.cat && catOf(p).key !== state.cat) return;
        rows.push(p);
      });
      if (terms.length && state.sort === 'relevance') {
        rows.sort(function (a, b) { return (b.__hits || 0) - (a.__hits || 0); });
      } else if (state.sort !== 'relevance') sortRows(rows);
      else rows.sort(function (a, b) { return String(b.updated_at || '').localeCompare(String(a.updated_at || '')); });
      rows = sinkOut(rows); /* النافد آخر العرض دايمًا */
      var cl = $('#countLine');
      /* بنعرض على دفعات (24 منتج) — و«عرض المزيد» بيكمل لحد آخر منتج */
      var part = rows.slice(0, SHOWN);
      if (cl) {
        cl.innerHTML = (state.q
          ? 'نتائج البحث عن «<b>' + esc(state.q) + '</b>»' +
            (state.sort === 'relevance' ? ' — مرتبة حسب الصلة' : ' — مرتبة حسب اختيارك في الترتيب') +
            ' <button type="button" class="filt-clear" id="clearSearch">مسح البحث ✕</button><br>'
          : '') +
          (rows.length ? ('بنعرض ' + prodWord(part.length) + ' من ' + prodWord(rows.length)) : 'مفيش نتائج');
        var cs = document.getElementById('clearSearch');
        if (cs) cs.onclick = function () {
          state.q = ''; if ($('#qInput')) $('#qInput').value = '';
          if (state.sort === 'relevance') { state.sort = 'new'; if ($('#sortSel')) $('#sortSel').value = 'new'; }
          SHOWN = PAGE; paint();
        };
      }
      grid.innerHTML = rows.length ? part.map(productCard).join('')
        : '<div class="empty" style="grid-column:1/-1">مفيش منتجات مطابقة' +
          (state.q ? ' لبحث «' + esc(state.q) + '»' : '') + ' — جرّب كلمة تانية أو شيل الفلاتر.</div>';
      paintRatings();
      var more = $('#moreBtn');
      if (more) {
        var rest = rows.length - part.length;
        more.hidden = rest <= 0;
        more.style.display = rest > 0 ? '' : 'none';
        more.textContent = rest > 0 ? ('عرض المزيد — فاضل ' + prodWord(rest)) : 'عرض المزيد';
      }

      /* الأقسام بعدد المنتجات (نفس شكل الفلتر) */
      var box = $('#filtCats');
      if (box) {
        /* أعداد الأقسام على نفس البحث ونطاق السعر الحاليين، مش الكتالوج كله */
        var list = [{ key: '', label: 'كل المنتجات', n: baseRows.length }].concat(catsPresent(baseRows).list);
        box.innerHTML = list.map(function (c) {
          return '<button type="button" class="fc-row' + ((state.cat || '') === c.key ? ' on' : '') +
            '" data-fcat="' + esc(c.key) + '"><span>' + esc(c.label) + '</span><i>' + c.n.toLocaleString('en-US') + '</i></button>';
        }).join('');
        box.onclick = function (e) {
          var b = e.target.closest && e.target.closest('[data-fcat]');
          if (!b) return;
          state.cat = b.getAttribute('data-fcat');
          SHOWN = PAGE;
          paint();
        };
      }
      /* شرائح الأقسام القديمة لو الصفحة فيها */
      var chips = $('#catChips');
      if (chips) {
        chips.innerHTML = [{ key: '', label: 'كل المنتجات' }].concat(catsPresent(all).list)
          .map(function (c) {
            return '<a class="chip' + ((state.cat || '') === c.key ? ' active' : '') +
              '" href="products.html' + (c.key ? '?cat=' + encodeURIComponent(c.key) : '') + '">' + esc(c.label) + '</a>';
          }).join('');
      }
    }
  }

  /* ---------------- صفحة القسم ---------------- */
  function pageCategory() {
    var key = qs('c') || '';
    var cur = null;
    if (key) {
      cur = CATS.filter(function (c) { return c.key === key; })[0] || (key === 'other' ? CAT_OTHER : null);
    }
    var grid = $('#catGrid');
    var tiles = $('#allCats');
    var chips = $('#catChips');
    var title = $('#catTitle');
    var sub = $('#catSub');
    var cl = $('#catCount');

    var crumb = $('#catCrumb');
    if (cur && title) {
      title.textContent = cur.label;
      if (crumb) crumb.textContent = cur.label;
      document.title = cur.label + ' | لانج-lang';
    } else if (crumb) {
      crumb.textContent = 'الأقسام';
    }

    /* مؤشر تحميل لحد ما المنتجات توصل — مفيش فراغ أبيض */
    if (grid && !grid.children.length) grid.innerHTML = skeletonHtml(6);
    if (tiles && !key && !tiles.children.length) {
      tiles.innerHTML = '<div class="empty" role="status">بنحمّل الأقسام…</div>';
    }
    function paintCats(all) {
      all = all || [];
      window.__all = all;
      var present = catsPresent(all);
      var counts = present.counts;
      var list = present.list;

      function tile(c, n) {
        return '<a class="cat-tile" href="category.html?c=' + encodeURIComponent(c.key) + '">' +
          '<b>' + esc(c.label) + '</b><span>' + n.toLocaleString('en-US') + ' منتج</span></a>';
      }

      if (tiles) {
        tiles.hidden = !!key;           /* اختار قسم؟ يبقى الكروت متظهرش */
        tiles.innerHTML = key ? '' : list.map(function (c) {
          return '<a class="cat-tile" href="category.html?c=' + encodeURIComponent(c.key) + '">' +
            '<b>' + esc(c.label) + '</b><span>' + (counts[c.key] || 0).toLocaleString('en-US') + ' منتج</span></a>';
        }).join('');
      }

      if (chips) {
        chips.innerHTML = ['<a class="chip' + (!key ? ' active' : '') + '" href="category.html">كل الأقسام</a>']
          .concat(list.map(function (c) {
            return '<a class="chip' + (key === c.key ? ' active' : '') + '" href="category.html?c=' +
              encodeURIComponent(c.key) + '">' + esc(c.label) + '</a>';
          })).join('');
      }

      var rows = key
        ? sinkOut(all.filter(function (p) { return catOf(p).key === key; }))
        : [];

      if (cl) {
        cl.textContent = key
          ? (rows.length ? 'بنعرض ' + rows.length.toLocaleString('en-US') + ' منتج في القسم' : '')
          : (all.length ? all.length.toLocaleString('en-US') + ' منتج في ' + list.length.toLocaleString('en-US') + ' قسم — اختار قسم تعرض منتجاته' : '');
      }

      if (grid) {
        if (!key) {
          grid.innerHTML = '';
        } else {
          grid.innerHTML = rows.length ? rows.map(productCard).join('')
            : '<div class="empty" style="grid-column:1/-1">مفيش منتجات في القسم ده حاليًا.</div>';
        }
      }

      if (!key && sub) sub.textContent = 'اختار القسم اللي يعجبك — كل منتجات القسم في صفحة واحدة.';
      else if (sub && cur) sub.textContent = 'كل منتجات ' + cur.label + ' في صفحة واحدة — الأسعار والمخزون متحدّثين.';
    }
    var cachedCats = window.SB.allProductsCached ? window.SB.allProductsCached() : null;
    if (cachedCats && cachedCats.length) paintCats(cachedCats);
    window.SB.allProducts().then(paintCats).catch(function (e) {
      if (window.__all && window.__all.length) return;
      if (grid) grid.innerHTML = '<div class="empty" style="grid-column:1/-1">تعذّر تحميل المنتجات — اتأكد من النت وجرّب تاني.' +
        '<br><button type="button" class="btn btn-brand btn-sm" id="catRetry" style="margin-top:.6rem">جرّب تاني</button></div>';
      var b = document.getElementById('catRetry');
      if (b) b.onclick = function () { location.reload(); };
    });
  }

  /* ---------------- صفحة السلة ----------------
     منطق السلة هنا في store.js (كان في shop.js): إعادة تحقق من السعر
     والمخزون قبل الطلب، عمولة وكاش باك حقيقيين من بيانات المنتج،
     واللون/المقاس بيوصلوا للأوردر. */
  function pageCart() {
    var box = $('#cartList');
    if (!box) return;
    var SHIP = {}, BAL = 0, freeMin = 0;
    var fresh = {};        /* uid → أحدث بيانات منتج (أو null لو مش متاح) */
    var freshLoaded = false;
    var priceNotes = {};   /* uid → رسالة تغيّر السعر */

    function shipOf(gov) { return Number(SHIP[gov]) || 0; }
    function balUse(total) {
      var cb = $('#cUseBal');
      if (!cb || !cb.checked || BAL <= 0) return 0;
      return Math.min(BAL, Math.max(0, Number(total) || 0));
    }
    function prodOf(it) { return freshLoaded ? fresh[it.uid] : undefined; }
    function isOut(it) {
      var p = prodOf(it);
      return freshLoaded && (!p || p.active === false || !(Number(p.stock) > 0));
    }
    function overQty(it) {
      var p = prodOf(it);
      if (!p || !(Number(p.stock) > 0)) return false;
      /* مجموع نفس المنتج بكل ألوانه ومقاساته ضد المخزون، مش كل بند لوحده */
      var sum = cartRead().filter(function (x) { return x.uid === it.uid; })
        .reduce(function (t, x) { return t + intQty(x.qty); }, 0);
      return sum > Math.floor(Number(p.stock));
    }
    /* سعر البند: أحدث سعر (أو المثبّت من لينك مسوّق) + عرض الكمية لو منطبق */
    function lineFor(it) {
      var p = prodOf(it);
      var qty = Math.max(1, Number(it.qty) || 1);
      var price = (p && !it.pinned) ? (Number(p.price) || 0) : (Number(it.price) || 0);
      var tier = null;
      if (p && !it.pinned && Array.isArray(p.qty_offers)) {
        tier = p.qty_offers.filter(function (t) {
          return t && Number(t.qty) === qty && Number(t.price) > 0;
        })[0] || null;
      }
      if (tier) {
        var tp = Number(tier.price);
        return { unit: tp, total: tp * qty, full: price * qty, save: Math.max(0, (price - tp) * qty), tier: true };
      }
      var l = window.SB.qtyLine(price, qty);
      return { unit: price, total: l.total, full: l.full, save: l.save, tier: false };
    }
    function cbOf(it) {
      var p = prodOf(it);
      var unit = p ? cbOfProduct(p) : (Number(it.cashback) || 0);
      return unit * Math.max(1, Number(it.qty) || 1);
    }
    function commOf(it) {
      var p = prodOf(it);
      var qty = Math.max(1, Number(it.qty) || 1);
      if (it.pinned && p) return Math.max(0, (Number(it.price) || 0) - (Number(p.price) || 0)) * qty;
      var unit = p ? (Number(p.commission) || 0) : (Number(it.commission) || 0);
      return unit * qty;
    }
    function totals() {
      var full = 0, total = 0, cb = 0, comm = 0, units = 0;
      cartRead().forEach(function (it) {
        var l = lineFor(it);
        full += l.full; total += l.total; cb += cbOf(it); comm += commOf(it);
        units += intQty(it.qty);
      });
      var gov = (($('#cGov') || {}).value) || '';
      var ship = (freeMin > 0 && total >= freeMin) ? 0 : shipOf(gov);
      return { full: full, total: total, save: full - total, cb: cb, comm: comm,
               units: units, ship: ship, gov: gov, useBal: balUse(total + ship) };
    }

    function renderCart() {
      var items = cartRead();
      var normChanged = false;
      items.forEach(function (it) { var q = intQty(it.qty); if (q !== it.qty) { it.qty = q; normChanged = true; } });
      if (normChanged) cartWrite(items);
      var form = $('#cartForm'), go = $('#goCheckout'), submit = $('#cSubmit');
      if (!items.length) {
        box.innerHTML = '<div class="empty" style="padding:2rem 1rem">السلة فاضية — <a href="products.html">اختار منتجات من هنا</a></div>';
        /* سلة فاضية: مفيش ملخص ولا نموذج إتمام ولا زراري تأكيد */
        if ($('#cartSum')) $('#cartSum').hidden = true;
        if (go) go.hidden = true;
        if (submit) { submit.disabled = true; submit.hidden = true; }
        if (form && !($('#cDone') && !$('#cDone').hidden)) form.hidden = true;
        paintShopBadges();
        return;
      }
      if ($('#cartSum')) $('#cartSum').hidden = false;
      if (go) go.hidden = false;
      if (submit) submit.hidden = false;
      if (form) form.hidden = false;
      var blocked = items.some(function (it) { return isOut(it) || overQty(it); });
      if (go) {
        go.setAttribute('aria-disabled', blocked ? 'true' : 'false');
        go.style.opacity = blocked ? '.55' : '';
        go.style.pointerEvents = blocked ? 'none' : '';
      }
      if (submit) submit.disabled = blocked;

      box.innerHTML = items.map(function (it, idx) {
        var l = lineFor(it), out = isOut(it), over = overQty(it);
        var vars = [it.color ? ('اللون: ' + it.color) : '', it.size ? ('المقاس: ' + it.size) : '']
          .filter(Boolean).join(' · ');
        return '<div class="cart-item" data-idx="' + idx + '">' +
          (it.image ? '<img src="' + esc(it.image) + '" alt="' + esc(it.name) + '" loading="lazy" onerror="this.style.display=\'none\'" />'
                    : '<span class="p-ph" role="img" aria-label="مفيش صورة مسجلة للمنتج ده">🛍️</span>') +
          '<div class="ci-body"><b>' + esc(it.name) + '</b>' +
            '<small>' + window.SB.money(l.unit) + ' للقطعة' +
              (l.tier ? ' · عرض كمية' : ((Number(it.qty) > 1) ? ' · خصم 7% على التانية' : '')) + '</small>' +
            (vars ? '<small>' + esc(vars) + '</small>' : '') +
            (priceNotes[it.uid] ? '<small style="color:#b42318;font-weight:800">' + esc(priceNotes[it.uid]) + '</small>' : '') +
            (out ? '<small style="color:#b42318;font-weight:800">نفدت الكمية — شيله من السلة عشان تكمل الطلب</small>'
              : (over ? '<small style="color:#b42318;font-weight:800">الكمية أكبر من المتاح — قلّلها عشان تكمل الطلب</small>' : '')) +
            '<div class="qty-stepper" style="margin-top:.35rem">' +
              '<button type="button" data-act="plus" aria-label="زيادة الكمية"' + (out || over ? ' disabled' : '') + '>+</button>' +
              '<span>' + intQty(it.qty).toLocaleString('en-US') + '</span>' +
              '<button type="button" data-act="minus" aria-label="تقليل الكمية"' + (out || intQty(it.qty) <= 1 ? ' disabled' : '') + '>−</button></div>' +
          '</div>' +
          '<div style="text-align:center"><div class="ci-total">' + window.SB.money(l.total) + '</div>' +
            '<button type="button" class="btn btn-ghost2 btn-sm" data-act="remove" style="margin-top:.35rem">حذف</button></div>' +
          '</div>';
      }).join('');

      $$('.cart-item', box).forEach(function (row) {
        var idx = Number(row.getAttribute('data-idx'));
        function mutate(fn) {
          var a = cartRead();
          if (!a[idx]) return;
          fn(a, a[idx]);
          cartWrite(a); renderCart();
        }
        var minus = row.querySelector('[data-act="minus"]'),
            plus = row.querySelector('[data-act="plus"]'),
            rem = row.querySelector('[data-act="remove"]');
        if (minus) minus.onclick = function () {
          mutate(function (a, it) { it.qty = intQty(intQty(it.qty) - 1); });
        };
        if (plus) plus.onclick = function () {
          var it = cartRead()[idx];
          if (!it || isOut(it)) return toast2('المنتج نفدت كميته ومش متاح للطلب حاليًا');
          var p = prodOf(it);
          if (p && overQty(Object.assign({}, it, { qty: intQty(it.qty) + 1 }))) return toast2('دي أكبر كمية متاحة من المنتج ده');
          mutate(function (a, x) { x.qty = intQty(x.qty) + 1; });
        };
        if (rem) rem.onclick = function () {
          mutate(function (a) { a.splice(idx, 1); });
          toast2('اتشال من السلة');
        };
      });

      var t = totals();
      if ($('#csRows')) {
        $('#csRows').innerHTML =
          '<div class="cs-row"><span>الإجمالي قبل الخصم</span><b>' + window.SB.money(t.full) + '</b></div>' +
          (t.save > 0 ? '<div class="cs-row save"><span>خصم الكمية</span><b>-' + window.SB.money(t.save) + '</b></div>' : '') +
          (t.cb > 0 ? '<div class="cs-row save"><span>كاش باك هيرجعلك</span><b>+' + window.SB.money(t.cb) + '</b></div>' : '') +
          '<div class="cs-row"><span>الشحن <small style="color:var(--muted); font-weight:700">(مرة واحدة للطلب كله)</small></span><b>' +
            (t.ship ? window.SB.money(t.ship)
              : ((freeMin > 0 && t.total >= freeMin) ? 'مجاني' : 'بيتحدد بالمحافظة')) + '</b></div>' +
          (t.useBal > 0 ? '<div class="cs-row save"><span>خصم من رصيدك</span><b>-' + window.SB.money(t.useBal) + '</b></div>' : '') +
          '<div class="cs-row total"><span>الإجمالي</span><b>' + window.SB.money(Math.max(0, t.total + t.ship - t.useBal)) + '</b></div>' +
          (blocked ? '<div class="cs-row"><span style="color:#b42318;font-weight:800">فيه منتج نفدت كميته أو كميته أكبر من المتاح — عدّل السلة الأول</span></div>' : '');
      }
      paintShopBadges();
    }

    /* إعادة التحقق من السعر والمخزون من السيرفر قبل العرض والطلب */
    function revalidate() {
      var items = cartRead();
      var uids = [];
      items.forEach(function (it) { if (uids.indexOf(it.uid) < 0) uids.push(it.uid); });
      var pingP = (window.SB && window.SB.ping) ? window.SB.ping() : Promise.resolve('online');
      return pingP.then(function (mode) {
        if (mode === 'demo') throw new Error('offline');
        return Promise.all(uids.map(function (u) {
          return window.SB.getProduct(u).catch(function () { return null; });
        }));
      }).then(function (rows) {
        fresh = {}; freshLoaded = true; priceNotes = {};
        uids.forEach(function (u, i) { fresh[u] = rows[i] || null; });
        var a = cartRead(), changed = false;
        a.forEach(function (it) {
          var p = fresh[it.uid];
          if (!p) return;
          if (!it.pinned && Number(p.price) !== Number(it.price)) {
            priceNotes[it.uid] = 'السعر اتحدّث من ' + window.SB.money(it.price) + ' لـ ' + window.SB.money(p.price);
            it.price = Number(p.price) || 0; changed = true;
          }
          if (p.name && it.name !== p.name) { it.name = p.name; changed = true; }
          var img = (p.images && p.images[0]) || p.image_url || '';
          if (img && it.image !== img) { it.image = img; changed = true; }
          it.cashback = cbOfProduct(p);
          it.commission = Number(p.commission) || 0;
        });
        if (changed) cartWrite(a);
        renderCart();
        return true;
      }).catch(function () {
        /* الاتصال واقع: منعرضش نجاح وهمي ومنكملش طلب ببيانات قديمة */
        freshLoaded = false;
        renderCart();
        if (cartRead().length && $('#cErr')) {
          $('#cErr').textContent = '⚠️ مقدرناش نتحقق من الأسعار والمخزون دلوقتي — اتأكد من النت وحدّث الصفحة قبل تأكيد الطلب.';
        }
        var go2 = $('#goCheckout'), sub2 = $('#cSubmit');
        if (go2) { go2.setAttribute('aria-disabled', 'true'); go2.style.opacity = '.55'; go2.style.pointerEvents = 'none'; }
        if (sub2) sub2.disabled = true;
        return false;
      });
    }

    /* بيانات التوصيل */
    fillGovs($('#cGov'));
    if ($('#cCity')) fillCities($('#cCity'), '');
    if ($('#cGov')) $('#cGov').onchange = function () {
      fillCities($('#cCity'), this.value);
      renderCart();
    };
    if ($('#cUseBal')) $('#cUseBal').onchange = renderCart;

    if (window.SB.shippingRates) {
      window.SB.shippingRates().then(function (rows) {
        (rows || []).forEach(function (r) { SHIP[r.gov] = Number(r.price) || 0; });
        renderCart();
      }).catch(function () {});
    }
    if (window.SB.siteInfo) {
      window.SB.siteInfo().then(function (si) {
        freeMin = Number((si || {}).free_ship_min) || 0;
        renderCart();
      }).catch(function () {});
    }
    if ($('#cBalBox') && window.SB.user && window.SB.user() && window.SB.custMe) {
      window.SB.custMe().then(function (d) {
        BAL = Math.max(0, Number(d && d.wallet && d.wallet.available) || 0);
        if (BAL > 0) {
          $('#cBalBox').hidden = false;
          if ($('#cBalVal')) $('#cBalVal').textContent = window.SB.money(BAL);
          renderCart();
        }
      }).catch(function () {});
    }

    renderCart();
    revalidate();

    var form = $('#cartForm');
    if (!form) return;
    form.onsubmit = function (e) {
      e.preventDefault();
      var err = $('#cErr');
      if (err) err.textContent = '';
      var fail = function (m) { if (err) err.textContent = m; };
      var items = cartRead();
      if (!items.length) return fail('السلة فاضية — اختار منتجات الأول');
      var name = (($('#cName') || {}).value || '').trim();
      var phone = (($('#cPhone') || {}).value || '').trim().replace(/\s|-/g, '');
      var gov = (($('#cGov') || {}).value) || '';
      var city = cityValue($('#cCity'));
      var addr = (($('#cAddress') || {}).value) || '';
      var note = (($('#cNote') || {}).value) || '';
      if (name.length < 3) return fail('اكتب اسمك بالكامل');
      if (!/^01[0-9]{9}$/.test(phone)) return fail('رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01');
      if (!gov) return fail('اختار المحافظة');
      if (!city) return fail('اختار المدينة / المنطقة — أو اختار «أخرى» واكتبها');

      var btn = $('#cSubmit');
      if (btn) { btn.disabled = true; btn.textContent = 'بنراجع السلة…'; }
      /* تحقق أخير من السعر والمخزون لحظة الطلب */
      revalidate().then(function (ok) {
        items = cartRead();
        if (!ok) throw new Error('الاتصال مقطوع دلوقتي والطلب ما اتسجلش — اتأكد من النت وجرّب تاني، سلتك محفوظة زي ما هي.');
        if (!items.length) throw new Error('السلة فاضية — اختار منتجات الأول');
        var outNames = items.filter(function (it) { return isOut(it); }).map(function (it) { return it.name; });
        if (outNames.length) throw new Error('المنتجات دي نفدت كميتها ومش هينفع تتطلب: ' + outNames.join('، ') + ' — شيلها من السلة وجرّب تاني.');
        var overNames = items.filter(overQty).map(function (it) { return it.name; });
        if (overNames.length) throw new Error('الكمية أكبر من المتاح في: ' + overNames.join('، ') + ' — قلّل الكمية وجرّب تاني.');

        var t = totals();
        var ref = refCode();
        var payItems = items.map(function (it) {
          var l = lineFor(it);
          var qty = intQty(it.qty);
          return {
            uid: it.uid, name: it.name, qty: qty,
            price: Math.round((l.total / qty) * 100) / 100,
            color: it.color || null, size: it.size || null,
            cashback: cbOf(it), commission: commOf(it),
            image_url: it.image || ''
          };
        });
        var varNote = items.filter(function (it) { return it.color || it.size; }).map(function (it) {
          return it.name + ': ' + [it.color ? ('لون ' + it.color) : '', it.size ? ('مقاس ' + it.size) : '']
            .filter(Boolean).join(' — ');
        }).join(' | ');
        var grand = Math.round(Math.max(0, t.total + t.ship - t.useBal) * 100) / 100;
        if (btn) btn.textContent = 'بنحفظ الطلب…';
        return createOrderChecked({
          key: 'cart:' + Date.now(),
          platform: 'store',
          name: items.length === 1 ? items[0].name : ('سلة — ' + prodWord(items.length)),
          qty: t.units,
          price: Math.round((t.total / (t.units || 1)) * 100) / 100,
          total: grand,
          shipping: t.ship,
          items: payItems,
          note: [note, varNote].filter(Boolean).join(' | '),
          image_url: items[0].image || null,
          customer_name: name, phone: phone, gov: gov,
          city: gov + ' — ' + city,
          address: addr,
          color: items.length === 1 ? (items[0].color || null) : null,
          size: items.length === 1 ? (items[0].size || null) : null,
          ref: ref || null,
          commission: ref ? Math.round(t.comm * 100) / 100 : 0,
          cashback_amount: Math.round(t.cb * 100) / 100,
          cashback_mode: t.cb > 0 ? 'customer' : 'self'
        }).then(function (o) {
          var ord = (o && o.row) ? o.row : (o || {});
          var orderNo = ord.order_no || ord.id || '';
          var balPromise = deductBalance(ord.id || ord.order_no, t.useBal);
          var doneItems = items.length, doneUnits = t.units, doneShip = t.ship,
              doneCb = t.cb, doneBal = t.useBal;
          cartClear();
          form.hidden = true;
          var done = $('#cDone');
          if (done) {
            done.hidden = false; done.className = 'ok-box';
            done.innerHTML = '<b>تم تسجيل طلبك ✅</b>' +
              (orderNo ? ' رقم الطلب: <b>#' + esc(String(orderNo)) + '</b>' : '') + '<br>' +
              'عدد المنتجات: <b>' + prodWord(doneItems) + '</b> (' + pieceWord(doneUnits) + ')' +
              (doneItems > 1 ? ' — كلهم في <b>أوردر واحد</b> وشحن واحد' : '') + '<br>' +
              'الشحن: <b>' + (doneShip ? window.SB.money(doneShip) : 'مجاني') + '</b><br>' +
              (doneCb > 0 ? 'كاش باك أوردرك: <b>' + window.SB.money(doneCb) + '</b> بيتاح في محفظتك بعد 14 يوم من التسليم.<br>' : '') +
              (doneBal > 0 ? 'خصم من رصيدك: <b>-' + window.SB.money(doneBal) + '</b><br>' : '') +
              'الإجمالي: <b>' + window.SB.money(grand) + '</b><br>' +
              'هنتواصل معاك على <b>' + esc(phone) + '</b> خلال 24 ساعة لتأكيد الطلب والشحن.<br><br>' +
              '<a class="btn btn-soft btn-sm" href="products.html">أكمل التسوق</a> ' +
              '<a class="btn btn-brand btn-sm" href="index.html">الرئيسية</a><br/><br/>' +
              '<a class="btn btn-cta btn-sm" href="cash.html">💰 استلم كاش باك أوردرك</a>';
            balPromise.then(function (okBal) {
              if (!okBal && doneBal > 0) {
                done.insertAdjacentHTML('afterbegin',
                  '<div style="border:1px solid #b42318;color:#b42318;border-radius:12px;padding:.6rem;margin-bottom:.6rem">⚠️ خصم الرصيد (' +
                  window.SB.money(doneBal) + ') ما اتأكدش — رصيدك لسه زي ما هو، والمستحق عند الاستلام بقى <b>' +
                  window.SB.money(grand + doneBal) + '</b>. كلّم الدعم برقم الطلب لو عايز تظبطها.</div>');
              }
            });
          }
          renderCart();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      }).catch(function (e3) {
        if (btn) { btn.disabled = false; btn.textContent = 'تأكيد الطلب'; }
        fail('⚠️ الطلب ما اتسجلش: ' + ((e3 && e3.message) || e3));
        renderCart();
      });
    };
  }

  /* ---------------- صفحة الطلب ---------------- */
  var GOVS_FALLBACK = ['القاهرة', 'الجيزة', 'الإسكندرية', 'القليوبية', 'الدقهلية', 'الشرقية', 'المنوفية',
    'الغربية', 'البحيرة', 'كفر الشيخ', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس', 'شمال سيناء',
    'جنوب سيناء', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان',
    'البحر الأحمر', 'الوادي الجديد', 'مطروح'];
  function govList() {
    var eg = window.EG;
    if (eg && typeof eg === 'object') {
      var keys = Object.keys(eg);
      if (keys.length >= 20) return keys;
    }
    return GOVS_FALLBACK;
  }

  function pageOrder() {
    var qname = qs('name') || '';
    var qprice = Number(qs('price')) || 0;
    var key = decId(qs('prod') || '') || '';
    var isBundle = qs('bundle') === '1';

    var nameEl = $('#oProdNameInput');
    var priceEl = $('#oMarketPrice');
    var imgEl = $('#oImgUrl');
    var prev = $('#oImgPrev');
    var prevBox = $('#oImgPrevBox');

    if (nameEl && qname) nameEl.value = qname;
    if (priceEl && qprice) priceEl.value = qprice;
    if ($('#oSvcKey')) $('#oSvcKey').value = key;
    if ($('#oMkWrap') && refCode()) $('#oMkWrap').hidden = false;

    /* أسعار الشحن حسب المحافظة */
    var SHIP = {};
    function shipOf(gov) { return Number(SHIP[gov]) || 0; }
    if (window.SB.shippingRates) {
      window.SB.shippingRates().then(function (rows) {
        (rows || []).forEach(function (r) { SHIP[r.gov] = Number(r.price) || 0; });
        paintSummary();
      }).catch(function () {});
    }

    /* بيانات التوصيل: بتتملى أوتوماتيك من الحساب — مش بتظهر في الفورم */
    var contact = { name: '', phone: '', gov: '', city: '', ready: false };
    var u0 = window.SB.user();
    var meta = (u0 && u0.user_metadata) || {};
    if (u0) {
      window.SB.myProfile().then(function (pr) {
        contact.name = (pr && pr.name) || meta.full_name || '';
        contact.phone = String((pr && pr.phone) || meta.phone || '').replace(/\D/g, '');
        contact.gov = meta.gov || '';
        contact.city = meta.city || '';
        contact.ready = !!(contact.name && /^01[0-9]{9}$/.test(contact.phone) && contact.gov);
        if (contact.ready) {
          var box = $('#oContact');
          if (box) box.innerHTML = '<div class="contact-chip">بنتوصل على: <b>' + esc(contact.name) +
            '</b> · <span dir="ltr">' + esc(contact.phone) + '</span> · <b>' + esc(contact.gov) +
            '</b> <a href="marketer.html#profile">تعديل</a></div>';
        }
      }).catch(function () {});
    }

    function askContact() {
      var box = $('#oContact');
      if (!box || box.querySelector('#oName')) return;
      box.innerHTML =
        '<div class="ask-contact">' +
          '<p class="ask-title">محتاجين بيانات التوصيل مرة واحدة بس' +
            (u0 ? '' : ' — أو <a href="login.html">سجّل دخولك</a> وبياناتك هتتملى لوحدها') + '</p>' +
          '<div class="ask-grid">' +
            '<label>الاسم<input id="oName" type="text" autocomplete="name" placeholder="اسمك بالكامل" /></label>' +
            '<label>الموبايل<input id="oPhone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="11" placeholder="01xxxxxxxxx" /></label>' +
            '<label>المحافظة<select id="oGov"></select></label>' +
          '</div>' +
        '</div>';
      fillGovs($('#oGov'));
      if ($('#oGov')) $('#oGov').onchange = paintSummary;
      var first = $('#oName');
      if (first) first.focus();
    }

    function money(v) { return window.SB.money(v); }

    /* صندوق الملخص: السعر التقريبي + خصم الكمية + الإجمالي */
    function paintSummary() {
      var box = $('#oSummary');
      if (!box) return;
      var price = Number(($('#oMarketPrice') || {}).value) || 0;
      var qty = Number(($('#oQty') || {}).value) || 1;
      var mk = Number(($('#oMarkup') || {}).value) || 0;
      if (!price && !mk) { box.innerHTML = ''; return; }
      var line = window.SB.qtyLine(price, qty);
      var ship = shipOf((($('#oGov') || {}).value) || '');
      var total = line.total + mk * qty + ship;
      box.innerHTML =
        'السعر التقريبي: <b>' + money(price) + '</b>' +
        (qty > 1 ? ' · خصم 7% للكمية: <b>-' + money(line.save) + '</b>' : '') +
        (ship ? ' · الشحن: <b>' + money(ship) + '</b>' : '') +
        '<br>الإجمالي التقريبي: <b>' + money(total) + '</b>' +
        '<br><small style="font-weight:600">السعر النهائي بنأكده معاك على التليفون قبل الشحن.</small>';
    }

    /* معاينة الصورة */
    function paintPreview() {
      var url = (imgEl && imgEl.value || '').trim();
      if (!prev || !prevBox) return;
      if (url) { prev.src = url; prevBox.hidden = false; }
      else { prev.removeAttribute('src'); prevBox.hidden = true; }
    }

    /* صندوق المنتج (اسم + صورة + سعر) لو جاي من صفحة منتج أو بندل */
    function paintProductBox(name, price, img) {
      var box = $('#oProdBox');
      if (!box) return;
      var im = $('#oProdImg');
      if (im) { if (img) { im.src = img; im.alt = name || ''; } else { im.removeAttribute('src'); } }
      if ($('#oProdName')) $('#oProdName').textContent = name || '—';
      if ($('#oProdPrice')) $('#oProdPrice').textContent = price ? money(price) + ' تقريبًا' : 'السعر بيتحدد معاك';
      box.hidden = false;
    }

    var knownStock = null;
    if (key && !isBundle) {
      window.SB.getProduct(key).then(function (p) {
        if (!p) return;
        knownStock = Number(p.stock) || 0;
        var img = (p.images && p.images[0]) || p.image_url || '';
        if (nameEl) nameEl.value = p.name;
        if (priceEl) { priceEl.value = Number(p.price) || 0; }
        if (imgEl && !imgEl.value && img) { imgEl.value = img; paintPreview(); }
        paintProductBox(p.name, Number(p.price) || 0, img);
        paintSummary();
      }).catch(function () {});
    } else if (isBundle) {
      paintProductBox(qname, qprice, '');
      paintSummary();
    } else if (qname) {
      paintProductBox(qname, qprice, '');
      paintSummary();
    }

    if (priceEl) priceEl.oninput = paintSummary;
    if ($('#oMarkup')) $('#oMarkup').oninput = paintSummary;
    if ($('#oQty')) $('#oQty').oninput = paintSummary;
    if (imgEl) imgEl.oninput = paintPreview;
    if (imgEl && imgEl.value) paintPreview();
    paintSummary();

    var form = $('#orderForm');
    if (!form) return;
    form.onsubmit = function (e) {
      e.preventDefault();
      var err = $('#oErr');
      err.textContent = '';
      var data = {
        name: ($('#oName') ? ($('#oName').value || '').trim() : contact.name),
        phone: ($('#oPhone') ? ($('#oPhone').value || '').trim().replace(/\s|-/g, '') : contact.phone),
        gov: ($('#oGov') ? ($('#oGov').value || '') : contact.gov),
        city: ($('#oCity') ? $('#oCity').value : contact.city),
        address: ($('#oAddress') ? ($('#oAddress').value || '').trim() : ''),
        product: (nameEl ? nameEl.value : '').trim(),
        image: (imgEl ? imgEl.value : '').trim(),
        market: Number(($('#oMarketPrice') || {}).value) || 0,
        markup: Number(($('#oMarkup') || {}).value) || 0,
        note: ($('#oFindNote') ? $('#oFindNote').value : '').trim(),
        qty: intQty($('#oQty').value)
      };
      if (!data.name || data.name.length < 3 || !/^01[0-9]{9}$/.test(data.phone) || !data.gov) {
        askContact();
        err.textContent = 'كمّل بيانات التوصيل اللي ظهرت تحت';
        window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        return;
      }
      if (!data.product) return (err.textContent = 'اكتب اسم المنتج المطلوب');
      if (knownStock != null && knownStock <= 0) return (err.textContent = 'المنتج ده نفدت كميته ومش متاح للطلب حاليًا');
      if (knownStock != null && data.qty > knownStock) return (err.textContent = 'الكمية دي أكبر من المتاح — قلّل الكمية وجرّب تاني');

      var btn = $('#oSubmit');
      btn.disabled = true; btn.textContent = 'بنحفظ الطلب…';
      var code = window.SB.uid().toUpperCase();
      var line = window.SB.qtyLine(data.market, data.qty);
      var shipFee = shipOf(data.gov);
      var lineTotal = line.total + data.markup * data.qty + shipFee;
      var unitEff = data.qty ? lineTotal / data.qty : data.market;
      createOrderChecked({
        key: key || '',
        plat: '',
        name: data.product,
        qty: data.qty,
        price: unitEff,
        total: lineTotal,
        shipping: shipFee,
        markup: data.markup,
        commission: 0,
        customer_name: data.name,
        phone: data.phone,
        gov: data.gov,
        city: data.city,
        address: data.address,
        note: data.note,
        image_url: data.image,
        market_price: data.market || null,
        ref: refCode()
      }).then(function (res) {
        form.hidden = true;
        var box = $('#oDone');
        box.hidden = false;
        box.className = 'ok-box';
        var shown = res.row.order_no ? ('DS-' + res.row.order_no) : (res.row.code || code);
        box.innerHTML = '<b>تم تسجيل طلبك ✅</b><br>رقم الطلب: <span class="code-pill">' + esc(shown) + '</span><br>' +
          'هنتواصل معاك على <b>' + esc(data.phone) + '</b> خلال 24 ساعة لتأكيد الطلب والسعر النهائي.<br>' +
          '<small style="font-weight:600">خلي رقم الطلب معاك للمتابعة.</small><br><br>' +
          '<a class="btn btn-soft btn-sm" href="products.html">اطلب منتج تاني</a> ' +
          '<a class="btn btn-brand btn-sm" href="index.html">الرئيسية</a><br/><br/>' +
          '<a class="btn btn-cta btn-sm" href="cash.html">💰 استلم كاش باك أوردرك من هنا</a>';
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }).catch(function (e2) {
        btn.disabled = false; btn.textContent = 'تأكيد الطلب';
        err.textContent = '⚠️ الطلب ما اتسجلش: ' + e2.message + ' — جرّب تاني أو كلّمنا على واتساب.';
      });
    };
  }

  /* ---------------- لوحة المسوّق ---------------- */
  var STATUS_TAG = {
    'قيد التأكيد': 'warn', 'جديد': 'warn', new: 'warn',
    'مؤكد': 'info', 'جاري التحضير': 'info', 'تم التحضير': 'info',
    'تم الشحن': 'info', 'تم التسليم': 'ok',
    'ملغي': 'bad', 'مرتجع': 'bad', 'لا يرد': 'bad',
    confirmed: 'info', shipped: 'info', delivered: 'ok', cancelled: 'bad', returned: 'bad'
  };

  function pageMarketer() {
    var u = window.SB.user();
    if (!u) { location.href = 'login.html?next=marketer.html'; return; }

    var nm = ((u.user_metadata || {}).full_name) || (u.email || '').split('@')[0];
    if ($('#mkName')) $('#mkName').textContent = nm;
    if ($('#mkMail')) $('#mkMail').textContent = u.email || 'وضع المعاينة';

    var base = (location.origin && location.origin !== 'null' ? location.origin : '') +
      location.pathname.replace(/[^/]*$/, 'index.html');
    if ($('#refLink')) $('#refLink').value = '…';

    /* كود الإحالة الحقيقي من جدول marketers القديم */
    window.SB.myProfile().then(function (prof) {
      if (prof && prof.name && $('#mkName')) $('#mkName').textContent = prof.name;
      var code = prof && prof.ref_code;
      if ($('#refLink')) {
        $('#refLink').value = code ? base + '?ref=' + encodeURIComponent(code) : '';
        $('#refLink').placeholder = code ? '' : 'مفيش كود إحالة على حسابك — كلّم الدعم';
      }
      if (prof && prof.status && $('#mkStatus')) {
        $('#mkStatus').textContent = prof.status === 'approved' ? 'حسابك معتمد' :
          prof.status === 'pending' ? 'حسابك قيد المراجعة' : 'حسابك موقوف — كلّم الدعم';
      }
    });

    var tabs = $$('#dashTabs .tab');
    tabs.forEach(function (t) {
      t.onclick = function () {
        tabs.forEach(function (x) { x.classList.remove('active'); });
        t.classList.add('active');
        $$('.tabpane').forEach(function (p) { p.classList.remove('active'); });
        var pane = $('#dtab-' + t.getAttribute('data-dtab'));
        if (pane) pane.classList.add('active');
      };
    });

    var copy = $('#refCopy');
    if (copy) copy.onclick = function () {
      var inp = $('#refLink');
      if (!inp.value) { toast('مفيش كود إحالة على حسابك'); return; }
      inp.select();
      try {
        navigator.clipboard.writeText(inp.value).then(function () { toast('اتنسخ رابط الإحالة'); });
      } catch (e) { document.execCommand('copy'); toast('اتنسخ رابط الإحالة'); }
    };

    window.SB.myStats().then(function (s) {
      s = s || {};
      var kp = [
        ['طلباتي', (s.orders_count || 0).toLocaleString('en-US'), 'accent'],
        ['قيمة الطلبات', window.SB.money(s.orders_total || 0), ''],
        ['اتسلّم', (s.delivered_count || 0).toLocaleString('en-US'), 'ok'],
        ['عمولة مؤكدة', window.SB.money(s.earned || 0), 'gold'],
        ['عمولة معلّقة', window.SB.money(s.pending || 0), ''],
        ['زيارات اللينك', (s.clicks || 0).toLocaleString('en-US'), '']
      ];
      /* العمولة للمسوّق المسجّل بس — العميل أو الزائر مش بيشوفها */
      if (!window.SB.isMktConfirmed || !window.SB.isMktConfirmed()) {
        kp = kp.filter(function (k) { return !/عمولة/.test(k[0]); });
      }
      var box = $('#mkKpis');
      if (box) box.innerHTML = kp.map(function (k) {
        return '<div class="kpi ' + k[2] + '"><b>' + k[1] + '</b><small>' + k[0] + '</small></div>';
      }).join('');
    });

    window.SB.myOrders().then(function (rows) {
      var tb = $('#mkOrders');
      if (!tb) return;
      if (!rows.length) {
        tb.innerHTML = '<tr><td colspan="6"><div class="empty">مفيش طلبات لسه — انسخ رابط الإحالة وابدأ تشاركه.</div></td></tr>';
        return;
      }
      tb.innerHTML = rows.map(function (o) {
        var item = (o.items && o.items[0] && o.items[0].name) || '—';
        var d = o.created_at ? new Date(o.created_at) : null;
        var date = d ? d.toLocaleDateString('ar-EG-u-nu-latn') + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '—';
        return '<tr><td>' + esc(o.code || '—') + '</td><td>' + esc(o.customer_name || '—') + '</td>' +
          '<td title="' + esc(item) + '">' + esc(item.length > 34 ? item.slice(0, 34) + '…' : item) + '</td>' +
          '<td>' + window.SB.money(o.total) + '</td>' +
          '<td><span class="tag ' + (STATUS_TAG[o.status] || '') + '">' + esc(o.status || '—') + '</span></td>' +
          '<td>' + date + '</td></tr>';
      }).join('');
    });

    window.SB.myCommissions().then(function (rows) {
      var tb = $('#mkComms');
      if (!tb) return;
      tb.innerHTML = rows.length
        ? rows.map(function (c) {
            return '<tr><td>' + esc(c.order_id || '—') + '</td><td>' + window.SB.money(c.amount) + '</td>' +
              '<td><span class="tag ' + (c.status === 'paid' ? 'ok' : c.status === 'confirmed' ? '' : c.status === 'cancelled' ? 'bad' : 'warn') + '">' +
              esc(c.status_ar || c.status) + '</span></td></tr>';
          }).join('')
        : '<tr><td colspan="3"><div class="empty">العمولات بتظهر هنا بعد اعتماد أول طلب مسلّم.</div></td></tr>';
    });

    window.SB.myNotifs().then(function (rows) {
      var box = $('#mkNotifs');
      if (!box) return;
      box.innerHTML = rows.length
        ? rows.map(function (n) {
            return '<div class="notif-item"><b>' + esc(n.title) + '</b><div class="hint">' + esc(n.body || '') + '</div></div>';
          }).join('')
        : '<div class="empty">الإشعارات هتتفعّل لما نضيف جدولها على السكيما (مش موجود في القديمة).</div>';
    });

    var lo = $('#mkLogout');
    if (lo) lo.onclick = function () { window.SB.signOut(); location.href = 'index.html'; };
  }

  /* ---------------- دخول ---------------- */
  function pageLogin() {
    var f = $('#formIn');
    if (!f) return;
    var next = window.SB.safeNext ? window.SB.safeNext(qs('next')) : '';
    /* جايّ من لوحة الأدمن بدون صلاحية */
    if (qs('e') === 'notadmin') {
      var errBox = $('#inErr');
      if (errBox) errBox.textContent = 'الحساب اللي دخلت بيه مش أدمن — الدخول للوحة الأدمن لصاحب الموقع بس.';
    }
    var tg = $('#pwdToggle');
    if (tg) tg.onclick = function () {
      var i = $('#inPass');
      i.type = i.type === 'password' ? 'text' : 'password';
      tg.textContent = i.type === 'password' ? '👁 إظهار' : '🙈 إخفاء';
    };
    /* تذكرني: الافتراضي مفعّل — بيتحكم في مكان حفظ الجلسة */
    var rm = $('#inRemember');
    if (rm) {
      try { var saved = localStorage.getItem('ds_remember'); if (saved === '0') rm.checked = false; } catch (e) {}
      var paintHint = function () {
        var h = $('#inRememberHint');
        if (h) h.textContent = rm.checked
          ? 'فعّل هذا الخيار للاحتفاظ بتسجيل الدخول على هذا الجهاز.'
          : 'لو شلت العلامة، هتخرج لوحدك أول ما تقفل المتصفح.';
      };
      paintHint();
      rm.onchange = function () {
        try { localStorage.setItem('ds_remember', rm.checked ? '1' : '0'); } catch (e) {}
        paintHint();
      };
    }
    /* رسالة رجوع من جوجل (نجاح/خطأ) */
    if (window.SB.oauthError) {
      var gErr = window.SB.oauthError();
      if (gErr) { var eb = $('#inErr'); if (eb) eb.textContent = gErr; }
    }
    /* زرار جوجل */
    var gBtn = $('#btnGoogle');
    if (gBtn) {
      gBtn.onclick = function () {
        var note = $('#gNote');
        if (note) { note.hidden = true; note.textContent = ''; }
        gBtn.disabled = true;
        gBtn.innerHTML = '<span class="g-ic">G</span> بنحوّلك على جوجل…';
        window.SB.signInWithGoogle(next).catch(function (x) {
          gBtn.disabled = false;
          gBtn.innerHTML = '<span class="g-ic">G</span> كمّل بحساب جوجل';
          if (note) { note.hidden = false; note.textContent = x.message || 'مش قادر أفتح جوجل دلوقتي'; }
        });
      };
      /* لو المزوّد مش مفعّل على السيرفر بنوضّح ده من الأول */
      if (window.SB.googleReady) {
        window.SB.googleReady().then(function (ok) {
          var note = $('#gNote');
          if (!ok && note) {
            note.hidden = false;
            note.textContent = 'الدخول بجوجل مش مفعّل لسه على السيرفر — استخدم الإيميل وكلمة السر دلوقتي (وصاحب الموقع يفعّله من إعدادات Supabase).';
          }
        }).catch(function () {});
      }
    }
    f.onsubmit = function (e) {
      e.preventDefault();
      var err = $('#inErr'); err.textContent = '';
      var btn = $('#inBtn'); btn.disabled = true; btn.textContent = 'بندخل…';
      var keep = rm ? !!rm.checked : true;
      try { localStorage.setItem('ds_remember', keep ? '1' : '0'); } catch (x) {}
      window.SB.signIn($('#inMail').value.trim(), $('#inPass').value, keep)
        .then(function () {
          /* التوجيه حسب نوع الحساب: أدمن → لوحة الأدمن · مسوّق → لوحة المسوّق · عميل → حسابي */
          var nx = window.SB.safeNext ? window.SB.safeNext(qs('next')) : '';
          if (nx) { location.href = nx; return; }
          if (!window.SB.role) { location.href = 'marketer.html'; return; }
          return window.SB.role().then(function (r) {
            location.href = window.SB.homeFor ? window.SB.homeFor(r) : (r === 'marketer' ? 'marketer.html' : 'account.html');
          }).catch(function () { location.href = 'account.html'; });
        })
        .catch(function (x) { btn.disabled = false; btn.textContent = 'دخول'; err.textContent = x.message; });
    };
  }

  /* نسيت كلمة السر — خطوة 1: بعت الكود */
  function pageForgot() {
    var f = $('#formForgot');
    if (!f) return;
    f.onsubmit = function (e) {
      e.preventDefault();
      var err = $('#fgErr'); err.textContent = '';
      var mail = $('#fgMail').value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return (err.textContent = 'اكتب إيميل صحيح');
      var btn = $('#fgBtn'); btn.disabled = true; btn.textContent = 'بنبعت…';
      window.SB.resetPassword(mail).then(function () {
        f.hidden = true;
        var d = $('#fgDone');
        d.hidden = false;
        d.className = 'ok-box';
        d.innerHTML = 'بعتنالك كود من 6 أرقام على <b dir="ltr">' + esc(mail) + '</b><br>' +
          'بص في البريد (وشوف الـSpam). <a href="reset.html?e=' + encodeURIComponent(encId(mail)) + '">اكتب الكود هنا ›</a>';
      }).catch(function (x) {
        btn.disabled = false; btn.textContent = 'ابعت الكود'; err.textContent = x.message;
      });
    };
  }

  /* نسيت كلمة السر — خطوة 2: الكود + كلمة السر الجديدة */
  function pageReset() {
    var f = $('#formReset');
    if (!f) return;
    var mail = decId(qs('e') || '');
    if (!mail) {
      $('#rsWho').innerHTML = 'مفيش طلب استعادة — <a href="forgot.html">اطلب كود جديد</a>.';
      f.hidden = true;
      return;
    }
    $('#rsWho').innerHTML = 'بعتنالك كود على <b dir="ltr">' + esc(mail) + '</b> — اكتبه واختار كلمة السر الجديدة (الكود صالح ساعة).';
    [['rsPassToggle', 'rsPass'], ['rsPass2Toggle', 'rsPass2']].forEach(function (t) {
      var tg = document.getElementById(t[0]);
      if (tg) tg.onclick = function () {
        var i = document.getElementById(t[1]);
        i.type = i.type === 'password' ? 'text' : 'password';
        tg.textContent = i.type === 'password' ? '👁 إظهار' : '🙈 إخفاء';
      };
    });
    f.onsubmit = function (e) {
      e.preventDefault();
      var err = $('#rsErr'); err.textContent = '';
      var code = ($('#rsCode').value || '').replace(/\D/g, '');
      var p1 = $('#rsPass').value, p2 = $('#rsPass2').value;
      if (code.length !== 6) return (err.textContent = 'اكتب الكود المكوّن من 6 أرقام');
      var pwBad2 = window.SB.pwProblem ? window.SB.pwProblem(p1, mail, '') : '';
      if (pwBad2) return (err.textContent = pwBad2);
      if (p1 !== p2) return (err.textContent = 'الكلمتين مش متطابقتين');
      var btn = $('#rsBtn'); btn.disabled = true; btn.textContent = 'بنحفظ…';
      window.SB.verifyRecovery(mail, code)
        .then(function () { return window.SB.updatePassword(p1); })
        .then(function () {
          f.hidden = true;
          var d = $('#rsDone');
          d.hidden = false; d.className = 'ok-box';
          d.innerHTML = 'تم تغيير كلمة السر ✅<br><a href="login.html">ادخل بكلمة السر الجديدة ›</a>';
        })
        .catch(function (x) {
          btn.disabled = false; btn.textContent = 'احفظ كلمة السر'; err.textContent = x.message;
        });
    };
  }

  /* ---------- محافظات ومدن ---------- */
  function fillGovs(sel, current) {
    if (!sel) return;
    var govs = govList();
    sel.innerHTML = '<option value="">اختار المحافظة</option>' +
      govs.map(function (g) { return '<option' + (g === current ? ' selected' : '') + '>' + esc(g) + '</option>'; }).join('');
  }
  /* ===== المحافظة / المدينة =====
     لو المدينة مش في القايمة، العميل يختار «أخرى» ويكتبها بإيده.
     ولو ملف المحافظات مش محمّل لأي سبب، «أخرى» بيفضل موجود عشان الطلب يكمل. */
  var CITY_OTHER = '__other__';
  function cityOtherInput(sel) {
    if (!sel) return null;
    var id = (sel.id || 'city') + 'Other';
    var el = document.getElementById(id);
    if (!el) {
      el = document.createElement('input');
      el.type = 'text';
      el.id = id;
      el.className = 'city-other';
      el.placeholder = 'اكتب المدينة / المنطقة';
      el.autocomplete = 'address-level2';
      el.hidden = true;
      if (sel.parentNode) sel.parentNode.insertBefore(el, sel.nextSibling);
    }
    return el;
  }
  function syncCityOther(sel) {
    var el = cityOtherInput(sel);
    if (!el) return;
    var on = sel.value === CITY_OTHER;
    el.hidden = !on;
    if (!on) el.value = '';
    else el.focus();
  }
  function cityValue(sel) {
    if (!sel) return '';
    if (sel.value === CITY_OTHER) {
      var el = cityOtherInput(sel);
      return ((el && el.value) || '').trim();
    }
    return sel.value || '';
  }
  function fillCities(sel, gov, current) {
    if (!sel) return;
    var list = (window.EG && window.EG[gov]) || [];
    var head = list.length
      ? '<option value="">اختار المدينة / المنطقة</option>'
      : '<option value="">اختار المدينة / المنطقة (أو اكتبها في «أخرى»)</option>';
    sel.innerHTML = head +
      list.map(function (c) { return '<option' + (c === current ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') +
      '<option value="' + CITY_OTHER + '">أخرى — اكتب المدينة</option>';
    var other = cityOtherInput(sel);
    if (other) { other.hidden = true; other.value = ''; }
    sel.onchange = function () { syncCityOther(sel); };
  }

  /* ---------------- صفحة الدعم ---------------- */
  function pageSupport() {
    if (!window.SB.siteInfo) return;
    window.SB.siteInfo().then(function (si) {
      si = si || {};
      var wa = String(si.support_wa || '').replace(/\D/g, '');
      var mail = String(si.support_email || '').trim();
      var waBtn = $('#supWa');
      if (waBtn) {
        if (wa) {
          waBtn.href = 'https://wa.me/' + (wa.charAt(0) === '0' ? '2' + wa : wa) + '?text=' + encodeURIComponent('مرحبًا، محتاج مساعدة');
        } else {
          waBtn.removeAttribute('href');
          waBtn.textContent = 'واتساب هيتفتح لما الأدمن يسجل الرقم';
          waBtn.classList.add('is-off');
          if ($('#supWaNote')) $('#supWaNote').textContent = 'الأدمن لسه مبيضفش رقم الدعم — استخدم الإيميل أو لوحة المسوّق.';
        }
      }
      var mBtn = $('#supMail');
      if (mBtn) {
        if (mail) mBtn.href = 'mailto:' + mail + '?subject=' + encodeURIComponent('استفسار من موقع لانج-lang');
        else { mBtn.removeAttribute('href'); mBtn.textContent = 'الإيميل هيتفتح لما الأدمن يسجله'; mBtn.classList.add('is-off'); }
      }
    }).catch(function () {});
  }

  function pageRegister() {
    var f = $('#regForm');
    if (!f) return;
    var err = $('#regErr');
    fillGovs($('#regGov'));
    if ($('#regGov')) $('#regGov').onchange = function () { fillCities($('#regCity'), this.value); };
    /* ---------------- نوع الحساب: عميل ولا مسوّق ---------------- */
    var ACCT = (qs('as') === 'marketer') ? 'marketer' : 'customer';
    function paintAcct() {
      var sw = $('#acctSwitch');
      if (sw) Array.prototype.forEach.call(sw.querySelectorAll('[data-acct]'), function (b) {
        b.classList.toggle('on', b.getAttribute('data-acct') === ACCT);
        b.setAttribute('aria-selected', b.getAttribute('data-acct') === ACCT ? 'true' : 'false');
      });
      var hint = $('#acctHint');
      if (hint) hint.textContent = ACCT === 'marketer' ? ''
        : 'حساب عميل: بتشتري عادي، وتتابع أوردراتك والكاش باك في «حسابي» — من غير أي التزام.';
      if ($('#regBtn')) $('#regBtn').textContent = ACCT === 'marketer' ? 'افتح حساب مسوّق' : 'افتح حساب عميل';
      if ($('#regTitle')) $('#regTitle').textContent = ACCT === 'marketer' ? 'افتح حساب مسوّق' : 'افتح حساب عميل جديد';
      if ($('#regSub')) $('#regSub').innerHTML = ACCT === 'marketer'
        ? '<a href="login.html"><b>عندك حساب؟ سجّل دخول من هنا</b></a>'
        : 'حساب عميل بيشتري، ويتابع أوردراته والكاش باك في «حسابي». <a href="login.html"><b>عندك حساب؟ سجّل دخول من هنا</b></a>';
      try { window.SB.setAccountType(ACCT); } catch (e) {}
    }
    /* تبديل عميل/مسوّق شغال دايمًا؛ as=marketer بيختار المسوّق كبداية بس */
    if ($('#acctSwitch')) {
      $('#acctSwitch').onclick = function (e) {
        var b = e.target.closest && e.target.closest('[data-acct]');
        if (!b) return;
        ACCT = b.getAttribute('data-acct');
        paintAcct();
      };
    }
    paintAcct();

    [['regPassToggle', 'regPass'], ['regPass2Toggle', 'regPass2']].forEach(function (t) {
      var tg = document.getElementById(t[0]);
      if (tg) tg.onclick = function () {
        var i = document.getElementById(t[1]);
        i.type = i.type === 'password' ? 'text' : 'password';
        tg.textContent = i.type === 'password' ? '👁 إظهار' : '🙈 إخفاء';
      };
    });
    /* مؤشر قوة كلمة السر — بيقلل تحذير المتصفح ويوضّح المطلوب */
    if ($('#regPass') && $('#pwHint')) {
      var pwScore = function (v) {
        v = String(v || '');
        var mail = ($('#regEmail') || {}).value || '';
        var ph0 = (($('#regPhone') || {}).value || '').replace(/\D/g, '');
        var bad = window.SB.pwProblem ? window.SB.pwProblem(v, mail, ph0) : '';
        if (bad) return { cls: 'bad', t: bad };
        if (v.length >= 12 || /[^A-Za-z0-9\u0600-\u06FF]/.test(v)) return { cls: 'good', t: 'قوية ✅' };
        return { cls: 'good', t: 'تمام ✅' };
      };
      $('#regPass').addEventListener('input', function () {
        var r = pwScore(this.value);
        $('#pwHint').className = 'pw-hint ' + (this.value ? r.cls : '');
        $('#pwHint').textContent = this.value ? r.t : '';
      });
    }

    /* كود الإحالة: بيتعبى تلقائي من لينك المسوّق لو مفيش */
    if ($('#regRef') && !$('#regRef').value && refCode()) $('#regRef').value = refCode();
    /* رسالة رجوع من جوجل */
    if (window.SB.oauthError) {
      var gE = window.SB.oauthError();
      if (gE && $('#regErr')) $('#regErr').textContent = gE;
    }
    /* التسجيل بجوجل: بنحفظ كود التيم الأول علشان يتحسب بعد ما يرجع */
    var gReg = $('#regGoogle');
    if (gReg) {
      gReg.onclick = function () {
        var note = $('#regGNote');
        if (note) { note.hidden = true; note.textContent = ''; }
        var ref = ($('#regRef') ? String($('#regRef').value || '').trim().toUpperCase() : '') || refCode();
        if (ref) {
          try { localStorage.setItem('ds_ref', ref); } catch (e) {}
          try { document.cookie = 'ds_ref=' + encodeURIComponent(ref) + ';path=/;max-age=' + (30 * 86400); } catch (e) {}
        }
        try { window.SB.setAccountType(ACCT); } catch (e) {}
        gReg.disabled = true;
        gReg.innerHTML = '<span class="g-ic">G</span> بنحوّلك على جوجل…';
        window.SB.signInWithGoogle(ACCT === 'marketer' ? 'marketer.html' : 'account.html').catch(function (x) {
          gReg.disabled = false;
          gReg.innerHTML = '<span class="g-ic">G</span> سجّل بجوجل في ثانية';
          if (note) { note.hidden = false; note.textContent = x.message || 'مش قادر أفتح جوجل دلوقتي'; }
        });
      };
      if (window.SB.googleReady) {
        window.SB.googleReady().then(function (ok) {
          var note = $('#regGNote');
          if (!ok && note) {
            note.hidden = false;
            note.textContent = 'التسجيل بجوجل مش مفعّل لسه على السيرفر — سجّل بالإيميل دلوقتي (وصاحب الموقع يفعّله من إعدادات Supabase).';
          }
        }).catch(function () {});
      }
    }
    f.onsubmit = function (e) {
      e.preventDefault();
      err.textContent = '';
      var nm = $('#regName').value.trim(), mail = $('#regMail').value.trim(),
          ph = $('#regPhone').value.trim().replace(/\s|-/g, ''),
          wa = ($('#regWa') ? $('#regWa').value.trim().replace(/\s|-/g, '') : ''),
          gov = $('#regGov') ? $('#regGov').value : '',
          city = $('#regCity') ? $('#regCity').value : '',
          pw = $('#regPass').value, pw2 = $('#regPass2').value,
          teamRef = ($('#regRef') ? String($('#regRef').value || '').trim().toUpperCase() : '') || refCode();
      if (nm.length < 3) return (err.textContent = 'اكتب اسمك بالكامل');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return (err.textContent = 'الإيميل مش صحيح');
      if (!/^01[0-9]{9}$/.test(ph)) return (err.textContent = 'رقم الموبايل لازم 11 رقم ويبدأ بـ 01');
      if (wa && !/^01[0-9]{9}$/.test(wa)) return (err.textContent = 'رقم الواتساب لازم 11 رقم ويبدأ بـ 01 (أو سيبه فاضي)');
      if (!gov) return (err.textContent = 'اختار المحافظة');
      if (!city) return (err.textContent = 'اختار المدينة / المنطقة');
      var pwBad = window.SB.pwProblem ? window.SB.pwProblem(pw, mail, ph) : '';
      if (pwBad) return (err.textContent = pwBad);
      if (pw !== pw2) return (err.textContent = 'كلمة السر وتأكيدها مش زي بعض');
      var btn = $('#regBtn'); btn.disabled = true; btn.textContent = 'بنعمل الحساب…';
      window.SB.signUp(mail, pw, nm, ph, { whatsapp: wa, gov: gov, city: city, parent_ref: teamRef,
                                         account_type: ACCT }).then(function () {
        try { window.SB.setAccountType(ACCT); } catch (e) {}
        /* لو الحساب محتاج تفعيل من الإيميل: مفيش جلسة دلوقتي → بنقوله يراجع بريده */
        if (!window.SB.user()) return null;
        if (ACCT === 'customer') {
          /* حساب عميل: نسجّل بيانات العميل ونروح «حسابي» — مش لوحة المسوّق */
          return (window.SB.custProfileSave ? window.SB.custProfileSave(nm, ph).catch(function () { return null; }) : Promise.resolve())
            .then(function () { location.href = 'account.html'; });
        }
        return (window.SB.ensureMarketer ? window.SB.ensureMarketer().catch(function () { return null; }) : Promise.resolve())
          .then(function () { location.href = 'marketer.html'; });
      }).then(function (went) {
        if (went !== null) return;   /* اتحوّل خلاص */
        var toHome = ACCT === 'marketer' ? 'marketer.html' : 'account.html';
        $('#regForm').innerHTML = '<div class="ok-box">تم إنشاء حسابك ✅<br>' +
          'راجع بريدك وفعّل الحساب، وبعدها <a href="login.html">ادخل من هنا</a> وهنوديك على ' +
          (ACCT === 'marketer' ? 'لوحة المسوّق' : '<a href="account.html">حسابي</a>') + ' تلقائيًا.</div>';
      }).catch(function (x) { btn.disabled = false; btn.textContent = 'افتح الحساب'; err.textContent = x.message; });
    };
  }

  /* ---------------- شات بوت العميل (المساعدة السريعة) ---------------- */
  var BOT = { open: false, busy: false, hist: [], seq: 0 };

  /* محادثة كل زائر/مستخدم بتتحفظ لوحدها — مفيش مشاركة بين الناس */
  function botVisitor() {
    try {
      if (window.SB && window.SB.visitorId) return String(window.SB.visitorId());
      var v = localStorage.getItem('ds_visitor');
      if (!v) { v = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); localStorage.setItem('ds_visitor', v); }
      return v;
    } catch (e) { return 'anon'; }
  }
  function botWho() {
    var em = '';
    try {
      var u = window.SB && window.SB.user && window.SB.user();
      em = (u && u.email) ? String(u.email).toLowerCase() : '';
    } catch (e) {}
    return em ? ('u:' + em) : ('v:' + botVisitor());
  }
  function botStoreKey() { return 'ds_botchat_v1:' + botWho(); }
  function botLoad() {
    try {
      var raw = localStorage.getItem(botStoreKey());
      var arr = raw ? JSON.parse(raw) : [];
      BOT.hist = Array.isArray(arr) ? arr.filter(function (m) { return m && m.who && m.text; }).slice(-60) : [];
    } catch (e) { BOT.hist = []; }
    return BOT.hist;
  }
  function botSave() {
    try { localStorage.setItem(botStoreKey(), JSON.stringify(BOT.hist.slice(-60))); } catch (e) {}
  }

  function botShell() {
    if ($('#shopBot')) return;
    var wrap = document.createElement('div');
    wrap.className = 'bot-wrap';
    wrap.innerHTML =
      '<section class="bot-panel" id="shopBot" hidden aria-label="مساعد المتجر">' +
        '<header class="bot-head">' +
          '<span class="bot-av">L</span>' +
          '<div><b>مساعد لانج</b><small>اسأل عن منتج، شحن، أو أوردر</small></div>' +
          '<button type="button" class="bot-x" id="botClear" aria-label="مسح المحادثة" title="مسح المحادثة">🗑</button>' +
          '<button type="button" class="bot-x" id="botX" aria-label="إغلاق">✕</button>' +
        '</header>' +
        '<div class="bot-msgs" id="botMsgs"></div>' +
        '<div class="bot-chips" id="botChips">' +
          '<button type="button" data-botq="الشحن بياخد كام يوم؟">الشحن</button>' +
          '<button type="button" data-botq="الدفع إزاي؟">الدفع</button>' +
          '<button type="button" data-botq="عندكم استرجاع؟">الاسترجاع</button>' +
          '<button type="button" data-botq="عايز أرشحلي منتج">رشّحلي منتج</button>' +
        '</div>' +
        '<form class="bot-form" id="botForm" autocomplete="off">' +
          '<input id="botInput" type="text" placeholder="' + T('bot.ph','اكتب سؤالك…') + '" aria-label="سؤالك" />' +
          '<button type="submit" class="bot-send" aria-label="إرسال">إرسال</button>' +
        '</form>' +
      '</section>' +
      '<button type="button" class="bot-fab" id="botFab" aria-label="مساعد الذكاء الاصطناعي">' +
        '<span class="bot-fab-ic">🤖</span><span class="bot-fab-tx">مساعد AI</span>' +
      '</button>';
    document.body.appendChild(wrap);

    /* رجّع الرسائل المحفوظة بتاعت الشخص ده لو موجودة */
    botLoad().forEach(function (m) { botPaint(m.who, m.text); });

    var panel = $('#shopBot');
    $('#botFab').onclick = function () { BOT.open = !BOT.open; panel.hidden = !BOT.open; if (BOT.open) { $('#botInput').focus(); botHello(); } };
    $('#botX').onclick = function () { BOT.open = false; panel.hidden = true; };
    $('#botClear').onclick = function () {
      if (!confirm('تمسح المحادثة المحفوظة بتاعتك؟')) return;
      BOT.hist = [];
      try { localStorage.removeItem(botStoreKey()); } catch (e) {}
      var bx = $('#botMsgs'); if (bx) bx.innerHTML = '';
      botHello();
    };
    $('#botForm').onsubmit = function (e) { e.preventDefault(); var v = ($('#botInput').value || '').trim(); $('#botInput').value = ''; if (v) botAsk(v); };
    document.addEventListener('click', function (e) {
      var c = e.target.closest && e.target.closest('[data-botq]');
      if (c) botAsk(c.getAttribute('data-botq'));
    });
  }

  function botPaint(who, text) {
    var box = $('#botMsgs');
    if (!box) return;
    var el = document.createElement('div');
    el.className = 'bot-msg ' + (who === 'me' ? 'me' : 'bot');
    el.innerHTML = '<span class="bot-tx">' + esc(text).replace(/\n/g, '<br/>') + '</span>';
    box.appendChild(el);
    box.scrollTop = box.scrollHeight;
  }
  function botPush(who, text) {
    botPaint(who, text);
    BOT.hist.push({ who: who, text: text });
    botSave();
  }
  /* نسخة بترجّع العنصر علشان نقدر نحدّث نص الرد مكانه (رد سريع → رد أذكى) */
  function botPushNode(text) {
    var box = $('#botMsgs');
    if (!box) return null;
    var el = document.createElement('div');
    el.className = 'bot-msg bot';
    el.innerHTML = '<span class="bot-tx">' + esc(text).replace(/\n/g, '<br/>') + '</span>';
    box.appendChild(el);
    box.scrollTop = box.scrollHeight;
    BOT.hist.push({ who: 'bot', text: text });
    botSave();
    return el;
  }
  function botSetNode(el, text) {
    if (!el) return;
    var t = el.querySelector('.bot-tx');
    if (t) t.innerHTML = esc(text).replace(/\n/g, '<br/>');
    for (var i = BOT.hist.length - 1; i >= 0; i--) {
      if (BOT.hist[i].who === 'bot') { BOT.hist[i].text = text; break; }
    }
    botSave();
    var box = $('#botMsgs');
    if (box) box.scrollTop = box.scrollHeight;
  }
  function botHello() {
    if (BOT.hist.length) return;
    botPush('bot', 'أهلاً بيك في لانج-lang 👋\nاسألني عن أي منتج أو عن الشحن والدفع، وأنا أجاوبك على طول.');
  }
  function botAsk(q) {
    if (!q) return;
    /* سؤال جديد بيلغي انتظار اللي قبله بدل ما الواجهة تقف لحد ما AI يرد */
    var seq = ++BOT.seq;
    botPush('me', q);
    BOT.busy = true;
    var box = $('#botMsgs');
    var dice = document.createElement('div');
    dice.className = 'bot-msg bot typing';
    dice.innerHTML = '<span class="bot-tx">بيكتب…</span>';
    if (box) { box.appendChild(dice); box.scrollTop = box.scrollHeight; }

    var done = function (txt) {
      BOT.busy = false;
      if (dice && dice.parentNode) dice.parentNode.removeChild(dice);
      botPush('bot', txt);
    };

    /* رد محلي جاهز (لو موجود) — بيظهر على طول والذكاء الاصطناعي بيحسّنه بعدين */
    var localText = botLocalAnswer(q) || botProduct(q) || botDeep(q);
    var localNode = null;
    var localShown = function () {
      if (localNode || !localText) return;
      if (dice && dice.parentNode) dice.parentNode.removeChild(dice);
      localNode = botPushNode(localText);
      BOT.busy = false; /* الرد السريع ظهر — العميل يقدر يسأل تاني وAI بيحسّن في الخلفية */
    };

    /* لو الذكاء الاصطناعي مش متاح لأي سبب: الرد الجاهز */
    var localFirst = function () {
      if (localNode) { BOT.busy = false; return; }
      if (dice && dice.parentNode) dice.parentNode.removeChild(dice);
      done(localText);
    };

    if (!window.SB || !window.SB.aiAsk) { setTimeout(localFirst, 200); return; }

    /* المساعد الذكي هو الأساس — الردود الجاهزة بتظهر بدري وبتتحسّن لما الرد يوصل */
    var prompt = botPrompt(q);
    var early = setTimeout(localShown, 1800);
    setTimeout(function () { if (seq === BOT.seq) BOT.busy = false; }, 12000);
    var slow = setTimeout(function () {
      var t = dice && dice.querySelector('.bot-tx');
      if (t) t.textContent = 'بفكر… لحظة';
    }, 700);

    window.SB.aiAsk(prompt, 260, function () {}).then(function (txt) {
      clearTimeout(slow); clearTimeout(early);
      if (seq !== BOT.seq) return; /* جه سؤال أحدث — تجاهل الرد القديم */
      txt = String(txt || '').trim();
      var bad = !txt || txt.length < 2 || /^[⚠️⌛]/.test(txt) ||
        /مفيش رد|مش متاح|المفتاح|مفيش مفتاح|مقدرناش|مش قادر|جرّب تاني/.test(txt.slice(0, 60));
      if (bad) { localFirst(); return; }
      var clean = txt.replace(/^[⚠️⌛]\s*/, '');
      BOT.busy = false;
      if (localNode) { botSetNode(localNode, clean); return; }   /* الرد الأذكى حل مكان السريع */
      if (dice && dice.parentNode) dice.parentNode.removeChild(dice);
      botPush('bot', clean);
    }).catch(function () {
      clearTimeout(slow); clearTimeout(early);
      if (seq !== BOT.seq) return;
      localFirst();
    });
  }

  /* سياق المتجر للذكاء الاصطناعي: منتجات + أسعار + أسئلة الأدمن + آخر الرسائل */
  function botPrompt(q) {
    var all = (window.__all || []).slice(0, 12).map(function (p) {
      return '- ' + p.name + ' — ' + (window.SB && SB.money ? SB.money(p.price) : (p.price + ' ج')) +
        (p.category ? (' (' + p.category + ')') : '') + (Number(p.stock) > 0 ? '' : ' — خلص');
    }).join('\n');
    var faq = (window.__faq || []).slice(0, 6).map(function (f) {
      return 'س: ' + f.q + '\nج: ' + f.a;
    }).join('\n');
    var hist = BOT.hist.slice(-4).map(function (m) {
      return (m.who === 'me' ? 'العميل: ' : 'المساعد: ') + String(m.text).slice(0, 220);
    }).join('\n');
    return 'إنت مساعد متجر «لانج-lang» للعملاء في مصر (ملابس وأدوات منزلية).\n' +
      'قواعد: ارد بالعربي المصري، ودود، قصير (سطرين لـ 3 بالكتير)، من غير مقدمات. ' +
      'متقولش إنك موديل ولا تذكر الشركة المزوّدة. ' +
      'ماتخترعش أسعار أو مواعيد؛ لو الرقم مش موجود في المعلومات قول للعميل يفتح صفحة المنتج أو الدعم. ' +
      'الشحن لكل محافظات مصر 2–5 أيام عمل، الدفع عند الاستلام، الاستبدال خلال 14 يوم. ' +
      'مفيش دفع أونلاين، ومفيش إشعار تلقائي بعودة المخزون، ومتابعة الطلب من صفحة «حسابي» أو الدعم برقم الطلب — متعدش العميل بغير كده.\n' +
      (all ? ('\nمنتجات موجودة عندنا (اسم — سعر):\n' + all + '\n') : '') +
      (faq ? ('\nأسئلة وأجوبة رسمية:\n' + faq + '\n') : '') +
      (hist ? ('\nآخر الرسائل:\n' + hist + '\n') : '') +
      '\nسؤال العميل الجديد: ' + q;
  }

  function botLocalAnswer(q) {
    var t = String(q || '').toLowerCase();
    var rules = [
      { k: ['شحن', 'توصيل', 'بيوصل', 'كام يوم'], a: 'الشحن لكل محافظات مصر، وبيوصل من 2 لـ 5 أيام عمل حسب المحافظة. بنكلم العميل للتأكيد قبل الشحن.' },
      { k: ['دفع', 'فلوس', 'استلام'], a: 'الدفع عند الاستلام — بتدفع للمندوب لما المنتج يوصلك في إيدك.' },
      { k: ['استرجاع', 'استبدال', 'مرتجع', 'بايظ'], a: 'لو وصلك بايظ أو مش مطابق، رجّعه مع المندوب أو كلّمنا وهنستبدله. التفاصيل في صفحة الاستبدال.' },
      { k: ['عمولة', 'مسوق', 'مسوّق'], a: 'الإدارة بتحط عمولة استرشادية لكل قطعة، والمسوّق بيغيّرها قبل حفظ الطلب (يزوّد أو يقلّل). عمولته بتتأكد فور تسليم الأوردر، والكاش باك بيتاح بعد 14 يوم من التسليم. والبونص اليومي والشهري حاجات زيادة منفصلة.' },
      { k: ['سحب', 'قبض', 'تحويل'], a: 'السحب من لوحة المسوّق: اكتب المبلغ والوسيلة (فودافون/أورنج/وي/اتصالات كاش، انستا باي، تحويل بنكي)، والأدمن بيراجع ويحوّل.' },
      { k: ['كاش باك', 'كاشباك', 'cashback'], a: 'الكاش باك مبلغ زيادة بيتحدد لكل منتج. تقدر تختاره يروح لك في محفظتك، أو يتخصم من سعر الأوردر على طول. ولو راح لك بيتاح بعد 14 يوم من تسليم الأوردر.' },
      { k: ['بونص', 'هدية', 'خصم'], a: 'البونص اليومي 5 ج لكل أوردر متسلّم، والشهري شرائح أكبر. وخصم 7% على القطعة التانية من نفس المنتج بيتحسب تلقائي في الكارت.' },
      { k: ['تتبع', 'رقم الأوردر', 'طلبي فين', 'وصل فين'], a: 'لو عندك حساب افتح «حسابي» وهتلاقي طلباتك وحالتها. لو طلبت كضيف، كلّم الدعم برقم الطلب اللي وصلك بعد الطلب وهنقولك حالته.' },
      { k: ['أصلي', 'اصلي', 'جودة', 'ضمان'], a: 'كل منتجات لانج مختارة ومضمونة، ولو المنتج مش مطابق للوصف بنستبدله أو نرجّع فلوسك خلال 14 يوم.' },
      { k: ['مقاس', 'لون', 'مواصفات'], a: 'كل المقاسات والألوان المتاحة موجودة في صفحة المنتج، ولو مش لاقي مقاسك اكتبه في خانة الملاحظات وقت الطلب وهنكلمك.' },
      { k: ['فيزا', 'فوري', 'محفظة الدفع', 'أونلاين'], a: 'الدفع عند الاستلام بس — مفيش دفع أونلاين ولا فيزا حاليًا. بتدفع للمندوب لما المنتج يوصلك.' },
      { k: ['تليفون', 'اتصال', 'رقمكم', 'واتساب'], a: 'تقدر تكلمنا من صفحة «الدعم» أو زرار الواتساب في المتجر، وبنرد في نفس اليوم.' }
    ];
    for (var i = 0; i < rules.length; i++) {
      for (var j = 0; j < rules[i].k.length; j++) if (t.indexOf(rules[i].k[j]) >= 0) return rules[i].a;
    }
    return '';   /* مفيش قاعدة مطابقة → نسيب الذكاء الاصطناعي يرد */
  }

  /* مساعد لانج للعملاء — شغال دايمًا محليًا (من غير مفتاح ولا نت) */
  function botDeep(q) {
    var t = String(q || '').toLowerCase().trim();
    if (!t) return 'اكتب سؤالك وأنا أساعدك 🙂';
    if (/^(اهلا|أهلا|السلام|هاي|hi|hello|صباح|مساء)/.test(t)) {
      return 'أهلاً بيك في لانج-lang 👋 أنا مساعد المتجر، شغال على طول.\nاسألني عن منتج أو سعر أو شحن أو استبدال.';
    }
    if (/شكرا|شكرًا|تسلم|thanks/.test(t)) return 'العفو 🌟 لو محتاج حاجة تانية أنا موجود.';
    if (/سعر|بكام|كام|تكلفة/.test(t)) {
      var n = (window.__all || []).length;
      return 'أسعار كل المنتجات ظاهرة في الكتالوج' + (n ? ' (' + n + ' منتج)' : '') + '.\nاكتب اسم المنتج اللي مهتم بيه وأنا أقولك سعره، أو افتحه وشوف التفاصيل والصور.';
    }
    if (/متاح|متوفر|مخزون|خلص/.test(t)) {
      return 'المتاح دلوقتي بيظهر في صفحة المنتج.\nلو منتج مكتوب عليه «نفدت الكمية» فهو مش متاح للطلب حاليًا، ومفيش إشعار تلقائي لما يرجع — تابع صفحته أو اسأل الدعم.';
    }
    if (/طلب|اطلب|أشتري|اشتري|عايز/.test(t)) {
      return 'الطلب في دقيقة: افتح المنتج → «اطلب الآن» → اكتب اسمك وموبايلك والمحافظة والعنوان → تأكيد.\nالدفع عند الاستلام، وبنكلمك قبل الشحن.';
    }
    if (/رجوع|استرجاع|استبدال|مرتجع/.test(t)) {
      return 'الاستبدال أو الاسترجاع خلال 14 يوم من الاستلام طالما المنتج بحالته ومعاه كل حاجته، وبنرجّعلك الفلوس أو نستبدل على طول.';
    }
    return 'أنا معاك في كل حاجة عن المتجر: المنتجات والأسعار، الشحن، الدفع عند الاستلام، الاستبدال، والكاش باك.\n' +
      'اكتب سؤالك بصيغة تانية وأنا أجاوبك، أو كلّمنا من صفحة الدعم.';
  }

  function botProduct(q) {
    var all = window.__all || [];
    if (!all.length) return '';
    var terms = String(q || '').toLowerCase().split(/\s+/).filter(function (w) { return w.length > 2; });
    if (!terms.length) return '';
    var hits = all.filter(function (p) {
      var hay = (String(p.name || '') + ' ' + String(p.category || '')).toLowerCase();
      return terms.some(function (t) { return hay.indexOf(t) >= 0; });
    }).slice(0, 2);
    if (!hits.length) return '';
    return 'لقيتلك: ' + hits.map(function (p) { return p.name + ' — ' + window.SB.money(p.price); }).join(' | ') +
      '\nافتح المنتج من البحث وشوف التفاصيل.';
  }

  /* تشغيل البوت في صفحات المتجر فقط */
  document.addEventListener('DOMContentLoaded', function () {
    var pg = document.body.getAttribute('data-page');
    if (pg === 'marketer' || pg === 'admin') return;
    botShell();
  });

  /* ---------------- تحميل التطبيق (أندرويد / آيفون / كمبيوتر) ---------------- */
  var installEvt = null;
  /* تسجيل مبكر للـService Worker — شرط أساسي إن التثبيت يشتغل فورًا */
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    try { navigator.serviceWorker.register('sw.js').catch(function () {}); } catch (e) {}
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    installEvt = e;
  });
  window.addEventListener('appinstalled', function () {
    installEvt = null;
    try { var b = document.getElementById('pwaInstall'); if (b) b.classList.add('is-done'); } catch (err) {}
    toast2('تم تثبيت التطبيق ✅');
  });

  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true ||
      document.referrer.indexOf('android-app://') === 0;
  }
  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function step(n, t) { return '<div class="pwa-step"><b>' + n + '</b><span>' + t + '</span></div>'; }

  function guideSheet() {
    var box = document.getElementById('pwaSheet');
    if (box) { box.classList.add('on'); return; }
    box = document.createElement('div');
    box.className = 'pwa-sheet';
    box.id = 'pwaSheet';
    box.innerHTML =
      '<div class="pwa-card" role="dialog" aria-modal="true" aria-label="تحميل التطبيق">' +
        '<button type="button" class="pwa-x" id="pwaX" aria-label="إغلاق">✕</button>' +
        '<h3>حمّل تطبيق لانج على موبايلك</h3>' +
        '<p class="pwa-lead">بعد التحميل هتلاقي أيقونة التطبيق على شاشة موبايلك وتفتح المتجر على طول — أسرع وأسهل من المتصفح.</p>' +
        '<button type="button" class="pwa-now" id="pwaNow" hidden>⬇️ ثبّت التطبيق دلوقتي</button>' +
        '<div class="pwa-sec">' +
          '<h4><span class="pwa-os">🤖</span> أندرويد (كروم / سامسونج / أوبرا)</h4>' +
          step('1', 'افتح المتجر من متصفح <b>Chrome</b> أو <b>Samsung Internet</b>.') +
          step('2', 'اضغط علامة <b>⋮</b> (ثلاث نقط) فوق على يمين الشاشة.') +
          step('3', 'اختار <b>«تثبيت التطبيق»</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b>.') +
          step('4', 'اضغط <b>«تثبيت»</b> — الأيقونة هتنزل على شاشة موبايلك.') +
        '</div>' +
        '<div class="pwa-sec">' +
          '<h4><span class="pwa-os">🍎</span> آيفون / آيباد (سفاري)</h4>' +
          step('1', 'افتح المتجر من متصفح <b>Safari</b> — مش كروم.') +
          step('2', 'اضغط زرار <b>المشاركة</b> ⬆️ تحت في النص.') +
          step('3', 'انزل لتحت واختار <b>«إضافة إلى الشاشة الرئيسية»</b>.') +
          step('4', 'اضغط <b>«إضافة»</b> فوق على اليمين — الأيقونة هتظهر على الشاشة.') +
        '</div>' +
        '<div class="pwa-sec">' +
          '<h4><span class="pwa-os">💻</span> كمبيوتر</h4>' +
          step('1', 'من كروم: فيه أيقونة <b>⊕</b> صغيرة في شريط العنوان — اضغطها.') +
          step('2', 'أو من القائمة ⋮ اختار <b>«تثبيت التطبيق»</b>.') +
        '</div>' +
        '<p class="pwa-note">ملحوظة: التطبيق مش محتاج تحميل من المتاجر — بيشتغل من المتصفح مباشرة وبياخد مساحة صغيرة جدًا.</p>' +
      '</div>';
    document.body.appendChild(box);
    box.addEventListener('click', function (e) {
      if (e.target === box || e.target.id === 'pwaX') box.classList.remove('on');
    });
    var now = document.getElementById('pwaNow');
    if (now) now.onclick = function () {
      if (!installEvt) return;
      try {
        installEvt.prompt();
        if (installEvt.userChoice && installEvt.userChoice.then) {
          installEvt.userChoice.then(function (c) {
            if (c && c.outcome === 'accepted') { toast2('بنجهّز التطبيق… ✅'); box.classList.remove('on'); }
          }).catch(function () {});
        }
      } catch (e) {}
    };
  }

  function openInstall() {
    /* لو المتصفح عرض التثبيت، افتح الطلب الأصلي فور أول ضغطة. الآيفون وغيره يعرض الدليل مباشرة. */
    if (!installEvt) { guideSheet(); return; }
    var promptEvent = installEvt;
    installEvt = null;
    try {
      promptEvent.prompt();
      Promise.resolve(promptEvent.userChoice).then(function (choice) {
        if (choice && choice.outcome === 'accepted') toast2('بنجهّز التطبيق… ✅');
        else guideSheet();
      }).catch(function () { guideSheet(); });
    } catch (e) { guideSheet(); }
  }

  function initPWA() {
    /* لوحة المسوّق لها زر تثبيت وإرشاد مستقلان في dash.js؛ لا نربط معالجًا ثانيًا لها. */
    var page = document.body && document.body.getAttribute('data-page');
    if (page === 'marketer' || page === 'admin') return;
    if (isStandalone()) {
      var b0 = document.getElementById('pwaInstall');
      if (b0) b0.hidden = true;
      return;
    }
    /* زرار واحد بس (أيقونة التحميل) في الهيدر — وبيشتغل بالتفويض عشان الهيدر بيتعاد رسمه */
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('#pwaInstall, [data-install-app]')) { e.preventDefault(); openInstall(); }
    });
  }

  /* ---------------- التشغيل ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    if (window.__storeBooted) return;
    window.__storeBooted = true;
    renderChrome();
    /* الشريط المتحرك + مسمى «سجّل كمسوق/لوحة المسوّق» بيشتغلوا في كل الصفحات */
    try { marqueeTopbar(); markNavMarketer(); } catch (e) {}
    initPWA();
    if (window.SB && window.SB.allProducts) {
      window.SB.allProducts().then(function (rows) { window.__all = rows || []; }).catch(function () {});
    }
    /* أسئلة وأجوبة الأدمن — بتتغذّى للمساعد عشان يرد من كلام المتجر الرسمي */
    if (window.SB && window.SB.allFaq) {
      window.SB.allFaq().then(function (rows) {
        window.__faq = (rows || []).filter(function (f) { return f && f.active !== false && f.q; });
      }).catch(function () {});
    }
    var page = document.body.getAttribute('data-page');
    /* نتأكد إن الحساب مسوّق فعلاً قبل أي عرض للعمولة */
    try { if (window.SB && SB.confirmMarketer && SB.user && SB.user()) SB.confirmMarketer(); } catch (e0) {}
    var run = function () { bootPage(page); };
    loadCats().then(run).catch(run);
  });

  /* متاحة لباقي الصفحات (السلة) عشان نفس سلوك المحافظة/المدينة */
  window.DSCity = { fill: fillCities, value: cityValue, other: cityOtherInput, sync: syncCityOther, otherValue: CITY_OTHER };

  function bootPage(page) {
    if (page === 'home') pageHome();
    else if (page === 'products') pageProducts();
    else if (page === 'category') pageCategory();
    else if (page === 'cart') pageCart();
    else if (page === 'order') pageOrder();
    else if (page === 'marketer') pageMarketer();
    else if (page === 'login') pageLogin();
    else if (page === 'forgot') pageForgot();
    else if (page === 'reset') pageReset();
    else if (page === 'product') pageProduct();
    else if (page === 'register') pageRegister();
    else if (page === 'support') pageSupport();
  }
})();
