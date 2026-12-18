/* Shared announcement strip for pages that do not load the storefront controller. */
(function () {
  'use strict';
  var bar = document.querySelector('.topbar') || document.querySelector('.promo-strip');
  if (!bar || bar.querySelector('.mq-track')) return;
  var promo = bar.querySelector('.tb-promo');
  if (!promo) return;
  var links = bar.querySelector('.tb-links');
  if (links && links.parentNode) links.parentNode.removeChild(links);
  var html = promo.innerHTML;
  promo.innerHTML = html + html + html + html;
  var copies = 4;
  while (promo.scrollWidth < (bar.clientWidth || 0) * 2 && copies < 16) {
    promo.innerHTML += html + html; copies += 2;
  }
  promo.classList.add('mq-track');
  bar.classList.add('mq-bar');
})();
