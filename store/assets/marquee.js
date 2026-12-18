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
  /* المحتوى بيتكرر مرتين بس، وكل نسخة بعرض الشاشة على الأقل */
  promo.innerHTML = copy + copy;
  promo.classList.add('mq-track');
  bar.classList.add('mq-bar');
  var w = promo.children[0] ? promo.children[0].getBoundingClientRect().width : 0;
  if (w > 0) promo.style.setProperty('animation-duration', (w / 35) + 's', 'important');
})();
