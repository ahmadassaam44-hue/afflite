/* ============================================================================
   store.js — لوجيك صفحات المتجر (الواجهة + الخدمات + الطلب + لوحة المسوّق)
   ========================================================================== */
(function () {
  'use strict';

  var NAV = [
    { href: 'index.html', label: 'الرئيسية' },
    { href: 'products.html', label: 'المنتجات' },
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

  /* ---------------- صفحة الرئيسية (منتجات) ---------------- */
  function pageHome() {
    var grid = $('#homeGrid'), chips = $('#homeChips'), countLine = $('#homeCount');
    window.SB.countProducts().then(function (n) {
      productsCount = n || 0;
      if ($('#heroCount')) $('#heroCount').textContent = productsCount.toLocaleString('ar-EG');
      if (countLine) countLine.textContent = productsCount
        ? 'بنعرض 12 من ' + productsCount.toLocaleString('ar-EG') + ' منتج'
        : '';
    }).catch(function () {});

    if (chips) {
      window.SB.productPlats().then(function (m) {
        var list = Object.keys(m).sort(function (a, b) { return m[b] - m[a]; });
        chips.innerHTML = ['<button class="chip active" data-plat="">كل المتاجر</button>']
          .concat(list.map(function (k) {
            return '<button class="chip" data-plat="' + esc(k) + '">' + esc(window.SB.platName(k)) +
              ' (' + m[k].toLocaleString('ar-EG') + ')</button>';
          })).join('');
        chips.onclick = function (e) {
          var b = e.target.closest('[data-plat]');
          if (!b) return;
          $$('.chip', chips).forEach(function (c) { c.classList.toggle('active', c === b); });
          paint(b.getAttribute('data-plat'));
        };
      }).catch(function () {});
    }

    function paint(plat) {
      if (!grid) return;
      grid.innerHTML = '<div class="empty" style="grid-column:1/-1">بنحمّل المنتجات…</div>';
      window.SB.listProducts({ plat: plat || '', limit: 12 }).then(function (r) {
        if (!r.rows.length) {
          grid.innerHTML = '<div class="empty" style="grid-column:1/-1">مفيش منتجات متاحة حاليًا.</div>';
          return;
        }
        grid.innerHTML = r.rows.map(productCard).join('');
        if (countLine) countLine.textContent = 'بنعرض ' + r.rows.length.toLocaleString('ar-EG') +
          ' من ' + (r.total || r.rows.length).toLocaleString('ar-EG') + ' منتج';
      }).catch(function (e) {
        grid.innerHTML = '<div class="empty" style="grid-column:1/-1">تعذّر تحميل المنتجات: ' + esc(e.message) + '</div>';
      });
    }
    paint('');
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
  function productCard(p) {
    var href = 'order.html?prod=' + encodeURIComponent(p.source_key || p.id) +
      '&name=' + encodeURIComponent(p.name) + '&price=' + encodeURIComponent(p.price);
    var img = p.image_url
      ? '<img src="' + esc(p.image_url) + '" alt="' + esc(p.name) + '" loading="lazy" />'
      : '<span class="p-ph">🛍️</span>';
    var old = p.old_price && Number(p.old_price) > Number(p.price)
      ? '<s>' + window.SB.money(p.old_price) + '</s> ' : '';
    var stock = Number(p.stock) > 0
      ? '<span class="p-stock ok">متاح ' + Number(p.stock).toLocaleString('ar-EG') + ' قطعة</span>'
      : '<span class="p-stock out">خلص من المخزن</span>';
    return '<article class="p-card">' +
      '<div class="p-img">' + img + '</div>' +
      '<div class="p-body">' +
        '<span class="p-cat">' + esc(p.cat || 'منتج') + '</span>' +
        '<h3 title="' + esc(p.name) + '">' + esc(p.name) + '</h3>' +
        '<p class="p-desc">' + esc((p.description || '').slice(0, 90)) + '</p>' +
        stock +
        '<div class="p-foot"><span class="p-price">' + old + window.SB.money(p.price) + '</span>' +
          '<a class="btn btn-cta btn-sm" href="' + href + '">اطلب</a></div>' +
      '</div></article>';
  }

  function pageProducts() {
    var per = 24, offset = 0, total = 0, loading = false;
    var state = { q: qs('q'), plat: qs('plat') };

    var chips = $('#catChips');
    if (chips) {
      window.SB.productPlats().then(function (m) {
        var list = Object.keys(m).sort(function (a, b) { return m[b] - m[a]; });
        chips.innerHTML = ['<button class="chip' + (state.plat ? '' : ' active') + '" data-plat="">كل المتاجر</button>']
          .concat(list.map(function (k) {
            return '<button class="chip' + (k === state.plat ? ' active' : '') + '" data-plat="' + esc(k) + '">' +
              esc(window.SB.platName(k)) + ' (' + m[k].toLocaleString('ar-EG') + ')</button>';
          })).join('');
      });
      chips.onclick = function (e) {
        var b = e.target.closest('[data-plat]');
        if (!b) return;
        state.plat = b.getAttribute('data-plat');
        $$('.chip', chips).forEach(function (c) { c.classList.toggle('active', c === b); });
        reload();
      };
    }
    var form = $('#prodSearch');
    if (form) form.onsubmit = function (e) {
      e.preventDefault();
      state.q = ($('#qInput').value || '').trim();
      reload();
    };
    var more = $('#moreBtn');
    if (more) more.onclick = function () { load(false); };

    function reload() { offset = 0; load(true); }

    function load(reset) {
      if (loading) return;
      loading = true;
      window.SB.listProducts({ q: state.q, plat: state.plat, limit: per, offset: offset })
        .then(function (r) {
          total = r.total;
          var grid = $('#prodGrid');
          if (reset) grid.innerHTML = '';
          if (!r.rows.length && reset) {
            grid.innerHTML = '<div class="empty" style="grid-column:1/-1">' +
              (total === 0 && !state.q && !state.plat
                ? 'المنتجات لسه مش مضافة — بتتضاف يدوي من لوحة Supabase أو من شيت إكسل (شوف data/products_template.xlsx).'
                : 'مفيش منتجات مطابقة للبحث ده.') + '</div>';
          } else {
            grid.insertAdjacentHTML('beforeend', r.rows.map(productCard).join(''));
          }
          offset += r.rows.length;
          var cl = $('#countLine');
          if (cl) cl.textContent = total ? 'بنعرض ' + Math.min(offset, total).toLocaleString('ar-EG') +
            ' من ' + total.toLocaleString('ar-EG') + ' منتج' : '';
          if (more) more.style.display = offset >= total || !r.rows.length ? 'none' : 'inline-flex';
        })
        .catch(function (e) {
          $('#prodGrid').innerHTML = '<div class="empty" style="grid-column:1/-1">تعذّر تحميل المنتجات: ' + esc(e.message) + '</div>';
        })
        .then(function () { loading = false; });
    }
    load(true);
  }

  /* ---------------- صفحة الطلب ---------------- */
  var GOVS = ['القاهرة', 'الجيزة', 'الإسكندرية', 'القليوبية', 'الدقهلية', 'الشرقية', 'المنوفية',
    'الغربية', 'البحيرة', 'كفر الشيخ', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس', 'شمال سيناء',
    'جنوب سيناء', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان',
    'البحر الأحمر', 'الوادي الجديد', 'مطروح'];

  function pageOrder() {
    var name = qs('name'), price = Number(qs('price')) || 0, key = qs('svc') || qs('prod');
    if ($('#oService')) $('#oService').value = name;
    if ($('#oSvcKey')) $('#oSvcKey').value = key;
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
    var mode = (location.hash === '#signup' || qs('mode') === 'signup') ? 'signup' : 'in';
    var next = qs('next') || 'marketer.html';

    function paint() {
      $('#formIn').hidden = mode !== 'in';
      $('#formUp').hidden = mode !== 'signup';
      $$('.tabs2 button').forEach(function (b) { b.classList.toggle('active', b.dataset.m === mode); });
    }
    $$('.tabs2 button').forEach(function (b) { b.onclick = function () { mode = b.dataset.m; paint(); }; });
    paint();

    $('#formIn').onsubmit = function (e) {
      e.preventDefault();
      var err = $('#inErr'); err.textContent = '';
      var btn = $('#inBtn'); btn.disabled = true; btn.textContent = 'بندخل…';
      window.SB.signIn($('#inMail').value.trim(), $('#inPass').value)
        .then(function () { location.href = next; })
        .catch(function (x) { btn.disabled = false; btn.textContent = 'دخول'; err.textContent = x.message; });
    };

    $('#formUp').onsubmit = function (e) {
      e.preventDefault();
      var err = $('#upErr'); err.textContent = '';
      var nm = $('#upName').value.trim(), mail = $('#upMail').value.trim(), ph = $('#upPhone').value.trim();
      var pw = $('#upPass').value;
      if (nm.length < 3) return (err.textContent = 'اكتب اسمك بالكامل');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return (err.textContent = 'الإيميل مش صحيح');
      if (pw.length < 6) return (err.textContent = 'كلمة السر 6 حروف على الأقل');
      var btn = $('#upBtn'); btn.disabled = true; btn.textContent = 'بنعمل الحساب…';
      window.SB.signUp(mail, pw, nm, ph)
        .then(function () {
          if (window.SB.user()) { location.href = next; return; }
          $('#formUp').innerHTML = '<div class="ok-box">تم إنشاء الحساب ✅<br>راجع بريدك وفعّل الحساب، وبعدها ادخل من تاب «دخول».</div>';
        })
        .catch(function (x) { btn.disabled = false; btn.textContent = 'إنشاء الحساب'; err.textContent = x.message; });
    };
  }

  /* ---------------- التشغيل ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    renderChrome();
    var page = document.body.getAttribute('data-page');
    if (page === 'home') pageHome();
    else if (page === 'products') pageProducts();
    else if (page === 'order') pageOrder();
    else if (page === 'marketer') pageMarketer();
    else if (page === 'login') pageLogin();
  });
})();
