/* ==========================================================
   shop.js — سلة التسوق + المفضلة
   ========================================================== */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var SB = window.SB;
  var CART_KEY = 'ds_cart', WISH_KEY = 'ds_wish';

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function money(v) { try { return SB.money(Number(v) || 0); } catch (e) { return (Number(v) || 0) + ' ج'; } }
  function qs(k) {
    try {
      var m = new RegExp('[?&]' + k + '=([^&]*)').exec(location.search);
      return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : '';
    } catch (e) { return ''; }
  }
  function read(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function cart() { var a = read(CART_KEY, []); return Array.isArray(a) ? a : []; }
  function toast(msg) {
    var t = $('#toast2'); if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }
  function updateBadges() {
    var c = cart().reduce(function (s, i) { return s + (Number(i.qty) || 1); }, 0);
    var w = (read(WISH_KEY, []) || []).length;
    var cb = $('#cartBadge'), wb = $('#wishBadge');
    if (cb) { cb.textContent = c ? c.toLocaleString('en-US') : ''; cb.classList.toggle('on', c > 0); }
    if (wb) { wb.textContent = w ? w.toLocaleString('en-US') : ''; wb.classList.toggle('on', w > 0); }
  }

  /* ---------------- السلة ---------------- */
  function lineOf(it) { return SB.qtyLine(it.price, it.qty); }

  var SHIP = {};
  function loadShip() {
    if (!SB.shippingRates) return Promise.resolve();
    return SB.shippingRates().then(function (rows) {
      SHIP = {};
      (rows || []).forEach(function (r) { SHIP[r.gov] = Number(r.price) || 0; });
      renderCart();
    }).catch(function () {});
  }
  function shipOf(gov) { return Number(SHIP[gov]) || 0; }

  function renderCart() {
    var box = $('#cartList');
    if (!box) return;
    var items = cart();
    if (!items.length) {
      box.innerHTML = '<div class="empty" style="padding:2rem 1rem">السلة فاضية — <a href="products.html">اختار منتجات من هنا</a></div>';
      if ($('#csRows')) $('#csRows').innerHTML = '<div class="empty">—</div>';
      if ($('#cSubmit')) $('#cSubmit').disabled = true;
      return;
    }
    if ($('#cSubmit')) $('#cSubmit').disabled = false;
    box.innerHTML = items.map(function (it) {
      var l = lineOf(it);
      return '<div class="cart-item" data-uid="' + esc(it.uid) + '">' +
        (it.image ? '<img src="' + esc(it.image) + '" alt="' + esc(it.name || '') + '" loading="lazy" onerror="this.style.display=\'none\'" />' : '<span class="shop-noimg" role="img" aria-label="مفيش صورة مسجلة">L</span>') +
        '<div class="ci-body"><b>' + esc(it.name) + '</b>' +
          '<small>' + money(it.price) + ' للقطعة' + (Number(it.qty) > 1 ? ' · خصم 7% على التانية' : '') + '</small>' +
          '<div class="qty-stepper" style="margin-top:.35rem">' +
            '<button type="button" data-act="minus">−</button><span>' + (Number(it.qty) || 1).toLocaleString('en-US') + '</span>' +
            '<button type="button" data-act="plus">+</button></div>' +
        '</div>' +
        '<div style="text-align:center"><div class="ci-total">' + money(l.total) + '</div>' +
          '<button type="button" class="btn btn-ghost2 btn-sm" data-act="remove" style="margin-top:.35rem">حذف</button></div>' +
        '</div>';
    }).join('');

    $$('.cart-item', box).forEach(function (row) {
      var uid = row.getAttribute('data-uid');
      function find() { return cart().filter(function (x) { return x.uid === uid; })[0]; }
      function setQty(q) {
        var a = cart();
        a.forEach(function (x) { if (x.uid === uid) x.qty = Math.max(1, Math.floor(Number(q) || 1)); });
        write(CART_KEY, a); renderCart(); updateBadges();
      }
      var b = row.querySelector('[data-act="minus"]'), p = row.querySelector('[data-act="plus"]'), r = row.querySelector('[data-act="remove"]');
      b && b.addEventListener('click', function () { var i = find(); if (i) setQty(Number(i.qty) - 1); });
      p && p.addEventListener('click', function () { var i = find(); if (i) setQty(Number(i.qty) + 1); });
      r && r.addEventListener('click', function () {
        write(CART_KEY, cart().filter(function (x) { return x.uid !== uid; }));
        renderCart(); updateBadges(); toast('اتشال من السلة');
      });
    });

    var full = 0, total = 0;
    items.forEach(function (it) { var l = lineOf(it); full += l.full; total += l.total; });
    var save = full - total;
    var ship = shipOf((($('#cGov') || {}).value) || '');
    if ($('#csRows')) {
      $('#csRows').innerHTML =
        '<div class="cs-row"><span>الإجمالي قبل الخصم</span><b>' + money(full) + '</b></div>' +
        (save > 0 ? '<div class="cs-row save"><span>خصم الكمية (7%)</span><b>-' + money(save) + '</b></div>' : '') +
        '<div class="cs-row"><span>الشحن <small style="color:var(--muted); font-weight:700">(مرة واحدة للطلب كله)</small></span><b>' + money(ship) + '</b>' +
          (ship ? '' : ' <small style="color:var(--muted); font-weight:600">اختار المحافظة</small>') + '</div>' +
        (balUse(total + ship) > 0
          ? '<div class="cs-row save"><span>خصم من رصيدك</span><b>-' + money(balUse(total + ship)) + '</b></div>' : '') +
        '<div class="cs-row total"><span>الإجمالي</span><b>' + money(total + ship - balUse(total + ship)) + '</b></div>';
    }
  }

  /* ---------------- المفضلة ---------------- */
  function renderWish() {
    var box = $('#wishGrid');
    if (!box) return;
    var rawWish = read(WISH_KEY, []) || [];
    var seenW = {}, uids = [];
    (Array.isArray(rawWish) ? rawWish : []).forEach(function (x) {
      var id = (x && typeof x === 'object') ? String(x.uid || x.key || '') : String(x || '');
      if (id && !seenW[id]) { seenW[id] = 1; uids.push(id); }
    });
    write(WISH_KEY, uids);
    if (!uids.length) {
      box.innerHTML = '<div class="empty" style="grid-column:1/-1; padding:2rem 1rem">المفضلة فاضية — اضغط 🤍 على أي منتج تحبه.</div>';
      return;
    }
    var failed = 0;
    Promise.all(uids.map(function (u) { return SB.getProduct(u).catch(function () { failed++; return null; }); }))
      .then(function (rows) {
        var list = (rows || []).filter(Boolean);
        if (!list.length) {
          box.innerHTML = '<div class="empty" style="grid-column:1/-1">' + (failed
            ? 'تعذّر تحميل المفضلة — اتأكد من النت و<a href="wishlist.html">جرّب تاني</a>.'
            : 'المنتجات اللي في المفضلة مش متاحة حاليًا.') + '</div>';
          return;
        }
        /* لينك المسوّق: بيفتح المنتج جوه متجره هو (وبيتحسب له) */
        var MREF = (qs('r') || qs('ref') || '').toUpperCase();
        try { MREF = MREF || String(localStorage.getItem('ds_ref') || '').toUpperCase(); } catch (e) {}
        function mkLink(p) {
          if (!MREF) return 'product.html?p=' + b64(p.key);
          var code = p.short_code || p.code || '';
          return 's.html?' + (code ? ('c=' + encodeURIComponent(code)) : ('p=' + b64(p.key))) +
            '&r=' + encodeURIComponent(MREF);
        }
        box.innerHTML = list.map(function (p) {
          var img = (p.images && p.images[0]) || p.image_url || '';
          var link = mkLink(p);
          return '<div class="card" style="display:flex; flex-direction:column">' +
            '<a class="card-img" href="' + link + '">' + (img ? '<img src="' + esc(img) + '" alt="' + esc(p.name) + '" loading="lazy" />' : '') + '</a>' +
            '<div class="card-body"><h3 class="card-title"><a href="' + link + '">' + esc(p.name) + '</a></h3>' +
              '<div class="price">' + money(p.price) + '</div>' +
              '<div style="display:flex; gap:.4rem; flex-wrap:wrap; margin-top:.5rem">' +
                '<a class="btn btn-brand btn-sm" href="' + esc(link) + '&order=1">اطلب الآن</a>' +
                '<button type="button" class="btn btn-soft btn-sm btn-card-cart" data-add="' + esc(p.key) + '" title="أضف للسلة" aria-label="أضف للسلة" style="width:42px;min-width:42px;display:grid;place-items:center">🛒</button>' +
                '<button type="button" class="btn btn-ghost2 btn-sm" data-del="' + esc(p.key) + '">إزالة</button>' +
                (MREF ? '<a class="btn btn-soft btn-sm" href="' + esc(link) + '">🛍️ افتح في متجري</a>' : '') +
              '</div></div></div>';
        }).join('');
        $$('[data-add]', box).forEach(function (b) {
          b.addEventListener('click', function () {
            var uid = b.getAttribute('data-add');
            var p = list.filter(function (x) { return x.key === uid; })[0];
            if (!p) return;
            if (p.active === false || (p.stock != null && !(Number(p.stock) > 0))) { toast('المنتج ده نفدت كميته'); return; }
            if (((p.colors || []).filter(Boolean).length) || ((p.sizes || []).filter(Boolean).length)) {
              toast('اختار اللون/المقاس الأول من صفحة المنتج'); location.href = link; return;
            }
            var a = cart();
            var inCart = a.filter(function (x) { return x.uid === uid; })
              .reduce(function (t, x) { return t + Math.max(1, Math.floor(Number(x.qty) || 1)); }, 0);
            if (p.stock != null && inCart + 1 > Math.floor(Number(p.stock))) { toast('وصلت لأقصى كمية متاحة'); return; }
            var found = a.filter(function (x) { return x.uid === uid && !(x.color || x.size); })[0];
            if (found) found.qty = Math.max(1, Math.floor(Number(found.qty) || 1)) + 1;
            else a.push({ uid: uid, name: p.name, price: Number(p.price) || 0, image: (p.images && p.images[0]) || p.image_url || '', qty: 1 });
            write(CART_KEY, a); updateBadges(); location.href = 'cart.html';
          });
        });
        $$('[data-del]', box).forEach(function (b) {
          b.addEventListener('click', function () {
            var uid = b.getAttribute('data-del');
            write(WISH_KEY, (read(WISH_KEY, []) || []).filter(function (x) {
              var id = (x && typeof x === 'object') ? String(x.uid || x.key || '') : String(x || '');
              return id !== uid;
            }));
            renderWish(); updateBadges();
          });
        });
      });
  }

  function b64(v) {
    try { return btoa(unescape(encodeURIComponent(String(v || '')))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
    catch (e) { return encodeURIComponent(String(v || '')); }
  }

  var BAL = 0;      /* رصيد كاش باك العميل المتاح (لو مسجّل) */
  function balUse(total) {
    var cb = document.getElementById('cUseBal');
    if (!cb || !cb.checked || BAL <= 0) return 0;
    return Math.min(BAL, Math.max(0, Number(total) || 0));
  }

  /* ---------------- إتمام الطلب من السلة ---------------- */
  function wireCheckout() {
    var f = $('#cartForm');
    if (!f) return;
    if (window.EG) {
      var g = $('#cGov');
      if (g) {
        g.innerHTML = '<option value="">اختار المحافظة</option>' + Object.keys(window.EG).map(function (k) {
          return '<option>' + esc(k) + '</option>';
        }).join('');
        g.onchange = function () {
          var c = $('#cCity');
          if (c) {
            if (window.DSCity) window.DSCity.fill(c, g.value);
            else {
              var list = (window.EG && window.EG[g.value]) || [];
              c.innerHTML = '<option value="">اختار المدينة / المنطقة</option>' +
                list.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') +
                '<option value="__other__">أخرى — اكتب المدينة</option>';
            }
          }
          renderCart();   /* الإجمالي بيتحدّث فورًا مع الشحن */
        };
      }
    }

    f.onsubmit = function (e) {
      e.preventDefault();
      var err = $('#cErr'); if (err) err.textContent = '';
      var items = cart();
      if (!items.length) return (err.textContent = 'السلة فاضية');
      var name = ($('#cName').value || '').trim();
      var phone = ($('#cPhone').value || '').trim().replace(/\s|-/g, '');
      var gov = ($('#cGov') || {}).value || '';
      var city = window.DSCity ? window.DSCity.value($('#cCity')) : (($('#cCity') || {}).value || '');
      var addr = ($('#cAddress') || {}).value || '';
      var note = ($('#cNote') || {}).value || '';
      if (name.length < 3) return (err.textContent = 'اكتب اسمك بالكامل');
      if (!/^01[0-9]{9}$/.test(phone)) return (err.textContent = 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01');
      if (!gov) return (err.textContent = 'اختار المحافظة');
      if (!city) return (err.textContent = 'اختار المدينة / المنطقة — أو اختار «أخرى» واكتبها');

      var btn = $('#cSubmit'); btn.disabled = true; btn.textContent = 'بنحفظ الطلب…';
      var ref = '';
      try { ref = localStorage.getItem('ds_ref') || ''; } catch (e2) {}

      /* كل منتجات السلة في أوردر واحد — الشحن بيتحسب مرة واحدة بس */
      var goods = 0, units = 0;
      var payItems = items.map(function (it) {
        var l = SB.qtyLine(it.price, it.qty);
        goods += l.total;
        units += Number(it.qty) || 1;
        return {
          uid: it.uid, name: it.name, qty: it.qty,
          price: Math.round((l.total / (Number(it.qty) || 1)) * 100) / 100,
          color: it.color || null, size: it.size || null,
          cashback: Number(it.cashback) || 0,
          image_url: it.image || ''
        };
      });
      var freeMin = Number(window.__freeShipMin) || 0;
      var ship = (freeMin > 0 && goods >= freeMin) ? 0 : shipOf(gov);
      var useBal = balUse(goods + ship);
      var cbTotal = items.reduce(function (a, it) {
        return a + (Number(it.cashback) || 0) * (Number(it.qty) || 1);
      }, 0);
      var unitsLabel = units.toLocaleString('en-US');
      var headName = items.length === 1
        ? items[0].name
        : ('سلة — ' + items.length.toLocaleString('en-US') + ' منتجات');
      var oneOrder = SB.createOrder({
        key: 'cart:' + Date.now(),
        platform: 'store',
        name: headName,
        qty: units,
        price: Math.round((goods / (units || 1)) * 100) / 100,
        total: Math.max(0, goods + ship - useBal - cbTotal),
        shipping: ship,
        items: payItems,
        note: note,
        image_url: items[0].image || null,
        customer_name: name, phone: phone, gov: gov,
        city: city ? (city + ' — ' + gov) : gov,
        address: addr,
        ref: ref || null,
        commission: 0, cashback_amount: cbTotal, cashback_mode: cbTotal > 0 ? 'discount' : 'self'
      });

      oneOrder.then(async function (o) {
        var ok = o ? [o] : [];
        var ord = (o && o.row) ? o.row : (o || {});
        if (useBal > 0 && SB.custUseBalance && (ord.id || ord.order_no)) {
          var balOk = await SB.custUseBalance(ord.id || ord.order_no, useBal)
            .then(function (r) { return !!(r && !r.error); }).catch(function () { return false; });
          if (!balOk) {
            balOk = await new Promise(function (res) { setTimeout(res, 800); })
              .then(function () { return SB.custUseBalance(ord.id || ord.order_no, useBal); })
              .then(function (r) { return !!(r && !r.error); }).catch(function () { return false; });
          }
          if (!balOk && $('#cErr')) $('#cErr').textContent = 'تنبيه: خصم الرصيد متأكدش — المستحق عند الاستلام زاد بقيمة الخصم. كلّم الدعم برقم الطلب.';
        }
        write(CART_KEY, []);
        updateBadges(); renderCart();
        var box = $('#cDone');
        if (box) {
          box.hidden = false; box.className = 'ok-box';
          box.innerHTML = '<b>تم تسجيل طلبك ✅</b>' +
            (o && (o.order_no || o.id) ? ' رقم الطلب: <b>#' + esc(String(o.order_no || o.id)) + '</b>' : '') + '<br>' +
            'عدد المنتجات: <b>' + items.length.toLocaleString('en-US') + '</b> (' + unitsLabel + ' قطعة)' +
            (items.length > 1 ? ' — كلهم في <b>أوردر واحد</b> وشحن واحد' : '') + '<br>' +
            'الشحن: <b>' + (ship ? money(ship) : 'مجاني') + '</b>' +
            (items.length > 1 ? ' <small>(مرة واحدة للطلب كله)</small>' : '') + '<br>' +
            (useBal > 0 ? 'خصم من رصيدك: <b>-' + money(useBal) + '</b><br>' : '') +
            'الإجمالي: <b>' + money(Math.max(0, goods + ship - useBal - cbTotal)) + '</b><br>' +
            'هنتواصل معاك على <b>' + esc(phone) + '</b> خلال 24 ساعة لتأكيد الطلب والشحن.<br><br>' +
            '<a class="btn btn-soft btn-sm" href="products.html">أكمل التسوق</a> ' +
            '<a class="btn btn-brand btn-sm" href="index.html">الرئيسية</a><br/><br/>' +
            '<a class="btn btn-cta btn-sm" href="cash.html">💰 استلم كاش باك أوردرك</a>';
        }
        if (f) f.hidden = true;
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }).catch(function (e3) {
        btn.disabled = false; btn.textContent = 'تأكيد الطلب';
        if (err) err.textContent = 'مقدرناش نحفظ الطلب: ' + e3.message;
      });
    };
  }

  document.addEventListener('DOMContentLoaded', function () {
    updateBadges();
    if (window.SB && SB.siteInfo) {
      SB.siteInfo().then(function (si) {
        window.__freeShipMin = Number((si || {}).free_ship_min) || 0;
        if ($('#cartList')) renderCart();
      }).catch(function () {});
    }
    if ($('#cartList')) { renderCart(); wireCheckout(); loadShip(); }
    /* رصيد كاش باك العميل (لو مسجّل دخول) */
    if ($('#cBalBox') && window.SB && SB.user() && SB.custMe) {
      SB.custMe().then(function (d) {
        BAL = Math.max(0, Number(d && d.wallet && d.wallet.available) || 0);
        if (BAL > 0) {
          $('#cBalBox').hidden = false;
          if ($('#cBalVal')) $('#cBalVal').textContent = SB.money(BAL);
          if ($('#cUseBal')) $('#cUseBal').onchange = renderCart;
          renderCart();
        }
      }).catch(function () {});
    }
    if ($('#wishGrid')) renderWish();
  });
})();
