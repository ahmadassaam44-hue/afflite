/* ============================================================================
   storemode.js — وضع «متجر المسوّق»
   لما تفتح صفحة المتجر الأساسي (سلة / مفضلة / تفاصيل منتج) من متجر مسوّق
   (?r=CODE) بنشيل هيدر وفوتر الموقع الأساسي، ونحط هيدر متجر المسوّق بدالهم.
   ========================================================================== */
(function () {
  'use strict';
  var qs = new URLSearchParams(location.search);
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
  var pageRe = /^(\.\/)?(index|products|category|marketer|affiliate|how|support|returns|privacy|terms)\.html(\?|$)/i;
  function rewriteLinks() {
    Array.prototype.forEach.call(document.querySelectorAll('a[href]'), function (a) {
      var h = a.getAttribute('href');
      if (!h || h.charAt(0) === '#' || a.getAttribute('data-sm-done')) return;
      if (/^(https?:|mailto:|tel:|javascript:)/i.test(h)) return;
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
    try { localStorage.setItem('ds_ref', REF); } catch (e) {}
    try { document.cookie = 'ds_ref=' + encodeURIComponent(REF) + ';path=/;max-age=' + (400 * 86400); } catch (e) {}
    paintChrome();
    paintStore();
    /* تحديث العدادات لما السلة تتغير */
    window.addEventListener('storage', function () { paintChrome(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
