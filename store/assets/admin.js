/* ==========================================================
   admin.js — لوحة الأدمن: الطلبات والحالات، المنتجات والأقسام،
   طلبات المسوّقين، أسعار الشحن، وإعدادات المساعد.
   ========================================================== */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var SB = window.SB;
  var ADMIN_OK = false; /* مفيش تحميل بيانات أدمن قبل ما التحقق ينجح */
  var OWNER_OK = null; /* تبويب المساعد للمالك فقط — null = لسه بنتحقق */
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r|%]/.test(s.replace(/^\s+/, ''))) s = "'" + s;
    return s;
  }
  function logAct(text) {
    if (window.__langLogActivity) {
      try { window.__langLogActivity(text); } catch (e) {}
    }
  }
  /* تعديلات غير محفوظة: أي إدخال في جداول/نماذج الأدمن يعلّم الصفحة */
  var DIRTY = {};
  function markDirty(scope) { DIRTY[scope] = true; }
  function clearDirty(scope) { delete DIRTY[scope]; }
  function dirtyScopes() { return Object.keys(DIRTY).filter(function (k) { return DIRTY[k]; }); }
  function confirmDiscard(scope, what) {
    if (scope && !DIRTY[scope]) return true;
    if (!scope && !dirtyScopes().length) return true;
    return confirm('عندك تعديلات غير محفوظة' + (what ? ' في ' + what : '') +
      ' — لو كملت هتضيع. تكمل وتتجاهلها؟');
  }
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t || !ADMIN_OK) return;
    if (t.closest && t.closest('#mgTable')) markDirty('manage');
    else if (t.closest && t.closest('#admShipTable')) markDirty('shipping');
    else if (t.closest && t.closest('#prodForm')) markDirty('product');
    else if (t.closest && t.closest('#ap-site')) markDirty('site');
    else if (t.closest && t.closest('#admOrdTable')) markDirty('orders');
  });
  window.addEventListener('beforeunload', function (e) {
    if (!dirtyScopes().length) return;
    e.preventDefault();
    e.returnValue = '';
  });
  /* حارس عام: قبل نجاح التحقق مفيش ضغط/إرسال/تغيير يوصّل لأي تحميل أو حفظ
     (المسموح بس: إعادة المحاولة، الخروج، القائمة، والروابط العادية) */
  ['click', 'submit', 'change', 'input'].forEach(function (type) {
    document.addEventListener(type, function (e) {
      if (ADMIN_OK) return;
      var t = e.target;
      if (t && t.closest && t.closest('#admBootRetry, #admOut, #admBurger, #admClose, #admMask, a[href]')) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    }, true);
  });
  /* رابط آمن للعرض: http/https أو نسبي بس — javascript:/data: وغيرها بتتمنع */
  function safeUrl(v) {
    var raw = String(v == null ? '' : v).trim();
    if (!raw || raw.indexOf('\\') >= 0) return '';
    try {
      var u = new URL(raw, location.href);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      return u.href;
    } catch (e) { return ''; }
  }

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
    try { return d.toLocaleDateString('ar-EG-u-nu-latn', { day: '2-digit', month: '2-digit', year: 'numeric' }); }
    catch (e) { return d.toISOString().slice(0, 10); }
  }
  function toast(msg) {
    var t = $('#toast2');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }
  function state(msg, bad) {
    var el = $('#aiState');
    if (!el) return;
    el.textContent = msg;
    el.style.color = bad ? '#b42318' : '#1c7a45';
  }
  function log(msg) {
    var el = $('#genLog');
    if (!el) return;
    el.textContent += (el.textContent ? '\n' : '') + msg;
    el.scrollTop = el.scrollHeight;
  }

  /* الحالات المعتمدة (نفس ترتيب اللوحة) */
  var STATUSES = ['جديد', 'قيد التأكيد', 'مؤكد', 'جاري التحضير', 'تم التحضير', 'تم الشحن', 'تم التسليم', 'ملغي', 'مرتجع', 'لا يرد'];
  var STATUS_CLASS = {
    'جديد': 'pending', 'قيد التأكيد': 'pending', 'مؤكد': 'confirmed', 'جاري التحضير': 'prep', 'تم التحضير': 'prepared',
    'تم الشحن': 'shipped', 'تم التسليم': 'delivered', 'ملغي': 'cancelled', 'مرتجع': 'returned', 'لا يرد': 'noreply'
  };
  function cls(s) { return STATUS_CLASS[s] || 'pending'; }

  /* ---------------- التابات ---------------- */
  var PANE_TITLES = {
    overview: 'نظرة عامة', stores: 'المتاجر', landings: 'صفحات الهبوط',
    accounts: 'الحسابات والأرقام',
    orders: 'الطلبات', customers: 'العملاء', marketers: 'المسوّقين', products: 'إضافة/تعديل منتج', manage: 'إدارة كل منتجات الموقع', cashback: 'كاش باك العملاء',
    shipping: 'أسعار الشحن', payouts: 'سحب العمولات', requests: 'طلبات المنتجات',
    site: 'بيانات الموقع', faq: 'أسئلة وأجوبة الدعم', ai: 'إعدادات المساعد'
  };
  /* شريط أخطاء ظاهر — عشان أي مشكلة تبان بدل صفحة فاضية */
  function admErr(msg) {
    var bar = document.getElementById('admErrBar');
    if (!bar) return;
    bar.hidden = false;
    bar.textContent = 'مشكلة: ' + String(msg || '').slice(0, 300);
  }
  window.addEventListener('error', function (e) { admErr((e && e.message) || 'خطأ في الصفحة'); });
  window.addEventListener('unhandledrejection', function (e) {
    var r = e && e.reason;
    admErr((r && (r.message || r)) || 'خطأ غير متوقع');
  });

  function setCountBadge(id, n) {
    var el = document.getElementById(id);
    if (!el) return;
    n = Number(n) || 0;
    el.textContent = n ? String(n) : '';
    el.hidden = !n;
  }
  function showPane(t) {
    if (!PANE_TITLES[t]) t = 'orders';
    if (t === 'ai' && OWNER_OK !== true) {
      t = 'overview';
      toast(OWNER_OK === null ? 'بننتأكد من صلاحية المالك…' : 'تبويب المساعد للحساب الأساسي بس');
    }
    $$('.adm-tab').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-t') === t); });
    $$('.adm-pane').forEach(function (p) { p.hidden = p.id !== 'ap-' + t; });
    if ($('#admTitle')) $('#admTitle').textContent = PANE_TITLES[t] || 'لوحة الأدمن';
    document.title = (PANE_TITLES[t] || 'لوحة الأدمن') + ' | لوحة الأدمن | لانج-lang';
    try { history.replaceState(null, '', '#' + t); } catch (e) { location.hash = t; }
    closeAdmSide();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* سايد بار الأدمن (موبايل) */
  function openAdmSide() {
    if ($('#admSide')) $('#admSide').classList.add('open');
    if ($('#admMask')) $('#admMask').classList.add('on');
    document.body.classList.add('ds-open');
  }
  function closeAdmSide() {
    if ($('#admSide')) $('#admSide').classList.remove('open');
    if ($('#admMask')) $('#admMask').classList.remove('on');
    document.body.classList.remove('ds-open');
  }
  $('#admBurger') && $('#admBurger').addEventListener('click', openAdmSide);
  $('#admClose') && $('#admClose').addEventListener('click', closeAdmSide);
  $('#admMask') && $('#admMask').addEventListener('click', closeAdmSide);
  $('#admOut') && $('#admOut').addEventListener('click', function () {
    try { SB.signOut(); } catch (e) {}
    location.replace('login.html');
  });
  $$('.adm-tab').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!ADMIN_OK) return;
      var t = b.getAttribute('data-t');
      if (t === 'ai' && OWNER_OK !== true) {
        toast(OWNER_OK === null ? 'بننتأكد من صلاحية المالك…' : 'تبويب المساعد للحساب الأساسي بس');
        return;
      }
      var cur = (location.hash || '').replace('#', '');
      if (t !== cur && !confirmDiscard(null, 'التبويب الحالي')) return;
      if (t !== cur) DIRTY = {};
      showPane(t);
      try { loadTab(t); } catch (x) { console.warn('tab load failed', t, x); }
    });
  });
  /* ---------------- طابور العملاء (سحب رصيد + طلبات منتجات) ---------------- */
  function loadCustQueue() {
    if (!ADMIN_OK) return;
    var wd = $('#admCustWd'), rq = $('#admCustRq');
    if (wd) wd.innerHTML = '<div class="dash-empty">بنحمّل…</div>';
    if (!SB.adminCustQueue) return;
    SB.adminCustQueue().then(function (d) {
      d = d || {};
      var W = d.withdrawals || [], R = d.requests || [];
      if (wd) wd.innerHTML = W.length ? W.map(function (w) {
        return '<div class="req-item"><div><b>' + esc(w.amount) + ' ج — ' + esc(w.email) + '</b>' +
          '<small>' + esc(w.method || '') + ' · ' + esc(w.account || '') + ' · ' + esc(String(w.created_at || '').slice(0, 10)) + '</small>' +
          '<small dir="ltr">' + esc(w.phone || '') + '</small></div>' +
          '<div style="display:flex; gap:.3rem; flex-wrap:wrap">' +
          (String(w.status) === 'pending'
            ? '<button type="button" class="btn btn-brand btn-sm" data-cw="' + esc(w.id) + '" data-st="paid">تم الدفع</button>' +
              '<button type="button" class="btn btn-ghost2 btn-sm" data-cw="' + esc(w.id) + '" data-st="rejected">رفض</button>'
            : '<span class="acc-tag">' + esc(w.status) + '</span>') +
          '</div></div>';
      }).join('') : '<div class="dash-empty">مفيش طلبات سحب</div>';
      if (rq) rq.innerHTML = R.length ? R.map(function (r) {
        return '<div class="req-item"><div><b>' + esc(r.title) + '</b>' +
          '<small>' + esc(r.email) + ' · ' + esc(String(r.created_at || '').slice(0, 10)) + '</small>' +
          (r.note ? '<small>' + esc(String(r.note).slice(0, 140)) + '</small>' : '') +
          (r.link ? '<small dir="ltr">' + esc(r.link) + '</small>' : '') + '</div>' +
          '<div style="display:flex; gap:.3rem; flex-wrap:wrap">' +
          (String(r.status) === 'new'
            ? '<button type="button" class="btn btn-brand btn-sm" data-cr="' + esc(r.id) + '" data-st="done">تم</button>' +
              '<button type="button" class="btn btn-ghost2 btn-sm" data-cr="' + esc(r.id) + '" data-st="rejected">رفض</button>'
            : '<span class="acc-tag">' + esc(r.status) + '</span>') +
          '</div></div>';
      }).join('') : '<div class="dash-empty">مفيش طلبات منتجات</div>';
      Array.prototype.forEach.call(document.querySelectorAll('[data-cw],[data-cr]'), function (b) {
        b.onclick = function () {
          var kind = b.hasAttribute('data-cw') ? 'withdrawal' : 'request';
          var id = b.getAttribute('data-cw') || b.getAttribute('data-cr');
          var stW = b.getAttribute('data-st');
          if (!confirm(kind === 'withdrawal'
            ? (stW === 'paid' ? 'تأكد إنك حوّلت المبلغ فعلاً وتعلّم السحب مدفوع؟' : 'ترفض طلب السحب ده؟')
            : 'تنفذ الإجراء ده على طلب العميل؟')) return;
          b.disabled = true;
          SB.adminCustSet(kind, id, stW, null).then(function () {
            logAct((kind === 'withdrawal'
              ? (stW === 'paid' ? 'علّم سحب رصيد عميل مدفوع #' : 'رفض سحب رصيد عميل #')
              : 'نفّذ إجراء على طلب عميل #') + id);
            return loadCustQueue();
          }).catch(function (x) { alert(x.message || x); b.disabled = false; });
        };
      });
    }).catch(function (x) {
      var m = '<div class="dash-empty">⚠️ تعذّر التحميل: ' + esc(x.message || x) + '</div>';
      if (wd) wd.innerHTML = m;
      if (rq) rq.innerHTML = m;
    });
  }
  $('#admCustReload') && $('#admCustReload').addEventListener('click', loadCustQueue);

  function loadTab(t) {
      if (!ADMIN_OK) return;
      if (t === 'overview') loadOverview();
      if (t === 'marketers') loadMarketers('');
      if (t === 'stores') loadStores();
      if (t === 'landings') loadLandings();
      if (t === 'manage') loadManage();
      if (t === 'products') { loadCats(); loadPrPick(); loadPrList(); }
      if (t === 'orders') loadOrders();
      if (t === 'site') loadSite();
      if (t === 'faq') loadFaq();
      if (t === 'shipping') loadShipping();
      if (t === 'payouts') loadPayouts();
      if (t === 'cashback') loadCustCashback();
      if (t === 'requests') { loadRequests(); loadCustQueue(); }
      if (t === 'customers') loadCustomers((($('#admCustSearch') || {}).value || ''));
      if (t === 'accounts') loadAccounts();
      if (t === 'ai' && OWNER_OK === true) loadAiStatus();
  }

  /* ---------------- الطلبات ---------------- */
  var ORDERS = [];
  function loadOrders() {
    if (!ADMIN_OK) return;
    var tb = $('#admOrdTable tbody');
    if (tb) tb.innerHTML = '<tr><td colspan="7" class="dash-empty">بنحمّل…</td></tr>';
    var get = SB.adminOrdersFull ? SB.adminOrdersFull() : SB.adminOrders();
    get.then(function (rows) {
      if (!rows || !rows.length) return SB.adminOrders();
      return rows;
    }).then(function (rows) {
      ORDERS = rows || [];
      paintOrders();
    }).catch(function (e) {
      if (tb) tb.innerHTML = '<tr><td colspan="7" class="dash-empty">' + esc(e.message || 'مقدرناش نحمّل الطلبات') + '</td></tr>';
    });
  }
  function paintOrders() {
    var tb = $('#admOrdTable tbody');
    if (!tb) return;
    var q = (($('#admOrdSearch') || {}).value || '').trim().toLowerCase();
    var rows = ORDERS.filter(function (o) {
      if (!q) return true;
      return (String(o.order_no || '') + ' ' + String(o.pname || '') + ' ' + String(o.customer_name || '') + ' ' + String(o.customer_phone || ''))
        .toLowerCase().indexOf(q) >= 0;
    });
    tb.innerHTML = rows.length ? rows.map(function (o) {
      var st = o.status || 'قيد التأكيد';
      var needReason = st === 'ملغي' || st === 'مرتجع';
      return '<tr data-id="' + esc(o.id) + '">' +
        '<td dir="ltr" style="text-align:right">' + esc(o.order_no ? ('DS-' + o.order_no) : '—') + '</td>' +
        '<td>' + esc(o.pname || '—') +
          (o.mk_confirmed ? '<br><small style="color:#0f766e;font-weight:900">✔ أكده المسوّق بنفسه — الشحن عليه ' + esc(String(o.mk_ship_liability || 0)) + ' ج' + (o.ship_eta_days ? ' · ' + esc(String(o.ship_eta_days)) + ' يوم شحن' : '') + '</small>' : '') +
          ((o.items && o.items.length > 1)
            ? '<br><small style="color:#0f766e; font-weight:900">' + o.items.length.toLocaleString('en-US') + ' منتجات في أوردر واحد</small>' +
              '<br><small style="color:#8b92ab">' + esc(o.items.map(function (x) {
                return (x.name || 'منتج') + ' ×' + (x.qty || 1);
              }).join(' · ').slice(0, 100)) + '</small>'
            : '') +
          (o.source === 'store' ? ' <small style="color:#5b4bff; font-weight:900">· متجر</small>'
            : (o.source === 'landing' ? ' <small style="color:#0d9488; font-weight:900">· صفحة هبوط</small>'
              : (o.source === 'direct' ? ' <small style="color:#8b92ab">· مباشر</small>' : ''))) +
          (o.marketer_ref ? '<br><small style="color:#8b92ab" dir="ltr">' + esc(o.marketer_ref) + '</small>' : '') +
          '<br><small style="color:#8b92ab">' + esc(fmtDate(o.created_at)) + '</small></td>' +
        '<td>' + esc(o.customer_name || '—') + '<br><small style="color:#8b92ab">' + esc(o.customer_phone || '') + '</small></td>' +
        '<td>' + esc(o.city || '—') + '</td>' +
        '<td><b>' + money(o.total) + '</b>' +
          (Number(o.cashback_amount) > 0
            ? '<br><small style="color:#8b92ab">كاش باك ' + money(o.cashback_amount) +
              (o.cashback_mode === 'customer' ? ' — للعميل' : (o.cashback_mode === 'discount' ? ' — خصم' : ' — للمسوّق')) +
              (o.cb_pay_info ? ' · ' + esc(o.cb_pay_info) : '') + '</small>'
            : '') + '</td>' +
        '<td><span class="tag ' + cls(st) + '">' + esc(st) + '</span></td>' +
        '<td>' +
          '<select class="adm-row-sel" data-sel="' + esc(o.id) + '">' +
            (STATUSES.indexOf(st) < 0 ? '<option selected>' + esc(st) + '</option>' : '') +
            STATUSES.map(function (s) { return '<option' + (s === st ? ' selected' : '') + '>' + s + '</option>'; }).join('') +
          '</select>' +
          '<input class="adm-reason" data-rsn="' + esc(o.id) + '" placeholder="' + (st === 'مرتجع' ? 'سبب المرتجع' : 'سبب الإلغاء') + '" value="' + esc(o.status_reason || '') + '"' + (needReason ? '' : ' hidden') + ' />' +
          '<button type="button" class="btn btn-soft btn-sm adm-save" data-ord-save="' + esc(o.id) + '">حفظ</button>' +
          '<a class="btn btn-soft btn-sm" href="order-view.html?id=' + encodeURIComponent(o.id) + '" target="_blank" rel="noopener">تفاصيل وشات</a>' +
          '<button type="button" class="btn btn-ghost2 btn-sm" data-ordel="' + esc(o.id) + '">حذف</button>' +
        '</td></tr>';
    }).join('') : '<tr><td colspan="7" class="dash-empty">' +
      (q ? 'مفيش طلبات مطابقة للبحث.' :
        'مفيش طلبات لحد الآن — أي عميل يطلب من المتجر أو صفحة هبوط هيظهر هنا فورًا مع حالته وشات المتابعة.<br/>' +
        '<a class="btn btn-soft btn-sm" href="index.html" target="_blank" rel="noopener" style="margin-top:.5rem">افتح المتجر واطلب تجربة</a>') +
      '</td></tr>';
  }
  var ordSearchPrev = '';
  $('#admOrdSearch') && $('#admOrdSearch').addEventListener('input', function () {
    if (DIRTY.orders && !confirmDiscard('orders', 'حالات الطلبات')) { this.value = ordSearchPrev; return; }
    if (DIRTY.orders) clearDirty('orders');
    ordSearchPrev = this.value;
    paintOrders();
  });

  document.addEventListener('change', function (e) {
    var sel = e.target.closest && e.target.closest('[data-sel]');
    if (!sel) return;
    var id = sel.getAttribute('data-sel');
    var rsn = document.querySelector('[data-rsn="' + id + '"]');
    if (!rsn) return;
    var need = sel.value === 'ملغي' || sel.value === 'مرتجع';
    rsn.hidden = !need;
    rsn.placeholder = sel.value === 'مرتجع' ? 'سبب المرتجع (مطلوب)' : 'سبب الإلغاء (مطلوب)';
    if (need) rsn.focus();
  });

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ord-save]');
    if (!b || !ADMIN_OK) return;
    var id = b.getAttribute('data-ord-save');
    var sel = document.querySelector('[data-sel="' + id + '"]');
    var rsn = document.querySelector('[data-rsn="' + id + '"]');
    var st = sel ? sel.value : '';
    var reason = rsn ? rsn.value.trim() : '';
    if ((st === 'ملغي' || st === 'مرتجع') && reason.length < 3) {
      toast(st === 'مرتجع' ? 'اكتب سبب المرتجع' : 'اكتب سبب الإلغاء');
      if (rsn) { rsn.hidden = false; rsn.focus(); }
      return;
    }
    var ordRow = ORDERS.filter(function (o) { return String(o.id) === String(id); })[0] || {};
    if (['ملغي', 'مرتجع', 'تم التسليم'].indexOf(st) >= 0 &&
        st !== (ordRow.status || '')) {
      var who = (ordRow.order_no ? 'DS-' + ordRow.order_no : '#' + id) +
        ' — ' + (ordRow.customer_name || 'عميل') + ' — ' + money(ordRow.total);
      if (!confirm('تأكيد تغيير حالة طلب ' + who + ' من «' + (ordRow.status || '—') +
          '» إلى «' + st + '»؟' +
          (st === 'تم التسليم' ? '\nالتسليم بيأكد العمولة والكاش باك.' : '') +
          (reason ? '\nالسبب: ' + reason : ''))) return;
    }
    b.disabled = true; b.textContent = '…';
    SB.setOrderStatus(id, st, reason).then(function () {
      b.disabled = false; b.textContent = 'حفظ';
      clearDirty('orders');
      toast('اتحدّثت الحالة ✅');
      logAct('غيّر حالة أوردر ' + (ordRow.order_no ? 'DS-' + ordRow.order_no : id) + ' إلى ' + st);
      var row = ORDERS.filter(function (o) { return String(o.id) === String(id); })[0];
      if (row) { row.status = st; row.status_reason = reason || null; }
      paintOrders();
    }).catch(function (x) {
      b.disabled = false; b.textContent = 'حفظ';
      toast('مقدرناش نحفظ: ' + (x.message || x));
    });
  });

  /* ---------------- المنتجات والأقسام ---------------- */
  var CATS = [];
  function loadCats() {
    if (!ADMIN_OK) return Promise.resolve([]);
    return SB.categoriesAll().then(function (rows) {
      CATS = rows || [];
      var sel = $('#prCat');
      if (!sel) return;
      sel.innerHTML = '<option value="">بدون تصنيف</option>' + CATS.map(function (c) {
        return '<option value="' + esc(c.label) + '">' + esc(c.label) + '</option>';
      }).join('');
    }).catch(function (e) {
      toast('مقدرناش نحمّل الأقسام: ' + ((e && e.message) || e));
      var sel2 = $('#prCat');
      if (sel2) sel2.innerHTML = '<option value="">⚠️ مقدرناش نحمّل الأقسام</option>';
    });
  }
  $('#prAddCat') && $('#prAddCat').addEventListener('click', function () {
    var inp = $('#prNewCat');
    var label = (inp && inp.value || '').trim();
    if (label.length < 2) return toast('اكتب اسم التصنيف');
    var b = this;
    b.disabled = true; b.textContent = '…';
    SB.addCategory(label).then(function (res) {
      b.disabled = false; b.textContent = 'إضافة';
      if (res && res.label) {
        CATS.push(res);
        var sel = $('#prCat');
        if (sel) sel.insertAdjacentHTML('beforeend', '<option value="' + esc(res.label) + '" selected>' + esc(res.label) + '</option>');
        if (inp) inp.value = '';
        toast('اتضاف التصنيف ✅');
      }
    }).catch(function (x) {
      b.disabled = false; b.textContent = 'إضافة';
      toast('مقدرناش نضيف: ' + (x.message || x));
    });
  });
  function splitList(v) {
    return String(v || '').split(/[,\n،]/).map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function resetProdForm() {
    var f = $('#prodForm');
    if (!f) return;
    f.reset();
    if ($('#prUid')) $('#prUid').value = '';
    if ($('#prTitle')) $('#prTitle').textContent = 'إضافة منتج جديد';
    if ($('#prSave')) $('#prSave').textContent = 'حفظ المنتج';
    if ($('#prState')) $('#prState').textContent = '';
    ['#prImages', '#prDetails', '#prNotes', '#prSizes', '#prColors', '#prMaterial', '#prWarranty',
      '#prVideo', '#prDrive', '#prRank', '#prComm', '#prCash', '#prStock'].forEach(function (sel) {
      var el = $(sel); if (el) el.value = '';
    });
    if ($('#prActive')) $('#prActive').value = '1';
    if ($('#prHot')) $('#prHot').value = '0';
  }
  function fillProdForm(p) {
    if (!p) return;
    resetProdForm();
    if ($('#prUid')) $('#prUid').value = p.uid || '';
    if ($('#prTitle')) $('#prTitle').textContent = 'تعديل منتج: ' + (p.name || '');
    if ($('#prSave')) $('#prSave').textContent = 'حفظ التعديل';
    if ($('#prName')) $('#prName').value = p.name || '';
    if ($('#prPrice')) $('#prPrice').value = Number(p.price) || 0;
    if ($('#prComm')) $('#prComm').value = Number(p.commission) || 0;
    if ($('#prCash')) $('#prCash').value = Number(p.cashback) || 0;
    if ($('#prStock')) $('#prStock').value = p.stock == null ? '' : Number(p.stock);
    if ($('#prImage')) $('#prImage').value = p.image_url || '';
    if ($('#prImages')) $('#prImages').value = (Array.isArray(p.images) ? p.images : []).filter(Boolean).join('\n');
    if ($('#prDesc')) $('#prDesc').value = p.description || '';
    if ($('#prDetails')) $('#prDetails').value = p.details || '';
    if ($('#prNotes')) $('#prNotes').value = p.notes || '';
    if ($('#prSizes')) $('#prSizes').value = (Array.isArray(p.sizes) ? p.sizes : []).join(', ');
    if ($('#prColors')) $('#prColors').value = (Array.isArray(p.colors) ? p.colors : []).join(', ');
    if ($('#prMaterial')) $('#prMaterial').value = p.material || '';
    if ($('#prWarranty')) $('#prWarranty').value = p.warranty || '';
    if ($('#prVideo')) $('#prVideo').value = p.video_url || '';
    if ($('#prDrive')) $('#prDrive').value = p.drive_url || '';
    if ($('#prRank')) $('#prRank').value = p.rank == null ? '' : Number(p.rank);
    if ($('#prActive')) $('#prActive').value = p.active === false ? '0' : '1';
    if ($('#prHot')) $('#prHot').value = p.hot ? '1' : '0';
    loadCats().then(function () {
      if ($('#prCat')) {
        $('#prCat').value = p.category || '';
        if ($('#prCat').value !== (p.category || '') && p.category) {
          $('#prCat').insertAdjacentHTML('beforeend', '<option value="' + esc(p.category) + '">' + esc(p.category) + '</option>');
          $('#prCat').value = p.category;
        }
      }
    }).catch(function () {});
    showPane('products');
  }
  /* قائمة منسدلة بكل منتجات الموقع — بتتحدّث كل مرة تفتح التاب */
  /* ---------------- دليل منتجات الموقع (تاب إضافة/تعديل منتج) ---------------- */
  var PRLIST = [];
  function prListPaint() {
    var tb = $('#prListRows');
    if (!tb) return;
    var q = (($('#prListSearch') || {}).value || '').trim().toLowerCase();
    var rows = PRLIST.filter(function (p) {
      if (!q) return true;
      return String(p.name || '').toLowerCase().indexOf(q) >= 0 ||
        String(p.category || '').toLowerCase().indexOf(q) >= 0;
    });
    tb.innerHTML = rows.length ? rows.map(function (p) {
      return '<tr data-pruid="' + esc(p.uid) + '">' +
        '<td style="min-width:170px"><b>' + esc(p.name || '—') + '</b>' +
          (p.image ? '<br/><small style="color:#8b92ab">صورة موجودة</small>' : '') + '</td>' +
        '<td><b>' + money(p.price) + '</b>' + (Number(p.oldPrice) > 0 ? '<br/><small style="color:#8b92ab"><s>' + money(p.oldPrice) + '</s></small>' : '') + '</td>' +
        '<td>' + esc(p.category || '—') + '</td>' +
        '<td>' + (p.stock == null ? '—' : Number(p.stock)) + '</td>' +
        '<td><span class="tag ' + (p.active === false ? 'cancelled' : 'delivered') + '">' + (p.active === false ? 'مخفي' : 'ظاهر') + '</span></td>' +
        '<td style="white-space:nowrap">' +
          '<button type="button" class="btn btn-brand btn-sm" data-predit="' + esc(p.uid) + '">تعديل</button> ' +
          '<a class="btn btn-soft btn-sm" href="product.html?p=' + encodeURIComponent(encLink(p.uid)) + '" target="_blank" rel="noopener">معاينة</a>' +
        '</td></tr>';
    }).join('') : '<tr><td colspan="6" class="dash-empty">' +
      (q ? 'مفيش منتج بالبحث ده.' : 'مفيش منتجات لسه — ضيف منتج جديد من الفورم تحت أو ارفع شيت إكسل.') + '</td></tr>';
    if ($('#prListCount')) $('#prListCount').textContent = 'إجمالي ' + rows.length + ' منتج' + (q ? ' (نتيجة بحث)' : '');
  }
  function encLink(v) {
    try { return btoa(unescape(encodeURIComponent(String(v || '')))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
    catch (e) { return String(v || ''); }
  }
  function loadPrList() {
    var tb = $('#prListRows');
    if (tb) tb.innerHTML = '<tr><td colspan="6" class="dash-empty">بنحمّل منتجات الموقع…</td></tr>';
    SB.allProducts(true).then(function (all) {
      PRLIST = (all || []).map(function (p) {
        var o = p || {};
        o.uid = o.uid || o.key;
        o.oldPrice = o.old_price || 0;
        o.image = o.image_url || '';
        o.active = o.active !== false;
        return o;
      });
      if (PRLIST.length) prListPaint();
      return SB.adminProducts('').then(function (rows) {
        rows = rows || [];
        if (!rows.length) return;
        PRLIST = rows.map(function (p) {
          return { uid: p.uid, name: p.name, price: p.price, oldPrice: p.oldPrice || p.old_price || 0,
                   category: p.category || '', stock: p.stock, active: p.active !== false, image: p.image || p.image_url || '' };
        });
        prListPaint();
      }).catch(function (e) {
        if ($('#prListCount')) $('#prListCount').textContent =
          '⚠️ بيانات الأدمن ما اتحملتش (' + ((e && e.message) || e) + ') — المعروض من الكتالوج العام';
      });
    }).catch(function (e) {
      if (tb) tb.innerHTML = '<tr><td colspan="6" class="dash-empty">⚠️ ' + esc((e && e.message) || 'مقدرناش نحمّل المنتجات') + '</td></tr>';
    });
  }
  $('#prListSearch') && $('#prListSearch').addEventListener('input', prListPaint);
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-predit]');
    if (!b) return;
    openProductEditor(b.getAttribute('data-predit'));
    var f = $('#prodForm');
    if (f && f.scrollIntoView) f.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  function loadPrPick() {
    var sel = $('#prPick');
    if (!sel) return;
    var cur = (($('#prUid') || {}).value || '');
    sel.innerHTML = '<option value="">— بنحمّل منتجات الموقع… —</option>';
    SB.adminProducts('').then(function (rows) {
      rows = rows || [];
      if (!rows.length) { sel.innerHTML = '<option value="">— مفيش منتجات لسه —</option>'; return; }
      sel.innerHTML = '<option value="">— منتج جديد (إضافة) —</option>' + rows.map(function (p) {
        var label = (p.name || 'منتج') + (p.category ? ' — ' + p.category : '') +
          (p.active === false ? ' (مخفي)' : '');
        return '<option value="' + esc(p.uid) + '"' + (p.uid === cur ? ' selected' : '') + '>' + esc(label) + '</option>';
      }).join('');
    }).catch(function () {
      sel.innerHTML = '<option value="">— مقدرناش نحمّل المنتجات —</option>';
    });
  }
  $('#prPick') && $('#prPick').addEventListener('change', function () {
    var uid = this.value;
    if (!uid) { resetProdForm(); loadPrPick(); return; }
    openProductEditor(uid);
  });

  function openProductEditor(uid) {
    if (!confirmDiscard('product', 'نموذج المنتج')) return;
    clearDirty('product');
    /* بيانات الكتالوج ناقصة (وصف/صور/عمولة) — فتحها في المحرر وحفظها يمسح الباقي،
       فلا نفتح إلا بيانات الأدمن الكاملة من السيرفر */
    SB.adminProduct(uid).then(function (p) {
      if (!p) return toast('المنتج مش موجود على السيرفر');
      fillProdForm(p);
      clearDirty('product');
    }).catch(function (x) {
      toast('مقدرناش نفتح المنتج ببياناته الكاملة: ' + (x.message || x) + ' — ما فتحناش نسخة ناقصة عشان الحفظ ما يمسحش بيانات');
    });
  }
  $('#prReset') && $('#prReset').addEventListener('click', resetProdForm);

  $('#prodForm') && ($('#prodForm').onsubmit = function (e) {
    e.preventDefault();
    var uid = (($('#prUid') || {}).value || '').trim();
    var name = (($('#prName') || {}).value || '').trim();
    var price = Number((($('#prPrice') || {}).value) || 0);
    if (name.length < 3) return toast('اكتب اسم المنتج');
    if (!price) return toast('اكتب سعر المنتج');
    var num = function (sel) { var v = (($(sel) || {}).value || '').trim(); return v === '' ? 0 : Number(v) || 0; };
    var data = {
      name: name,
      price: price,
      commission: num('#prComm'),
      cashback: num('#prCash'),
      /* cashback_extra هو العمود اللي الموقع وصفحة المنتج بيقرأوه */
      cashback_extra: num('#prCash'),
      stock: num('#prStock'),
      category: (($('#prCat') || {}).value || '').trim(),
      image_url: (($('#prImage') || {}).value || '').trim(),
      images: splitList((($('#prImages') || {}).value || '')),
      description: (($('#prDesc') || {}).value || '').trim(),
      details: (($('#prDetails') || {}).value || '').trim(),
      notes: (($('#prNotes') || {}).value || '').trim(),
      sizes: splitList((($('#prSizes') || {}).value || '')),
      colors: splitList((($('#prColors') || {}).value || '')),
      material: (($('#prMaterial') || {}).value || '').trim(),
      warranty: (($('#prWarranty') || {}).value || '').trim(),
      video_url: (($('#prVideo') || {}).value || '').trim(),
      drive_url: (($('#prDrive') || {}).value || '').trim(),
      rank: (($('#prRank') || {}).value || '').trim() === '' ? 999 : Number($('#prRank').value) || 999,
      active: (($('#prActive') || {}).value || '1') === '1',
      hot: (($('#prHot') || {}).value || '0') === '1'
    };
    var b = $('#prSave');
    b.disabled = true; b.textContent = 'بنحفظ…';
    if ($('#prState')) $('#prState').textContent = 'بنحفظ…';
    SB.adminProductSave(uid || null, data).then(function () {
      clearDirty('product');
      logAct((uid ? 'عدّل منتج ' : 'أضاف منتج ') + name);
      b.disabled = false; b.textContent = uid ? 'حفظ التعديل' : 'حفظ المنتج';
      if ($('#prState')) $('#prState').textContent = uid ? 'اتعدّل ✅' : 'اتضاف ✅';
      toast(uid ? 'المنتج اتعدّل ✅' : 'المنتج اتضاف للموقع ✅');
      resetProdForm();
      loadManage();
      loadPrPick();
    }).catch(function (x) {
      b.disabled = false; b.textContent = uid ? 'حفظ التعديل' : 'حفظ المنتج';
      if ($('#prState')) $('#prState').textContent = '';
      toast('مقدرناش نحفظ: ' + (x.message || x));
    });
  });

  /* ---------------- طلبات المنتجات ---------------- */
  var REQ_OPTS = ['قيد المراجعة', 'تمت المراجعة', 'مقبول', 'مرفوض'];
  function loadRequests() {
    if (!ADMIN_OK) return;
    var box = $('#admReqList');
    if (!box) return;
    box.innerHTML = '<div class="dash-empty">بنحمّل…</div>';
    SB.adminProductRequests().then(function (rows) {
      rows = rows || [];
      var pend = rows.filter(function (r) { return (r.status || 'قيد المراجعة') === 'قيد المراجعة'; }).length;
      setCountBadge('reqCount', pend);
      box.innerHTML = rows.length ? rows.map(function (r) {
        return '<div class="req-item">' +
          '<div class="req-top"><b>' + esc(r.name || 'منتج') + '</b>' +
            '<span class="tag ' + (cls(r.status === 'مقبول' ? 'تم التسليم' : (r.status === 'مرفوض' ? 'ملغي' : (r.status === 'تمت المراجعة' ? 'مؤكد' : 'قيد التأكيد')))) + '">' + esc(r.status || 'قيد المراجعة') + '</span></div>' +
          '<small class="req-date">' + esc(r.marketer_name || r.marketer_email || '') + ' · ' + fmtDate(r.created_at) + '</small>' +
          (r.note ? '<p class="req-note">' + esc(r.note) + '</p>' : '') +
          (r.link ? (safeUrl(r.link)
            ? '<a class="req-link" href="' + esc(safeUrl(r.link)) + '" target="_blank" rel="noopener noreferrer">' + esc(String(r.link).slice(0, 70)) + '</a>'
            : '<span class="req-link" dir="ltr">' + esc(String(r.link).slice(0, 70)) + ' (رابط غير آمن — مش قابل للضغط)</span>') : '') +
          (r.admin_reply ? '<div class="req-reply"><b>ردّك:</b> ' + esc(r.admin_reply) + '</div>' : '') +
          '<div class="req-act">' +
            '<select data-rsel="' + esc(r.id) + '">' + REQ_DEFAULTS(r.status) + '</select>' +
            '<input data-rreply="' + esc(r.id) + '" placeholder="ردّك للمسوّق (اختياري)" value="' + esc(r.admin_reply || '') + '" />' +
            '<button type="button" class="btn btn-soft btn-sm" data-rsave="' + esc(r.id) + '">حفظ</button>' +
          '</div></div>';
      }).join('') : '<div class="dash-empty">مفيش طلبات منتجات لحد الآن.</div>';
    }).catch(function (e) {
      box.innerHTML = '<div class="dash-empty">' + esc(e.message || 'مقدرناش نحمّل الطلبات') + '</div>';
    });
  }
  function REQ_DEFAULTS(cur) {
    return REQ_OPTS.map(function (s) { return '<option' + (s === (cur || 'قيد المراجعة') ? ' selected' : '') + '>' + s + '</option>'; }).join('');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-rsave]');
    if (!b) return;
    var id = b.getAttribute('data-rsave');
    var sel = document.querySelector('[data-rsel="' + id + '"]');
    var rep = document.querySelector('[data-rreply="' + id + '"]');
    b.disabled = true; b.textContent = '…';
    SB.replyRequest(id, sel ? sel.value : '', rep ? rep.value.trim() : '').then(function () {
      b.disabled = false; b.textContent = 'حفظ';
      toast('اتحفظ الرد ✅');
      loadRequests();
    }).catch(function (x) {
      b.disabled = false; b.textContent = 'حفظ';
      toast('مقدرناش نحفظ: ' + (x.message || x));
    });
  });

  /* ---------------- أسعار الشحن ---------------- */
  function loadShipping() {
    if (!ADMIN_OK) return;
    var tb = $('#admShipTable tbody');
    if (!tb) return;
    tb.innerHTML = '<tr><td colspan="3" class="dash-empty">بنحمّل…</td></tr>';
    SB.shippingRates().then(function (rows) {
      rows = rows || [];
      tb.innerHTML = rows.length ? rows.map(function (r) {
        return '<tr data-gov="' + esc(r.gov) + '">' +
          '<td><b>' + esc(r.gov) + '</b></td>' +
          '<td><input class="ship-inp" type="number" min="0" step="1" data-price value="' + esc(Math.round(Number(r.price) || 0)) + '" /></td>' +
          '<td><input class="ship-inp" type="text" data-days value="' + esc(r.days || '') + '" placeholder="2-5 أيام" style="width:130px" /></td>' +
          '</tr>';
      }).join('') : '<tr><td colspan="3" class="dash-empty">مفيش أسعار شحن مسجلة.</td></tr>';
    }).catch(function (e) {
      tb.innerHTML = '<tr><td colspan="3" class="dash-empty">⚠️ مقدرناش نحمّل أسعار الشحن: ' + esc((e && e.message) || e) + '</td></tr>';
    });
  }
  $('#shipSaveAll') && $('#shipSaveAll').addEventListener('click', function () {
    var rows = $$('#admShipTable tbody tr[data-gov]');
    if (!rows.length) return toast('مفيش أسعار للحفظ');
    var b = this;
    b.disabled = true; b.textContent = 'بنحفظ…';
    var i = 0, okN = 0, fails = [];
    function next() {
      if (i >= rows.length) {
        b.disabled = false; b.textContent = 'حفظ الكل';
        if (!fails.length) {
          clearDirty('shipping');
          toast('اتحفظت أسعار الشحن كلها ✅ (' + okN + ' محافظة)');
          logAct('حدّث أسعار الشحن (' + okN + ' محافظة)');
        } else {
          toast('اتحفظ ' + okN + ' وفشل ' + fails.length + ': ' + fails.join('، '));
          if (okN) logAct('حدّث أسعار شحن ' + okN + ' محافظة (فشل: ' + fails.join('، ') + ')');
        }
        return;
      }
      var tr = rows[i++];
      var gov = tr.getAttribute('data-gov');
      var price = Number((tr.querySelector('[data-price]') || {}).value) || 0;
      var days = ((tr.querySelector('[data-days]') || {}).value || '').trim();
      SB.saveShipping(gov, price, days).then(function () { okN++; next(); })
        .catch(function (x) { fails.push(gov + ' (' + ((x && x.message) || x) + ')'); next(); });
    }
    next();
  });

  /* ---------------- المساعد ---------------- */
  function aiProvider(base) {
    base = String(base || '').toLowerCase();
    if (base.indexOf('openrouter.ai') >= 0) return 'openrouter';
    if (base.indexOf('generativelanguage.googleapis.com') >= 0 || base.indexOf('googleapis.com') >= 0) return 'google';
    if (base.indexOf('api.openai.com') >= 0) return 'openai';
    return base ? 'custom' : '';
  }
  function aiConsistency(base, model, vision, key) {
    var provider = aiProvider(base);
    model = String(model || '').trim().toLowerCase();
    vision = String(vision || '').trim().toLowerCase();
    key = String(key || '').trim();
    if (!base) return 'اكتب Base URL الأول';
    if (!/^https:\/\//i.test(String(base).trim())) return 'Base URL لازم يبدأ بـ https://';
    if (provider === 'google' && model && model.indexOf('gemini') !== 0) return 'الموديل مش موديل Google — غيّر الموديل أو Base URL عشان يبقوا من نفس المزوّد';
    if (provider === 'google' && vision && vision.indexOf('gemini') !== 0) return 'موديل الصور مش موديل Google — غيّره أو سيبه فاضي';
    if (provider === 'google' && key && key.indexOf('AIza') !== 0) return 'شكل المفتاح مش مفتاح Google — اتأكد إن المفتاح والرابط من نفس المزوّد';
    if (provider === 'openrouter' && model && model.indexOf('/') < 0) return 'موديل OpenRouter لازم يكون بصيغة provider/model';
    if (provider === 'openrouter' && vision && vision.indexOf('/') < 0) return 'موديل صور OpenRouter لازم يكون بصيغة provider/model';
    if (provider === 'openrouter' && key && key.indexOf('sk-or-') !== 0) return 'شكل المفتاح مش مفتاح OpenRouter — اتأكد إن المفتاح والرابط من نفس المزوّد';
    if (provider === 'openai' && model && !/^(gpt-|o[0-9])/.test(model)) return 'الموديل مش موديل OpenAI — غيّر الموديل أو Base URL';
    if (provider === 'openai' && key && (key.indexOf('sk-') !== 0 || key.indexOf('sk-or-') === 0)) return 'شكل المفتاح مش مفتاح OpenAI — اتأكد إن المفتاح والرابط من نفس المزوّد';
    return '';
  }
  function loadAiStatus() {
    if (!ADMIN_OK) return;
    var box = $('#aiStGrid');
    if (!box) return;
    box.innerHTML = '<div class="dash-empty">بنحمّل…</div>';
    SB.aiStatus().then(function (st) {
      st = st || {};
      var okLast = (st.last_status === 'done');
      var card = function (label, value, tone) {
        return '<div class="adm-stat ' + (tone || '') + '"><span>' + esc(label) + '</span><b style="font-size:.95rem">' + esc(String(value)) + '</b></div>';
      };
      var mismatch = aiConsistency(st.base || '', st.model || '', st.vision || '', '');
      box.innerHTML =
        card('المفتاح', st.has_key ? 'محفوظ ✅' : 'مش محفوظ ❌', st.has_key ? 'tone-teal' : 'tone-brand') +
        card('اتساق الإعدادات', mismatch || 'الرابط والموديل متسقين ✅', mismatch ? 'tone-brand' : 'tone-teal') +
        card('الموديل المختار', st.model ? st.model : 'افتراضي (سلسلة تلقائية)') +
        card('آخر محاولة', st.last_status === 'done' ? 'نجحت ✅' : (st.last_status === 'error' ? 'فشلت ❌' : (st.last_status === 'pending' ? 'لسه شغالة…' : 'لسه مفيش')) +
          (st.last_at ? ' · ' + String(st.last_at).slice(0, 16).replace('T', ' ') : ''), okLast ? 'tone-teal' : '') +
        card('نجاح آخر 24 ساعة', (st.ok_24h || 0) + ' / ' + (st.jobs_24h || 0)) +
        card('آخر رد', st.last_answer ? String(st.last_answer).slice(0, 70) : '—') +
        card('آخر خطأ', st.last_error ? String(st.last_error).slice(0, 90) : 'مفيش ✅', st.last_error ? 'tone-brand' : 'tone-teal');
    }).catch(function (e) {
      box.innerHTML = '<div class="dash-empty">' + esc(e.message || 'مقدرناش نقرا حالة المساعد') + '</div>';
    });
  }

  function initAI() {
    if (!ADMIN_OK || OWNER_OK !== true) return;
    SB.aiStatus().then(function (st) {
      if (st && st.base !== undefined) {
        $('#aiSetup') && ($('#aiSetup').hidden = true);
        if ($('#aiBase')) $('#aiBase').value = st.base || '';
        if ($('#aiModel')) $('#aiModel').value = st.model || '';
        if ($('#aiVision')) $('#aiVision').value = st.vision || '';
        var mismatch = aiConsistency(st.base || '', st.model || '', st.vision || '', '');
        state(mismatch || (st.has_key
          ? ('متصل — المفتاح محفوظ' + (st.key_tail ? (' وينتهي بـ ' + st.key_tail) : ''))
          : 'مفيش مفتاح محفوظ لحد الآن'), !!mismatch || !st.has_key);
        if ($('#aiWarn')) $('#aiWarn').hidden = !!st.has_key;
      }
    }).catch(function () {});


    $('#aiForm') && ($('#aiForm').onsubmit = function (e) {
      e.preventDefault();
      var base = ($('#aiBase').value || '').trim() || 'https://openrouter.ai/api/v1';
      var key = ($('#aiKey').value || '').trim();
      var model = ($('#aiModel').value || '').trim() ||
        (aiProvider(base) === 'openrouter' ? 'meta-llama/llama-3.3-70b-instruct:free' : '');
      var vision = ($('#aiVision') ? ($('#aiVision').value || '').trim() : '');
      if (!model) { state('اكتب اسم الموديل المناسب للمزوّد ده الأول', true); return; }
      var mismatch = aiConsistency(base, model, vision, key);
      if (mismatch) { state(mismatch, true); return; }
      var b = $('#aiSave');
      b.disabled = true; b.textContent = 'بنحفظ…';
      state('بنحفظ…');
      SB.saveAi(base, key, model).then(function () {
        if (vision && window.SB.saveVision) return window.SB.saveVision(vision);
        return true;
      }).then(function () {
        b.disabled = false; b.textContent = 'حفظ الإعدادات';
        state('اتحفظ ✅');
        if ($('#aiKey')) $('#aiKey').value = '';
        if ($('#aiStRefresh')) loadAiStatus();
      }).catch(function (err) {
        b.disabled = false; b.textContent = 'حفظ الإعدادات';
        state('فشل الحفظ — اتأكد إن حسابك أدمن', true);
        log('خطأ في الحفظ: ' + String(err.message || err).slice(0, 160));
      });
    });

    loadAiStatus();
    $('#aiStRefresh') && $('#aiStRefresh').addEventListener('click', loadAiStatus);

    $('#aiTest') && $('#aiTest').addEventListener('click', function () {
      var b = this;
      b.disabled = true; b.textContent = 'بنجرب…';
      state('بنجرب الاتصال…');
      log('اختبار الاتصال…');
      var txt = function (t) { return (t && t.status === 'done') ? t.text : ''; };
      SB.aiAsk('اكتب كلمة واحدة بس: تمام', 32, function (res) {
        if (res && res.model) log('بنجرب الموديل: ' + res.model);
      }).then(function (t) {
        b.disabled = false; b.textContent = 'اختبار الاتصال';
        var ans = String(t || '');
        if (ans && ans.indexOf('⚠️') !== 0 && ans.indexOf('⌛') !== 0) {
          state('الاتصال شغّال ✅');
          log('رد الموديل: ' + ans.slice(0, 160));
          if ($('#aiStRefresh')) loadAiStatus();
        } else {
          state('مفيش رد — شوف التفاصيل تحت', true);
          log('التفاصيل: ' + ans.slice(0, 300));
          log('لو الرسالة بتقول إن الموديل غير موجود: غيّر اسم الموديل، أو سيب الموديل الافتراضي (فيه موديلات بديلة تلقائية).');
        }
      }).catch(function (e) {
        b.disabled = false; b.textContent = 'اختبار الاتصال';
        state('فشل الاختبار', true);
        log('خطأ: ' + String((e && e.message) || e).slice(0, 200));
      });
    });

    $('#aiDiagBtn') && $('#aiDiagBtn').addEventListener('click', function () {
      var btn = this;
      btn.disabled = true; btn.textContent = 'بنجرب الموديلات…';
      state('تشخيص: بنجرب الموديل المحفوظ + بدائل (ممكن ياخد دقيقة)…');
      log('— تشخيص متقدم —');
      SB.aiDiag().then(function (d) {
        btn.disabled = false; btn.textContent = 'تشخيص متقدم';
        if (!d) return state('مفيش رد من السيرفر', true);
        if (d.has_key === false) {
          state('المفتاح مش محفوظ — الصقه واحفظ الأول', true);
          return log('السبب: ' + (d.error || 'مفيش مفتاح'));
        }
        state(d.ok ? 'الموديل شغّال ✅'
                   : 'مفيش موديل رد — شوف التفاصيل', !d.ok);
        log('base: ' + (d.base || '—') + ' · model: ' + (d.model || '—') + ' · key: …' + (d.key_tail || ''));
        (d.tries || []).forEach(function (t) {
          log('• ' + t.model + ' → ' + (t.status || t.error || '؟') + (t.text ? (' | ' + String(t.text).slice(0, 90)) : ''));
          if (t.net && t.net.response) log('   net: HTTP ' + t.net.response.code + ' · ' + String(t.net.response.head || '').slice(0, 120));
        });
      }).catch(function (e) {
        btn.disabled = false; btn.textContent = 'تشخيص متقدم';
        state('فشل التشخيص', true);
        log('خطأ: ' + String((e && e.message) || e).slice(0, 200));
      });
    });

    function pickFrom(text, n) {
      var nums = String(text || '').match(/\d+/g) || [];
      var out = [];
      nums.forEach(function (x) {
        var v = Number(x);
        if (!isNaN(v) && v >= 1 && v <= n && out.indexOf(v) < 0) out.push(v);
      });
      return out;
    }

    $('#genBtn') && $('#genBtn').addEventListener('click', function () {
      var btn = this;
      var limit = Math.max(1, Math.min(200, Number(($('#genLimit') || {}).value) || 40));
      btn.disabled = true; btn.textContent = 'بنولّد…';
      if ($('#genLog')) $('#genLog').textContent = '';
      log('بنحمّل المنتجات…');
      SB.allProducts().then(function (all) {
        var prods = (all || []).slice(0, limit);
        log('عدد المنتجات: ' + prods.length);
        var i = 0, done = 0;
        function next() {
          if (i >= prods.length) {
            btn.disabled = false; btn.textContent = 'ولّد باندل لكل المنتجات';
            log('خلصنا — اتحفظ باندل لـ ' + done + ' منتج ✅');
            return;
          }
          var p = prods[i++];
          var cands = all.filter(function (x) { return x.key !== p.key && String(x.category || '') === String(p.category || ''); });
          if (cands.length < 2) cands = all.filter(function (x) { return x.key !== p.key; });
          cands = cands.slice(0, 12);
          var list = cands.map(function (x, k) { return (k + 1) + ') ' + x.name; }).join('\n');
          var prompt = 'أنت خبير تجارة إلكترونية. المنتج الأساسي: "' + p.name + '" (قسم: ' + (p.category || 'عام') + ').\n' +
            'اختار 3 منتجات من القائمة دي تكون مرتبطة أو مكمّلة للمنتج الأساسي (نفس الاستخدام أو بتتحتاج معاه).\n' +
            'رد بأرقامهم فقط مفصولة بفاصلة، من غير أي كلام تاني.\n\nالقائمة:\n' + list;
          (SB.aiAsk ? SB.aiAsk(prompt, 80) : SB.aiChat(prompt, 60)).then(function (txt) {
            var idx = pickFrom(txt, cands.length).slice(0, 3);
            if (!idx.length) { log('— ' + p.name.slice(0, 34) + ': مفيش اقتراح، اتخطّى'); return next(); }
            var uids = idx.map(function (k) { return cands[k - 1].key; });
            return SB.setBundle(p.key, uids).then(function (ok2) {
              if (ok2) { done++; log('✓ ' + p.name.slice(0, 34) + ' → ' + uids.length + ' منتجات'); }
              else log('✗ ' + p.name.slice(0, 34) + ': فشل الحفظ');
              next();
            });
          }).catch(function () { log('✗ ' + p.name.slice(0, 34) + ': خطأ'); next(); });
        }
        next();
      }).catch(function (e) {
        btn.disabled = false; btn.textContent = 'ولّد باندل لكل المنتجات';
        log('مقدرناش نحمّل المنتجات: ' + String(e.message || e).slice(0, 120));
      });
    });
  }

  /* ================= استيراد/تصدير إكسل ================= */
  var XL_COLS = [
    ['uid', 'الكود (uid)'], ['name', 'اسم المنتج'], ['price', 'السعر'],
    ['commission', 'العمولة'], ['cashback', 'الكاش باك'], ['stock', 'المخزون'],
    ['category', 'القسم'], ['image_url', 'رابط الصورة'], ['images', 'صور إضافية'],
    ['description', 'وصف مختصر'], ['details', 'التفاصيل'], ['notes', 'الملاحظات'],
    ['sizes', 'المقاسات'], ['colors', 'الألوان'], ['material', 'الخامة'],
    ['warranty', 'الضمان'], ['video_url', 'رابط فيديو'], ['drive_url', 'رابط درايف'],
    ['rank', 'ترتيب الظهور'], ['active', 'ظاهر (1/0)'], ['hot', 'مميز (1/0)']
  ];
  var XL_ALIAS = {
    'uid': 'uid', 'code': 'uid', 'id': 'uid', 'الكود': 'uid', 'كود': 'uid', 'كود المنتج': 'uid',
    'name': 'name', 'product': 'name', 'اسم المنتج': 'name', 'الاسم': 'name', 'المنتج': 'name',
    'price': 'price', 'السعر': 'price', 'سعر': 'price',
    'commission': 'commission', 'عمولة': 'commission', 'العمولة': 'commission', 'عمولة القطعة': 'commission',
    'cashback': 'cashback', 'كاش باك': 'cashback', 'الكاش باك': 'cashback', 'كاش باك القطعة': 'cashback',
    'stock': 'stock', 'المخزون': 'stock', 'مخزون': 'stock', 'الكمية': 'stock',
    'category': 'category', 'القسم': 'category', 'قسم': 'category', 'التصنيف': 'category',
    'image_url': 'image_url', 'image': 'image_url', 'صورة': 'image_url', 'رابط الصورة': 'image_url', 'الصورة': 'image_url',
    'images': 'images', 'صور': 'images', 'صور إضافية': 'images',
    'description': 'description', 'وصف': 'description', 'الوصف': 'description', 'وصف مختصر': 'description',
    'details': 'details', 'تفاصيل': 'details', 'التفاصيل': 'details', 'تفاصيل المنتج': 'details',
    'notes': 'notes', 'ملاحظات': 'notes', 'الملاحظات': 'notes',
    'sizes': 'sizes', 'مقاسات': 'sizes', 'المقاسات': 'sizes',
    'colors': 'colors', 'ألوان': 'colors', 'الوان': 'colors', 'الألوان': 'colors',
    'material': 'material', 'الخامة': 'material', 'خامة': 'material',
    'warranty': 'warranty', 'الضمان': 'warranty', 'ضمان': 'warranty',
    'video_url': 'video_url', 'فيديو': 'video_url', 'رابط فيديو': 'video_url',
    'drive_url': 'drive_url', 'درايف': 'drive_url', 'رابط درايف': 'drive_url',
    'rank': 'rank', 'ترتيب': 'rank', 'ترتيب الظهور': 'rank',
    'active': 'active', 'ظاهر': 'active', 'ظاهر (1/0)': 'active', 'مفعل': 'active',
    'hot': 'hot', 'مميز': 'hot', 'مميز (1/0)': 'hot'
  };
  var xlLoading = null;
  function xlReady() {
    if (window.XLSX) return Promise.resolve(true);
    if (!xlLoading) {
      toast('بنحمّل مكتبة الإكسل…');
      xlLoading = new Promise(function (resolve) {
        var sc = document.createElement('script');
        sc.src = 'assets/xlsx.full.min.js?v=20261215a';
        sc.onload = function () { resolve(!!window.XLSX); };
        sc.onerror = function () { xlLoading = null; toast('مقدرناش نحمّل مكتبة الإكسل'); resolve(false); };
        document.head.appendChild(sc);
      });
    }
    return xlLoading;
  }
  function xlLog(msg, cls) {
    var box = $('#xlLog');
    if (!box) return;
    box.hidden = false;
    box.innerHTML = (box.innerHTML || '') + '<div class="xl-line ' + (cls || '') + '">' + esc(msg) + '</div>';
    box.scrollTop = box.scrollHeight;
  }
  function xlSave(rows, name) {
    rows = rows.map(function (r) {
      return r.map(function (v) { return typeof v === 'string' ? csvCell(v) : v; });
    });
    var ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = rows[0].map(function (h) {
      return { wch: Math.max(12, Math.min(42, String(h).length + 6)) };
    });
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'المنتجات');
    XLSX.writeFile(wb, name);
  }
  function splitXl(v) {
    if (Array.isArray(v)) return v.filter(Boolean);
    return String(v == null ? '' : v).split(/[,;\n،|\/]+/).map(function (x) { return String(x).trim(); }).filter(Boolean);
  }
  /* روابط الصور: الفصل بسطر/فاصلة/; /| — ممنوع الفصل على / عشان https:// ما تتكسرش */
  function splitUrls(v) {
    if (Array.isArray(v)) return v.map(function (x) { return String(x || '').trim(); }).filter(Boolean);
    return String(v == null ? '' : v).split(/[,;\n،|]+/).map(function (x) { return String(x).trim(); }).filter(Boolean);
  }
  function boolXl(v, dflt) {
    var t = String(v == null ? '' : v).trim().toLowerCase();
    if (!t) return dflt;
    if (['1', 'true', 'yes', 'y', 'ظاهر', 'مفعل', 'نعم', 'مميز'].indexOf(t) >= 0) return true;
    if (['0', 'false', 'no', 'n', 'مخفي', 'موقوف', 'لا', 'عادي'].indexOf(t) >= 0) return false;
    return dflt;
  }
  $('#xlTpl') && $('#xlTpl').addEventListener('click', function () {
    xlReady().then(function (ok) { if (!ok) return; xlTemplate(); });
  });
  function xlTemplate() {
    var head = XL_COLS.map(function (c) { return c[1]; });
    var sample = ['', 'تيشيرت قطن', 350, 45, 15, 120, 'ملابس',
      'https://example.com/tee.jpg', 'https://example.com/tee-2.jpg',
      'تيشيرت قطن 100%', 'خامة قطنية مريحة — متاح مقاسات من S لـ XL', 'الاستبدال خلال 14 يوم',
      'S, M, L, XL', 'أسود, أبيض, بيج', 'قطن 100%', 'ضمان 6 شهور', '', '', 1, 1, 0];
    var ws = XLSX.utils.aoa_to_sheet([head, sample]);
    ws['!cols'] = head.map(function (h) { return { wch: Math.max(14, Math.min(40, String(h).length + 6)) }; });
    var help = [
      ['شرح شيت المنتجات'],
      ['1) أول صف هو العناوين — ما تغيّرهوش.'],
      ['2) كل صف بعده = منتج واحد.'],
      ['3) اسم المنتج والسعر مطلوبين — أي صف من غيرهم بيتخطى.'],
      ['4) الكود (uid): سيبه فاضي لمنتج جديد، ولو عايز تعدّل منتج موجود حط كوده.'],
      ['5) المقاسات والألوان والصور: افصل بينهم بفاصلة (,) أو سطر جديد.'],
      ['6) ظاهر: 1 = ظاهر في الموقع، 0 = مخفي. مميز: 1 = مميز (Hot).'],
      ['7) ترتيب الظهور: أصغر رقم يظهر الأول (سيبه فاضي = 999).'],
      ['8) العمولة والكاش باك بالأرقام الجنيه.'],
      ['9) بعد التحميل تقدر ترفع نفس الشيت من «استيراد شيت إكسل».']
    ];
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'المنتجات');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(help), 'شرح');
    XLSX.writeFile(wb, 'قالب-منتجات-لانج.xlsx');
    toast('القالب اتحمّل ✅ املا الصفوف وارفعه');
  }
  $('#xlExport') && $('#xlExport').addEventListener('click', function () {
    if (!confirm('تصدير كل منتجات الموقع في شيت Excel؟\nالنطاق: كل المنتجات (بحث/فلتر الإدارة الحالي مش مطبق) — الشيت فيه العمولة والكاش باك والمخزون.')) return;
    var b = this;
    xlReady().then(function (ok) { if (!ok) return;
    b.disabled = true; b.textContent = 'بنحمّل المنتجات…';
    SB.adminProducts('').then(function (rows) {
      rows = rows || [];
      var head = XL_COLS.map(function (c) { return c[1]; });
      var body = rows.map(function (p) {
        return XL_COLS.map(function (c) {
          var k = c[0], v = p[k];
          if (k === 'images') return splitUrls(v).join(', ');
          if (k === 'sizes' || k === 'colors') return splitXl(v).join(', ');
          if (k === 'active') return p.active === false ? 0 : 1;
          if (k === 'hot') return p.hot ? 1 : 0;
          if (k === 'uid') return p.uid || '';
          if (v == null) return '';
          return v;
        });
      });
      xlSave([head].concat(body), 'منتجات-الموقع-' + new Date().toISOString().slice(0, 10) + '.xlsx');
      b.disabled = false; b.textContent = '📤 تحميل منتجاتي في شيت';
      xlLog('اتحمّل شيت فيه ' + rows.length + ' منتج — عدّل وارفعه تاني عادي.', 'ok');
    }).catch(function (e) {
      b.disabled = false; b.textContent = '📤 تحميل منتجاتي في شيت';
      xlLog('مقدرناش نحمّل المنتجات: ' + (e.message || e), 'bad');
    });
    });
  });

  var XL_BUSY = false;
  function xlHandleFile(file) {
    if (!file || XL_BUSY) return;
    xlReady().then(function (ok) { if (ok) xlHandleFileReady(file); });
  }
  function xlHandleFileReady(file) {
    if (!file || XL_BUSY) return;
    var inp = $('#xlFile');
    XL_BUSY = true;
    xlLog('بنقرا الملف: ' + file.name + ' …');
    var done = function (data, kind) {
      var wb;
      try { wb = XLSX.read(data, { type: kind }); }
      catch (e) { XL_BUSY = false; xlLog('الملف مش مقروء — اتأكد إنه إكسل/CSV صح', 'bad'); return; }
      var ws = wb.Sheets[wb.SheetNames[0]];
      var aoa = XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false, defval: '' });
      if (!aoa.length) { XL_BUSY = false; xlLog('الشيت فاضي', 'bad'); return; }

      /* نلاقي صف العناوين */
      var headIdx = 0, best = 0, map = null;
      aoa.slice(0, 8).forEach(function (row, i) {
        var m = {}, hits = 0;
        (row || []).forEach(function (cell, ci) {
          var key = XL_ALIAS[String(cell == null ? '' : cell).trim().toLowerCase()];
          if (key && !m[key]) { m[key] = ci; hits++; }
        });
        if (hits > best) { best = hits; headIdx = i; map = m; }
      });
      if (!map || !('name' in map)) { XL_BUSY = false; xlLog('مفيش صف عناوين واضح — حمّل القالب واستخدمه', 'bad'); return; }
      xlLog('العناوين اتقرأت (' + best + ' عمود) من صف رقم ' + (headIdx + 1));

      var rows = [], skipped = 0;
      aoa.slice(headIdx + 1).forEach(function (row) {
        function has(k) { return map[k] != null && String(row[map[k]] == null ? '' : row[map[k]]).trim() !== ''; }
        function cell(k) { var ci = map[k]; return ci == null ? '' : (row[ci] == null ? '' : row[ci]); }
        var name = String(cell('name')).trim();
        var price = Number(String(cell('price')).replace(/[^\d.]/g, '')) || 0;
        var uid = String(cell('uid')).trim();
        /* منتج جديد لازم اسم وسعر؛ تعديل بكود يقدر يعدّل حقول مختارة بس */
        if (!uid && (!name || name.length < 2 || !price)) { if (name || price) skipped++; return; }
        if (uid && !name && !price && !XL_COLS.some(function (c) { return has(c[0]); })) { skipped++; return; }
        var o = {};
        if (uid) o.uid = uid;
        if (name) o.name = name;
        if (price) o.price = price;
        /* خلية فارغة أو عمود غائب = الحقل لا يُرسل أصلًا، فلا يتصفّر ولا يتمسح ولا يظهر مخفي */
        ['commission', 'cashback', 'stock', 'rank'].forEach(function (k) {
          if (has(k)) o[k] = Number(String(cell(k)).replace(/[^\d.]/g, '')) || 0;
        });
        ['category', 'image_url', 'description', 'details', 'notes', 'material',
         'warranty', 'video_url', 'drive_url'].forEach(function (k) {
          if (has(k)) o[k] = String(cell(k)).trim();
        });
        if (has('images')) o.images = splitUrls(cell('images'));
        if (has('sizes')) o.sizes = splitXl(cell('sizes'));
        if (has('colors')) o.colors = splitXl(cell('colors'));
        if (has('active')) o.active = boolXl(cell('active'), true);
        if (has('hot')) o.hot = boolXl(cell('hot'), false);
        rows.push(o);
      });

      if (!rows.length) { XL_BUSY = false; xlLog('مفيش صفوف صالحة — منتج جديد لازم اسم وسعر', 'bad'); return; }
      var updN = rows.filter(function (r) { return r.uid; }).length;
      var newN = rows.length - updN;
      var presentCols = XL_COLS.filter(function (c) { return map[c[0]] != null; })
        .map(function (c) { return c[1]; });
      var preview = rows.slice(0, 8).map(function (r) {
        return '• ' + (r.name || ('كود ' + r.uid)) + (r.price ? ' — ' + r.price + ' ج' : '') +
          (r.uid ? ' (تعديل)' : ' (جديد)');
      }).join('\n');
      xlLog('معاينة: ' + newN + ' جديد · ' + updN + ' تعديل' +
        (skipped ? (' · اتخطى ' + skipped + ' صف ناقص') : '') +
        ' — الأعمدة المقروءة: ' + presentCols.join('، ') +
        '. الخلية الفاضية والعمود الغائب مش هيمسحوا ولا يصفّروا أي حقل موجود.');
      if (!confirm('استيراد الشيت ده؟\n' + newN + ' منتج جديد و' + updN + ' تعديل' +
          (skipped ? '، و' + skipped + ' صف ناقص هيتخطى' : '') +
          '.\nالخلية الفاضية/العمود الغائب لا يمسح ولا يصفّر حقلًا موجودًا.\n\n' + preview +
          (rows.length > 8 ? '\n…و' + (rows.length - 8) + ' صف تاني' : ''))) {
        XL_BUSY = false;
        xlLog('اتلغى الاستيراد — ما اتحفظش حاجة', 'warn');
        if ($('#xlFile')) $('#xlFile').value = '';
        return;
      }
      xlLog('بنحفظ ' + rows.length + ' صف…');

      var i = 0, added = 0, updated = 0, failed = 0, errs = [];
      var chunks = [];
      for (var c = 0; c < rows.length; c += 25) chunks.push(rows.slice(c, c + 25));
      function next() {
        if (i >= chunks.length) {
          XL_BUSY = false;
          xlLog('خلصنا ✅ اتضاف ' + added + ' · اتعدّل ' + updated + (failed ? (' · فشل ' + failed) : ''), failed ? 'warn' : 'ok');
          logAct('استورد شيت منتجات: اتضاف ' + added + ' واتعدّل ' + updated + (failed ? ' وفشل ' + failed : ''));
          errs.slice(0, 8).forEach(function (x) { xlLog('• ' + x, 'bad'); });
          if ($('#xlFile')) $('#xlFile').value = '';
          loadManage(); loadPrPick(); loadOverview();
          toast('استيراد الإكسل خلص ✅');
          return;
        }
        SB.adminProductsImport(chunks[i++]).then(function (r) {
          r = r || {};
          added += Number(r.added) || 0;
          updated += Number(r.updated) || 0;
          failed += Number(r.failed) || 0;
          (r.errors || []).forEach(function (e) {
            errs.push('صف ' + e.row + (e.name ? (' (' + e.name + ')') : '') + ': ' + e.error);
          });
          xlLog('بنحفظ… ' + Math.min(i * 25, rows.length) + ' / ' + rows.length);
          next();
        }).catch(function (e) {
          XL_BUSY = false;
          xlLog('وقفنا عند الحفظ: ' + (e.message || e), 'bad');
          if ($('#xlFile')) $('#xlFile').value = '';
        });
      }
      next();
    };
    var fr = new FileReader();
    var isCsv = /\.csv$/i.test(file.name);
    fr.onload = function () { done(fr.result, isCsv ? 'string' : 'array'); };
    fr.onerror = function () { XL_BUSY = false; xlLog('مقدرناش نقرا الملف', 'bad'); };
    if (isCsv) fr.readAsText(file, 'utf-8'); else fr.readAsArrayBuffer(file);
  }
  $('#xlFile') && $('#xlFile').addEventListener('change', function () {
    xlHandleFile(this.files && this.files[0]);
  });

  /* ================= الحسابات (إيميلات وأرقام) ================= */
  var USERS = [];
  var OWNER_EMAILS = {};
  function isOwnerAccount(u) {
    var mail = String((u && u.email) || '').trim().toLowerCase();
    return !!(u && (u.is_owner || u.owner)) || !!OWNER_EMAILS[mail];
  }
  function paintAccounts() {
    var tb = $('#admUsRows');
    if (!tb) return;
    if ($('#admUsCount')) $('#admUsCount').textContent = USERS.length ? ('إجمالي ' + USERS.length + ' حساب') : '';
    tb.innerHTML = USERS.length ? USERS.map(function (u) {
      var role = u.is_admin ? '<span class="tag ok">أدمن</span>'
        : (u.is_marketer ? '<span class="tag info">مسوّق</span>' : '<span class="tag">عميل</span>');
      return '<tr>' +
        '<td dir="ltr" style="text-align:right">' + esc(u.email || '—') + '</td>' +
        '<td dir="ltr" style="text-align:right">' + esc(u.phone || '—') + '</td>' +
        '<td>' + esc(u.name || '—') + '</td>' +
        '<td>' + role + (u.confirmed ? '' : ' <small>(مش مفعّل)</small>') + '</td>' +
        '<td><small>' + (u.last_sign_in ? esc(fmtDate(u.last_sign_in)) : 'لسه مادخلش') + '</small></td>' +
        '<td style="white-space:nowrap">' +
          '<button type="button" class="btn btn-soft btn-sm" data-uedit="' + esc(u.email) + '">تعديل</button> ' +
          (isOwnerAccount(u)
            ? '<span class="tag ok" title="الحساب الأساسي مينفعش يتحذف">الحساب الأساسي</span>'
            : '<button type="button" class="btn btn-ghost2 btn-sm" data-udel="' + esc(u.email) + '">حذف</button>') +
        '</td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="6" class="dash-empty">مفيش حسابات مطابقة — اكتب الإيميل والموبايل فوق واضغط «إضافة/تحديث».</td></tr>';
  }
  function loadAccounts() {
    if (!ADMIN_OK) return;
    var tb = $('#admUsRows');
    if (tb) tb.innerHTML = '<tr><td colspan="6" class="dash-empty">بنحمّل…</td></tr>';
    Promise.all([
      SB.adminUsersList((($('#acSearch') || {}).value || '').trim()),
      (SB.ownerAdmins ? SB.ownerAdmins().catch(function () { return null; }) : Promise.resolve(null))
    ]).then(function (res) {
      USERS = res[0] || [];
      OWNER_EMAILS = {};
      (((res[1] || {}).admins) || []).forEach(function (a) {
        if (a && a.is_owner && a.email) OWNER_EMAILS[String(a.email).trim().toLowerCase()] = true;
      });
      paintAccounts();
    }).catch(function (e) {
      if (tb) tb.innerHTML = '<tr><td colspan="6" class="dash-empty">' + esc(e.message || 'مقدرناش نحمّل الحسابات') + '</td></tr>';
    });
  }
  $('#acExport') && $('#acExport').addEventListener('click', function () {
    var q = (($('#acSearch') || {}).value || '').trim();
    if (!USERS.length) return toast('مفيش حسابات معروضة للتصدير');
    if (!confirm('تصدير حسابات الموقع في شيت Excel؟\nالنطاق: ' + USERS.length + ' حساب معروض حاليًا' +
        (q ? ' ومطابق لبحث «' + q + '»' : ' (كل الحسابات المحمّلة)') +
        ' — الشيت فيه إيميلات وأرقام موبايل.')) return;
    xlReady().then(function (ok) { if (!ok) return;
    var head = ['الإيميل', 'الموبايل', 'الاسم', 'أدمن؟', 'مسوّق؟', 'مفعّل؟', 'اتعمل', 'آخر دخول'];
    var rows = [head].concat(USERS.map(function (u) {
      return [u.email || '', u.phone || '', u.name || '', u.is_admin ? 1 : 0,
        u.is_marketer ? 1 : 0, u.confirmed ? 1 : 0,
        u.created_at ? String(u.created_at).slice(0, 10) : '',
        u.last_sign_in ? String(u.last_sign_in).slice(0, 16).replace('T', ' ') : ''];
    }));
    xlSave(rows, 'حسابات-الموقع-' + new Date().toISOString().slice(0, 10) + '.xlsx');
    toast('اتحمّل شيت الحسابات ✅');
    });
  });
  $('#acReload') && $('#acReload').addEventListener('click', loadAccounts);
  $('#acSearch') && $('#acSearch').addEventListener('input', function () {
    clearTimeout(window.__acT);
    window.__acT = setTimeout(loadAccounts, 350);
  });
  $('#acForm') && ($('#acForm').onsubmit = function (e) {
    e.preventDefault();
    var mail = (($('#acEmail') || {}).value || '').trim().toLowerCase();
    var phone = (($('#acPhone') || {}).value || '').replace(/\D/g, '');
    var name = (($('#acName') || {}).value || '').trim();
    var pass = (($('#acPass') || {}).value || '').trim();
    var isAdmin = (($('#acRole') || {}).value || 'user') === 'admin';
    var st = $('#acState'), b = $('#acSave');
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(mail)) { if (st) st.textContent = 'اكتب إيميل صح'; return; }
    if (phone && phone.length < 10) { if (st) st.textContent = 'رقم الموبايل ناقص'; return; }
    if (pass && pass.length < 8) { if (st) st.textContent = 'الباسورد لازم 8 حروف على الأقل'; return; }
    if (b) { b.disabled = true; b.textContent = 'بنحفظ…'; }
    SB.adminUserSave({ email: mail, phone: phone, name: name, password: pass, is_admin: isAdmin })
      .then(function (r) {
        if (b) { b.disabled = false; b.textContent = 'حفظ الحساب'; }
        if (st) st.textContent = (r && r.created ? 'اتعمل حساب جديد ✅' : 'اتحدّث الحساب ✅');
        toast(r && r.created ? 'الحساب اتعمل ✅' : 'الحساب اتحدّث ✅');
        $('#acForm').reset();
        loadAccounts();
      }).catch(function (x) {
        if (b) { b.disabled = false; b.textContent = 'حفظ الحساب'; }
        if (st) st.textContent = '';
        toast('مقدرناش نحفظ: ' + (x.message || x));
      });
  });
  document.addEventListener('click', function (e) {
    var ed = e.target.closest && e.target.closest('[data-uedit]');
    if (ed) {
      var mail = ed.getAttribute('data-uedit');
      var u = USERS.filter(function (x) { return x.email === mail; })[0] || { email: mail };
      if ($('#acEmail')) $('#acEmail').value = u.email || '';
      if ($('#acPhone')) $('#acPhone').value = u.phone || '';
      if ($('#acName')) $('#acName').value = u.name || '';
      if ($('#acPass')) $('#acPass').value = '';
      if ($('#acRole')) $('#acRole').value = u.is_admin ? 'admin' : 'user';
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    var dl = e.target.closest && e.target.closest('[data-udel]');
    if (dl) {
      var em = dl.getAttribute('data-udel');
      var target = USERS.filter(function (x) { return x.email === em; })[0];
      if (isOwnerAccount(target || { email: em })) { toast('الحساب الأساسي مينفعش يتحذف'); return; }
      if (!confirm('تحذف حساب ' + em + '؟ الطلبات القديمة بتفضل زي ما هي.')) return;
      dl.disabled = true;
      SB.adminUserDelete(em).then(function () {
        toast('الحساب اتحذف'); loadAccounts();
      }).catch(function (x) {
        dl.disabled = false;
        toast('مقدرناش نحذف: ' + (x.message || x));
      });
    }
  });

  /* ---------------- تشغيل ---------------- */
  var me = SB.user();
  if (!me) {
    /* صفحة الأدمن مش ظاهرة — أي حد يفتح اللينك بدون جلسة بيتبعت لتسجيل الدخول */
    location.replace('login.html?next=admin.html');
    return;
  }

  /* اللوحة بتظهر على طول — والتحقق من الصلاحية بيحوّل للتحذير بدل ما يفضّي الصفحة */
  var FIRST = (location.hash || '').replace('#', '');
  if (!PANE_TITLES[FIRST]) FIRST = 'overview';
  var entered = false;

  /* ---- قفل اللوحة: مفيش أي بيانات بتظهر غير بعد التأكد إن الحساب أدمن ---- */
  function enterAdmin() {
    if (entered) return;
    entered = true;
    ADMIN_OK = true;
    window.__langAdminOk = true;
    try { document.dispatchEvent(new CustomEvent('lang-admin-ok')); } catch (e) {}
    try { bootAdmin(); preloadAdmin(); } catch (x) {
      admErr('فشل فتح اللوحة: ' + (x && x.message));
      var bp = document.getElementById('admBoot');
      if (bp) { bp.hidden = false; var m = document.getElementById('admBootMsg'); if (m) m.textContent = 'حصل خطأ أثناء فتح اللوحة: ' + (x && x.message); }
      var rb = document.getElementById('admBootRetry'); if (rb) rb.hidden = false;
    }
  }
  /* ---------------- إشعارات الأدمن (تأكيد أوردرات المسوّقين وغيرها) ---------------- */
  var ADM_NOTIFS = [], ADM_NOTIF_ERR = '';
  function admEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function admNotifPaint() {
    var badge = $('#admNotifBadge'), list = $('#admNotifList');
    var unread = ADM_NOTIFS.filter(function (n) { return !n.read; }).length;
    if (badge) { badge.textContent = unread ? String(unread) : ''; badge.classList.toggle('on', unread > 0); }
    var summary = $('#admNotifSummary');
    if (summary) summary.textContent = unread ? (unread + ' غير مقروءة') : (ADM_NOTIFS.length ? 'الكل مقروء' : '');
    var notifBtn = $('#admNotifBtn');
    if (notifBtn) {
      notifBtn.title = unread ? ('الإشعارات — ' + unread + ' غير مقروءة') : 'الإشعارات';
      notifBtn.setAttribute('aria-label', notifBtn.title);
    }
    if (!list) return;
    list.innerHTML = (ADM_NOTIF_ERR
        ? '<div class="hint" style="padding:.7rem">⚠️ مقدرناش نحمّل الإشعارات: ' + admEsc(ADM_NOTIF_ERR) + '</div>' : '') +
      (unread ? '<div style="padding:.4rem .7rem"><button type="button" class="btn btn-soft btn-sm" id="admNotifAll">تعليم الكل كمقروء</button></div>' : '') +
      (ADM_NOTIFS.length ? ADM_NOTIFS.slice(0, 20).map(function (n) {
      return '<div class="adm-nitem' + (n.read ? '' : ' new') + '" data-anid="' + admEsc(n.id || '') +
        '" style="cursor:pointer" title="اضغط لتعليمه مقروء"><b>' + admEsc(n.title || 'إشعار') + '</b>' +
        '<span>' + admEsc(n.body || '') + '</span>' +
        '<small>' + admEsc(String(n.created_at || '').slice(0, 16).replace('T', ' ')) + '</small></div>';
    }).join('') : '<div class="hint" style="padding:.7rem">مفيش إشعارات.</div>');
    var allB = $('#admNotifAll');
    if (allB) allB.onclick = admNotifRead;
    Array.prototype.forEach.call(list.querySelectorAll('[data-anid]'), function (el) {
      el.onclick = function () {
        var id = el.getAttribute('data-anid');
        var n = ADM_NOTIFS.filter(function (x) { return String(x.id) === String(id); })[0];
        if (!n || n.read || !SB.notifsRead) return;
        SB.notifsRead(n.id).then(function () { n.read = true; admNotifPaint(); })
          .catch(function (e) { toast('مقدرناش نعلّم الإشعار مقروء: ' + ((e && e.message) || e)); });
      };
    });
  }
  function admNotifLoad() {
    if (!SB.myNotifs) return;
    SB.myNotifs().then(function (rows) { ADM_NOTIFS = rows || []; ADM_NOTIF_ERR = ''; admNotifPaint(); })
      .catch(function (e) { ADM_NOTIF_ERR = (e && e.message) || String(e); admNotifPaint(); });
  }
  function admNotifRead() {
    var unread = ADM_NOTIFS.filter(function (n) { return !n.read; }).length;
    if (!unread || !SB.notifsRead) return;
    SB.notifsRead().then(function () {
      ADM_NOTIFS.forEach(function (n) { n.read = true; });
      admNotifPaint();
    }).catch(function (e) { toast('مقدرناش نعلّم الإشعارات مقروءة: ' + ((e && e.message) || e)); });
  }
    if ($('#admNotifBtn')) {
    $('#admNotifBtn').addEventListener('click', function (e) {
      if (!ADMIN_OK) return;
      e.stopPropagation();
      var pop = $('#admNotifPop');
      if (!pop) return;
      pop.hidden = !pop.hidden;
      if (!pop.hidden) admNotifLoad(); /* الفتح وحده لا يعلّم الكل مقروءًا */
    });
    document.addEventListener('click', function (e) {
      var pop = $('#admNotifPop');
      if (pop && !pop.hidden && !pop.contains(e.target) && e.target !== $('#admNotifBtn')) pop.hidden = true;
    });
  }
  var admNotifTimer = null;
  function startAdmNotifs() {
    if (admNotifTimer) return;
    admNotifLoad();
    admNotifTimer = setInterval(admNotifLoad, 60000);
    if (SB.adminUnreadMsgs) {
      SB.adminUnreadMsgs().then(function (n) {
        n = Number(n) || 0;
        var b = $('#admMsgBadge');
        if (b) { b.textContent = n || ''; b.hidden = !n; }
      }).catch(function (e) {
        var b2 = $('#admMsgBadge');
        if (b2) { b2.textContent = '!'; b2.hidden = false; b2.title = 'مقدرناش نحمّل عدد الرسائل: ' + ((e && e.message) || e); }
      });
    }
  }

  function bootAdmin() {
    var first = (location.hash || '').replace('#', '');
    if (!PANE_TITLES[first]) first = FIRST;
    if ($('#admBoot')) $('#admBoot').hidden = true;
    if ($('#admNoAdmin')) $('#admNoAdmin').hidden = true;
    if ($('#admTabs')) $('#admTabs').hidden = false;
    showPane(first);
    try { loadTab(first); } catch (x) { console.warn('tab load failed', first, x); }
  }
  function denyAdmin() {
    /* حساب مش أدمن: منسجلش خروجه ومنحوّلوش غصب — جلسته تفضل شغالة في لوحته */
    ADMIN_OK = false;
    if ($('#admBoot')) $('#admBoot').hidden = true;
    if ($('#admTabs')) $('#admTabs').hidden = true;
    $$('.adm-pane').forEach(function (p) { p.hidden = true; });
    if ($('#admNoAdmin')) { $('#admNoAdmin').hidden = false; }
    if ($('#admGuard')) { $('#admGuard').hidden = true; }
  }
  function failAdminCheck(msg) {
    /* خطأ تحقق (شبكة/سيرفر/جلسة): اللوحة متفتحش والبيانات متتحملش */
    ADMIN_OK = false;
    if ($('#admTabs')) $('#admTabs').hidden = true;
    $$('.adm-pane').forEach(function (p) { p.hidden = true; });
    var bp = $('#admBoot');
    if (bp) bp.hidden = false;
    var m = $('#admBootMsg');
    if (m) m.textContent = 'مقدرناش نتأكد من صلاحية حسابك (' + String(msg || 'خطأ غير معروف').slice(0, 160) + ') — اللوحة مقفولة لحد ما التحقق ينجح. اتأكد من النت وحاول تاني، ولو جلستك انتهت سجّل دخول من جديد.';
    var rb = $('#admBootRetry');
    if (rb) rb.hidden = false;
  }

  if (SB.adminCheck) {
    var done = false;
    var slow = setTimeout(function () {
      if (done) return;
      var m = document.getElementById('admBootMsg');
      if (m) m.textContent = 'التحقق بياخد وقت… استنى شوية أو دوس «حاول تاني».';
      var b = document.getElementById('admBootRetry');
      if (b) b.hidden = false;
    }, 8000);
    SB.adminCheck().then(function () {
      done = true; clearTimeout(slow); enterAdmin();
    }).catch(function (e) {
      done = true; clearTimeout(slow);
      var msg = String((e && e.message) || '');
      console.warn('admin check failed:', msg);
      if (/^not admin$/i.test(msg.trim())) { denyAdmin(); return; }
      failAdminCheck(msg);
    });
    var rtry = document.getElementById('admBootRetry');
    if (rtry) rtry.onclick = function () { location.reload(); };
  } else {
    failAdminCheck('أداة التحقق من الصلاحية مش متاحة');
    var rtry2 = document.getElementById('admBootRetry');
    if (rtry2) rtry2.onclick = function () { location.reload(); };
  }

  /* تغيير الـhash من غير ما تدوس على التاب */
  window.addEventListener('hashchange', function () {
    if (!entered) return;
    var t = (location.hash || '').replace('#', '');
    if (!PANE_TITLES[t]) return;
    if (t === 'ai' && OWNER_OK !== true) { showPane('overview'); return; }
    showPane(t);
    try { loadTab(t); } catch (x) { console.warn('tab load failed', t, x); }
  });


  /* ---------------- إدارة المنتجات (كاش باك/سعر/مخزون/إظهار) ---------------- */
  var MPRODS = [];
  var MG_ALL = [];
  function paintManage(rows) {
    var tb = $('#mgTable tbody');
    if (!tb) return;
    var list = Array.isArray(rows) ? rows : MPRODS;
    var searching = !!(($('#mgSearch') || {}).value || '').trim();
    if ($('#mgCount')) $('#mgCount').textContent = list.length
      ? ((searching ? 'نتيجة البحث ' : 'إجمالي ') + list.length + ' منتج') : '';
    tb.innerHTML = list.length ? list.map(function (p) {
      return '<tr data-uid="' + esc(p.uid) + '">' +
        '<td style="min-width:180px">' + esc(p.name || '—') + '</td>' +
        '<td><input class="ship-inp" data-f="price" type="number" min="0" step="1" value="' + (Number(p.price) || 0) + '" /></td>' +
        '<td style="white-space:nowrap"><input class="ship-inp" data-f="old_price" type="number" min="0" step="1" style="width:92px" placeholder="بدون" value="' +
          (Number(p.oldPrice) > 0 ? Number(p.oldPrice) : '') + '" /> <span class="off-pill" data-off="' + esc(p.uid) + '">' +
          (Number(p.oldPrice) > Number(p.price) && Number(p.price) > 0
            ? '-' + Math.round(100 * (1 - Number(p.price) / Number(p.oldPrice))) + '%' : '') + '</span></td>' +
        '<td><input class="ship-inp" data-f="stock" type="number" min="0" step="1" value="' + (Number(p.stock) || 0) + '" /></td>' +
        '<td><input class="ship-inp" data-f="commission" type="number" min="0" step="1" value="' + (Number(p.commission) || 0) + '" /></td>' +
        '<td><input class="ship-inp" data-f="cashback" type="number" min="0" step="1" value="' + (Number(p.cashback) || 0) + '" /></td>' +
        '<td><input class="ship-inp" data-f="category" type="text" style="width:130px" value="' + esc(p.category || '') + '" /></td>' +
        '<td><button type="button" class="btn btn-soft btn-sm" data-toggle="' + esc(p.uid) + '" data-active="' + (p.active ? '1' : '0') + '">' +
          (p.active ? 'ظاهر' : 'مخفي') + '</button></td>' +
        '<td style="white-space:nowrap">' +
          '<button type="button" class="btn btn-brand btn-sm" data-prod-save="' + esc(p.uid) + '">حفظ</button> ' +
          '<button type="button" class="btn btn-soft btn-sm" data-qoff="' + esc(p.uid) + '">عروض الكمية' +
            ((Array.isArray(p.qty_offers) && p.qty_offers.length) ? ' (' + p.qty_offers.length + ')' : '') + '</button> ' +
          '<button type="button" class="btn btn-soft btn-sm" data-pedit="' + esc(p.uid) + '">تعديل كامل</button> ' +
          '<button type="button" class="btn btn-ghost2 btn-sm" data-pdel="' + esc(p.uid) + '">حذف</button>' +
        '</td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="9" class="dash-empty">مفيش منتجات مطابقة.</td></tr>';
  }
  /* بنعرض المنتجات من الكتالوج العام فورًا (أسرع وأضمن)، وبعدين نستبدلها ببيانات الأدمن */
  function paintFromCatalog(q) {
    return SB.allProducts(true).then(function (all) {
      var list = (all || []).filter(function (p) {
        if (!q) return true;
        return String(p.name || '').toLowerCase().indexOf(q) >= 0 ||
          String(p.category || '').toLowerCase().indexOf(q) >= 0;
      }).map(function (p) {
        return {
          uid: p.uid || p.key, name: p.name, price: p.price, stock: p.stock,
          commission: p.commission, cashback: p.cashback, category: p.category || '',
          active: p.active !== false, sizes: p.sizes || [], colors: p.colors || [],
          image: p.image_url || '', oldPrice: p.old_price || 0,
          qty_offers: (Array.isArray(p.qty_offers) ? p.qty_offers : [])
        };
      });
      if (!list.length) return false;
      MPRODS = list;
      if (!q) MG_ALL = list.slice();
      paintManage();
      if ($('#mgCount')) $('#mgCount').textContent = 'إجمالي ' + list.length + ' منتج — بتعدّل وبتشوف كل تفاصيل المنتج من هنا';
      return true;
    }).catch(function () { return false; });
  }
  function manageFallback(tb, err) {
    var q = (($('#mgSearch') || {}).value || '').trim().toLowerCase();
    return paintFromCatalog(q).then(function (ok) {
      if (ok) return;
      if (tb) tb.innerHTML = '<tr><td colspan="9" class="dash-empty">' +
        esc((err && err.message) || 'مفيش منتجات') +
        ' — <button type="button" class="btn btn-soft btn-sm" id="mgRetry">حاول تاني</button></td></tr>';
      if ($('#mgRetry')) $('#mgRetry').onclick = loadManage;
    });
  }
  function loadManage() {
    if (!ADMIN_OK) return;
    var tb = $('#mgTable tbody');
    if (tb) tb.innerHTML = '<tr><td colspan="9" class="dash-empty">بنحمّل منتجات الموقع…</td></tr>';
    var q = (($('#mgSearch') || {}).value || '').trim();

    /* 1) الكتالوج العام أولًا: الصفحة مبقتش فاضية أبدًا */
    var quick = q ? Promise.resolve(false) : paintFromCatalog('');

    /* 2) بعدها بيانات الأدمن (عمولة/كاش باك/ظاهر) تغني القايمة */
    var full = SB.adminProducts(q).then(function (rows) {
      rows = rows || [];
      MPRODS = rows;
      if (!q) MG_ALL = rows.slice();
      paintManage();
      return rows;
    }).catch(function (e) { return e; });

    Promise.all([quick, full]).then(function (r) {
      var err = r[1];
      if (MPRODS.length || q) {
        if ($('#mgState')) $('#mgState').textContent = q
          ? (MPRODS.length ? ('نتيجة البحث: ' + MPRODS.length + ' منتج') : 'مفيش منتج مطابق للبحث')
          : ('تم تحميل ' + MPRODS.length + ' منتج' + (err && err.message ? ' (بيانات الأدمن: ' + err.message + ')' : ''));
        return;
      }
      if (err && err.message) return manageFallback(tb, err);
      manageFallback(tb, new Error('مفيش منتجات متاحة'));
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-cbpaid]');
    if (!b || !ADMIN_OK) return;
    if (!confirm('تأكد إنك حوّلت الكاش باك للعميل فعلاً وتعلّمه مدفوع؟')) return;
    b.disabled = true; b.textContent = 'بنحفظ…';
    SB.adminMarkCbPaid(b.getAttribute('data-cbpaid'), true).then(function () {
      logAct('علّم كاش باك عميل مدفوع #' + b.getAttribute('data-cbpaid'));
      toast('اتعلّم مدفوع ✅');
      loadCustCashback();
    }).catch(function (x) {
      b.disabled = false; b.textContent = 'علّمه مدفوع ✅';
      toast('مقدرناش: ' + (x.message || x));
    });
  });
  $('#payFilter') && $('#payFilter').addEventListener('change', loadPayouts);
  $('#paySearch') && $('#paySearch').addEventListener('input', function () {
    clearTimeout(window.__payT); window.__payT = setTimeout(loadPayouts, 350);
  });
  $('#cbSearch') && $('#cbSearch').addEventListener('input', function () {
    clearTimeout(window.__cbT); window.__cbT = setTimeout(loadCustCashback, 400);
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#faqSeedEmpty');
    if (b) { var s2 = $('#faqSeed'); if (s2) s2.click(); }
  });
  $('#mngAddCat') && $('#mngAddCat').addEventListener('click', function () {
    var inp = $('#mngNewCat');
    var label = ((inp || {}).value || '').trim();
    if (label.length < 2) { toast('اكتب اسم القسم'); return; }
    var b = this; b.disabled = true; b.textContent = 'بنضيف…';
    SB.addCategory(label).then(function () {
      b.disabled = false; b.textContent = 'إضافة قسم';
      if (inp) inp.value = '';
      toast('اتضاف القسم ✅');
      loadCatTable(); loadCats();
    }).catch(function (e) {
      b.disabled = false; b.textContent = 'إضافة قسم';
      toast('مقدرناش نضيف القسم: ' + (e.message || e));
    });
  });
  var mgSearchPrev = '';
  $('#mgSearch') && $('#mgSearch').addEventListener('input', function () {
    var v = this.value;
    var q = v.trim().toLowerCase();
    if (MG_ALL.length && !DIRTY.manage) {
      paintManage(q ? MG_ALL.filter(function (p) {
        return String(p.name || '').toLowerCase().indexOf(q) >= 0 ||
          String(p.category || '').toLowerCase().indexOf(q) >= 0;
      }) : MG_ALL);
    }
    clearTimeout(window.__mgT);
    window.__mgT = setTimeout(function () {
      if (DIRTY.manage && !confirmDiscard('manage', 'جدول إدارة المنتجات')) {
        if ($('#mgSearch')) $('#mgSearch').value = mgSearchPrev;
        return;
      }
      if (DIRTY.manage) clearDirty('manage');
      mgSearchPrev = v;
      loadManage();
    }, 180);
  });
  document.addEventListener('input', function (e) {
    var f = e.target;
    if (!f || !f.getAttribute || !/price/.test(f.getAttribute('data-f') || '')) return;
    var tr = f.closest('tr'); if (!tr) return;
    var pill = tr.querySelector('[data-off]'); if (!pill) return;
    var np = Number((tr.querySelector('[data-f="price"]') || {}).value) || 0;
    var op = Number((tr.querySelector('[data-f="old_price"]') || {}).value) || 0;
    pill.textContent = (op > np && np > 0) ? '-' + Math.round(100 * (1 - np / op)) + '%' : '';
  });
  document.addEventListener('click', function (e) {
    var sv = e.target.closest && e.target.closest('[data-prod-save]');
    if (sv) {
      if (!ADMIN_OK) return;
      var tr = sv.closest('tr');
      var uid = sv.getAttribute('data-prod-save');
      var get = function (f) { var el = tr.querySelector('[data-f="' + f + '"]'); return el ? el.value : null; };
      sv.disabled = true; sv.textContent = '…';
      var newPrice = get('price');
      var oldPrice = get('old_price');
      var offPill = tr.querySelector('[data-off]');
      var doneParts = [], failParts = [];
      var priceP = (window.SB.adminSetDiscount && (newPrice !== null || oldPrice !== null))
        ? SB.adminSetDiscount({ uid: uid, price: newPrice === '' ? null : newPrice,
            old_price: oldPrice === '' ? 0 : oldPrice })
            .then(function () { doneParts.push('السعر/الخصم'); })
            .catch(function (e) { failParts.push('السعر/الخصم (' + ((e && e.message) || e) + ')'); })
        : Promise.resolve(null);
      priceP.then(function () {
        var cbVal = get('cashback');
        return SB.adminUpdateProduct({
          uid: uid, price: newPrice, stock: get('stock'),
          commission: get('commission'), cashback: cbVal, category: get('category')
        }).then(function () {
          doneParts.push('المخزون/العمولة/الكاش باك/القسم');
          /* نزامن الكاش باك مع العمود اللي الموقع بيقراه */
          if (cbVal !== null && cbVal !== '' && SB.adminProductSave) {
            return SB.adminProductSave(uid, { cashback_extra: Number(cbVal) || 0 })
              .then(function () { doneParts.push('مزامنة كاش باك الموقع'); })
              .catch(function (e) { failParts.push('مزامنة كاش باك الموقع (' + ((e && e.message) || e) + ')'); });
          }
        }).catch(function (e) {
          failParts.push('المخزون/العمولة/الكاش باك/القسم (' + ((e && e.message) || e) + ')');
        });
      }).then(function () {
        sv.disabled = false; sv.textContent = 'حفظ';
        var np = Number(newPrice) || 0, op = Number(oldPrice) || 0;
        if (offPill) offPill.textContent = (op > np && np > 0) ? '-' + Math.round(100 * (1 - np / op)) + '%' : '';
        if (!failParts.length) {
          clearDirty('manage');
          toast((op > np && np > 0) ? ('اتحفظ كله ✅ — خصم ' + Math.round(100 * (1 - np / op)) + '%') : 'اتحفظ كله ✅');
        } else {
          toast('اتحفظ: ' + (doneParts.join('، ') || 'لا شيء') + ' — وفشل: ' + failParts.join('، '));
        }
      });
      return;
    }
    var qb = e.target.closest && e.target.closest('[data-qoff]');
    if (qb) {
      var quid = qb.getAttribute('data-qoff');
      var qp = MPRODS.filter(function (x) { return String(x.uid) === String(quid); })[0] || {};
      var offers = Array.isArray(qp.qty_offers) ? qp.qty_offers : [];
      var byQty = {};
      offers.forEach(function (o) { byQty[Number(o.qty)] = Number(o.price) || ''; });
      if ($('#qoffName')) $('#qoffName').textContent = qp.name || 'منتج';
      if ($('#qoff2')) $('#qoff2').value = byQty[2] || '';
      if ($('#qoff3')) $('#qoff3').value = byQty[3] || '';
      if ($('#qoff4')) $('#qoff4').value = byQty[4] || '';
      if ($('#qoffState')) $('#qoffState').textContent = '';
      var dlg = $('#qoffDlg');
      if (dlg) { dlg.hidden = false; dlg.setAttribute('data-uid', quid); document.body.style.overflow = 'hidden'; }
      return;
    }
    if (e.target.closest && e.target.closest('#qoffX')) {
      var dl2 = $('#qoffDlg'); if (dl2) { dl2.hidden = true; document.body.style.overflow = ''; }
      return;
    }
    if (e.target.closest && e.target.closest('#qoffSave')) {
      var dl3 = $('#qoffDlg');
      var uid3 = dl3 && dl3.getAttribute('data-uid');
      var out = [];
      [2, 3, 4].forEach(function (n) {
        var el = $('#qoff' + n);
        var v = el ? Number(el.value) : 0;
        if (v > 0) out.push({ qty: n, price: v });
      });
      var b3 = e.target.closest('#qoffSave');
      b3.disabled = true; b3.textContent = 'بنحفظ…';
      SB.adminSetQtyOffers(uid3, out).then(function () {
        b3.disabled = false; b3.textContent = 'حفظ العروض';
        if ($('#qoffState')) $('#qoffState').textContent = out.length ? ('اتحفظ ✅ — ' + out.length + ' عرض') : 'اتحفظ ✅ — مفيش عروض';
        MPRODS.forEach(function (x) { if (String(x.uid) === String(uid3)) x.qty_offers = out; });
        paintManage();
        toast('عروض الكمية اتحفظت ✅');
      }).catch(function (x) {
        b3.disabled = false; b3.textContent = 'حفظ العروض';
        if ($('#qoffState')) $('#qoffState').textContent = 'مقدرناش نحفظ: ' + (x.message || x);
      });
      return;
    }
    var tg = e.target.closest && e.target.closest('[data-toggle]');
    if (tg) {
      var on = tg.getAttribute('data-active') === '1';
      SB.adminUpdateProduct({ uid: tg.getAttribute('data-toggle'), active: !on }).then(function () {
        tg.setAttribute('data-active', on ? '0' : '1');
        tg.textContent = on ? 'مخفي' : 'ظاهر';
        toast(on ? 'المنتج اتحجب' : 'المنتج ظاهر');
      }).catch(function (x) { toast('مقدرناش: ' + (x.message || x)); });
    }
  });

  document.addEventListener('click', function (e) {
    var d = $('#qoffDlg');
    if (d && !d.hidden && e.target === d) { d.hidden = true; document.body.style.overflow = ''; }
  });

  /* ---------------- بيانات الموقع (دعم/تواصل) ---------------- */
  function isImageUrl(v) {
    v = String(v || '').trim();
    return /^data:image\//i.test(v) ||
      /^https?:\/\/[^\s]+\.(?:jpg|jpeg|png|webp|gif|svg|avif)(?:\?[^\s]*)?$/i.test(v);
  }
  function cleanHeroItems(raw, heroLink) {
    var seen = {}, out = [], removed = 0;
    String(raw || '').split(/\r?\n/).forEach(function (line) {
      line = line.trim();
      if (!line) return;
      var parts = line.split('|');
      var first = (parts[0] || '').trim();
      var ok = /^product:[^|\s]+$/i.test(first) || isImageUrl(first);
      if (!ok || line === heroLink || seen[line]) { removed++; return; }
      seen[line] = true;
      out.push(line);
    });
    return { value: out.join('\n'), removed: removed };
  }
  function cleanSiteFields() {
    var imgEl = $('#stHeroImg'), linkEl = $('#stHeroLink'), itemsEl = $('#stHeroItems');
    var img = imgEl ? imgEl.value.trim() : '';
    var link = linkEl ? linkEl.value.trim() : '';
    var removed = 0;
    if (img && !isImageUrl(img)) {
      if (!link) { link = img; if (linkEl) linkEl.value = link; }
      img = ''; if (imgEl) imgEl.value = ''; removed++;
    }
    var items = cleanHeroItems(itemsEl ? itemsEl.value : '', link);
    if (itemsEl) itemsEl.value = items.value;
    removed += items.removed;
    var shipEl = $('#stShipN');
    if (shipEl) shipEl.value = shipEl.value
      .replace(/من\s*1\s*(?:لـ|-|–)\s*3\s*أيام(?:\s*عمل)?/g, 'من 2 لـ 5 أيام')
      .replace(/1\s*(?:-|–)\s*3\s*أيام(?:\s*عمل)?/g, '2-5 أيام');
    return removed;
  }
  function paintSite(si) {
    si = si || {};
    if ($('#stName')) $('#stName').value = si.site_name || $('#stName').value || 'لانج-lang';
    if ($('#stWa')) $('#stWa').value = si.support_wa || $('#stWa').value || '';
    if ($('#stMail')) $('#stMail').value = si.support_email || $('#stMail').value || '';
    if ($('#stPhone')) $('#stPhone').value = si.site_phone || $('#stPhone').value || '';
    var txt = [
      ['#stShipN', si.ship_note, 'الشحن لكل محافظات مصر، والوصول من 2 لـ 5 أيام.'],
      ['#stPayN', si.pay_note, 'الدفع عند الاستلام — بتدفع للمندوب لما المنتج يوصلك.'],
      ['#stFootN', si.foot_note, 'شحن لكل المحافظات — دفع عند الاستلام — أسعار واضحة وطلب في دقيقة'],
      ['#stFreeMin', si.free_ship_min, '0'],
      ['#stHeroImg', si.hero_image, ''],
      ['#stHeroLink', si.hero_link, '']
    ];
    if ($('#stHeroItems')) $('#stHeroItems').value = si.hero_items || '';
    txt.forEach(function (t) {
      var el = $(t[0]);
      if (el) el.value = t[1] || el.value || t[2];
    });
    cleanSiteFields();
  }
  function loadSite() {
    if (!ADMIN_OK) return;
    var st = $('#stState');
    if (st) st.textContent = 'بنحمّل بيانات الموقع…';
    if (!window.SB.siteInfo) { paintSite({}); if (st) st.textContent = 'بتكتب البيانات يدويًا'; return; }
    SB.siteInfo().then(function (si) {
      paintSite(si);
      if (st) st.textContent = 'البيانات الحالية محمّلة ✅';
    }).catch(function (e) {
      paintSite({});
      if (st) st.textContent = 'مقدرناش نحمّل من السيرفر — اكتب واحفظ عادي';
      console.warn('siteInfo failed', e && e.message);
    });
  }
  if ($('#stSave')) $('#stSave').addEventListener('click', function () {
    var b = this, st = $('#stState');
    var cleaned = cleanSiteFields();
    if (cleaned && st) st.textContent = 'نضّفنا ' + cleaned + ' قيمة سلايدر مش صورة/مكررة قبل الحفظ…';
    b.disabled = true; b.textContent = 'بنحفظ…';
    var pairs = [
      ['site_name', ($('#stName') || {}).value],
      ['support_wa', (($('#stWa') || {}).value || '').replace(/\D/g, '')],
      ['support_email', ($('#stMail') || {}).value],
      ['site_phone', (($('#stPhone') || {}).value || '').replace(/\D/g, '')],
      ['ship_note', ($('#stShipN') || {}).value],
      ['pay_note', ($('#stPayN') || {}).value],
      ['foot_note', ($('#stFootN') || {}).value],
      ['free_ship_min', (function () {
        var raw = String((($('#stFreeMin') || {}).value || '0'))
          .replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); })
          .replace(',', '.').trim();
        var n = Number(raw);
        return isFinite(n) && n >= 0 ? String(n) : '0';
      })()],
      ['hero_image', ($('#stHeroImg') || {}).value],
      ['hero_link', ($('#stHeroLink') || {}).value],
      ['hero_items', ($('#stHeroItems') || {}).value]
    ];
    var labels = { site_name: 'اسم الموقع', support_wa: 'واتساب الدعم', support_email: 'إيميل الدعم',
      site_phone: 'تليفون الموقع', ship_note: 'ملاحظة الشحن', pay_note: 'ملاحظة الدفع',
      foot_note: 'ملاحظة الفوتر', free_ship_min: 'حد الشحن المجاني', hero_image: 'صورة الواجهة',
      hero_link: 'رابط الواجهة', hero_items: 'عناصر الواجهة' };
    Promise.all(pairs.map(function (p) {
      return SB.adminSaveSite(p[0], p[1] || '')
        .then(function () { return { k: p[0], ok: true }; })
        .catch(function (x) { return { k: p[0], ok: false, err: (x && x.message) || String(x) }; });
    })).then(function (res) {
      b.disabled = false; b.textContent = 'حفظ البيانات';
      var okL = res.filter(function (r) { return r.ok; }).map(function (r) { return labels[r.k] || r.k; });
      var badL = res.filter(function (r) { return !r.ok; })
        .map(function (r) { return (labels[r.k] || r.k) + ' (' + r.err + ')'; });
      if (!badL.length) {
        clearDirty('site');
        if (st) st.textContent = 'اتحفظ كله ✅';
        toast('بيانات الموقع اتحفظت ✅');
        logAct('حدّث بيانات الموقع');
      } else {
        if (st) st.textContent = 'اتحفظ: ' + (okL.join('، ') || 'لا شيء') + ' — وفشل: ' + badL.join('، ');
        toast('حفظ جزئي — شوف التفاصيل جنب زرار الحفظ');
        if (okL.length) logAct('حدّث بيانات موقع جزئيًا (فشل: ' + badL.join('، ') + ')');
      }
    });
  });

  /* ---------------- الأقسام: إعادة تسمية/حذف ---------------- */
  function loadCatTable() {
    if (!ADMIN_OK) return;
    var tb = $('#ctTable tbody');
    if (!tb) return;
    SB.categoriesAll().then(function (rows) {
      var list = rows || [];
      tb.innerHTML = list.length ? list.map(function (c) {
        return '<tr data-ckey="' + esc(c.key) + '">' +
          '<td><input class="ship-inp" data-cname type="text" style="width:180px" value="' + esc(c.label) + '" /></td>' +
          '<td><small>' + (c.count != null ? Number(c.count) : (MPRODS.length ? MPRODS.filter(function (x) { return x.category === c.label; }).length : '—')) + '</small></td>' +
          '<td style="white-space:nowrap">' +
            '<button type="button" class="btn btn-brand btn-sm" data-cren="' + esc(c.key) + '">إعادة تسمية</button> ' +
            '<button type="button" class="btn btn-ghost2 btn-sm" data-cdel="' + esc(c.key) + '">حذف</button>' +
          '</td></tr>';
      }).join('') : '<tr><td colspan="3" class="dash-empty">مفيش أقسام.</td></tr>';
    }).catch(function (e) {
      tb.innerHTML = '<tr><td colspan="3" class="dash-empty">' + esc(e.message || 'مقدرناش نحمّل الأقسام') + '</td></tr>';
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-cren],[data-cdel]');
    if (!b) return;
    var tr = b.closest('tr');
    if (b.hasAttribute('data-cren')) {
      var key = b.getAttribute('data-cren');
      var inp = tr.querySelector('[data-cname]');
      var label = ((inp && inp.value) || '').trim();
      if (label.length < 2) return toast('اكتب اسم القسم');
      b.disabled = true;
      SB.adminRenameCategory(key, label).then(function () {
        b.disabled = false; toast('اتغيّر اسم القسم ✅'); loadCatTable();
      }).catch(function (x) { b.disabled = false; toast('مقدرناش: ' + (x.message || x)); });
      return;
    }
    var key2 = b.getAttribute('data-cdel');
    if (!window.confirm('تحذف القسم ده؟ منتجاته هتبقى «بدون تصنيف».')) return;
    b.disabled = true;
    SB.adminDeleteCategory(key2).then(function () {
      b.disabled = false; toast('اتحذف القسم'); loadCatTable();
    }).catch(function (x) { b.disabled = false; toast('مقدرناش: ' + (x.message || x)); });
  });

  /* ---------------- سحب العمولات (موافقة/رفض) ---------------- */
  var PAYOUTS = [];
  function loadPayouts() {
    if (!ADMIN_OK) return;
    var box = $('#admPayList');
    if (!box) return;
    box.innerHTML = '<div class="dash-empty">بنحمّل…</div>';
    SB.adminPayouts().then(function (all) {
      PAYOUTS = all || [];
      var rows = PAYOUTS.slice();
      var f = (($('#payFilter') || {}).value || '');
      var q = (($('#paySearch') || {}).value || '').trim().toLowerCase();
      var sum = function (st) { return rows.filter(function (r) { return (r.status || '') === st; })
        .reduce(function (s2, r) { return s2 + (Number(r.amount) || 0); }, 0); };
      var stat = $('#admPayStat');
      if (stat) {
        stat.innerHTML =
          '<span>كل الطلبات <b>' + rows.length + '</b></span>' +
          '<span>قيد المراجعة <b>' + rows.filter(function (r) { return (r.status || '') === 'قيد المراجعة'; }).length +
            '</b> (' + money(sum('قيد المراجعة')) + ')</span>' +
          '<span>مقبول (لسه ما اتدفعش) <b>' + money(sum('مقبول')) + '</b></span>' +
          '<span>مدفوع <b>' + money(sum('مدفوع')) + '</b></span>';
      }
      if (f) rows = rows.filter(function (r) { return (r.status || '') === f; });
      if (q) rows = rows.filter(function (r) {
        return String((r.marketer || '') + ' ' + (r.email || '') + ' ' + (r.account || '') + ' ' + (r.ref || '')).toLowerCase().indexOf(q) >= 0;
      });
      /* الشارة من كل السحوبات قبل الفلتر والبحث */
      setCountBadge('payCount', PAYOUTS.filter(function (r) { return r.status === 'قيد المراجعة'; }).length);
      box.innerHTML = rows.length ? rows.map(function (r) {
        var cls = r.status === 'مقبول' || r.status === 'مدفوع' ? 'delivered' : (r.status === 'مرفوض' ? 'cancelled' : 'pending');
        return '<div class="req-item" style="margin-bottom:.5rem">' +
          '<div class="req-top"><b>' + esc(r.marketer || r.email || '—') + ' — ' + money(r.amount) + '</b>' +
            '<span class="tag ' + cls + '">' + esc(r.status || '—') + '</span></div>' +
          '<p class="req-note">' + esc(r.method || '—') + ' · <span dir="ltr">' + esc(r.account || '—') + '</span>' +
            (r.account_name ? (' · ' + esc(r.account_name)) : '') + (r.ref ? (' · كود ' + esc(r.ref)) : '') + '</p>' +
          (r.note ? '<small class="req-date">ملاحظة سابقة: ' + esc(r.note) + '</small>' : '') +
          '<div class="req-act">' +
            (r.status === 'قيد المراجعة'
              ? '<input class="adm-reason" data-paynote="' + esc(r.id) + '" placeholder="ملاحظة (سبب الرفض مثلًا)" />' +
                '<button type="button" class="btn btn-brand btn-sm" data-pay="' + esc(r.id) + '" data-st="مقبول">موافقة</button>' +
                '<button type="button" class="btn btn-ghost2 btn-sm" data-pay="' + esc(r.id) + '" data-st="مرفوض">رفض</button>'
              : (r.status === 'مقبول'
                ? '<input class="adm-reason" data-paynote="' + esc(r.id) + '" placeholder="ملاحظة التحويل (اختياري)" />' +
                  '<button type="button" class="btn btn-brand btn-sm" data-pay="' + esc(r.id) + '" data-st="مدفوع">علّمه مدفوع ✅</button>' +
                  '<button type="button" class="btn btn-ghost2 btn-sm" data-pay="' + esc(r.id) + '" data-st="مرفوض">رفض</button>'
                : '')) +
            '<small class="req-date">' + fmtDate(r.created_at) + '</small>' +
          '</div></div>';
      }).join('') : '<div class="dash-empty">مفيش طلبات سحب لسه.</div>';
    }).catch(function (e) {
      box.innerHTML = '<div class="dash-empty">' + esc(e.message || 'مقدرناش نحمّل السحوبات') + '</div>';
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-pay]');
    if (!b || !ADMIN_OK) return;
    var id = b.getAttribute('data-pay');
    var st = b.getAttribute('data-st');
    var row = PAYOUTS.filter(function (x) { return String(x.id) === String(id); })[0] || {};
    var who = row.marketer || row.email || 'المسوّق';
    var ask = st === 'مدفوع' ? ('تأكد إنك حوّلت ' + money(row.amount) + ' لـ' + who + ' فعلاً وتعلّم السحب مدفوع؟')
      : (st === 'مقبول' ? ('توافق على سحب ' + money(row.amount) + ' لـ' + who + '؟ لسه خطوة «مدفوع» بعد التحويل.')
        : ('ترفض سحب ' + money(row.amount) + ' لـ' + who + '؟'));
    if (!confirm(ask)) return;
    var noteEl = document.querySelector('[data-paynote="' + id + '"]');
    b.disabled = true;
    SB.adminSetPayout(id, st, noteEl ? noteEl.value : '').then(function () {
      logAct((st === 'مدفوع' ? 'علّم سحب عمولة مدفوع ' : (st === 'مقبول' ? 'وافق على سحب عمولة ' : 'رفض سحب عمولة ')) +
        money(row.amount) + ' لـ' + who);
      b.disabled = false;
      toast(st === 'مدفوع' ? 'اتعلّم مدفوع ✅' : (st === 'مقبول' ? 'اتقبل — حوّل وبعدين علّمه مدفوع' : 'اترفض'));
      loadPayouts();
    }).catch(function (x) {
      b.disabled = false;
      toast('مقدرناش: ' + (x.message || x));
    });
  });

  /* ---------------- العملاء (مرجع استرشادي للأدمن) ---------------- */
  function loadCustomers(q) {
    if (!ADMIN_OK) return;
    var tb = $('#admCustRows');
    if (!tb) return;
    tb.innerHTML = '<tr><td colspan="9" class="dash-empty">بنحمّل…</td></tr>';
    SB.adminCustomers(q || '').then(function (rows) {
      rows = rows || [];
      if ($('#admCustCount')) $('#admCustCount').textContent = rows.length ? ('إجمالي ' + rows.length + ' عميل') : '';
      tb.innerHTML = rows.length ? rows.map(function (c) {
        return '<tr>' +
          '<td>' + esc(c.name || '—') + (c.note ? '<br><small style="color:#8b92ab">' + esc(String(c.note).slice(0, 60)) + '</small>' : '') + '</td>' +
          '<td dir="ltr" style="text-align:right">' + esc(c.phone || '—') + '</td>' +
          '<td><b>' + (Number(c.orders) || 0) + '</b></td>' +
          '<td>' + (Number(c.delivered) || 0) + '</td>' +
          '<td>' + (Number(c.cancelled) || 0) + '</td>' +
          '<td>' + (Number(c.returned) || 0) + '</td>' +
          '<td><b>' + money(c.revenue) + '</b></td>' +
          '<td><small>' + esc(fmtDate(c.last_order)) + '</small></td>' +
          '<td>' + esc(c.ref || '—') + '</td>' +
        '</tr>';
      }).join('') : '<tr><td colspan="9" class="dash-empty">' +
        (q ? 'مفيش عميل بالبحث ده.' :
          'مفيش عملاء لحد الآن — أول ما يجيلك طلب، بيانات العميل (رقمه وطلباته وتسليمه وإجمالي اللي دفعه) بتظهر هنا.') +
        '</td></tr>';
    }).catch(function (e) {
      tb.innerHTML = '<tr><td colspan="9" class="dash-empty">⚠️ مقدرناش نحمّل العملاء: ' + esc((e && e.message) || e) + '</td></tr>';
    });
  }
  $('#admCustSearch') && $('#admCustSearch').addEventListener('input', function () {
    clearTimeout(window.__acT);
    var v = this.value;
    window.__acT = setTimeout(function () { loadCustomers(v); }, 350);
  });

  /* ---------------- نظرة عامة ---------------- */
  function statCard(label, value, tone) {
    return '<div class="adm-stat' + (tone ? ' ' + tone : '') + '"><span>' + esc(label) + '</span><b>' + esc(String(value)) + '</b></div>';
  }
  function loadOverview() {
    if (!ADMIN_OK) return;
    var g = $('#ovGrid'), src = $('#ovSrc');
    if (g) g.innerHTML = '<div class="dash-empty">بنحمّل…</div>';
    if (src) src.innerHTML = '';
    SB.adminOverview().then(function (o) {
      o = o || {};
      if (g) g.innerHTML =
        statCard('إجمالي المستخدمين', o.users || 0) +
        statCard('المسوّقين', o.marketers || 0) +
        statCard('المتاجر', o.stores || 0) +
        statCard('صفحات الهبوط', o.landings || 0) +
        statCard('منتجات الموقع', o.products || 0) +
        statCard('منتجات المسوّقين', o.marketer_products || 0) +
        statCard('إجمالي الطلبات', o.orders || 0) +
        statCard('طلبات آخر 30 يوم', o.orders_30 || 0) +
        statCard('طلبات ملغية/مرتجعة', o.cancelled || 0) +
        statCard('مبيعات متسلّمة', money(o.revenue)) +
        statCard('إجمالي قيمة الطلبات', money(o.revenue_all)) +
        statCard('مشاهدات المتاجر', o.store_views || 0) +
        statCard('مشاهدات صفحات الهبوط', o.landing_views || 0);
      if (src) src.innerHTML =
        statCard('من المتجر', o.orders_store || 0, 'tone-brand') +
        statCard('من صفحات الهبوط', o.orders_landing || 0, 'tone-teal') +
        statCard('مباشر / قديم', o.orders_direct || 0);
    }).catch(function (e) {
      if (g) g.innerHTML = '<div class="dash-empty">' + esc(e.message || 'مقدرناش نحمّل الأرقام') + '</div>';
    });
  }
  $('#ovRefresh') && $('#ovRefresh').addEventListener('click', loadOverview);

  /* ---------------- المتاجر ---------------- */
  function loadStores() {
    if (!ADMIN_OK) return;
    var tb = $('#admStRows');
    if (tb) tb.innerHTML = '<tr><td colspan="9" class="dash-empty">بنحمّل…</td></tr>';
    SB.adminStores().then(function (rows) {
      rows = rows || [];
      if ($('#admStCount')) $('#admStCount').textContent = rows.length ? ('إجمالي ' + rows.length + ' متجر') : '';
      if (!tb) return;
      tb.innerHTML = rows.length ? rows.map(function (s) {
        var url = s.ref_code ? safeUrl('shop.html?r=' + encodeURIComponent(s.ref_code)) : '';
        return '<tr>' +
          '<td><b>' + esc(s.name || 'متجر') + '</b>' + (s.active === false ? ' <small>(موقوف)</small>' : '') + '</td>' +
          '<td>' + esc(s.marketer || '—') + '<br><small style="color:#8b92ab" dir="ltr">' + esc(s.ref_code || '') + '</small></td>' +
          '<td>' + (Number(s.views) || 0) + '</td>' +
          '<td>' + (Number(s.products) || 0) + '</td>' +
          '<td>' + (Number(s.landings) || 0) + '</td>' +
          '<td><b>' + (Number(s.orders) || 0) + '</b></td>' +
          '<td>' + money(s.revenue) + '</td>' +
          '<td><small>' + esc(fmtDate(s.created_at)) + '</small></td>' +
          '<td><a class="btn btn-soft btn-sm" href="' + esc(url) + '" target="_blank" rel="noopener">فتح</a></td>' +
        '</tr>';
      }).join('') : '<tr><td colspan="9" class="dash-empty">مفيش متاجر لسه — أول ما مسوّق يضيف منتجات لمتجره هيظهر هنا بكل أرقامه.</td></tr>';
    }).catch(function (e) {
      if (tb) tb.innerHTML = '<tr><td colspan="9" class="dash-empty">' + esc(e.message || 'مقدرناش نحمّل المتاجر') + '</td></tr>';
    });
  }
  $('#stReload') && $('#stReload').addEventListener('click', loadStores);

  /* ---------------- صفحات الهبوط ---------------- */
  function loadLandings() {
    if (!ADMIN_OK) return;
    var tb = $('#admLpRows');
    if (tb) tb.innerHTML = '<tr><td colspan="9" class="dash-empty">بنحمّل…</td></tr>';
    SB.adminLandings().then(function (rows) {
      rows = rows || [];
      if ($('#admLpCount')) $('#admLpCount').textContent = rows.length ? ('إجمالي ' + rows.length + ' صفحة') : '';
      if (!tb) return;
      tb.innerHTML = rows.length ? rows.map(function (l) {
        var url = l.code ? safeUrl('l.html?c=' + encodeURIComponent(l.code)) : '';
        return '<tr>' +
          '<td>' + esc(l.title || 'صفحة عرض') + '</td>' +
          '<td dir="ltr" style="text-align:right">' + esc(l.code || '—') + '</td>' +
          '<td>' + esc(l.marketer || '—') + '</td>' +
          '<td>' + money(l.price) + '</td>' +
          '<td>' + (Number(l.views) || 0) + '</td>' +
          '<td><b>' + (Number(l.orders) || 0) + '</b></td>' +
          '<td>' + money(l.revenue) + '</td>' +
          '<td><span class="tag ' + (l.active ? 'ok' : 'warn') + '">' + (l.active ? 'شغالة' : 'متوقفة') + '</span></td>' +
          '<td><a class="btn btn-soft btn-sm" href="' + esc(url) + '" target="_blank" rel="noopener">فتح</a></td>' +
        '</tr>';
      }).join('') : '<tr><td colspan="9" class="dash-empty">مفيش صفحات هبوط لسه — المسوّق بيولّدها من لوحته (صفحة عرض لكل منتج) وهتظهر هنا.</td></tr>';
    }).catch(function (e) {
      if (tb) tb.innerHTML = '<tr><td colspan="9" class="dash-empty">' + esc(e.message || 'مقدرناش نحمّل الصفحات') + '</td></tr>';
    });
  }
  $('#lpReload') && $('#lpReload').addEventListener('click', loadLandings);

  /* ---------------- المسوّقين ---------------- */
  var MKTS = [];
  function paintMarketers(rows, q) {
    var tb = $('#admMkRows');
    if (!tb) return;
    rows = rows || [];
    if ($('#admMkCount')) $('#admMkCount').textContent = rows.length ? ('إجمالي ' + rows.length + ' مسوّق') : '';
    tb.innerHTML = rows.length ? rows.map(function (m) {
      return '<tr>' +
        '<td><b>' + esc(m.name || split(m.email)) + '</b><br><small style="color:#8b92ab" dir="ltr">' + esc(m.email || '') + '</small>' +
          (m.phone ? '<br><small style="color:#8b92ab" dir="ltr">' + esc(m.phone) + '</small>' : '') + '</td>' +
        '<td dir="ltr" style="text-align:right">' + esc(m.ref_code || '—') + '</td>' +
        '<td><b>' + (Number(m.orders) || 0) + '</b></td>' +
        '<td>' + (Number(m.delivered) || 0) + '</td>' +
        '<td><b>' + money(m.revenue) + '</b></td>' +
        '<td>' + (Number(m.products) || 0) + '</td>' +
        '<td>' + money(m.confirmed_commission) + '</td>' +
        '<td>' + money(m.paid_commission) + '</td>' +
        '<td><button type="button" class="btn btn-ghost2 btn-sm" data-mkdel="' + esc(m.email || '') + '">حذف</button></td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="9" class="dash-empty">' +
      (q ? 'مفيش مسوّق بالبحث ده.' :
        'مفيش مسوّقين لحد الآن — أي حساب يسجّل من صفحة «انضم كمسوّق» بيظهر هنا بأرقامه وعمولاته.') +
      '</td></tr>';
  }
  function split(email) { return String(email || '').split('@')[0]; }
  function loadMarketers(q) {
    if (!ADMIN_OK) return;
    var tb = $('#admMkRows');
    if (tb) tb.innerHTML = '<tr><td colspan="9" class="dash-empty">بنحمّل…</td></tr>';
    SB.adminMarketers(q || '').then(function (rows) {
      MKTS = rows || [];
      paintMarketers(MKTS, q);
    }).catch(function (e) {
      if (tb) tb.innerHTML = '<tr><td colspan="9" class="dash-empty">' + esc(e.message || 'مقدرناش نحمّل المسوّقين') + '</td></tr>';
    });
  }
  /* إرسال إشعار من الأدمن لكل المسوّقين أو لواحد */
  $('#admNotifSend') && ($('#admNotifSend').onclick = function () {
    var btn = this, st = $('#admNotifState');
    var title = (($('#admNotifTitle') || {}).value || '').trim();
    var body = (($('#admNotifBody') || {}).value || '').trim();
    var email = (($('#admNotifEmail') || {}).value || '').trim();
    if (!title) { if (st) st.textContent = 'اكتب عنوان الإشعار الأول'; return; }
    btn.disabled = true; btn.textContent = 'بيبعت…';
    if (st) st.textContent = '';
    SB.adminNotify(title, body, email || null).then(function (n) {
      btn.disabled = false; btn.textContent = 'ابعت الإشعار';
      if (st) st.textContent = 'اتبعث لـ ' + (Number(n) || 0) + ' مسوّق ✅';
      toast('الإشعار اتبعت');
      if ($('#admNotifTitle')) $('#admNotifTitle').value = '';
      if ($('#admNotifBody')) $('#admNotifBody').value = '';
    }).catch(function (x) {
      btn.disabled = false; btn.textContent = 'ابعت الإشعار';
      if (st) st.textContent = 'مقدرناش نبعت: ' + (x.message || x);
    });
  });

  $('#admMkSearch') && $('#admMkSearch').addEventListener('input', function () {
    clearTimeout(window.__mkT);
    var v = this.value;
    window.__mkT = setTimeout(function () { loadMarketers(v); }, 350);
  });

  /* حذف/تعديل من أي مكان في اللوحة */
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-pedit],[data-pdel],[data-mkdel],[data-ordel]');
    if (!t) return;

    var pu = t.getAttribute('data-pedit');
    if (pu) { openProductEditor(pu); return; }

    var pd = t.getAttribute('data-pdel');
    if (pd) {
      var pp = MPRODS.filter(function (x) { return String(x.uid) === String(pd); })[0] || {};
      if (!confirm('حذف منتج «' + (pp.name || pd) + '» (' + money(pp.price) + ') نهائيًا من الموقع؟\nمنتجات المسوّقين المنسوخة منه وصفحاتها هتتشال كمان.')) return;
      t.disabled = true; t.textContent = '…';
      SB.adminProductDelete(pd).then(function (r) {
        logAct('حذف منتج ' + (pp.name || pd));
        toast('المنتج اتحذف' + (r && r.marketer_copies ? ' (ومعه ' + r.marketer_copies + ' نسخة عند المسوّقين)' : ''));
        loadManage(); loadCatTable && loadCatTable();
      }).catch(function (x) {
        t.disabled = false; t.textContent = 'حذف';
        toast('مقدرناش نحذف: ' + (x.message || x));
      });
      return;
    }

    var md = t.getAttribute('data-mkdel');
    if (md) {
      if (!(window.confirm ? confirm('حذف المسوّق ' + md + ' ومتجره ومنتجاته وصفحاته؟ الطلبات التاريخية بتفضل.') : true)) return;
      t.disabled = true; t.textContent = '…';
      SB.adminMarketerDelete(md).then(function () {
        toast('المسوّق اتحذف');
        loadMarketers((($('#admMkSearch') || {}).value || ''));
      }).catch(function (x) {
        t.disabled = false; t.textContent = 'حذف';
        toast('مقدرناش نحذف: ' + (x.message || x));
      });
      return;
    }

    var od = t.getAttribute('data-ordel');
    if (od) {
      var oo = ORDERS.filter(function (x) { return String(x.id) === String(od); })[0] || {};
      if (!confirm('حذف طلب ' + (oo.order_no ? 'DS-' + oo.order_no : '#' + od) + ' نهائيًا؟\n' +
          'العميل: ' + (oo.customer_name || '—') + ' · ' + (oo.customer_phone || '—') +
          '\nالمنتج: ' + (oo.pname || '—') + ' · الإجمالي: ' + money(oo.total) +
          ' · الحالة: ' + (oo.status || '—') +
          '\nبيتشال معاه عمولته وكاش باكه ومفيش تراجع.')) return;
      t.disabled = true; t.textContent = '…';
      SB.adminOrderDelete(od).then(function () {
        logAct('حذف أوردر ' + (oo.order_no ? 'DS-' + oo.order_no : od) + ' (' + money(oo.total) + ')');
        toast('الطلب اتحذف');
        loadOrders();
      }).catch(function (x) {
        t.disabled = false; t.textContent = 'حذف';
        toast('مقدرناش نحذف: ' + (x.message || x));
      });
    }
  });

  /* ---------------- كاش باك العملاء ---------------- */
  function loadCustCashback() {
    if (!ADMIN_OK) return;
    var box = $('#admCbList');
    if (!box) return;
    box.innerHTML = '<div class="dash-empty">بنحمّل…</div>';
    SB.adminCustomerCashback('').then(function (all) {
      var rows = all || [];
      var q = (($('#cbSearch') || {}).value || '').trim();
      var stat = $('#admCbStat');
      if (stat) {
        var av = rows.filter(function (r) { return r.status === 'available'; });
        var pd = rows.filter(function (r) { return r.status === 'paid'; });
        stat.innerHTML =
          '<span>كل الكاش باك <b>' + rows.length + '</b></span>' +
          '<span>متاح <b>' + money(av.reduce(function (s2, r) { return s2 + (Number(r.amount) || 0); }, 0)) + '</b></span>' +
          '<span>اتدفع <b>' + money(pd.reduce(function (s2, r) { return s2 + (Number(r.amount) || 0); }, 0)) + '</b></span>';
      }
      if (q) {
        SB.adminCustomerCashback(q).then(function (r2) { paintCbList(box, r2 || []); })
          .catch(function (e) {
            box.innerHTML = '<div class="dash-empty">⚠️ مقدرناش نبحث في الكاش باك: ' + esc((e && e.message) || e) + '</div>';
          });
        return;
      }
      paintCbList(box, rows);
    }).catch(function (e) {
      if (box) box.innerHTML = '<div class="dash-empty">' + esc(e.message || 'مقدرناش نحمّل الكاش باك') + '</div>';
    });
  }
  function paintCbList(box, rows) {
    if (!box) return;
    {
      box.innerHTML = rows.length ? rows.map(function (r) {
        var st = r.status === 'available' ? 'متاح' : (r.status === 'paid' ? 'مدفوع' :
          (r.status === 'applied' ? 'اتخصم من الأوردر' : 'منتظر'));
        var cls = (r.status === 'available' || r.status === 'paid') ? 'delivered' :
          (r.status === 'applied' ? 'pending' : 'pending');
        var meth = { wallet: 'محفظة', instapay: 'انستا باي', bank: 'تحويل بنكي', voucher: 'كود خصم' }[r.claim_method] || '';
        return '<div class="req-item" style="margin-bottom:.5rem">' +
          '<div class="req-top"><b>' + money(r.amount) + ' — ' + esc(r.customer_name || 'عميل') + '</b>' +
            '<span class="tag ' + cls + '">' + st + '</span></div>' +
          '<p class="req-note">' + (r.phone ? '<span dir="ltr">' + esc(r.phone) + '</span>' : '—') +
            (r.pay_info ? ' · يستلم على: <span dir="ltr">' + esc(r.pay_info) + '</span>' : '') +
            (meth ? ' · ' + esc(meth) : '') +
            (r.order_no ? ' · طلب DS-' + esc(r.order_no) : '') +
            (r.marketer_ref ? ' · كود ' + esc(r.marketer_ref) : '') + '</p>' +
          '<small class="req-date">' + (r.due_at ? ('بيتاح: ' + fmtDate(r.due_at)) : fmtDate(r.created_at)) +
            (r.claim_at ? (' · طلب الاستلام: ' + fmtDate(r.claim_at)) : '') + '</small>' +
          (r.status === 'available'
            ? '<div class="req-act"><button type="button" class="btn btn-brand btn-sm" data-cbpaid="' + esc(r.id) + '">علّمه مدفوع ✅</button>' +
              '<span class="hint" style="margin:0">استحق خلاص — حوّل المبلغ على البيانات اللي فوق وبعدها دوس</span></div>'
            : (r.status === 'paid' || r.status === 'applied' ? ''
              : '<div class="req-act"><span class="hint" style="margin:0">لسه ما استحقش — زرار الدفع هيظهر لما يبقى متاح</span></div>')) +
          '</div>';
      }).join('') : '<div class="dash-empty">مفيش كاش باك عملاء لحد الآن — الكاش باك بيظهر هنا بعد تسليم الطلب بـ 14 يوم.</div>';
    }
  }

  /* ---------------- أسئلة وأجوبة البوت (المساعد الذكي) ---------------- */
  var FAQ = [];
  function paintFaq() {
    var box = $('#faqList');
    setCountBadge('faqCount', FAQ.length);
    if ($('#faqHint')) $('#faqHint').textContent = FAQ.length ? 'الإجمالي ' + FAQ.length + ' سؤال' : '';
    if (!box) return;
    box.innerHTML = FAQ.length ? FAQ.map(function (f) {
      return '<div class="req-item" style="margin-bottom:.5rem">' +
        '<div class="req-top"><b>' + esc(f.q) + '</b>' +
          '<span class="tag ' + (f.active ? 'delivered' : 'cancelled') + '">' + (f.active ? 'مفعّل' : 'موقوف') + '</span></div>' +
        '<p class="req-note">' + esc(f.a) + '</p>' +
        (f.keywords ? '<small class="req-date">كلمات: ' + esc(f.keywords) + '</small>' : '') +
        '<div class="req-act">' +
          '<button type="button" class="btn btn-soft btn-sm" data-faqedit="' + esc(f.id) + '">تعديل</button>' +
          '<button type="button" class="btn btn-ghost2 btn-sm" data-faqtoggle="' + esc(f.id) + '" data-on="' + (f.active ? '0' : '1') + '">' +
            (f.active ? 'إيقاف' : 'تشغيل') + '</button>' +
        '</div>' +
      '</div>';
    }).join('') : '<div class="dash-empty">مفيش أسئلة محفوظة لسه.<br/>' +
      '<button type="button" class="btn btn-brand btn-sm" id="faqSeedEmpty" style="margin-top:.5rem">➕ ضيف 10 أسئلة جاهزة وعدّلها</button></div>';
  }
  function loadFaq() {
    if (!ADMIN_OK) return;
    var box = $('#faqList');
    if (box) box.innerHTML = '<div class="dash-empty">بنحمّل…</div>';
    SB.adminFaqList().then(function (rows) { FAQ = rows || []; paintFaq(); })
      .catch(function (e) { if (box) box.innerHTML = '<div class="dash-empty">' + esc(e.message || 'مقدرناش نحمّل الأسئلة') + '</div>'; });
  }
  function resetFaqForm() {
    ['#faqId', '#faqQ', '#faqA', '#faqK'].forEach(function (s) { var el = $(s); if (el) el.value = ''; });
    if ($('#faqS')) $('#faqS').value = 100;
    if ($('#faqState')) $('#faqState').textContent = '';
  }
  var FAQ_DEFAULTS = [
    ['الشحن بياخد كام يوم؟', 'الشحن لكل محافظات مصر وبيوصل من يوم لـ 3 أيام عمل حسب المحافظة، وبنكلم العميل للتأكيد قبل الشحن.', 'شحن توصيل مدة'],
    ['الدفع إزاي؟', 'الدفع عند الاستلام — بتدفع للمندوب لما المنتج يوصلك في إيدك.', 'دفع فلوس استلام'],
    ['أقدر أرجّع المنتج؟', 'لو المنتج مش مطابق أو وصلك بايظ، رجّعه مع المندوب أو كلّمنا وهنستبدله — خلال 14 يوم من الاستلام.', 'استرجاع استبدال مرتجع'],
    ['العمولة بتتحسب إمتى؟', 'العمولة بتتأكد فور تسليم الأوردر للعميل، والكاش باك بيتاح بعد 14 يوم من التسليم.', 'عمولة مسوق'],
    ['إمتى أقبض العمولة؟', 'من لوحة المسوّق: اطلب سحب، والأدمن بيراجع ويحوّل على فودافون/انستا باي/تحويل بنكي.', 'سحب قبض تحويل'],
    ['الكاش باك بيروح فين؟', 'تقدر تختاره يروح محفظتك، أو يتخصم من سعر الأوردر على طول.', 'كاش باك خصم محفظة'],
    ['البونص إيه؟', 'بونص يومي 5 جنيه لكل أوردر متسلّم، وبونص شهري بشرائح أكبر.', 'بونص هدية'],
    ['إزاي أتابع طلبي؟', 'افتح «طلباتي» واكتب رقم الأوردر اللي وصلك بعد الطلب، وهتشوف حالته.', 'تتبع طلب أوردر'],
    ['المنتجات أصلية؟', 'كل منتجات لانج مختارة ومضمونة، ولو مش مطابقة للوصف بنستبدلها أو نرجّع فلوسك.', 'أصلي جودة ضمان'],
    ['أطلب من غير حساب؟', 'أي حد يقدر يطلب من غير تسجيل — اكتب اسمك وموبايلك والمحافظة وخلص.', 'تسجيل حساب طلب']
  ];
  $('#faqSeed') && $('#faqSeed').addEventListener('click', function () {
    var b = this;
    if (!confirm('هيضيف 10 أسئلة وأجوبة جاهزة للمساعد. تحب نكمل؟')) return;
    b.disabled = true; b.textContent = 'بنضيف…';
    var i = 0, added = 0;
    function next() {
      if (i >= FAQ_DEFAULTS.length) {
        b.disabled = false; b.textContent = '➕ ضيف أسئلة جاهزة (10)';
        toast('اتضاف ' + added + ' سؤال للمساعد ✅');
        loadFaq();
        return;
      }
      var d = FAQ_DEFAULTS[i++];
      SB.adminSaveFaq({ id: null, q: d[0], a: d[1], keywords: d[2], sort: 100, active: true })
        .then(function () { added++; next(); })
        .catch(function () { next(); });
    }
    next();
  });

  $('#faqForm') && ($('#faqForm').onsubmit = function (e) {
    e.preventDefault();
    var q = (($('#faqQ') || {}).value || '').trim();
    var a = (($('#faqA') || {}).value || '').trim();
    var st = $('#faqState');
    if (q.length < 3 || a.length < 3) { if (st) st.textContent = 'اكتب السؤال والجواب'; return; }
    var btn = $('#faqSave');
    if (btn) { btn.disabled = true; btn.textContent = 'بنحفظ…'; }
    SB.adminSaveFaq({
      id: (($('#faqId') || {}).value || '') || null,
      q: q, a: a,
      keywords: (($('#faqK') || {}).value || '').trim(),
      sort: Number((($('#faqS') || {}).value) || 100),
      active: true
    }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = 'حفظ السؤال'; }
      if (st) st.textContent = 'اتحفظ ✅';
      resetFaqForm();
      loadFaq();
    }).catch(function (x) {
      if (btn) { btn.disabled = false; btn.textContent = 'حفظ السؤال'; }
      if (st) st.textContent = 'مقدرناش نحفظ: ' + (x.message || x);
    });
  });
  $('#faqReset') && $('#faqReset').addEventListener('click', resetFaqForm);
  document.addEventListener('click', function (e) {
    var ed = e.target.closest && e.target.closest('[data-faqedit]');
    if (ed) {
      var f = FAQ.filter(function (x) { return String(x.id) === ed.getAttribute('data-faqedit'); })[0];
      if (!f) return;
      if ($('#faqId')) $('#faqId').value = f.id;
      if ($('#faqQ')) $('#faqQ').value = f.q || '';
      if ($('#faqA')) $('#faqA').value = f.a || '';
      if ($('#faqK')) $('#faqK').value = f.keywords || '';
      if ($('#faqS')) $('#faqS').value = f.sort || 100;
      if ($('#faqState')) $('#faqState').textContent = 'بتعدّل سؤال موجود';
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    var tg = e.target.closest && e.target.closest('[data-faqtoggle]');
    if (tg) {
      var on = tg.getAttribute('data-on') === '1';
      SB.adminToggleFaq(tg.getAttribute('data-faqtoggle'), on).then(loadFaq)
        .catch(function (x) { toast('مقدرناش: ' + (x.message || x)); });
    }
  });

  /* التحميل المسبق كله بعد نجاح التحقق بس — قبل كده مفيش أي بيانات أدمن بتتطلب */
  function preloadAdmin() {
    startAdmNotifs();
    loadOverview();
    loadAccounts();
    loadStores();
    loadLandings();
    loadCats();
    loadOrders();
    loadMarketers('');
    loadCustomers('');
    loadFaq();
    loadSite();
    loadManage();
    loadPayouts();
    loadCustCashback();
    loadCatTable();
    loadRequests();
    loadShipping();
    /* المساعد لا يُهيَّأ ولا تُطلب إعداداته إلا بعد تأكيد المالك من السيرفر */
    SB.isOwner().then(function (yes) {
      OWNER_OK = !!yes;
      var tab = document.querySelector('.adm-tab[data-t="ai"]');
      if (tab) tab.style.display = yes ? '' : 'none';
      var pane = document.getElementById('ap-ai');
      if (!yes && pane) pane.hidden = true;
      if (yes) {
        initAI();
        if ((location.hash || '') === '#ai') { showPane('ai'); loadAiStatus(); }
      } else if ((location.hash || '') === '#ai') {
        showPane('overview'); loadOverview();
      }
    }).catch(function () {
      OWNER_OK = false;
      var tab2 = document.querySelector('.adm-tab[data-t="ai"]');
      if (tab2) tab2.style.display = 'none';
      if ((location.hash || '') === '#ai') showPane('overview');
    });
    if (window.__ownerAdminLoad) window.__ownerAdminLoad();
  }
})();

