/* ==========================================================
   dash.js — لوجيك لوحة المسوّق (صفحة مستقلة عن المتجر)
   ========================================================== */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var SB = window.SB;

  /* PWA: نافذة التثبيت تظهر مباشرة من أول ضغطة، مع إرشاد واضح للأجهزة التي لا تدعم prompt. */
  var dashboardInstallEvent = null, dashboardInstallBusy = false;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    dashboardInstallEvent = e;
  });
  window.addEventListener('appinstalled', function () {
    dashboardInstallEvent = null;
    $$('.dash-app-install').forEach(function (box) { box.classList.add('is-installed'); });
  });
  function showDashboardInstallHelp(button) {
    var help = $('.app-install-help', button.closest('.app-install-banner'));
    if (!help) return false;
    help.hidden = false;
    var ua = navigator.userAgent || '';
    var ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var android = /Android/i.test(ua);
    $$('.install-help-platform', help).forEach(function (item) {
      item.hidden = (ios && !item.classList.contains('install-help-ios')) ||
        (android && !item.classList.contains('install-help-android')) ||
        (!ios && !android && !item.classList.contains('install-help-other'));
    });
    button.textContent = 'شاهد خطوات الإضافة';
    return true;
  }
  document.addEventListener('click', function (e) {
    var button = e.target && e.target.closest ? e.target.closest('[data-install-app]') : null;
    if (!button || dashboardInstallBusy) return;
    e.preventDefault();
    if (!dashboardInstallEvent) {
      if (!showDashboardInstallHelp(button)) toast('افتح من Chrome أو Safari واتبع خطوات إضافة الموقع للشاشة الرئيسية.');
      return;
    }
    var promptEvent = dashboardInstallEvent;
    dashboardInstallEvent = null;
    dashboardInstallBusy = true;
    try {
      promptEvent.prompt();
      Promise.resolve(promptEvent.userChoice).then(function (choice) {
        dashboardInstallBusy = false;
        if (choice && choice.outcome === 'accepted') toast('بنجهّز التطبيق… ✅');
        else showDashboardInstallHelp(button);
      }).catch(function () { dashboardInstallBusy = false; });
    } catch (err) { dashboardInstallBusy = false; }
  });
  if ((window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true) {
    document.addEventListener('DOMContentLoaded', function () {
      $$('.dash-app-install').forEach(function (box) { box.hidden = true; });
    });
  }

  var ST = {
    me: null, profile: null, orders: [], stats: null,
    comms: [], notifs: [], products: [],
    ordFilter: 'all', ordQuery: '', loadErrs: [], ordersPartial: false, productsErr: '',
    catKey: 'all', catLimit: 36, ordPre: null, ordItems: [],
    wallet: null, commsErr: '', notifsErr: '',
    faq: [], faqAt: 0, aiHist: [], aiBusy: false
  };

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function money(v) { try { return SB.money(Number(v) || 0); } catch (e) { return (Number(v) || 0) + ' ج'; } }
  /* رابط آمن للعرض: http/https أو نسبي بس — javascript:/data: بتتمنع */
  function safeUrl(v) {
    var raw = String(v == null ? '' : v).trim();
    if (!raw || raw.indexOf('\\') >= 0) return '';
    try {
      var u = new URL(raw, location.href);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      return u.href;
    } catch (e) { return ''; }
  }
  function fmtDate(v) {
    if (!v) return '—';
    var d = new Date(v);
    if (isNaN(d)) return '—';
    try {
      return d.toLocaleDateString('ar-EG-u-nu-latn', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch (e) { return d.toISOString().slice(0, 10); }
  }
  function encId(v) {
    try {
      return btoa(unescape(encodeURIComponent(String(v || ''))))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r|%]/.test(s.replace(/^\s+/, ''))) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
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
      ai: 'مساعد الشغل — منتجات، عمولات، وترشيح',
      notifs: 'تحديثات الطلبات والعمولات',
      reports: 'التقارير العامة',
      guide: 'ازاي تشتغل — دليل وخطوات',
      team: 'فريقي والإحالات',
      customers: 'أرقام عملائك وإحصائياتهم',
      store: 'متجرك ومنتجاتك وصفحات الهبوط',
      profile: 'بيانات حساب المسوّق',
      support: 'مساعدتك في أي مشكلة',
      guide: 'دليل الشغل خطوة بخطوة'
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
    document.body.classList.add('ds-open');
  });
  function closeSide() {
    $('#dashSide').classList.remove('open');
    $('#dashMask').classList.remove('on');
    document.body.classList.remove('ds-open');
  }
  $('#dsClose') && $('#dsClose').addEventListener('click', closeSide);
  $('#dashMask') && $('#dashMask').addEventListener('click', closeSide);

  /* ---------------- الهوية والرابط ---------------- */
  function refLink() {
    var code = (ST.profile && ST.profile.ref_code) || '';
    if (!code) return '';
    return location.origin + location.pathname.replace(/[^/]*$/, '') + 'index.html?ref=' + encodeURIComponent(code);
  }
  if ($('#copyShort')) $('#copyShort').addEventListener('click', function () { copyText(shortForStore()); });
  if ($('#copyCode')) $('#copyCode').addEventListener('click', function () {
    copyText((ST.profile && ST.profile.ref_code) || '');
  });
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
    /* المفضلة جوه اللوحة بتفتح على متجر المسوّق نفسه */
    if (p.ref_code) {
      try {
        Array.prototype.forEach.call(document.querySelectorAll('a[href="wishlist.html"], a[href^="wishlist.html?"]'), function (a) {
          a.setAttribute('href', 'wishlist.html?r=' + encodeURIComponent(p.ref_code));
        });
      } catch (e) {}
    }
    var txt = 'جرّب المنتجات دي من لانج-lang: ' + (link || '');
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

  /* ---------------- كل الطلبات (مش آخر 200) ----------------
     SB.myOrders بيجيب آخر 200 بس؛ الأرقام لازم من الكل، فبنقرا على دفعات
     بنفس جلسة المستخدم وصلاحياته (RLS هي اللي تحكم)، ولو فشل بنرجع لآخر 200
     مع تنبيه ظاهر إن الأرقام جزئية. */
  function mapOrderRow(o) {
    o = o || {};
    return {
      code: o.id ? ('DS-' + o.id) : (o.order_no ? 'DS-' + o.order_no : ''),
      customer_name: o.customer_name, total: o.total, status: o.status,
      created_at: o.created_at,
      items: (Array.isArray(o.items) && o.items.length) ? o.items : [{ name: o.pname, qty: o.qty, price: o.unit_price }],
      mk_confirmed: !!o.mk_confirmed, mk_confirmed_at: o.mk_confirmed_at || null,
      mk_ship_liability: Number(o.mk_ship_liability || 0),
      ship_eta_days: o.ship_eta_days == null ? null : Number(o.ship_eta_days),
      ship_fee: Number(o.ship_fee || 0),
      cashback_mode: o.cashback_mode || 'self', cashback_amount: o.cashback_amount || 0,
      cb_pay_info: o.cb_pay_info || '',
      comm_unit: o.comm_unit == null ? null : (Number(o.comm_unit) || 0),
      pname: o.pname || '', qty: o.qty || 1, unit_price: o.unit_price || 0,
      city: o.city || '', phone: o.customer_phone || '', ref: o.marketer_ref || '',
      commission: o.commission || 0, markup: o.markup || 0, id: o.id || '',
      order_no: o.order_no || null, status_reason: o.status_reason || '',
      address: o.address || '', note: o.note || '', gov: o.gov || o.city || ''
    };
  }
  function fetchAllOrders(ref) {
    var cfg = SB.config || {};
    var sess = (SB.session && SB.session()) || null;
    if (!cfg.url || !cfg.anon || !sess || !sess.access_token || !ref) {
      return Promise.reject(new Error('مفيش جلسة/كود تتبع لقراءة كل الطلبات'));
    }
    var PAGE = 1000, all = [];
    function page(off) {
      var url = cfg.url + '/rest/v1/orders?select=*&marketer_ref=eq.' + encodeURIComponent(ref) +
        '&order=created_at.desc&limit=' + PAGE + '&offset=' + off;
      return fetch(url, { headers: { apikey: cfg.anon, Authorization: 'Bearer ' + sess.access_token } })
        .then(function (r) {
          if (!r.ok) throw new Error('طلبات: HTTP ' + r.status);
          return r.json();
        }).then(function (rows) {
          rows = Array.isArray(rows) ? rows : [];
          all = all.concat(rows.map(mapOrderRow));
          if (rows.length === PAGE && off < 50000) return page(off + PAGE);
          return all;
        });
    }
    return page(0);
  }
  function loadOrdersAll(profile) {
    var ref = profile && profile.ref_code;
    if (!ref) return SB.myOrders().then(function (rows) { ST.ordersPartial = false; return rows || []; });
    return fetchAllOrders(ref).then(function (rows) {
      ST.ordersPartial = false;
      return rows;
    }).catch(function (e) {
      return SB.myOrders().then(function (rows) {
        ST.ordersPartial = true;
        ST.loadErrs.push('مقدرناش نحمّل كل الطلبات (' + ((e && e.message) || e) + ') — الأرقام دي من آخر 200 طلب بس.');
        return rows || [];
      });
    });
  }
  function showLoadErrs() {
    var pane = $('#pane-overview');
    if (!pane) return;
    var box = $('#dashLoadErr');
    if (!ST.loadErrs.length) { if (box) box.hidden = true; return; }
    if (!box) {
      box = document.createElement('div');
      box.id = 'dashLoadErr'; box.className = 'dash-box';
      pane.insertBefore(box, pane.firstChild);
    }
    box.hidden = false;
    box.innerHTML = '<div class="dash-empty">⚠️ ' + ST.loadErrs.map(esc).join('<br>') +
      '<br><button type="button" class="btn btn-soft btn-sm" id="dashLoadRetry" style="margin-top:.5rem">حاول تاني</button></div>';
    var rb = $('#dashLoadRetry');
    if (rb) rb.onclick = function () { location.reload(); };
  }

  /* ---------------- KPIs ---------------- */
  function paintKpis() {
    var p = ST.profile || {}, s = ST.stats || {};
    var count = ST.ordersPartial
      ? (Number(p.orders_count != null ? p.orders_count : (s.orders_count || ST.orders.length)) || 0)
      : ST.orders.length;
    /* المبيعات = قيمة المنتجات بس (من غير الشحن)، وبتستبعد ملغي/مرتجع/لا يرد */
    var sales = ST.orders.reduce(function (a, o) {
      var bad = isCancelled(o.status) || canon(o.status) === 'لا يرد';
      return a + (bad ? 0 : Math.max(0, (Number(o.total) || 0) - (Number(o.ship_fee) || 0)));
    }, 0);
    /* العمولة بتتحسب من الطلبات: المعلّقة = مش متسلّمة، المؤكدة = متسلّمة */
    var pendCalc = 0, earnCalc = 0;
    ST.orders.forEach(function (o) {
      var c = Number(o.commission) || 0;
      if (!c) return;
      if (isCancelled(o.status)) return;
      if (isDelivered(o.status)) earnCalc += c; else pendCalc += c;
    });
    /* مصدر واحد: محفظة السيرفر (my_wallet) للنظرة والمحفظة ومتاح السحب */
    var w = ST.wallet || {};
    var pending = w.pending != null ? Number(w.pending) || 0
      : (pendCalc || Number(p.pending_commission || s.pending || 0) || 0);
    var paid = w.paid != null ? Number(w.paid) || 0 : (Number(p.paid_commission || 0) || 0);
    var earned = w.confirmed != null ? Number(w.confirmed) || 0
      : (earnCalc ? Math.max(0, earnCalc - paid) : (Number(p.confirmed_commission) || 0));
    if ($('#kOrders')) $('#kOrders').textContent = count.toLocaleString('en-US');
    if ($('#kSales')) $('#kSales').textContent = money(sales);
    if ($('#kPending')) $('#kPending').textContent = money(pending);
    if ($('#kEarned')) $('#kEarned').textContent = money(earned);
    if ($('#linkClicks')) $('#linkClicks').textContent = Number(s.clicks != null ? s.clicks : p.clicks_count || 0).toLocaleString('en-US');
    if ($('#wPending')) $('#wPending').textContent = money(pending);
    if ($('#wConfirmed')) $('#wConfirmed').textContent = money(earned);
    if ($('#wPaid')) $('#wPaid').textContent = money(paid);
    if (w.available != null && $('#wAvailable')) $('#wAvailable').textContent = money(w.available);
    if ($('#navOrders')) $('#navOrders').textContent = count;
    if ($('#navOrdersBottom')) $('#navOrdersBottom').textContent = count;
    if ($('#navNotifs')) $('#navNotifs').textContent = ST.notifs.filter(function (n) { return !n.read; }).length;
  }

  /* ---------------- آخر الطلبات ---------------- */
  function paintLatest() {
    var box = $('#latestOrders');
    if (!box) return;
    var rows = ST.orders.slice(0, 6);
    if (!rows.length && ST.loadErrs.length) {
      box.innerHTML = '<div class="dash-empty">⚠️ مقدرناش نحمّل طلباتك — ' + esc(ST.loadErrs[0]) + '</div>';
      return;
    }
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
    var shown = rows.slice(0, 300); /* الأرقام من الكل، والعرض على دفعات عشان الصفحة ما تتقلش */
    var tb = $('#ordTable tbody');
    if (tb) {
      tb.innerHTML = shown.length ? shown.map(function (o) {
        return '<tr class="ord-row" data-ord="' + esc(o.id || o.code || '') + '" title="اضغط للتفاصيل">' +
          '<td dir="ltr" style="text-align:right">' + esc(o.code || '—') + '</td>' +
          '<td>' + esc(o.pname || (o.items && o.items[0] && o.items[0].name) || '—') +
            ((o.items && o.items.length > 1)
              ? '<br><small style="color:#8b92ab">' + esc(o.items.map(function (x) {
                  return (x.name || 'منتج') + ' ×' + (x.qty || 1);
                }).join(' · ').slice(0, 90)) + '</small>'
              : '') + '</td>' +
          '<td>' + esc(o.customer_name || '—') + (o.phone ? '<br><small style="color:#8b92ab">' + esc(o.phone) + '</small>' : '') + '</td>' +
          '<td>' + esc(o.city || '—') + '</td>' +
          '<td><b>' + money(o.total) + '</b></td>' +
          '<td><span class="tag ' + statusClass(o.status) + '">' + esc(statusLabel(o.status)) + '</span>' +
            (o.status_reason ? ' <small class="rsn" title="' + esc(o.status_reason) + '">ⓘ</small>' : '') +
            (o.mk_confirmed
              ? '<br><small style="color:#0f766e; font-weight:900">✔ أكدته بنفسك — الشحن عليك لو مرتجع</small>'
              : (canConfirm(o) ? '<br><button type="button" class="btn btn-brand btn-sm mk-conf" data-mkconfirm="' + esc(o.id) + '">✅ تم التأكيد</button>' : '')) +
          '</td>' +
          '<td>' + fmtDate(o.created_at) + '</td></tr>';
      }).join('') : '<tr><td colspan="7" class="dash-empty">' +
        (ST.loadErrs.length && !ST.orders.length ? '⚠️ مقدرناش نحمّل الطلبات — ' + esc(ST.loadErrs[0]) : 'مفيش طلبات مطابقة.') + '</td></tr>';
    }
    if ($('#ordCount')) $('#ordCount').textContent = 'بنعرض ' + shown.length.toLocaleString('en-US') +
      ' من ' + rows.length.toLocaleString('en-US') + ' طلب مطابق (إجمالي طلباتك ' +
      ST.orders.length.toLocaleString('en-US') + ')' + (rows.length > shown.length ? ' — ابحث أو فلتر عشان توصل لباقي الطلبات' : '');
  }
  $('#ordSearch') && $('#ordSearch').addEventListener('input', function () { ST.ordQuery = this.value.trim(); paintOrders(); });
  $('#ordExport') && $('#ordExport').addEventListener('click', function () {
    var q = ST.ordQuery.toLowerCase();
    var rows = ST.orders.filter(function (o) {
      if (!matchFilter(o, ST.ordFilter)) return false;
      if (!q) return true;
      return (String(o.pname || '') + ' ' + String(o.code || '') + ' ' + String(o.customer_name || '')).toLowerCase().indexOf(q) >= 0;
    });
    if (!rows.length) return toast('مفيش طلبات مطابقة للتصدير');
    var scope = 'النطاق: ' + rows.length + ' طلب' +
      (ST.ordFilter !== 'all' ? ' بحالة «' + ST.ordFilter + '»' : ' (كل الحالات)') +
      (ST.ordQuery ? ' ومطابق لبحث «' + ST.ordQuery + '»' : '') +
      ' — الملف فيه أسماء وأرقام موبايل العملاء.';
    if (!confirm('تصدير طلباتك CSV؟\n' + scope)) return;
    var head = ['الطلب', 'المنتج', 'العميل', 'الموبايل', 'المحافظة', 'الإجمالي', 'الحالة', 'التاريخ'];
    var lines = [head.map(csvCell).join(',')];
    rows.forEach(function (o) {
      lines.push([o.code, o.pname, o.customer_name, o.phone, o.city, o.total, statusLabel(o.status), fmtDate(o.created_at)]
        .map(csvCell).join(','));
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
    if (ST.commsErr && !ST.comms.length) {
      tb.innerHTML = '<tr><td colspan="5" class="dash-empty">⚠️ مقدرناش نحمّل العمولات — ' + esc(ST.commsErr) + '</td></tr>';
      return;
    }
    tb.innerHTML = ST.comms.length ? ST.comms.map(function (c) {
      var cls = c.status === 'confirmed' ? 'ok' : (c.status === 'paid' ? 'info' : (c.status === 'cancelled' ? 'bad' : 'warn'));
      return '<tr><td dir="ltr" style="text-align:right">' + esc(c.order_id || '—') + '</td>' +
        '<td>' + esc(c.type === 'cashback' ? 'كاش باك' : (c.type === 'direct' ? 'عمولة طلب' : (c.type || 'عمولة طلب'))) + '</td>' +
        '<td><b>' + money(c.amount) + '</b></td>' +
        '<td><span class="tag ' + cls + '">' + esc(c.status_ar || c.status) + '</span></td>' +
        '<td>' + fmtDate(c.created_at) + '</td></tr>';
    }).join('') : '<tr><td colspan="5" class="dash-empty">مفيش عمولات مسجلة لحد الآن.</td></tr>';
  }

  /* ---------------- الإشعارات ---------------- */
  function paintNotifs() {
    var box = $('#notifList');
    if (!box) return;
    if (ST.notifsErr && !ST.notifs.length) {
      box.innerHTML = '<div class="dash-empty">⚠️ مقدرناش نحمّل الإشعارات — ' + esc(ST.notifsErr) + '</div>';
      return;
    }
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
    var nm = p.name || md.full_name || '';
    var ph = p.phone || md.phone || '';
    var wa = p.whatsapp || md.whatsapp || '';
    var gov = p.gov || md.gov || '';
    var city = p.city || md.city || '';
    box.className = 'prof-edit';
    box.innerHTML =
      '<div class="prof-item"><span>البريد الإلكتروني</span><b dir="auto">' + esc(p.email || u.email || '—') + '</b></div>' +
      '<div class="prof-item"><span>كود الإحالة</span><b dir="ltr">' + esc(p.ref_code || '—') + '</b></div>' +
      '<div class="prof-item"><span>حالة الحساب</span><b>' + (p.status === 'approved' ? 'مفعّل' : esc(p.status || 'قيد المراجعة')) + '</b></div>' +
      '<label class="prof-field">الاسم بالكامل<input id="pfName" type="text" value="' + esc(nm) + '" placeholder="اسمك زي ما تحب يظهر" /></label>' +
      '<label class="prof-field">رقم الموبايل<input id="pfPhone" type="tel" inputmode="numeric" dir="ltr" maxlength="11" value="' + esc(ph) + '" placeholder="01xxxxxxxxx" /></label>' +
      '<label class="prof-field">رقم الواتساب<input id="pfWa" type="tel" inputmode="numeric" dir="ltr" maxlength="11" value="' + esc(wa) + '" placeholder="01xxxxxxxxx (لو مختلف)" /></label>' +
      '<label class="prof-field">المحافظة<input id="pfGov" type="text" value="' + esc(gov) + '" placeholder="القاهرة" /></label>' +
      '<label class="prof-field">المدينة / المنطقة<input id="pfCity" type="text" value="' + esc(city) + '" placeholder="المعادي" /></label>' +
      '<div class="prof-save"><button type="button" class="btn btn-brand btn-sm" id="pfSave">حفظ بياناتي</button>' +
        '<span class="hint" id="pfState" style="margin:0"></span></div>';

    var btn = $('#pfSave');
    if (btn) btn.onclick = function () {
      var st = $('#pfState');
      var nmV = ($('#pfName') || {}).value || '';
      var phV = (($('#pfPhone') || {}).value || '').replace(/\D/g, '');
      var waV = (($('#pfWa') || {}).value || '').replace(/\D/g, '');
      if (phV && !/^01[0-9]{9}$/.test(phV)) { if (st) st.textContent = 'رقم الموبايل لازم 11 رقم ويبدأ بـ 01'; return; }
      if (waV && !/^01[0-9]{9}$/.test(waV)) { if (st) st.textContent = 'رقم الواتساب لازم 11 رقم ويبدأ بـ 01'; return; }
      btn.disabled = true; btn.textContent = 'بنحفظ…';
      if (st) st.textContent = '';
      SB.saveProfile({ name: nmV, phone: phV, whatsapp: waV, gov: ($('#pfGov') || {}).value || '', city: ($('#pfCity') || {}).value || '' })
        .then(function (row) {
          btn.disabled = false; btn.textContent = 'حفظ بياناتي';
          if (!row) throw new Error('السيرفر ما أكدش الحفظ — جرّب تاني');
          ST.profile = row; paintIdentity(); paintProfile();
          if ($('#pfState')) $('#pfState').textContent = 'اتحفظت ✅';
          toast('بياناتك اتحدثت');
        }).catch(function (x) {
          btn.disabled = false; btn.textContent = 'حفظ بياناتي';
          if (st) st.textContent = 'مقدرناش نحفظ: ' + (x.message || x);
          toast('مقدرناش نحفظ: ' + (x.message || x));
        });
    };
  }

  /* ---------------- الكتالوج (منتجات بعمولتها + طلب مباشر) ---------------- */
  var MCATS = [
    { k: 'home',   l: 'المنزل والمطبخ',     m: ['housewares', 'home', 'المنزل', 'مطبخ', 'kitchen', 'أدوات منزلية'] },
    { k: 'elec',   l: 'إلكترونيات',         m: ['electron', 'إلكترون', 'الكترون', 'تكنولوجيا'] },
    { k: 'beauty', l: 'الصحة والجمال',      m: ['beauty', 'health', 'العناية', 'تجميل', 'صحة'] },
    { k: 'kids',   l: 'مستلزمات الأطفال',   m: ['nursing', 'baby', 'أطفال', 'اطفال', 'رضاعة'] },
    { k: 'fun',    l: 'ألعاب وترفيه',       m: ['entertainment', 'games', 'لعبة', 'ألعاب', 'ترفيه'] },
    { k: 'sport',  l: 'رياضة',              m: ['sport', 'رياض'] },
    { k: 'car',    l: 'مستلزمات السيارات',  m: ['car', 'سيار'] },
    { k: 'acc',    l: 'إكسسوارات وشنط',     m: ['accessor', 'إكسسوار', 'bag', 'شنط', 'حقيب'] },
    { k: 'gift',   l: 'هدايا',              m: ['gift', 'هدايا'] }
  ];
  var MCAT_OTHER = { k: 'other', l: 'أقسام أخرى' };
  /* لينك صفحة المنتج زي ما العميل بيشوفها (بكود المسوّق عشان الطلب يتحسبله) */
  function b64u(v) {
    try {
      return btoa(unescape(encodeURIComponent(String(v))))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch (e) { return ''; }
  }
  function custHref(p, price) {
    var ref = (ST.profile && ST.profile.ref_code) ? String(ST.profile.ref_code) : '';
    var code = p && (p.short_code || p.code) ? String(p.short_code || p.code) : '';
    var href = code ? ('s.html?c=' + encodeURIComponent(code))
                    : (b64u(p.uid) ? ('s.html?p=' + b64u(p.uid)) : 'products.html');
    if (ref) href += '&r=' + encodeURIComponent(ref);
    if (price) href += '&pr=' + encodeURIComponent(price);
    return href;
  }

  function mcatOf(p) {
    var raw = String((p && p.category) || '').toLowerCase();
    if (!raw) return MCAT_OTHER;
    for (var i = 0; i < MCATS.length; i++) {
      for (var j = 0; j < MCATS[i].m.length; j++) {
        if (raw.indexOf(String(MCATS[i].m[j]).toLowerCase()) >= 0) return MCATS[i];
      }
    }
    return MCAT_OTHER;
  }
  function commOf(p) {
    if (!p) return 0;
    var v = (p.commission != null) ? p.commission : p.commission_num;
    if (v != null && !isNaN(Number(v))) return Number(v) || 0;
    return Number(p.commission_num) || 0;
  }
  /* ====== سعر البيع اللي المسوّق بيحدده قبل ما ياخد اللينك ======
     بيتحفظ في المتصفح باسم المنتج + كود المسوّق، وبيتحط في اللينك نفسه (pr / price)
     فكل اللي يفتح اللينك يشوف السعر ده. */
  function mkPriceKey(p) {
    var ref = ((ST.profile && ST.profile.ref_code) || '').toUpperCase();
    return (ref || 'me') + '|' + ((p && (p.uid || p.key)) || '');
  }
  function mkPriceMap() {
    try { return JSON.parse(localStorage.getItem('ds_mk_prices') || '{}') || {}; } catch (e) { return {}; }
  }
  function mkPriceGet(p) {
    var m = mkPriceMap(), v = Number(m[mkPriceKey(p)]) || 0;
    return v > 0 ? Math.round(v) : 0;
  }
  function mkPriceSet(p, v) {
    var m = mkPriceMap(), k = mkPriceKey(p);
    v = Math.round(Number(v) || 0);
    var base = Math.round(priceOf(p));
    if (v > 0 && v >= base && v <= base * 3) m[k] = v; else delete m[k];
    try { localStorage.setItem('ds_mk_prices', JSON.stringify(m)); } catch (e) {}
  }
  /* السعر اللي بيتباع بيه للعميل: اللي المسوّق حدده، ولو مفيش → السعر + العمولة */
  function mkSell(p) {
    var base = Math.round(priceOf(p));
    var v = mkPriceGet(p) || (base + Math.round(commOf(p)));
    return base > 0 ? Math.min(Math.max(v, base), base * 3) : v;
  }
  function sellInBounds(p, v) {
    var base = Math.round(priceOf(p));
    v = Math.round(Number(v) || 0);
    return base > 0 && v >= base && v <= base * 3;
  }
  function prodUnavailable(p) {
    return !p || p.active === false || (p.stock != null && !(Number(p.stock) > 0));
  }

  /* الكاش باك حاجة زيادة ومنفصلة عن العمولة */
  function cbOf(p) { return Number(p && p.cashback) || 0; }
  function priceOf(p) { return Number(p && p.price) || 0; }
  function shortBase() {
    return location.origin + location.pathname.replace(/[^/]*$/, '') + 's.html';
  }
  function shortForProduct(p) { return shortForProductAt(p, mkSell(p)); }
  function shortForProductAt(p, price) {
    var ref = (ST.profile && ST.profile.ref_code) || '';
    var parts = [];
    if (p && p.short_code) parts.push('c=' + encodeURIComponent(p.short_code));
    else if (p && p.uid) parts.push('p=' + encId(p.uid));
    if (ref) parts.push('r=' + encodeURIComponent(ref));
    var pr = Math.round(Number(price) || 0);
    if (pr > 0) parts.push('pr=' + pr);
    return shortBase() + (parts.length ? '?' + parts.join('&') : '');
  }
  function shortForStore() {
    var ref = (ST.profile && ST.profile.ref_code) || '';
    return shortBase() + (ref ? '?r=' + encodeURIComponent(ref) : '');
  }
  function paintTrack() {
    var ref = (ST.profile && ST.profile.ref_code) || '';
    var el = $('#refCodeBig');
    if (el) el.textContent = ref || '—';
    var inp = $('#refShort');
    if (inp) inp.value = ref ? shortForStore() : '';
  }
  function copyText(v) {
    if (!v) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(v).then(function () { toast('اتنسخ ✅'); }).catch(function () { toast(v); });
    } else toast(v);
  }
  /* نسخ أي لينك: قصير (data-scopy = لينك كامل) أو رابط داخلي (data-copy) */
  document.addEventListener('click', function (e) {
    var sm = e.target.closest && e.target.closest('[data-scopy]');
    if (sm) { copyText(sm.getAttribute('data-scopy')); return; }
    var b = e.target.closest && e.target.closest('[data-copy]');
    if (!b) return;
    var href = b.getAttribute('data-copy');
    copyText(/^https?:\/\//i.test(href) ? href
      : location.origin + location.pathname.replace(/[^/]*$/, '') + href);
  });
  function prodHref(p, price) {
    var ref = (ST.profile && ST.profile.ref_code) || '';
    var pr = Math.round(Number(price) || 0);
    return 'product.html?p=' + encId(p.uid) + (ref ? '&ref=' + encodeURIComponent(ref) : '') +
      (pr > 0 ? '&price=' + pr : '');
  }
  function catPicked() { return ST.catKey || 'all'; }
  function catFiltered() {
    var q = (($('#catSearch') || {}).value || '').trim().toLowerCase();
    var key = catPicked();
    var rows = (ST.products || []).filter(function (p) {
      if (key !== 'all' && mcatOf(p).k !== key) return false;
      if (!q) return true;
      var hay = (String(p.name || '') + ' ' + String(p.category || '') + ' ' + String(p.description || '') + ' ' + mcatOf(p).l).toLowerCase();
      return hay.indexOf(q) >= 0;
    });
    var sort = (($('#catSort') || {}).value) || 'comm';
    rows.sort(function (a, b) {
      if (sort === 'cheap') return priceOf(a) - priceOf(b);
      if (sort === 'price') return priceOf(b) - priceOf(a);
      if (sort === 'name') return String(a.name || '').localeCompare(String(b.name || ''), 'ar');
      return (commOf(b) - commOf(a)) || (priceOf(b) - priceOf(a));
    });
    return rows;
  }
  function paintCatKpis(rows) {
    var set = function (id, v) { var el = $(id); if (el) el.textContent = v; };
    set('#mcTotal', (ST.products || []).length || 0);
    set('#navCatalog', (ST.products || []).length || 0);
    var comms = (ST.products || []).map(commOf).filter(function (n) { return n > 0; });
    comms.sort(function (a, b) { return b - a; });
    set('#mcTop', comms.length ? money(comms[0]) : '—');
    var avg = comms.length ? Math.round(comms.reduce(function (a, b) { return a + b; }, 0) / comms.length) : 0;
    set('#mcAvg', comms.length ? money(avg) : '—');
    var fx = $('#mcFixed');
    if (fx) {
      var cs = (ST.products || []).map(commOf).filter(function (n) { return n > 0; })
        .sort(function (a, b) { return a - b; });
      fx.textContent = cs.length ? money(cs[Math.floor(cs.length / 2)]) : '—';
    }
  }
  function paintCatChips() {
    var box = $('#catChips');
    if (!box) return;
    var counts = {};
    (ST.products || []).forEach(function (p) {
      var k = mcatOf(p).k;
      counts[k] = (counts[k] || 0) + 1;
    });
    var items = [{ k: 'all', l: 'كل المنتجات', n: (ST.products || []).length }].concat(
      MCATS.filter(function (c) { return counts[c.k]; }).map(function (c) { return { k: c.k, l: c.l, n: counts[c.k] }; })
    );
    if (counts.other) items.push({ k: 'other', l: MCAT_OTHER.l, n: counts.other });
    var key = catPicked();
    box.innerHTML = items.map(function (c) {
      return '<button type="button" class="chip' + (c.k === key ? ' on' : '') + '" data-ccat="' + c.k + '">' + esc(c.l) + ' <small>(' + c.n + ')</small></button>';
    }).join('');
  }
  function catCard(p) {
    var img = safeUrl((p.images && p.images[0]) || p.image_url || '');
    var comm = commOf(p);
    var price = priceOf(p);
    var stock = p.stock == null ? null : Number(p.stock);
    var inStock = stock == null ? null : stock > 0;
    return '<article class="mcat" data-uid="' + esc(p.uid) + '">' +
      '<div class="mcat-img">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" />' : '<span class="mcat-noimg">L</span>') +
        (inStock === false ? '<em class="mcat-out">خلص</em>' : '') +
        (cbOf(p) > 0 ? '<span class="cb-badge">💚 كاش باك العميل +' + money(cbOf(p)) + '</span>' : '') + '</div>' +
      '<div class="mcat-body">' +
        '<span class="mcat-cat">' + esc(mcatOf(p).l) + '</span>' +
        '<b class="mcat-name" title="' + esc(p.name || 'منتج') + '">' + esc(p.name || 'منتج') + '</b>' +
        '<div class="mcat-money">' +
          '<div><small>السعر الأساسي</small><b>' + money(price) + '</b></div>' +
          '<div class="mcat-comm"><small>عمولتك/قطعة</small><b>' + (comm ? '+' + money(comm) : '—') + '</b></div>' +
          '<div><small>سعر العميل</small><b>' + money(mkSell(p)) + '</b></div>' +
          (cbOf(p) ? '<div class="mcat-comm"><small>كاش باك/قطعة</small><b>+' + money(cbOf(p)) + '</b></div>' : '') +
        '</div>' +
        '<div class="mcat-actions">' +
          (prodUnavailable(p)
            ? '<button type="button" class="btn btn-brand btn-sm" disabled title="المنتج مش متاح للطلب">' + (p.active === false ? 'معطّل' : 'نفد') + '</button>'
            : '<button type="button" class="btn btn-brand btn-sm" data-corder="' + esc(p.uid) + '">اطلب</button>') +
          '<button type="button" class="btn btn-soft btn-sm" data-cview="' + esc(p.uid) + '">التفاصيل</button>' +
          '<button type="button" class="btn btn-soft btn-sm mcat-ic" data-slprice="' + esc(p.uid) + '" title="حدّد السعر وخُد اللينك" aria-label="حدّد السعر وخُد اللينك">🔗</button>' +
          '<a class="btn btn-soft btn-sm mcat-ic" target="_blank" rel="noopener" href="' + esc(custHref(p)) + '" title="افتح صفحة المنتج زي العميل" aria-label="معاينة كعميل">👁️</a>' +
        '</div>' +
      '</div>' +
    '</article>';
  }
  function paintCatalog() {
    var box = $('#catList');
    if (!box) return;
    paintCatKpis();
    paintCatChips();
    if (!(ST.products || []).length) {
      box.innerHTML = '<div class="dash-empty">' + (ST.productsErr
        ? '⚠️ مقدرناش نحمّل المنتجات — ' + esc(ST.productsErr)
        : 'مفيش منتجات متاحة دلوقتي — جرّب تحديث الصفحة بعد شوية.') + '</div>';
      if ($('#catCount')) $('#catCount').textContent = '';
      if ($('#catMore')) $('#catMore').hidden = true;
      return;
    }
    var rows = catFiltered();
    var limit = ST.catLimit || 36;
    var shown = rows.slice(0, limit);
    box.innerHTML = shown.length ? shown.map(catCard).join('')
      : '<div class="dash-empty">مفيش منتجات مطابقة للبحث.</div>';
    if ($('#catMore')) $('#catMore').hidden = rows.length <= limit;
    if ($('#catCount')) {
      $('#catCount').textContent = rows.length
        ? 'بنعرض ' + shown.length + ' من ' + rows.length + ' منتج — الأرقام دي استرشادية، وتقدر تغيّر عمولتك قبل حفظ أي طلب. والكاش باك حاجة زيادة لو اختارته.'
        : '';
    }
  }
  (function bindCatalog() {
    if ($('#catSearch')) $('#catSearch').addEventListener('input', function () { ST.catLimit = 36; paintCatalog(); });
    if ($('#catSort')) $('#catSort').addEventListener('change', function () { ST.catLimit = 36; paintCatalog(); });
    if ($('#catMore')) $('#catMore').addEventListener('click', function () { ST.catLimit = (ST.catLimit || 36) + 36; paintCatalog(); });
    document.addEventListener('click', function (e) {
      var chip = e.target.closest && e.target.closest('[data-ccat]');
      if (chip) { ST.catKey = chip.getAttribute('data-ccat'); ST.catLimit = 36; paintCatalog(); }
    });
  })();

  /* تفاصيل المنتج للمسوّق */
  function findProduct(uid) {
    return (ST.products || []).filter(function (x) { return String(x.uid) === String(uid); })[0];
  }
  function openProdView(uid) {
    var p = findProduct(uid);
    var body = $('#prodViewBody');
    if (!p || !body) return;
    var img = safeUrl((p.images && p.images[0]) || p.image_url || '');
    var comm = commOf(p);
    var price = priceOf(p);
    var stock = p.stock == null ? null : Number(p.stock);
    var href = prodHref(p);
    var rows = [
      ['القسم', mcatOf(p).l],
      ['السعر الأساسي', money(price)],
      ['عمولتك الاسترشادية/قطعة', comm ? '+' + money(comm) : '—'],
      ['سعر البيع للعميل (أساسي + عمولة)', money(price + comm)],
      ['عمولة الأوردر بعد التسليم', money(comm)],
      ['كاش باك القطعة (زيادة)', cbOf(p) ? '+' + money(cbOf(p)) : '—'],
      ['المخزون', stock == null ? 'متاح' : (stock > 0 ? stock + ' قطعة' : 'خلص حاليًا')],
      ['كود اللينك', p.short_code || 'بيتولد تلقائي']
    ];
    var sell = mkSell(p);
    var sellBlock =
      '<div class="pv-sell">' +
        '<div class="pv-sell-head"><b>💰 سعر البيع للعميل</b>' +
          '<small>غيّره براحتك قبل ما تاخد اللينك — السعر بيتحفظ في اللينك وكل واحد يفتحه يشوفه</small></div>' +
        '<div class="pv-sell-row">' +
          '<span class="pv-cur">ج</span>' +
          '<input id="pvSell" type="number" inputmode="numeric" min="' + Math.round(price) + '" max="' + Math.round(price) * 3 + '" step="1" value="' + sell + '" />' +
          '<button type="button" class="btn btn-soft btn-sm" id="pvSellReset">السعر المقترح</button>' +
        '</div>' +
        '<div class="pv-sell-meta">' +
          'سعر الكتالوج <b>' + money(price) + '</b>' +
          ' · عمولتك على القطعة <b id="pvSellMine" class="good">' + money(sell - Math.round(price)) + '</b>' +
          ' · المقترح <b>' + money(Math.round(price) + comm) + '</b>' +
        '</div>' +
        '<div class="pv-linkrow"><input id="pvLink" readonly value="' + esc(shortForProductAt(p, sell)) + '" />' +
          '<button type="button" class="btn btn-brand btn-sm" id="pvCopy">🔗 انسخ اللينك</button></div>' +
        '<p class="pv-hint" id="pvSellWarn" hidden>السعر أقل من سعر الكتالوج — ارفعه شوية.</p>' +
      '</div>';
    body.innerHTML =
      '<div class="pv-top">' +
        '<div class="pv-img">' + (img ? '<img src="' + esc(img) + '" alt="" />' : '<span class="mcat-noimg">L</span>') + '</div>' +
        '<div class="pv-head"><h4>' + esc(p.name || 'منتج') + '</h4><span class="mcat-cat">' + esc(mcatOf(p).l) + '</span>' +
          '<div class="pv-money"><div><small>السعر الأساسي</small><b>' + money(price) + '</b></div>' +
          '<div class="mcat-comm"><small>عمولتك/قطعة</small><b>' + (comm ? '+' + money(comm) : '—') + '</b></div></div>' +
        '</div>' +
      '</div>' +
      sellBlock +
      (p.description ? '<p class="pv-desc">' + esc(String(p.description).slice(0, 400)) + '</p>' : '') +
      rows.map(function (r) { return '<div class="ov-row"><span>' + esc(r[0]) + '</span><b dir="auto">' + esc(r[1]) + '</b></div>'; }).join('') +
      '<div class="ds-sheet-foot">' +
        (prodUnavailable(p)
          ? '<button type="button" class="btn btn-brand" disabled>' + (p.active === false ? 'المنتج معطّل' : 'نفدت الكمية') + '</button>'
          : '<button type="button" class="btn btn-brand" data-corder="' + esc(p.uid) + '">اطلب الأوردر</button>') +
        '<button type="button" class="btn btn-soft" id="pvCopy2">🔗 انسخ اللينك</button>' +
        '<a class="btn btn-soft" id="pvOpen" href="#" target="_blank" rel="noopener">افتح بالسعر ده ↗</a>' +
        '<a class="btn btn-soft" id="pvCust" href="' + esc(custHref(p)) + '" target="_blank" rel="noopener">👁️ زي العميل</a>' +
      '</div>';
    openModal('prodView');
    bindSellBox(p);
  }

  /* تحرير سعر البيع جوه تفاصيل المنتج */
  function bindSellBox(p) {
    var inp = $('#pvSell');
    if (!inp) return;
    var base = Math.round(priceOf(p)), comm = Math.round(commOf(p));
    function refresh() {
      var v = Math.round(Number(inp.value) || 0);
      var sell = v > 0 ? v : mkSell(p);
      /* عمولته على القطعة = السعر اللي حدده - سعر الكتالوج (بحد أقصى ضعف سعر الكتالوج) */
      var mine = Math.min(Math.max(0, sell - base), base * 2);
      var m = $('#pvSellMine');
      if (m) { m.textContent = money(mine); m.className = mine > 0 ? 'good' : ''; }
      var lk = $('#pvLink');
      if (lk) lk.value = shortForProductAt(p, sell);
      var op = $('#pvOpen');
      if (op) op.setAttribute('href', sellInBounds(p, v) ? prodHref(p, sell) : '#');
      var w = $('#pvSellWarn');
      if (w) {
        var low = (v > 0 && v < base), high = (v > base * 3);
        w.hidden = !(low || high);
        w.textContent = low ? 'السعر أقل من سعر الكتالوج — ارفعه شوية.'
          : (high ? 'أقصى سعر ' + money(base * 3) + ' (٣ أضعاف سعر الكتالوج).' : '');
      }
    }
    inp.addEventListener('input', function () {
      mkPriceSet(p, inp.value);
      refresh();
    });
    inp.addEventListener('change', function () {
      mkPriceSet(p, inp.value);
      inp.value = mkSell(p);
      refresh();
      paintCatalog();
    });
    if ($('#pvSellReset')) $('#pvSellReset').onclick = function () {
      mkPriceSet(p, 0);
      inp.value = Math.round(priceOf(p)) + comm;
      refresh();
      paintCatalog();
    };
    var copyNow = function () {
      var v = Math.round(Number(inp.value) || 0);
      if (!sellInBounds(p, v)) {
        refresh();
        toast('السعر لازم يكون بين ' + money(base) + ' و' + money(base * 3) + ' — اللينك ما اتنسخش');
        inp.focus(); inp.select && inp.select();
        return;
      }
      mkPriceSet(p, v);
      copyText(shortForProductAt(p, v));
    };
    if ($('#pvCopy')) $('#pvCopy').onclick = copyNow;
    if ($('#pvCopy2')) $('#pvCopy2').onclick = copyNow;
    refresh();
  }

  function orderFromProduct(uid) {
    var p = findProduct(uid);
    if (!p) return;
    if (prodUnavailable(p)) return toast(p.active === false ? 'المنتج ده معطّل ومش متاح للطلب' : 'المنتج ده نفدت كميته ومش متاح للطلب');
    closeModal('prodView');
    var sell = mkSell(p), base = Math.round(priceOf(p));
    openOrderDialog({ name: p.name || '', price: sell, markup: 0, uid: p.uid,
      base: base, catalogComm: commOf(p),
      commission: Math.max(0, sell - base), cashback: cbOf(p),
      image_url: safeUrl((p.images && p.images[0]) || p.image_url || '') });
  }
  document.addEventListener('click', function (e) {
    var o = e.target.closest && e.target.closest('[data-corder]');
    if (o) { orderFromProduct(o.getAttribute('data-corder')); return; }
    var v = e.target.closest && e.target.closest('[data-cview]');
    if (v) { openProdView(v.getAttribute('data-cview')); return; }
    var sp = e.target.closest && e.target.closest('[data-slprice]');
    if (sp) { openProdView(sp.getAttribute('data-slprice')); setTimeout(function () { var i = $('#pvSell'); if (i) { i.focus(); i.select && i.select(); } }, 150); return; }
    var card = e.target.closest && e.target.closest('.mcat');
    if (card && !e.target.closest('button') && !e.target.closest('a')) openProdView(card.getAttribute('data-uid'));
  });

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
    var n = Math.max(0, Number(($('#cOrders') || {}).value) || 0);
    var pr = Math.max(0, Number(($('#cPrice') || {}).value) || 0);
    var cm = Math.max(0, Number(($('#cComm') || {}).value) || 0);
    var dv = Number(($('#cDeliv') || {}).value) || 0;
    if (dv < 0) dv = 0; if (dv > 100) dv = 100;
    var delivered = n * dv / 100;
    var sales = delivered * pr;
    var comm = delivered * cm;
    var set = function (id, v) { var el = $(id); if (el) el.textContent = v; };
    set('#cDelivered', Math.round(delivered).toLocaleString('en-US'));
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
      if (o.orders) $('#cOrders') && ($('#cOrders').value = Math.max(0, Number(o.orders) || 0));
      if (o.price) $('#cPrice') && ($('#cPrice').value = Math.max(0, Number(o.price) || 0));
      if (o.comm) $('#cComm') && ($('#cComm').value = Math.max(0, Number(o.comm) || 0));
      if (o.deliv) $('#cDeliv') && ($('#cDeliv').value = Math.min(100, Math.max(0, Number(o.deliv) || 0)));
      paintCalc(false);
    };
    apply(saved);
    if (!saved) {
      try {
        SB.myCalc && SB.myCalc().then(function (o) {
          if (o && (Number(o.orders) || Number(o.price) || Number(o.comm) || Number(o.deliv))) apply(o);
        }).catch(function (e) { toast('مقدرناش نحمّل الحاسبة المحفوظة: ' + ((e && e.message) || e)); });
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
    var dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var weekStart = new Date(dayStart); weekStart.setDate(dayStart.getDate() - dayStart.getDay()); /* الأسبوع من الأحد */
    var monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    os.forEach(function (o) {
      var d = new Date(o.created_at);
      if (!isNaN(d)) {
        if (d >= dayStart) day++;
        if (d >= weekStart) week++;
        if (d >= monthStart) month++;
      }
      if (!isCancelled(o.status) && canon(o.status) !== 'لا يرد') {
        sales += Math.max(0, (Number(o.total) || 0) - (Number(o.ship_fee) || 0));
      }
      if (isDelivered(o.status)) deliv++;
      if (isConfirmed(o.status)) conf++;
    });
    var p = ST.profile || {}, w = ST.wallet || {};
    var confirmed = w.confirmed != null ? Number(w.confirmed) || 0 : (Number(p.confirmed_commission || 0) || 0);
    var paid = w.paid != null ? Number(w.paid) || 0 : (Number(p.paid_commission || 0) || 0);
    var set = function (id, v) { var el = $(id); if (el) el.textContent = v; };
    set('#rToday', day.toLocaleString('en-US'));
    set('#rWeek', week.toLocaleString('en-US'));
    set('#rMonth', month.toLocaleString('en-US'));
    set('#rAll', (ST.ordersPartial && Number(p.orders_count) ? Number(p.orders_count) : os.length).toLocaleString('en-US'));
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
      set('#tCount', rows.length.toLocaleString('en-US'));
      set('#tOrders', o.toLocaleString('en-US'));
      set('#tDelivered', d.toLocaleString('en-US'));
      set('#tComm', money(c));
      tb.innerHTML = rows.length ? rows.map(function (r) {
        return '<tr><td>' + esc(r.name || r.email || '—') + '</td><td dir="ltr" style="text-align:right">' + esc(r.ref || '—') + '</td>' +
          '<td><b>' + (Number(r.orders) || 0).toLocaleString('en-US') + '</b></td>' +
          '<td>' + (Number(r.delivered) || 0).toLocaleString('en-US') + '</td>' +
          '<td><b>' + money(r.commission) + '</b></td></tr>';
      }).join('') : '<tr><td colspan="5" class="dash-empty">مفيش مسوّقين تحتك لحد الآن — ابعتلهم رابط التسجيل بتاعك.</td></tr>';
    }).catch(function () {
      tb.innerHTML = '<tr><td colspan="5" class="dash-empty">مقدرناش نحمّل بيانات الفريق.</td></tr>';
    });
  }

  /* ---------------- أيقونات السلة/المفضلة/الإشعارات فوق ---------------- */
  /* رسم قائمة الإشعارات جوه البوب */
  function notifWhen(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d.getTime())) return '';
    var mins = Math.round((Date.now() - d.getTime()) / 60000);
    if (mins < 1) return 'دلوقتي';
    if (mins < 60) return 'قبل ' + mins.toLocaleString('en-US') + ' دقيقة';
    if (mins < 1440) return 'قبل ' + Math.round(mins / 60).toLocaleString('en-US') + ' ساعة';
    return d.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' });
  }
  /* لينك الإشعار: من القاعدة لو موجود، وإلا من نوع الإشعار */
  function notifHref(n) {
    if (!n) return '';
    var l = safeUrl(n.link);
    if (l) return l;
    var t = String((n.title || '') + ' ' + (n.body || ''));
    if (/سحب|محفظة|تحويل|بونص/.test(t)) return 'marketer.html#wallet';
    if (/منتج|كتالوج/.test(t)) return 'marketer.html#catalog';
    if (/طلب|أوردر|اوردر|شحن|حالة/.test(t)) return 'marketer.html#orders';
    return 'marketer.html#overview';
  }
  function renderNotifPop(pop) {
    if (!pop) return;
    var list = ST.notifs || [];
    pop.innerHTML = '<div class="np-head">الإشعارات' +
      ((ST.notifs || []).some(function (n) { return !n.read; })
        ? ' <button type="button" class="btn btn-soft btn-sm" data-nall>تعليم الكل كمقروء</button>' : '') +
      '</div><div class="np-body">' +
      (ST.notifsErr ? '<div class="dash-empty" style="padding:1rem">⚠️ مقدرناش نحدّث الإشعارات — ' + esc(ST.notifsErr) + '</div>' : '') +
      (list.length ? list.slice(0, 12).map(function (n, i) {
        return '<button type="button" class="np-item' + (n.read ? '' : ' new') + '" data-ni="' + i + '">' +
          '<b>' + esc(n.title || 'إشعار') + '</b>' +
          '<span>' + esc(String(n.body || '').slice(0, 80)) + '</span>' +
          '<i class="np-when">' + esc(notifWhen(n.created_at)) + '</i></button>';
      }).join('') : '<div class="dash-empty" style="padding:1rem">مفيش إشعارات جديدة.</div>') +
      '</div>';
  }
  /* الضغط على إشعار → يعرض محتواه كامل */
  function renderNotifDetail(pop, idx) {
    var n = (ST.notifs || [])[idx];
    if (!pop || !n) return;
    pop.innerHTML = '<div class="np-head np-head2"><button type="button" class="np-back" data-nb aria-label="رجوع">›</button>' +
      '<span>تفاصيل الإشعار</span></div>' +
      '<div class="np-body np-detail">' +
        '<b class="np-t">' + esc(n.title || 'إشعار') + '</b>' +
        '<i class="np-when">' + esc(notifWhen(n.created_at)) + '</i>' +
        '<p class="np-full">' + esc(String(n.body || 'مفيش تفاصيل إضافية.')).replace(/\n/g, '<br>') + '</p>' +
        '<div class="np-acts">' +
          (notifHref(n) ? '<a class="btn btn-brand btn-sm np-go" href="' + esc(notifHref(n)) + '">افتح الصفحة ‹</a>' : '') +
          '<button type="button" class="btn btn-soft btn-sm np-ok" data-nb>تم</button>' +
        '</div>' +
      '</div>';
  }

  /* الإشعارات: تعليم كمقروءة + تحديث كل دقيقة */
  function markNotifsRead() {
    var unread = (ST.notifs || []).filter(function (n) { return !n.read; });
    if (!unread.length || !SB.notifsRead) return;
    SB.notifsRead().then(function () {
      ST.notifsErr = '';
      (ST.notifs || []).forEach(function (n) { n.read = true; });
      var nb = $('#notifBadge');
      if (nb) { nb.textContent = ''; nb.classList.remove('on'); }
      if ($('#navNotifs')) $('#navNotifs').textContent = '';
      renderNotifPop($('#notifPop'));
      paintNotifs();
    }).catch(function (e) { toast('مقدرناش نعلّم الإشعارات مقروءة: ' + ((e && e.message) || e)); });
  }
  function refreshNotifs() {
    if (!SB.myNotifs || !SB.user()) return;
    SB.myNotifs().then(function (rows) {
      var before = (ST.notifs || []).filter(function (n) { return !n.read; }).length;
      ST.notifsErr = '';
      ST.notifs = rows || [];
      var after = ST.notifs.filter(function (n) { return !n.read; }).length;
      var nb = $('#notifBadge');
      if (nb) { nb.textContent = after ? after.toLocaleString('en-US') : ''; nb.classList.toggle('on', after > 0); }
      if ($('#navNotifs')) $('#navNotifs').textContent = after ? String(after) : '';
      var pop = $('#notifPop');
      if (pop && !pop.hidden) renderNotifPop(pop);
      if (after > before) toast('عندك إشعار جديد 🔔');
      paintNotifs();
    }).catch(function (e) {
      ST.notifsErr = (e && e.message) || String(e);
      paintNotifs();
      var pop2 = $('#notifPop');
      if (pop2 && !pop2.hidden) renderNotifPop(pop2);
    });
  }

  function paintTopWidgets() {
    var cartN = 0, wishN = 0;
    try {
      var c = JSON.parse(localStorage.getItem('ds_cart') || '[]') || [];
      cartN = c.reduce(function (s, i) { return s + (Number(i.qty) || 1); }, 0);
      wishN = (JSON.parse(localStorage.getItem('ds_wish') || '[]') || []).length;
    } catch (e) {}
    var cb = $('#cartBadge'), wb = $('#wishBadge'), nb = $('#notifBadge');
    if (cb) { cb.textContent = cartN ? cartN.toLocaleString('en-US') : ''; cb.classList.toggle('on', cartN > 0); }
    if (wb) { wb.textContent = wishN ? wishN.toLocaleString('en-US') : ''; wb.classList.toggle('on', wishN > 0); }
    var unread = (ST.notifs || []).filter(function (n) { return !n.read; }).length;
    if (nb) { nb.textContent = unread ? unread.toLocaleString('en-US') : ''; nb.classList.toggle('on', unread > 0); }

    var btn = $('#notifBtn'), pop = $('#notifPop');
    if (btn && pop) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        pop.hidden = !pop.hidden;
        if (!pop.hidden) renderNotifPop(pop); /* الفتح وحده لا يعلّم الكل مقروءًا */
      });
      pop.addEventListener('click', function (e) {
        var all = e.target.closest ? e.target.closest('[data-nall]') : null;
        if (all) { markNotifsRead(); return; }
        var back = e.target.closest ? e.target.closest('[data-nb]') : null;
        if (back) { renderNotifPop(pop); return; }
        var it = e.target.closest ? e.target.closest('[data-ni]') : null;
        if (!it) return;
        var i = Number(it.getAttribute('data-ni'));
        renderNotifDetail(pop, i);
        var n = (ST.notifs || [])[i];
        if (n && n.id && !n.read && SB.notifsRead) {
          SB.notifsRead(n.id).then(function () {
            n.read = true;
            var un = (ST.notifs || []).filter(function (x) { return !x.read; }).length;
            var nb2 = $('#notifBadge');
            if (nb2) { nb2.textContent = un ? un.toLocaleString('en-US') : ''; nb2.classList.toggle('on', un > 0); }
            paintNotifs();
          }).catch(function (err) { toast('مقدرناش نعلّم الإشعار مقروء: ' + ((err && err.message) || err)); });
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
    }).catch(function (e) {
      var err = $('#ofErr');
      if (err) err.textContent = '⚠️ مقدرناش نحمّل أسعار الشحن — ' + ((e && e.message) || e);
      throw e;
    });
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
  function curLine() {
    var qty = Math.max(1, parseInt(($('#ofQty') || {}).value, 10) || 1);
    var prod = Number(($('#ofPrice') || {}).value) || 0;
    var name = (($('#ofName') || {}).value || '').trim();
    var pre = ST.ordPre || {};
    /* سعر العميل = سعر الكتالوج + عمولة المسوّق. تعديل أيٍّ منهما يحدّث الآخر
       (مزامنة في مستمعات الإدخال)، فلا تُضاف الزيادة مرتين على العميل. */
    var sug = Number(pre.catalogComm != null ? pre.catalogComm : pre.commission) || 0;
    var raw = ($('#ofComm') || {}).value;
    var comm = (raw == null || String(raw).trim() === '') ? (Number(pre.commission) || 0)
      : Math.max(0, Number(raw) || 0);
    var unit = prod;
    var extra = Math.max(0, comm - sug);
    var cbUnit = Number(pre.cashback) || 0;
    if (!name && !unit) return null;
    var line;
    try { line = SB.qtyLine(unit, qty); } catch (e) { line = { total: unit * qty, save: 0 }; }
    return {
      uid: pre.uid || '', image_url: pre.image_url || '', name: name || 'منتج',
      cbMode: (($('#ofCashMode') || {}).value || 'self'),
      qty: qty, price: unit, prod: prod, base: sug, commUnit: comm, markup: extra, cbUnit: cbUnit,
      goods: Number(line.total) || 0, save: Number(line.save) || 0,
      markupTotal: extra * qty, commTotal: comm * qty, cbTotal: cbUnit * qty
    };
  }
  function ordList() {
    var out = (ST.ordItems || []).slice();
    var c = curLine();
    if (c) out.push(c);
    return out;
  }
  function ordTotals() {
    var gov = ($('#ofGov') || {}).value || '';
    var ship = shipOf(gov);
    var list = ordList();
    var goods = 0, save = 0, markup = 0, comm = 0, cb = 0, qtyTotal = 0, baseTotal = 0;
    list.forEach(function (l) {
      goods += l.goods; save += l.save; markup += l.markupTotal;
      comm += l.commTotal; cb += l.cbTotal; qtyTotal += l.qty; baseTotal += l.base * l.qty;
    });
    var mode = (($('#ofCashMode') || {}).value || 'self');
    var discount = list.reduce(function (a, l) {
      return a + ((l.cbMode || mode) === 'discount' ? l.cbTotal : 0);
    }, 0);
    return { list: list, count: list.length, qty: qtyTotal || 1, base: baseTotal,
             ship: ship, goods: goods, save: save, markup: markup, comm: comm, cb: cb,
             mode: mode, discount: discount,
             total: Math.max(0, goods + ship - discount) };
  }
  function paintOrdItems() {
    var box = $('#ofItems');
    if (!box) return;
    var its = ST.ordItems || [];
    box.innerHTML = its.length ? its.map(function (l, i) {
      return '<div class="of-item"><span>' + esc(l.name) + ' × ' + l.qty + '</span>' +
        '<b>' + money(l.goods) + '</b>' +
        '<button type="button" data-oix="' + i + '" aria-label="حذف المنتج">✕</button></div>';
    }).join('') : '<p class="hint" style="margin:0">لو العميل طالب أكتر من منتج: اختار المنتج التاني واضغط «أضف المنتج الحالي» — كلهم بيتسجلوا في أوردر واحد والشحن مرة واحدة.</p>';
  }
  function paintOrdSum() {
    var box = $('#ofSum');
    if (!box) return;
    var t = ordTotals();
    var ln = curLine();
    box.innerHTML =
      (t.count > 1 ? '<div class="of-sum-row"><span>عدد المنتجات في الأوردر</span><b>' + t.count + '</b></div>' : '') +
      '<div class="of-sum-row"><span>قيمة المنتجات (بسعر العميل)' + (t.save ? ' <small>(بعد خصم ' + money(t.save) + ' للكمية)</small>' : '') + '</span><b>' + money(t.goods) + '</b></div>' +
      (ln ? '<div class="of-sum-row"><span>عمولتك على القطعة <small>(استرشادية من الإدارة)</small></span><b class="ok">' + money(ln.commUnit) + '</b></div>' : '') +
      (t.markup ? '<div class="of-sum-row"><span>زيادة على سعر العميل <small>(فرق العمولة اللي زوّدته)</small></span><b class="ok">+' + money(t.markup) + '</b></div>' : '') +
      '<div class="of-sum-row"><span>سعر الشحن <small>(مرة واحدة لكل الأوردر)</small>' + (t.ship ? '' : ' <small>(اختار المحافظة)</small>') + '</span><b>' + money(t.ship) + '</b></div>' +
      '<div class="of-sum-row"><span>عمولتك الكلية <small>(بتتأكد بعد التسليم)</small></span><b class="ok">' + money(t.comm) + '</b></div>' +
      (t.cb
        ? (t.mode === 'discount'
            ? '<div class="of-sum-row"><span>خصم كاش باك على الأوردر</span><b class="ok">-' + money(t.discount) + '</b></div>'
            : (t.mode === 'customer'
                ? '<div class="of-sum-row"><span>كاش باك بيروح للعميل <small>(بعد 14 يوم من التسليم)</small></span><b class="ok">' + money(t.cb) + '</b></div>'
                : '<div class="of-sum-row"><span>كاش باك ليك في المحفظة <small>(بيتاح بعد 14 يوم من التسليم)</small></span><b class="ok">+' + money(t.cb) + '</b></div>'))
        : '<div class="of-sum-row"><span>كاش باك المنتج</span><b>—</b></div>') +
      '<div class="of-sum-row total"><span>الإجمالي</span><b>' + money(t.total) + '</b></div>';
  }
  function syncCbPay() {
    var box = $('#ofCbPayBox');
    if (!box) return;
    var mode = (($('#ofCashMode') || {}).value) || 'self';
    box.hidden = mode !== 'customer';
    if (box.hidden && $('#ofCbPay')) $('#ofCbPay').value = '';
  }
  function resetOrderLine() {
    ST.ordPre = null;
    ['#ofName', '#ofPrice', '#ofComm'].forEach(function (sel) { var el = $(sel); if (el) el.value = ''; });
    /* وجهة الكاش باك وبيانات استلامه تخص الأوردر كله: لا تُصفَّر عند إضافة بند */
    if (!(ST.ordItems || []).length) {
      if ($('#ofCbPay')) $('#ofCbPay').value = '';
      if ($('#ofCashMode')) $('#ofCashMode').value = 'self';
    }
    syncCbPay();
    if ($('#ofQty')) $('#ofQty').value = 1;
    if ($('#ofProdSel')) $('#ofProdSel').value = '';
    var pb = $('#ofProd');
    if (pb) { pb.hidden = true; pb.innerHTML = ''; }
  }
  function openOrderDialog(pre) {
    if (window.EG) {
      fillGov($('#ofGov'), '');
      fillCity($('#ofCity'), '');
    }
    ST.ordItems = [];
    resetOrderLine();
    if ($('#ofCust')) $('#ofCust').value = '';
    if ($('#ofPhone')) $('#ofPhone').value = '';
    if ($('#ofAddr')) $('#ofAddr').value = '';
    if ($('#ofNote')) $('#ofNote').value = '';
    if ($('#ofErr')) $('#ofErr').textContent = '';
    /* تعبئة مسبقة لما المسوّق يطلب من الكتالوج */
    if (pre && typeof pre === 'object' && pre.name) {
      ST.ordPre = pre;
      if ($('#ofName')) $('#ofName').value = pre.name;
      if ($('#ofPrice') && pre.price != null) $('#ofPrice').value = Math.round(Number(pre.price) || 0);
      if ($('#ofComm')) $('#ofComm').value = pre.commission == null ? '' : Math.round(Number(pre.commission) || 0);
      syncCbPay();
    }
    var pb = $('#ofProd');
    if (pb) {
      if (pre && pre.name) {
        pb.hidden = false;
        pb.innerHTML = (pre.image_url ? '<img src="' + esc(pre.image_url) + '" alt="" />' : '') +
          '<div><b>' + esc(pre.name) + '</b><small>سعر القطعة ' + money(pre.price) +
          (Number(pre.commission) ? ' · عمولة استرشادية/قطعة +' + money(pre.commission) : '') +
          (Number(pre.cashback) ? ' · كاش باك/قطعة +' + money(pre.cashback) : '') + '</small></div>';
      } else {
        pb.hidden = true; pb.innerHTML = '';
      }
    }
    paintOrderPicks();
    paintOrdItems();
    if ($('#ofProdSearch')) $('#ofProdSearch').value = '';
    loadShip().then(paintOrdSum).catch(function () { paintOrdSum(); });
    paintOrdSum();
    openModal('ordDialog');
    setTimeout(function () {
      var f = (pre && pre.name) ? $('#ofCust') : $('#ofName');
      f && f.focus();
    }, 120);
  }
  $('#newOrderBtn') && $('#newOrderBtn').addEventListener('click', openOrderDialog);
  $('#newOrderBtn2') && $('#newOrderBtn2').addEventListener('click', openOrderDialog);
  ['#ofQty', '#ofPrice', '#ofComm'].forEach(function (sel) {
    var el = $(sel);
    if (el) el.addEventListener('input', paintOrdSum);
  });
  /* مزامنة سعر العميل والعمولة حول سعر الكتالوج الأساسي */
  if ($('#ofPrice')) $('#ofPrice').addEventListener('input', function () {
    var pre = ST.ordPre || {};
    if (pre.base != null && $('#ofComm')) {
      $('#ofComm').value = Math.max(0, Math.round((Number(this.value) || 0) - Number(pre.base)));
      paintOrdSum();
    }
  });
  if ($('#ofComm')) $('#ofComm').addEventListener('input', function () {
    var pre = ST.ordPre || {};
    if (pre.base != null && $('#ofPrice')) {
      $('#ofPrice').value = Math.round(Number(pre.base) + Math.max(0, Number(this.value) || 0));
      paintOrdSum();
    }
  });
  $('#ofGov') && $('#ofGov').addEventListener('change', function () {
    fillCity($('#ofCity'), this.value, '');
    paintOrdSum();
  });
  $('#ofCashMode') && $('#ofCashMode').addEventListener('change', function () {
    /* تغيير الوجهة يطبق على كل بنود الأوردر باتساق */
    (ST.ordItems || []).forEach(function (l) { l.cbMode = this.value; }.bind(this));
    syncCbPay(); paintOrdSum();
  });
  $('#ofAddItem') && $('#ofAddItem').addEventListener('click', function () {
    var c = curLine();
    if (!c || !(($('#ofName') || {}).value || '').trim()) return toast('اختار منتج أو اكتب اسمه الأول');
    if (!c.price) return toast('اكتب سعر القطعة');
    ST.ordItems = (ST.ordItems || []).concat([c]);
    resetOrderLine();
    paintOrdItems();
    paintOrdSum();
    toast('اتضاف — اختار المنتج اللي بعده');
  });
  $('#ofItems') && $('#ofItems').addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-oix]');
    if (!b) return;
    ST.ordItems.splice(Number(b.getAttribute('data-oix')), 1);
    paintOrdItems();
    paintOrdSum();
  });
  $('#ordForm') && ($('#ordForm').onsubmit = function (e) {
    e.preventDefault();
    var err = $('#ofErr');
    err.textContent = '';
    var t = ordTotals();
    var list = t.list;
    var cust = (($('#ofCust') || {}).value || '').trim();
    var phone = (($('#ofPhone') || {}).value || '').trim().replace(/\s|-/g, '');
    var gov = ($('#ofGov') || {}).value || '';
    var city = ($('#ofCity') || {}).value || '';
    var addr = (($('#ofAddr') || {}).value || '').trim();
    var note = (($('#ofNote') || {}).value || '').trim();
    if (!list.length) return (err.textContent = 'اختار منتج واحد على الأقل');
    if (!list.every(function (l) { return l.price > 0; })) return (err.textContent = 'اكتب سعر القطعة');
    if (cust.length < 3) return (err.textContent = 'اكتب اسم العميل');
    if (!/^01[0-9]{9}$/.test(phone)) return (err.textContent = 'موبايل العميل لازم 11 رقم ويبدأ بـ 01');
    if (!gov) return (err.textContent = 'اختار المحافظة');
    var payInfo = (($('#ofCbPay') || {}).value || '').trim();
    if (t.mode === 'customer' && payInfo.length < 4) {
      return (err.textContent = 'اكتب رقم المحفظة أو انستا باي اللي العميل هيستلم عليه الكاش باك');
    }
    var btn = $('#ofSave');
    btn.disabled = true; btn.textContent = 'بنحفظ…';
    var group = 'G' + Date.now().toString(36).toUpperCase();
    var itemsJson = list.map(function (l) {
      return { name: l.name, qty: l.qty, price: l.price, uid: l.uid || '', markup: l.markup || 0,
               comm_unit: l.commUnit || 0, cashback: l.cbTotal || 0,
               cashback_mode: l.cbMode || t.mode,
               cb_pay_info: (l.cbMode || t.mode) === 'customer' ? payInfo : null };
    });
    /* أوردر واحد فيه كل منتجات العميل — الشحن بيتحسب مرة واحدة بس */
    var first = list[0] || {};
    var headName = list.length === 1
      ? first.name
      : (first.name + ' + ' + (list.length - 1) + ' منتج تاني');
    var units = list.reduce(function (a, l) { return a + (Number(l.qty) || 1); }, 0) || 1;
    var one = SB.createOrder({
      key: first.uid || '', product_id: first.uid || '', image_url: first.image_url || null,
      name: headName, qty: units,
      price: Math.round((t.goods / units) * 100) / 100,
      total: t.total,
      shipping: t.ship, markup: t.markup || 0, commission: t.comm || 0,
      comm_unit: list.length === 1 ? (first.commUnit || 0) : null,
      cashback_amount: t.cb, cashback_mode: t.mode,
      cb_pay_info: t.mode === 'customer' ? payInfo : null,
      order_group: group, items: itemsJson,
      customer_name: cust, phone: phone, gov: gov, city: city,
      address: addr, note: note, ref: (ST.profile && ST.profile.ref_code) || ''
    });
    one.then(function () {
      btn.disabled = false; btn.textContent = 'حفظ الأوردر';
      closeModal('ordDialog');
      ST.ordItems = [];
      toast('اتسجل الأوردر ✅');
      refreshOrders();
    }).catch(function (x) {
      btn.disabled = false; btn.textContent = 'حفظ الأوردر';
      err.textContent = 'مقدرناش نحفظ: ' + (x.message || x);
    });
  });

  function refreshOrders() {
    loadOrdersAll(ST.profile).then(function (rows) {
      ST.orders = rows || [];
      showLoadErrs();
      paintKpis(); paintLatest(); paintOrders(); paintReports(); paintWallet();
    }).catch(function (e) {
      ST.loadErrs = ['مقدرناش نحدّث الطلبات: ' + ((e && e.message) || e)];
      showLoadErrs(); paintLatest(); paintOrders();
      toast('مقدرناش نحدّث الطلبات — شوف التنبيه فوق');
    });
  }

  /* ---------------- تفاصيل الأوردر (بسبب الإلغاء/المرتجع) ---------------- */
  function viewOrder(id) {
    var o = ST.orders.filter(function (x) { return String(x.id || x.code || '') === String(id); })[0];
    var body = $('#ordViewBody');
    if (!o || !body) return;
    var its = (Array.isArray(o.items) && o.items.length) ? o.items : [];
    var itsTxt = its.length
      ? its.map(function (x) { return (x.name || 'منتج') + ' ×' + (x.qty || 1); }).join(' · ')
      : '';
    var rows = [
      ['رقم الطلب', o.code || '—'],
      ['المنتج', o.pname || '—'],
      ['منتجات الأوردر', itsTxt || '—'],
      ['الكمية', o.qty || 1],
      ['العميل', (o.customer_name || '—') + (o.phone ? ' · ' + o.phone : '')],
      ['المحافظة', o.city || o.gov || '—'],
      ['العنوان', o.address || '—'],
      ['الإجمالي', money(o.total)],
      ['العمولة', money(o.commission)],
      ['الشحن', money(o.ship_fee)],
      ['الحالة', statusLabel(o.status)],
      ['تأكيد المسوّق', o.mk_confirmed ? 'تم — بدون تأكيد مع العميل' : '—'],
      ['مسؤولية الشحن', o.mk_confirmed ? money(o.mk_ship_liability) + ' عليك لو العميل مستلمش' : '—'],
      ['مدة الشحن', o.ship_eta_days ? o.ship_eta_days + ' يوم' : '—'],
      ['التاريخ', fmtDate(o.created_at)]
    ];
    body.innerHTML = rows.map(function (r) {
      return '<div class="ov-row"><span>' + esc(r[0]) + '</span><b dir="auto">' + esc(r[1]) + '</b></div>';
    }).join('') +
      (o.status_reason ? '<div class="ov-reason"><b>سبب ' + esc(canon(o.status)) + '</b><p>' + esc(o.status_reason) + '</p></div>' : '') +
      (o.note ? '<div class="ov-note"><b>ملاحظات</b><p>' + esc(o.note) + '</p></div>' : '');
    openModal('ordView');
  }
  /* ---------------- تأكيد المسوّق للأوردر (بدون تأكيد العميل) ---------------- */
  function canConfirm(o) {
    return !o.mk_confirmed && canon(o.status) === 'قيد التأكيد';
  }
  function openMkConfirm(id) {
    var o = ST.orders.filter(function (x) { return String(x.id || x.code || '') === String(id); })[0];
    if (!o || !canConfirm(o)) return;
    ST.mkConfirmId = o.id;
    var box = $('#mkConfirmInfo');
    var ship = Number(o.ship_fee) || 0;
    if (box) {
      box.innerHTML =
        '<div class="ov-row"><span>الطلب</span><b dir="ltr">' + esc(o.code || ('#' + o.id)) + '</b></div>' +
        '<div class="ov-row"><span>المنتج</span><b dir="auto">' + esc(o.pname || '—') + '</b></div>' +
        '<div class="ov-row"><span>العميل</span><b dir="auto">' + esc(o.customer_name || '—') + (o.phone ? ' · ' + esc(o.phone) : '') + '</b></div>' +
        '<div class="ov-row"><span>الشحن</span><b>' + money(ship) + '</b></div>';
    }
    var warn = $('#mkConfirmWarn');
    if (warn) {
      warn.innerHTML =
        '<b>⚠️ اقرا ده قبل ما تأكد:</b>' +
        '<br>• لو أكدت الأوردر، <b>قيمة الشحن ' + money(ship) + ' هتتخصم منك</b> لو العميل مستلمش الطلب.' +
        '<br>• الأوردر هيطلع <b>بدون تأكيد مع العميل</b> (مش هنكلمه يتأكد).' +
        '<br>• مدة الشحن بتقل <b>يوم واحد</b> عشان تطلع أسرع.' +
        '<br>• لما تدوس «فهمت خلاص» الأوردر بيتسجل مؤكد و<b>الأدمن بيوصله إشعار</b>.';
    }
    openModal('mkConfirmDlg');
  }
  /* لازم يكون قبل مستمع صف الطلب عشان مانفتحش صفحة التفاصيل */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-mkconfirm]');
    if (!b) return;
    e.preventDefault();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    e.stopPropagation();
    openMkConfirm(b.getAttribute('data-mkconfirm'));
  });
  $('#mkConfirmGo') && ($('#mkConfirmGo').onclick = function () {
    var id = ST.mkConfirmId;
    if (!id) return;
    var btn = $('#mkConfirmGo');
    btn.disabled = true; btn.textContent = 'بنأكد…';
    SB.marketerConfirmOrder(id).then(function () {
      btn.disabled = false; btn.textContent = 'فهمت خلاص ✅ أكد الأوردر';
      closeModal('mkConfirmDlg');
      toast('الأوردر اتأكد ✅ والأدمن وصله إشعار');
      refreshOrders();
    }).catch(function (x) {
      btn.disabled = false; btn.textContent = 'فهمت خلاص ✅ أكد الأوردر';
      toast('مقدرناش نأكد: ' + (x.message || x));
    });
  });
  $('#mkConfirmCancel') && ($('#mkConfirmCancel').onclick = function () { closeModal('mkConfirmDlg'); });

  document.addEventListener('click', function (e) {
    var tr = e.target.closest && e.target.closest('.ord-row');
    if (tr) {
      var oid = tr.getAttribute('data-ord');
      location.href = 'order-view.html?id=' + encodeURIComponent(oid);
    }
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
          (r.link ? (safeUrl(r.link)
            ? '<a class="req-link" href="' + esc(safeUrl(r.link)) + '" target="_blank" rel="noopener noreferrer">' + esc(String(r.link).slice(0, 60)) + '</a>'
            : '<span class="req-link" dir="ltr">' + esc(String(r.link).slice(0, 60)) + '</span>') : '') +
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


  /* ---------------- اختيار المنتج جوه فورم الأوردر (بحث + قائمة) ---------------- */
  function paintOrderPicks() {
    var sel = $('#ofProdSel');
    if (!sel) return;
    var q = (($('#ofProdSearch') || {}).value || '').trim().toLowerCase();
    var rows = (ST.products || []).filter(function (p) {
      if (!q) return true;
      return (String(p.name || '') + ' ' + String(p.category || '') + ' ' + mcatOf(p).l).toLowerCase().indexOf(q) >= 0;
    });
    rows.sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || ''), 'ar'); });
    var cur = (ST.ordPre && ST.ordPre.uid) || '';
    var opts = ['<option value="">— اختار منتج من الكتالوج —</option>'];
    rows.slice(0, 250).forEach(function (p) {
      var price = priceOf(p), comm = commOf(p), un = prodUnavailable(p);
      opts.push('<option value="' + esc(p.uid) + '"' + (String(p.uid) === String(cur) ? ' selected' : '') +
        (un ? ' disabled' : '') + '>' +
        esc(p.name || 'منتج') + ' — ' + money(price) + (comm ? ' · عمولة +' + money(comm) : '') +
        (un ? (p.active === false ? ' (معطّل)' : ' (نفد)') : '') + '</option>');
    });
    sel.innerHTML = opts.join('');
  }
  function pickProduct(uid) {
    var p = findProduct(uid);
    if (!p) return;
    if (prodUnavailable(p)) return toast(p.active === false ? 'المنتج ده معطّل ومش متاح للطلب' : 'المنتج ده نفدت كميته ومش متاح للطلب');
    /* سعر القطعة للعميل = السعر الأساسي + العمولة الاسترشادية بتاعة المسوّق */
    var pre = {
      uid: p.uid, name: p.name || '', price: priceOf(p) + commOf(p), markup: 0,
      base: Math.round(priceOf(p)), catalogComm: commOf(p),
      commission: commOf(p), cashback: cbOf(p),
      image_url: safeUrl((p.images && p.images[0]) || p.image_url || '')
    };
    ST.ordPre = pre;
    if ($('#ofName')) $('#ofName').value = pre.name;
    if ($('#ofPrice')) $('#ofPrice').value = Math.round(pre.price);
    if ($('#ofComm')) $('#ofComm').value = Math.round(pre.commission || 0);
    syncCbPay();
    var pb = $('#ofProd');
    if (pb) {
      pb.hidden = false;
      pb.innerHTML = (pre.image_url ? '<img src="' + esc(pre.image_url) + '" alt="" />' : '') +
        '<div><b>' + esc(pre.name) + '</b><small>سعر القطعة للعميل ' + money(pre.price) +
        ' (أساسي ' + money(priceOf(p)) + ') · عمولة استرشادية/قطعة +' + money(commOf(p)) +
        (cbOf(p) ? ' · كاش باك/قطعة +' + money(cbOf(p)) : '') + '</small></div>';
    }
    paintOrdSum();
  }
  if ($('#ofProdSel')) $('#ofProdSel').addEventListener('change', function () { pickProduct(this.value); });
  if ($('#ofProdSearch')) $('#ofProdSearch').addEventListener('input', paintOrderPicks);

  /* ---------------- صفحات المعلومات جوه اللوحة (مش بره) ---------------- */
  var INFO_TITLES = { terms: 'سياسة الاستخدام', returns: 'سياسة الاستبدال والإرجاع', privacy: 'سياسة الخصوصية', affiliate: 'برنامج المسوّقين' };
  function openInfo(page) {
    var body = $('#infoBody');
    if ($('#infoTitle')) $('#infoTitle').textContent = INFO_TITLES[page] || 'تفاصيل';
    if (body) body.innerHTML = '<div class="dash-empty">بنحمّل…</div>';
    openModal('infoSheet');
    fetch(page + '.html', { credentials: 'same-origin' })
      .then(function (r) { return r.text(); })
      .then(function (html) {
        var m = /<main[^>]*>([\s\S]*?)<\/main>/i.exec(html);
        var inner = m ? m[1] : '';
        inner = inner.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<nav[\s\S]*?<\/nav>/gi, '');
        if (body) body.innerHTML = inner.trim() ? '<div class="info-doc">' + inner + '</div>'
          : '<div class="dash-empty">الصفحة فاضية.</div>';
      })
      .catch(function () { if (body) body.innerHTML = '<div class="dash-empty">مقدرناش نحمّل الصفحة — جرّب تاني.</div>'; });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-info]');
    if (b) openInfo(b.getAttribute('data-info'));
  });

  /* ---------------- المحفظة: سحب العمولة + طرق الاستلام ---------------- */
  var PAY_STATUS = { 'قيد المراجعة': 'pending', 'مقبول': 'delivered', 'مدفوع': 'delivered', 'مرفوض': 'cancelled' };
  function paintWallet() {
    if (!window.SB || !SB.myWallet) return;
    SB.myWallet().then(function (w) {
      if (w) { ST.wallet = w; paintKpis(); paintReports(); }
      if (!w) {
        ['#wPending', '#wConfirmed', '#wPaid', '#wAvailable'].forEach(function (id) {
          if ($(id)) $(id).textContent = '—';
        });
        if ($('#payState')) $('#payState').textContent = '⚠️ مقدرناش نحمّل أرقام المحفظة — حدّث الصفحة';
        return;
      }
      var set = function (id, v) { var el = $(id); if (el) el.textContent = money(v); };
      set('#wPending', w.pending); set('#wConfirmed', w.confirmed);
      set('#wPaid', w.paid); set('#wAvailable', w.available);
      if ($('#payAmount')) $('#payAmount').max = Math.max(0, Math.round(w.available || 0));
      paintShipCharges();
      if ($('#bonusHold') && w.hold_days != null) {
        $('#bonusHold').textContent = 'عمولتك بتتأكد فور التسليم — والكاش باك بيتاح بعد ' + w.hold_days + ' يوم من التسليم';
      }
    }).catch(function (e) {
      ['#wPending', '#wConfirmed', '#wPaid', '#wAvailable'].forEach(function (id) {
        if ($(id)) $(id).textContent = '—';
      });
      if ($('#payState')) $('#payState').textContent = '⚠️ مقدرناش نحمّل المحفظة: ' + ((e && e.message) || e);
    });
    paintPayouts();
    paintBonus();
    paintMoneySummary();
  }
  /* خصومات الشحن على المسوّق (أوردرات أكّدها بنفسه ومرجعتش) */
  function paintShipCharges() {
    var box = $('#wShipCharge');
    if (!box || !SB.myShipCharges) return;
    SB.myShipCharges().then(function (c) {
      var n = Number(c.count) || 0, amt = Number(c.amount) || 0;
      box.hidden = false;
      box.innerHTML = n
        ? '<b>⚠️ خصم شحن عليك: ' + money(amt) + '</b><br>' +
          '<span>' + n.toLocaleString('en-US') + ' أوردر أكدته بنفسك والعميل مستلمش — قيمة الشحن بتتخصم من عمولتك.</span>'
        : '<b>✔️ مفيش خصومات شحن</b><br><span>أي أوردر تأكده بنفسك ويرجع، قيمة شحنه بتتخصم منك.</span>';
    }).catch(function (e) {
      box.hidden = false;
      box.innerHTML = '<b>⚠️ مقدرناش نحمّل خصومات الشحن</b><br><span>' + esc((e && e.message) || e) + '</span>';
    });
  }

  function paintBonus() {
    if (!SB.myBonus) return;
    SB.myBonus().then(function (b) {
      if (!b) {
        if ($('#bnDaily')) $('#bnDaily').textContent = '—';
        if ($('#bnMonthly')) $('#bnMonthly').textContent = '—';
        if ($('#bonusHold')) $('#bonusHold').textContent = '⚠️ مقدرناش نحمّل البونص — حدّث الصفحة';
        return;
      }
      var d = b.daily || {}, m = b.monthly || {};
      if ($('#bnDaily')) $('#bnDaily').textContent = money(d.amount || 0);
      if ($('#bnMonthly')) $('#bnMonthly').textContent = money(m.amount || 0);
      if ($('#bnDailyNext')) {
        $('#bnDailyNext').textContent = d.next_orders
          ? (d.count + ' متسلّم — فاضل ' + (d.next_orders - d.count) + ' للـ' + money(d.next_amount))
          : (d.count + ' متسلّم — وصلت أعلى شريحة 👏');
      }
      if ($('#bnMonthlyNext')) {
        $('#bnMonthlyNext').textContent = m.next_orders
          ? (m.count + ' متسلّم — فاضل ' + (m.next_orders - m.count) + ' للـ' + money(m.next_amount))
          : (m.count + ' متسلّم — وصلت أعلى شريحة 👏');
      }
    }).catch(function (e) {
      if ($('#bnDaily')) $('#bnDaily').textContent = '—';
      if ($('#bnMonthly')) $('#bnMonthly').textContent = '—';
      if ($('#bonusHold')) $('#bonusHold').textContent = '⚠️ مقدرناش نحمّل البونص: ' + ((e && e.message) || e);
    });
    if (SB.bonusTiers && $('#bonusTable tbody')) {
      SB.bonusTiers().then(function (rows) {
        rows = (rows || []).slice();
        if (!rows.length) { $('#bonusTable tbody').innerHTML = '<tr><td colspan="3" class="dash-empty">مفيش شرائح متسجلة.</td></tr>'; return; }
        rows.sort(function (a, b) { return a.period === b.period ? a.orders - b.orders : (a.period === 'daily' ? -1 : 1); });
        $('#bonusTable tbody').innerHTML = rows.map(function (r) {
          return '<tr><td>' + (r.period === 'daily' ? 'يومي' : 'شهري') + '</td>' +
            '<td>' + Number(r.orders).toLocaleString('en-US') + '</td>' +
            '<td>' + money(r.amount) + '</td></tr>';
        }).join('');
      }).catch(function (e) {
        $('#bonusTable tbody').innerHTML = '<tr><td colspan="3" class="dash-empty">⚠️ مقدرناش نحمّل شرائح البونص: ' +
          esc((e && e.message) || e) + '</td></tr>';
      });
    }
  }

  /* جولة 59: ملخص الفلوس — بيتحسب أوتوماتيك من السيرفر (يومي/شهري/سنوي) */
  function moneyRow(label, o, cls) {
    o = o || {};
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td><b>' + label + '</b></td>' +
      '<td>' + Number(o.orders || 0).toLocaleString('en-US') + '</td>' +
      '<td>' + money(o.commission || 0) + '</td>' +
      '<td>' + money(o.bonus || 0) + '</td>' +
      '<td>' + money(o.cashback || 0) + '</td>' +
      '<td><b>' + money(o.total || 0) + '</b></td></tr>';
  }
  function paintMoneySummary() {
    if (!window.SB || !SB.myMoneySummary) return;
    SB.myMoneySummary().then(function (d) {
      if (!d || !d.ok) {
        var tb0 = $('#moneyRows');
        if (tb0) tb0.innerHTML = '<tr><td colspan="6" class="dash-empty">⚠️ مقدرناش نحسب ملخص الفلوس — حدّث الصفحة بعد شوية.</td></tr>';
        if ($('#moneyAt')) $('#moneyAt').textContent = 'التحميل فشل';
        return;
      }
      var tb = $('#moneyRows');
      if (tb) {
        tb.innerHTML = moneyRow('النهاردة', d.today, 'today') +
                       moneyRow('الشهر ده', d.month) +
                       moneyRow('السنة دي', d.year);
      }
      var w = d.wallet || {};
      if (d.wallet) { ST.wallet = Object.assign({}, ST.wallet || {}, w); paintKpis(); }
      if ($('#mAvail')) $('#mAvail').textContent = money(w.available || 0);
      if ($('#mPend')) $('#mPend').textContent = money(w.pending || 0);
      var cb = d.cashback || {};
      if ($('#mCash')) $('#mCash').textContent = money(cb.available || 0);
      if ($('#moneyAt')) {
        var t = new Date();
        $('#moneyAt').textContent = 'آخر تحديث ' + t.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      }
    }).catch(function (e) {
      var tb1 = $('#moneyRows');
      if (tb1) tb1.innerHTML = '<tr><td colspan="6" class="dash-empty">⚠️ مقدرناش نحسب ملخص الفلوس: ' + esc((e && e.message) || e) + '</td></tr>';
    });
  }

  function paintPayouts() {
    var tb = $('#payoutRows');
    if (!tb || !window.SB || !SB.myPayouts) return;
    SB.myPayouts().then(function (rows) {
      rows = rows || [];
      tb.innerHTML = rows.length ? rows.map(function (r) {
        return '<tr><td>' + money(r.amount) + '</td><td>' + esc(r.method || '—') + '</td>' +
          '<td dir="ltr">' + esc(r.account || '—') + '</td>' +
          '<td><span class="tag ' + (PAY_STATUS[r.status] || 'pending') + '">' + esc(r.status || '—') + '</span></td>' +
          '<td>' + esc(r.admin_note || '—') + '</td><td>' + fmtDate(r.created_at) + '</td></tr>';
      }).join('') : '<tr><td colspan="6" class="dash-empty">مفيش سحوبات لسه.</td></tr>';
    }).catch(function (e) {
      tb.innerHTML = '<tr><td colspan="6" class="dash-empty">⚠️ مقدرناش نحمّل السحوبات: ' + esc((e && e.message) || e) + '</td></tr>';
    });
  }
  function paintPaymentMethods() { /* اتشال فورم طرق الاستلام */ }

  if ($('#payForm')) $('#payForm').onsubmit = function (e) {
    e.preventDefault();
    var err = $('#payErr'), st = $('#payState');
    if (err) err.textContent = '';
    var amt = Number(($('#payAmount') || {}).value) || 0;
    var meth = ($('#payMethod') || {}).value || '';
    var acc = (($('#payAccount') || {}).value || '').trim();
    var accName = (($('#payAccountName') || {}).value || '').trim();
    if (amt < 50) { if (err) err.textContent = 'أقل مبلغ للسحب 50 جنيه'; return; }
    var avail = ST.wallet && ST.wallet.available != null ? Number(ST.wallet.available) : null;
    if (avail != null && amt > avail) { if (err) err.textContent = 'المبلغ أكبر من المتاح للسحب (' + money(avail) + ')'; return; }
    /* الآيبان يتحفظ كاملًا بحروفه — تنقية مسافات وحروف كبيرة بس، بلا قص */
    var accNorm = acc.replace(/[\s-]/g, '').toUpperCase();
    var looksIban = /^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(accNorm);
    if (looksIban || /بنك/.test(meth)) {
      if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(accNorm)) {
        if (err) err.textContent = 'الآيبان ناقص أو غلط — اكتبه كامل زي ما هو في البنك'; return;
      }
      var rearr = accNorm.slice(4) + accNorm.slice(0, 4), rem = 0, okIban = true;
      for (var ci = 0; ci < rearr.length; ci++) {
        var ch = rearr.charAt(ci);
        var digs = /[0-9]/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
        for (var di = 0; di < digs.length; di++) rem = (rem * 10 + Number(digs.charAt(di))) % 97;
      }
      okIban = rem === 1;
      if (!okIban) { if (err) err.textContent = 'الآيبان ده مش سليم (رقم التحقق غلط) — راجعه من البنك'; return; }
      acc = accNorm;
    } else if (/محفظة/.test(meth)) {
      var ph = acc.replace(/\D/g, '');
      if (!/^01[0-9]{9}$/.test(ph)) { if (err) err.textContent = 'رقم المحفظة لازم 11 رقم ويبدأ بـ 01'; return; }
      acc = ph;
    } else if (acc.length < 6) { if (err) err.textContent = 'اكتب رقم المحفظة أو الحساب صح'; return; }
    var btn = $('#paySave');
    if (btn) { btn.disabled = true; btn.textContent = 'بنرسل…'; }
    SB.requestPayout(amt, meth, acc, accName).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = 'إرسال طلب السحب'; }
      if (st) st.textContent = 'طلبك وصل للأدمن ✅';
      ['#payAmount', '#payAccount', '#payAccountName'].forEach(function (sel) { var el = $(sel); if (el) el.value = ''; });
      paintWallet();
    }).catch(function (x) {
      if (btn) { btn.disabled = false; btn.textContent = 'إرسال طلب السحب'; }
      if (err) err.textContent = 'مقدرناش نرسل: ' + (x.message || x);
    });
  };

  /* ---------------- مساعد الشغل (شات + ترشيح) ---------------- */
  function aiBubble(who, text) {
    var box = $('#aiChat');
    if (!box) return null;
    var div = document.createElement('div');
    div.className = 'ai-msg ' + (who === 'me' ? 'me' : 'bot');
    div.innerHTML = '<span class="ai-av">' + (who === 'me' ? '🙋' : '🤖') + '</span><div class="ai-tx">' +
      esc(text).replace(/\n/g, '<br/>') + '</div>';
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
    ST.aiHist.push({ who: who, text: text });
    aiHistSave();
    return div;
  }
  /* تحديث نص آخر رد مكانه (رد سريع محلي → رد الذكاء الاصطناعي) */
  function aiBubbleSet(el, text) {
    if (!el) return;
    var tx = el.querySelector('.ai-tx');
    if (tx) tx.innerHTML = esc(text).replace(/\n/g, '<br/>');
    for (var i = ST.aiHist.length - 1; i >= 0; i--) {
      if (ST.aiHist[i].who === 'bot') { ST.aiHist[i].text = text; break; }
    }
    aiHistSave();
    var box = $('#aiChat');
    if (box) box.scrollTop = box.scrollHeight;
  }
  /* محادثة المساعد محفوظة لكل مسوّق لوحده */
  function aiHistKey() {
    var em = '';
    try { var u = SB.user(); em = (u && u.email) ? String(u.email).toLowerCase() : ''; } catch (e) {}
    return 'ds_aihist_v1:' + (em || 'anon');
  }
  function aiHistSave() {
    try { localStorage.setItem(aiHistKey(), JSON.stringify(ST.aiHist.slice(-60))); } catch (e) {}
  }
  function aiHistLoad() {
    try {
      var a = JSON.parse(localStorage.getItem(aiHistKey()) || '[]');
      if (Array.isArray(a) && a.length) {
        a.slice(-60).forEach(function (m) { if (m && m.who && m.text) aiBubble(m.who, m.text); });
      }
    } catch (e) {}
  }
  function aiReply(text) { aiBubble('bot', text); }

  function aiTopPicks(n) {
    var byName = {};
    (ST.orders || []).forEach(function (o) {
      var nm = String(o.pname || '').trim();
      if (nm) byName[nm] = (byName[nm] || 0) + 1;
    });
    var catScore = {};
    (ST.products || []).forEach(function (p) {
      var hits = byName[String(p.name || '').trim()] || 0;
      if (hits) catScore[mcatOf(p).k] = (catScore[mcatOf(p).k] || 0) + hits;
    });
    var rows = (ST.products || []).map(function (p) {
      var c = commOf(p), price = priceOf(p);
      var stock = p.stock == null ? 1 : Number(p.stock);
      var score = c * 2.5 + (stock > 0 ? 25 : -40) + (Number(p.rank || 999) < 100 ? 12 : 0) +
        (catScore[mcatOf(p).k] || 0) * 6 + Math.min(price / 40, 12);
      return { p: p, score: score, comm: c, stock: stock };
    });
    rows.sort(function (a, b) { return b.score - a.score; });
    return rows.slice(0, n || 4);
  }
  function aiPickReason(p) {
    var bits = [];
    var c = commOf(p), stock = p.stock == null ? 1 : Number(p.stock);
    if (c >= 30) bits.push('عمولة عالية');
    else if (c > 0) bits.push('عمولة كويسة');
    if (stock > 0) bits.push('متاح ' + stock + ' قطعة');
    else bits.push('خلص حاليًا');
    if (Number(p.rank || 999) < 100) bits.push('منتشر');
    bits.push('قسم ' + mcatOf(p).l);
    return bits.join(' · ');
  }
  function paintAiPicks() {
    var box = $('#aiPicks');
    if (!box) return;
    if (!(ST.products || []).length) {
      box.innerHTML = '<div class="dash-empty">بنحمّل المنتجات… افتح الصفحة تاني بعد لحظة.</div>';
      return;
    }
    var picks = aiTopPicks(4);
    box.innerHTML = picks.map(function (r) {
      var p = r.p;
      var img = (p.images && p.images[0]) || p.image_url || '';
      return '<article class="mcat" data-uid="' + esc(p.uid) + '">' +
        '<div class="mcat-img">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" />' : '<span class="mcat-noimg">L</span>') +
          (cbOf(p) > 0 ? '<span class="cb-badge">💚 كاش باك +' + money(cbOf(p)) + '</span>' : '') + '</div>' +
        '<div class="mcat-body">' +
          '<span class="mcat-cat">' + esc(mcatOf(p).l) + '</span>' +
          '<b class="mcat-name">' + esc(p.name || 'منتج') + '</b>' +
          '<div class="mcat-money">' +
            '<div><small>السعر الأساسي</small><b>' + money(priceOf(p)) + '</b></div>' +
            '<div class="mcat-comm"><small>عمولتك/قطعة</small><b>' + (commOf(p) ? '+' + money(commOf(p)) : '—') + '</b></div>' +
            '<div><small>سعر العميل</small><b>' + money(priceOf(p) + commOf(p)) + '</b></div>' +
          '</div>' +
          '<p class="ai-reason">' + esc(aiPickReason(p)) + '</p>' +
          '<div class="mcat-actions">' +
            (prodUnavailable(p)
              ? '<button type="button" class="btn btn-brand btn-sm" disabled>نفد</button>'
              : '<button type="button" class="btn btn-brand btn-sm" data-corder="' + esc(p.uid) + '">اطلب</button>') +
            '<button type="button" class="btn btn-soft btn-sm" data-cview="' + esc(p.uid) + '">التفاصيل</button>' +
            '<button type="button" class="btn btn-soft btn-sm mcat-ic" data-scopy="' + esc(shortForProduct(p)) + '" aria-label="لينك المنتج">🔗</button>' +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('');
  }

  function aiFindProducts(q) {
    var t = String(q || '').toLowerCase().trim();
    if (t.length < 3) return [];
    return (ST.products || []).filter(function (p) {
      return String(p.name || '').toLowerCase().indexOf(t) >= 0;
    }).slice(0, 3);
  }
  function aiFaqMatch(q) {
    var t = String(q || '').toLowerCase();
    var best = null, bestScore = 0;
    (ST.faq || []).forEach(function (f) {
      var words = (String(f.keywords || '') + ' ' + String(f.q || '')).toLowerCase()
        .split(/[\s,،.:؛؟!?-]+/).filter(function (w) { return w.length > 2; });
      var score = 0;
      words.forEach(function (w) { if (t.indexOf(w) >= 0) score++; });
      if (score > bestScore) { bestScore = score; best = f; }
    });
    return bestScore >= 2 ? best : null;
  }
  function aiLocal(q) {
    var t = String(q || '').toLowerCase();
    var w = ST.wallet || {};
    var f = aiFaqMatch(q);
    if (f) return f.a;

    var hits = aiFindProducts(q);
    if (hits.length) {
      return hits.map(function (p) {
        return '• ' + p.name + ' — سعر ' + money(priceOf(p)) +
          (commOf(p) ? ' · عمولتك/قطعة +' + money(commOf(p)) : '') +
          (p.stock != null ? ' · متاح ' + Number(p.stock) + ' قطعة' : '') +
          ' · لينك المنتج: ' + (p.short_code || 'بيتولد لما تفتح المنتج');
      }).join('\n') + '\nتحب تطلب أي واحد فيهم؟ افتح الكتالوج واضغط «اطلب».';
    }

    if (/عمول|أرباح|ارباح|مكسب|بكسب/.test(t)) {
      return 'عمولتك = عمولة القطعة اللي انت بتحددها في الطلب (الإدارة بتحط رقم استرشادي وتقدر تغيّره) × الكمية.\n' +
        'مثال: عمولة القطعة الاسترشادية 30 ج، خليتها 40 ج، وطلبت قطعتين = 40 × 2 = 80 ج.\n' +
        'والكاش باك حاجة زيادة لوحده (بتختار يروح لك أو للعميل أو خصم على الأوردر)، والبونص اليومي والشهري زيادة كمان.\n' +
        'العمولة بتتحوّل لمؤكدة فور التسليم، والكاش باك بيتاح بعد ' + (w.hold_days || 14) + ' يوم من التسليم. ولو الطلب اتلغي أو رجع بتتشال تلقائي.';
    }
    if (/شحن|توصيل|محافظ/.test(t)) {
      var govs = Object.keys(SHIP.byGov || {});
      var avg = govs.length ? Math.round(govs.reduce(function (a, g) { return a + SHIP.byGov[g]; }, 0) / govs.length) : 0;
      return 'الشحن بيتحسب حسب محافظة العميل قبل تأكيد الأوردر، والشحن مش من عمولتك.\n' +
        (govs.length ? 'عندنا ' + govs.length + ' محافظة مسجّلة، متوسط الشحن ' + money(avg) + '.' : '');
    }
    if (/رابح|أفضل|افضل|رشح|رشّح|مقترح|أنصح|انصح|تحليل/.test(t)) {
      var picks = aiTopPicks(3);
      if (!picks.length) return 'لسه محمّلتش المنتجات — حدّث الصفحة وجرب تاني.';
      return 'أحسن 3 منتجات ليك دلوقتي:\n' + picks.map(function (r, i) {
        return (i + 1) + ') ' + r.p.name + ' — عمولة +' + money(r.comm) + ' · ' + aiPickReason(r.p);
      }).join('\n') + '\nالسبب: عمولة أعلى + متوفر + مطلوب في قسمه.';
    }
    if (/لينك|رابط|كود|تتبع|referral/.test(t)) {
      return 'كود التتبع بتاعك: ' + ((ST.profile && ST.profile.ref_code) || '—') +
        '\nلينك المتجر: ' + shortForStore() +
        '\nوفي كل منتج زرار 🔗 بتفتح منه «سعر البيع للعميل»: غيّر السعر، وخُد لينك فيه السعر ده — وكل اللي يفتح اللينك يشوفه. أي أوردر ييجي من اللينكات دي بيتحسب لك.';
    }
    if (/قبض|سحب|تحويل|فلوس|دفع/.test(t)) {
      return 'التحويل بيتم بعد تأكيد العمولات على المحفظة أو الحساب اللي في بياناتك.\n' +
        'تقدر تشوف المعلّق والمؤكد والمدفوع في تاب «المحفظة والعمولات».';
    }
    return aiDeep(q);
  }

  /* مساعد لانج الذكي — محرّك محلي شغال دايمًا: من غير مفتاح، من غير نت، ومن غير فلوس */
  function aiDeep(q) {
    var t = String(q || '').toLowerCase().trim();
    if (!t) return 'اكتب سؤالك وأنا أجاوبك على طول 🙂';
    if (/^(اهلا|أهلا|السلام|هاي|hi|hey|صباح|مساء|هلا)/.test(t)) {
      return 'أهلاً بيك 👋 أنا مساعد لانج الذكي — شغال دايمًا وبدون أي مفتاح.\n' +
        'اسألني عن: منتج وسعره، عمولتك، الكاش باك، الشحن، البونص، السحب، متجرك، أو صفحات الهبوط.';
    }
    if (/شكرا|شكرًا|تسلم|ميرسي|thanks/.test(t)) return 'العفو 🌟 لو حابب أرشحلك منتج رابح قوللي «رشّحلي».';
    if (/كاش باك|cashback|الكاش/.test(t)) {
      return 'الكاش باك مبلغ زيادة منفصل عن عمولتك (بيحدده الأدمن لكل قطعة).\n' +
        'في الأوردر بتختار: يروح لك في المحفظة، أو للعميل (وتكتب له رقم محفظته/انستا باي)، أو يتخصم من إجمالي الأوردر.\n' +
        'ولو راح لك أو للعميل بيتاح بعد ' + (w.hold_days || 14) + ' يوم من التسليم.';
    }
    if (/بونص|bonus/.test(t)) {
      return 'البونص اليومي 5 ج لكل أوردر متسلّم (10=50 · 100=500 · 200=1000).\n' +
        'والشهري شرائح أكبر (500=500 · 1000=1500 · 2000=3000 · 4000=5000).\n' +
        'البونص بيدخل المحفظة كرصيد زيادة، مش جزء من العمولة.';
    }
    if (/متجر|صفح|لاندنج|landing|هبوط/.test(t)) {
      return 'من تاب «متجري وصفحاتي»: تختار منتجك من كتالوج لانج، وتعدّل الاسم/السعر/الصور/الوصف/المميزات من ديالوج التعديل.\n' +
        'وتعمل صفحة عرض لكل منتج بلينك خاص، وتشوف لكل منتج ولكل صفحة: المشاهدات والطلبات والمبيعات.';
    }
    if (/مشاهد|زيارات|تقارير|احصائ|إحصائ|داشبورد/.test(t)) {
      return 'داشبورد «متجري وصفحاتي» بيوريك لكل منتج ولكل صفحة: 👁 المشاهدات، 🧾 عدد الطلبات، 💰 المبيعات المتسلّمة.\n' +
        'والأرقام بتتحدث كل ما تفتح التاب.';
    }
    if (/طلب|أوردر|اوردر|أوردرات/.test(t)) {
      var os = ST.orders || [];
      var del = os.filter(function (o) { return isDelivered(o.status); }).length;
      return 'عندك ' + os.length + ' أوردر، منهم ' + del + ' متسلّم.\n' +
        '«أوردر جديد» تسجل طلب العميل بنفسك، وتقدر تضيف أكتر من منتج لنفس الأوردر، وتتابع الحالة من «طلباتي».';
    }
    if (/دعم|مشكلة|شكوى|زعلان/.test(t)) {
      return 'ابعتلنا من تاب «الدعم المباشر» أو كلّمنا على واتساب، واكتب رقم الأوردر لو المشكلة في طلب.\nالرد عادةً خلال 24 ساعة.';
    }
    if (/مخزون|متاح|خلص/.test(t)) {
      var st = (ST.products || []).filter(function (p) { return Number(p.stock) > 0; }).length;
      return 'عندنا ' + st + ' منتج متوفر دلوقتي في الكتالوج.\nفي الكتالوج بتشوف «متاح X قطعة» جنب كل منتج، ومتعرضش منتج خلص مخزونه.';
    }
    if (/حساب|تسجيل|باسورد|كلمة السر|دخول/.test(t)) {
      return 'بياناتك من تاب «بياناتي»: تعدّل الاسم والموبايل والمحافظة ورقم الاستلام.\nولو نسيت كلمة السر استخدم «نسيت كلمة السر» في صفحة الدخول.';
    }
    if (/ازاي|إزاي|شرح|بتشتغل|أبدأ|ابدأ/.test(t)) {
      return 'الطريق كله 6 خطوات:\n1) خُد كودك ولينك متجرك من «نظرة عامة».\n2) اختار منتج من الكتالوج.\n' +
        '3) ابعت اللينك أو سجّل الأوردر بنفسك.\n4) العميل يستلم.\n5) عمولتك تتأكد فور التسليم.\n6) اسحب من المحفظة.';
    }
    if (/سعر|بكام|كام/.test(t)) {
      var n = (ST.products || []).length;
      return 'أسعار المنتجات ظاهرة في الكتالوج (' + n + ' منتج).\nاكتب اسم المنتج وأنا أقولك سعره وعمولته، أو افتح «متحتاج ترشيحات؟» واختار «الأعلى عمولة».';
    }
    return 'مش متأكد من السؤال ده 100% — بس أنا معاك في: المنتجات والأسعار، عمولتك وتوقيتها، الكاش باك، الشحن، البونص، السحب، متجرك وصفحات الهبوط.\n' +
      'اكتب أي حاجة منهم وأنا أجاوبك على طول.';
  }
  function aiContext() {
    var picks = (ST.products || []).slice().sort(function (a, b) { return commOf(b) - commOf(a); }).slice(0, 12);
    var lines = picks.map(function (p) {
      return '- ' + p.name + ' | سعر ' + priceOf(p) + ' | عمولة ' + commOf(p) + ' | مخزون ' + (p.stock == null ? '?' : p.stock) + ' | قسم ' + mcatOf(p).l;
    });
    var faq = (ST.faq || []).slice(0, 6).map(function (f) { return 'س: ' + f.q + ' | ج: ' + f.a; });
    return 'انت مساعد مسوّقين في متجر مصري اسمه لانج. جاوب بالعربي المصري، بإيجاز وبأرقام.\n' +
      'عمولة المسوّق = عمولة القطعة اللي يختارها × الكمية. الإدارة بتحط رقم استرشادي، والمسوّق بيزوّد عليه أو يقلّل منه.\n' +
      'الكاش باك مبلغ زيادة منفصل عن العمولة، والبونص اليومي/الشهري زيادة كمان.\n' +
      'المسوّق: ' + ((ST.profile && ST.profile.name) || '—') + ' | كود التتبع: ' + ((ST.profile && ST.profile.ref_code) || '—') + '\n' +
      'إجمالي طلباته: ' + (ST.orders || []).length + '\n' +
      (lines.length ? 'منتجات (الأعلى عمولة):\n' + lines.join('\n') + '\n' : '') +
      (faq.length ? 'أسئلة وأجوبة رسمية من الإدارة:\n' + faq.join('\n') + '\n' : '') +
      'لو السؤال عن حاجة مش موجودة، قول إنك مش متأكد وسيبه للدعم.';
  }
  /* إجابة من أسئلة وأجوبة الإدارة بس — من غير أي ردود محفوظة */
  function aiFaqOnly(q) {
    var faq = [];
    try { faq = (ST.faq || []).filter(function (f) { return f && f.q && (f.a || f.answer); }); } catch (e) { faq = []; }
    if (!faq.length) return '';
    var t = String(q || '').toLowerCase();
    var best = null, bestScore = 0;
    faq.forEach(function (f) {
      var s2 = String(f.q).toLowerCase();
      var score = 0;
      s2.split(/\s+/).forEach(function (w) { if (w.length > 2 && t.indexOf(w) >= 0) score++; });
      if (score > bestScore) { bestScore = score; best = f; }
    });
    if (!best || bestScore < 2) return '';
    return String(best.a || best.answer || '').trim();
  }

  function aiAsk(text) {
    var q = String(text || '').trim();
    if (!q) return;
    /* سؤال جديد بيلغي انتظار اللي قبله بدل قفل الشات لحد ما AI يرد */
    var seq = (ST.aiSeq = (ST.aiSeq || 0) + 1);
    aiBubble('me', q);
    if ($('#aiInput')) $('#aiInput').value = '';
    ST.aiBusy = true;
    setTimeout(function () { if (seq === ST.aiSeq) ST.aiBusy = false; }, 12000);

    /* مفيش ردود جاهزة — بس الأجوبة الرسمية اللي الأدمن كتبها، أو رد المساعد بعد ما يفكر */
    var local = '';
    try { local = aiFaqOnly(q) || ''; } catch (e) { local = ''; }
    var node = null;
    if (local) node = aiBubble('bot', local);
    var wait = null;
    var box = $('#aiChat');
    if (!node) {
      wait = document.createElement('div');
      wait.className = 'ai-msg bot ai-wait';
      wait.innerHTML = '<span class="ai-av">🤖</span><div class="ai-tx">بفكر…</div>';
      if (box) { box.appendChild(wait); box.scrollTop = box.scrollHeight; }
    } else {
      /* بنقول له إننا بنجيب رد أذكى في الخلفية */
      wait = document.createElement('div');
      wait.className = 'ai-msg bot ai-wait';
      wait.innerHTML = '<span class="ai-av">🤖</span><div class="ai-tx">بجهّز رد أدق…</div>';
      if (box) { box.appendChild(wait); box.scrollTop = box.scrollHeight; }
    }

    var finish = function (txt, isAi) {
      if (seq !== ST.aiSeq) { if (wait && wait.parentNode) wait.parentNode.removeChild(wait); return; }
      ST.aiBusy = false;
      if (wait && wait.parentNode) wait.parentNode.removeChild(wait);
      wait = null;
      var t = String(txt || '').trim().replace(/^⚠️\s*/, '');
      var bad = !t || /not admin|مفيش مفتاح|مفتاح الذكاء|error|خطأ غير معروف|مقدرناش|فشل/i.test(t);
      if (bad) {
        var faqAns = '';
        try { faqAns = aiFaqOnly(q) || ''; } catch (e2) { faqAns = ''; }
        t = faqAns || 'مش عندي إجابة للموضوع ده في بيانات المتجر. اسأل بطريقة تانية أو كلّم الدعم من تبويب «الدعم».';
      }
      if (node) {                       /* الرد الأذكى حل مكان الرد السريع */
        if (t !== local) aiBubbleSet(node, t);
      } else {
        aiReply(t);
      }
    };

    /* 2) الذكاء الاصطناعي الحقيقي — بيحسّن الرد لما يوصل */
    if (!window.SB || !SB.aiAsk) { finish(local || aiDeep(q), false); return; }
    /* جولة 59: مفيش اسم موديل في الشات خالص — رسالة واحدة ثابتة للمستخدم */
    var tick = function () {
      if (!wait) return;
      var tx = wait.querySelector('.ai-tx');
      if (!tx) return;
      tx.textContent = 'بجهّز رد أدق…';
    };
    var ctx = '';
    try { ctx = aiContext(); } catch (e) { ctx = ''; }
    SB.aiAsk(ctx + '\nاكتب ردك النهائي بالعربي المصري في سطرين كحد أقصى، من غير مقدمات.\nسؤال المسوّق: ' + q, 220, tick)
      .then(function (t) { finish(t, true); })
      .catch(function (e) { finish(local || ('⚠️ ' + String((e && e.message) || e || 'خطأ غير معروف')), false); });
  }
  function renderAiSugg() {
    var box = $('#aiSugg');
    if (!box) return;
    var S = ['رشّحلي منتج رابح', 'إزاي بتتحسب عمولتي؟', 'الشحن بكام؟', 'إمتى بقبض؟', 'ابعتلي اللينك'];
    (ST.faq || []).slice(0, 3).forEach(function (f) { if (f.q) S.push(String(f.q).slice(0, 40)); });
    box.innerHTML = S.map(function (t) {
      return '<button type="button" class="ai-chip" data-aiq="' + esc(t) + '">' + esc(t) + '</button>';
    }).join('');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-aiq]');
    if (b) aiAsk(b.getAttribute('data-aiq'));
  });
  if ($('#aiForm')) $('#aiForm').onsubmit = function (e) { e.preventDefault(); aiAsk(($('#aiInput') || {}).value || ''); };
  if ($('#aiClear')) $('#aiClear').addEventListener('click', function () {
    ST.aiHist = [];
    if ($('#aiChat')) $('#aiChat').innerHTML = '';
    try { localStorage.removeItem(aiHistKey()); } catch (e) {}
    aiIntro();
    toast('اتمسحت المحادثة');
  });
  if ($('#aiRefresh')) $('#aiRefresh').addEventListener('click', function () { paintAiPicks(); toast('حدّثنا الترشيح'); });
  if ($('#aiAdvice')) $('#aiAdvice').addEventListener('click', function () {
    var picks = aiTopPicks(4);
    if (!picks.length) return toast('لسه مفيش منتجات');
    var q = 'حلّللي المنتجات دي وقوللي أنهي واحد أبدأ بيه وليه: ' +
      picks.map(function (r) { return r.p.name; }).join(' ، ');
    aiAsk(q);
  });

  function aiIntro() {
    var ref = (ST.profile && ST.profile.ref_code) || '';
    aiBubble('bot', 'أهلاً ' + ((ST.profile && ST.profile.name) || '') + ' 👋\n' +
      'أنا «مساعد لانج» — شغال معاك على طول وبدون أي مفتاح أو تكلفة: عارف المنتجات وعمولاتها وطلباتك' + (ref ? ' وكود التتبع ' + ref : '') + '.\n' +
      'اسألني: «رشّحلي منتج رابح»، «إزاي بتتحسب عمولتي؟»، «الشحن بكام؟»، «إيه أخبار متجري؟» — واكتب سؤالك هنا في أي وقت.');
  }
  function loadFaq() {
    if (!window.SB || !SB.allFaq) { renderAiSugg(); return; }
    SB.allFaq().then(function (rows) {
      ST.faq = Array.isArray(rows) ? rows : [];
      renderAiSugg();
    }).catch(function () { renderAiSugg(); });
  }

  /* ---------------- الخروج ---------------- */
  function logout() {
    try { SB.signOut(); } catch (e) {}
    location.replace('index.html');
  }
  ['#dsLogout', '#profLogout'].forEach(function (s) { $(s) && $(s).addEventListener('click', logout); });

  /* ---------------- تشغيل ---------------- */
  /* شاشة دخول جوّه اللوحة بدل التحويل — مفيش شاشة بيضا في أي حالة */
  function showGate() {
    var chip = $('#roleChip'); if (chip) chip.hidden = true;
    var quickNav = $('#mktBottomNav');
    if (quickNav) quickNav.hidden = true;
    var side = $('#dashSide');
    if (side) side.hidden = true;
    var top = document.querySelector('.dash-top-actions');
    if (top) top.hidden = true;
    var c = $('#dashContent');
    if (!c) return;
    Array.prototype.forEach.call(c.querySelectorAll('.pane'), function (p) { p.classList.remove('on'); });
    c.innerHTML =
      '<div class="dash-box" style="max-width:520px; margin:2rem auto; text-align:center">' +
        '<span class="logo-mark" style="margin:0 auto .8rem; display:grid">L</span>' +
        '<h2 style="margin:0 0 .4rem; font-family:var(--font-head)">لوحة المسوّق</h2>' +
        '<p style="margin:0 0 1rem; color:#7b8199; line-height:1.9">سجّل دخولك بحسابك عشان تشوف طلباتك، عمولاتك، وكود التتبع بتاعك.</p>' +
        '<div style="display:flex; gap:.5rem; justify-content:center; flex-wrap:wrap">' +
          '<a class="btn btn-brand" href="login.html?next=marketer.html">تسجيل الدخول</a>' +
          '<a class="btn btn-soft" href="register.html">حساب مسوّق جديد</a>' +
          '<a class="btn btn-ghost2" href="index.html">المتجر</a>' +
        '</div>' +
      '</div>';
  }

  function showAdminOnly() {
    var chip = $('#roleChip'); if (chip) chip.hidden = true;
    var quickNav = $('#mktBottomNav');
    if (quickNav) quickNav.hidden = true;
    var side = $('#dashSide');
    if (side) side.hidden = true;
    var top = document.querySelector('.dash-top-actions');
    if (top) top.hidden = true;
    var c = $('#dashContent');
    if (!c) return;
    Array.prototype.forEach.call(c.querySelectorAll('.pane'), function (p) { p.classList.remove('on'); });
    c.innerHTML =
      '<div class="dash-box" style="max-width:540px; margin:2rem auto; text-align:center">' +
        '<span style="font-size:2rem">🛡️</span>' +
        '<h2 style="margin:.4rem 0 .4rem; font-family:var(--font-head)">الأدمن أدمن فقط</h2>' +
        '<p style="margin:0 0 1rem; color:#7b8199; line-height:1.9">حسابك حساب إدارة، وصفحة المسوّق للحسابات التانية بس.</p>' +
        '<div style="display:flex; gap:.5rem; justify-content:center; flex-wrap:wrap">' +
          '<a class="btn btn-soft" href="index.html">المتجر</a>' +
        '</div>' +
      '</div>';
    window.__adminOnly = true;
  }

  function showCrash(msg) {
    var quickNav = $('#mktBottomNav');
    if (quickNav) quickNav.hidden = true;
    var c = $('#dashContent');
    if (!c) return;
    c.innerHTML = '<div class="dash-box" style="max-width:560px; margin:2rem auto">' +
      '<h3 style="margin:0 0 .5rem">حصلت مشكلة في تحميل اللوحة</h3>' +
      '<p style="margin:0 0 .8rem; color:#7b8199">جرّب تحديث الصفحة، ولو المشكلة كملت ابعتلنا الرسالة دي للدعم.</p>' +
      '<pre style="white-space:pre-wrap; background:#fafbff; border:1px solid #e6e8f2; border-radius:12px; padding:.6rem; font-size:.78rem; direction:ltr; text-align:left">' +
        esc(String(msg || '').slice(0, 300)) + '</pre>' +
      '<div style="display:flex; gap:.5rem; margin-top:.7rem">' +
        '<button class="btn btn-brand" onclick="location.reload()">تحديث الصفحة</button>' +
        '<a class="btn btn-soft" href="support.html">الدعم</a>' +
      '</div></div>';
  }

  (async function boot() {
   try {
    ST.me = SB.user();
    if (!ST.me) { showGate(); return; }
    var isAdm = false;
    try { if (SB.amIAdmin) isAdm = await SB.amIAdmin(); } catch (e) {}
    if (isAdm) { showAdminOnly(); return; }
    /* الدور الحقيقي من السيرفر هو المرجع: العميل يذهب لحسابه، والمسوّق يظل في لوحته حتى لو بقيت metadata قديمة. */
    var _acct = '', _realRole = '';
    try { _acct = (SB.accountType && SB.accountType()) || ''; } catch (e2) {}
    try { _realRole = SB.role ? await SB.role() : _acct; } catch (e3) { _realRole = _acct; }
    if (_realRole === 'customer' || (!_realRole && _acct === 'customer')) { location.replace('account.html?customer=1'); return; }
    if (_realRole === 'marketer') {
      try { if (SB.setAccountType) SB.setAccountType('marketer'); } catch (e4) {}
    }
    if (!_acct && !_realRole && SB.role) {
      /* مش معروف نوعه؟ بنتأكد في الخلفية من غير ما نعطّل رسم اللوحة */
      setTimeout(function () {
        SB.role().then(function (rl) {
          if (rl !== 'customer') return;
          /* نتأكد تاني إن مفيش صف مسوّق فعلاً (عشان أي مشكلة شبكة ميطيّرش مسوّق من لوحته) */
          return SB.myProfile().then(function (pr) {
            if (pr && pr.ref_code) return;
            try { SB.setAccountType('customer'); } catch (e4) {}
            location.replace('account.html?customer=1');
          });
        }).catch(function () {});
      }, 1500);
    }
    var initial = (location.hash || '').replace('#', '') || 'overview';
    go(initial, true);

    ST.loadErrs = [];
    try { ST.profile = await SB.myProfile(); }
    catch (e) { ST.loadErrs.push('مقدرناش نحمّل بيانات حسابك: ' + ((e && e.message) || e)); }
    if (!ST.profile && _realRole === 'marketer') {
      ST.loadErrs.push('بيانات حساب المسوّق ما اتحملتش — الأرقام ممكن تبقى ناقصة، حدّث الصفحة.');
    }
    try { ST.orders = await loadOrdersAll(ST.profile); }
    catch (e) { ST.orders = []; ST.loadErrs.push('مقدرناش نحمّل طلباتك: ' + ((e && e.message) || e)); }
    try { ST.comms = (await SB.myCommissions()) || []; ST.commsErr = ''; }
    catch (e) { ST.comms = []; ST.commsErr = (e && e.message) || String(e); ST.loadErrs.push('مقدرناش نحمّل العمولات: ' + ST.commsErr); }
    try { ST.notifs = (await SB.myNotifs()) || []; ST.notifsErr = ''; }
    catch (e) { ST.notifs = []; ST.notifsErr = (e && e.message) || String(e); ST.loadErrs.push('مقدرناش نحمّل الإشعارات: ' + ST.notifsErr); }
    /* شارة «حساب مسوّق» تظهر بس بعد التأكد إنه مسوّق فعلاً */
    var chip = $('#roleChip');
    if (chip) chip.hidden = !(_realRole === 'marketer' || (ST.profile && ST.profile.ref_code));

    showLoadErrs();
    paintIdentity(); paintKpis(); paintLatest(); paintOrders(); paintComms(); paintNotifs(); paintProfile(); paintTrack();
    setInterval(refreshNotifs, 60000);
    setInterval(paintMoneySummary, 60000);   /* الفلوس بتتحدّث لوحدها كل دقيقة */
    paintReports(); paintTeam(); paintShipping(); paintTopWidgets(); paintRequests();
    loadShip().catch(function () {});
    loadCalc();
    loadFaq(); paintAiPicks(); paintOrderPicks(); paintWallet();
    if (!ST.aiHist.length) { aiHistLoad(); if (!ST.aiHist.length) aiIntro(); }

    if (window.EG) { fillGov($('#ofGov'), ''); fillCity($('#ofCity'), ''); }

    /* الدعم المباشر: بيتفتح في تاب جديد (واتساب المتجر من إعدادات الأدمن) */
    SB.siteInfo().then(function (si) {
      si = si || {};
      var wnum = String(si.support_wa || '').replace(/\D/g, '');
      var mail = String(si.support_email || '').trim();
      var href = wnum ? ('https://wa.me/' + (wnum.charAt(0) === '0' ? '2' + wnum : wnum) + '?text=' + encodeURIComponent('مرحبًا، محتاج مساعدة في لوحة المسوّق'))
        : (mail ? 'mailto:' + mail : 'mailto:');
      ST.supportHref = href;
      if ($('#supportWa')) {
        $('#supportWa').href = href;
        $('#supportWa').textContent = wnum ? 'كلمنا على واتساب' : 'راسل الدعم';
      }
      var stab = $('#supportTab');
      if (stab) {
        var fresh = stab.cloneNode(true);   /* بنشيل أي مستمع قديم */
        stab.parentNode.replaceChild(fresh, stab);
        fresh.onclick = function (e) {
          e.preventDefault();
          if (!wnum && !mail) return toast('رقم الدعم لسه مش متسجل — الأدمن يضيفه من «بيانات الموقع»');
          window.open(href, '_blank', 'noopener');
        };
      }
    }).catch(function () {});

    try {
      var stats = await SB.myStats();
      ST.stats = stats || null;
      paintKpis();
    } catch (e) {
      ST.loadErrs.push('مقدرناش نحمّل إحصائياتك: ' + ((e && e.message) || e));
      showLoadErrs();
    }
    try {
      var all = await SB.allProducts();
      ST.products = (all || []).filter(function (p) { return String(p.name || '').trim(); });
      ST.productsErr = '';
      paintCatalog(); paintReports(); paintAiPicks(); paintOrderPicks(); paintTrack();
    } catch (e) {
      ST.productsErr = (e && e.message) || String(e);
      ST.loadErrs.push('مقدرناش نحمّل منتجات الكتالوج: ' + ST.productsErr);
      showLoadErrs(); paintCatalog();
    }

    window.addEventListener('hashchange', function () { go((location.hash || '').replace('#', '') || 'overview', true); });
   } catch (err) {
     showCrash(err && (err.message || err));
   }
  })();
})();

