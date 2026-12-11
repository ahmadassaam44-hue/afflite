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

  /* ---------------- تقييمات المنتج (زي أمازون) ---------------- */
  function starsHtml(n) {
    n = Math.round(Number(n) || 0);
    var out = '';
    for (var i = 1; i <= 5; i++) out += '<span class="st' + (i <= n ? ' on' : '') + '">★</span>';
    return out;
  }

  function renderReviews(p) {
    var box = $('#pdReviews');
    if (!box) return;
    box.innerHTML = '<div class="rev-head"><h3>تقييمات العملاء</h3><span class="hint">بنحمّل…</span></div>';
    window.SB.productReviews(p.key).then(function (rows) {
      var count = rows.length;
      var avg = count ? rows.reduce(function (a, r) { return a + (Number(r.rating) || 0); }, 0) / count : 0;
      var dist = [5, 4, 3, 2, 1].map(function (st) {
        var c = rows.filter(function (r) { return Math.round(Number(r.rating) || 0) === st; }).length;
        var pct = count ? Math.round(c / count * 100) : 0;
        return '<div class="rev-bar"><span>' + st + ' ★</span><i><b style="width:' + pct + '%"></b></i><em>' + c + '</em></div>';
      }).join('');

      var list = rows.map(function (r) {
        var nm = esc(r.user_name || 'عميل');
        var dt = (r.created_at || '').slice(0, 10);
        return '<div class="rev-item">' +
          '<div class="rev-top"><b>' + nm + '</b><span class="rev-stars">' + starsHtml(r.rating) + '</span></div>' +
          '<p>' + esc(r.comment || '') + '</p>' +
          '<small>' + dt + ' · شراء موثّق</small>' +
        '</div>';
      }).join('');

      box.innerHTML =
        '<div class="rev-head"><h3>تقييمات العملاء</h3></div>' +
        '<div class="rev-summary">' +
          '<div class="rev-avg"><b>' + (count ? avg.toFixed(1) : '—') + '</b>' +
            '<span class="rev-stars">' + starsHtml(avg) + '</span>' +
            '<small>' + count.toLocaleString('ar-EG') + ' تقييم</small></div>' +
          '<div class="rev-dist">' + dist + '</div>' +
        '</div>' +
        (count ? '<div class="rev-list">' + list + '</div>'
               : '<div class="empty">لسه مفيش تقييمات — كن أول واحد يقيّم المنتج.</div>') +
        '<form class="rev-form" id="revForm">' +
          '<h4>اكتب تقييمك</h4>' +
          '<div class="rev-form-row">' +
            '<input id="revName" type="text" placeholder="اسمك" required />' +
            '<select id="revStars">' +
              [5, 4, 3, 2, 1].map(function (n) { return '<option value="' + n + '">' + n + ' نجوم</option>'; }).join('') +
            '</select>' +
          '</div>' +
          '<textarea id="revText" rows="3" placeholder="إيه اللي عجبك أو ماعجبكش في المنتج؟" required></textarea>' +
          '<div class="err-line" id="revErr"></div>' +
          '<button class="btn btn-brand" type="submit">انشر التقييم</button>' +
        '</form>';

      var f = $('#revForm');
      if (f) f.onsubmit = function (e) {
        e.preventDefault();
        var err = $('#revErr'); err.textContent = '';
        var nm = ($('#revName').value || '').trim();
        var tx = ($('#revText').value || '').trim();
        if (nm.length < 2) return (err.textContent = 'اكتب اسمك');
        if (tx.length < 4) return (err.textContent = 'اكتب تقييمك بالتفصيل شوية');
        var btn = f.querySelector('button');
        btn.disabled = true; btn.textContent = 'بننشر…';
        window.SB.addReview(p.key, nm, $('#revStars').value, tx).then(function () {
          toast('شكراً! اتضاف تقييمك');
          renderReviews(p);
        }).catch(function (x) {
          btn.disabled = false; btn.textContent = 'انشر التقييم';
          err.textContent = x.message;
        });
      };
    }).catch(function () {
      box.innerHTML = '';
    });
  }

  /* ---------------- فيديو / درايف المنتج ---------------- */
  function renderMedia(p) {
    var box = $('#pdMedia');
    if (!box) return;
    var drive = p.drive_url || '';
    var video = p.video_url || '';
    if (!drive && !video) { box.innerHTML = ''; return; }
    var embed = function (u) {
      var m = String(u).match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]+)/);
      if (m) return 'https://drive.google.com/file/d/' + m[1] + '/preview';
      var y = String(u).match(/(?:youtu\.be\/|v=)([\w-]{6,})/);
      if (y) return 'https://www.youtube.com/embed/' + y[1];
      return u;
    };
    box.innerHTML = '<div class="pd-media"><h3>فيديو وتفاصيل المنتج</h3>' +
      (video ? '<div class="pd-video"><iframe src="' + esc(embed(video)) + '" title="فيديو المنتج" loading="lazy" allowfullscreen></iframe></div>' : '') +
      (drive ? '<a class="btn btn-soft" target="_blank" rel="noopener" href="' + esc(drive) + '">📁 تفاصيل المنتج وفيديوهاته على درايف ›</a>' : '') +
      '</div>';
  }

  /* ---------------- بندل: اطلبه مع… ---------------- */
  function renderBundle(p) {
    var box = $('#pdBundle');
    if (!box) return;
    window.SB.listProducts({ limit: 10 }).then(function (r) {
      var picks = (r.rows || []).filter(function (x) {
        return x.key !== p.key && Number(x.stock) > 0;
      }).slice(0, 2);
      if (!picks.length) { box.innerHTML = '<div class="empty">مفيش منتجات متاحة للبندل حاليًا.</div>'; return; }
      var total = picks.reduce(function (a, x) { return a + (Number(x.price) || 0); }, Number(p.price) || 0);
      var items = [p].concat(picks);
      var note = 'بندل: ' + items.map(function (x) { return x.name; }).join(' + ');
      box.innerHTML =
        '<div class="bundle-items">' +
          items.map(function (x) {
            return '<div class="bundle-item"><img src="' + esc((x.images && x.images[0]) || x.image_url || '') + '" alt="" />' +
              '<div><b>' + esc(x.name) + '</b><span>' + window.SB.money(x.price) + '</span></div></div>';
          }).join('<span class="bundle-plus">+</span>') +
        '</div>' +
        '<div class="bundle-foot">' +
          '<div><small>إجمالي البندل</small><b>' + window.SB.money(total) + '</b></div>' +
          '<a class="btn-add" href="order.html?bundle=1&prod=' + encId(p.key) +
            '&name=' + encodeURIComponent(note) + '&price=' + encodeURIComponent(total) + '">اطلب البندل كله</a>' +
        '</div>';
    }).catch(function () { box.innerHTML = ''; });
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

    /* بندل: بنسيب الاسم والسعر الإجمالي زي ما هما */
    var isBundle = qs('bundle') === '1';
    if (isBundle) {
      var bimg = $('#oProdBox'); if (bimg) bimg.hidden = true;
      if ($('#oSummary')) $('#oSummary').innerHTML = 'إجمالي البندل: <b>' + window.SB.money(price) +
        '</b><br><small style="font-weight:700">' + esc(name) + '</small>';
    }

    /* صورة واسم المنتج بس — من غير أي تفاصيل زيادة */
    if (key && !isBundle) {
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
    fillGovs($('#oGov'));
    fillCities($('#oCity'), '');
    if ($('#oGov')) $('#oGov').onchange = function () { fillCities($('#oCity'), this.value); };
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
        city: ($('#oCity') ? $('#oCity').value : ''),
        address: ($('#oAddress').value || '').trim(),
        note: ($('#oNote').value || '').trim(),
        service: ($('#oService').value || '').trim(),
        qty: Number($('#oQty').value) || 1,
        price: price
      };
      if (data.name.length < 3) return (err.textContent = 'اكتب اسمك بالكامل');
      if (!/^01[0-9]{9}$/.test(data.phone)) return (err.textContent = 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01');
      if (!data.gov) return (err.textContent = 'اختار المحافظة');
      if ($('#oCity') && !data.city) return (err.textContent = 'اختار المدينة / المنطقة');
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

  /* ---------- محافظات ومدن ---------- */
  function fillGovs(sel, current) {
    if (!sel || !window.EG) return;
    var govs = Object.keys(window.EG);
    sel.innerHTML = '<option value="">اختار المحافظة</option>' +
      govs.map(function (g) { return '<option' + (g === current ? ' selected' : '') + '>' + esc(g) + '</option>'; }).join('');
  }
  function fillCities(sel, gov, current) {
    if (!sel) return;
    var list = (window.EG && window.EG[gov]) || [];
    sel.innerHTML = list.length
      ? '<option value="">اختار المدينة / المنطقة</option>' +
        list.map(function (c) { return '<option' + (c === current ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('')
      : '<option value="">اختار المحافظة الأول</option>';
  }

  function pageRegister() {
    var f = $('#regForm');
    if (!f) return;
    var err = $('#regErr');
    fillGovs($('#regGov'));
    if ($('#regGov')) $('#regGov').onchange = function () { fillCities($('#regCity'), this.value); };
    f.onsubmit = function (e) {
      e.preventDefault();
      err.textContent = '';
      var nm = $('#regName').value.trim(), mail = $('#regMail').value.trim(),
          ph = $('#regPhone').value.trim().replace(/\s|-/g, ''),
          wa = ($('#regWa') ? $('#regWa').value.trim().replace(/\s|-/g, '') : ''),
          gov = $('#regGov') ? $('#regGov').value : '',
          city = $('#regCity') ? $('#regCity').value : '',
          pw = $('#regPass').value, pw2 = $('#regPass2').value;
      if (nm.length < 3) return (err.textContent = 'اكتب اسمك بالكامل');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return (err.textContent = 'الإيميل مش صحيح');
      if (!/^01[0-9]{9}$/.test(ph)) return (err.textContent = 'رقم الموبايل لازم 11 رقم ويبدأ بـ 01');
      if (wa && !/^01[0-9]{9}$/.test(wa)) return (err.textContent = 'رقم الواتساب لازم 11 رقم ويبدأ بـ 01 (أو سيبه فاضي)');
      if (!gov) return (err.textContent = 'اختار المحافظة');
      if (!city) return (err.textContent = 'اختار المدينة / المنطقة');
      if (pw.length < 6) return (err.textContent = 'كلمة السر 6 حروف على الأقل');
      if (pw !== pw2) return (err.textContent = 'كلمة السر وتأكيدها مش زي بعض');
      var btn = $('#regBtn'); btn.disabled = true; btn.textContent = 'بنعمل الحساب…';
      window.SB.signUp(mail, pw, nm, ph, { whatsapp: wa, gov: gov, city: city }).then(function () {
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
