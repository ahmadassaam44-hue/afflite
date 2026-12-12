/* ============================================================================
   shopfoot.js — فوتر على شكل متجر المسوّق (مشترك بين shop.html و product.html)
   بيستخدم I18N لو موجود عشان يترجم، وبياخد اسم المتجر من ?ref لو الصفحة عارضة متجر.
   ========================================================================== */
(function () {
  'use strict';
  var T = function (k, d) {
    try { var v = window.I18N && window.I18N.t(k); return v || d; } catch (e) { return d; }
  };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  function html(name) {
    var brand = name || T('site.brand', 'لانج-lang');
    return '<div class="shop-foot-in">' +
        '<div class="shop-foot-brand"><span class="shop-logo">L</span>' +
          '<span>' + esc(brand) + '<small>' + esc(T('foot.tagline', 'منتجات مختارة · دفع عند الاستلام · شحن لكل المحافظات')) + '</small></span>' +
        '</div>' +
        '<div class="shop-foot-col"><h4>' + esc(T('foot.store', 'المتجر')) + '</h4>' +
          '<a href="index.html">' + esc(T('nav.home', 'الرئيسية')) + '</a>' +
          '<a href="products.html">' + esc(T('nav.products', 'المنتجات')) + '</a>' +
          '<a href="cart.html">' + esc(T('nav.cart', 'السلة')) + '</a>' +
          '<a href="wishlist.html">' + esc(T('nav.wish', 'المفضلة')) + '</a>' +
        '</div>' +
        '<div class="shop-foot-col"><h4>' + esc(T('foot.help', 'المساعدة')) + '</h4>' +
          '<a href="support.html">' + esc(T('foot.support', 'الدعم والمساعدة')) + '</a>' +
          '<a href="returns.html">' + esc(T('foot.returns', 'الاستبدال والاسترجاع')) + '</a>' +
          '<a href="cash.html">' + esc(T('foot.cash', 'استلام الكاش باك')) + '</a>' +
          '<a href="privacy.html">' + esc(T('foot.privacy', 'الخصوصية')) + '</a>' +
        '</div>' +
      '</div>' +
      '<div class="shop-foot-bot"><span>' + esc(T('foot.rights', '© 2026 لانج-lang — كل الحقوق محفوظة')) + '</span>' +
        '<span>' + esc(T('foot.pay', 'الدفع عند الاستلام')) + '</span></div>';
  }

  function paint() {
    var box = document.getElementById('shopFoot');
    if (!box) return;
    var name = box.getAttribute('data-store') || '';
    box.innerHTML = html(name);
  }
  window.ShopFoot = { paint: paint, html: html };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint);
  else paint();
  document.addEventListener('ds:lang', paint);
})();
