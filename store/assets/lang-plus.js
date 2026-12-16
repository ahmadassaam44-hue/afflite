/* lang-plus.js — إكمال نواقص مراجعة 2026-12-15 بنفس تصميم الموقع الحالي.
   حدود موثقة: تذكير السلة واتساب يدوي بموافقة العميل (لا إرسال تلقائي)،
   إشعارات المسوق تحديث سريع داخل الصفحة (Web Push الحقيقي محتاج VAPID + سيرفر إرسال)،
   حالة تأكيد الواتساب وسجل النشاط بيتحفظوا في إعدادات الموقع المشتركة لو متاحة وإلا محلياً. */
(function () {
  'use strict';
  var SB = window.SB || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function money(v) { try { return SB.money(Number(v) || 0); } catch (e) { return (Number(v) || 0) + ' ج'; } }
  function toast(m) { var t = $('#toast2') || $('#toast'); if (t) { t.textContent = m; t.classList.add('show'); setTimeout(function () { t.classList.remove('show'); }, 2400); } }
  function jget(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function jset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function encId(v) { try { return btoa(unescape(encodeURIComponent(String(v || '')))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); } catch (e) { return encodeURIComponent(String(v || '')); } }
  function waNum(p) { var n = String(p || '').replace(/\D/g, ''); if (n.indexOf('0') === 0) n = '2' + n; return n; }
  var LOW = 5;

  /* ---------- إحالة 30 يوم زي المعلن (مش 400) ----------
     store.js بيكتب ds_ref بكوكي 400 يوم قبلنا؛ هنا بنثبّت تاريخ أول زيارة
     وبنقصّر الكوكي لـ30 يوم، وبعد 30 يوم بنمسح الإحالة خالص.
     إحالة قديمة من غير تاريخ: بتاخد 30 يوم من أول زيارة بعد الإصلاح (عمرها الأصلي مش معروف). */
  (function referral30() {
    var DAY = 86400000, MAX = 30 * DAY;
    function setCookie(code, ageSec) {
      try { document.cookie = 'ds_ref=' + encodeURIComponent(code) + ';path=/;max-age=' + ageSec + ';SameSite=Lax'; } catch (e) {}
    }
    function clearRef() {
      try { localStorage.removeItem('ds_ref'); localStorage.removeItem('ds_ref_at'); } catch (e) {}
      setCookie('', 0);
    }
    try {
      var qs = new URLSearchParams(location.search);
      var fresh = String(qs.get('ref') || qs.get('r') || '').toUpperCase();
      if (fresh && /^[A-Z0-9-]{4,20}$/.test(fresh)) {
        localStorage.setItem('ds_ref', fresh);
        localStorage.setItem('ds_ref_at', String(Date.now()));
        setCookie(fresh, 30 * 86400);
        return;
      }
      var code = String(localStorage.getItem('ds_ref') || '').toUpperCase();
      if (!code) {
        var m = /(?:^|;\s*)ds_ref=([^;]+)/.exec(document.cookie || '');
        if (m && m[1]) code = decodeURIComponent(m[1]).toUpperCase();
      }
      if (!code) return;
      var at = Number(localStorage.getItem('ds_ref_at')) || 0;
      if (!at || at > Date.now()) {
        localStorage.setItem('ds_ref', code);
        localStorage.setItem('ds_ref_at', String(Date.now()));
        setCookie(code, 30 * 86400);
        return;
      }
      if (Date.now() - at > MAX) { clearRef(); return; }
      /* الكوكي تنتهي مع نهاية الـ30 يوم من أول زيارة، مش من النهاردة */
      setCookie(code, Math.max(0, Math.floor((at + MAX - Date.now()) / 1000)));
    } catch (e) {}
  })();

  /* ---------- 1) اقتراحات البحث ---------- */
  function searchSuggest() {
    var inputs = $$('form.search input[type="search"], #qInput, #homeSearch input');
    if (!inputs.length || !SB.allProducts) return;
    SB.allProducts().then(function (all) {
      var names = [], seen = {};
      (all || []).forEach(function (p) {
        [p.name, p.category].forEach(function (x) {
          x = String(x || '').trim();
          if (x && !seen[x]) { seen[x] = 1; names.push(x); }
        });
      });
      var dl = document.createElement('datalist'); dl.id = 'langSuggest';
      dl.innerHTML = names.slice(0, 400).map(function (n) { return '<option value="' + esc(n) + '"></option>'; }).join('');
      document.body.appendChild(dl);
      inputs.forEach(function (i) { i.setAttribute('list', 'langSuggest'); i.setAttribute('autocomplete', 'off'); });
    }).catch(function () {});
  }

  /* ---------- 3) عدد الطلبات على الكروت من products_stats ---------- */
  function soldCounts() {
    if (!SB.productsStats) return;
    SB.productsStats().then(function (rows) {
      var map = {};
      (rows || []).forEach(function (r) { map[String(r.uid)] = Number(r.sold) || 0; });
      function paint() {
        $$('[data-sold-for]').forEach(function (el) {
          var n = map[el.getAttribute('data-sold-for')] || 0;
          el.textContent = n > 0 ? '· اتطلب ' + n.toLocaleString('en-US') + ' مرة' : '';
        });
      }
      paint();
      new MutationObserver(paint).observe(document.body, { childList: true, subtree: true });
    }).catch(function () {});
  }

  /* ---------- 4) تذكير سلة متروكة واتساب (يدوي بموافقة العميل) ---------- */
  function cartReminder() {
    var list = $('#cartList'); if (!list) return;
    var cart = jget('ds_cart', []);
    if (!cart.length || $('#langCartRemind')) return;
    var box = document.createElement('div');
    box.id = 'langCartRemind'; box.className = 'dash-box';
    box.style.marginTop = '.8rem';
    var saved = localStorage.getItem('ds_phone') || '';
    box.innerHTML = '<div class="db-head"><h3>تذكير بالسلة على واتساب</h3></div>' +
      '<p class="hint">سيب رقمك وابعت لنفسك تذكير بمنتجات سلتك عشان تكمل طلبك بعدين. مش بنبعت أي رسائل تلقائياً.</p>' +
      '<div style="display:flex;gap:.5rem;flex-wrap:wrap">' +
      '<input id="langCartPhone" type="tel" inputmode="numeric" maxlength="11" placeholder="01xxxxxxxxx" dir="ltr" value="' + esc(saved) + '" style="flex:1;min-width:160px" />' +
      '<button type="button" class="btn btn-brand btn-sm" id="langCartWa">ابعت التذكير واتساب</button></div>';
    list.parentNode.insertBefore(box, list.nextSibling);
    $('#langCartWa').onclick = function () {
      var ph = ($('#langCartPhone').value || '').trim();
      if (!/^01\d{9}$/.test(ph)) return toast('اكتب رقم موبايل صحيح 11 رقم');
      try { localStorage.setItem('ds_phone', ph); } catch (e) {}
      var items = jget('ds_cart', []).map(function (i) { return '• ' + i.name + ' ×' + (i.qty || 1); }).join('\n');
      var msg = 'سلتك في لانج مستنياك 🛒\n' + items + '\nكمل طلبك من هنا: ' + location.origin + location.pathname.replace(/[^/]*$/, '') + 'cart.html';
      window.open('https://wa.me/' + waNum(ph) + '?text=' + encodeURIComponent(msg), '_blank');
    };
  }

  /* ---------- إعدادات مشتركة (مواعيد صرف / تأكيد واتساب / سجل نشاط) ---------- */
  var siteCache = null;
  function site() {
    if (siteCache) return Promise.resolve(siteCache);
    if (!SB.siteInfo) { siteCache = {}; return Promise.resolve(siteCache); }
    return SB.siteInfo().then(function (v) { siteCache = v || {}; return siteCache; }).catch(function () { siteCache = {}; return siteCache; });
  }
  function saveSite(key, value) {
    siteCache = siteCache || {}; siteCache[key] = value;
    if (SB.adminSaveSite) return SB.adminSaveSite(key, value);
    return Promise.reject(new Error('أداة الحفظ مش متاحة'));
  }
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r|%]/.test(s.replace(/^\s+/, ''))) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function xlCell(v) {
    var s = String(v == null ? '' : v);
    return /^[=+\-@\t\r|%]/.test(s.replace(/^\s+/, '')) ? "'" + s : s;
  }

  /* ---------- 5) مكتبة مواد إعلان المسوق ---------- */
  function adLibrary() {
    var pane = $('#pane-catalog'); if (!pane || $('#langAdLib')) return;
    var box = document.createElement('div');
    box.className = 'dash-box'; box.id = 'langAdLib';
    box.innerHTML = '<div class="db-head"><h3>📣 مواد إعلان جاهزة</h3><span class="hint" style="margin:0">اختار منتج وانسخ نص الإعلان برابطك</span></div>' +
      '<div style="display:flex;gap:.5rem;flex-wrap:wrap"><select id="langAdProd" style="flex:1;min-width:200px"><option>بنحمّل المنتجات…</option></select>' +
      '<select id="langAdStyle"><option value="0">نص قصير</option><option value="1">نص بيعي</option><option value="2">نص كاش باك</option></select></div>' +
      '<textarea id="langAdText" rows="5" readonly style="width:100%;margin-top:.6rem"></textarea>' +
      '<div class="db-actions" style="margin-top:.5rem"><button type="button" class="btn btn-brand btn-sm" id="langAdCopy">انسخ النص</button>' +
      '<a class="btn btn-soft btn-sm" id="langAdWa" target="_blank" rel="noopener">شارك واتساب</a>' +
      '<a class="btn btn-soft btn-sm" id="langAdFb" target="_blank" rel="noopener">شارك فيسبوك</a></div>';
    pane.insertBefore(box, pane.firstChild);
    Promise.all([SB.allProducts ? SB.allProducts() : [], SB.myProfile ? SB.myProfile().catch(function () { return null; }) : null])
      .then(function (res) {
        var all = (res[0] || []).filter(function (p) { return Number(p.stock) > 0; });
        var ref = (res[1] && res[1].ref_code) || '';
        var sel = $('#langAdProd');
        function sellOf(p) {
          /* نفس سعر لينك الكتالوج: سعر المسوّق المحفوظ، وإلا الأساسي + عمولته */
          var baseP = Math.round(Number(p.price) || 0);
          var comm = Math.round(Number(p.commission != null ? p.commission : p.commission_num) || 0);
          var saved = 0;
          try {
            var map = JSON.parse(localStorage.getItem('ds_mk_prices') || '{}') || {};
            saved = Math.round(Number(map[(ref || 'me').toUpperCase() + '|' + (p.uid || p.key || '')]) || 0);
          } catch (e) {}
          if (saved > 0 && saved >= baseP && saved <= baseP * 3) return saved;
          return baseP + comm;
        }
        sel.innerHTML = all.map(function (p, i) { return '<option value="' + i + '">' + esc(p.name) + ' — ' + money(sellOf(p)) + '</option>'; }).join('');
        function render() {
          var p = all[Number(sel.value) || 0]; if (!p) return;
          var base = location.origin + location.pathname.replace(/[^/]*$/, '');
          var sell = sellOf(p);
          var link = base + 's.html?' + (p.short_code ? 'c=' + encodeURIComponent(p.short_code) : 'p=' + encId(p.uid || p.key)) +
            (ref ? '&r=' + encodeURIComponent(ref) : '') + (sell > 0 ? '&pr=' + sell : '');
          var cb = Number(p.cashback) || 0;
          var texts = [
            p.name + ' بـ' + money(sell) + ' بس 🔥\nدفع عند الاستلام وشحن لكل المحافظات.\nاطلب من هنا: ' + link,
            'لو بتدور على ' + p.name + '، ده وقته ✅\nالسعر ' + money(sell) + ' والدفع عند الاستلام، يعني تدفع لما يوصلك.\nاطلب دلوقتي: ' + link,
            p.name + ' بـ' + money(sell) + (cb ? ' وكمان كاش باك +' + money(cb) + ' يرجعلك 💚' : '') + '\nدفع عند الاستلام وشحن لكل المحافظات.\nاطلب من هنا: ' + link
          ];
          var t = texts[Number($('#langAdStyle').value) || 0];
          $('#langAdText').value = t;
          $('#langAdWa').href = 'https://wa.me/?text=' + encodeURIComponent(t);
          $('#langAdFb').href = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(link) + '&quote=' + encodeURIComponent(t);
        }
        sel.onchange = render; $('#langAdStyle').onchange = render; render();
        $('#langAdCopy').onclick = function () {
          var v = $('#langAdText').value;
          if (navigator.clipboard) navigator.clipboard.writeText(v).then(function () { toast('اتنسخ نص الإعلان ✅'); });
          else { $('#langAdText').select(); document.execCommand('copy'); toast('اتنسخ ✅'); }
        };
      }).catch(function () {});
  }

  /* ---------- 6) إشعارات أسرع + صوت اختياري + شارة عنوان ---------- */
  function notifBoost() {
    if (!$('#pane-overview') || !SB.myNotifs || $('#langNotifSound')) return;
    var baseTitle = document.title, last = -1;
    var soundOn = localStorage.getItem('ds_notif_sound') === '1';
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'btn btn-soft btn-sm'; btn.id = 'langNotifSound';
    btn.textContent = soundOn ? '🔊 صوت الإشعارات شغال' : '🔇 فعّل صوت الإشعارات';
    btn.style.margin = '.5rem 0';
    btn.onclick = function () {
      soundOn = !soundOn;
      try { localStorage.setItem('ds_notif_sound', soundOn ? '1' : '0'); } catch (e) {}
      btn.textContent = soundOn ? '🔊 صوت الإشعارات شغال' : '🔇 فعّل صوت الإشعارات';
      if (soundOn) beep();
    };
    var pane = $('#pane-overview');
    if (pane) pane.insertBefore(btn, pane.firstChild);
    function beep() {
      try {
        var ctx = new (window.AudioContext || window.webkitAudioContext)();
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.connect(g); g.connect(ctx.destination); o.frequency.value = 880;
        g.gain.setValueAtTime(0.08, ctx.currentTime);
        o.start(); o.stop(ctx.currentTime + 0.18);
      } catch (e) {}
    }
    function tick() {
      if (!SB.user || !SB.user()) return;
      SB.myNotifs().then(function (rows) {
        var unread = (rows || []).filter(function (n) { return !n.read; }).length;
        document.title = unread ? '(' + unread + ') ' + baseTitle : baseTitle;
        if (last >= 0 && unread > last) { toast('عندك إشعار جديد 🔔'); if (soundOn) beep(); }
        last = unread;
      }).catch(function () {});
    }
    tick(); setInterval(tick, 20000);
  }

  /* ---------- 7) مواعيد الصرف في المحفظة ---------- */
  function payoutSchedule() {
    var pane = $('#pane-wallet'); if (!pane || $('#langPayoutSched')) return;
    site().then(function (si) {
      var txt = si.payout_schedule || 'مواعيد الصرف بتتحدد من الإدارة — تابع هنا أي تحديث. (نص قابل للتعديل من الأدمن ← بيانات الموقع)';
      var box = document.createElement('div');
      box.className = 'dash-box'; box.id = 'langPayoutSched';
      box.innerHTML = '<div class="db-head"><h3>🗓️ مواعيد صرف العمولات</h3></div><p class="hint" style="margin:0">' + esc(txt) + '</p>';
      pane.insertBefore(box, pane.firstChild);
    });
  }

  /* ---------- 8) حاسبة: إعلان + شحن + مرتجع ---------- */
  function calcExtra() {
    var grid = $('.calc-grid'); if (!grid || $('#cAd')) return;
    grid.insertAdjacentHTML('beforeend',
      '<label>تكلفة الإعلان الشهرية (جنيه)<input id="cAd" type="number" min="0" step="1" placeholder="0" /></label>' +
      '<label>شحن المرتجع للطلب (جنيه)<input id="cShip" type="number" min="0" step="1" placeholder="0" /></label>' +
      '<label>نسبة عدم الاستلام/المرتجع (%)<input id="cRet" type="number" min="0" max="100" step="1" placeholder="0" /></label>');
    var out = $('.calc-out');
    if (out) out.insertAdjacentHTML('beforeend',
      '<div><small>تكلفة إعلان + شحن مرتجع</small><b id="cCosts">0 ج</b></div>' +
      '<div><small>صافي ربحك المتوقع</small><b id="cNet">0 ج</b></div>');
    var saved = jget('ds_calc_extra', {});
    ['cAd', 'cShip', 'cRet'].forEach(function (id) { if (saved[id]) $('#' + id).value = saved[id]; });
    function calc() {
      var n = Math.max(0, Number(($('#cOrders') || {}).value) || 0);
      var cm = Math.max(0, Number(($('#cComm') || {}).value) || 0);
      var dv = Math.min(100, Math.max(0, Number(($('#cDeliv') || {}).value) || 0));
      var ad = Math.max(0, Number($('#cAd').value) || 0), ship = Math.max(0, Number($('#cShip').value) || 0);
      var ret = Math.min(100, Math.max(0, Number($('#cRet').value) || 0));
      /* المرتجع/عدم الاستلام جزء من اللي ما اتسلّمش — ميتعدش مرتين فوق نسبة التسليم */
      ret = Math.min(ret, 100 - dv);
      var delivered = n * dv / 100;
      var returned = n * ret / 100;
      var costs = ad + returned * ship;
      var net = delivered * cm - costs;
      if ($('#cCosts')) $('#cCosts').textContent = money(costs);
      if ($('#cNet')) { $('#cNet').textContent = money(net); $('#cNet').style.color = net >= 0 ? '#0f766e' : '#dc2626'; }
      jset('ds_calc_extra', { cAd: ad, cShip: ship, cRet: ret });
    }
    ['cOrders', 'cPrice', 'cComm', 'cDeliv', 'cAd', 'cShip', 'cRet'].forEach(function (id) {
      var el = $('#' + id); if (el) el.addEventListener('input', calc);
    });
    var rst = $('#calcReset');
    if (rst) rst.addEventListener('click', function () {
      ['cAd', 'cShip', 'cRet'].forEach(function (id) { if ($('#' + id)) $('#' + id).value = ''; });
      try { localStorage.removeItem('ds_calc_extra'); } catch (e) {}
      setTimeout(calc, 0);
    });
    calc();
  }

  /* ---------- 10) تأكيد واتساب قبل الشحن + مكالمات ---------- */
  function waConfirmState() { return jget('ds_wa_confirm', {}); }
  function waConfirmSave(map) {
    jset('ds_wa_confirm', map);
    /* الحفظ على السيرفر بيدمج مع أحدث نسخة (sb.js) فلا يمسح عمل متزامن */
    return saveSite('wa_confirmations', JSON.stringify(map));
  }
  function waMark(id, patch) {
    var m = waConfirmState();
    m[id] = Object.assign({}, m[id] || {}, patch, { updated_at: Date.now() });
    return waConfirmSave(m).then(function () { return m[id]; });
  }
  function confirmMsg(o) {
    return 'أهلاً ' + (o.customer_name || '') + ' 👋\nمعاك لانج بخصوص طلبك ' + (o.code || (o.order_no ? 'DS-' + o.order_no : '')) +
      ' (' + (o.pname || 'منتج') + ') بإجمالي ' + money(o.total) + ' والدفع عند الاستلام.\n' +
      'نأكد الطلب ونشحنه لحضرتك؟ رد علينا بـ«تمام» للتأكيد ✅';
  }
  function marketerWaButtons() {
    var tb = $('#ordTable tbody'); if (!tb) return;
    var map = waConfirmState();
    $$('tr.ord-row', tb).forEach(function (row) {
      if (row.querySelector('[data-lang-wa]')) return;
      var phoneEl = row.children[2] ? row.children[2].querySelector('small') : null;
      var phone = phoneEl ? phoneEl.textContent.trim() : '';
      var id = row.getAttribute('data-ord') || '';
      var name = row.children[2] ? row.children[2].childNodes[0].textContent.trim() : '';
      var pname = row.children[1] ? row.children[1].childNodes[0].textContent.trim() : '';
      var total = row.children[4] ? row.children[4].textContent.replace(/[^\d.]/g, '') : '';
      var cell = row.children[5]; if (!cell || !phone) return;
      var st = map[id] || {};
      var html = '<br><button type="button" class="btn btn-soft btn-sm" data-lang-wa="' + esc(id) + '">💬 تأكيد واتساب</button>' +
        ' <button type="button" class="btn btn-ghost2 btn-sm" data-lang-wa-ok="' + esc(id) + '">' + (st.confirmed ? '✔ اتأكد' : 'علّم مؤكد') + '</button>' +
        ' <span data-lang-wa-state>' + (st.confirmed ? '<small style="color:#0f766e;font-weight:900">✔ اتأكد واتساب</small>'
          : (st.sent_at ? '<small style="color:#b45309;font-weight:900">⏳ مستني رد العميل</small>' : '')) + '</span>';
      cell.insertAdjacentHTML('beforeend', html);
      var b = cell.querySelector('[data-lang-wa]');
      var okB = cell.querySelector('[data-lang-wa-ok]');
      var stateEl = cell.querySelector('[data-lang-wa-state]');
      function paintState(cur) {
        if (okB) okB.textContent = cur.confirmed ? '✔ اتأكد' : 'علّم مؤكد';
        if (stateEl) stateEl.innerHTML = cur.confirmed
          ? '<small style="color:#0f766e;font-weight:900">✔ اتأكد واتساب</small>'
          : (cur.sent_at ? '<small style="color:#b45309;font-weight:900">⏳ مستني رد العميل</small>' : '');
      }
      b.onclick = function (e) {
        e.stopPropagation();
        window.open('https://wa.me/' + waNum(phone) + '?text=' +
          encodeURIComponent(confirmMsg({ customer_name: name, pname: pname, total: total, code: row.children[0].textContent.trim() })), '_blank');
        waMark(id, { sent_at: Date.now() }).then(function (cur) {
          paintState(cur);
          toast('اتفتح واتساب واتسجل الإرسال ✅ — بعد رد العميل دوس «علّم مؤكد»');
        }).catch(function (x) {
          toast('اتفتح واتساب بس تسجيل الإرسال فشل: ' + ((x && x.message) || x));
        });
      };
      if (okB) okB.onclick = function (e) {
        e.stopPropagation();
        var cur0 = waConfirmState()[id] || {};
        waMark(id, { sent_at: cur0.sent_at || Date.now(), confirmed: !cur0.confirmed, result: 'اتأكد' })
          .then(function (cur) {
            paintState(cur);
            toast(cur.confirmed ? 'اتعلّم تأكيد واتساب ✅' : 'اتشالت علامة التأكيد');
          }).catch(function (x) { toast('مقدرناش نحفظ التأكيد: ' + ((x && x.message) || x)); });
      };
    });
  }

  /* ---------- أدمن: تصدير شحن + تأكيد واتساب + مكالمات + مخزون + سجل نشاط + مواعيد صرف ---------- */
  function adminPlus() {
    var pane = $('#ap-orders'); if (!pane) return;
    var head = pane.querySelector('.db-head');
    if (head && !$('#langShipExport')) {
      head.insertAdjacentHTML('beforeend',
        '<select id="langShipFilter" aria-label="حالة الطلبات المصدرة">' +
        '<option value="ready">جاهز للشحن (مؤكد/تحضير)</option>' +
        '<option value="all">كل الحالات</option>' +
        ['قيد التأكيد', 'مؤكد', 'جاري التحضير', 'تم التحضير', 'تم الشحن', 'تم التسليم', 'ملغي', 'مرتجع', 'لا يرد']
          .map(function (x) { return '<option value="' + x + '">' + x + '</option>'; }).join('') +
        '</select>' +
        '<button type="button" class="btn btn-soft btn-sm" id="langShipExport">🚚 تصدير شركة الشحن Excel</button>');
    }
    /* صناديق تحت جدول الطلبات */
    if (!$('#langCalls')) {
      pane.insertAdjacentHTML('beforeend',
        '<div class="panel" id="langCalls"><div class="db-head"><h3>📞 مكالمات تأكيد مطلوبة</h3>' +
        '<span class="hint" style="margin:0">أوردرات اتبعت لها واتساب من أكتر من ساعة من غير تأكيد</span></div>' +
        '<div id="langCallsList"><div class="dash-empty">بنحمّل…</div></div></div>' +
        '<div class="panel" id="langLowStock"><div class="db-head"><h3>⚠️ تنبيهات مخزون منخفض</h3>' +
        '<span class="hint" style="margin:0">منتجات باقي منها ' + LOW + ' قطع أو أقل</span></div>' +
        '<div id="langLowList"><div class="dash-empty">بنحمّل…</div></div></div>' +
        '<div class="panel" id="langActivity"><div class="db-head"><h3>🧾 سجل نشاط الأدمن</h3></div>' +
        '<div id="langActList"><div class="dash-empty">لسه مفيش نشاط مسجل من الواجهة.</div></div></div>');
    }
    var orders = [], loadErr = '';
    function load() {
      var get = SB.adminOrdersFull ? SB.adminOrdersFull() : SB.adminOrders();
      return Promise.resolve(get).then(function (rows) {
        orders = rows || []; loadErr = '';
        paintWa(); paintCalls();
        return orders;
      }).catch(function (e) { loadErr = (e && e.message) || 'خطأ شبكة'; return []; });
    }
    function paintWa() {
      var tb = $('#admOrdTable tbody'); if (!tb) return;
      var map = waConfirmState();
      $$('tr[data-id]', tb).forEach(function (row) {
        if (row.querySelector('[data-lang-wa]')) return;
        var id = row.getAttribute('data-id');
        var o = orders.filter(function (x) { return String(x.id) === String(id); })[0];
        if (!o) return;
        var cell = row.children[6]; if (!cell) return;
        var st = map[id] || {};
        cell.insertAdjacentHTML('beforeend',
          '<button type="button" class="btn btn-soft btn-sm" data-lang-wa="' + esc(id) + '">💬 تأكيد واتساب</button>' +
          '<button type="button" class="btn btn-ghost2 btn-sm" data-lang-wa-ok="' + esc(id) + '">' + (st.confirmed ? '✔ اتأكد' : 'علّم مؤكد') + '</button>' +
          (st.sent_at && !st.confirmed ? '<br><small style="color:#b45309;font-weight:900">⏳ واتساب اتبعت ومستني الرد</small>' : ''));
        cell.querySelector('[data-lang-wa]').onclick = function () {
          window.open('https://wa.me/' + waNum(o.customer_phone) + '?text=' + encodeURIComponent(confirmMsg(o)), '_blank');
          waMark(id, { sent_at: Date.now() }).then(function () {
            logActivity('بعت تأكيد واتساب لأوردر ' + (o.order_no ? 'DS-' + o.order_no : id));
            paintCalls();
          }).catch(function (x) { toast('اتفتح واتساب بس تسجيل الإرسال فشل: ' + ((x && x.message) || x)); });
        };
        cell.querySelector('[data-lang-wa-ok]').onclick = function () {
          var btn = this, cur0 = waConfirmState()[id] || {};
          waMark(id, { sent_at: cur0.sent_at || Date.now(), confirmed: !cur0.confirmed, result: 'اتأكد' })
            .then(function (cur) {
              logActivity((cur.confirmed ? 'علّم تأكيد واتساب' : 'شال علامة تأكيد واتساب') + ' لأوردر ' + (o.order_no ? 'DS-' + o.order_no : id));
              btn.textContent = cur.confirmed ? '✔ اتأكد' : 'علّم مؤكد';
              paintCalls();
            }).catch(function (x) { toast('مقدرناش نحفظ التأكيد: ' + ((x && x.message) || x)); });
        };
      });
    }
    function paintCalls() {
      var box = $('#langCallsList'); if (!box) return;
      var map = waConfirmState(), now = Date.now();
      var due = orders.filter(function (o) {
        var st = map[String(o.id)] || {};
        return st.sent_at && !st.confirmed && (now - st.sent_at) > 3600000 &&
          ['تم الشحن', 'تم التسليم', 'ملغي', 'مرتجع'].indexOf(o.status || '') < 0;
      });
      box.innerHTML = due.length ? due.map(function (o) {
        var st = map[String(o.id)] || {};
        return '<div class="mini-item" style="display:flex;justify-content:space-between;gap:.5rem;flex-wrap:wrap;padding:.5rem 0;border-bottom:1px solid #eef0f7">' +
          '<div><b>' + esc(o.customer_name || 'عميل') + '</b> · ' + esc(o.pname || '') + '<br><small>' +
          esc(o.order_no ? 'DS-' + o.order_no : '') + ' · ' + esc(o.customer_phone || '') +
          (st.result ? ' · آخر نتيجة: ' + esc(st.result) : '') + '</small></div>' +
          '<div style="display:flex;gap:.35rem;flex-wrap:wrap">' +
          '<a class="btn btn-brand btn-sm" href="tel:' + esc(String(o.customer_phone || '').replace(/[^0-9+]/g, '')) + '">📞 اتصال</a>' +
          ['اتأكد', 'مردش', 'طلب تأجيل', 'إلغاء'].map(function (r) {
            return '<button type="button" class="btn btn-soft btn-sm" data-call-res="' + esc(o.id) + '|' + r + '">' + r + '</button>';
          }).join('') + '</div></div>';
      }).join('') : '<div class="dash-empty">مفيش مكالمات تأكيد مطلوبة دلوقتي ✅</div>';
      $$('[data-call-res]', box).forEach(function (b) {
        b.onclick = function () {
          var parts = b.getAttribute('data-call-res').split('|');
          var patch = { result: parts[1] };
          if (parts[1] === 'اتأكد') patch.confirmed = true;
          if (!(waConfirmState()[parts[0]] || {}).sent_at) patch.sent_at = Date.now();
          waMark(parts[0], patch).then(function () {
            logActivity('نتيجة مكالمة تأكيد أوردر ' + parts[0] + ': ' + parts[1]);
            paintCalls();
          }).catch(function (x) { toast('مقدرناش نحفظ نتيجة المكالمة: ' + ((x && x.message) || x)); });
        };
      });
    }
    /* تحذير قبل الشحن من غير تأكيد */
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-ord-save]');
      if (!b) return;
      var id = b.getAttribute('data-ord-save');
      var sel = document.querySelector('[data-sel="' + id + '"]');
      if (sel && sel.value === 'تم الشحن') {
        var st = waConfirmState()[id] || {};
        if (!st.confirmed && !confirm('الأوردر ده لسه ما اتأكدش واتساب مع العميل. تشحنه برضه؟')) {
          e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
          toast('اتوقف الشحن لحد تأكيد العميل');
        }
      }
    }, true);
    /* تصدير شركة الشحن */
    var exp = $('#langShipExport');
    if (exp) exp.onclick = function () {
      load().then(function (allRows) {
        if (loadErr) return toast('مقدرناش نحمّل الطلبات للتصدير: ' + loadErr);
        var f = ($('#langShipFilter') || {}).value || 'ready';
        var q = (($('#admOrdSearch') || {}).value || '').trim().toLowerCase();
        var rows = allRows.filter(function (o) {
          if (q && (String(o.order_no || '') + ' ' + String(o.pname || '') + ' ' +
              String(o.customer_name || '') + ' ' + String(o.customer_phone || ''))
              .toLowerCase().indexOf(q) < 0) return false;
          if (f === 'all') return true;
          if (f === 'ready') return ['مؤكد', 'جاري التحضير', 'تم التحضير'].indexOf(o.status || '') >= 0;
          return (o.status || '') === f;
        });
        if (!rows.length) return toast('مفيش طلبات مطابقة للتصدير');
        var scope = 'النطاق: ' + rows.length + ' طلب' +
          (f === 'ready' ? ' جاهز للشحن (مؤكد/تحضير)' : (f === 'all' ? ' (كل الحالات)' : ' بحالة «' + f + '»')) +
          (q ? ' ومطابق لبحث الطلبات الحالي' : '') +
          ' — الملف فيه أسماء وأرقام وعناوين العملاء.';
        if (!confirm('تصدير طلبات شركة الشحن؟\n' + scope)) return;
        var head2 = ['رقم الأوردر', 'اسم العميل', 'الموبايل', 'المحافظة', 'المدينة', 'العنوان', 'المنتج', 'الكمية', 'الإجمالي', 'الشحن', 'ملاحظات'];
        var body = rows.map(function (o) {
          var items = (o.items && o.items.length) ? o.items.map(function (x) { return x.name + ' ×' + (x.qty || 1); }).join(' + ') : (o.pname || '');
          var qty = (o.items && o.items.length) ? o.items.reduce(function (a, x) { return a + (Number(x.qty) || 1); }, 0) : (o.qty || 1);
          return [o.order_no ? 'DS-' + o.order_no : o.id, o.customer_name || '', o.customer_phone || '',
            o.gov || o.city || '', o.city || '', o.address || '', items, qty,
            Number(o.total) || 0, Number(o.ship_fee) || 0, o.note || o.status_reason || ''];
        });
        function saveCsv() {
          var lines = [head2].concat(body).map(function (r) {
            return r.map(csvCell).join(',');
          });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
          a.download = 'shipping-orders-' + new Date().toISOString().slice(0, 10) + '.csv';
          document.body.appendChild(a); a.click(); a.remove();
        }
        if (window.XLSX) return writeXl();
        var sc = document.createElement('script');
        sc.src = 'assets/xlsx.full.min.js?v=20261215a';
        sc.onload = writeXl; sc.onerror = saveCsv;
        document.head.appendChild(sc);
        function writeXl() {
          try {
            var safeBody = body.map(function (r) {
              return r.map(function (v) { return typeof v === 'string' ? xlCell(v) : v; });
            });
            var ws = XLSX.utils.aoa_to_sheet([head2].concat(safeBody));
            var wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, 'طلبات الشحن');
            XLSX.writeFile(wb, 'shipping-orders-' + new Date().toISOString().slice(0, 10) + '.xlsx');
            toast('اتنزّل ملف شركة الشحن ✅');
            logActivity('صدّر طلبات شركة الشحن (' + rows.length + ' أوردر)');
          } catch (e) { saveCsv(); }
        }
      });
    };
    /* مخزون منخفض */
    if (SB.allProducts) SB.allProducts().then(function (all) {
      var low = (all || []).filter(function (p) { return Number(p.stock) > 0 && Number(p.stock) <= LOW; })
        .sort(function (a, b) { return Number(a.stock) - Number(b.stock); });
      var out = (all || []).filter(function (p) { return Number(p.stock) <= 0; }).length;
      var box = $('#langLowList'); if (!box) return;
      box.innerHTML = (low.length ? low.slice(0, 30).map(function (p) {
        return '<div style="display:flex;justify-content:space-between;padding:.4rem 0;border-bottom:1px solid #eef0f7"><span>' +
          esc(p.name) + '</span><b style="color:#dc2626">باقي ' + Number(p.stock).toLocaleString('en-US') + '</b></div>';
      }).join('') : '<div class="dash-empty">مفيش منتجات قربت تخلص ✅</div>') +
        (out ? '<p class="hint">وفيه ' + out.toLocaleString('en-US') + ' منتج نفدت كميته.</p>' : '');
    }).catch(function (e) {
      var box2 = $('#langLowList');
      if (box2) box2.innerHTML = '<div class="dash-empty">⚠️ مقدرناش نحمّل تنبيهات المخزون: ' + esc((e && e.message) || e) + '</div>';
    });
    paintActivity();
    load();
    setInterval(function () { load(); }, 60000);
    new MutationObserver(function () { paintWa(); }).observe($('#admOrdTable'), { childList: true, subtree: true });
  }
  function activityLog() { return jget('ds_admin_activity', []); }
  function logActivity(text) {
    var rows = activityLog();
    rows.unshift({ at: new Date().toISOString(), who: (SB.user && SB.user() && SB.user().email) || 'أدمن', text: text });
    rows = rows.slice(0, 200);
    jset('ds_admin_activity', rows);
    paintActivity();
    /* sb.js بيدمج مع أحدث نسخة سيرفر قبل الحفظ */
    return saveSite('admin_activity_log', JSON.stringify(rows)).then(function (merged) {
      if (Array.isArray(merged)) { jset('ds_admin_activity', merged); paintActivity(); }
      return merged;
    }).catch(function (e) {
      toast('العملية تمت بس سجل النشاط ما اتحفظش على السيرفر: ' + ((e && e.message) || e));
    });
  }
  window.__langLogActivity = logActivity;
  function paintActivity() {
    var box = $('#langActList'); if (!box) return;
    var rows = activityLog();
    box.innerHTML = rows.length ? rows.slice(0, 50).map(function (r) {
      return '<div style="padding:.4rem 0;border-bottom:1px solid #eef0f7"><b>' + esc(r.text) + '</b><br><small style="color:#8b92ab">' +
        esc(r.who) + ' · ' + esc(new Date(r.at).toLocaleString('ar-EG')) + '</small></div>';
    }).join('') : '<div class="dash-empty">لسه مفيش نشاط مسجل من الواجهة.</div>';
  }
  /* التسجيل بيتم من admin.js بعد نجاح كل عملية فعلًا (حالة/حذف/سحب/كاش باك/موقع) —
     لا تسجيل بتوقيت أعمى بعد الضغط، فلا أحداث وهمية ولا أحداث مالية ضائعة */
  function activityHooks() { paintActivity(); }
  /* مواعيد الصرف قابلة للتعديل من بيانات الموقع */
  function payoutAdminField() {
    var pane = $('#ap-site'); if (!pane || $('#stPayout')) return;
    var grid = pane.querySelector('.ask-grid'); if (!grid) return;
    grid.insertAdjacentHTML('beforeend',
      '<label class="full">مواعيد صرف عمولات المسوّقين (بتظهر في محفظة المسوّق)' +
      '<input id="stPayout" type="text" placeholder="مثال: الصرف كل خميس للطلبات المعتمدة قبل الأربعاء" /></label>');
    site().then(function (si) { if (si.payout_schedule) $('#stPayout').value = si.payout_schedule; });
    var save = $('#stSave');
    if (save) save.addEventListener('click', function () {
      var v = ($('#stPayout').value || '').trim();
      /* مواعيد الصرف تتحفظ حتى لو فاضية (مسح مقصود)، وفشلها يظهر */
      saveSite('payout_schedule', v).then(function () {
        if (v) logActivity('حدّث مواعيد صرف العمولات');
      }).catch(function (e) {
        toast('مواعيد الصرف ما اتحفظتش: ' + ((e && e.message) || e));
      });
    });
  }
  /* مخزون منخفض للمسوق */
  function marketerLowStock() {
    var pane = $('#pane-overview'); if (!pane || $('#langMkLow') || !SB.allProducts) return;
    SB.allProducts().then(function (all) {
      var low = (all || []).filter(function (p) { return Number(p.stock) > 0 && Number(p.stock) <= LOW; });
      if (!low.length) return;
      var box = document.createElement('div');
      box.className = 'dash-box'; box.id = 'langMkLow';
      box.innerHTML = '<div class="db-head"><h3>⚠️ منتجات قربت تخلص</h3></div>' +
        low.slice(0, 10).map(function (p) {
          return '<div style="display:flex;justify-content:space-between;padding:.35rem 0;border-bottom:1px solid #eef0f7"><span>' +
            esc(p.name) + '</span><b style="color:#dc2626">باقي ' + Number(p.stock).toLocaleString('en-US') + '</b></div>';
        }).join('');
      pane.appendChild(box);
    }).catch(function () {});
  }

  function initAdminPlus() { adminPlus(); activityHooks(); payoutAdminField(); }
  function init() {
    searchSuggest(); soldCounts(); cartReminder();
    adLibrary(); notifBoost(); payoutSchedule(); calcExtra(); marketerLowStock();
    if ($('#ap-orders')) {
      /* صفحة أدمن: مفيش تحميل طلبات/بيانات قبل نجاح التحقق في admin.js */
      if (window.__langAdminOk) initAdminPlus();
      else document.addEventListener('lang-admin-ok', initAdminPlus);
    }
    if ($('#ordTable')) {
      marketerWaButtons();
      new MutationObserver(marketerWaButtons).observe($('#ordTable'), { childList: true, subtree: true });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
