/* ============================================================================
   shopfoot.js — فوتر موحّد (نفس تصميم فوتر الموقع) لمتجر المسوّق وصفحة المنتج
   نفس كلاسات الفوتر الأساسي: .foot-top/.foot-brand/.foot-col/.foot-bottom
   ========================================================================== */
(function () {
  'use strict';
  var T = function (k, d) {
    try { var v = window.I18N && window.I18N.t(k); return v || d; } catch (e) { return d; }
  };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  function html(name) {
    var brand = name || T('site.brand', 'لانج-lang');
    return '<div class="foot-top wrap">' +
        '<div class="foot-brand">' +
          '<a class="foot-logo" href="index.html"><span class="logo-mark">L</span><span><b>' + esc(brand) + '</b></span></a>' +
          '<p>' + esc(T('foot.pitch', 'منتجات مختارة بعناية، أسعار واضحة، وطلب في دقيقة. الدفع عند الاستلام والشحن لكل المحافظات.')) + '</p>' +
          '<div class="foot-chips">' +
            '<span>' + esc(T('foot.pay', 'الدفع عند الاستلام')) + '</span>' +
            '<span>' + esc(T('foot.chipShip', 'شحن لكل المحافظات')) + '</span>' +
            '<span>' + esc(T('foot.chipReturn', 'استبدال خلال 14 يوم')) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="foot-col"><h4>' + esc(T('foot.store', 'المتجر')) + '</h4>' +
          '<a href="index.html">' + esc(T('nav.home', 'الرئيسية')) + '</a>' +
          '<a href="products.html">' + esc(T('nav.products', 'المنتجات')) + '</a>' +
          '<a href="cart.html">' + esc(T('nav.cart', 'السلة')) + '</a>' +
          '<a href="wishlist.html">' + esc(T('nav.wish', 'المفضلة')) + '</a>' +
        '</div>' +
        '<div class="foot-col"><h4>' + esc(T('foot.marketers', 'للمسوّقين')) + '</h4>' +
          '<a href="marketer.html">' + esc(T('nav.marketer', 'لوحة المسوّق')) + '</a>' +
          '<a href="affiliate.html">' + esc(T('foot.affiliate', 'برنامج المسوّقين')) + '</a>' +
          '<a href="how.html">' + esc(T('foot.how', 'ازاي أشتغل؟')) + '</a>' +
          '<a href="register.html">' + esc(T('foot.join', 'افتح حساب مسوّق')) + '</a>' +
        '</div>' +
        '<div class="foot-col"><h4>' + esc(T('foot.help', 'المساعدة')) + '</h4>' +
          '<a href="support.html">' + esc(T('foot.support', 'الدعم والمساعدة')) + '</a>' +
          '<a href="returns.html">' + esc(T('foot.returns', 'الاستبدال والاسترجاع')) + '</a>' +
          '<a href="cash.html">' + esc(T('foot.cash', 'استلام الكاش باك')) + '</a>' +
          '<a href="privacy.html">' + esc(T('foot.privacy', 'الخصوصية')) + '</a>' +
        '</div>' +
      '</div>' +
      '<div class="foot-bottom wrap"><span>' + esc(T('foot.rights', '© 2026 لانج-lang — كل الحقوق محفوظة')) + '</span>' +
        '<span>' + esc(T('foot.pay', 'الدفع عند الاستلام')) + ' · ' + esc(T('foot.chipShip', 'شحن لكل المحافظات')) + '</span></div>';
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
