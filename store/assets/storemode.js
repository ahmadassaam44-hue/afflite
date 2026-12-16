/* ============================================================================
   storemode.js — وضع «متجر المسوّق»
   لما تفتح صفحة المتجر الأساسي (سلة / مفضلة / تفاصيل منتج) من متجر مسوّق
   (?r=CODE) بنشيل هيدر وفوتر الموقع الأساسي، ونحط هيدر متجر المسوّق بدالهم.
   ========================================================================== */
(function () {
  'use strict';
  var qs = new URLSearchParams(location.search);
  /* main=1 → لينك مسوّق على الموقع الأساسي: بنحسب له الأوردر بس مش بنغيّر شكل الصفحة */
  if (qs.get('main') === '1') {
    try { var _r = String(qs.get('r') || qs.get('ref') || '').toUpperCase(); if (_r) { if (localStorage.getItem('ds_ref') !== _r) localStorage.setItem('ds_ref_at', String(Date.now())); localStorage.setItem('ds_ref', _r); } } catch (e) {}
    /* لينك مسوّق بسعر: الصفحة بشكل الموقع الأساسي — هيدر وفوتر عاديين */
    try { document.documentElement.classList.remove('sm'); } catch (e) {}
    return;
  }
  var REF = String(qs.get('r') || qs.get('ref') || '').toUpperCase();
  if (!REF) return;
  window.__storeMode = true;

  var esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  };
  function jget(k, d) {
    try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; }
    catch (e) { return d; }
  }
  function counts() {
    var c = jget('ds_cart', []), w = jget('ds_wish', []);
    var cn = 0, wn = 0;
    (Array.isArray(c) ? c : []).forEach(function (it) { cn += Number(it.qty) || 1; });
    (Array.isArray(w) ? w : []).forEach(function () { wn += 1; });
    return { c: cn, w: wn };
  }
  function hide(el) { if (el) el.style.display = 'none'; }

  function paintChrome() {
    /* 1) نشيل كروم الموقع الأساسي */
    document.documentElement.classList.add('sm');
    Array.prototype.forEach.call(
      document.querySelectorAll('.topbar, #promoStrip, header.site, nav.mainnav, footer.site-foot, #siteFoot'),
      hide
    );
    document.body.classList.add('store-mode');

    /* 2) هيدر متجر المسوّق */
    var bar = document.getElementById('storeBar');
    if (!bar) {
      bar = document.createElement('header');
      bar.className = 'shop-top store-bar';
      bar.id = 'storeBar';
      bar.innerHTML =
        '<a class="sb-brand" href="shop.html?r=' + encodeURIComponent(REF) + '">' +
          '<span class="sb-logo" id="sbLogo">L</span><span id="sbName">متجري</span>' +
        '</a>' +
        '<span class="sb-tag" id="sbTag" hidden></span>' +
        '<div class="sb-acts">' +
          '<a class="shop-ic" href="wishlist.html?r=' + encodeURIComponent(REF) + '" aria-label="المفضلة" title="المفضلة">❤️' +
            '<span class="shop-ic-b" id="sbWishN">0</span></a>' +
          '<a class="shop-ic" href="cart.html?r=' + encodeURIComponent(REF) + '" aria-label="السلة" title="السلة">🛒' +
            '<span class="shop-ic-b" id="sbCartN">0</span></a>' +
        '</div>';
      var anchor = document.querySelector('main') || document.body.firstChild;
      document.body.insertBefore(bar, anchor || document.body.firstChild);
    }

    var n = counts();
    if (document.getElementById('sbCartN')) {
      document.getElementById('sbCartN').textContent = n.c ? String(n.c) : '';
      document.getElementById('sbCartN').style.display = n.c ? 'grid' : 'none';
    }
    if (document.getElementById('sbWishN')) {
      document.getElementById('sbWishN').textContent = n.w ? String(n.w) : '';
      document.getElementById('sbWishN').style.display = n.w ? 'grid' : 'none';
    }

    /* 3) كل لينكات المتجر الأساسي تفضل جوه متجر المسوّق */
    rewriteLinks();
    setTimeout(rewriteLinks, 700);
    setTimeout(rewriteLinks, 1800);
  }
  /* الدعم والشروط والخصوصية والاستبدال متاحين لعميل المسوّق زي ما هم */
  var pageRe = /^(\.\/)?(index|products|category|marketer|affiliate|how)\.html(\?|$)/i;
  function rewriteLinks() {
    Array.prototype.forEach.call(document.querySelectorAll('a[href]'), function (a) {
      var h = a.getAttribute('href');
      if (!h || h.charAt(0) === '#' || a.getAttribute('data-sm-done')) return;
      if (/^\s*(javascript|data|vbscript):/i.test(h)) { a.removeAttribute('href'); return; }
      if (/^(https?:|mailto:|tel:)/i.test(h)) return;
      a.setAttribute('data-sm-done', '1');
      if (pageRe.test(h)) {
        a.setAttribute('href', 'shop.html?r=' + encodeURIComponent(REF));
        return;
      }
      if (/^(\.\/)?cart\.html/i.test(h)) a.setAttribute('href', 'cart.html?r=' + encodeURIComponent(REF));
      else if (/^(\.\/)?wishlist\.html/i.test(h)) a.setAttribute('href', 'wishlist.html?r=' + encodeURIComponent(REF));
      else if (/^(\.\/)?product\.html/i.test(h) && !/[?&]ref=/.test(h)) {
        a.setAttribute('href', h + (h.indexOf('?') >= 0 ? '&' : '?') + 'ref=' + encodeURIComponent(REF));
      }
    });
  }

  function encId(v) {
    try { return btoa(unescape(encodeURIComponent(String(v || '')))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
    catch (e) { return String(v || ''); }
  }
  function money(v) {
    var n = Number(v) || 0;
    try { return window.SB && SB.money ? SB.money(n) : n.toLocaleString('en-US') + ' ج'; }
    catch (e) { return n.toLocaleString('en-US') + ' ج'; }
  }

  /* صور «تريند» (3 صور/منتجات) — بتستخدم في هيدر الرئيسية وصفحة المنتج */
  function heroTiles(st) {
    st = st || {};
    var prods = Array.isArray(st.products) ? st.products : [];
    var bn = (Array.isArray(st.banner) ? st.banner : []).filter(function (x) {
      return x && (x.kind === 'image' ? x.url : x.id != null);
    }).slice(0, 3);
    return bn.map(function (it) {
      if (it.kind === 'product') {
        var pd = prods.filter(function (x) { return String(x.id) === String(it.id); })[0];
        if (!pd) return '';
        var pic = pd.image_url || ((Array.isArray(pd.images) && pd.images[0]) || '');
        return '<a class="hz" href="product.html?p=' + encodeURIComponent(encId(pd.id)) + '&ref=' + encodeURIComponent(REF) + '">' +
          '<span class="hz-badge">تريند 🔥</span>' +
          (pic ? '<img src="' + esc(pic) + '" alt="' + esc(pd.name || '') + '" loading="lazy" />' : '<span class="hz-noimg">L</span>') +
          '<span class="hz-cap"><b>' + esc(pd.name || '') + '</b><small>' + money(pd.price) + '</small></span></a>';
      }
      if (!/^https?:\/\//i.test(String(it.url || ''))) return '';
      return '<a class="hz" href="' + esc(it.url) + '" target="_blank" rel="noopener">' +
        '<span class="hz-badge">تريند 🔥</span><img src="' + esc(it.url) + '" alt="عرض من المتجر" loading="lazy" onerror="this.style.display=\'none\'" /></a>';
    }).join('');
  }

  /* رئيسية متجر المسوّق (shop.html): نحط صور التريند جوه هيدر المتجر */
  function fillHomeHero(st) {
    var box = document.getElementById('heroTrends');
    var hero = document.getElementById('shopHero');
    if (!box || !hero) return;
    var html = '';
    try { html = heroTiles(st); } catch (e) { html = ''; }
    if (!html && !!box.innerHTML.trim()) { hero.hidden = false; return; }   /* فيه صور جاهزة */
    if (!html) { box.hidden = true; return; }
    box.innerHTML = html;
    box.hidden = false;
    var wa = document.getElementById('heroWa');
    hero.hidden = !(html || (wa && !wa.hidden));
  }

  /* هيدر متجر المسوّق (الاسم + 3 صور التريند) — مستخدم لو الصفحة مفيهاش هيدر جاهز */
  function paintHero(st) {
    if (document.getElementById('mkHero')) return;
    st = st || {};
    var wa = String(st.support_wa || st.support_phone || '').replace(/\D/g, '');
    var tiles = heroTiles(st);

    /* مفيش صور ومفيش واتساب → مفيش هيدر خالص (مش بنسيب شريط فاضي) */
    if (!tiles && !wa) return;
    var hero = document.createElement('div');
    hero.className = 'mk-hero-wrap';
    hero.id = 'mkHero';
    hero.innerHTML = '<div class="shop-hero">' +
        (wa ? '<a class="hero-wa" href="https://wa.me/' + (wa.charAt(0) === '0' ? '2' + wa : wa) + '" target="_blank" rel="noopener">💬 كلم البائع</a>' : '') +
        (tiles ? '<div class="hero-trends">' + tiles + '</div>' : '') +
      '</div>';
    var main = document.querySelector('main');
    if (main && main.parentNode) main.parentNode.insertBefore(hero, main);
    else document.body.insertBefore(hero, document.body.firstChild);
  }

  function paintStore() {
    if (!window.SB || !SB.shopPublic) return;
    SB.shopPublic(REF).then(function (st) {
      if (!st) return;
      if (document.getElementById('sbName')) document.getElementById('sbName').textContent = st.name || 'متجري';
      if (document.getElementById('sbLogo')) {
        document.getElementById('sbLogo').textContent = String(st.name || 'L').trim().charAt(0) || 'L';
      }
      var tag = document.getElementById('sbTag');
      if (tag) { tag.textContent = st.tagline || ''; tag.hidden = !st.tagline; }
      document.body.className = document.body.className.replace(/theme-\w+/g, '') + ' theme-' + (st.theme || 'violet');
      var t = document.querySelector('title');
      if (t) document.title = (t.textContent || '').replace(/\|.*$/, '| ' + (st.name || 'متجري'));
      /* رئيسية متجر المسوّق: هيدر التريند (3 صور) — وبس هنا */
      if (/shop\.html/i.test(location.pathname) || /\/$/.test(location.pathname) || /index\.html$/i.test(location.pathname)) {
        fillHomeHero(st);
        setTimeout(function () { fillHomeHero(st); }, 700);
        setTimeout(function () { fillHomeHero(st); }, 1800);
      }
      /* صفحة تفاصيل المنتج: من غير بلوك «تريند»/الهيدر المصوّر — بس هيدر المتجر فوق */
      if (/product\.html/i.test(location.pathname)) {
        Array.prototype.forEach.call(document.querySelectorAll('#mkHero, .mk-hero-wrap'),
          function (el) { if (el && el.parentNode) el.parentNode.removeChild(el); });
      }
      /* فوتر المسوّق: على السلة والمفضلة بس (صفحة المنتج بدون فوتر) */
      if (document.getElementById('shopFoot') && window.StoreFoot && !/product\.html/i.test(location.pathname)) {
        window.StoreFoot.paint(document.getElementById('shopFoot'), st);
      }
      try { if (window.DSPixels) window.DSPixels.fire(st.pixels); } catch (e) {}
      rewriteLinks();
    }).catch(function () {});
  }

  function boot() {
    /* نحفظ كود المسوّق عشان الأوردر يتسجل على متجره */
    try { if (localStorage.getItem('ds_ref') !== REF) localStorage.setItem('ds_ref_at', String(Date.now())); localStorage.setItem('ds_ref', REF); } catch (e) {}
    try { document.cookie = 'ds_ref=' + encodeURIComponent(REF) + ';path=/;max-age=' + (30 * 86400); } catch (e) {}
    paintChrome();
    paintStore();
    /* تحديث العدادات لما السلة تتغير */
    window.addEventListener('storage', function () { paintChrome(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
