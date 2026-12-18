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
  var copy = '<span class="mq-copy">' + html + '</span>';
  promo.innerHTML = copy + copy;
  promo.classList.add('mq-track');
  bar.classList.add('mq-bar');
  var copies = 2;
  while (promo.getBoundingClientRect().width / 2 < (bar.clientWidth || 0) && copies < 40) {
    promo.innerHTML += copy + copy; copies += 2;
  }
  var half = promo.getBoundingClientRect().width / 2;
  if (half > 0) promo.style.setProperty('animation-duration', Math.max(6, half / 110) + 's', 'important');
})();
