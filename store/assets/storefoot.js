/* ============================================================================
   storefoot.js — فوتر متجر المسوّق (اللي هو بيكتبه من لوحته)
   الاستخدام: StoreFoot.paint(document.getElementById('shopFoot'), storeObject)
   ========================================================================== */
(function () {
  'use strict';
  var esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  };

  function safeUrl(u) {
    var s = String(u || '').trim();
    if (/^https?:\/\//i.test(s)) return s;
    if (/^[a-z0-9-]+\.html([?#]|$)/i.test(s)) return s;
    if (/^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(s)) return 'https://' + s;
    return '';
  }
  function paint(box, st) {
    if (!box) return;
    st = st || {};
    var f = st.footer || {};
    var name = st.name || 'متجري';
    var text = String(f.text || '').trim();
    var note = String(f.note || '').trim();
    var links = (Array.isArray(f.links) ? f.links : []).filter(function (x) { return x && safeUrl(x.url); });
    var wa = String(f.wa || st.support_wa || st.support_phone || '').replace(/\D/g, '');
    var fb = safeUrl(f.fb), ig = safeUrl(f.ig), tt = safeUrl(f.tt);
    var show = f.on !== false;

    if (!show && !text && !links.length && !wa && !fb && !ig && !tt && !note) {
      box.hidden = false; box.className = 'shop-cfoot';
      box.innerHTML = '<div class="cf-box"><div class="cf-links"><a href="support.html">الدعم والمساعدة</a><a href="returns.html">الاستبدال والاسترجاع</a><a href="terms.html">الشروط والأحكام</a><a href="privacy.html">الخصوصية</a></div></div>';
      return;
    }
    box.hidden = false;

    var social = '';
    if (wa) social += '<a href="https://wa.me/' + (wa.charAt(0) === '0' ? '2' + wa : wa) + '" target="_blank" rel="noopener" aria-label="واتساب" title="واتساب">💬</a>';
    if (fb) social += '<a href="' + esc(fb) + '" target="_blank" rel="noopener" aria-label="فيسبوك" title="فيسبوك">f</a>';
    if (ig) social += '<a href="' + esc(ig) + '" target="_blank" rel="noopener" aria-label="انستجرام" title="انستجرام">◎</a>';
    if (tt) social += '<a href="' + esc(tt) + '" target="_blank" rel="noopener" aria-label="تيكتوك" title="تيكتوك">♪</a>';

    box.className = 'shop-cfoot';
    box.innerHTML = '<div class="cf-box">' +
      '<div class="cf-name"><span>' + esc(String(name).charAt(0) || 'L') + '</span>' + esc(name) + '</div>' +
      (text ? '<p class="cf-text">' + esc(text) + '</p>' : '') +
      (links.length ? '<div class="cf-links">' + links.slice(0, 8).map(function (l) {
                return '<a href="' + esc(safeUrl(l.url)) + '" target="_blank" rel="noopener">' + esc(l.t || l.label || 'لينك') + '</a>';
      }).join('') + '</div>' : '') +
      (social ? '<div class="cf-social">' + social + '</div>' : '') +
      '<div class="cf-links"><a href="support.html">الدعم والمساعدة</a><a href="returns.html">الاستبدال والاسترجاع</a><a href="terms.html">الشروط والأحكام</a><a href="privacy.html">الخصوصية</a></div>' +
      (note ? '<p class="cf-note">' + esc(note) + '</p>' : '') +
      '</div>';
  }

  window.StoreFoot = { paint: paint };
})();
