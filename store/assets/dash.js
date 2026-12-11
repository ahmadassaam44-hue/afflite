/* ==========================================================
   dash.js — لوجيك لوحة المسوّق (صفحة مستقلة عن المتجر)
   ========================================================== */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var SB = window.SB;

  var ST = {
    me: null, profile: null, orders: [], stats: null,
    comms: [], notifs: [], products: [],
    ordFilter: 'all', ordQuery: ''
  };

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function money(v) { try { return SB.money(Number(v) || 0); } catch (e) { return (Number(v) || 0) + ' ج'; } }
  function fmtDate(v) {
    if (!v) return '—';
    var d = new Date(v);
    if (isNaN(d)) return '—';
    try {
      return d.toLocaleDateString('ar-EG', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch (e) { return d.toISOString().slice(0, 10); }
  }
  function encId(v) {
    try {
      return btoa(unescape(encodeURIComponent(String(v || ''))))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch (e) { return encodeURIComponent(String(v || '')); }
  }
  function toast(msg) {
    var t = $('#toast2');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }
  /* الحالات المعتمدة بالترتيب + لون لكل واحدة */
  var STATUSES = [
    { k: 'قيد التأكيد', c: 'pending' },
    { k: 'مؤكد', c: 'confirmed' },
    { k: 'جاري التحضير', c: 'prep' },
    { k: 'تم التحضير', c: 'prepared' },
    { k: 'تم الشحن', c: 'shipped' },
    { k: 'تم التسليم', c: 'delivered' },
    { k: 'ملغي', c: 'cancelled' },
    { k: 'مرتجع', c: 'returned' },
    { k: 'لا يرد', c: 'noreply' }
  ];
  var ALIAS = {
    'جديد': 'قيد التأكيد', new: 'قيد التأكيد', pending: 'قيد التأكيد',
    confirmed: 'مؤكد', preparing: 'جاري التحضير', prepared: 'تم التحضير',
    shipped: 'تم الشحن', delivered: 'تم التسليم',
    'ملغى': 'ملغي', cancelled: 'ملغي', canceled: 'ملغي',
    returned: 'مرتجع', noreply: 'لا يرد', no_answer: 'لا يرد'
  };
  var CONFIRMED_ON = ['مؤكد', 'جاري التحضير', 'تم التحضير', 'تم الشحن', 'تم التسليم'];
  function canon(s) {
    var v = String(s == null ? '' : s).trim();
    return ALIAS[v] || v || 'قيد التأكيد';
  }
  function statusMeta(s) {
    var k = canon(s);
    for (var i = 0; i < STATUSES.length; i++) if (STATUSES[i].k === k) return STATUSES[i];
    return { k: k, c: 'pending' };
  }
  function statusLabel(s) { return statusMeta(s).k; }
  function statusClass(s) { return statusMeta(s).c; }
  function isCancelled(s) { var k = canon(s); return k === 'ملغي' || k === 'مرتجع'; }
  function isDelivered(s) { return canon(s) === 'تم التسليم'; }
  function isConfirmed(s) { return CONFIRMED_ON.indexOf(canon(s)) >= 0; }

  /* ---------------- التابات ---------------- */
  var TITLES = {};
  $$('.ds-tab[data-tab]').forEach(function (b) { TITLES[b.getAttribute('data-tab')] = b.getAttribute('data-title') || b.textContent.trim(); });

  function go(tab, silent) {
    if (!TITLES[tab]) tab = 'overview';
    $$('.ds-tab[data-tab]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === tab); });
    $$('.pane').forEach(function (p) { p.classList.toggle('on', p.id === 'pane-' + tab); });
    if ($('#topTitle')) $('#topTitle').textContent = TITLES[tab];
    var subs = {
      overview: 'بيانات حسابك لحظة بلحظة',
      orders: 'كل الطلبات الجاية من رابطك',
      wallet: 'عمولاتك المعلّقة والمؤكدة',
      calc: 'قدّر أرباحك قبل ما تبدأ',
      link: 'رابطك الخاص وأدوات المشاركة',
      catalog: 'المنتجات وعمولة كل منتج',
      notifs: 'تحديثات الطلبات والعمولات',
      reports: 'التقارير العامة',
      team: 'فريقي والإحالات',
      profile: 'بيانات حساب المسوّق',
      support: 'مساعدتك في أي مشكلة'
    };
    if ($('#topSub')) $('#topSub').textContent = subs[tab] || '';
    document.body.classList.remove('ds-open');
    $('#dashSide').classList.remove('open');
    $('#dashMask').classList.remove('on');
    if (!silent && history.replaceState) history.replaceState(null, '', '#' + tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  $$('.ds-tab[data-tab]').forEach(function (b) {
    b.addEventListener('click', function () { go(b.getAttribute('data-tab')); });
  });
  $$('[data-go]').forEach(function (b) {
    b.addEventListener('click', function () { go(b.getAttribute('data-go')); });
  });
  $('#dashBurger') && $('#dashBurger').addEventListener('click', function () {
    $('#dashSide').classList.add('open');
    $('#dashMask').classList.add('on');
  });
  function closeSide() { $('#dashSide').classList.remove('open'); $('#dashMask').classList.remove('on'); }
  $('#dsClose') && $('#dsClose').addEventListener('click', closeSide);
  $('#dashMask') && $('#dashMask').addEventListener('click', closeSide);

  /* ---------------- الهوية والرابط ---------------- */
  function refLink() {
    var code = (ST.profile && ST.profile.ref_code) || '';
    if (!code) return '';
    return location.origin + location.pathname.replace(/[^/]*$/, '') + 'index.html?ref=' + encodeURIComponent(code);
  }
  function paintIdentity() {
    var p = ST.profile || {};
    var u = ST.me || {};
    var nm = p.name || (u.user_metadata && u.user_metadata.full_name) || (u.email || '').split('@')[0] || 'مسوّق';
    if ($('#dsName')) $('#dsName').textContent = nm;
    if ($('#dsAva')) $('#dsAva').textContent = String(nm).trim().charAt(0) || 'م';
    if ($('#dsCode')) $('#dsCode').textContent = p.ref_code ? ('كود الإحالة: ' + p.ref_code) : 'كود الإحالة: —';
    var link = refLink();
    ['#refInput', '#refInput2'].forEach(function (sel) {
      var el = $(sel); if (el) el.value = link || 'سجّل دخولك تاني لتحميل كود الإحالة';
    });
    if ($('#refCodeBig')) $('#refCodeBig').textContent = p.ref_code || '—';
    var txt = 'جرّب المنتجات دي من Daily Store: ' + (link || '');
    if ($('#shareWa')) $('#shareWa').href = 'https://wa.me/?text=' + encodeURIComponent(txt);
    if ($('#shareFb')) $('#shareFb').href = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(link || location.origin);
    if ($('#openStore')) $('#openStore').href = link || 'index.html';
  }

  function copyLink() {
    var val = ($('#refInput') && $('#refInput').value) || refLink();
    if (!val || val.indexOf('http') !== 0) return toast('محتاج تسجيل دخول الأول');
    var done = function () { toast('اتنسخ ✅'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).then(done).catch(fallback);
    } else fallback();
    function fallback() {
      var el = $('#refInput');
      if (el) { el.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('انسخ الرابط يدويًا'); } }
    }
  }
  ['#copyRef', '#copyRef2'].forEach(function (s) { $(s) && $(s).addEventListener('click', copyLink); });

  /* ---------------- KPIs ---------------- */
  function paintKpis() {
    var p = ST.profile || {}, s = ST.stats || {};
    var count = Number(p.orders_count != null ? p.orders_count : (s.orders_count || ST.orders.length)) || 0;
    var sales = ST.orders.reduce(function (a, o) { return a + (Number(o.total) || 0); }, 0);
    /* العمولة بتتحسب من الطلبات: المعلّقة = مش متسلّمة، المؤكدة = متسلّمة */
    var pendCalc = 0, earnCalc = 0;
    ST.orders.forEach(function (o) {
      var c = Number(o.commission) || 0;
      if (!c) return;
      if (isCancelled(o.status)) return;
      if (isDelivered(o.status)) earnCalc += c; else pendCalc += c;
    });
    var pending = pendCalc || Number(p.pending_commission || s.pending || 0) || 0;
    var earned = earnCalc || Number(p.confirmed_commission || s.earned || 0) || 0;
    var paid = Number(p.paid_commission || 0) || 0;
    if ($('#kOrders')) $('#kOrders').textContent = count.toLocaleString('ar-EG');
    if ($('#kSales')) $('#kSales').textContent = money(sales);
    if ($('#kPending')) $('#kPending').textContent = money(pending);
    if ($('#kEarned')) $('#kEarned').textContent = money(earned);
    if ($('#wPending')) $('#wPending').textContent = money(pending);
    if ($('#wConfirmed')) $('#wConfirmed').textContent = money(earned);
    if ($('#wPaid')) $('#wPaid').textContent = money(paid);
    if ($('#navOrders')) $('#navOrders').textContent = count;
    if ($('#navNotifs')) $('#navNotifs').textContent = ST.notifs.filter(function (n) { return !n.read; }).length;
  }

  /* ---------------- آخر الطلبات ---------------- */
  function paintLatest() {
    var box = $('#latestOrders');
    if (!box) return;
    var rows = ST.orders.slice(0, 6);
    box.innerHTML = rows.length ? rows.map(function (o) {
      return '<div class="mini-item"><div><b>' + esc(o.pname || (o.items && o.items[0] && o.items[0].name) || 'طلب') + '</b><br>' +
        '<small>' + esc(o.code || '') + ' · ' + fmtDate(o.created_at) + '</small></div>' +
        '<div style="text-align:center"><b>' + money(o.total) + '</b><br>' +
        '<span class="tag ' + statusClass(o.status) + '">' + esc(statusLabel(o.status)) + '</span></div></div>';
    }).join('') : '<div class="dash-empty">مفيش طلبات لحد الآن — ابدأ شارك رابطك 🔗</div>';
  }

  /* ---------------- جدول الطلبات ---------------- */
  var CHIPS = [{ k: 'all', n: 'الكل' }].concat(STATUSES.map(function (x) { return { k: x.k, n: x.k }; }));
  function matchFilter(o, k) {
    if (k === 'all') return true;
    return canon(o.status) === k;
  }
  function paintOrders() {
    var chips = $('#ordChips');
    if (chips) {
      chips.innerHTML = CHIPS.map(function (c) {
        return '<button type="button" class="chip' + (ST.ordFilter === c.k ? ' on' : '') + '" data-f="' + c.k + '">' + c.n + '</button>';
      }).join('');
      $$('.chip', chips).forEach(function (b) {
        b.addEventListener('click', function () { ST.ordFilter = b.getAttribute('data-f'); paintOrders(); });
      });
    }
    var q = ST.ordQuery.toLowerCase();
    var rows = ST.orders.filter(function (o) {
      if (!matchFilter(o, ST.ordFilter)) return false;
      if (!q) return true;
      return (String(o.pname || '') + ' ' + String(o.code || '') + ' ' + String(o.customer_name || '')).toLowerCase().indexOf(q) >= 0;
    });
    var tb = $('#ordTable tbody');
    if (tb) {
      tb.innerHTML = rows.length ? rows.map(function (o) {
        return '<tr class="ord-row" data-ord="' + esc(o.id || o.code || '') + '" title="اضغط للتفاصيل">' +
          '<td dir="ltr" style="text-align:right">' + esc(o.code || '—') + '</td>' +
          '<td>' + esc(o.pname || (o.items && o.items[0] && o.items[0].name) || '—') + '</td>' +
          '<td>' + esc(o.customer_name || '—') + (o.phone ? '<br><small style="color:#8b92ab">' + esc(o.phone) + '</small>' : '') + '</td>' +
          '<td>' + esc(o.city || '—') + '</td>' +
          '<td><b>' + money(o.total) + '</b></td>' +
          '<td><span class="tag ' + statusClass(o.status) + '">' + esc(statusLabel(o.status)) + '</span>' +
            (o.status_reason ? ' <small class="rsn" title="' + esc(o.status_reason) + '">ⓘ</small>' : '') + '</td>' +
          '<td>' + fmtDate(o.created_at) + '</td></tr>';
      }).join('') : '<tr><td colspan="7" class="dash-empty">مفيش طلبات مطابقة.</td></tr>';
    }
    if ($('#ordCount')) $('#ordCount').textContent = 'بنعرض ' + rows.length.toLocaleString('ar-EG') + ' من ' + ST.orders.length.toLocaleString('ar-EG') + ' طلب';
  }
  $('#ordSearch') && $('#ordSearch').addEventListener('input', function () { ST.ordQuery = this.value.trim(); paintOrders(); });
  $('#ordExport') && $('#ordExport').addEventListener('click', function () {
    if (!ST.orders.length) return toast('مفيش طلبات للتصدير');
    var head = ['الطلب', 'المنتج', 'العميل', 'الموبايل', 'المحافظة', 'الإجمالي', 'الحالة', 'التاريخ'];
    var lines = [head.join(',')];
    ST.orders.forEach(function (o) {
      lines.push([o.code, o.pname, o.customer_name, o.phone, o.city, o.total, statusLabel(o.status), fmtDate(o.created_at)]
        .map(function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }).join(','));
    });
    var blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'orders-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    toast('اتنزّل ملف الطلبات ✅');
  });

  /* ---------------- المحفظة ---------------- */
  function paintComms() {
    var tb = $('#commRows');
    if (!tb) return;
    tb.innerHTML = ST.comms.length ? ST.comms.map(function (c) {
      var cls = c.status === 'confirmed' ? 'ok' : (c.status === 'paid' ? 'info' : (c.status === 'cancelled' ? 'bad' : 'warn'));
      return '<tr><td dir="ltr" style="text-align:right">' + esc(c.order_id || '—') + '</td>' +
        '<td>' + esc(c.type || 'عمولة طلب') + '</td>' +
        '<td><b>' + money(c.amount) + '</b></td>' +
        '<td><span class="tag ' + cls + '">' + esc(c.status_ar || c.status) + '</span></td>' +
        '<td>' + fmtDate(c.created_at) + '</td></tr>';
    }).join('') : '<tr><td colspan="5" class="dash-empty">مفيش عمولات مسجلة لحد الآن.</td></tr>';
  }

  /* ---------------- الإشعارات ---------------- */
  function paintNotifs() {
    var box = $('#notifList');
    if (!box) return;
    box.innerHTML = ST.notifs.length ? ST.notifs.map(function (n) {
      return '<div class="notif-item' + (n.read ? '' : ' unread') + '"><b>' + esc(n.title || 'إشعار') + '</b>' +
        '<p>' + esc(n.body || '') + '</p><small>' + fmtDate(n.created_at) + '</small></div>';
    }).join('') : '<div class="dash-empty">مفيش إشعارات جديدة.</div>';
    if ($('#navNotifs')) $('#navNotifs').textContent = ST.notifs.filter(function (n) { return !n.read; }).length;
  }

  /* ---------------- بياناتي ---------------- */
  function paintProfile() {
    var box = $('#profGrid');
    if (!box) return;
    var p = ST.profile || {}, u = ST.me || {};
    var md = u.user_metadata || {};
    var rows = [
      ['الاسم', p.name || md.full_name || '—'],
      ['البريد الإلكتروني', p.email || u.email || '—'],
      ['الموبايل', p.phone || md.phone || '—'],
      ['الواتساب', p.whatsapp || md.whatsapp || '—'],
      ['المحافظة', p.gov || md.gov || '—'],
      ['المدينة / المنطقة', p.city || md.city || '—'],
      ['كود الإحالة', p.ref_code || '—'],
      ['حالة الحساب', p.status === 'approved' ? 'مفعّل' : (p.status || 'قيد المراجعة')]
    ];
    box.innerHTML = rows.map(function (r) {
      return '<div class="prof-item"><span>' + esc(r[0]) + '</span><b dir="auto">' + esc(r[1] || '—') + '</b></div>';
    }).join('');
  }

  /* ---------------- الكتالوج ---------------- */
  function paintCatalog() {
    var box = $('#catList');
    if (!box) return;
    var q = (($('#catSearch') || {}).value || '').trim().toLowerCase();
    var rows = ST.products.filter(function (p) {
      return !q || String(p.name || '').toLowerCase().indexOf(q) >= 0;
    }).slice(0, 60);
    box.innerHTML = rows.length ? rows.map(function (p) {
      var img = (p.images && p.images[0]) || p.image_url || '';
      var comm = Number(p.commission_num || 0);
      var href = 'product.html?p=' + encId(p.uid) + (ST.profile && ST.profile.ref_code ? '&ref=' + encodeURIComponent(ST.profile.ref_code) : '');
      return '<div class="cat-row">' +
        (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" />' : '<img alt="" />') +
        '<div class="ci"><b>' + esc(p.name || 'منتج') + '</b>' +
        '<small>' + money(p.price) + (comm ? ' · عمولة ' + money(comm) : '') + '</small></div>' +
        '<div class="cw"><a class="btn btn-soft btn-sm" href="' + href + '" target="_blank" rel="noopener">صفحة المنتج</a>' +
        '<button type="button" class="btn btn-soft btn-sm" data-copy="' + esc(href) + '">انسخ الرابط</button></div>' +
        '</div>';
    }).join('') : '<div class="dash-empty">مفيش منتجات مطابقة.</div>';
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-copy]');
    if (!b) return;
    var href = b.getAttribute('data-copy');
    var full = location.origin + location.pathname.replace(/[^/]*$/, '') + href;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(full).then(function () { toast('اتنسخ الرابط ✅'); }).catch(function () { toast(full); });
    } else toast(full);
  });
  $('#catSearch') && $('#catSearch').addEventListener('input', paintCatalog);

  /* ---------------- الحاسبة (عمولة ثابتة + نسبة تسليم + حفظ) ---------------- */
  var CALC_BASE = 'ds_calc_v1:';
  function calcKey() { return CALC_BASE + ((ST.me && ST.me.email) || 'guest'); }
  function calcRead() {
    try { var v = JSON.parse(localStorage.getItem(calcKey()) || 'null'); return (v && typeof v === 'object') ? v : null; }
    catch (e) { return null; }
  }
  function calcWrite(o) {
    try { localStorage.setItem(calcKey(), JSON.stringify(o)); } catch (e) {}
    try { SB.saveCalc && SB.saveCalc(o).catch(function () {}); } catch (e) {}
  }
  var calcTimer = null;
  function paintCalc(save) {
    var n = Number(($('#cOrders') || {}).value) || 0;
    var pr = Number(($('#cPrice') || {}).value) || 0;
    var cm = Number(($('#cComm') || {}).value) || 0;
    var dv = Number(($('#cDeliv') || {}).value) || 0;
    if (dv < 0) dv = 0; if (dv > 100) dv = 100;
    var delivered = n * dv / 100;
    var sales = delivered * pr;
    var comm = delivered * cm;
    var set = function (id, v) { var el = $(id); if (el) el.textContent = v; };
    set('#cDelivered', Math.round(delivered).toLocaleString('ar-EG'));
    set('#cSales', money(sales));
    set('#cTotal', money(comm));
    if (save) {
      clearTimeout(calcTimer);
      calcTimer = setTimeout(function () {
        calcWrite({ orders: n, price: pr, comm: cm, deliv: dv });
      }, 800);
    }
  }
  ['#cOrders', '#cPrice', '#cComm', '#cDeliv'].forEach(function (sel) {
    var el = $(sel);
    if (el) el.addEventListener('input', function () { paintCalc(true); });
  });
  $('#calcReset') && $('#calcReset').addEventListener('click', function () {
    ['#cOrders', '#cPrice', '#cComm', '#cDeliv'].forEach(function (sel) { var el = $(sel); if (el) el.value = ''; });
    try { localStorage.removeItem(calcKey()); } catch (e) {}
    paintCalc(false);
    toast('اتصفّرت الحاسبة');
  });
  function loadCalc() {
    var saved = calcRead();
    var apply = function (o) {
      if (!o) return;
      if (o.orders) $('#cOrders') && ($('#cOrders').value = o.orders);
      if (o.price) $('#cPrice') && ($('#cPrice').value = o.price);
      if (o.comm) $('#cComm') && ($('#cComm').value = o.comm);
      if (o.deliv) $('#cDeliv') && ($('#cDeliv').value = o.deliv);
      paintCalc(false);
    };
    apply(saved);
    if (!saved) {
      try {
        SB.myCalc && SB.myCalc().then(function (o) {
          if (o && (Number(o.orders) || Number(o.price) || Number(o.comm) || Number(o.deliv))) apply(o);
        });
      } catch (e) {}
    }
    paintCalc(false);
  }

  /* ---------------- التقارير العامة ---------------- */
  function pct(a, b) { return b ? Math.round((a / b) * 100) + '%' : '0%'; }
  function paintReports() {
    var os = ST.orders || [];
    var now = new Date();
    var day = 0, week = 0, month = 0, deliv = 0, conf = 0, sales = 0;
    os.forEach(function (o) {
      var d = new Date(o.created_at);
      var diff = isNaN(d) ? 999 : (now - d) / 86400000;
      if (diff <= 1) day++;
      if (diff <= 7) week++;
      if (diff <= 30) month++;
      sales += Number(o.total) || 0;
      if (isDelivered(o.status)) deliv++;
      if (isConfirmed(o.status)) conf++;
    });
    var p = ST.profile || {};
    var confirmed = Number(p.confirmed_commission || 0) || 0;
    var paid = Number(p.paid_commission || 0) || 0;
    var set = function (id, v) { var el = $(id); if (el) el.textContent = v; };
    set('#rToday', day.toLocaleString('ar-EG'));
    set('#rWeek', week.toLocaleString('ar-EG'));
    set('#rMonth', month.toLocaleString('ar-EG'));
    set('#rAll', os.length.toLocaleString('ar-EG'));
    set('#rPaid', money(paid));
    set('#rSales', money(sales));
    set('#rProfit', money(confirmed + paid));
    set('#rDeliv', pct(deliv, os.length));
    set('#rConf', pct(conf, os.length));
  }

  function paintShipping() {
    var tb = $('#shipTable tbody');
    if (!tb) return;
    SB.shippingRates().then(function (rows) {
      tb.innerHTML = (rows && rows.length) ? rows.map(function (r) {
        return '<tr><td>' + esc(r.gov) + '</td><td><b>' + money(r.price) + '</b></td><td>' + esc(r.days || '—') + '</td></tr>';
      }).join('') : '<tr><td colspan="3" class="dash-empty">أسعار الشحن هتظهر بعد تشغيل ترقية القاعدة.</td></tr>';
    }).catch(function () {
      tb.innerHTML = '<tr><td colspan="3" class="dash-empty">مقدرناش نحمّل أسعار الشحن.</td></tr>';
    });
  }

  /* ---------------- فريقي والإحالات ---------------- */
  function paintTeam() {
    var tb = $('#teamRows');
    if (!tb) return;
    SB.teamStats().then(function (rows) {
      rows = rows || [];
      var o = 0, d = 0, c = 0;
      rows.forEach(function (r) { o += Number(r.orders) || 0; d += Number(r.delivered) || 0; c += Number(r.commission) || 0; });
      var set = function (id, v) { var el = $(id); if (el) el.textContent = v; };
      set('#tCount', rows.length.toLocaleString('ar-EG'));
      set('#tOrders', o.toLocaleString('ar-EG'));
      set('#tDelivered', d.toLocaleString('ar-EG'));
      set('#tComm', money(c));
      tb.innerHTML = rows.length ? rows.map(function (r) {
        return '<tr><td>' + esc(r.name || r.email || '—') + '</td><td dir="ltr" style="text-align:right">' + esc(r.ref || '—') + '</td>' +
          '<td><b>' + (Number(r.orders) || 0).toLocaleString('ar-EG') + '</b></td>' +
          '<td>' + (Number(r.delivered) || 0).toLocaleString('ar-EG') + '</td>' +
          '<td><b>' + money(r.commission) + '</b></td></tr>';
      }).join('') : '<tr><td colspan="5" class="dash-empty">مفيش مسوّقين تحتك لحد الآن — ابعتلهم رابط التسجيل بتاعك.</td></tr>';
    }).catch(function () {
      tb.innerHTML = '<tr><td colspan="5" class="dash-empty">مقدرناش نحمّل بيانات الفريق.</td></tr>';
    });
  }

  /* ---------------- أيقونات السلة/المفضلة/الإشعارات فوق ---------------- */
  function paintTopWidgets() {
    var cartN = 0, wishN = 0;
    try {
      var c = JSON.parse(localStorage.getItem('ds_cart') || '[]') || [];
      cartN = c.reduce(function (s, i) { return s + (Number(i.qty) || 1); }, 0);
      wishN = (JSON.parse(localStorage.getItem('ds_wish') || '[]') || []).length;
    } catch (e) {}
    var cb = $('#cartBadge'), wb = $('#wishBadge'), nb = $('#notifBadge');
    if (cb) { cb.textContent = cartN ? cartN.toLocaleString('ar-EG') : ''; cb.classList.toggle('on', cartN > 0); }
    if (wb) { wb.textContent = wishN ? wishN.toLocaleString('ar-EG') : ''; wb.classList.toggle('on', wishN > 0); }
    var unread = (ST.notifs || []).filter(function (n) { return !n.read; }).length;
    if (nb) { nb.textContent = unread ? unread.toLocaleString('ar-EG') : ''; nb.classList.toggle('on', unread > 0); }

    var btn = $('#notifBtn'), pop = $('#notifPop');
    if (btn && pop) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        pop.hidden = !pop.hidden;
        if (!pop.hidden) {
          pop.innerHTML = '<div class="np-head">الإشعارات</div><div class="np-body">' +
            ((ST.notifs || []).length ? ST.notifs.slice(0, 6).map(function (n) {
              return '<div class="np-item' + (n.read ? '' : ' new') + '"><b>' + esc(n.title || 'إشعار') + '</b>' +
                '<span>' + esc(String(n.body || '').slice(0, 90)) + '</span></div>';
            }).join('') : '<div class="dash-empty" style="padding:1rem">مفيش إشعارات جديدة.</div>') +
            '</div>';
        }
      });
      document.addEventListener('click', function (e) {
        if (!pop.hidden && !pop.contains(e.target) && e.target !== btn) pop.hidden = true;
      });
    }
  }

  /* ---------------- المودالات ---------------- */
  function openModal(id) {
    var m = $('#' + id);
    if (!m) return;
    m.hidden = false;
    document.body.classList.add('ds-modal-open');
  }
  function closeModal(id) {
    var m = $('#' + id);
    if (!m) return;
    m.hidden = true;
    if (!$$('.ds-modal').some(function (x) { return !x.hidden; })) {
      document.body.classList.remove('ds-modal-open');
    }
  }
  document.addEventListener('click', function (e) {
    var c = e.target.closest && e.target.closest('[data-close]');
    if (c) { closeModal(c.getAttribute('data-close')); return; }
    if (e.target.classList && e.target.classList.contains('ds-modal')) closeModal(e.target.id);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    $$('.ds-modal').forEach(function (m) { m.hidden = true; });
    document.body.classList.remove('ds-modal-open');
  });

  /* ---------------- أسعار الشحن ---------------- */
  var SHIP = { byGov: {}, govs: [] };
  function loadShip() {
    return SB.shippingRates().then(function (rows) {
      SHIP.byGov = {}; SHIP.govs = [];
      (rows || []).forEach(function (r) {
        SHIP.byGov[r.gov] = Number(r.price) || 0;
        SHIP.govs.push(r.gov);
      });
      return rows || [];
    }).catch(function () { return []; });
  }
  function shipOf(gov) { return Number(SHIP.byGov[gov]) || 0; }
  function govList() {
    var g = Object.keys(window.EG || {});
    return g.length ? g : SHIP.govs.slice();
  }
  function fillGov(sel, current) {
    if (!sel) return;
    sel.innerHTML = '<option value="">اختار المحافظة</option>' +
      govList().map(function (g) { return '<option' + (g === current ? ' selected' : '') + '>' + esc(g) + '</option>'; }).join('');
  }
  function fillCity(sel, gov, current) {
    if (!sel) return;
    var list = (window.EG && window.EG[gov]) || [];
    sel.innerHTML = list.length
      ? '<option value="">اختار المدينة</option>' + list.map(function (c) { return '<option' + (c === current ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('')
      : '<option value="">اختار المحافظة الأول</option>';
  }

  /* ---------------- مودال الأوردر ---------------- */
  function ordTotals() {
    var qty = Math.max(1, parseInt(($('#ofQty') || {}).value, 10) || 1);
    var unit = Number(($('#ofPrice') || {}).value) || 0;
    var mk = Number(($('#ofMarkup') || {}).value) || 0;
    var gov = ($('#ofGov') || {}).value || '';
    var ship = shipOf(gov);
    var line;
    try { line = SB.qtyLine(unit, qty); } catch (e) { line = { total: unit * qty, save: 0 }; }
    var goods = Number(line.total) || 0;
    var markup = mk * qty;
    var comm = 50 + markup;
    return { qty: qty, unit: unit, mk: mk, ship: ship, goods: goods, save: Number(line.save) || 0,
             markup: markup, comm: comm, total: goods + markup + ship };
  }
  function paintOrdSum() {
    var box = $('#ofSum');
    if (!box) return;
    var t = ordTotals();
    box.innerHTML =
      '<div class="of-sum-row"><span>قيمة المنتج' + (t.qty > 1 ? ' <small>(بعد خصم ' + money(t.save) + ' للكمية)</small>' : '') + '</span><b>' + money(t.goods) + '</b></div>' +
      '<div class="of-sum-row"><span>سعر الشحن' + (t.ship ? '' : ' <small>(اختار المحافظة)</small>') + '</span><b>' + money(t.ship) + '</b></div>' +
      '<div class="of-sum-row"><span>عمولتك على الأوردر <small>(50 ج + الإضافي)</small></span><b class="ok">' + money(t.comm) + '</b></div>' +
      '<div class="of-sum-row total"><span>الإجمالي</span><b>' + money(t.total) + '</b></div>';
  }
  function openOrderDialog() {
    if (window.EG) {
      fillGov($('#ofGov'), '');
      fillCity($('#ofCity'), '');
    }
    ['#ofName', '#ofPrice', '#ofMarkup', '#ofCust', '#ofPhone', '#ofAddr', '#ofNote'].forEach(function (sel) { var el = $(sel); if (el) el.value = ''; });
    if ($('#ofQty')) $('#ofQty').value = 1;
    if ($('#ofErr')) $('#ofErr').textContent = '';
    loadShip().then(paintOrdSum);
    paintOrdSum();
    openModal('ordDialog');
    setTimeout(function () { $('#ofName') && $('#ofName').focus(); }, 120);
  }
  $('#newOrderBtn') && $('#newOrderBtn').addEventListener('click', openOrderDialog);
  $('#newOrderBtn2') && $('#newOrderBtn2').addEventListener('click', openOrderDialog);
  ['#ofQty', '#ofPrice', '#ofMarkup'].forEach(function (sel) {
    var el = $(sel);
    if (el) el.addEventListener('input', paintOrdSum);
  });
  $('#ofGov') && $('#ofGov').addEventListener('change', function () {
    fillCity($('#ofCity'), this.value, '');
    paintOrdSum();
  });
  $('#ordForm') && ($('#ordForm').onsubmit = function (e) {
    e.preventDefault();
    var err = $('#ofErr');
    err.textContent = '';
    var t = ordTotals();
    var name = (($('#ofName') || {}).value || '').trim();
    var cust = (($('#ofCust') || {}).value || '').trim();
    var phone = (($('#ofPhone') || {}).value || '').trim().replace(/\s|-/g, '');
    var gov = ($('#ofGov') || {}).value || '';
    var city = ($('#ofCity') || {}).value || '';
    var addr = (($('#ofAddr') || {}).value || '').trim();
    var note = (($('#ofNote') || {}).value || '').trim();
    if (name.length < 2) return (err.textContent = 'اكتب اسم المنتج');
    if (!t.unit) return (err.textContent = 'اكتب سعر القطعة');
    if (cust.length < 3) return (err.textContent = 'اكتب اسم العميل');
    if (!/^01[0-9]{9}$/.test(phone)) return (err.textContent = 'موبايل العميل لازم 11 رقم ويبدأ بـ 01');
    if (!gov) return (err.textContent = 'اختار المحافظة');
    var btn = $('#ofSave');
    btn.disabled = true; btn.textContent = 'بنحفظ…';
    SB.createOrder({
      key: '', name: name, qty: t.qty, price: t.unit, total: t.total, shipping: t.ship,
      markup: t.mk, commission: t.comm, customer_name: cust, phone: phone, gov: gov, city: city,
      address: addr, note: note, ref: (ST.profile && ST.profile.ref_code) || ''
    }).then(function () {
      btn.disabled = false; btn.textContent = 'حفظ الأوردر';
      closeModal('ordDialog');
      toast('اتسجل الأوردر ✅');
      refreshOrders();
    }).catch(function (x) {
      btn.disabled = false; btn.textContent = 'حفظ الأوردر';
      err.textContent = 'مقدرناش نحفظ: ' + (x.message || x);
    });
  });

  function refreshOrders() {
    SB.myOrders().then(function (rows) {
      ST.orders = rows || [];
      paintKpis(); paintLatest(); paintOrders(); paintReports();
    }).catch(function () {});
  }

  /* ---------------- تفاصيل الأوردر (بسبب الإلغاء/المرتجع) ---------------- */
  function viewOrder(id) {
    var o = ST.orders.filter(function (x) { return String(x.id || x.code || '') === String(id); })[0];
    var body = $('#ordViewBody');
    if (!o || !body) return;
    var rows = [
      ['رقم الطلب', o.code || '—'],
      ['المنتج', o.pname || '—'],
      ['الكمية', o.qty || 1],
      ['العميل', (o.customer_name || '—') + (o.phone ? ' · ' + o.phone : '')],
      ['المحافظة', o.city || o.gov || '—'],
      ['العنوان', o.address || '—'],
      ['الإجمالي', money(o.total)],
      ['العمولة', money(o.commission)],
      ['الشحن', money(o.ship_fee)],
      ['الحالة', statusLabel(o.status)],
      ['التاريخ', fmtDate(o.created_at)]
    ];
    body.innerHTML = rows.map(function (r) {
      return '<div class="ov-row"><span>' + esc(r[0]) + '</span><b dir="auto">' + esc(r[1]) + '</b></div>';
    }).join('') +
      (o.status_reason ? '<div class="ov-reason"><b>سبب ' + esc(canon(o.status)) + '</b><p>' + esc(o.status_reason) + '</p></div>' : '') +
      (o.note ? '<div class="ov-note"><b>ملاحظات</b><p>' + esc(o.note) + '</p></div>' : '');
    openModal('ordView');
  }
  document.addEventListener('click', function (e) {
    var tr = e.target.closest && e.target.closest('.ord-row');
    if (tr) viewOrder(tr.getAttribute('data-ord'));
  });

  /* ---------------- طلبات المنتجات ---------------- */
  var REQ_STATUS_CLASS = { 'قيد المراجعة': 'pending', 'تمت المراجعة': 'confirmed', 'مقبول': 'delivered', 'مرفوض': 'cancelled' };
  function paintRequests() {
    var box = $('#reqList');
    if (!box) return;
    SB.myProductRequests().then(function (rows) {
      box.innerHTML = (rows && rows.length) ? rows.map(function (r) {
        return '<div class="req-item">' +
          '<div class="req-top"><b>' + esc(r.name || 'منتج') + '</b>' +
            '<span class="tag ' + (REQ_STATUS_CLASS[r.status] || 'pending') + '">' + esc(r.status || 'قيد المراجعة') + '</span></div>' +
          (r.note ? '<p class="req-note">' + esc(r.note) + '</p>' : '') +
          (r.link ? '<a class="req-link" href="' + esc(r.link) + '" target="_blank" rel="noopener">' + esc(String(r.link).slice(0, 60)) + '</a>' : '') +
          (r.admin_reply ? '<div class="req-reply"><b>رد الأدمن:</b> ' + esc(r.admin_reply) + '</div>' : '<div class="req-wait">مستني رد الأدمن…</div>') +
          '<small class="req-date">' + fmtDate(r.created_at) + '</small></div>';
      }).join('') : '<div class="dash-empty">مفيش طلبات منتجات لحد الآن.</div>';
    }).catch(function () {
      box.innerHTML = '<div class="dash-empty">مقدرناش نحمّل طلباتك.</div>';
    });
  }
  function openReqDialog() {
    ['#rqName', '#rqLink', '#rqImg', '#rqNote'].forEach(function (sel) { var el = $(sel); if (el) el.value = ''; });
    if ($('#rqErr')) $('#rqErr').textContent = '';
    openModal('reqDialog');
    setTimeout(function () { $('#rqName') && $('#rqName').focus(); }, 120);
  }
  $('#reqProductBtn') && $('#reqProductBtn').addEventListener('click', openReqDialog);
  $('#reqProductBtn2') && $('#reqProductBtn2').addEventListener('click', openReqDialog);
  $('#reqForm') && ($('#reqForm').onsubmit = function (e) {
    e.preventDefault();
    var err = $('#rqErr');
    err.textContent = '';
    var name = (($('#rqName') || {}).value || '').trim();
    if (name.length < 2) return (err.textContent = 'اكتب اسم المنتج');
    var link = (($('#rqLink') || {}).value || '').trim();
    var img = (($('#rqImg') || {}).value || '').trim();
    var note = (($('#rqNote') || {}).value || '').trim();
    var b = $('#rqSave');
    b.disabled = true; b.textContent = 'بنرسل…';
    SB.requestProduct({ name: name, link: link, image: img, note: note }).then(function () {
      b.disabled = false; b.textContent = 'إرسال للأدمن';
      closeModal('reqDialog');
      toast('وصل طلبك للأدمن ✅');
      paintRequests();
    }).catch(function (x) {
      b.disabled = false; b.textContent = 'إرسال للأدمن';
      err.textContent = 'مقدرناش نرسل: ' + (x.message || x);
    });
  });

  /* ---------------- الخروج ---------------- */
  function logout() {
    try { SB.signOut(); } catch (e) {}
    location.replace('index.html');
  }
  ['#dsLogout', '#profLogout'].forEach(function (s) { $(s) && $(s).addEventListener('click', logout); });

  /* ---------------- تشغيل ---------------- */
  (async function boot() {
    ST.me = SB.user();
    if (!ST.me) {
      location.replace('login.html?next=marketer.html');
      return;
    }
    var initial = (location.hash || '').replace('#', '') || 'overview';
    go(initial, true);

    try {
      var r = await Promise.all([SB.myProfile(), SB.myOrders(), SB.myCommissions(), SB.myNotifs()]);
      ST.profile = r[0]; ST.orders = r[1] || []; ST.comms = r[2] || []; ST.notifs = r[3] || [];
    } catch (e) {}

    paintIdentity(); paintKpis(); paintLatest(); paintOrders(); paintComms(); paintNotifs(); paintProfile();
    paintReports(); paintTeam(); paintShipping(); paintTopWidgets(); paintRequests();
    loadShip();
    loadCalc();

    if (window.EG) { fillGov($('#ofGov'), ''); fillCity($('#ofCity'), ''); }

    if ($('#supportWa')) {
      var wnum = ((ST.profile && (ST.profile.whatsapp || ST.profile.phone)) || '').replace(/\D/g, '');
      $('#supportWa').href = wnum ? ('https://wa.me/' + (wnum.charAt(0) === '0' ? '2' + wnum : wnum))
        : 'mailto:' + (ST.profile && ST.profile.email ? ST.profile.email : '');
      if (!$('#supportWa').href || $('#supportWa').href.indexOf('mailto:') === 0) $('#supportWa').textContent = 'راسل الدعم';
    }

    try {
      var stats = await SB.myStats();
      ST.stats = stats || null;
      paintKpis();
    } catch (e) {}

    try {
      var all = await SB.allProducts();
      ST.products = (all || []).filter(function (p) { return String(p.name || '').trim(); });
      paintCatalog(); paintReports();
    } catch (e) { paintCatalog(); }

    window.addEventListener('hashchange', function () { go((location.hash || '').replace('#', '') || 'overview', true); });
  })();
})();
