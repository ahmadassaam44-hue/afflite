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
  promo.innerHTML = copy.repeat(16);
  promo.classList.add('mq-track');
  bar.classList.add('mq-bar');
})();
