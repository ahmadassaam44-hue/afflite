/* ==========================================================
   admin.js — إعدادات الـAI (OpenRouter أو أي مزود متوافق) + باندل
   ========================================================== */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var SB = window.SB;

  function log(msg) {
    var el = $('#genLog');
    if (!el) return;
    el.textContent += (el.textContent ? '\n' : '') + msg;
    el.scrollTop = el.scrollHeight;
  }
  function state(msg, bad) {
    var el = $('#aiState');
    if (!el) return;
    el.textContent = msg;
    el.style.color = bad ? '#b42318' : '#1c7a45';
  }

  var me = SB.user();
  if (!me) {
    $('#admGuard') && ($('#admGuard').hidden = false);
    $('#aiForm') && ($('#aiForm').hidden = true);
    return;
  }

  /* هل فيه أدمن؟ لو مفيش نعرض زرار claim */
  SB.aiStatus().then(function (st) {
    if (st && st.base !== undefined) {
      if ($('#aiSetup')) $('#aiSetup').hidden = true;
      if ($('#aiBase')) $('#aiBase').value = st.base || '';
      if ($('#aiModel')) $('#aiModel').value = st.model || '';
      if ($('#aiVision')) $('#aiVision').value = st.vision || '';
      state(st.has_key ? ('متصل — المفتاح ينتهي بـ ' + (st.key_tail || '')) : 'مفيش مفتاح محفوظ لحد الآن', !st.has_key);
    } else {
      if ($('#admSetup')) $('#admSetup').hidden = false;
      $('#aiForm') && ($('#aiForm').hidden = true);
    }
  }).catch(function () {
    if ($('#admSetup')) $('#admSetup').hidden = false;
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
    var b = $('#aiSave');
    b.disabled = true; b.textContent = 'بنحفظ…';
    state('بنحفظ…');
    var vision = ($('#aiVision') ? ($('#aiVision').value || '').trim() : '');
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
    SB.aiChat('اكتب كلمة واحدة بس: تمام', 20).then(function (t) {
      b.disabled = false; b.textContent = 'اختبار الاتصال';
      if (t) { state('الاتصال شغّال ✅'); log('رد الموديل: ' + String(t).slice(0, 120)); }
      else { state('مفيش رد — راجع الـkey والـbase url', true); log('مفيش رد من المزود (احتمال المفتاح أو الرابط غلط).'); }
    }).catch(function () {
      b.disabled = false; b.textContent = 'اختبار الاتصال';
      state('فشل الاختبار', true);
    });
  });

  /* ---------------- توليد الباندل ---------------- */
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
        SB.aiChat(prompt, 60).then(function (txt) {
          var idx = pickFrom(txt, cands.length).slice(0, 3);
          if (!idx.length) {
            log('— ' + p.name.slice(0, 34) + ': مفيش اقتراح، اتخطّى');
            return next();
          }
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
})();