/* ==========================================================
   dash.js — إضافات: عملاء المسوّق + متجري وصفحات الهبوط
   ========================================================== */
(function () {
  'use strict';
  if (!document.getElementById('pane-store')) return;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var SB = window.SB;
  var STORE = { store: {}, products: [], landings: [] };
  function openDlg(id) {
    var m = document.getElementById(id);
    if (!m) return;
    m.hidden = false;
    document.body.classList.add('ds-modal-open');
  }
  function closeDlg(id) {
    var m = document.getElementById(id);
    if (m) m.hidden = true;
    if (!$('.ds-modal:not([hidden])')) document.body.classList.remove('ds-modal-open');
  }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function money(v) { try { return SB.money(Number(v) || 0); } catch (e) { return (Number(v) || 0) + ' ج'; } }
  function toast(msg) {
    var t = $('#toast2');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }
  function fmtDate(v) {
    if (!v) return '—';
    var d = new Date(v);
    if (isNaN(d)) return '—';
    try { return d.toLocaleDateString('ar-EG-u-nu-latn', { day: '2-digit', month: '2-digit', year: 'numeric' }); }
    catch (e) { return d.toISOString().slice(0, 10); }
  }
  function digits(v) { return String(v == null ? '' : v).replace(/\D/g, ''); }
  function safeUrl(v) {
    if (SB.safeUrl) return SB.safeUrl(v);
    var raw = String(v == null ? '' : v).trim();
    if (!raw || raw.indexOf('\\') >= 0) return '';
    try {
      var u = new URL(raw, location.href);
      return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : '';
    } catch (e) { return ''; }
  }
  /* أي رابط من بيانات المسوّق لازم http/https — javascript: وغيرها مرفوضة عند الحفظ */
  function badUrl(v) { return String(v || '').trim() !== '' && !safeUrl(v); }
  /* نجاح الحفظ بعد تأكيد السيرفر: لو الرد فاضي نعيد القراءة ونتأكد */
  function applyVerified(res) {
    if (res && (res.store || res.products || res.landings)) { applyStore(res); return Promise.resolve(res); }
    return SB.myStore().then(function (fresh) {
      if (!fresh) throw new Error('السيرفر ما أكدش الحفظ — حدّث الصفحة واتأكد قبل ما تعيد الحفظ');
      applyStore(fresh);
      return fresh;
    });
  }
  function baseUrl() { return location.origin + location.pathname.replace(/[^/]*$/, ''); }

  /* ---------------- عملائي ---------------- */
  var STATS = { store: {}, products: {}, landings: {} };
  function num(v) { return (Number(v) || 0).toLocaleString('en-US'); }
  function loadStats() {
    if (!SB.myStoreStats) return;
    SB.myStoreStats().then(function (d) {
      d = d || {};
      STATS = { store: d.store || {}, products: {}, landings: {} };
      (d.products || []).forEach(function (r) { STATS.products[String(r.id)] = r; });
      (d.landings || []).forEach(function (r) { STATS.landings[String(r.id)] = r; });
      paintStatsStrip();
      paintProducts();
      paintLandings();
    }).catch(function (e) {
      var pm = $('#mpStats');
      if (pm) pm.innerHTML = '<div class="dash-empty">⚠️ مقدرناش نحمّل إحصائيات متجرك: ' + esc((e && e.message) || e) + '</div>';
    });
  }
  function paintStatsStrip() {
    var st = STATS.store || {};
    var pm = $('#mpStats');
    if (pm) {
      pm.innerHTML =
        '<div class="shop-stat"><span>مشاهدات المتجر</span><b>👁 ' + num(st.views) + '</b></div>' +
        '<div class="shop-stat"><span>طلبات المتجر</span><b>🧾 ' + num(st.orders) + '</b></div>' +
        '<div class="shop-stat"><span>مبيعات متسلّمة</span><b>💰 ' + money(st.revenue) + '</b></div>';
    }
    var pl = $('#lpStats');
    if (pl) {
      var ls = (STORE.landings || []);
      var v = 0, o = 0, r = 0;
      ls.forEach(function (l) {
        var x = STATS.landings[String(l.id)] || {};
        v += Number(x.views != null ? x.views : l.views) || 0;
        o += Number(x.orders) || 0; r += Number(x.revenue) || 0;
      });
      pl.innerHTML =
        '<div class="shop-stat"><span>مشاهدات الصفحات</span><b>👁 ' + num(v) + '</b></div>' +
        '<div class="shop-stat"><span>طلبات من الصفحات</span><b>🧾 ' + num(o) + '</b></div>' +
        '<div class="shop-stat"><span>مبيعات متسلّمة</span><b>💰 ' + money(r) + '</b></div>';
    }
  }
  function fillStore() {
    var s = STORE.store || {};
    if ($('#stName')) $('#stName').value = s.name || '';
    if ($('#stTagline')) $('#stTagline').value = s.tagline || '';
    if ($('#stPhone')) $('#stPhone').value = s.support_phone || '';
    if ($('#stWa')) $('#stWa').value = s.support_wa || '';
    if ($('#stTheme')) $('#stTheme').value = s.theme || 'violet';
    var link = s.ref_code ? (baseUrl() + 'shop.html?r=' + encodeURIComponent(s.ref_code)) : '';
    if ($('#stLink')) $('#stLink').value = link;
    if ($('#stOpen')) $('#stOpen').href = link || '#';
    if ($('#stMediaOpen')) $('#stMediaOpen').href = link || '#';
    if ($('#stImgs')) $('#stImgs').value = (Array.isArray(s.images) ? s.images : []).filter(Boolean).join('\n');
    /* الفوتر اللي المسوّق بيكتبه */
    var ft = (s.footer && typeof s.footer === 'object') ? s.footer : {};
    if ($('#stFootText')) $('#stFootText').value = ft.text || '';
    if ($('#stFootLinks')) $('#stFootLinks').value = (Array.isArray(ft.links) ? ft.links : []).map(function (l) {
      return (l.t || l.label || '') + ' | ' + (l.url || '');
    }).join('\n');
    if ($('#stFootWa')) $('#stFootWa').value = ft.wa || '';
    if ($('#stFootFb')) $('#stFootFb').value = ft.fb || '';
    if ($('#stFootIg')) $('#stFootIg').value = ft.ig || '';
    if ($('#stFootTt')) $('#stFootTt').value = ft.tt || '';
    if ($('#stFootNote')) $('#stFootNote').value = ft.note || '';
    /* بيكسل الإعلانات */
    var px = (s.pixels && typeof s.pixels === 'object') ? s.pixels : {};
    if ($('#pxGoogle')) $('#pxGoogle').value = px.google || '';
    if ($('#pxMeta')) $('#pxMeta').value = px.meta || '';
    if ($('#pxTiktok')) $('#pxTiktok').value = px.tiktok || '';
    var bn = Array.isArray(s.banner) ? s.banner : [];
    for (var i = 1; i <= 3; i++) {
      var item = bn[i - 1] || {};
      var sel = $('#stBn' + i), img = $('#stBnImg' + i);
      if (sel) sel.value = item.kind === 'product' && item.id != null ? ('p:' + item.id) : '';
      if (img) img.value = item.kind === 'image' ? String(item.url || '') : '';
    }
  }
  function paintBannerPicks() {
    var opts = '<option value="">— فاضي —</option>' + (STORE.products || []).map(function (p) {
      return '<option value="p:' + esc(p.id) + '">منتج: ' + esc(p.name) + '</option>';
    }).join('');
    for (var i = 1; i <= 3; i++) {
      var sel = $('#stBn' + i);
      if (!sel) continue;
      var cur = sel.value;
      sel.innerHTML = opts;
      sel.value = cur;
    }
    paintBannerPreviews();
  }

  /* معاينة الصورة اللي هتظهر جوه هيدر المتجر لكل خانة من الـ3 */
  function bannerSlotImage(i) {
    var v = (($('#stBn' + i) || {}).value || '').trim();
    var u = (($('#stBnImg' + i) || {}).value || '').trim();
    if (v.indexOf('p:') === 0) {
      var id = v.slice(2);
      var p = (STORE.products || []).filter(function (x) { return String(x.id) === String(id); })[0];
      if (!p) return '';
      return p.image_url || ((Array.isArray(p.images) && p.images[0]) || '');
    }
    return u;
  }
  function paintBannerPreviews() {
    var slots = document.querySelectorAll('.st-banner-slot');
    for (var i = 1; i <= 3; i++) {
      var slot = slots[i - 1];
      if (!slot) continue;
      var img = slot.querySelector('img.bn-prev');
      var url = bannerSlotImage(i);
      if (!img) {
        img = document.createElement('img');
        img.className = 'bn-prev';
        img.alt = '';
        img.loading = 'lazy';
        slot.appendChild(img);
      }
      if (url && safeUrl(url)) { img.src = safeUrl(url); img.hidden = false; } else { img.removeAttribute('src'); img.hidden = true; }
    }
  }
  (function bindBannerInputs() {
    for (var i = 1; i <= 3; i++) {
      (function (n) {
        var sel = $('#stBn' + n), inp = $('#stBnImg' + n);
        if (sel) sel.addEventListener('change', function () {
          if (sel.value && inp) inp.value = '';
          paintBannerPreviews();
        });
        if (inp) inp.addEventListener('input', function () {
          if (inp.value.trim() && sel) sel.value = '';
          paintBannerPreviews();
        });
      })(i);
    }
  })();
  function paintProducts() {
    paintBannerPicks();
    var box = $('#mpList');
    var dl = $('#lpProd');
    var ps = (STORE.products || []);
    if (dl) dl.innerHTML = '<option value="">— اختار منتج —</option>' + ps.map(function (p) {
      return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>';
    }).join('');
    if (!box) return;
    box.innerHTML = ps.length ? ps.map(function (p) {
      var imgs = (Array.isArray(p.images) ? p.images : []).filter(Boolean);
      var imgsN = imgs.length + (p.image_url ? 1 : 0);
      var st = STATS.products[String(p.id)] || {};
      return '<div class="mp-card' + (p.active === false ? ' off' : '') + '" data-pid="' + esc(p.id) + '">' +
        (safeUrl(p.image_url) ? '<img src="' + esc(safeUrl(p.image_url)) + '" alt="" loading="lazy" />' : '<span class="mp-noimg">L</span>') +
        '<div class="mp-body"><b>' + esc(p.name) + '</b>' +
          '<small>' + money(p.price) + (p.old_price ? ' <s>' + money(p.old_price) + '</s>' : '') +
          (Number(p.price) > 0 ? ' · كاش باك العميل ' + (Number(p.price) <= 599 ? '4%' : '3%') +
            ' (' + money(p.cashback != null ? p.cashback : (SB.cashbackOf ? SB.cashbackOf(p.price) : 0)) + ')' : '') +
          '<br><span class="cb-badge" style="display:inline-flex; margin-top:.25rem">💚 كاش باك +' +
            money(p.cashback != null ? p.cashback : (SB.cashbackOf ? SB.cashbackOf(p.price) : 0)) + ' للعميل</span>' +
          (p.stock != null ? ' · متاح ' + Number(p.stock) : '') +
          (imgsN > 1 ? ' · ' + imgsN + ' صور' : '') +
          (p.active === false ? ' · مخفي' : '') + '</small>' +
          '<div class="mp-metrics">' +
            '<span>👁 ' + num(st.views != null ? st.views : p.views) + '</span>' +
            '<span>🧾 ' + num(st.orders) + '</span>' +
            '<span>💰 ' + money(st.revenue) + '</span>' +
          '</div>' +
          '<span class="mp-place">' + (p.place === 'best' ? '🔥 الأكثر مبيعًا' : (p.place === 'viewed' ? '👁 الأكثر مشاهدة' : '🆕 أحدث المنتجات')) + '</span>' +
          (p.description ? '<p>' + esc(String(p.description).slice(0, 90)) + '</p>' : '') + '</div>' +
        '<div class="mp-acts">' +
          '<button type="button" class="btn btn-soft btn-sm btn-card-cart" data-mpcart="' + esc(p.id) + '" title="أضف للسلة" aria-label="أضف للسلة">🛒</button>' +
          '<button type="button" class="btn btn-soft btn-sm" data-mpedit="' + esc(p.id) + '">تعديل</button>' +
          '<button type="button" class="btn btn-ghost2 btn-sm" data-mpdel="' + esc(p.id) + '">حذف</button>' +
        '</div></div>';
    }).join('') : '<div class="dash-empty">مفيش منتجات لسه — اضغط «ضيف منتج من كتالوج لانج».</div>';
  }
  function paintLandings() {
    var box = $('#lpList');
    if (!box) return;
    var ls = (STORE.landings || []);
    box.innerHTML = ls.length ? ls.map(function (l) {
      var ref = (STORE.store && STORE.store.ref_code) || '';
      var url = baseUrl() + 'l.html?c=' + encodeURIComponent(l.code) + (ref ? '&ref=' + encodeURIComponent(ref) : '');
      var st = STATS.landings[String(l.id)] || {};
      return '<div class="mp-card' + (l.active === false ? ' off' : '') + '" data-lid="' + esc(l.id) + '">' +
        '<span class="mp-noimg">🔗</span>' +
        '<div class="mp-body"><b>' + esc(l.title || 'صفحة عرض') + '</b>' +
          '<small dir="ltr" style="display:block; text-align:right">' + esc(l.code) + ' · ' +
          num(st.views != null ? st.views : l.views) + ' مشاهدة' + (l.active === false ? ' · متوقفة' : '') + '</small>' +
          '<div class="mp-metrics">' +
            '<span>👁 ' + num(st.views != null ? st.views : l.views) + '</span>' +
            '<span>🧾 ' + num(st.orders) + '</span>' +
            '<span>💰 ' + money(st.revenue) + '</span>' +
          '</div>' +
          (l.headline ? '<p>' + esc(l.headline) + '</p>' : '') + '</div>' +
        '<div class="mp-acts">' +
          '<a class="btn btn-soft btn-sm" href="' + esc(url) + '" target="_blank" rel="noopener">فتح</a>' +
          '<button type="button" class="btn btn-soft btn-sm" data-scopy="' + esc(url) + '">انسخ</button>' +
          '<button type="button" class="btn btn-soft btn-sm" data-lpedit="' + esc(l.id) + '">تعديل</button>' +
          '<button type="button" class="btn btn-ghost2 btn-sm" data-lpdel="' + esc(l.id) + '">حذف</button>' +
        '</div></div>';
    }).join('') : '<div class="dash-empty">مفيش صفحات هبوط — اعمل صفحة لأي منتج وحط فيها صورة وسعر وخصم.</div>';
  }
  function applyStore(res) {
    if (!res) return;
    STORE = { store: res.store || {}, products: res.products || [], landings: res.landings || [] };
    /* كل رسم معزول: فشل واحد (هبوط مثلًا) لا يمسح الباقي ولا يحوّل حفظ ناجح لفاشل */
    [fillStore, paintStatsStrip, paintProducts, paintLandings].forEach(function (fn) {
      try { fn(); } catch (e) { toast('جزء من تبويب المتجر ما اترسمش: ' + ((e && e.message) || e)); }
    });
  }
  function loadStore() {
    if (!SB.myStore) return;
    SB.myStore().then(function (res) { applyStore(res); loadStats(); }).catch(function (x) {
      var msg = '<div class="dash-empty">⚠️ مقدرناش نحمّل متجرك: ' + esc(x.message || x) + '</div>';
      if ($('#mpList')) $('#mpList').innerHTML = msg;
      if ($('#lpList')) $('#lpList').innerHTML = msg;
    });
  }

  $('#stForm') && ($('#stForm').onsubmit = function (e) {
    e.preventDefault();
    var btn = $('#stSave'), st = $('#stState');
    if (btn) { btn.disabled = true; btn.textContent = 'بنحفظ…'; }
    SB.storeSave({
      name: (($('#stName') || {}).value || '').trim(),
      tagline: (($('#stTagline') || {}).value || '').trim(),
      support_phone: digits((($('#stPhone') || {}).value || '')),
      support_wa: digits((($('#stWa') || {}).value || '')),
      theme: ($('#stTheme') || {}).value || 'violet'
    }).then(function (res) { return applyVerified(res); }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = 'حفظ بيانات المتجر'; }
      if (st) st.textContent = 'اتحفظ ✅';
      toast('بيانات المتجر اتحدثت');
    }).catch(function (x) {
      if (btn) { btn.disabled = false; btn.textContent = 'حفظ بيانات المتجر'; }
      if (st) st.textContent = 'مقدرناش نحفظ: ' + (x.message || x);
    });
  });

  /* حفظ فوتر المتجر */
  function readFooter() {
    var links = (($('#stFootLinks') || {}).value || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean)
      .map(function (line) {
        var parts = line.split('|');
        var t = (parts[0] || '').trim();
        var u = (parts[1] || '').trim();
        if (!u && /^https?:\/\//i.test(t)) { u = t; t = 'لينك'; }
        return (u && safeUrl(u)) ? { t: t || u, url: safeUrl(u) } : null;
      }).filter(Boolean).slice(0, 8);
    return {
      on: true,
      text: (($('#stFootText') || {}).value || '').trim().slice(0, 1200),
      links: links,
      wa: digits((($('#stFootWa') || {}).value || '')),
      fb: (($('#stFootFb') || {}).value || '').trim(),
      ig: (($('#stFootIg') || {}).value || '').trim(),
      tt: (($('#stFootTt') || {}).value || '').trim(),
      note: (($('#stFootNote') || {}).value || '').trim().slice(0, 200)
    };
  }
  $('#stFootSave') && ($('#stFootSave').onclick = function () {
    var btn = $('#stFootSave'), st = $('#stFootState');
    var f = readFooter();
    var rawLinks = (($('#stFootLinks') || {}).value || '').split('\n').filter(function (x) { return x.trim(); });
    if (rawLinks.length && f.links.length < rawLinks.length) {
      if (st) st.textContent = 'في رابط فوتر غير آمن أو غلط — الروابط لازم تبدأ بـ https://';
      return;
    }
    if ([f.fb, f.ig, f.tt].some(badUrl)) {
      if (st) st.textContent = 'روابط السوشيال لازم تبدأ بـ https://';
      return;
    }
    var emptyFoot = !f.text && !f.links.length && !f.wa && !f.fb && !f.ig && !f.tt && !f.note;
    if (emptyFoot && !confirm('الفوتر فاضي — حفظه هيمسح فوتر متجرك الحالي. تكمل؟')) return;
    if (btn) { btn.disabled = true; btn.textContent = 'بنحفظ…'; }
    /* نبعت البيكسل الحالي صراحة عشان حفظ الفوتر ما يمسحوش */
    SB.storeExtras(emptyFoot ? null : f, (STORE.store && STORE.store.pixels) || {})
      .then(function (res) { return applyVerified(res); }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = 'حفظ الفوتر'; }
      if (st) st.textContent = emptyFoot ? 'اتمسح الفوتر ✅' : 'اتحفظ ✅';
      toast(emptyFoot ? 'فوتر متجرك اتمسح' : 'فوتر متجرك اتحدث');
    }).catch(function (x) {
      if (btn) { btn.disabled = false; btn.textContent = 'حفظ الفوتر'; }
      if (st) st.textContent = 'مقدرناش نحفظ: ' + (x.message || x);
    });
  });
  $('#stFootClear') && ($('#stFootClear').onclick = function () {
    if (!confirm('مسح فوتر متجرك نهائيًا من المتجر؟ (البيكسل والصور مش هيتأثروا)')) return;
    var btn = $('#stFootClear'), st = $('#stFootState');
    if (btn) btn.disabled = true;
    SB.storeExtras(null, (STORE.store && STORE.store.pixels) || {})
      .then(function (res) { return applyVerified(res); }).then(function () {
        if (btn) btn.disabled = false;
        if (st) st.textContent = 'اتمسح الفوتر ✅';
        toast('فوتر متجرك اتمسح');
      }).catch(function (x) {
        if (btn) btn.disabled = false;
        if (st) st.textContent = 'مقدرناش نمسح: ' + (x.message || x);
      });
  });

  /* حفظ بيكسل الإعلانات */
  $('#pxSave') && ($('#pxSave').onclick = function () {
    var btn = $('#pxSave'), st = $('#pxState');
    var px = {
      google: (($('#pxGoogle') || {}).value || '').trim(),
      meta: (($('#pxMeta') || {}).value || '').replace(/\D/g, ''),
      tiktok: (($('#pxTiktok') || {}).value || '').trim()
    };
    var emptyPx = !px.google && !px.meta && !px.tiktok;
    if (emptyPx && !confirm('خانات البيكسل فاضية — حفظها هيمسح بيكسل متجرك الحالي. تكمل؟')) return;
    if (btn) { btn.disabled = true; btn.textContent = 'بنحفظ…'; }
    /* نبعت الفوتر الحالي صراحة عشان حفظ البيكسل ما يمسحوش */
    SB.storeExtras((STORE.store && STORE.store.footer) || {}, emptyPx ? null : px)
      .then(function (res) { return applyVerified(res); }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = 'حفظ البيكسل'; }
      if (st) st.textContent = emptyPx ? 'اتمسح البيكسل ✅' : 'اتحفظ ✅ — البيكسل شغال على متجرك وصفحات هبوطك';
      toast(emptyPx ? 'بيكسل الإعلانات اتمسح' : 'بيكسل الإعلانات اتحدث');
    }).catch(function (x) {
      if (btn) { btn.disabled = false; btn.textContent = 'حفظ البيكسل'; }
      if (st) st.textContent = 'مقدرناش نحفظ: ' + (x.message || x);
    });
  });

  function resetProductForm() {
    ['#mpId', '#mpName', '#mpPrice', '#mpOld', '#mpImg', '#mpDesc', '#mpStock', '#mpImgs', '#mpBullets', '#mpSource'].forEach(function (s) { var el = $(s); if (el) el.value = ''; });
    if ($('#mpCbHint')) $('#mpCbHint').textContent = '';
    if ($('#mpColor')) $('#mpColor').value = '';
    if ($('#mpActive')) $('#mpActive').value = '1';
    if ($('#mpPlace')) $('#mpPlace').value = 'latest';
    if ($('#mpState')) $('#mpState').textContent = '';
    if ($('#mpSave')) $('#mpSave').textContent = 'حفظ المنتج';
    if ($('#mpDialogTitle')) $('#mpDialogTitle').textContent = 'منتج جديد';
  }
  $('#mpCancel') && ($('#mpCancel').onclick = resetProductForm);

  $('#stMediaSave') && ($('#stMediaSave').onclick = function () {
    var btn = $('#stMediaSave'), st = $('#stMediaState');
    var imgsRaw = (($('#stImgs') || {}).value || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 12);
    if (imgsRaw.some(badUrl)) { if (st) st.textContent = 'روابط الصور لازم تبدأ بـ https://'; return; }
    var imgs = imgsRaw.map(safeUrl);
    var banner = [];
    for (var i = 1; i <= 3; i++) {
      var v = (($('#stBn' + i) || {}).value || '').trim();
      var u = (($('#stBnImg' + i) || {}).value || '').trim();
      if (v.indexOf('p:') === 0) banner.push({ kind: 'product', id: Number(v.slice(2)) });
      else if (u && safeUrl(u)) banner.push({ kind: 'image', url: safeUrl(u) });
      else if (u) banner.push({ kind: 'bad', url: u });
    }
    if (banner.some(function (b) { return b.kind === 'bad'; })) {
      if (st) st.textContent = 'روابط صور البانر لازم تبدأ بـ https://'; return;
    }
    if (!banner.length && !imgs.length &&
        !confirm('الصور والبانر فاضيين — حفظهم هيمسح صور وبانر متجرك الحاليين. تكمل؟')) return;
    if (btn) { btn.disabled = true; btn.textContent = 'بنحفظ…'; }
    if (st) st.textContent = '';
    SB.storeMedia(imgs, banner).then(function (res) { return applyVerified(res); }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = 'حفظ الصور والبانر'; }
      toast((!banner.length && !imgs.length) ? 'صور المتجر والبانر اتمسحوا ✅' : 'صور المتجر والبانر اتحفظوا ✅');
    }).catch(function (x) {
      if (btn) { btn.disabled = false; btn.textContent = 'حفظ الصور والبانر'; }
      if (st) st.textContent = 'مقدرناش نحفظ: ' + (x.message || x);
    });
  });

  /* كتالوج لانج: المسوّق بيختار منتجاته من عندنا بس */
  var CATPRODS = [];
  function loadCatalogPicks() {
    var sel = $('#mpSource');
    if (!sel || !SB.allProducts) return;
    SB.allProducts().then(function (rows) {
      CATPRODS = rows || [];
      sel.innerHTML = '<option value="">— اختار منتج من الكتالوج —</option>' +
        CATPRODS.slice(0, 400).map(function (p) {
          return '<option value="' + esc(p.uid) + '">' + esc(p.name) +
            (Number(p.price) ? ' — ' + money(p.price) : '') + '</option>';
        }).join('');
    }).catch(function (e) {
      if ($('#mpState')) $('#mpState').textContent = '⚠️ مقدرناش نحمّل كتالوج لانج: ' + ((e && e.message) || e);
    });
  }
  function fillFromCatalog(uid) {
    var p = CATPRODS.filter(function (x) { return String(x.uid) === String(uid); })[0];
    if (!p) return;
    if ($('#mpName')) $('#mpName').value = p.name || '';
    /* السعر اللي العميل بيشوفه = السعر الأساسي + العمولة الاسترشادية */
    var baseP = Number(p.price) || 0;
    var commP = Number(p.commission != null ? p.commission : p.commission_num) || 0;
    if ($('#mpPrice')) $('#mpPrice').value = baseP + commP || '';
    if ($('#mpState')) {
      $('#mpState').textContent = baseP
        ? 'السعر الأساسي ' + money(baseP) + (commP ? ' + عمولتك ' + money(commP) : '') +
          ' = سعر العميل ' + money(baseP + commP) + ' (تقدر تعدّله)'
        : '';
    }
    if ($('#mpDesc')) $('#mpDesc').value = p.description || '';
    if ($('#mpStock')) $('#mpStock').value = p.stock == null ? '' : (Number(p.stock) || 0);
    if ($('#mpImg')) $('#mpImg').value = safeUrl((p.images && p.images[0]) || p.image_url || '');
    if ($('#mpImgs')) $('#mpImgs').value = (Array.isArray(p.images) ? p.images.slice(1) : []).map(safeUrl).filter(Boolean).join('\n');
    /* لا وراثة من منتج سابق في النموذج */
    if ($('#mpOld')) $('#mpOld').value = '';
    if ($('#mpBullets')) $('#mpBullets').value = '';
    if ($('#mpColor')) $('#mpColor').value = '';
    paintCbHint();
  }
  $('#mpSource') && $('#mpSource').addEventListener('change', function () { fillFromCatalog(this.value); });

  /* كاش باك العميل على منتجات المتجر: 4% لحد 500 · 3% من 600 لـ1000 */
  function paintCbHint() {
    var el = $('#mpCbHint');
    if (!el) return;
    var price = Number((($('#mpPrice') || {}).value || 0)) || 0;
    if (!price) { el.textContent = 'كاش باك العميل: 4% لحد 500 ج · 3% من 600 لـ1000 ج'; return; }
    var pct = price <= 599 ? 4 : 3;
    var cb = SB.cashbackOf ? SB.cashbackOf(price) : Math.round(price * pct / 100);
    el.textContent = 'كاش باك العميل: ' + pct + '% = ' + money(cb) + ' ج على كل قطعة (بيتحسب تلقائي)';
  }
  $('#mpPrice') && $('#mpPrice').addEventListener('input', paintCbHint);
  function openProductDialog(p) {
    resetProductForm();
    loadCatalogPicks();
    if (p) {
      if ($('#mpId')) $('#mpId').value = p.id;
      if ($('#mpName')) $('#mpName').value = p.name || '';
      if ($('#mpPrice')) $('#mpPrice').value = p.price || 0;
      if ($('#mpOld')) $('#mpOld').value = p.old_price || '';
      if ($('#mpImg')) $('#mpImg').value = p.image_url || '';
      if ($('#mpDesc')) $('#mpDesc').value = p.description || '';
      if ($('#mpColor')) $('#mpColor').value = p.color || '';
      if ($('#mpStock')) $('#mpStock').value = (p.stock == null ? '' : p.stock);
      if ($('#mpImgs')) $('#mpImgs').value = (Array.isArray(p.images) ? p.images : []).join('\n');
      if ($('#mpBullets')) $('#mpBullets').value = (Array.isArray(p.bullets) ? p.bullets : []).join('\n');
      if ($('#mpActive')) $('#mpActive').value = p.active === false ? '0' : '1';
      if ($('#mpSave')) $('#mpSave').textContent = 'حفظ التعديل';
      if ($('#mpDialogTitle')) $('#mpDialogTitle').textContent = 'تعديل: ' + (p.name || 'منتج');
      paintCbHint();
      if ($('#mpSource') && p.source_uid) {
        var sel = $('#mpSource');
        sel.value = String(p.source_uid);
        if (sel.value !== String(p.source_uid)) {
          sel.insertAdjacentHTML('beforeend', '<option value="' + esc(p.source_uid) + '">مصدر المنتج الحالي</option>');
          sel.value = String(p.source_uid);
        }
      }
      if ($('#mpPlace')) $('#mpPlace').value = (p.place || 'latest');
    }
    openDlg('mpDialog');
  }
  $('#mpNew') && $('#mpNew').addEventListener('click', function () { openProductDialog(null); });
  $('#mpForm') && ($('#mpForm').onsubmit = function (e) {
    e.preventDefault();
    var btn = $('#mpSave'), st = $('#mpState');
    var name = (($('#mpName') || {}).value || '').trim();
    if (name.length < 2) { if (st) st.textContent = 'اكتب اسم المنتج'; return; }
    if (btn) { btn.disabled = true; btn.textContent = 'بنحفظ…'; }
    var imgLines = (($('#mpImgs') || {}).value || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    var bulletLines = (($('#mpBullets') || {}).value || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    var srcUid = ($('#mpSource') || {}).value || '';
    var editingNow = (STORE.products || []).filter(function (x) {
      return String(x.id) === String((($('#mpId') || {}).value || ''));
    })[0];
    if (!srcUid && editingNow && editingNow.source_uid) srcUid = String(editingNow.source_uid);
    if (!srcUid) {
      if (btn) { btn.disabled = false; btn.textContent = 'حفظ المنتج'; }
      if (st) st.textContent = 'اختار المنتج من كتالوج لانج الأول — مصدر المنتج مطلوب ومش بيتحفظ فاضي';
      return;
    }
    var allImgs = [(($('#mpImg') || {}).value || '').trim()].concat(imgLines);
    if (allImgs.some(badUrl)) {
      if (btn) { btn.disabled = false; btn.textContent = 'حفظ المنتج'; }
      if (st) st.textContent = 'روابط الصور لازم تبدأ بـ https://';
      return;
    }
    var placeNow = ($('#mpPlace') || {}).value || 'latest';
    var idsBefore = (STORE.products || []).map(function (x) { return String(x.id); });
    var editingId = (($('#mpId') || {}).value || '') || null;
    SB.productSave({
      id: editingId,
      source_uid: srcUid || null,
      active: ($('#mpActive') || {}).value === '0' ? false : true,
      name: name,
      price: (($('#mpPrice') || {}).value || ''),
      old_price: (($('#mpOld') || {}).value || ''),
      image_url: (($('#mpImg') || {}).value || '').trim(),
      description: (($('#mpDesc') || {}).value || '').trim(),
      color: ($('#mpColor') || {}).value || '',
      stock: (($('#mpStock') || {}).value || ''),
      images: imgLines,
      bullets: bulletLines
    }).then(function (res) { return applyVerified(res); }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = 'حفظ المنتج'; }
      if (st) st.textContent = 'اتحفظ ✅';
      /* مكان المنتج في المتجر (أحدث / الأكثر مبيعًا / الأكثر مشاهدة) */
      var pid = editingId;
      if (!pid) {
        var byId = (STORE.products || []).filter(function (x) { return idsBefore.indexOf(String(x.id)) < 0; })
          .sort(function (a, b) { return Number(b.id) - Number(a.id); })[0];
        var byName = (STORE.products || []).filter(function (x) {
          return String(x.name || '').trim() === name &&
                 (!srcUid || String(x.source_uid || '') === String(srcUid));
        }).sort(function (a, b) { return Number(b.id) - Number(a.id); })[0];
        pid = byId ? byId.id : (byName ? byName.id : null);
      }
      var finishProd = function (placeErr) {
        resetProductForm();
        closeDlg('mpDialog');
        loadStats();
        toast(placeErr ? ('المنتج اتحفظ ✅ بس مكان العرض ما اتحفظش: ' + placeErr) : 'المنتج اتحفظ');
      };
      if (pid && SB.productPlace) {
        SB.productPlace(pid, placeNow)
          .then(function (r2) { return r2 ? applyVerified(r2) : null; })
          .then(function () { finishProd(''); })
          .catch(function (e2) { finishProd((e2 && e2.message) || String(e2)); });
      } else finishProd('');
    }).catch(function (x) {
      if (btn) { btn.disabled = false; btn.textContent = 'حفظ المنتج'; }
      if (st) st.textContent = 'مقدرناش نحفظ: ' + (x.message || x);
    });
  });

  function resetLandingForm() {
    ['#lpId', '#lpProd', '#lpTitle', '#lpHead', '#lpPrice', '#lpOld', '#lpImg', '#lpOffer', '#lpBullets', '#lpDiscount', '#lpWa',
     '#lpGallery', '#lpVideo', '#lpFeatures', '#lpQ2', '#lpQ3'].forEach(function (s) { var el = $(s); if (el) el.value = ''; });
    if ($('#lpState')) $('#lpState').textContent = '';
    if ($('#lpActive')) $('#lpActive').value = '1';
    if ($('#lpPxG')) $('#lpPxG').value = '';
    if ($('#lpPxM')) $('#lpPxM').value = '';
    if ($('#lpPxT')) $('#lpPxT').value = '';
    if ($('#lpSave')) $('#lpSave').textContent = 'حفظ الصفحة';
    if ($('#lpDialogTitle')) $('#lpDialogTitle').textContent = 'صفحة عرض جديدة';
  }
  $('#lpCancel') && ($('#lpCancel').onclick = resetLandingForm);
  function openLandingDialog(l) {
    resetLandingForm();
    if (l) {
      var pr = (STORE.products || []).filter(function (x) { return String(x.id) === String(l.product_id); })[0];
      if ($('#lpId')) $('#lpId').value = l.id;
      if ($('#lpProd')) $('#lpProd').value = l.product_id != null ? String(l.product_id) : '';
      if ($('#lpTitle')) $('#lpTitle').value = l.title || '';
      if ($('#lpHead')) $('#lpHead').value = l.headline || '';
      if ($('#lpPrice')) $('#lpPrice').value = l.price || '';
      if ($('#lpOld')) $('#lpOld').value = l.old_price || '';
      if ($('#lpImg')) $('#lpImg').value = l.image_url || '';
      if ($('#lpOffer')) $('#lpOffer').value = l.offer_text || '';
      if ($('#lpWa')) $('#lpWa').value = l.wa_phone || '';
      if ($('#lpDiscount')) $('#lpDiscount').value = l.discount_pct || '';
      var lpx = (l.pixels && typeof l.pixels === 'object') ? l.pixels : {};
      if ($('#lpPxG')) $('#lpPxG').value = lpx.google || '';
      if ($('#lpPxM')) $('#lpPxM').value = lpx.meta || '';
      if ($('#lpPxT')) $('#lpPxT').value = lpx.tiktok || '';
      if ($('#lpBullets')) $('#lpBullets').value = (Array.isArray(l.bullets) ? l.bullets : []).join('\n');
      if ($('#lpGallery')) $('#lpGallery').value = (Array.isArray(l.gallery) ? l.gallery : []).join('\n');
      if ($('#lpVideo')) $('#lpVideo').value = l.video_url || '';
      if ($('#lpFeatures')) $('#lpFeatures').value = (Array.isArray(l.features) ? l.features : []).map(function (f) {
        return [f.title || '', f.text || '', f.img || ''].join(' | ');
      }).join('\n');
      var qmap = {};
      (Array.isArray(l.qty_offers) ? l.qty_offers : []).forEach(function (o) { qmap[Number(o.qty)] = o.price; });
      if ($('#lpQ2')) $('#lpQ2').value = qmap[2] || '';
      if ($('#lpQ3')) $('#lpQ3').value = qmap[3] || '';
      if ($('#lpActive')) $('#lpActive').value = l.active === false ? '0' : '1';
      if ($('#lpSave')) $('#lpSave').textContent = 'حفظ التعديل';
      if ($('#lpDialogTitle')) $('#lpDialogTitle').textContent = 'تعديل: ' + (l.title || 'صفحة عرض');
    }
    openDlg('lpDialog');
  }
  $('#lpNew') && $('#lpNew').addEventListener('click', function () { openLandingDialog(null); });
  /* اختيار المنتج في صفحة الهبوط: نملأ العنوان والسعر (سعر العميل) والصورة */
  $('#lpProd') && $('#lpProd').addEventListener('change', function () {
    var id = this.value;
    var p = (STORE.products || []).filter(function (x) { return String(x.id) === String(id); })[0];
    if (!p) return;
    if ($('#lpTitle') && !(($('#lpTitle') || {}).value || '').trim()) $('#lpTitle').value = p.name || '';
    if ($('#lpPrice') && !(($('#lpPrice') || {}).value || '')) $('#lpPrice').value = Math.round(Number(p.price) || 0);
    if ($('#lpOld') && !(($('#lpOld') || {}).value || '') && p.old_price) $('#lpOld').value = Math.round(Number(p.old_price) || 0);
    if ($('#lpImg') && !(($('#lpImg') || {}).value || '').trim()) $('#lpImg').value = p.image_url || '';
    if ($('#lpBullets') && !(($('#lpBullets') || {}).value || '').trim()) {
      $('#lpBullets').value = (Array.isArray(p.bullets) ? p.bullets : []).join('\n');
    }
  });
  $('#lpForm') && ($('#lpForm').onsubmit = function (e) {
    e.preventDefault();
    var btn = $('#lpSave'), st = $('#lpState');
    var pName = (($('#lpProd') || {}).value || '').trim();
    var prod = pName ? (STORE.products || []).filter(function (p) { return String(p.id) === String(pName); })[0] : null;
    var title = (($('#lpTitle') || {}).value || '').trim() || (prod ? prod.name : '');
    if (title.length < 2) { if (st) st.textContent = 'اكتب عنوان الصفحة أو اختار منتج'; return; }

    var bullets = (($('#lpBullets') || {}).value || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    var gallery = (($('#lpGallery') || {}).value || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    var lpUrls = [(($('#lpImg') || {}).value || '').trim(), (($('#lpVideo') || {}).value || '').trim()].concat(gallery);
    if (lpUrls.some(badUrl)) { if (st) st.textContent = 'روابط الصورة والمعرض والفيديو لازم تبدأ بـ https://'; return; }
    gallery = gallery.map(safeUrl);
    var features = (($('#lpFeatures') || {}).value || '').split('\n').map(function (line) {
      var parts = line.split('|').map(function (x) { return x.trim(); });
      if (!parts[0] && !parts[1]) return null;
      return { title: parts[0] || '', text: parts[1] || '', img: safeUrl(parts[2] || '') };
    }).filter(Boolean);
    var qOffers = [];
    [2, 3].forEach(function (n) {
      var v = Number((($('#lpQ' + n) || {}).value) || 0);
      if (v > 0) qOffers.push({ qty: n, price: v });
    });
    if (btn) { btn.disabled = true; btn.textContent = 'بنحفظ…'; }
    var lpIdNow = ($('#lpId') || {}).value || '';
    var pxNow = {
      google: (($('#lpPxG') || {}).value || '').trim(),
      meta: (($('#lpPxM') || {}).value || '').replace(/\D/g, ''),
      tiktok: (($('#lpPxT') || {}).value || '').trim()
    };
    var pxAny = !!(pxNow.google || pxNow.meta || pxNow.tiktok);
    var codesBefore = (STORE.landings || []).map(function (l) { return String(l.code); });
    SB.landingSave({
      id: lpIdNow || null,
      product_id: prod ? prod.id : null,
      title: title,
      headline: (($('#lpHead') || {}).value || '').trim(),
      sub: (($('#lpOffer') || {}).value || '').trim(),
      price: (($('#lpPrice') || {}).value || ''),
      old_price: (($('#lpOld') || {}).value || ''),
      image_url: safeUrl((($('#lpImg') || {}).value || '').trim()),
      bullets: bullets,
      offer_text: (($('#lpOffer') || {}).value || '').trim(),
      discount_pct: (($('#lpDiscount') || {}).value || ''),
      active: ($('#lpActive') || {}).value === '0' ? false : true,
      wa_phone: (($('#lpWa') || {}).value || '').replace(/\D/g, ''),
      gallery: gallery,
      video_url: safeUrl((($('#lpVideo') || {}).value || '').trim()),
      features: features,
      qty_offers: qOffers
    }).then(function (res) { return applyVerified(res); }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = 'حفظ الصفحة'; }
      if (st) st.textContent = 'اتحفظت ✅';
      /* بيكسل الصفحة: بيتربط بالصفحة اللي اتحفظت دلوقتي */
      var target = null;
      if (lpIdNow) {
        target = (STORE.landings || []).filter(function (l) { return String(l.id) === String(lpIdNow); })[0];
      } else {
        target = (STORE.landings || []).filter(function (l) { return codesBefore.indexOf(String(l.code)) < 0; })[0];
      }
      var finishLp = function (pxErr) {
        resetLandingForm();
        closeDlg('lpDialog');
        loadStats();
        toast(pxErr ? ('الصفحة اتحفظت ✅ بس البيكسل ما اتحفظش: ' + pxErr) : 'صفحة الهبوط اتحفظت');
      };
      /* البيكسل يتبعت دايمًا (حتى فاضي) عشان المسح يشتغل */
      if (target && SB.landingPixels) {
        SB.landingPixels(target.id, pxNow)
          .then(function (r2) { return r2 ? applyVerified(r2) : null; })
          .then(function () { finishLp(''); })
          .catch(function (e2) { finishLp((e2 && e2.message) || String(e2)); });
      } else finishLp(pxAny ? 'مقدرناش نحدد الصفحة المحفوظة لربط البيكسل' : '');
    }).catch(function (x) {
      if (btn) { btn.disabled = false; btn.textContent = 'حفظ صفحة الهبوط'; }
      if (st) st.textContent = 'مقدرناش نحفظ: ' + (x.message || x);
    });
  });

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-mpcart],[data-mpedit],[data-mpdel],[data-lpedit],[data-lpdel]');
    if (!t) return;
    var p;
    if ((p = t.getAttribute('data-mpcart'))) {
      var cp = (STORE.products || []).filter(function (x) { return String(x.id) === String(p); })[0];
      if (!cp) return;
      if (cp.stock != null && !(Number(cp.stock) > 0)) { toast('المنتج ده نفدت كميته'); return; }
      if (((cp.colors || []).filter(Boolean).length) || ((cp.sizes || []).filter(Boolean).length)) { toast('اختار اللون/المقاس الأول من صفحة المنتج'); return; }
      var cartA = []; try { cartA = JSON.parse(localStorage.getItem('ds_cart') || '[]') || []; } catch (e2) { cartA = []; }
      if (!Array.isArray(cartA)) cartA = [];
      var cuid = 'mkp:' + cp.id;
      var hit = cartA.filter(function (x) { return x.uid === cuid && !(x.color || x.size); })[0];
      if (hit) hit.qty = Math.max(1, Math.floor(Number(hit.qty) || 1)) + 1;
      else cartA.push({ uid: cuid, key: cuid, name: cp.name, price: Number(cp.price) || 0, qty: 1, image: cp.image_url || '', store: (STORE.store && STORE.store.ref_code) || '', cashback: Math.max(0, Number(cp.cashback) || 0), color: '', size: '' });
      try { localStorage.setItem('ds_cart', JSON.stringify(cartA)); } catch (e3) {}
      location.href = 'cart.html';
      return;
    }
    if ((p = t.getAttribute('data-mpedit'))) {
      var pr = (STORE.products || []).filter(function (x) { return String(x.id) === String(p); })[0];
      if (!pr) return;
      openProductDialog(pr);
      return;
    }
    if ((p = t.getAttribute('data-mpdel'))) {
      var dp = (STORE.products || []).filter(function (x) { return String(x.id) === String(p); })[0] || {};
      if (!confirm('حذف منتج «' + (dp.name || p) + '» (' + money(dp.price) + ') من متجرك نهائيًا؟')) return;
      t.disabled = true;
      SB.productDelete(p).then(function (res) { return applyVerified(res); })
        .then(function () { toast('المنتج اتشال'); })
        .catch(function (x) { t.disabled = false; toast('مقدرناش نحذف: ' + (x.message || x)); });
      return;
    }
    if ((p = t.getAttribute('data-lpedit'))) {
      var l = (STORE.landings || []).filter(function (x) { return String(x.id) === String(p); })[0];
      if (!l) return;
      openLandingDialog(l);
      return;
    }
    if ((p = t.getAttribute('data-lpdel'))) {
      var dl = (STORE.landings || []).filter(function (x) { return String(x.id) === String(p); })[0] || {};
      if (!confirm('حذف/إيقاف صفحة هبوط «' + (dl.title || p) + '» (كود ' + (dl.code || '—') + ')؟ اللينك بتاعها هيوقف.')) return;
      t.disabled = true;
      SB.landingDelete(p).then(function (res) { return applyVerified(res); })
        .then(function () { toast('الصفحة اتوقفت'); })
        .catch(function (x) { t.disabled = false; toast('مقدرناش نحذف: ' + (x.message || x)); });
      return;
    }
  });

  function boot() {
    if (window.__adminOnly) return;
    if (SB.amIAdmin) {
      SB.amIAdmin().then(function (isA) {
        if (isA) { window.__adminOnly = true; return; }
        loadStore();
      }).catch(function () { loadStore(); });
      return;
    }
    loadStore();
  }
  document.addEventListener('click', function (e) {
    var tab = e.target.closest && e.target.closest('.ds-tab[data-tab]');
    if (!tab) return;
    var t = tab.getAttribute('data-tab');
    if (t === 'store') loadStore();
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 800);
})();
