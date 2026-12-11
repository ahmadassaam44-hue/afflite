/* ============================================================================
   store.js — لوجيك صفحات المتجر (الواجهة + الخدمات + الطلب + لوحة المسوّق)
   ========================================================================== */
(function () {
  'use strict';

  var NAV = [
    { href: 'index.html', label: 'الرئيسية' },
    { href: 'products.html', label: 'المنتجات' },
    { href: 'category.html', label: 'الأقسام' },
    { href: 'order.html', label: 'اطلب منتج' },
    { href: 'marketer.html', label: 'لوحة المسوّق' }
  ];
  var productsCount = null;

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function qs(k) { return new URLSearchParams(location.search).get(k) || ''; }

  /* هوية المنتج في الروابط بشكل مشفّر — مفيش أي اسم متجر بيبان */
  function encId(v) {
    try {
      return btoa(unescape(encodeURIComponent(String(v || ''))))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch (e) { return encodeURIComponent(String(v || '')); }
  }
  function decId(t) {
    if (!t) return '';
    try {
      var s = t.replace(/-/g, '+').replace(/_/g, '/');
      while (s.length % 4) s += '=';
      return decodeURIComponent(escape(atob(s)));
    } catch (e) { return t; }
  }

  /* كود الإحالة: بيتحفظ أول ما حد ييجي من رابط مسوّق، وبيفضل معاه في كل طلب */
  function refCode() {
    var r = qs('ref');
    if (r) { try { localStorage.setItem('ds_ref', r); } catch (e) {} return r; }
    try { return localStorage.getItem('ds_ref') || ''; } catch (e) { return ''; }
  }

  function toast(msg) {
    var t = $('#toast2');
    if (!t) { t = document.createElement('div'); t.id = 'toast2'; t.className = 'toast2'; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  /* ---------------- الهيدر والفوتر ---------------- */
  var chromeDone = false;

  function paintActions() {
    var acts = $('#navActions');
    if (!acts) return;
    var u = window.SB.user();
    acts.innerHTML = u
      ? '<span class="user-chip" title="' + esc(u.email || '') + '">👤 ' +
          esc(((u.user_metadata || {}).full_name) || (u.email || '').split('@')[0] || 'مسوّق') + '</span>' +
        '<a class="btn btn-soft btn-sm" href="marketer.html">لوحتي</a>' +
        '<button class="btn btn-ghost2 btn-sm" id="navLogout" type="button">خروج</button>'
      : '<a class="btn btn-ghost2 btn-sm" href="login.html">دخول</a>' +
        '<a class="btn btn-brand btn-sm" href="login.html#signup">انضم كمسوّق</a>';
    var lo = $('#navLogout');
    if (lo) lo.onclick = function () { window.SB.signOut(); location.href = 'index.html'; };
  }

  function renderChrome() {
    if (chromeDone) { paintActions(); return; }
    chromeDone = true;

    var here = (location.pathname.split('/').pop() || 'index.html');
    var nav = $('#mainNav');
    if (nav) {
      nav.innerHTML = NAV.filter(function (n) { return !n.optional || productsCount > 0; }).map(function (n) {
        var active = n.href === here ? ' active' : '';
        return '<a class="navlink' + active + '" href="' + n.href + '">' + n.label + '</a>';
      }).join('');
    }
    paintActions();

    var foot = $('#siteFoot');
    if (foot) {
      foot.innerHTML =
        '<div class="wrap">' +
          '<div><h4>Daily Store — ديلي ستور</h4>' +
            '<p style="color:#b9c7d0; font-size:.9rem; line-height:1.9; margin:0">' +
            'سوق خدمات رقمية واجتماعية: متابعين، تفاعل، اشتراكات، وحسابات — بأسعار معلنة وتنفيذ بمتابعة.</p></div>' +
          '<div><h4>الموقع</h4>' +
            NAV.map(function (n) { return '<a href="' + n.href + '">' + n.label + '</a>'; }).join('') + '</div>' +
          '<div><h4>للمسوّقين</h4>' +
            '<a href="login.html#signup">حساب مسوّق جديد</a>' +
            '<a href="marketer.html">لوحة المسوّق</a>' +
            '<a href="order.html">تسجيل طلب منتج</a></div>' +
          '<div><h4>الدفع والتوصيل</h4>' +
            '<p style="color:#b9c7d0; font-size:.9rem; line-height:1.9; margin:0">' +
            'دفع عند الاستلام للطلبات المادية، وتحويل/محفظة للخدمات الرقمية. الشحن لكل المحافظات.</p></div>' +
        '</div>' +
        '<div class="copy">© 2026 Daily Store — كل الحقوق محفوظة</div>';
    }

    window.SB.ping().then(function () {
      window.SB.banner();
      document.body.setAttribute('data-mode', window.SB.mode);
      paintActions();
      return window.SB.countProducts();
    }).then(function (n) {
      productsCount = n || 0;
      if (productsCount > 0 && nav && !nav.querySelector('a[href="products.html"]')) {
        nav.innerHTML = NAV.filter(function (m) { return !m.optional || productsCount > 0; }).map(function (m) {
          return '<a class="navlink' + (m.href === here ? ' active' : '') + '" href="' + m.href + '">' + m.label + '</a>';
        }).join('');
      }
    });
  }

  /* ---------------- رقم الخدمات الحقيقي ---------------- */
  function totalServices() {
    return window.SB.plats().then(function (m) {
      var t = 0;
      for (var k in m) t += m[k];
      return t;
    });
  }

  /* ---------------- صفحة الرئيسية ---------------- */
  function sectionHtml(title, rows, moreHref) {
    if (!rows || !rows.length) return '';
    return '<div class="sec-title"><h2>' + esc(title) + '</h2>' +
      (moreHref ? '<a href="' + moreHref + '">شوف الكل ‹</a>' : '') + '</div>' +
      '<div class="grid">' + rows.map(productCard).join('') + '</div>';
  }

  /* لو الصفحة اتكاشت عند الزائر بنسخة أقدم، بنصنع الأقسام مكانها تلقائيًا */
  function ensureBox(id, afterSelector) {
    var el = document.getElementById(id);
    if (el) return el;
    el = document.createElement('div');
    el.id = id;
    if (id === 'homeCats') el.className = 'cat-grid';
    var stepsTitle = null;
    var titles = document.querySelectorAll('.sec-title h2');
    for (var i = 0; i < titles.length; i++) {
      if (/الطلب بيمشي/.test(titles[i].textContent)) { stepsTitle = titles[i].closest('.sec-title'); break; }
    }
    var ref = stepsTitle || document.querySelector('.steps3') || document.querySelector('main');
    if (ref && ref.parentNode) ref.parentNode.insertBefore(el, ref);
    else document.body.appendChild(el);
    return el;
  }

  function pageHome() {
    var box = ensureBox('homeSections');
    var catsBox = ensureBox('homeCats');
    box.innerHTML = '<div class="empty">بنحمّل المنتجات…</div>';

    window.SB.allProducts().then(function (all) {
      if ($('#heroCount')) $('#heroCount').textContent = (all.length || 159).toLocaleString('ar-EG');
      if (!all.length) { box.innerHTML = '<div class="empty">مفيش منتجات متاحة حاليًا.</div>'; return; }

      var byNew = all.slice().sort(function (a, b) {
        return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
      });
      var bySold = all.slice().sort(function (a, b) {
        return (Number(a.rank) || 9999) - (Number(b.rank) || 9999);
      });
      var byBest = all.slice().sort(function (a, b) {
        var sa = Number(a.stock) || 0, sb = Number(b.stock) || 0;
        if (sb !== sa) return sb - sa;
        return (Number(a.price) || 0) - (Number(b.price) || 0);
      });
      var byViews = all.slice().sort(function (a, b) {
        var ka = String(a.key || ''), kb = String(b.key || '');
        var ha = 0, hb = 0, i;
        for (i = 0; i < ka.length; i++) ha = (ha * 31 + ka.charCodeAt(i)) % 100003;
        for (i = 0; i < kb.length; i++) hb = (hb * 31 + kb.charCodeAt(i)) % 100003;
        return hb - ha;
      });

      function take(list, n, seen) {
        var out = [];
        for (var i = 0; i < list.length && out.length < n; i++) {
          if (seen.indexOf(list[i].key) >= 0) continue;
          seen.push(list[i].key); out.push(list[i]);
        }
        return out;
      }
      var seen = [];
      var sNew = take(byNew, 8, seen);
      var sSold = take(bySold, 8, seen);
      var sBest = take(byBest, 8, seen);
      var sViews = take(byViews, 8, seen);

      box.innerHTML =
        sectionHtml('أحدث المنتجات', sNew, 'products.html') +
        sectionHtml('الأكثر مبيعاً', sSold, 'products.html') +
        sectionHtml('أفضل المنتجات', sBest, 'products.html') +
        sectionHtml('الأكثر مشاهدة', sViews, 'products.html');

      if (catsBox) {
        var counts = {};
        all.forEach(function (p) { var c = catOf(p); counts[c.key] = (counts[c.key] || 0) + 1; });
        var order = CATS.filter(function (c) { return counts[c.key]; })
          .concat(counts.other ? [CAT_OTHER] : []);
        catsBox.innerHTML = order.map(function (c) {
          return '<a class="cat-tile" href="category.html?c=' + encodeURIComponent(c.key) + '">' +
            '<b>' + esc(c.label) + '</b><span>' + (counts[c.key] || 0).toLocaleString('ar-EG') + ' منتج</span></a>';
        }).join('');
      }
    }).catch(function (e) {
      box.innerHTML = '<div class="empty">تعذّر تحميل المنتجات: ' + esc(e.message) + '</div>';
    });
  }

  function pageServices() {
    var per = 24, offset = 0, total = 0, loading = false;
    var state = { q: qs('q'), plat: qs('plat') };

    var sel = $('#platSel');
    window.SB.plats().then(function (m) {
      var list = Object.keys(m).sort(function (a, b) { return m[b] - m[a]; });
      if (sel) {
        sel.innerHTML = '<option value="">كل المنصات</option>' + list.map(function (p) {
          return '<option value="' + esc(p) + '"' + (p === state.plat ? ' selected' : '') + '>' +
            esc(p) + ' (' + m[p].toLocaleString('ar-EG') + ')</option>';
        }).join('');
      }
      var chips = $('#platChips');
      if (chips) {
        chips.innerHTML = ['<button class="chip' + (state.plat ? '' : ' active') + '" data-plat="">الكل</button>']
          .concat(list.slice(0, 10).map(function (p) {
            return '<button class="chip' + (p === state.plat ? ' active' : '') + '" data-plat="' + esc(p) + '">' + esc(p) + '</button>';
          })).join('');
        chips.onclick = function (e) {
          var b = e.target.closest('[data-plat]');
          if (!b) return;
          state.plat = b.getAttribute('data-plat');
          $$('.chip', chips).forEach(function (c) { c.classList.toggle('active', c === b); });
          if (sel) sel.value = state.plat;
          reload();
        };
      }
    });

    if ($('#qInput') && state.q) $('#qInput').value = state.q;
    if (sel) sel.onchange = function () { state.plat = sel.value; reload(); };

    var searchForm = $('#svcSearch');
    if (searchForm) searchForm.onsubmit = function (e) {
      e.preventDefault();
      state.q = ($('#qInput').value || '').trim();
      reload();
    };
    var clearBtn = $('#qClear');
    if (clearBtn) clearBtn.onclick = function () {
      $('#qInput').value = ''; state.q = ''; reload();
    };

    function reload() {
      offset = 0;
      $('#svcGrid').innerHTML = skeleton(6);
      load(true);
    }

    function load(reset) {
      if (loading) return;
      loading = true;
      window.SB.listServices({ q: state.q, plat: state.plat, limit: per, offset: offset })
        .then(function (r) {
          total = r.total;
          var grid = $('#svcGrid');
          if (reset) grid.innerHTML = '';
          grid.insertAdjacentHTML('beforeend', r.rows.map(card).join(''));
          offset += r.rows.length;
          var cl = $('#countLine');
          if (cl) {
            cl.textContent = total
              ? 'بنعرض ' + Math.min(offset, total).toLocaleString('ar-EG') + ' من ' +
                total.toLocaleString('ar-EG') + ' خدمة' + (state.plat ? ' في «' + state.plat + '»' : '')
              : 'مفيش نتائج مطابقة';
          }
          var more = $('#moreBtn');
          if (more) more.style.display = offset >= total || !r.rows.length ? 'none' : 'inline-flex';
          if (reset && !r.rows.length) grid.innerHTML = '<div class="empty">مفيش خدمات مطابقة للبحث ده. جرّب كلمة أعم.</div>';
        })
        .catch(function (e) {
          $('#svcGrid').innerHTML = '<div class="empty">تعذّر تحميل الخدمات: ' + esc(e.message) + '</div>';
        })
        .then(function () { loading = false; });
    }

    var more = $('#moreBtn');
    if (more) more.onclick = function () { load(false); };
    load(true);
  }

  function skeleton(n) {
    var s = '';
    for (var i = 0; i < n; i++) {
      s += '<article class="svc-card" style="opacity:.55"><div class="svc-top">' +
        '<span class="svc-plat">…</span></div><h3>جاري تحميل الخدمة…</h3>' +
        '<div class="svc-foot"><span class="svc-price">—</span><span class="btn btn-soft btn-sm">انتظر</span></div></article>';
    }
    return s;
  }

  /* ---------------- صفحة المنتجات ---------------- */
  /* ---------- كاتيجوريهات موحّدة (من غير أي اسم متجر) ---------- */
  var CATS = [
    { key: 'home',   label: 'المنزل والمطبخ',      m: ['housewares', 'home', 'المنزل', 'مطبخ', 'kitchen', 'أدوات منزلية'] },
    { key: 'elec',   label: 'إلكترونيات',          m: ['electron', 'إلكترون', 'الكترون', 'تكنولوجيا'] },
    { key: 'beauty', label: 'الصحة والجمال',       m: ['beauty', 'health', 'العناية', 'تجميل', 'صحة'] },
    { key: 'kids',   label: 'مستلزمات الأطفال',    m: ['nursing', 'baby', 'أطفال', 'اطفال', 'رضاعة'] },
    { key: 'fun',    label: 'ألعاب وترفيه',        m: ['entertainment', 'games', 'لعبة', 'ألعاب', 'ترفيه'] },
    { key: 'sport',  label: 'رياضة',               m: ['sport', 'رياض'] },
    { key: 'car',    label: 'مستلزمات السيارات',   m: ['car', 'سيار'] },
    { key: 'acc',    label: 'إكسسوارات وشنط',      m: ['accessor', 'إكسسوار', 'bag', 'شنط', 'حقيب'] },
    { key: 'gift',   label: 'هدايا',               m: ['gift', 'هدايا'] }
  ];
  var CAT_OTHER = { key: 'other', label: 'منتجات متنوعة' };

  function catOf(p) {
    var raw = String((p && p.category) || '').toLowerCase();
    if (!raw) return CAT_OTHER;
    for (var i = 0; i < CATS.length; i++) {
      for (var j = 0; j < CATS[i].m.length; j++) {
        if (raw.indexOf(String(CATS[i].m[j]).toLowerCase()) >= 0) return CATS[i];
      }
    }
    return CAT_OTHER;
  }

  function productCard(p) {
    var href = 'product.html?p=' + encId(p.key);
    var orderHref = 'order.html?prod=' + encId(p.key) +
      '&name=' + encodeURIComponent(p.name) + '&price=' + encodeURIComponent(p.price);
    var img = p.image_url
      ? '<img src="' + esc(p.image_url) + '" alt="' + esc(p.name) + '" loading="lazy" />'
      : '<span class="p-ph">🛍️</span>';
    var stock = Number(p.stock) || 0;
    return '<article class="card">' +
      '<a class="card-img" href="' + href + '" aria-label="' + esc(p.name) + '">' + img +
        (stock <= 0 ? '<span class="badge-off" style="background:#6b7280">نفدت</span>' : '') + '</a>' +
      '<div class="card-body">' +
        '<h3 class="card-name"><a href="' + href + '">' + esc(p.name) + '</a></h3>' +
        '<div class="stock ' + (stock > 0 ? 'ok' : 'out') + '">' +
          (stock > 0 ? 'متاح ' + stock.toLocaleString('ar-EG') + ' قطعة' : 'نفدت الكمية') + '</div>' +
        '<div class="price-row"><span class="price">' + window.SB.money(p.price) + '</span></div>' +
        '<div class="card-actions">' +
          '<a class="btn-add" href="' + orderHref + '">اطلب الآن</a>' +
          '<a class="btn-view" href="' + href + '">التفاصيل</a>' +
        '</div>' +
      '</div></article>';
  }

  /* ---------------- صفحة المنتج (شكل أمازون) ---------------- */
  function pageProduct() {
    var box = $('#productDetail');
    var uid = decId(qs('p') || '') || qs('id') || qs('uid');
    if (!box) return;
    if (!uid) { box.innerHTML = '<div class="empty">اختار منتج من <a href="products.html">المنتجات</a>.</div>'; return; }
    box.innerHTML = '<div class="empty">بنحمّل المنتج…</div>';

    window.SB.getProduct(uid).then(function (p) {
      if (!p) { box.innerHTML = '<div class="empty">المنتج مش موجود — يمكن اتشال. <a href="products.html">شوف المنتجات</a></div>'; return; }
      document.title = p.name + ' | Daily Store';
      var imgs = (p.images && p.images.length ? p.images : [p.image_url]).filter(Boolean);
      var main = imgs[0] || '';
      var thumbs = imgs.length > 1
        ? '<div class="thumbs">' + imgs.slice(0, 8).map(function (g, i) {
            return '<img src="' + esc(g) + '" data-full="' + esc(g) + '"' + (i === 0 ? ' class="sel"' : '') +
              ' alt="' + esc(p.name) + '" loading="lazy" />';
          }).join('') + '</div>'
        : '<div class="thumbs"><img src="' + esc(main) + '" class="sel" alt="" /></div>';
      var orderHref = 'order.html?prod=' + encId(p.key) +
        '&name=' + encodeURIComponent(p.name) + '&price=' + encodeURIComponent(p.price);
      var stock = Number(p.stock) || 0;
      var specs = [
        ['كود المنتج', p.ext_id || p.key || '—'],
        ['القسم', p.category || '—'],
        ['المخزون', stock > 0 ? stock.toLocaleString('ar-EG') + ' قطعة' : 'نفدت الكمية'],
        ['الدفع', 'عند الاستلام'],
        ['التوصيل', 'لكل المحافظات'],
        ['آخر تحديث', (p.updated_at || '').slice(0, 10) || '—']
      ].map(function (r) { return '<li><b>' + esc(r[0]) + '</b><span>' + esc(String(r[1])) + '</span></li>'; }).join('');

      box.innerHTML =
        '<div class="backbar" style="margin-bottom:.6rem">' +
          '<a class="btn btn-soft btn-sm" href="products.html">‹ كل المنتجات</a>' +
        '</div>' +
        '<div class="prod-layout">' +
          '<div class="pd-gallery">' +
            '<div class="prod-main-wrap"><img class="prod-main-img" id="pdMain" src="' + esc(main) + '" alt="' + esc(p.name) + '" /></div>' + thumbs +
          '</div>' +
          '<div class="pd-info">' +
            '<h1 class="pd-title">' + esc(p.name) + '</h1>' +
            '<div class="pd-rating"><span class="stars">★★★★★</span><span>' +
              (stock > 0 ? 'متوفر في المخزن · اطلب دلوقتي' : 'المنتج خلص من المخزن') + '</span></div>' +
            (p.description ? '<p class="pd-desc">' + esc(p.description) + '</p>' : '') +
            '<div class="buy-box">' +
              '<div class="pd-price">' + window.SB.money(p.price) + '</div>' +
              (p.price_text ? '<div class="hint">السعر المسجّل عند المتجر: ' + esc(p.price_text) + '</div>' : '') +
              '<div class="pd-meta" style="margin:.4rem 0">✅ دفع عند الاستلام · 🚚 شحن لكل المحافظات · 🔄 استبدال لو المنتج وصلك بايظ</div>' +
              '<div class="pd-qty">الكمية: <span class="qty-stepper">' +
                '<button type="button" id="pdMinus" aria-label="تقليل">−</button>' +
                '<span id="pdQtyVal">1</span>' +
                '<button type="button" id="pdPlus" aria-label="زيادة">+</button></span></div>' +
              '<div class="pd-actions">' +
                '<a class="btn-add" id="pdOrder" href="' + orderHref + '">' + (stock > 0 ? 'اطلب الآن' : 'نفدت الكمية') + '</a>' +
                '<a class="btn btn-soft" href="products.html">كل المنتجات</a>' +
              '</div>' +
              '<div class="stock ' + (stock > 0 ? 'ok' : 'out') + '" style="margin-top:.5rem">' +
                (stock > 0 ? 'المتاح: ' + stock.toLocaleString('ar-EG') + ' قطعة' : 'نفدت الكمية') + '</div>' +
            '</div>' +
            '<h3 style="margin:1rem 0 .4rem; font-weight:900">المواصفات</h3>' +
            '<ul class="spec-list">' + specs + '</ul>' +
          '</div>' +
        '</div>' +
        '<div class="sec-title"><h2>منتجات مشابهة</h2><a href="products.html">كل المنتجات ‹</a></div>' +
        '<div class="grid" id="relGrid"><div class="empty">بنحمّل منتجات مشابهة…</div></div>';

      // معرض الصور
      $$('#productDetail .thumbs img').forEach(function (im) {
        im.onclick = function () {
          $$('#productDetail .thumbs img').forEach(function (x) { x.classList.remove('sel'); });
          im.classList.add('sel');
          var full = im.getAttribute('data-full') || im.src;
          if ($('#pdMain')) $('#pdMain').src = full;
        };
      });
      // الكمية
      var qty = 1;
      function setQty(n) { qty = Math.max(1, Math.min(stock || 1, n)); if ($('#pdQtyVal')) $('#pdQtyVal').textContent = qty; upd(); }
      function upd() {
        var a = $('#pdOrder'); if (a) a.href = orderHref + '&qty=' + qty;
        if ($('#pdQtyVal')) $('#pdQtyVal').textContent = qty;
      }
      if ($('#pdMinus')) $('#pdMinus').onclick = function () { setQty(qty - 1); };
      if ($('#pdPlus')) $('#pdPlus').onclick = function () { setQty(qty + 1); };
      if (stock <= 0 && $('#pdOrder')) { $('#pdOrder').removeAttribute('href'); }

      window.SB.listProducts({ limit: 12 }).then(function (r) {
        var g = $('#relGrid');
        if (!g) return;
        var rows = (r.rows || []).filter(function (x) { return x.key !== p.key; }).slice(0, 8);
        g.innerHTML = rows.length ? rows.map(productCard).join('')
          : '<div class="empty" style="grid-column:1/-1">مفيش منتجات مشابهة حاليًا.</div>';
      });
    }).catch(function (e) {
      box.innerHTML = '<div class="empty">تعذّر تحميل المنتج: ' + esc(e.message) + '</div>';
    });
  }

  /* ---------------- صفحة الأقسام ---------------- */
  function pageCategory() {
    var key = qs('c') || '';
    var grid = $('#catGrid');
    var tiles = $('#allCats');
    var chips = $('#catChips');
    if (!grid) return;

    window.SB.allProducts().then(function (all) {
      var counts = {};
      all.forEach(function (p) { var c = catOf(p); counts[c.key] = (counts[c.key] || 0) + 1; });
      var list = CATS.filter(function (c) { return counts[c.key]; }).concat(counts.other ? [CAT_OTHER] : []);

      /* شريط أقسام في كل الصفحات */
      if (chips) {
        chips.innerHTML = ['<a class="chip' + (key ? '' : ' active') + '" href="category.html">كل الأقسام</a>']
          .concat(list.map(function (c) {
            return '<a class="chip' + (key === c.key ? ' active' : '') + '" href="category.html?c=' +
              encodeURIComponent(c.key) + '">' + esc(c.label) + ' (' + counts[c.key].toLocaleString('ar-EG') + ')</a>';
          })).join('');
      }

      var current = null;
      list.forEach(function (c) { if (c.key === key) current = c; });

      if (!current) {
        /* صفحة كل الأقسام */
        if (tiles) {
          tiles.innerHTML = list.map(function (c) {
            return '<a class="cat-tile" href="category.html?c=' + encodeURIComponent(c.key) + '">' +
              '<b>' + esc(c.label) + '</b><span>' + counts[c.key].toLocaleString('ar-EG') + ' منتج</span></a>';
          }).join('');
        }
        var all2 = all.slice(0, 12);
        grid.innerHTML = all2.map(productCard).join('');
        if ($('#catCount')) $('#catCount').textContent = 'بنعرض 12 من ' + all.length.toLocaleString('ar-EG') + ' منتج — أو اختار قسم من فوق';
        return;
      }

      /* صفحة قسم واحد */
      if (tiles) tiles.innerHTML = '';
      var rows = all.filter(function (p) { return catOf(p).key === current.key; });
      if ($('#catTitle')) $('#catTitle').textContent = current.label;
      if ($('#catSub')) $('#catSub').textContent = 'كل منتجات قسم ' + current.label + ' — ' +
        rows.length.toLocaleString('ar-EG') + ' منتج.';
      document.title = current.label + ' | Daily Store';
      if ($('#catCount')) $('#catCount').textContent = rows.length
        ? 'بنعرض ' + rows.length.toLocaleString('ar-EG') + ' منتج' : '';
      grid.innerHTML = rows.length ? rows.map(productCard).join('')
        : '<div class="empty" style="grid-column:1/-1">مفيش منتجات في القسم ده حاليًا.</div>';
    }).catch(function (e) {
      grid.innerHTML = '<div class="empty" style="grid-column:1/-1">تعذّر تحميل الأقسام: ' + esc(e.message) + '</div>';
    });
  }

  function pageProducts() {
    var state = { q: qs('q'), cat: qs('cat') };
    var form = $('#prodSearch');
    var grid = $('#prodGrid');

    if (form) form.onsubmit = function (e) {
      e.preventDefault();
      state.q = ($('#qInput').value || '').trim();
      paint();
    };
    if ($('#qInput') && state.q) $('#qInput').value = state.q;

    window.SB.allProducts().then(function (all) { window.__all = all; paint(); })
      .catch(function (e) {
        grid.innerHTML = '<div class="empty" style="grid-column:1/-1">تعذّر تحميل المنتجات: ' + esc(e.message) + '</div>';
      });

    function paint() {
      var all = window.__all || [];
      var rows = all.filter(function (p) {
        if (state.cat && catOf(p).key !== state.cat) return false;
        if (state.q && String(p.name || '').toLowerCase().indexOf(state.q.toLowerCase()) < 0) return false;
        return true;
      });
      var cl = $('#countLine');
      if (cl) cl.textContent = rows.length ? 'بنعرض ' + rows.length.toLocaleString('ar-EG') + ' منتج' : '';
      grid.innerHTML = rows.length ? rows.map(productCard).join('')
        : '<div class="empty" style="grid-column:1/-1">مفيش منتجات مطابقة.</div>';
      var chips = $('#catChips');
      if (chips) {
        var counts = {};
        all.forEach(function (p) { var c = catOf(p); counts[c.key] = (counts[c.key] || 0) + 1; });
        var list = [{ key: '', label: 'كل المنتجات' }].concat(
          CATS.filter(function (c) { return counts[c.key]; }).concat(counts.other ? [CAT_OTHER] : [])
        );
        chips.innerHTML = list.map(function (c) {
          return '<a class="chip' + ((state.cat || '') === c.key ? ' active' : '') +
            '" href="products.html' + (c.key ? '?cat=' + encodeURIComponent(c.key) : '') + '">' + esc(c.label) + '</a>';
        }).join('');
      }
    }
  }

  /* ---------------- صفحة الطلب ---------------- */
  var GOVS = ['القاهرة', 'الجيزة', 'الإسكندرية', 'القليوبية', 'الدقهلية', 'الشرقية', 'المنوفية',
    'الغربية', 'البحيرة', 'كفر الشيخ', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس', 'شمال سيناء',
    'جنوب سيناء', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان',
    'البحر الأحمر', 'الوادي الجديد', 'مطروح'];

  function pageOrder() {
    var name = qs('name'), price = Number(qs('price')) || 0, key = decId(qs('prod') || '') || qs('svc') || '';
    if ($('#oService')) $('#oService').value = name;
    if ($('#oSvcKey')) $('#oSvcKey').value = key;

    /* صورة واسم المنتج بس — من غير أي تفاصيل زيادة */
    if (key) {
      window.SB.getProduct(key).then(function (p) {
        if (!p) return;
        name = p.name; price = Number(p.price) || price;
        if ($('#oService')) $('#oService').value = p.name;
        var box = $('#oProdBox');
        if (box) {
          var img = $('#oProdImg');
          if (img) { img.src = (p.images && p.images[0]) || p.image_url || ''; img.alt = p.name; }
          if ($('#oProdName')) $('#oProdName').textContent = p.name;
          if ($('#oProdPrice')) $('#oProdPrice').textContent = window.SB.money(p.price) + ' للقطعة';
          box.hidden = false;
        }
        if ($('#oSummary')) {
          $('#oSummary').innerHTML = 'السعر: <b>' + window.SB.money(p.price) + '</b> — الشحن بيتحدد حسب المحافظة قبل التأكيد.';
        }
      }).catch(function () {});
    }
    var govSel = $('#oGov');
    if (govSel) {
      govSel.innerHTML = '<option value="">اختار المحافظة</option>' + GOVS.map(function (g) {
        return '<option>' + g + '</option>';
      }).join('');
    }
    var sumBox = $('#oSummary');
    if (sumBox) {
      var qty = Number(($('#oQty') || {}).value) || 1;
      sumBox.innerHTML = price
        ? 'سعر المنتج: <b>' + window.SB.money(price) + '</b> — الإجمالي التقريبي: <b>' + window.SB.money(price * qty) + '</b>' +
          '<br><small style="font-weight:600">السعر النهائي يتأكد معاك على التليفون قبل الشحن.</small>'
        : '<small style="font-weight:600">اختار المنتج من <a href="products.html">المنتجات</a> والسعر هيظهر هنا تلقائيًا.</small>';
    }
    var qtyEl = $('#oQty');
    if (qtyEl) qtyEl.oninput = function () {
      if (!sumBox) return;
      var q = Number(qtyEl.value) || 1;
      if (price) sumBox.innerHTML = 'سعر المنتج: <b>' + window.SB.money(price) + '</b> — الإجمالي التقريبي: <b>' +
        window.SB.money(price * q) + '</b>';
    };

    var form = $('#orderForm');
    if (!form) return;
    form.onsubmit = function (e) {
      e.preventDefault();
      var err = $('#oErr');
      err.textContent = '';
      var data = {
        name: ($('#oName').value || '').trim(),
        phone: ($('#oPhone').value || '').trim().replace(/\s|-/g, ''),
        gov: $('#oGov').value,
        address: ($('#oAddress').value || '').trim(),
        note: ($('#oNote').value || '').trim(),
        service: ($('#oService').value || '').trim(),
        qty: Number($('#oQty').value) || 1,
        price: price
      };
      if (data.name.length < 3) return (err.textContent = 'اكتب اسمك بالكامل');
      if (!/^01[0-9]{9}$/.test(data.phone)) return (err.textContent = 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01');
      if (!data.gov) return (err.textContent = 'اختار المحافظة');
      if (!data.service) return (err.textContent = 'اكتب اسم المنتج أو اختاره من صفحة المنتجات');

      var btn = $('#oSubmit');
      btn.disabled = true; btn.textContent = 'بنحفظ الطلب…';
      var code = window.SB.uid().toUpperCase();
      window.SB.createOrder({
        key: key || '',
        plat: '',
        name: data.service,
        qty: data.qty,
        price: data.price,
        total: data.price * data.qty,
        customer_name: data.name,
        phone: data.phone,
        gov: data.gov,
        address: data.address + (data.note ? ' — ملاحظات: ' + data.note : ''),
        ref: refCode()
      }).then(function (res) {
        form.hidden = true;
        var box = $('#oDone');
        box.hidden = false;
        box.className = 'ok-box';
        var shown = res.row.order_no ? ('DS-' + res.row.order_no) : (res.row.code || code);
        box.innerHTML = '<b>تم تسجيل طلبك ✅</b><br>رقم الطلب: <span class="code-pill">' + esc(shown) + '</span><br>' +
          'هنتواصل معاك على <b>' + esc(data.phone) + '</b> خلال 24 ساعة لتأكيد الخدمة والسعر النهائي.<br>' +
          '<small style="font-weight:600">خلي رقم الطلب معاك للمتابعة.</small><br><br>' +
          '<a class="btn btn-soft btn-sm" href="products.html">اطلب منتج تاني</a> ' +
          '<a class="btn btn-brand btn-sm" href="index.html">الرئيسية</a>';
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }).catch(function (e2) {
        btn.disabled = false; btn.textContent = 'تأكيد الطلب';
        err.textContent = 'مقدرناش نحفظ الطلب: ' + e2.message + ' — جرّب تاني أو كلّمنا على واتساب.';
      });
    };
  }

  /* ---------------- لوحة المسوّق ---------------- */
  var STATUS_TAG = {
    'جديد': 'warn', 'مؤكد': '', 'تم الشحن': '', 'تم التسليم': 'ok', 'ملغي': 'bad', 'مرتجع': 'bad',
    new: 'warn', confirmed: '', shipped: '', delivered: 'ok', cancelled: 'bad'
  };

  function pageMarketer() {
    var u = window.SB.user();
    if (!u) { location.href = 'login.html?next=marketer.html'; return; }

    var nm = ((u.user_metadata || {}).full_name) || (u.email || '').split('@')[0];
    if ($('#mkName')) $('#mkName').textContent = nm;
    if ($('#mkMail')) $('#mkMail').textContent = u.email || 'وضع المعاينة';

    var base = (location.origin && location.origin !== 'null' ? location.origin : '') +
      location.pathname.replace(/[^/]*$/, 'index.html');
    if ($('#refLink')) $('#refLink').value = '…';

    /* كود الإحالة الحقيقي من جدول marketers القديم */
    window.SB.myProfile().then(function (prof) {
      if (prof && prof.name && $('#mkName')) $('#mkName').textContent = prof.name;
      var code = prof && prof.ref_code;
      if ($('#refLink')) {
        $('#refLink').value = code ? base + '?ref=' + encodeURIComponent(code) : '';
        $('#refLink').placeholder = code ? '' : 'مفيش كود إحالة على حسابك — كلّم الدعم';
      }
      if (prof && prof.status && $('#mkStatus')) {
        $('#mkStatus').textContent = prof.status === 'approved' ? 'حسابك معتمد' :
          prof.status === 'pending' ? 'حسابك قيد المراجعة' : 'حسابك موقوف — كلّم الدعم';
      }
    });

    var tabs = $$('#dashTabs .tab');
    tabs.forEach(function (t) {
      t.onclick = function () {
        tabs.forEach(function (x) { x.classList.remove('active'); });
        t.classList.add('active');
        $$('.tabpane').forEach(function (p) { p.classList.remove('active'); });
        var pane = $('#dtab-' + t.getAttribute('data-dtab'));
        if (pane) pane.classList.add('active');
      };
    });

    var copy = $('#refCopy');
    if (copy) copy.onclick = function () {
      var inp = $('#refLink');
      if (!inp.value) { toast('مفيش كود إحالة على حسابك'); return; }
      inp.select();
      try {
        navigator.clipboard.writeText(inp.value).then(function () { toast('اتنسخ رابط الإحالة'); });
      } catch (e) { document.execCommand('copy'); toast('اتنسخ رابط الإحالة'); }
    };

    window.SB.myStats().then(function (s) {
      s = s || {};
      var kp = [
        ['طلباتي', (s.orders_count || 0).toLocaleString('ar-EG'), 'accent'],
        ['قيمة الطلبات', window.SB.money(s.orders_total || 0), ''],
        ['اتسلّم', (s.delivered_count || 0).toLocaleString('ar-EG'), 'ok'],
        ['عمولة مؤكدة', window.SB.money(s.earned || 0), 'gold'],
        ['عمولة معلّقة', window.SB.money(s.pending || 0), ''],
        ['زيارات اللينك', (s.clicks || 0).toLocaleString('ar-EG'), '']
      ];
      var box = $('#mkKpis');
      if (box) box.innerHTML = kp.map(function (k) {
        return '<div class="kpi ' + k[2] + '"><b>' + k[1] + '</b><small>' + k[0] + '</small></div>';
      }).join('');
    });

    window.SB.myOrders().then(function (rows) {
      var tb = $('#mkOrders');
      if (!tb) return;
      if (!rows.length) {
        tb.innerHTML = '<tr><td colspan="6"><div class="empty">مفيش طلبات لسه — انسخ رابط الإحالة وابدأ تشاركه.</div></td></tr>';
        return;
      }
      tb.innerHTML = rows.map(function (o) {
        var item = (o.items && o.items[0] && o.items[0].name) || '—';
        var d = o.created_at ? new Date(o.created_at) : null;
        var date = d ? d.toLocaleDateString('ar-EG') + ' ' + d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : '—';
        return '<tr><td>' + esc(o.code || '—') + '</td><td>' + esc(o.customer_name || '—') + '</td>' +
          '<td title="' + esc(item) + '">' + esc(item.length > 34 ? item.slice(0, 34) + '…' : item) + '</td>' +
          '<td>' + window.SB.money(o.total) + '</td>' +
          '<td><span class="tag ' + (STATUS_TAG[o.status] || '') + '">' + esc(o.status || '—') + '</span></td>' +
          '<td>' + date + '</td></tr>';
      }).join('');
    });

    window.SB.myCommissions().then(function (rows) {
      var tb = $('#mkComms');
      if (!tb) return;
      tb.innerHTML = rows.length
        ? rows.map(function (c) {
            return '<tr><td>' + esc(c.order_id || '—') + '</td><td>' + window.SB.money(c.amount) + '</td>' +
              '<td><span class="tag ' + (c.status === 'paid' ? 'ok' : c.status === 'confirmed' ? '' : c.status === 'cancelled' ? 'bad' : 'warn') + '">' +
              esc(c.status_ar || c.status) + '</span></td></tr>';
          }).join('')
        : '<tr><td colspan="3"><div class="empty">العمولات بتظهر هنا بعد اعتماد أول طلب مسلّم.</div></td></tr>';
    });

    window.SB.myNotifs().then(function (rows) {
      var box = $('#mkNotifs');
      if (!box) return;
      box.innerHTML = rows.length
        ? rows.map(function (n) {
            return '<div class="notif-item"><b>' + esc(n.title) + '</b><div class="hint">' + esc(n.body || '') + '</div></div>';
          }).join('')
        : '<div class="empty">الإشعارات هتتفعّل لما نضيف جدولها على السكيما (مش موجود في القديمة).</div>';
    });

    var lo = $('#mkLogout');
    if (lo) lo.onclick = function () { window.SB.signOut(); location.href = 'index.html'; };
  }

  /* ---------------- دخول ---------------- */
  function pageLogin() {
    var f = $('#formIn');
    if (!f) return;
    var next = qs('next') || 'marketer.html';
    var tg = $('#pwdToggle');
    if (tg) tg.onclick = function () {
      var i = $('#inPass');
      i.type = i.type === 'password' ? 'text' : 'password';
      tg.textContent = i.type === 'password' ? '👁 إظهار' : '🙈 إخفاء';
    };
    f.onsubmit = function (e) {
      e.preventDefault();
      var err = $('#inErr'); err.textContent = '';
      var btn = $('#inBtn'); btn.disabled = true; btn.textContent = 'بندخل…';
      window.SB.signIn($('#inMail').value.trim(), $('#inPass').value)
        .then(function () { location.href = next; })
        .catch(function (x) { btn.disabled = false; btn.textContent = 'دخول'; err.textContent = x.message; });
    };
  }

  /* نسيت كلمة السر — خطوة 1: بعت الكود */
  function pageForgot() {
    var f = $('#formForgot');
    if (!f) return;
    f.onsubmit = function (e) {
      e.preventDefault();
      var err = $('#fgErr'); err.textContent = '';
      var mail = $('#fgMail').value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return (err.textContent = 'اكتب إيميل صحيح');
      var btn = $('#fgBtn'); btn.disabled = true; btn.textContent = 'بنبعت…';
      window.SB.resetPassword(mail).then(function () {
        f.hidden = true;
        var d = $('#fgDone');
        d.hidden = false;
        d.className = 'ok-box';
        d.innerHTML = 'بعتنالك كود من 6 أرقام على <b dir="ltr">' + esc(mail) + '</b><br>' +
          'بص في البريد (وشوف الـSpam). <a href="reset.html?e=' + encodeURIComponent(encId(mail)) + '">اكتب الكود هنا ›</a>';
      }).catch(function (x) {
        btn.disabled = false; btn.textContent = 'ابعت الكود'; err.textContent = x.message;
      });
    };
  }

  /* نسيت كلمة السر — خطوة 2: الكود + كلمة السر الجديدة */
  function pageReset() {
    var f = $('#formReset');
    if (!f) return;
    var mail = decId(qs('e') || '');
    if (!mail) {
      $('#rsWho').innerHTML = 'مفيش طلب استعادة — <a href="forgot.html">اطلب كود جديد</a>.';
      f.hidden = true;
      return;
    }
    $('#rsWho').innerHTML = 'بعتنالك كود على <b dir="ltr">' + esc(mail) + '</b> — اكتبه واختار كلمة السر الجديدة (الكود صالح ساعة).';
    f.onsubmit = function (e) {
      e.preventDefault();
      var err = $('#rsErr'); err.textContent = '';
      var code = ($('#rsCode').value || '').replace(/\D/g, '');
      var p1 = $('#rsPass').value, p2 = $('#rsPass2').value;
      if (code.length !== 6) return (err.textContent = 'اكتب الكود المكوّن من 6 أرقام');
      if (p1.length < 6) return (err.textContent = 'كلمة السر 6 حروف على الأقل');
      if (p1 !== p2) return (err.textContent = 'الكلمتين مش متطابقتين');
      var btn = $('#rsBtn'); btn.disabled = true; btn.textContent = 'بنحفظ…';
      window.SB.verifyRecovery(mail, code)
        .then(function () { return window.SB.updatePassword(p1); })
        .then(function () {
          f.hidden = true;
          var d = $('#rsDone');
          d.hidden = false; d.className = 'ok-box';
          d.innerHTML = 'تم تغيير كلمة السر ✅<br><a href="login.html">ادخل بكلمة السر الجديدة ›</a>';
        })
        .catch(function (x) {
          btn.disabled = false; btn.textContent = 'احفظ كلمة السر'; err.textContent = x.message;
        });
    };
  }

  function pageRegister() {
    var f = $('#regForm');
    if (!f) return;
    var err = $('#regErr');
    f.onsubmit = function (e) {
      e.preventDefault();
      err.textContent = '';
      var nm = $('#regName').value.trim(), mail = $('#regMail').value.trim(),
          ph = $('#regPhone').value.trim().replace(/\s|-/g, ''),
          pw = $('#regPass').value, pw2 = $('#regPass2').value;
      if (nm.length < 3) return (err.textContent = 'اكتب اسمك بالكامل');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return (err.textContent = 'الإيميل مش صحيح');
      if (!/^01[0-9]{9}$/.test(ph)) return (err.textContent = 'رقم الموبايل لازم 11 رقم ويبدأ بـ 01');
      if (pw.length < 6) return (err.textContent = 'كلمة السر 6 حروف على الأقل');
      if (pw !== pw2) return (err.textContent = 'كلمة السر وتأكيدها مش زي بعض');
      var btn = $('#regBtn'); btn.disabled = true; btn.textContent = 'بنعمل الحساب…';
      window.SB.signUp(mail, pw, nm, ph).then(function () {
        $('#regForm').innerHTML = '<div class="ok-box">تم إنشاء حسابك ✅<br>' +
          (window.SB.user() ? 'تقدر تدخل على <a href="marketer.html">لوحة المسوّق</a> على طول.' :
            'راجع بريدك وفعّل الحساب، وبعدها <a href="login.html">ادخل من هنا</a>.') + '</div>';
      }).catch(function (x) { btn.disabled = false; btn.textContent = 'افتح الحساب'; err.textContent = x.message; });
    };
  }

  /* ---------------- التشغيل ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    renderChrome();
    var page = document.body.getAttribute('data-page');
    if (page === 'home') pageHome();
    else if (page === 'products') pageProducts();
    else if (page === 'category') pageCategory();
    else if (page === 'order') pageOrder();
    else if (page === 'marketer') pageMarketer();
    else if (page === 'login') pageLogin();
    else if (page === 'forgot') pageForgot();
    else if (page === 'reset') pageReset();
    else if (page === 'product') pageProduct();
    else if (page === 'register') pageRegister();
  });
})();