/* ==================== صلاحيات الأدمن (الحساب الأساسي) ==================== */
(function () {
  var $ = function (s) { return document.querySelector(s); };
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  var booted = false;
  function render(res) {
    var tb = $('#owRows');
    var box = $('#ownerBox');
    if (!tb || !box) return;
    var list = (res && res.admins) || [];
    box.hidden = false;
    if (!list.length) { tb.innerHTML = '<tr><td colspan="4" class="dash-empty">مفيش أدمن غيرك</td></tr>'; return; }
    tb.innerHTML = list.map(function (a) {
      return '<tr>' +
        '<td dir="ltr" style="text-align:start">' + esc(a.email) + '</td>' +
        '<td>' + (a.is_owner ? '👑 الحساب الأساسي' : '🛡️ أدمن') + '</td>' +
        '<td dir="ltr" style="text-align:start">' + esc(String(a.granted_at || '').slice(0, 10) || '—') + '</td>' +
        '<td>' + (a.is_owner ? '—' :
          '<button type="button" class="btn btn-ghost2 btn-sm" data-ow-revoke="' + esc(a.email) + '">اسحب منه الأدمن</button>') +
        '</td></tr>';
    }).join('');
    Array.prototype.forEach.call(tb.querySelectorAll('[data-ow-revoke]'), function (b) {
      b.onclick = function () {
        var mail = b.getAttribute('data-ow-revoke');
        if (!confirm('تسحب صلاحية الأدمن من ' + mail + '؟')) return;
        b.disabled = true;
        window.SB.ownerRevokeAdmin(mail).then(render).catch(function (e) { alert(e.message); b.disabled = false; });
      };
    });
  }
  function load() {
    if (booted) return;
    booted = true;
    window.SB.isOwner().then(function (yes) {
      if (!yes) { if ($('#ownerBox')) $('#ownerBox').hidden = true; return; }
      window.SB.ownerAdmins().then(render).catch(function () {});
    }).catch(function () {});
  }
  var f = $('#owForm');
  if (f) f.onsubmit = function (e) {
    e.preventDefault();
    var st = $('#owState'), btn = $('#owGrant');
    var mail = ($('#owEmail').value || '').trim();
    if (!mail) return;
    if (st) st.textContent = 'بنحفظ…';
    if (btn) btn.disabled = true;
    window.SB.ownerGrantAdmin(mail).then(function (res) {
      if (st) st.textContent = 'اتضاف ✅';
      if ($('#owEmail')) $('#owEmail').value = '';
      if (btn) btn.disabled = false;
      render(res);
    }).catch(function (x) {
      if (st) st.textContent = '';
      if (btn) btn.disabled = false;
      alert('مقدرناش: ' + (x.message || x));
    });
  };
  window.__ownerAdminLoad = load;
  if (window.__langAdminOk) load();
  else document.addEventListener('lang-admin-ok', load);
})();

/* ===== المساعد الذكي يظهر للحساب الأساسي بس ===== */
(function () {
  'use strict';
  function gate() {
    if (!window.SB || !window.SB.isOwner) return;
    window.SB.isOwner().then(function (yes) {
      if (yes) return;
      Array.prototype.forEach.call(document.querySelectorAll('.adm-tab[data-t="ai"]'), function (el) { el.style.display = 'none'; });
      var pane = document.getElementById('ap-ai');
      if (pane) pane.hidden = true;
      Array.prototype.forEach.call(document.querySelectorAll('[data-t="ai"]'), function (el) { el.style.display = 'none'; });
    }).catch(function () {});
  }
  if (window.__langAdminOk) gate();
  else document.addEventListener('lang-admin-ok', gate);
})();
