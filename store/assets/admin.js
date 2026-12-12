/* ==========================================================
   admin.js — لوحة الأدمن: الطلبات والحالات، المنتجات والأقسام،
   طلبات المسوّقين، أسعار الشحن، وإعدادات الذكاء الاصطناعي.
   ========================================================== */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var SB = window.SB;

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
    try { return d.toLocaleDateString('ar-EG', { day: '2-digit', month: '2-digit', year: 'numeric' }); }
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
  var STATUSES = ['قيد التأكيد', 'مؤكد', 'جاري التحضير', 'تم التحضير', 'تم الشحن', 'تم التسليم', 'ملغي', 'مرتجع', 'لا يرد'];
  var STATUS_CLASS = {
    'قيد التأكيد': 'pending', 'مؤكد': 'confirmed', 'جاري التحضير': 'prep', 'تم التحضير': 'prepared',
    'تم الشحن': 'shipped', 'تم التسليم': 'delivered', 'ملغي': 'cancelled', 'مرتجع': 'returned', 'لا يرد': 'noreply'
  };
  function cls(s) { return STATUS_CLASS[s] || 'pending'; }

  /* ---------------- التابات ---------------- */
  var PANE_TITLES = {
    overview: 'نظرة عامة', stores: 'المتاجر', landings: 'صفحات الهبوط',
    orders: 'الطلبات', customers: 'العملاء', marketers: 'المسوّقين', products: 'إضافة/تعديل منتج', manage: 'إدارة كل منتجات الموقع', cashback: 'كاش باك العملاء',
    shipping: 'أسعار الشحن', payouts: 'سحب العمولات', requests: 'طلبات المنتجات',
    site: 'بيانات الموقع', faq: 'أسئلة وأجوبة الدعم', ai: 'إعدادات المساعد'
  };
  function showPane(t) {
    if (!PANE_TITLES[t]) t = 'orders';
    $$('.adm-tab').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-t') === t); });
    $$('.adm-pane').forEach(function (p) { p.hidden = p.id !== 'ap-' + t; });
    if ($('#admTitle')) $('#admTitle').textContent = 'لوحة الأدمن — ' + (PANE_TITLES[t] || '');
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
      var t = b.getAttribute('data-t');
      showPane(t);
      try { loadTab(t); } catch (x) { console.warn('tab load failed', t, x); }
    });
  });
  function loadTab(t) {
      if (t === 'overview') loadOverview();
      if (t === 'marketers') loadMarketers('');
      if (t === 'stores') loadStores();
      if (t === 'landings') loadLandings();
      if (t === 'manage') loadManage();
      if (t === 'products') { loadCats(); loadPrPick(); }
      if (t === 'orders') loadOrders();
      if (t === 'site') loadSite();
      if (t === 'faq') loadFaq();
      if (t === 'shipping') loadShipping();
      if (t === 'payouts') loadPayouts();
      if (t === 'cashback') loadCustCashback();
      if (t === 'requests') loadRequests();
      if (t === 'customers') loadCustomers((($('#admCustSearch') || {}).value || ''));
  }

  /* ---------------- الطلبات ---------------- */
  var ORDERS = [];
  function loadOrders() {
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
            STATUSES.map(function (s) { return '<option' + (s === st ? ' selected' : '') + '>' + s + '</option>'; }).join('') +
          '</select>' +
          '<input class="adm-reason" data-rsn="' + esc(o.id) + '" placeholder="' + (st === 'مرتجع' ? 'سبب المرتجع' : 'سبب الإلغاء') + '" value="' + esc(o.status_reason || '') + '"' + (needReason ? '' : ' hidden') + ' />' +
          '<button type="button" class="btn btn-soft btn-sm adm-save" data-save="' + esc(o.id) + '">حفظ</button>' +
          '<a class="btn btn-soft btn-sm" href="order-view.html?id=' + encodeURIComponent(o.id) + '" target="_blank" rel="noopener">تفاصيل وشات</a>' +
          '<button type="button" class="btn btn-ghost2 btn-sm" data-ordel="' + esc(o.id) + '">حذف</button>' +
        '</td></tr>';
    }).join('') : '<tr><td colspan="7" class="dash-empty">مفيش طلبات مطابقة.</td></tr>';
  }
  $('#admOrdSearch') && $('#admOrdSearch').addEventListener('input', paintOrders);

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
    var b = e.target.closest && e.target.closest('[data-save]');
    if (!b) return;
    var id = b.getAttribute('data-save');
    var sel = document.querySelector('[data-sel="' + id + '"]');
    var rsn = document.querySelector('[data-rsn="' + id + '"]');
    var st = sel ? sel.value : '';
    var reason = rsn ? rsn.value.trim() : '';
    if ((st === 'ملغي' || st === 'مرتجع') && reason.length < 3) {
      toast(st === 'مرتجع' ? 'اكتب سبب المرتجع' : 'اكتب سبب الإلغاء');
      if (rsn) { rsn.hidden = false; rsn.focus(); }
      return;
    }
    b.disabled = true; b.textContent = '…';
    SB.setOrderStatus(id, st, reason).then(function () {
      b.disabled = false; b.textContent = 'حفظ';
      toast('اتحدّثت الحالة ✅');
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
    return SB.categoriesAll().then(function (rows) {
      CATS = rows || [];
      var sel = $('#prCat');
      if (!sel) return;
      sel.innerHTML = '<option value="">بدون تصنيف</option>' + CATS.map(function (c) {
        return '<option value="' + esc(c.label) + '">' + esc(c.label) + '</option>';
      }).join('');
    }).catch(function () {});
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
    SB.adminProduct(uid).then(function (p) {
      if (!p) return toast('المنتج مش موجود');
      fillProdForm(p);
    }).catch(function (x) { toast('مقدرناش نفتح المنتج: ' + (x.message || x)); });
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
    var box = $('#admReqList');
    if (!box) return;
    box.innerHTML = '<div class="dash-empty">بنحمّل…</div>';
    SB.adminProductRequests().then(function (rows) {
      rows = rows || [];
      var pend = rows.filter(function (r) { return (r.status || 'قيد المراجعة') === 'قيد المراجعة'; }).length;
      if ($('#reqCount')) $('#reqCount').textContent = pend ? pend.toLocaleString('ar-EG') : '';
      box.innerHTML = rows.length ? rows.map(function (r) {
        return '<div class="req-item">' +
          '<div class="req-top"><b>' + esc(r.name || 'منتج') + '</b>' +
            '<span class="tag ' + (cls(r.status === 'مقبول' ? 'تم التسليم' : (r.status === 'مرفوض' ? 'ملغي' : (r.status === 'تمت المراجعة' ? 'مؤكد' : 'قيد التأكيد')))) + '">' + esc(r.status || 'قيد المراجعة') + '</span></div>' +
          '<small class="req-date">' + esc(r.marketer_name || r.marketer_email || '') + ' · ' + fmtDate(r.created_at) + '</small>' +
          (r.note ? '<p class="req-note">' + esc(r.note) + '</p>' : '') +
          (r.link ? '<a class="req-link" href="' + esc(r.link) + '" target="_blank" rel="noopener">' + esc(String(r.link).slice(0, 70)) + '</a>' : '') +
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
    }).catch(function () {
      tb.innerHTML = '<tr><td colspan="3" class="dash-empty">مقدرناش نحمّل أسعار الشحن.</td></tr>';
    });
  }
  $('#shipSaveAll') && $('#shipSaveAll').addEventListener('click', function () {
    var rows = $$('#admShipTable tbody tr[data-gov]');
    if (!rows.length) return toast('مفيش أسعار للحفظ');
    var b = this;
    b.disabled = true; b.textContent = 'بنحفظ…';
    var i = 0;
    function next() {
      if (i >= rows.length) {
        b.disabled = false; b.textContent = 'حفظ الكل';
        toast('اتحفظت أسعار الشحن ✅');
        return;
      }
      var tr = rows[i++];
      var gov = tr.getAttribute('data-gov');
      var price = Number((tr.querySelector('[data-price]') || {}).value) || 0;
      var days = ((tr.querySelector('[data-days]') || {}).value || '').trim();
      SB.saveShipping(gov, price, days).then(next).catch(function (x) {
        b.disabled = false; b.textContent = 'حفظ الكل';
        toast('فشل حفظ ' + gov + ': ' + (x.message || x));
      });
    }
    next();
  });

  /* ---------------- الذكاء الاصطناعي ---------------- */
  function initAI() {
    SB.aiStatus().then(function (st) {
      if (st && st.base !== undefined) {
        $('#aiSetup') && ($('#aiSetup').hidden = true);
        if ($('#aiBase')) $('#aiBase').value = st.base || '';
        if ($('#aiModel')) $('#aiModel').value = st.model || '';
        if ($('#aiVision')) $('#aiVision').value = st.vision || '';
        state(st.has_key ? ('متصل — المفتاح ينتهي بـ ' + (st.key_tail || '')) : 'مفيش مفتاح محفوظ لحد الآن', !st.has_key);
        if ($('#aiWarn')) $('#aiWarn').hidden = !!st.has_key;
      } else {
        $('#admSetup') && ($('#admSetup').hidden = false);
      }
    }).catch(function () {
      $('#admSetup') && ($('#admSetup').hidden = false);
    });

    $('#claimBtn') && $('#claimBtn').addEventListener('click', function () {
      var b = this;
      b.disabled = true; b.textContent = 'بنفعّل…';
      SB.claimAdmin().then(function (ok) {
        if (ok) { location.reload(); return; }
        b.disabled = false; b.textContent = 'خلّي حسابي أدمن';
        state('فيه أدمن متسجل بالفعل — كلّم الأدمن الحالي.', true);
      }).catch(function (e) {
        b.disabled = false; b.textContent = 'خلّي حسابي أدمن';
        state('مقدرناش نفعّل الصلاحية: ' + String(e.message || e).slice(0, 80), true);
      });
    });

    $('#aiForm') && ($('#aiForm').onsubmit = function (e) {
      e.preventDefault();
      var base = ($('#aiBase').value || '').trim() || 'https://openrouter.ai/api/v1';
      var key = ($('#aiKey').value || '').trim();
      var model = ($('#aiModel').value || '').trim() || 'meta-llama/llama-3.3-70b-instruct:free';
      var vision = ($('#aiVision') ? ($('#aiVision').value || '').trim() : '');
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
      }).catch(function (err) {
        b.disabled = false; b.textContent = 'حفظ الإعدادات';
        state('فشل الحفظ — اتأكد إن حسابك أدمن', true);
        log('خطأ في الحفظ: ' + String(err.message || err).slice(0, 160));
      });
    });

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
          (SB.aiAsk ? SB.aiAsk(prompt, 300) : SB.aiChat(prompt, 60)).then(function (txt) {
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
  $('#admTabs').hidden = false;
  showPane(FIRST);

  if (SB.adminCheck) {
    SB.adminCheck().then(function () {
      if ($('#admNoAdmin')) $('#admNoAdmin').hidden = true;
    }).catch(function (e) {
      if ($('#admNoAdmin')) $('#admNoAdmin').hidden = false;
      if ($('#admTabs')) $('#admTabs').hidden = false;
      console.warn('admin check failed:', e && e.message);
    });
  }


  /* ---------------- إدارة المنتجات (كاش باك/سعر/مخزون/إظهار) ---------------- */
  var MPRODS = [];
  function paintManage() {
    var tb = $('#mgTable tbody');
    if (!tb) return;
    if ($('#mgCount')) $('#mgCount').textContent = MPRODS.length ? ('إجمالي ' + MPRODS.length + ' منتج') : '';
    tb.innerHTML = MPRODS.length ? MPRODS.map(function (p) {
      return '<tr data-uid="' + esc(p.uid) + '">' +
        '<td style="min-width:180px">' + esc(p.name || '—') + '</td>' +
        '<td><input class="ship-inp" data-f="price" type="number" min="0" step="1" value="' + (Number(p.price) || 0) + '" /></td>' +
        '<td><input class="ship-inp" data-f="stock" type="number" min="0" step="1" value="' + (Number(p.stock) || 0) + '" /></td>' +
        '<td><input class="ship-inp" data-f="commission" type="number" min="0" step="1" value="' + (Number(p.commission) || 0) + '" /></td>' +
        '<td><input class="ship-inp" data-f="cashback" type="number" min="0" step="1" value="' + (Number(p.cashback) || 0) + '" /></td>' +
        '<td><input class="ship-inp" data-f="category" type="text" style="width:130px" value="' + esc(p.category || '') + '" /></td>' +
        '<td><button type="button" class="btn btn-soft btn-sm" data-toggle="' + esc(p.uid) + '" data-active="' + (p.active ? '1' : '0') + '">' +
          (p.active ? 'ظاهر' : 'مخفي') + '</button></td>' +
        '<td style="white-space:nowrap">' +
          '<button type="button" class="btn btn-brand btn-sm" data-save="' + esc(p.uid) + '">حفظ</button> ' +
          '<button type="button" class="btn btn-soft btn-sm" data-pedit="' + esc(p.uid) + '">تعديل كامل</button> ' +
          '<button type="button" class="btn btn-ghost2 btn-sm" data-pdel="' + esc(p.uid) + '">حذف</button>' +
        '</td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="8" class="dash-empty">مفيش منتجات مطابقة.</td></tr>';
  }
  function loadManage() {
    var tb = $('#mgTable tbody');
    if (tb) tb.innerHTML = '<tr><td colspan="8" class="dash-empty">بنحمّل…</td></tr>';
    SB.adminProducts((($('#mgSearch') || {}).value || '').trim()).then(function (rows) {
      MPRODS = rows || [];
      paintManage();
    }).catch(function (e) {
      if (tb) tb.innerHTML = '<tr><td colspan="8" class="dash-empty">' + esc(e.message || 'مقدرناش نحمّل المنتجات') + '</td></tr>';
    });
  }
  $('#mgSearch') && $('#mgSearch').addEventListener('input', function () {
    clearTimeout(window.__mgT);
    window.__mgT = setTimeout(loadManage, 350);
  });
  document.addEventListener('click', function (e) {
    var sv = e.target.closest && e.target.closest('[data-save]');
    if (sv) {
      var tr = sv.closest('tr');
      var uid = sv.getAttribute('data-save');
      var get = function (f) { var el = tr.querySelector('[data-f="' + f + '"]'); return el ? el.value : null; };
      sv.disabled = true; sv.textContent = '…';
      SB.adminUpdateProduct({
        uid: uid, price: get('price'), stock: get('stock'),
        commission: get('commission'), cashback: get('cashback'), category: get('category')
      }).then(function () {
        sv.disabled = false; sv.textContent = 'حفظ';
        toast('اتحفظ ✅');
      }).catch(function (x) {
        sv.disabled = false; sv.textContent = 'حفظ';
        toast('مقدرناش نحفظ: ' + (x.message || x));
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

  /* ---------------- بيانات الموقع (دعم/تواصل) ---------------- */
  function paintSite(si) {
    si = si || {};
    if ($('#stName')) $('#stName').value = si.site_name || $('#stName').value || 'لانج-lang';
    if ($('#stWa')) $('#stWa').value = si.support_wa || $('#stWa').value || '';
    if ($('#stMail')) $('#stMail').value = si.support_email || $('#stMail').value || '';
    if ($('#stPhone')) $('#stPhone').value = si.site_phone || $('#stPhone').value || '';
  }
  function loadSite() {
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
    b.disabled = true; b.textContent = 'بنحفظ…';
    var pairs = [
      ['site_name', ($('#stName') || {}).value],
      ['support_wa', (($('#stWa') || {}).value || '').replace(/\D/g, '')],
      ['support_email', ($('#stMail') || {}).value],
      ['site_phone', (($('#stPhone') || {}).value || '').replace(/\D/g, '')]
    ];
    Promise.all(pairs.map(function (p) { return SB.adminSaveSite(p[0], p[1] || ''); }))
      .then(function () {
        b.disabled = false; b.textContent = 'حفظ البيانات';
        if (st) st.textContent = 'اتحفظ ✅';
        toast('بيانات الموقع اتحفظت ✅');
      }).catch(function (x) {
        b.disabled = false; b.textContent = 'حفظ البيانات';
        if (st) st.textContent = '';
        toast('مقدرناش نحفظ: ' + (x.message || x));
      });
  });

  /* ---------------- الأقسام: إعادة تسمية/حذف ---------------- */
  function loadCatTable() {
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
  function loadPayouts() {
    var box = $('#admPayList');
    if (!box) return;
    box.innerHTML = '<div class="dash-empty">بنحمّل…</div>';
    SB.adminPayouts().then(function (rows) {
      rows = rows || [];
      if ($('#payCount')) $('#payCount').textContent = rows.filter(function (r) { return r.status === 'قيد المراجعة'; }).length;
      box.innerHTML = rows.length ? rows.map(function (r) {
        var cls = r.status === 'مقبول' || r.status === 'مدفوع' ? 'delivered' : (r.status === 'مرفوض' ? 'cancelled' : 'pending');
        return '<div class="req-item" style="margin-bottom:.5rem">' +
          '<div class="req-top"><b>' + esc(r.marketer || r.email || '—') + ' — ' + money(r.amount) + '</b>' +
            '<span class="tag ' + cls + '">' + esc(r.status || '—') + '</span></div>' +
          '<p class="req-note">' + esc(r.method || '—') + ' · <span dir="ltr">' + esc(r.account || '—') + '</span>' +
            (r.account_name ? (' · ' + esc(r.account_name)) : '') + (r.ref ? (' · كود ' + esc(r.ref)) : '') + '</p>' +
          (r.note ? '<small class="req-date">ملاحظة سابقة: ' + esc(r.note) + '</small>' : '') +
          '<div class="req-act">' +
            '<input class="adm-reason" data-paynote="' + esc(r.id) + '" placeholder="ملاحظة (سبب الرفض مثلًا)" />' +
            '<button type="button" class="btn btn-brand btn-sm" data-pay="' + esc(r.id) + '" data-st="مقبول">موافقة</button>' +
            '<button type="button" class="btn btn-ghost2 btn-sm" data-pay="' + esc(r.id) + '" data-st="مرفوض">رفض</button>' +
            '<small class="req-date">' + fmtDate(r.created_at) + '</small>' +
          '</div></div>';
      }).join('') : '<div class="dash-empty">مفيش طلبات سحب لسه.</div>';
    }).catch(function (e) {
      box.innerHTML = '<div class="dash-empty">' + esc(e.message || 'مقدرناش نحمّل السحوبات') + '</div>';
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-pay]');
    if (!b) return;
    var id = b.getAttribute('data-pay');
    var st = b.getAttribute('data-st');
    var noteEl = document.querySelector('[data-paynote="' + id + '"]');
    b.disabled = true;
    SB.adminSetPayout(id, st, noteEl ? noteEl.value : '').then(function () {
      b.disabled = false;
      toast(st === 'مقبول' ? 'اتقبل ✅' : 'اترفض');
      loadPayouts();
    }).catch(function (x) {
      b.disabled = false;
      toast('مقدرناش: ' + (x.message || x));
    });
  });

  /* ---------------- العملاء (مرجع استرشادي للأدمن) ---------------- */
  function loadCustomers(q) {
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
      }).join('') : '<tr><td colspan="9" class="dash-empty">مفيش عملاء بالبحث ده.</td></tr>';
    }).catch(function () {
      tb.innerHTML = '<tr><td colspan="9" class="dash-empty">مقدرناش نحمّل العملاء.</td></tr>';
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
    var tb = $('#admStRows');
    if (tb) tb.innerHTML = '<tr><td colspan="9" class="dash-empty">بنحمّل…</td></tr>';
    SB.adminStores().then(function (rows) {
      rows = rows || [];
      if ($('#admStCount')) $('#admStCount').textContent = rows.length ? ('إجمالي ' + rows.length + ' متجر') : '';
      if (!tb) return;
      tb.innerHTML = rows.length ? rows.map(function (s) {
        var url = 'shop.html?r=' + encodeURIComponent(s.ref_code);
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
      }).join('') : '<tr><td colspan="9" class="dash-empty">مفيش متاجر لسه.</td></tr>';
    }).catch(function (e) {
      if (tb) tb.innerHTML = '<tr><td colspan="9" class="dash-empty">' + esc(e.message || 'مقدرناش نحمّل المتاجر') + '</td></tr>';
    });
  }
  $('#stReload') && $('#stReload').addEventListener('click', loadStores);

  /* ---------------- صفحات الهبوط ---------------- */
  function loadLandings() {
    var tb = $('#admLpRows');
    if (tb) tb.innerHTML = '<tr><td colspan="9" class="dash-empty">بنحمّل…</td></tr>';
    SB.adminLandings().then(function (rows) {
      rows = rows || [];
      if ($('#admLpCount')) $('#admLpCount').textContent = rows.length ? ('إجمالي ' + rows.length + ' صفحة') : '';
      if (!tb) return;
      tb.innerHTML = rows.length ? rows.map(function (l) {
        var url = 'l.html?c=' + encodeURIComponent(l.code);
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
      }).join('') : '<tr><td colspan="9" class="dash-empty">مفيش صفحات هبوط لسه.</td></tr>';
    }).catch(function (e) {
      if (tb) tb.innerHTML = '<tr><td colspan="9" class="dash-empty">' + esc(e.message || 'مقدرناش نحمّل الصفحات') + '</td></tr>';
    });
  }
  $('#lpReload') && $('#lpReload').addEventListener('click', loadLandings);

  /* ---------------- المسوّقين ---------------- */
  var MKTS = [];
  function paintMarketers(rows) {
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
    }).join('') : '<tr><td colspan="9" class="dash-empty">مفيش مسوّقين بالبحث ده.</td></tr>';
  }
  function split(email) { return String(email || '').split('@')[0]; }
  function loadMarketers(q) {
    var tb = $('#admMkRows');
    if (tb) tb.innerHTML = '<tr><td colspan="9" class="dash-empty">بنحمّل…</td></tr>';
    SB.adminMarketers(q || '').then(function (rows) {
      MKTS = rows || [];
      paintMarketers(MKTS);
    }).catch(function (e) {
      if (tb) tb.innerHTML = '<tr><td colspan="9" class="dash-empty">' + esc(e.message || 'مقدرناش نحمّل المسوّقين') + '</td></tr>';
    });
  }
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
      if (!(window.confirm ? confirm('حذف المنتج نهائيًا من الموقع؟ (منتجات المسوّقين المنسوخة منه وصفحاتها هتتشال كمان)') : true)) return;
      t.disabled = true; t.textContent = '…';
      SB.adminProductDelete(pd).then(function (r) {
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
      if (!(window.confirm ? confirm('حذف الطلب نهائيًا؟ (بيتشال معاه عمولته وكاش باكه)') : true)) return;
      t.disabled = true; t.textContent = '…';
      SB.adminOrderDelete(od).then(function () {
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
    var box = $('#admCbList');
    if (!box) return;
    box.innerHTML = '<div class="dash-empty">بنحمّل…</div>';
    SB.adminCustomerCashback('').then(function (rows) {
      rows = rows || [];
      box.innerHTML = rows.length ? rows.map(function (r) {
        var st = r.status === 'available' ? 'متاح' : (r.status === 'paid' ? 'مدفوع' :
          (r.status === 'applied' ? 'اتخصم من الأوردر' : 'منتظر'));
        var cls = (r.status === 'available' || r.status === 'paid') ? 'delivered' :
          (r.status === 'applied' ? 'pending' : 'pending');
        return '<div class="req-item" style="margin-bottom:.5rem">' +
          '<div class="req-top"><b>' + money(r.amount) + ' — ' + esc(r.customer_name || 'عميل') + '</b>' +
            '<span class="tag ' + cls + '">' + st + '</span></div>' +
          '<p class="req-note">' + (r.phone ? '<span dir="ltr">' + esc(r.phone) + '</span>' : '—') +
            (r.pay_info ? ' · يستلم على: <span dir="ltr">' + esc(r.pay_info) + '</span>' : '') +
            (r.order_no ? ' · طلب DS-' + esc(r.order_no) : '') +
            (r.marketer_ref ? ' · كود ' + esc(r.marketer_ref) : '') + '</p>' +
          '<small class="req-date">' + (r.due_at ? ('بيتاح: ' + fmtDate(r.due_at)) : fmtDate(r.created_at)) + '</small>' +
          '</div>';
      }).join('') : '<div class="dash-empty">مفيش كاش باك عملاء لحد الآن.</div>';
    }).catch(function (e) {
      box.innerHTML = '<div class="dash-empty">' + esc(e.message || 'مقدرناش نحمّل كاش باك العملاء') + '</div>';
    });
  }

  /* ---------------- أسئلة وأجوبة البوت (المساعد الذكي) ---------------- */
  var FAQ = [];
  function paintFaq() {
    var box = $('#faqList');
    if ($('#faqCount')) $('#faqCount').textContent = FAQ.length;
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
    }).join('') : '<div class="dash-empty">مفيش أسئلة لسه — اكتب أول سؤال فوق.</div>';
  }
  function loadFaq() {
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

  if (SB.adminUnreadMsgs) {
    SB.adminUnreadMsgs().then(function (n) {
      n = Number(n) || 0;
      var b = $('#admMsgBadge');
      if (b) { b.textContent = n || ''; b.hidden = !n; }
    }).catch(function () {});
  }

  loadOverview();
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
  initAI();
})();
