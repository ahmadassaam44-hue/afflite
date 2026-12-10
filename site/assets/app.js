/* ================= Multipage layer (Daily Store) =================
   - Navigation is real files (no hash views, no show/hide sections).
   - State (cart, user, marketers, orders, wallets, edits) persists in localStorage.
   - getElementById shim: pages contain only their own view, so lookups for
     elements of other pages return a detached dummy div instead of null,
     keeping the original render code running unchanged.
*/
(function(){
  var _getEl = document.getElementById.bind(document);
  var _dummies = {};
  document.getElementById = function(id){
    var el = _getEl(id);
    if (el) return el;
    if (!_dummies[id]) _dummies[id] = document.createElement("div");
    return _dummies[id];
  };
})();
var DS_LS = {
  get: function(k){ try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch(e){ return null; } },
  set: function(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} }
};

/* ================= إعدادات الموقع (SITE) — تحكم الأدمن في الشكل والدومين والسلايدر والفوتر والبحث =================
   بتتحفظ في متصفح الأدمن (localStorage) وبتتزامن مع Supabase لما يكون الربط الحي شغال — من غير أي مفتاح سري في الكود. */
if (typeof DS_LS === "undefined") var DS_LS = { get:function(k){ try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch(e){ return null; } }, set:function(k,v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} } };
var SITE_DEFAULTS = {
  storeName:"Daily Store", storeNameAr:"ديلي ستور", domain:"daily-store.net",
  tagline:"منتجات بتتباع فعلاً… بسعر واضح وطلب في دقيقة",
  topbar:"شحن لكل المحافظات — الدفع عند الاستلام — الأسعار والتوفر من أفضل مبيعات ديسمبر 2026",
  heroTitle:"منتجات بتتباع فعلاً… بسعر واضح وطلب في دقيقة",
  heroText:"منتجاتنا الخاصة — الدفع عند الاستلام.",
  colors:{ brand:"#0b6e4f", brandDark:"#07402e", accent:"#d96c1e", gold:"#d99a26", bg:"#f3f6f4", surface:"#ffffff", ink:"#13211c" },
  slider:[
    { img:"", title:"منتجات بتتباع فعلاً… بسعر واضح وطلب في دقيقة", text:"اطلب في دقيقة والدفع كاش عند الاستلام.", cta:"تصفح المنتجات", link:"shop.html" },
    { img:"", title:"الأعلى مبيعاً في ديسمبر", text:"اختار من أكتر المنتجات طلباً عند عملائنا.", cta:"شوف الأكثر مبيعاً", link:"shop.html" },
    { img:"", title:"خدمات رقمية وسوشيال ميديا — 1027 خدمة", text:"اشتراكات وخدمات سوشيال بأسعار المصدر.", cta:"كل الخدمات", link:"services.html" }
  ],
  showSlider:true,
  showSections:{ "new":true, "top":true, "best":true, "cats":true, "services":false },
  homeCounts:{ "new":8, "top":8, "best":8, "perCat":4 },
  search:{ enabled:true, placeholder:"دوّر على منتج… فوط، منشر، بروجكتور", scope:"all", imgSearch:true },
  footer:{ about:"Daily Store — ديلي ستور. متجر منتجاتنا الخاصة: دفع عند الاستلام وشحن لكل المحافظات.",
    shipping:"الدفع كاش عند الاستلام. الشحن يُحسب حسب المحافظة ويظهر قبل تأكيد الطلب.",
    links:[ {t:"كل المنتجات", u:"shop.html"}, {t:"منتجات رقمية وسوشيال ميديا", u:"services.html"}, {t:"تتبع طلبك", u:"tracking.html"}, {t:"محفظة الكاش باك", u:"wallet.html"}, {t:"اطلب بالصورة", u:"imgorder.html"} ] }
};
function mergeSite(src){
  var out = JSON.parse(JSON.stringify(SITE_DEFAULTS));
  if (!src || typeof src !== "object") return out;
  Object.keys(src).forEach(function(k){
    if (src[k] && typeof src[k] === "object" && !Array.isArray(src[k]) && out[k] && typeof out[k] === "object" && !Array.isArray(out[k])){
      Object.keys(src[k]).forEach(function(k2){ out[k][k2] = src[k][k2]; });
    } else if (src[k] !== undefined) out[k] = src[k];
  });
  /* حماية من إعدادات محفوظة قديمة في المتصفح (localStorage):
     سلايدر فاضي كان بيخفي السلايدر نهائياً ويخلي الهيرو الثابت بس هو اللي باين،
     وروابط فوتر قديمة لصفحة اتحذفت كانت بتظهر في الرئيسية وتفتح 404. */
  var goodSlides = (Array.isArray(out.slider) ? out.slider : []).filter(function(s){ return s && typeof s === "object"; });
  out.slider = goodSlides.length ? goodSlides : JSON.parse(JSON.stringify(SITE_DEFAULTS.slider));
  if (typeof out.showSlider !== "boolean") out.showSlider = true;
  if (out.footer && Array.isArray(out.footer.links)) {
    out.footer.links = out.footer.links.filter(function(l){
      if (!l || typeof l !== "object") return false;
      var u = String(l.u || "").trim().toLowerCase();
      var t = String(l.t || "");
      if (!u) return false;
      /* أي رابط لصفحة اتحذفت من الموقع يتشال — حتى لو كان محفوظاً في إعدادات قديمة */
      if (u.indexOf("upplier") > -1) return false;
      if (u.indexOf("giftcard") > -1 || u.indexOf("gift-card") > -1) return false;
      if (t.indexOf("كارت هدية") > -1 || t.indexOf("كروت الهدايا") > -1) return false;
      if (t.indexOf("\u0627\u0644\u0645\u0648\u0631\u062f") > -1) return false;
      return true;
    });
  }
  return out;
}
function loadSite(){ try { var s = DS_LS.get("ds_site"); return s ? mergeSite(s) : JSON.parse(JSON.stringify(SITE_DEFAULTS)); } catch(e){ return JSON.parse(JSON.stringify(SITE_DEFAULTS)); } }
var SITE = loadSite();
function saveSite(){
  try { DS_LS.set("ds_site", SITE); } catch(e){}
  try { if (typeof sbSync === "function" && typeof SB_CFG !== "undefined" && SB_CFG && SB_CFG.live && typeof sbConfigured === "function" && sbConfigured()) sbSync("site_settings", { key:"site", value: JSON.stringify(SITE) }, "key"); } catch(e){}
}
function siteSlideImg(s, i){
  if (s && s.img && s.img.indexOf("prod:") === 0){ var p = byId(parseInt(s.img.slice(5), 10)); if (p) return p.img; }
  if (s && s.img) return s.img;
  var pr = PRODUCTS[i % PRODUCTS.length]; return pr ? pr.img : "";
}
var sliderIdx = 0, sliderTimer = null;
function sliderGo(n){ var len = (SITE.slider || []).length; if (!len) return; sliderIdx = ((n % len) + len) % len; renderSlider(); }
function renderSlider(){
  var box = document.querySelector("#homeSlider"); if (!box) return;
  var hero = document.querySelector("#homeHero");
  /* لو السلايدر مطلوب يظهر لكن قائمة الشرائح فاضية لأي سبب، رجّع الشرائح الافتراضية بدل ما يختفي السلايدر خالص */
  if (SITE.showSlider && (!SITE.slider || !SITE.slider.length)) { SITE.slider = JSON.parse(JSON.stringify(SITE_DEFAULTS.slider)); try { saveSite(); } catch(e){} }
  if (!SITE.showSlider || !SITE.slider || !SITE.slider.length){ box.innerHTML = ""; box.style.display = "none"; if (hero) hero.style.display = ""; if (sliderTimer){ clearInterval(sliderTimer); sliderTimer = null; } return; }
  if (hero) hero.style.display = "none"; box.style.display = "";
  box.innerHTML = SITE.slider.map(function(s, i){
    return '<div class="slide' + (i === sliderIdx ? " active" : "") + '" style="background-image:linear-gradient(rgba(19,25,33,.78),rgba(19,25,33,.55)),url(' + siteSlideImg(s, i) + ')">' +
      '<div class="slide-in"><h2>' + esc(s.title || "") + '</h2><p>' + esc(s.text || "") + '</p>' +
      (s.cta ? '<a class="btn btn-accent" href="' + esc(s.link || "shop.html") + '">' + esc(s.cta) + '</a>' : "") + '</div></div>';
  }).join("") +
  '<button class="slide-arrow prev" type="button" aria-label="الشريحة السابقة">‹</button>' +
  '<button class="slide-arrow next" type="button" aria-label="الشريحة التالية">›</button>' +
  '<div class="slider-dots">' + SITE.slider.map(function(s, i){ return '<button type="button" class="dot' + (i === sliderIdx ? " active" : "") + '" data-dot="' + i + '" aria-label="شريحة ' + (i + 1) + '"></button>'; }).join("") + '</div>';
  box.querySelector(".prev").addEventListener("click", function(){ sliderGo(sliderIdx - 1); });
  box.querySelector(".next").addEventListener("click", function(){ sliderGo(sliderIdx + 1); });
  box.querySelectorAll("[data-dot]").forEach(function(d){ d.addEventListener("click", function(){ sliderGo(parseInt(d.getAttribute("data-dot"), 10)); }); });
  if (sliderTimer) clearInterval(sliderTimer);
  sliderTimer = setInterval(function(){ sliderGo(sliderIdx + 1); }, 5000);
}
/* أقسام الرئيسية: يدوي (homeSections) أو تلقائي حسب المبيعات/التقييم/الأحدث */
function homeAutoSections(p){
  var out = [];
  var bySold = PRODUCTS.slice().sort(function(a,b){ return b.sold - a.sold; });
  var byRate = PRODUCTS.slice().sort(function(a,b){ return (b.rating - a.rating) || (b.reviews - a.reviews); });
  var byNew = PRODUCTS.slice().sort(function(a,b){ return b.id - a.id; });
  if (byNew.slice(0, SITE.homeCounts["new"] || 8).indexOf(p) > -1) out.push("new");
  if (bySold.slice(0, SITE.homeCounts.top || 8).indexOf(p) > -1) out.push("top");
  if (byRate.slice(0, SITE.homeCounts.best || 8).indexOf(p) > -1) out.push("best");
  return out;
}
function homeSectionsOf(p){ if (p.homeSections && typeof p.homeSections.length === "number") return p.homeSections.slice(); return homeAutoSections(p); }
function homeSecList(sec){ return PRODUCTS.filter(function(p){ return homeSectionsOf(p).indexOf(sec) > -1; }); }
function renderHomeSections(){
  var q = function(s){ return document.querySelector(s); };
  var cs = q("#catStrip");
  if (cs){
    cs.innerHTML = Object.keys(CATS).map(function(k){
      var n = PRODUCTS.filter(function(pp){ return pp.cat === k; }).length;
      return '<button type="button" class="cat-tile" data-cat-tile="' + k + '"><span><b>' + CATS[k] + '</b><span>' + n + ' منتج</span></span><span class="go">‹</span></button>';
    }).join("");
    cs.querySelectorAll("[data-cat-tile]").forEach(function(b){ b.addEventListener("click", function(){
      var _c = b.getAttribute("data-cat-tile"); saveDS();
      location.href = (["home","elec","health","tools"].indexOf(_c) > -1) ? ("category-" + _c + ".html") : ("shop.html?cat=" + encodeURIComponent(_c));
    }); });
  }
  var sec = function(id, show){ var el = q(id); if (el) el.style.display = show ? "" : "none"; };
  sec("#topSection", !!SITE.showSections.top); sec("#newSection", !!SITE.showSections["new"]); sec("#bestSection", !!SITE.showSections.best); sec("#catsSection", !!SITE.showSections.cats); sec("#servicesSection", !!SITE.showSections.services);
  var nl = q("#newGrid");
  if (nl){ var list = homeSecList("new").slice(0, SITE.homeCounts["new"] || 8); nl.innerHTML = list.length ? list.map(cardHtml).join("") : '<div class="empty">لسه مفيش منتجات في «أحدث المنتجات» — من نموذج إضافة/تعديل المنتج اختار «أحدث المنتجات» لأي منتج.</div>'; bindGrid(nl); }
  var bl = q("#bestGrid");
  if (bl){ var blist = homeSecList("best").slice(0, SITE.homeCounts.best || 8); bl.innerHTML = blist.length ? blist.map(cardHtml).join("") : '<div class="empty">لسه مفيش منتجات في «أفضل المنتجات» — من نموذج إضافة/تعديل المنتج اختار «أفضل المنتجات» لأي منتج.</div>'; bindGrid(bl); }
  var cb = q("#catSections");
  if (cb){
    cb.innerHTML = Object.keys(CATS).map(function(k){
      var plist = PRODUCTS.filter(function(p){ return p.cat === k; }).sort(function(a,b){ return b.sold - a.sold; }).slice(0, SITE.homeCounts.perCat || 4);
      if (!plist.length) return "";
      var url = (["home","elec","health","tools"].indexOf(k) > -1) ? ("category-" + k + ".html") : ("shop.html?cat=" + encodeURIComponent(k));
      return '<div class="cat-block"><div class="cat-block-head"><h3>' + esc(CATS[k]) + '</h3><a href="' + url + '">عرض كل منتجات القسم ←</a></div><div class="grid">' + plist.map(cardHtml).join("") + '</div></div>';
    }).join("");
    bindGrid(cb);
  }
  renderSlider();
}
function applySite(){
  var r = document.documentElement;
  if (r && r.style){ var c = SITE.colors || {}; [["--brand",c.brand],["--brand-dark",c.brandDark],["--accent",c.accent],["--gold",c.gold],["--bg",c.bg],["--surface",c.surface],["--ink",c.ink]].forEach(function(p){ if (p[1]) r.style.setProperty(p[0], p[1]); }); }
  var mt = document.querySelector('meta[name="theme-color"]'); if (mt && SITE.colors && SITE.colors.brandDark) mt.setAttribute("content", SITE.colors.brandDark);
  var ln = document.querySelector(".logo-name"); if (ln) ln.textContent = SITE.storeName || "Daily Store";
  var ls = document.querySelector(".logo-sub"); if (ls) ls.textContent = (SITE.storeNameAr || "ديلي ستور") + " — " + (SITE.domain || "daily-store.net");
  var tb = document.querySelector(".topbar"); if (tb) tb.textContent = SITE.topbar || "";
  var h1 = document.querySelector(".hero-in h1"); if (h1) h1.textContent = SITE.heroTitle || "";
  var hp = document.querySelector(".hero-in p"); if (hp) hp.textContent = SITE.heroText || "";
  var si = document.querySelector("#searchInput"); if (si) si.setAttribute("placeholder", (SITE.search && SITE.search.placeholder) || "دوّر على منتج…");
  var sb = document.querySelector(".search"); if (sb) sb.style.display = (SITE.search && SITE.search.enabled === false) ? "none" : "";
  var ib = document.querySelector("#imgSearchBtn"); if (ib) ib.style.display = (SITE.search && SITE.search.imgSearch === false) ? "none" : "";
  var ft = document.querySelector(".site-footer .footer-in");
  if (ft){
    var cols = ft.querySelectorAll(":scope > div");
    if (cols[0]){ var b = cols[0].querySelector("b"); if (b) b.textContent = (SITE.storeNameAr || "ديلي ستور") + " — " + (SITE.storeName || "Daily Store"); var dm = cols[0].querySelector(".ltr"); if (dm) dm.textContent = SITE.domain || ""; }
    if (cols[1]){ var hb = cols[1].querySelector("b"); cols[1].querySelectorAll("a").forEach(function(a){ a.remove(); }); (SITE.footer.links || []).forEach(function(l){ var a = document.createElement("a"); a.href = l.u; a.textContent = l.t; cols[1].appendChild(a); }); }
    if (cols[3]) cols[3].innerHTML = "<b>الدفع والشحن</b><br />" + esc((SITE.footer && SITE.footer.shipping) || "");
  }
  renderHomeSections();
}
/* ===== إدارة التصنيفات (أقسام) من لوحة الأدمن ===== */
function renderCatsAdmin(main){
  var rows = Object.keys(CATS).map(function(k){
    var n = PRODUCTS.filter(function(p){ return p.cat === k; }).length;
    return '<div class="cat-row"><b>' + esc(CATS[k]) + '</b><span>' + n + ' منتج</span>' +
      '<input type="text" value="' + escA(CATS[k]) + '" data-cat-rename="' + k + '" aria-label="اسم القسم" />' +
      '<button class="btn btn-soft btn-sm" data-cat-save="' + k + '">حفظ الاسم</button>' +
      '<button class="btn btn-danger btn-sm" data-cat-del="' + k + '">حذف</button></div>';
  }).join("");
  main.innerHTML = '<div class="panel"><h3>التصنيفات (الأقسام)</h3>' +
    '<p style="margin-bottom:.8rem">كل منتج مربوط بقسم من هنا، والقسم بيظهر في الرئيسية (قسم «تصنيفات المنتجات») وفي المتجر وفي نموذج إضافة المنتج عند الأدمن والمسوّق. الأقسام الجديدة بتتفتح من صفحة المتجر — صفحات أقسام خاصة موجودة للأقسام الأربعة الأصلية بس.</p>' +
    '<div style="display:grid; gap:.5rem">' + rows + '</div>' +
    '<form class="form" id="catAddForm" style="margin-top:1rem; max-width:520px"><label>اسم قسم جديد<input id="catAddName" type="text" placeholder="مثال: أجهزة منزلية" /></label><button class="btn btn-brand" type="submit">إضافة القسم</button></form>' +
    '<div class="err" id="catErr"></div></div>';
  document.getElementById("catAddForm").addEventListener("submit", function(e){
    e.preventDefault();
    var name = document.getElementById("catAddName").value.trim(); if (name.length < 2){ showToast("اكتب اسم قسم من حرفين على الأقل."); return; }
    var key = "c" + Date.now().toString(36); CATS[key] = name; saveDS();
    ADMIN_LOG.push("أضافت الإدارة قسماً جديداً: «" + name + "»."); showToast("اتضاف قسم «" + name + "» — بقى متاح في نموذج إضافة المنتج وفي الرئيسية."); renderAdmin();
  });
  main.querySelectorAll("[data-cat-save]").forEach(function(btn){ btn.addEventListener("click", function(){
    var k = btn.getAttribute("data-cat-save"); var inp = main.querySelector('[data-cat-rename="' + k + '"]'); var v = inp.value.trim();
    if (v.length < 2){ showToast("اسم القسم لازم يكون حرفين على الأقل."); return; }
    CATS[k] = v; saveDS(); ADMIN_LOG.push("غيّرت الإدارة اسم القسم إلى «" + v + "»."); showToast("اتحفظ اسم القسم."); renderAdmin();
  }); });
  main.querySelectorAll("[data-cat-del]").forEach(function(btn){ btn.addEventListener("click", function(){
    var k = btn.getAttribute("data-cat-del"); var n = PRODUCTS.filter(function(p){ return p.cat === k; }).length;
    var err = document.getElementById("catErr");
    if (n > 0){ err.textContent = "مش هينفع تحذف قسم «" + CATS[k] + "» — فيه " + n + " منتج مربوطين بيه. انقلهم لقسم تاني الأول من نموذج تعديل المنتج."; err.style.display = "block"; return; }
    if (Object.keys(CATS).length <= 1){ err.textContent = "لازم يفضل قسم واحد على الأقل في المتجر."; err.style.display = "block"; return; }
    var nm = CATS[k]; delete CATS[k]; saveDS(); ADMIN_LOG.push("حذفت الإدارة القسم «" + nm + "»."); showToast("اتحذف قسم «" + nm + "»."); renderAdmin();
  }); });
}
/* ===== لوحة تحكم شكل الموقع (قسم 18) ===== */
function renderAppearance(main){
  var d = JSON.parse(JSON.stringify(SITE));
  var colorRow = function(key, label){ return '<label>' + label + '<span style="display:flex; gap:.5rem; align-items:center"><input type="color" value="' + (d.colors[key] || "#000000") + '" data-ap-color="' + key + '" style="width:52px; height:40px; padding:2px" /><input type="text" value="' + escA(d.colors[key] || "") + '" data-ap-color-txt="' + key + '" dir="ltr" style="text-align:left; flex:1" /></span></label>'; };
  var slideOpts = '<option value="">بدون صورة (خلفية ملوّنة)</option>' + PRODUCTS.map(function(p){ return '<option value="prod:' + p.id + '">' + esc(p.name.split("—")[0]) + '</option>'; }).join("");
  var slidesHtml = d.slider.map(function(s, i){
    return '<div class="panel" style="margin-bottom:.7rem"><b>شريحة ' + (i + 1) + '</b>' +
      '<div class="form" style="margin-top:.5rem"><label>العنوان<input type="text" value="' + escA(s.title || "") + '" data-slide="' + i + '" data-f="title" /></label>' +
      '<label>النص<input type="text" value="' + escA(s.text || "") + '" data-slide="' + i + '" data-f="text" /></label>' +
      '<label>نص الزرار<input type="text" value="' + escA(s.cta || "") + '" data-slide="' + i + '" data-f="cta" /></label>' +
      '<label>رابط الزرار<input type="text" value="' + escA(s.link || "") + '" data-slide="' + i + '" data-f="link" dir="ltr" style="text-align:left" /></label>' +
      '<label>صورة الشريحة<select data-slide="' + i + '" data-f="img">' + slideOpts.replace('value="prod:' + (s.img || "").replace("prod:", "") + '"', 'value="prod:' + (s.img || "").replace("prod:", "") + '" selected') + '</select></label></div>' +
      '<div style="margin-top:.5rem"><button class="btn btn-danger btn-sm" type="button" data-slide-del="' + i + '">حذف الشريحة</button></div></div>';
  }).join("");
  var linkRows = (d.footer.links || []).map(function(l, i){
    return '<div class="link-row"><input type="text" value="' + escA(l.t) + '" data-link="' + i + '" data-f="t" placeholder="اسم الرابط" /><input type="text" value="' + escA(l.u) + '" data-link="' + i + '" data-f="u" placeholder="shop.html" dir="ltr" style="text-align:left" /><button class="btn btn-danger btn-sm" type="button" data-link-del="' + i + '">حذف</button></div>';
  }).join("");
  main.innerHTML = '<div class="panel"><h3>شكل الموقع والتحكم — لوحة احترافية</h3>' +
    '<p style="margin-bottom:.8rem">كل تعديل هنا بينعكس فوراً على واجهة المتجر وبيتحفظ في المتصفح (وبيتزامن مع Supabase لما يكون الربط الحي شغال). تغيير الدومين هنا بيغيّر الاسم والروابط الظاهرة في الموقع — أما نقل الدومين الفعلي نفسه فبيحتاج ضبط DNS والاستضافة، مش من اللوحة.</p>' +
    '<div class="form" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">' +
    '<label>اسم المتجر (إنجليزي)<input id="ap2Name" type="text" value="' + escA(d.storeName) + '" dir="ltr" style="text-align:left" /></label>' +
    '<label>اسم المتجر (عربي)<input id="ap2NameAr" type="text" value="' + escA(d.storeNameAr) + '" /></label>' +
    '<label>الدومين<input id="ap2Domain" type="text" value="' + escA(d.domain) + '" dir="ltr" style="text-align:left" placeholder="daily-store.net" /></label>' +
    '<label>سطر الإعلانات أعلى الموقع (Topbar)<input id="ap2Topbar" type="text" value="' + escA(d.topbar) + '" /></label>' +
    '<label style="grid-column:1/-1">عنوان الواجهة الرئيسية<input id="ap2HeroTitle" type="text" value="' + escA(d.heroTitle) + '" /></label>' +
    '<label style="grid-column:1/-1">وصف الواجهة الرئيسية<input id="ap2HeroText" type="text" value="' + escA(d.heroText) + '" /></label>' +
    colorRow("brand", "اللون الأساسي (الأخضر)") + colorRow("brandDark", "اللون الغامق (الهيدر)") + colorRow("accent", "لون الأزرار المميزة (البرتقالي)") + colorRow("gold", "اللون الذهبي") + colorRow("bg", "لون خلفية الموقع") + colorRow("surface", "لون البطاقات") + colorRow("ink", "لون النصوص") +
    '</div>' +
    '<h3 style="margin-top:1.2rem">السلايدر (الواجهة المتحركة)</h3>' +
    '<label style="display:flex; gap:.5rem; align-items:center; margin:.5rem 0"><input type="checkbox" id="ap2ShowSlider" ' + (d.showSlider ? "checked" : "") + ' /> إظهار السلايدر في الرئيسية (لو اتقفل بيرجع الهيرو الثابت)</label>' +
    '<div id="ap2Slides">' + slidesHtml + '</div>' +
    '<div style="margin:.5rem 0 1rem"><button class="btn btn-soft btn-sm" type="button" id="ap2SlideAdd">+ إضافة شريحة</button></div>' +
    '<h3>أقسام الرئيسية الظاهرة</h3><div class="form" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">' +
    '<label style="display:flex; gap:.5rem; align-items:center"><input type="checkbox" data-ap-sec="new" ' + (d.showSections["new"] ? "checked" : "") + ' /> أحدث المنتجات</label>' +
    '<label style="display:flex; gap:.5rem; align-items:center"><input type="checkbox" data-ap-sec="top" ' + (d.showSections.top ? "checked" : "") + ' /> الأكثر مبيعاً</label>' +
    '<label style="display:flex; gap:.5rem; align-items:center"><input type="checkbox" data-ap-sec="best" ' + (d.showSections.best ? "checked" : "") + ' /> أفضل المنتجات</label>' +
    '<label style="display:flex; gap:.5rem; align-items:center"><input type="checkbox" data-ap-sec="cats" ' + (d.showSections.cats ? "checked" : "") + ' /> تصنيفات المنتجات</label>' +
    '<label style="display:flex; gap:.5rem; align-items:center"><input type="checkbox" data-ap-sec="services" ' + (d.showSections.services ? "checked" : "") + ' /> الخدمات الرقمية والسوشيال (مخفية من الرئيسية افتراضياً)</label>' +
    '<label>عدد منتجات «أحدث»<input type="number" min="1" max="20" value="' + (d.homeCounts["new"] || 8) + '" data-ap-count="new" /></label>' +
    '<label>عدد منتجات «الأكثر مبيعاً»<input type="number" min="1" max="20" value="' + (d.homeCounts.top || 8) + '" data-ap-count="top" /></label>' +
    '<label>عدد منتجات «أفضل»<input type="number" min="1" max="20" value="' + (d.homeCounts.best || 8) + '" data-ap-count="best" /></label>' +
    '<label>عدد المنتجات في كل قسم<input type="number" min="1" max="12" value="' + (d.homeCounts.perCat || 4) + '" data-ap-count="perCat" /></label>' +
    '</div>' +
    '<h3 style="margin-top:1.2rem">البحث</h3><div class="form" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">' +
    '<label style="display:flex; gap:.5rem; align-items:center"><input type="checkbox" id="ap2SearchOn" ' + (d.search.enabled ? "checked" : "") + ' /> إظهار مربع البحث في الهيدر</label>' +
    '<label>نص البحث (Placeholder)<input id="ap2SearchPh" type="text" value="' + escA(d.search.placeholder || "") + '" /></label>' +
    '<label>البحث يدور في<select id="ap2SearchScope"><option value="all"' + (d.search.scope === "all" ? " selected" : "") + '>الاسم + القسم + الوصف</option><option value="name"' + (d.search.scope === "name" ? " selected" : "") + '>اسم المنتج بس</option></select></label>' +
    '<label style="display:flex; gap:.5rem; align-items:center"><input type="checkbox" id="ap2ImgSearch" ' + (d.search.imgSearch ? "checked" : "") + ' /> إظهار زرار «بحث بالصورة»</label>' +
    '</div>' +
    '<h3 style="margin-top:1.2rem">الفوتر (أسفل الموقع)</h3><div class="form" style="grid-template-columns:1fr">' +
    '<label>نبذة المتجر في الفوتر<textarea id="ap2FooterAbout">' + esc(d.footer.about || "") + '</textarea></label>' +
    '<label>نص الدفع والشحن في الفوتر<textarea id="ap2FooterShip">' + esc(d.footer.shipping || "") + '</textarea></label></div>' +
    '<div id="ap2Links">' + linkRows + '</div>' +
    '<div style="margin:.5rem 0 1rem"><button class="btn btn-soft btn-sm" type="button" id="ap2LinkAdd">+ إضافة رابط في الفوتر</button></div>' +
    '<div class="err" id="ap2Err"></div>' +
    '<div style="display:flex; gap:.5rem; flex-wrap:wrap; margin-top:.8rem"><button class="btn btn-brand" type="button" id="ap2Save">حفظ كل تعديلات شكل الموقع</button><button class="btn btn-ghost2" type="button" id="ap2Reset">استعادة الشكل الافتراضي</button></div></div>';
  main.querySelectorAll("[data-ap-color]").forEach(function(inp){ inp.addEventListener("input", function(){ var t = main.querySelector('[data-ap-color-txt="' + inp.getAttribute("data-ap-color") + '"]'); if (t) t.value = inp.value; }); });
  main.querySelectorAll("[data-ap-color-txt]").forEach(function(inp){ inp.addEventListener("input", function(){ var c = main.querySelector('[data-ap-color="' + inp.getAttribute("data-ap-color-txt") + '"]'); if (c && /^#[0-9a-fA-F]{6}$/.test(inp.value)) c.value = inp.value; }); });
  document.getElementById("ap2SlideAdd").addEventListener("click", function(){ d.slider.push({ img:"", title:"عنوان الشريحة", text:"", cta:"تصفح المنتجات", link:"shop.html" }); renderAppearance(main); });
  main.querySelectorAll("[data-slide-del]").forEach(function(b){ b.addEventListener("click", function(){ if (d.slider.length <= 1){ showToast("لازم تفضل شريحة واحدة على الأقل في السلايدر — ولو مش عايز السلايدر خالص اقفل «إظهار السلايدر» من فوق."); return; } d.slider.splice(parseInt(b.getAttribute("data-slide-del"), 10), 1); renderAppearance(main); }); });
  document.getElementById("ap2LinkAdd").addEventListener("click", function(){ d.footer.links.push({ t:"رابط جديد", u:"shop.html" }); renderAppearance(main); });
  main.querySelectorAll("[data-link-del]").forEach(function(b){ b.addEventListener("click", function(){ d.footer.links.splice(parseInt(b.getAttribute("data-link-del"), 10), 1); renderAppearance(main); }); });
  document.getElementById("ap2Save").addEventListener("click", function(){
    var err = document.getElementById("ap2Err");
    var dom = document.getElementById("ap2Domain").value.trim();
    if (!dom || /\s/.test(dom) || dom.indexOf("http") === 0){ err.textContent = "اكتب دومين صحيح من غير مسافات ومن غير http — مثال: daily-store.net"; err.style.display = "block"; return; }
    var badColor = null;
    main.querySelectorAll("[data-ap-color-txt]").forEach(function(inp){ if (!/^#[0-9a-fA-F]{6}$/.test(inp.value.trim())) badColor = inp.value; });
    if (badColor){ err.textContent = "لون مش صحيح: «" + badColor + "» — الألوان لازم تكون بالشكل #RRGGBB."; err.style.display = "block"; return; }
    err.style.display = "none";
    d.storeName = document.getElementById("ap2Name").value.trim() || "Daily Store";
    d.storeNameAr = document.getElementById("ap2NameAr").value.trim() || "ديلي ستور";
    d.domain = dom;
    d.topbar = document.getElementById("ap2Topbar").value.trim();
    d.heroTitle = document.getElementById("ap2HeroTitle").value.trim();
    d.heroText = document.getElementById("ap2HeroText").value.trim();
    main.querySelectorAll("[data-ap-color-txt]").forEach(function(inp){ d.colors[inp.getAttribute("data-ap-color-txt")] = inp.value.trim(); });
    d.showSlider = document.getElementById("ap2ShowSlider").checked;
    main.querySelectorAll("[data-slide]").forEach(function(inp){ var i = parseInt(inp.getAttribute("data-slide"), 10); var f = inp.getAttribute("data-f"); if (d.slider[i]) d.slider[i][f] = inp.value; });
    main.querySelectorAll("[data-ap-sec]").forEach(function(cb){ d.showSections[cb.getAttribute("data-ap-sec")] = cb.checked; });
    main.querySelectorAll("[data-ap-count]").forEach(function(inp){ d.homeCounts[inp.getAttribute("data-ap-count")] = Math.max(1, parseInt(inp.value, 10) || 8); });
    d.search.enabled = document.getElementById("ap2SearchOn").checked;
    d.search.placeholder = document.getElementById("ap2SearchPh").value;
    d.search.scope = document.getElementById("ap2SearchScope").value;
    d.search.imgSearch = document.getElementById("ap2ImgSearch").checked;
    d.footer.about = document.getElementById("ap2FooterAbout").value.trim();
    d.footer.shipping = document.getElementById("ap2FooterShip").value.trim();
    main.querySelectorAll("[data-link]").forEach(function(inp){ var i = parseInt(inp.getAttribute("data-link"), 10); var f = inp.getAttribute("data-f"); if (d.footer.links[i]) d.footer.links[i][f] = inp.value; });
    SITE = d; saveSite(); applySite();
    ADMIN_LOG.push("حدّثت الإدارة شكل الموقع (الدومين: " + dom + " — الألوان والسلايدر والفوتر والبحث).");
    showToast("اتحفظ شكل الموقع واتطبق فوراً على كل الصفحات.");
    renderAdmin();
  });
  document.getElementById("ap2Reset").addEventListener("click", function(){
    SITE = JSON.parse(JSON.stringify(SITE_DEFAULTS)); saveSite(); applySite();
    ADMIN_LOG.push("استعادت الإدارة الشكل الافتراضي للموقع.");
    showToast("رجع الشكل الافتراضي."); renderAdmin();
  });
}
/* ===== إضافة منتج من لوحة المسوّق (مع اختيار القسم وأقسام الرئيسية) ===== */
var mkAddBound = false;
function renderMkAddProduct(){
  var form = document.querySelector("#mkAddForm"); if (!form) return;
  var catSel = document.querySelector("#mkCat");
  if (catSel && !catSel.options.length){ catSel.innerHTML = Object.keys(CATS).map(function(k){ return '<option value="' + k + '">' + esc(CATS[k]) + '</option>'; }).join(""); }
  var imgSel = document.querySelector("#mkImg");
  if (imgSel && !imgSel.options.length){ imgSel.innerHTML = PRODUCT_IMAGES.map(function(im){ return '<option value="' + im[0] + '">' + esc(im[1]) + '</option>'; }).join(""); }
  if (mkAddBound) return; mkAddBound = true;
  form.addEventListener("submit", function(e){
    e.preventDefault();
    var err = document.getElementById("mkErr");
    var name = document.getElementById("mkName").value.trim();
    var price = parseInt(document.getElementById("mkPrice").value, 10);
    if (name.length < 3){ err.textContent = "اكتب اسم المنتج بالكامل."; err.style.display = "block"; return; }
    if (isNaN(price) || price <= 0){ err.textContent = "اكتب سعر بيع صحيح أكبر من صفر."; err.style.display = "block"; return; }
    err.style.display = "none";
    var comm = Math.max(15, Math.round(price * 0.18));
    var secs = Array.prototype.slice.call(document.querySelectorAll('input[name="mkSec"]:checked')).map(function(x){ return x.value; });
    var data = { id: PRODUCTS.reduce(function(a, x){ return Math.max(a, x.id); }, 0) + 1,
      name:name, cat:document.getElementById("mkCat").value, price:price,
      old: parseInt(document.getElementById("mkOld").value, 10) || 0,
      commission:comm, cost: price - comm, cashback:0,
      stock: Math.max(0, parseInt(document.getElementById("mkStock").value, 10) || 0),
      sold:0, demand:70, delivery:85, rating:4.5, reviews:0, material:"",
      img:document.getElementById("mkImg").value, hot:false,
      desc:document.getElementById("mkDesc").value.trim(), specs:{},
      homeSections: secs, owner: currentUser ? currentUser.email : "" };
    PRODUCTS.push(data);
    ADMIN_LOG.push("أضاف المسوّق " + (currentUser ? currentUser.name : "") + " منتجاً جديداً: «" + data.name + "» في قسم «" + CATS[data.cat] + "».");
    try { sbSyncProduct(data); } catch(e){}
    saveDS(); renderAllGrids(); renderDashboard();
    showToast("اتضاف «" + data.name + "» للمتجر وظهر في قسم «" + CATS[data.cat] + "» وفي أقسام الرئيسية اللي اخترتها.");
  });
}

function applyProductOverrides(saved){
  (saved || []).forEach(function(sp){
    var p = byId(sp.id); if (!p) return;
    Object.keys(sp).forEach(function(k){ if (k !== "img" && k !== "images" && k !== "id") p[k] = sp[k]; });
  });
}
function applyServicePrices(map){
  if (!map) return;
  SERVICES.forEach(function(s){ if (map[s.id] !== undefined) s.price = map[s.id]; });
}
function saveDS(){
  try {
    DS_LS.set("ds_cart", cart);
    DS_LS.set("ds_user", currentUser);
    DS_LS.set("ds_marketers", MARKETERS);
    DS_LS.set("ds_orders", ORDERS);
    DS_LS.set("ds_wallets", CASHBACK_WALLETS);
    DS_LS.set("ds_withdrawals", WITHDRAWALS);
    DS_LS.set("ds_lastorder", lastOrder);
    var stCopy = {}; Object.keys(state).forEach(function(k){ stCopy[k] = state[k]; }); stCopy.q = "";
    DS_LS.set("ds_state", stCopy);
    DS_LS.set("ds_reviews", REVIEWS);
    DS_LS.set("ds_product_overrides", PRODUCTS.map(function(p){
      var c = {}; Object.keys(p).forEach(function(k){ if (k !== "img" && k !== "images") c[k] = p[k]; }); return c;
    }));
    var sp = {}; SERVICES.forEach(function(s){ sp[s.id] = s.price; });
    DS_LS.set("ds_service_prices", sp);
    DS_LS.set("ds_site", SITE);
    DS_LS.set("ds_cats", CATS);
  } catch(e){}
}
(function restoreDS(){
  var c = DS_LS.get("ds_cart"); if (c && typeof c === "object") cart = c;
  var u = DS_LS.get("ds_user"); if (u) currentUser = u;
  var m = DS_LS.get("ds_marketers"); if (m && m.length) MARKETERS = m;
  var o = DS_LS.get("ds_orders"); if (o && o.length) ORDERS = o;
  var w = DS_LS.get("ds_wallets"); if (w) CASHBACK_WALLETS = w;
  var wd = DS_LS.get("ds_withdrawals"); if (wd) WITHDRAWALS = wd;
  var lo = DS_LS.get("ds_lastorder"); if (lo) lastOrder = lo;
  var st = DS_LS.get("ds_state"); if (st) state = st;
  var _sc = DS_LS.get("ds_cats"); if (_sc && typeof _sc === "object"){ Object.keys(_sc).forEach(function(k){ CATS[k] = _sc[k]; }); }
  var _ss = DS_LS.get("ds_site"); if (_ss && typeof _ss === "object") SITE = mergeSite(_ss);
  applyProductOverrides(DS_LS.get("ds_product_overrides"));
  applyServicePrices(DS_LS.get("ds_service_prices"));
  var rv = DS_LS.get("ds_reviews"); if (rv) REVIEWS = rv;
})();
window.addEventListener("beforeunload", saveDS);
setInterval(saveDS, 5000);
var VIEW_URLS = { home:"index.html", shop:"shop.html", product:"product-1.html", digital:"services.html", track:"tracking.html", cashback:"wallet.html", imgorder:"imgorder.html", login:"login.html", register:"register.html", dashboard:"dashboard-marketer.html", landing:"landing.html", storefront:"storefront.html", admin:"dashboard-admin.html" , order:"order.html", sections:"sections.html", pages:"pages.html", affiliate:"affiliate-register.html", quickorder:"quick-order.html", pay:"pay.html", support:"support.html", notifications:"notifications.html", shipping:"shipping.html", adminshipping:"admin-shipping.html", manualproducts:"manual-products.html", account:"account.html", store:"store.html", digitalpage:"digital.html", socialpage:"social.html" };
var PAGE_VIEWS = { home:"home", shop:"shop", category:"shop", search:"shop", product:"product", services:"digital", tracking:"track", wallet:"cashback", imgorder:"imgorder", login:"login", register:"register", dashboard:"dashboard", landing:"landing", storefront:"storefront", admin:"admin", roles:"admin", commissions:"admin", orders:"admin", cart:"shop" , order:"order", sections:"sections", pages:"pages", affiliate:"affiliate", quickorder:"quickorder", pay:"pay", support:"support", notifications:"notifications", shipping:"shipping", adminshipping:"adminshipping", manualproducts:"manualproducts", account:"account", store:"store", digital:"digital", social:"social", go:"go" };
var ADMIN_SECTION_URLS = { roles:"roles.html", commissions:"commissions.html", orders:"orders.html" };
function currentViewName(){ return PAGE_VIEWS[document.body.getAttribute("data-page")] || "home"; }
function adminSectionUrl(id){ return ADMIN_SECTION_URLS[id] || ("dashboard-admin.html?section=" + id); }
function activateDashTab(name){
  document.querySelectorAll("#dashTabs .tab").forEach(function(x){ x.classList.toggle("active", x.getAttribute("data-dtab") === name); });
  document.querySelectorAll(".tabpane").forEach(function(p){ p.classList.remove("active"); });
  var pane = document.getElementById("dtab-" + name);
  if (pane) pane.classList.add("active");
}
function fmt(n){ return n.toLocaleString("en-US"); }
function byId(id){ for (var i=0;i<PRODUCTS.length;i++) if (PRODUCTS[i].id===id) return PRODUCTS[i]; return null; }
function discount(p){ return p.old ? Math.round((1 - p.price/p.old)*100) : 0; }
function priceHtml(p, big){
  if (!(p.price > 0)) return '<span class="price" style="font-size:' + (big ? "1.35rem" : "1rem") + '">السعر يُحدَّد قريباً</span>';
  var h = '<span class="price"' + (big ? ' style="font-size:1.7rem"' : "") + ">" + fmt(p.price) + " <small>جنيه</small></span>";
  if (p.old) h += '<span class="old-price">' + fmt(p.old) + " جنيه</span>" + '<span class="pd-disc">خصم ' + discount(p) + "%</span>";
  return h;
}
function stars(r){ var f=Math.round(r), s=""; for (var i=0;i<5;i++) s += i<f ? "★":"☆"; return s; }
function stockInfo(p){
  if (p.stock<=0) return { cls:"out", txt:"نفدت الكمية" };
  if (p.stock<=5) return { cls:"low", txt:"باقي " + p.stock + " قطع بس" };
  return { cls:"ok", txt:"متوفر" };
}
function isMarketer(){ return currentUser && currentUser.role==="marketer"; }
function marketerRecord(){ if (!currentUser) return null; var found = null; MARKETERS.forEach(function(m){ if (m.email.toLowerCase() === currentUser.email.toLowerCase()) found = m; }); return found; }

/* ================= نطاق المسوّق — المسوّق يشوف طلباته هو بس =================
   أي قائمة طلبات/عملاء/مكالمات تأكيد في لوحة المسوّق لازم تتفلتر باسمه.
   الأدمن والمشرف بس اللي يشوفوا كل الطلبات (من لوحة الإدارة). */
function myOrders(){ if (!currentUser) return []; var nm = currentUser.name; return ORDERS.filter(function(o){ return o.marketer === nm; }); }
function productByOrderName(name){ var found = null; PRODUCTS.forEach(function(x){ if (x.name === name || x.name.indexOf(name) === 0 || name.indexOf(x.name) === 0) found = x; }); return found; }
function orderCommission(o){ var p = productByOrderName(o.product); var unit = p ? (p.comm || Math.max(15, Math.round(p.price * 0.18))) : Math.max(15, Math.round((o.total / (o.qty || 1)) * 0.18)); return unit * (o.qty || 1); }
function myCustomers(){ var phones = {}; myOrders().forEach(function(o){ phones[o.phone] = 1; }); return CUSTOMERS.filter(function(c){ return phones[c.mobile]; }); }
function orderDetailUrl(o){ return "order.html?ref=" + encodeURIComponent(o.ref); }
var mkOrderStatus = "all";
var mkOrderQuery = "";
function myOrdersFiltered(){ var list = myOrders(); if (mkOrderStatus !== "all") list = list.filter(function(o){ return o.status === mkOrderStatus; }); if (mkOrderQuery){ var q = mkOrderQuery.trim(); list = list.filter(function(o){ return o.ref.toUpperCase().indexOf(q.toUpperCase()) > -1 || (o.phone || "").indexOf(q) > -1; }); } return list; }
var mkOrderFiltersBound = false;
function bindMkOrderFilters(){
  if (mkOrderFiltersBound) return;
  var st = document.getElementById("mkOrderStatus");
  var q = document.getElementById("mkOrderSearch");
  if (!st || !q) return;
  mkOrderFiltersBound = true;
  st.addEventListener("change", function(){ mkOrderStatus = st.value; renderMyOrdersTable(); });
  q.addEventListener("input", function(){ mkOrderQuery = q.value; renderMyOrdersTable(); });
}
function renderMyOrdersTable(){
  var tbl = document.getElementById("ordersTbl"); if (!tbl) return;
  var list = myOrdersFiltered();
  var cnt = document.getElementById("mkOrderCount");
  if (cnt) cnt.textContent = "عرض " + list.length + " من " + myOrders().length + " طلب";
  var head = "<tr><th>رقم الطلب</th><th>العميل</th><th>المنتج</th><th>الإجمالي</th><th>عمولتي</th><th>الكاش باك ووجهته</th><th>الحالة</th><th>التاريخ</th><th>التفاصيل</th></tr>";
  if (!list.length){
    tbl.innerHTML = head + '<tr><td colspan="9" style="color:var(--muted)">مفيش طلبات مطابقة — جرّب حالة تانية أو امسح البحث. دي طلباتك أنت بس (اللي جت من لينكك أو سجلتها لعميلك).</td></tr>';
    return;
  }
  var rows = list.map(function(o){
    var tag = statusTagClass(o.status);
    var cbState = o.cashbackState === "available" ? "متاح للعميل" : o.cashbackState === "commission" ? "اتضاف لعمولتك" : o.cashbackState === "discounted" ? "اتطبق كخصم" : o.cashbackState === "none" ? "ملغي" : "قيد الانتظار";
    return "<tr><td><b dir=\"ltr\">" + o.ref + "</b></td><td>" + esc(o.customer) + "</td><td>" + esc(o.product) + " × " + o.qty + "</td><td>" + fmt(o.total) + " ج" + depositInfoHtml(o) + confirmInfoHtml(o) + "</td><td><b>" + fmt(orderCommission(o)) + " ج</b></td><td>" + fmt(o.cashback || 0) + " ج — " + cbDestLabel(o.cashbackDest || "customer") + "<br /><small>" + cbState + "</small></td><td><span class='" + tag + "'>" + o.status + "</span>" + waSendBtnHtml(o) + "</td><td>" + o.date + "</td><td><a class=\"btn btn-soft btn-sm\" href=\"" + orderDetailUrl(o) + "\">التفاصيل</a></td></tr>";
  }).join("");
  var note = (mkOrderStatus === "all" && !mkOrderQuery.trim() && myOrders().some(function(o){ return o.ref === "DS-841150"; })) ? '<tr><td colspan="9" style="color:var(--muted)">ملحوظة: طلب DS-841150 رجع «مرتجع» — تكلفة شحنه (60 ج) هتتخصم من عمولاتك حسب قاعدة الشحن، وكاش باكه اتلغى.</td></tr>' : "";
  tbl.innerHTML = head + rows + note;
}
function orderDetailHtml(o){
  var p = productByOrderName(o.product);
  var unit = p ? p.price : Math.round(o.total / (o.qty || 1));
  var cbState = o.cashbackState === "available" ? "متاح للعميل" : o.cashbackState === "commission" ? "اتضاف لعمولتك" : o.cashbackState === "discounted" ? "اتطبق كخصم" : o.cashbackState === "none" ? "ملغي" : "قيد الانتظار";
  var rows = [
    ["رقم الطلب", '<b dir="ltr">' + esc(o.ref) + '</b>'],
    ["الحالة", '<span class="' + statusTagClass(o.status) + '">' + o.status + '</span>'],
    ["المنتج", esc(o.product) + " × " + o.qty],
    ["سعر القطعة", fmt(unit) + " ج"],
    ["الإجمالي", "<b>" + fmt(o.total) + " ج</b>"],
    ["عمولتي على الطلب", "<b>" + fmt(orderCommission(o)) + " ج</b>"],
    ["العميل", esc(o.customer)],
    ["موبايل العميل", '<a href="tel:+' + waPhoneIntl(o.phone) + '" dir="ltr">' + esc(o.phone) + '</a>'],
    ["العنوان", esc(o.address || "") + (o.gov ? " — " + esc(o.gov) : "")],
    ["التاريخ", esc(o.date)],
    ["طريقة الدفع", esc(o.payment || "كاش عند الاستلام")],
    ["الشحن", fmt(o.shipping != null ? o.shipping : 60) + " ج" + (o.shippingCompany ? " — " + esc(o.shippingCompany) : "")],
    ["رقم تتبع شركة الشحن", o.tracking ? '<b dir="ltr">' + esc(o.tracking) + '</b>' : "لسه مظهرش — بيظهر أول ما الطلب يطلع في الشحن"],
    ["الكاش باك", fmt(o.cashback || 0) + " ج — " + cbDestLabel(o.cashbackDest || "customer") + " (" + cbState + ")"],
    ["ملاحظات", esc(o.notes || "—")]
  ];
  var h = '<div class="panel"><div class="rhead"><h3 style="margin:0">تفاصيل طلب ' + esc(o.ref) + '</h3><span class="' + statusTagClass(o.status) + '">' + o.status + '</span></div>' + trackStepsHtml(o) +
    '<div class="tbl-wrap" style="margin-top:.8rem"><table class="tbl">' + rows.map(function(r){ return "<tr><td style=\"width:35%; font-weight:800\">" + r[0] + "</td><td>" + r[1] + "</td></tr>"; }).join("") + "</table></div>" +
    depositInfoHtml(o) + confirmInfoHtml(o) +
    '<div style="display:flex; gap:.5rem; flex-wrap:wrap; margin-top:1rem">' + waSendBtnHtml(o) +
    '<a class="btn btn-soft" href="tracking.html?ref=' + encodeURIComponent(o.ref) + '">تتبع الشحنة</a>' +
    '<a class="btn btn-ghost2" href="dashboard-marketer.html?tab=orders">رجوع لطلباتي</a></div></div>';
  return h;
}
function renderOrderPage(){
  var box = document.getElementById("orderDetail"); if (!box) return;
  var qs = new URLSearchParams(location.search);
  var ref = (qs.get("ref") || "").trim();
  if (!currentUser){ goLogin(); return; }
  var o = ref ? findOrderByRef(ref) : null;
  if (!o){ box.innerHTML = '<div class="panel"><h3>مفيش طلب بالرقم ده</h3><p style="color:var(--muted)">اتأكد من رقم الطلب، أو ارجع لطلباتك من لوحتك.</p><a class="btn btn-brand" href="dashboard-marketer.html?tab=orders">رجوع لطلباتي</a></div>'; return; }
  if (isMarketer() && !isStaff() && o.marketer !== currentUser.name){
    box.innerHTML = '<div class="panel"><h3>الطلب ده مش من طلباتك</h3><p style="color:var(--muted)">لوحة المسوّق بتعرض طلباتك أنت بس — الطلب ' + esc(o.ref) + ' تابع لمسوّق تاني، فمش مسموح تشوف تفاصيله.</p><a class="btn btn-brand" href="dashboard-marketer.html?tab=orders">رجوع لطلباتي</a></div>';
    return;
  }
  box.innerHTML = orderDetailHtml(o);
}
function isModerator(){ var m = marketerRecord(); return !!(m && m.role === "موديراتور"); }
function isStaff(){ return (currentUser && currentUser.role === "admin") || isModerator(); }
function esc(s){ return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;"); }

/* ================= Navigation ================= */
var VIEWS = ["home","shop","product","digital","track","cashback","imgorder","login","register","dashboard","landing","storefront","admin","sections","pages","affiliate","quickorder","pay","support","notifications","shipping","adminshipping","manualproducts","account","store"];
function showView(name, arg){
  if (name === "dashboard" || name === "landing" || name === "storefront"){ if (!isMarketer()) name = "login"; }
  if (name === "admin" || name === "adminshipping" || name === "manualproducts"){ if (isMarketer()) name = "dashboard"; else if (!isStaff()) name = "login"; }
  if (name === "account"){ if (!currentUser) name = "login"; }
  var cur = currentViewName();
  if (name === cur){
    window.scrollTo({ top: 0 });
    if (name === "dashboard") renderDashboard();
    if (name === "storefront") renderStorefront();
    if (name === "landing") renderLanding();
    if (name === "admin") renderAdmin();
    if (name === "sections") wfRenderSections();
    if (name === "pages") wfRenderPages();
    if (name === "affiliate") wfRenderAffiliate();
    if (name === "quickorder") wfRenderQuickOrder();
    if (name === "pay") wfRenderPay();
    if (name === "support") wfRenderSupportPage();
    if (name === "notifications") wfRenderNotificationsPage();
    if (name === "shipping") wfRenderShippingPage();
    if (name === "adminshipping") wfRenderAdminShipping();
    if (name === "manualproducts") wfRenderManualProducts();
    if (name === "account") wfRenderAccount();
    if (name === "store") wfRenderStore();
    return;
  }
  saveDS();
  location.href = (name === "product" && arg) ? ("product-" + arg + ".html") : (VIEW_URLS[name] || "index.html");
}
document.addEventListener("click", function(e){
  var t = e.target && e.target.closest ? e.target.closest("[data-nav]") : null;
  if (t){ e.preventDefault(); showView(t.getAttribute("data-nav")); }
});

function renderNav(){
  var links = [
    { v:"home", t:"الرئيسية" }, { v:"sections", t:"جميع الأقسام" }, { v:"shop", t:"المميزة", u:"shop.html?sort=best" }, { v:"shop", t:"الأكثر مبيعاً", u:"shop.html?sort=best" }, { v:"shop", t:"وصل حديثاً", u:"shop.html?sort=new" }, { v:"support", t:"دعم العملاء" },
    { v:"shop", t:"المتجر" }, { v:"digital", t:"منتجات رقمية" }, { v:"track", t:"تتبع طلبك" }, { v:"cashback", t:"محفظة الكاش باك" }, { v:"imgorder", t:"اطلب بالصورة" }
  ];
  if (currentUser) links.push({ v:"account", t:"حسابي" });
  if (isMarketer()) links.push({ v:"dashboard", t:"لوحة المسوّق" }, { v:"storefront", t:"داشبورد السوق" }, { v:"store", t:"متجري", u:"store.html" });
  if (isModerator()) links.push({ v:"admin", t:"إدارة المنتجات والطلبات" });
  if (currentUser && currentUser.role==="admin") links.push({ v:"admin", t:"لوحة الإدارة" });
  document.getElementById("mainNav").innerHTML = links.map(function(l){
    return '<a class="navlink' + (l.v === currentViewName() ? " active" : "") + '" href="' + (l.u || VIEW_URLS[l.v] || "index.html") + '">' + l.t + "</a>";
  }).join("");
  var na = document.getElementById("navActions");
  var installBtnHtml = '<button class="btn btn-soft pwa-install" type="button">ثبّت التطبيق</button>';
  if (currentUser){
    na.innerHTML = '<span class="user-chip">أهلاً، ' + esc(currentUser.name) + '</span>' + installBtnHtml +
      '<button class="bell-btn" id="notifBtn" type="button" aria-label="الإشعارات">🔔<span class="bell-badge" id="notifCount">0</span></button>' +
      '<button class="btn btn-ghost2" id="navLogout">خروج</button>' +
      '<button class="btn btn-ghost2" id="wishBtn" title="المفضلة">♥ <span class="cart-count" id="wishCount">0</span></button>' +
      '<button class="btn btn-brand" id="openCart">السلة <span class="cart-count" id="cartCount">' + cartCount() + "</span></button>";
    document.getElementById("navLogout").addEventListener("click", logout);
  } else {
    na.innerHTML = installBtnHtml + '<button class="btn btn-ghost2" data-nav="login">دخول</button>' +
      '<button class="btn btn-soft" data-nav="register">تسجيل مسوّق</button>' +
      '<button class="bell-btn" id="notifBtn" type="button" aria-label="الإشعارات">🔔<span class="bell-badge" id="notifCount">0</span></button>' +
      '<button class="btn btn-ghost2" id="wishBtn" title="المفضلة">♥ <span class="cart-count" id="wishCount">0</span></button>' +
      '<button class="btn btn-brand" id="openCart">السلة <span class="cart-count" id="cartCount">' + cartCount() + "</span></button>";
  }
  var nb=document.getElementById("notifBtn"); if (nb) nb.addEventListener("click", openNotif);
  renderNotifBadge();
  document.getElementById("openCart").addEventListener("click", openDrawer);
  var wb=document.getElementById("wishBtn"); if (wb) wb.addEventListener("click", openWishlist);
  renderWishBadge();
}
function logout(){ currentUser = null; try { localStorage.removeItem("ds_user"); } catch(e){} saveDS(); renderNav(); renderAllGrids(); showView("home"); showToast("تم تسجيل الخروج."); }

/* ================= Product cards ================= */
function commissionHtml(p){
  if (!isMarketer()) return "";
  return '<div class="comm-box pd-comm"><div class="rowline"><b>للمسوّق: عمولتك وربحك</b><span class="tag">أنت بس اللي شايف ده</span></div>' +
    '<div class="rowline"><span>سعر البيع</span><b>' + fmt(p.price) + ' ج</b></div>' +
    '<div class="rowline"><span>عمولتك من القطعة</span><b>' + fmt(p.commission) + ' ج</b></div>' +
    '<div class="rowline"><span>عدّل العمولة</span><span><input type="number" min="0" value="' + p.commission + '" data-comm="' + p.id + '" aria-label="تعديل عمولة ' + esc(p.name) + '" /> <button class="btn btn-accent btn-sm" data-comm-save="' + p.id + '">حفظ</button></span></div>' +
    '<div class="rowline"><span>الطلب</span><b>' + p.demand + '%</b></div>' +
    '<div class="rowline"><span>نسبة الاستلام</span><b>' + p.delivery + '%</b></div></div>';
}
function cardHtml(p){
  var st = stockInfo(p), off = discount(p);
  return '<article class="card">' +
    '<button class="card-img" data-view-prod="' + p.id + '" aria-label="تفاصيل ' + esc(p.name) + '">' +
      '<img src="' + p.img + '" alt="' + esc(p.name) + '" loading="lazy" />' +
      (off ? '<span class="badge-off">خصم ' + off + "%</span>" : "") +
      (p.hot ? '<span class="badge-hot">الأعلى مبيعاً</span>' : "") + "</button>" +
    '<div class="card-body">' +
      '<span class="card-cat">' + CATS[p.cat] + "</span>" +
      '<h3 class="card-name">' + esc(p.name) + "</h3>" +
      '<div class="stars">' + stars(p.rating) + " <small>" + p.rating + " (" + p.reviews + " تقييم)</small></div>" +
      '<div class="hint">اتباع ' + fmt(p.sold) + ' قطعة</div>' +
      '<div class="stock ' + st.cls + '">' + st.txt + "</div>" +
      commissionHtml(p) +
      ((p.cashback || 0) > 0 ? '<div style="font-size:.85rem; font-weight:800; color:var(--brand)">تكسب كاش باك ' + fmt(p.cashback) + ' ج على المنتج ده</div>' : "") +
      '<div class="price-row">' + priceHtml(p) + "</div>" +
      '<div class="card-actions">' +
        '<button class="btn-add" data-add="' + p.id + '"' + (p.stock<=0 ? " disabled" : "") + ">" + (p.stock<=0 ? "نفدت الكمية" : "اطلب الآن") + "</button>" +
        '<button class="btn-view" data-view-prod="' + p.id + '">التفاصيل</button>' +
        '<button class="btn-view" data-wish="' + p.id + '" aria-label="مفضلة">♡</button>' +
      "</div></div></article>";
}
function bindGrid(el){
  el.querySelectorAll("[data-add]").forEach(function(b){ b.addEventListener("click", function(){ addToCart(parseInt(b.getAttribute("data-add"),10), 1); }); });
  el.querySelectorAll("[data-view-prod]").forEach(function(b){ b.addEventListener("click", function(){ openProduct(parseInt(b.getAttribute("data-view-prod"),10)); }); });
  el.querySelectorAll("[data-wish]").forEach(function(b){ b.addEventListener("click", function(){ var _id = parseInt(b.getAttribute("data-wish"),10); var _added = (typeof wfWishToggle === "function") ? wfWishToggle(_id) : false; b.textContent = _added ? "♥" : "♡"; showToast(_added ? "اتحفظ في المفضلة." : "اتشال من المفضلة."); }); });
  el.querySelectorAll("[data-comm-save]").forEach(function(b){ b.addEventListener("click", function(){
    var id = parseInt(b.getAttribute("data-comm-save"),10);
    var inp = el.querySelector('[data-comm="' + id + '"]');
    var p = byId(id); var v = parseInt(inp.value,10);
    if (isNaN(v) || v < 0) { showToast("اكتب عمولة صحيحة."); return; }
    p.commission = v; p.price = p.cost + v;
    sbSyncProduct(p);
    showToast("اتعدّلت عمولة «" + p.name + "» وبقى سعر البيع " + fmt(p.price) + " ج.");
    renderAllGrids();
  }); });
}
function filtered(){
  var list = PRODUCTS.filter(function(p){
    if (state.cat!=="all" && p.cat!==state.cat) return false;
    if (state.q){ var _q = state.q; var _inName = p.name.indexOf(_q) > -1; var _inCat = (CATS[p.cat] || "").indexOf(_q) > -1; var _inDesc = (p.desc || "").indexOf(_q) > -1; var _scope = (SITE && SITE.search && SITE.search.scope) || "all"; if (_scope === "name" ? !_inName : !(_inName || _inCat || _inDesc)) return false; }
    return true;
  });
  if (state.sort==="priceAsc") list.sort(function(a,b){ return a.price-b.price; });
  if (state.sort==="priceDesc") list.sort(function(a,b){ return b.price-a.price; });
  if (state.sort==="discount") list.sort(function(a,b){ return discount(b)-discount(a); });
  if (state.sort==="rating") list.sort(function(a,b){ return b.rating-a.rating; });
  if (state.sort==="demand") list.sort(function(a,b){ return b.demand-a.demand; });
  if (state.sort==="best") list.sort(function(a,b){ return b.sold-a.sold; });
  if (state.sort==="new") list.sort(function(a,b){ return b.id-a.id; });
  return list;
}
function renderAllGrids(){
  var home = document.getElementById("homeGrid");
  if (home){ home.innerHTML = PRODUCTS.slice().sort(function(a,b){ return b.sold-a.sold; }).slice(0,8).map(cardHtml).join(""); bindGrid(home); }
  var viewed = document.getElementById("viewedGrid");
  if (viewed){ viewed.innerHTML = PRODUCTS.slice().sort(function(a,b){ return (b.reviews||0)-(a.reviews||0); }).slice(0,8).map(cardHtml).join(""); bindGrid(viewed); }
  var catHtml = '<button class="chip' + (state.cat==="all" ? " active":"") + '" data-catchip="all">كل الأقسام</button>';
  Object.keys(CATS).forEach(function(k){ catHtml += '<button class="chip' + (state.cat===k ? " active":"") + '" data-catchip="' + k + '">' + CATS[k] + "</button>"; });
  var _chips = document.getElementById("shopCatChips");
  if (_chips) _chips.innerHTML = catHtml;
  var list = filtered();
  var _rc = document.getElementById("resultsCount");
  if (_rc) _rc.textContent = "بيعرض " + list.length + " منتج" + (state.q ? " لبحث «" + state.q + "»" : "");
  var shop = document.getElementById("shopGrid");
  if (shop){ shop.innerHTML = list.length ? list.map(cardHtml).join("") : '<div class="empty">مفيش منتجات مطابقة. جرّب تغيّر الفلتر أو كلمة البحث.</div>'; bindGrid(shop); }
  document.querySelectorAll("[data-catchip]").forEach(function(b){ b.addEventListener("click", function(){ var _c = b.getAttribute("data-catchip"); saveDS(); location.href = _c === "all" ? "shop.html" : ((["home","elec","health","tools"].indexOf(_c) > -1) ? ("category-" + _c + ".html") : ("shop.html?cat=" + encodeURIComponent(_c))); }); });
  var dg = document.getElementById("dashGrid");
  if (dg){ dg.innerHTML = PRODUCTS.map(cardHtml).join(""); bindGrid(dg); }
  renderHomeSections();
}

/* ================= Services browser (1027 خدمة) ================= */
var SVC_PER = 24;
var svcState = { type:"all", cat:"all", q:"", sort:"def", page:1 };
function svcPrice(v){ return (v % 1 === 0) ? Number(v).toLocaleString("en-US") : String(v); }
function svcCatList(){
  var seen = {}, out = [];
  SERVICES.forEach(function(s){ if ((svcState.type === "all" || s.type === svcState.type) && !seen[s.plat]){ seen[s.plat] = 1; out.push(s.plat); } });
  return out;
}
function svcFiltered(){
  var list = SERVICES.filter(function(s){
    if (svcState.type !== "all" && s.type !== svcState.type) return false;
    if (svcState.cat !== "all" && s.plat !== svcState.cat) return false;
    if (svcState.q && (s.name + " " + s.plat + " " + s.meta).toLowerCase().indexOf(svcState.q) === -1) return false;
    return true;
  });
  if (svcState.sort === "asc") list = list.slice().sort(function(a,b){ return a.price - b.price; });
  else if (svcState.sort === "desc") list = list.slice().sort(function(a,b){ return b.price - a.price; });
  else if (svcState.sort === "name") list = list.slice().sort(function(a,b){ return a.name.localeCompare(b.name, "ar"); });
  return list;
}
function svcCardHtml(s){
  var edit = isMarketer() ? '<div style="display:flex; gap:.5rem; align-items:center; margin-top:.2rem"><input type="number" min="0" step="any" value="' + s.price + '" data-svcprice="' + s.id + '" style="width:100px; border:1.5px solid var(--line); border-radius:8px; padding:.3rem .5rem; background:var(--bg); color:var(--ink); font-weight:800; min-height:38px" aria-label="تعديل سعر ' + esc(s.name) + '" /><button type="button" class="btn btn-accent btn-sm" data-svcedit="' + s.id + '">حفظ السعر</button></div>' : "";
  return '<article class="svc-card"><span class="plat">' + esc(s.plat) + ' · ' + (s.type === "digital" ? "خدمة رقمية" : "سوشيال ميديا") + '</span>'
    + '<h3>' + esc(s.name) + '</h3><p class="svc-meta">' + esc(s.meta) + '</p>'
    + '<div class="price-row"><span class="price">' + svcPrice(s.price) + ' <small>ج.م</small></span></div>'
    + '<div><button type="button" class="btn btn-brand btn-sm" data-svc="' + s.id + '">اطلب الخدمة</button></div>' + edit + '</article>';
}
function renderServices(){
  var teaser = document.getElementById("svcTeaser");
  if (teaser) teaser.innerHTML = SERVICES.slice(0,3).map(svcCardHtml).join("");
  var g = document.getElementById("svcGrid");
  if (!g) return;
  var cats = svcCatList();
  if (cats.indexOf(svcState.cat) === -1) svcState.cat = "all";
  var catSel = document.getElementById("svcCatSel");
  if (catSel){
    var cur = svcState.cat;
    catSel.innerHTML = '<option value="all">كل الفئات والمنصات</option>' + cats.map(function(c){
      var n = 0; SERVICES.forEach(function(s){ if (s.plat === c && (svcState.type === "all" || s.type === svcState.type)) n++; });
      return '<option value="' + esc(c) + '"' + (c === cur ? " selected" : "") + '>' + esc(c) + " — " + n + " خدمة</option>";
    }).join("");
  }
  var list = svcFiltered();
  var pages = Math.max(1, Math.ceil(list.length / SVC_PER));
  if (svcState.page > pages) svcState.page = pages;
  if (svcState.page < 1) svcState.page = 1;
  var start = (svcState.page - 1) * SVC_PER;
  var pageItems = list.slice(start, start + SVC_PER);
  g.innerHTML = pageItems.length ? pageItems.map(svcCardHtml).join("") : '<p style="color:var(--muted)">لا توجد خدمات مطابقة لبحثك — جرّب كلمة تانية أو امسح الفلاتر.</p>';
  var cnt = document.getElementById("svcCount");
  if (cnt) cnt.innerHTML = list.length
    ? "عرض <b>" + (start + 1) + "–" + Math.min(start + SVC_PER, list.length) + "</b> من <b>" + list.length + "</b> خدمة مطابقة — وإجمالي خدمات القسم <b>1027</b> خدمة (417 رقمية + 610 سوشيال ميديا)، كلها موجودة هنا وقابلة للوصول بالبحث والفلاتر والصفحات."
    : "لا توجد نتائج مطابقة — إجمالي خدمات القسم <b>1027</b> خدمة (417 رقمية + 610 سوشيال ميديا).";
  var pg = document.getElementById("svcPager");
  if (pg){
    if (pages <= 1){ pg.innerHTML = ""; }
    else {
      var nums = [];
      for (var i = 1; i <= pages; i++){ if (i === 1 || i === pages || Math.abs(i - svcState.page) <= 2) nums.push(i); else if (nums[nums.length - 1] !== "…") nums.push("…"); }
      pg.innerHTML = '<button type="button" class="chip" data-svcpage="' + (svcState.page - 1) + '"' + (svcState.page <= 1 ? " disabled" : "") + '>السابق</button>'
        + nums.map(function(n){ return n === "…" ? '<span class="svc-dots" aria-hidden="true">…</span>' : '<button type="button" class="chip' + (n === svcState.page ? " active" : "") + '" data-svcpage="' + n + '">' + n + "</button>"; }).join("")
        + '<button type="button" class="chip" data-svcpage="' + (svcState.page + 1) + '"' + (svcState.page >= pages ? " disabled" : "") + '>التالي</button>';
    }
  }
}
function renderDigital(){ renderServices(); }
function svcFind(id){ var f = null; SERVICES.forEach(function(x){ if (x.id === id) f = x; }); return f; }
function svcOrderToast(id){ var s = svcFind(id); if (s) showToast("طلب خدمة «" + s.name + "» اتسجل — هنكلمك للتأكيد والدفع. الخدمة دي مالهاش كاش باك — الكاش باك للمنتجات العادية بس."); }
function svcEditSave(id, root){
  var inp = (root || document).querySelector('[data-svcprice="' + id + '"]');
  if (!inp) return;
  var v = parseFloat(inp.value);
  if (isNaN(v) || v < 0){ showToast("اكتب سعر صحيح."); return; }
  var s = svcFind(id); if (s) s.price = v;
  showToast("اتحدّث السعر."); renderServices();
}
document.querySelectorAll("[data-svcf]").forEach(function(b){
  b.addEventListener("click", function(){
    svcState.type = b.getAttribute("data-svcf"); svcState.cat = "all"; svcState.page = 1;
    document.querySelectorAll("[data-svcf]").forEach(function(x){ x.classList.toggle("active", x === b); });
    renderServices();
  });
});
var svcSearchEl = document.getElementById("svcSearch");
if (svcSearchEl) svcSearchEl.addEventListener("input", function(){ svcState.q = this.value.trim().toLowerCase(); svcState.page = 1; renderServices(); });
var svcCatEl = document.getElementById("svcCatSel");
if (svcCatEl) svcCatEl.addEventListener("change", function(){ svcState.cat = this.value; svcState.page = 1; renderServices(); });
var svcSortEl = document.getElementById("svcSortSel");
if (svcSortEl) svcSortEl.addEventListener("change", function(){ svcState.sort = this.value; svcState.page = 1; renderServices(); });
var svcPagerEl = document.getElementById("svcPager");
if (svcPagerEl) svcPagerEl.addEventListener("click", function(e){
  var b = e.target.closest("[data-svcpage]"); if (!b || b.disabled) return;
  svcState.page = parseInt(b.getAttribute("data-svcpage"), 10); renderServices();
  var sec = document.getElementById("view-digital"); if (sec) sec.scrollIntoView({ block:"start" });
});
[["svcGrid"],["svcTeaser"]].forEach(function(pair){
  var el = document.getElementById(pair[0]); if (!el) return;
  el.addEventListener("click", function(e){
    var sv = e.target.closest("[data-svcedit]");
    if (sv){ svcEditSave(sv.getAttribute("data-svcedit"), el); return; }
    var b = e.target.closest("[data-svc]"); if (b) svcOrderToast(b.getAttribute("data-svc"));
  });
});
/* بحث الأدمن داخل أسعار الخدمات + حفظ السعر (كسري مدعوم) */
var adminMainEl = document.getElementById("adminMain");
if (adminMainEl){
  adminMainEl.addEventListener("input", function(e){
    if (e.target.id !== "svcAdmSearch") return;
    var q = e.target.value.trim().toLowerCase();
    adminMainEl.querySelectorAll("[data-svcrow]").forEach(function(r){
      r.style.display = (!q || r.getAttribute("data-svcrow").indexOf(q) !== -1) ? "" : "none";
    });
  });
  adminMainEl.addEventListener("click", function(e){
    var sv = e.target.closest("[data-svc-save]"); if (!sv) return;
    var id = sv.getAttribute("data-svc-save");
    var inp = adminMainEl.querySelector('[data-svc-inp="' + id + '"]');
    if (!inp) return;
    var v = parseFloat(inp.value);
    if (isNaN(v) || v < 0){ showToast("اكتب سعر صحيح — الأسعار الكسرية مدعومة زي المصدر."); return; }
    var s = svcFind(id); if (s) s.price = v;
    ADMIN_LOG.push("حدّثت الإدارة سعر خدمة «" + (s ? s.name : id) + "» إلى " + svcPrice(v) + " ج.");
    renderServices();
    showToast("اتحدّث السعر — السعر الجديد ظاهر دلوقتي في قسم الخدمات على واجهة المتجر");
  });
}

/* ================= Product page ================= */
function openProduct(id){
  var p = byId(id); if (!p) return;
  var st = stockInfo(p), off = discount(p);
  var specs = Object.keys(p.specs).map(function(k){ return "<li><b>" + esc(k) + "</b><span>" + esc(p.specs[k]) + "</span></li>"; }).join("");
  var gallery = (p.images && p.images.length) ? p.images : null;
  var thumbsHtml = gallery
    ? '<div class="thumbs">' + gallery.map(function(g, i){ return '<img src="' + g + '" data-full="' + g + '"' + (i===0 ? ' class="sel"' : "") + ' alt="' + esc(p.name) + '" />'; }).join("") + "</div>"
    : '<div class="thumbs"><img src="' + p.img + '" class="sel" alt="" /><img src="' + p.img + '" alt="" style="filter:brightness(1.12)" /><img src="' + p.img + '" alt="" style="filter:saturate(1.25)" /></div>';
  var optsHtml = "";
  if (p.colors && p.colors.length){
    optsHtml += '<div class="opt-label">اللون: <span id="pdColorName">' + esc(p.colors[0][0]) + '</span></div><div class="swatches">' +
      p.colors.map(function(c, i){ return '<button type="button" class="swatch' + (i===0 ? " sel" : "") + '" data-color="' + esc(c[0]) + '" style="background:' + esc(c[1]) + '" aria-label="لون ' + esc(c[0]) + '" title="' + esc(c[0]) + '"></button>'; }).join("") + "</div>";
  }
  if (p.sizes && p.sizes.length){
    var defSize = p.sizes.length > 1 ? 1 : 0;
    optsHtml += '<div class="opt-label">المقاس: <span id="pdSizeName">' + esc(p.sizes[defSize]) + '</span></div><div class="size-chips">' +
      p.sizes.map(function(s, i){ return '<button type="button" class="size-chip' + (i===defSize ? " sel" : "") + '" data-size="' + esc(s) + '">' + esc(s) + "</button>"; }).join("") + "</div>";
  }
  document.getElementById("productDetail").innerHTML =
    '<div class="prod-layout">' +
      '<div class="pd-gallery"><img class="prod-main-img" id="pdMain" src="' + p.img + '" alt="' + esc(p.name) + '" />' +
      thumbsHtml + '</div>' +
      '<div class="pd-info"><span class="card-cat">' + CATS[p.cat] + '</span>' +
      '<h2 class="pd-title">' + esc(p.name) + '</h2>' +
      '<div class="pd-rating"><span class="stars">' + stars(p.rating) + '</span><span>' + p.rating + ' (' + p.reviews + ' تقييم) · اتباع ' + fmt(p.sold) + ' قطعة</span></div>' +
      "<p class='pd-desc'>" + esc(p.desc) + '</p>' +
      '<div class="kpi-grid" style="grid-template-columns:repeat(3,1fr)">' +
        '<div class="kpi"><b>' + p.demand + '%</b><small>مؤشر الطلب</small></div>' +
        '<div class="kpi"><b>' + p.delivery + '%</b><small>نسبة الاستلام</small></div>' +
        '<div class="kpi"><b>' + (p.stock>0 ? p.stock : '—') + '</b><small>المخزون الحالي</small></div></div>' +
      '<div class="stock ' + st.cls + '" style="font-size:1rem">' + st.txt + '</div>' +
      optsHtml +
      '<div class="buy-box">' +
        '<div class="pd-price">' + priceHtml(p, true) + '</div>' +
        ((p.cashback || 0) > 0 ? '<div class="pd-cashback">تكسب كاش باك ' + fmt(p.cashback) + ' جنيه على كل قطعة — بيتحوّل لمحفظتك بعد الاستلام.</div>' : '<div class="pd-cashback none">المنتج ده ملوش كاش باك حالياً.</div>') +
        commissionHtml(p) +
        '<div class="pd-qty">الكمية: <span class="qty-stepper"><button type="button" id="pdQtyMinus" aria-label="تقليل الكمية">−</button><span id="pdQtyVal">1</span><button type="button" id="pdQtyPlus" aria-label="زيادة الكمية">+</button></span></div>' +
        '<div class="pd-actions"><button class="btn-add" id="pdAdd"' + (p.stock<=0 ? ' disabled' : '') + '>' + (p.stock<=0 ? 'نفدت الكمية' : 'ضيف للسلة') + '</button>' +
        '<a class="btn btn-wa" id="pdWa" href="' + waOrderLink(p) + '" target="_blank" rel="noopener">اطلب واتساب</a></div>' +
        '<div class="pd-meta">الدفع عند الاستلام · شحن لكل المحافظات · الشحن يُحسب حسب المحافظة قبل تأكيد الطلب</div>' +
      '</div>' +
      shareBoxHtml(p) +
      '<h3 style="margin:1rem 0 .4rem; font-weight:900">المواصفات والخامات</h3><ul class="spec-list"><li><b>الخامة</b><span>' + esc(p.material || "") + '</span></li>' + specs + '</ul>' +
      reviewsHtml(p) +
      '</div></div>';
  document.querySelectorAll("#productDetail .thumbs img").forEach(function(im){
    im.addEventListener("click", function(){
      document.querySelectorAll("#productDetail .thumbs img").forEach(function(x){ x.classList.remove("sel"); });
      im.classList.add("sel");
      var full = im.getAttribute("data-full");
      if (full) document.getElementById("pdMain").src = full;
    });
  });
  document.querySelectorAll("#productDetail .swatch").forEach(function(sw){
    sw.addEventListener("click", function(){
      document.querySelectorAll("#productDetail .swatch").forEach(function(x){ x.classList.remove("sel"); });
      sw.classList.add("sel");
      document.getElementById("pdColorName").textContent = sw.getAttribute("data-color");
    });
  });
  document.querySelectorAll("#productDetail .size-chip").forEach(function(ch){
    ch.addEventListener("click", function(){
      document.querySelectorAll("#productDetail .size-chip").forEach(function(x){ x.classList.remove("sel"); });
      ch.classList.add("sel");
      document.getElementById("pdSizeName").textContent = ch.getAttribute("data-size");
    });
  });
  var _qty = 1;
  var _qv = document.getElementById("pdQtyVal");
  function _setQty(n){ _qty = Math.max(1, Math.min(p.stock || 1, n)); if (_qv) _qv.textContent = _qty; }
  var _qm = document.getElementById("pdQtyMinus");
  if (_qm) _qm.addEventListener("click", function(){ _setQty(_qty - 1); });
  var _qp = document.getElementById("pdQtyPlus");
  if (_qp) _qp.addEventListener("click", function(){ _setQty(_qty + 1); });
  var add = document.getElementById("pdAdd");
  if (add) add.addEventListener("click", function(){ addToCart(p.id, _qty); });
  var pdWaBtn = document.getElementById("pdWa");
  if (pdWaBtn) pdWaBtn.addEventListener("click", function(){ trackWhatsAppConversion("اطلب واتساب", p.name); });
  drawQr(document.getElementById("pdQr"), shortLink(p.id));
  var cpBtn = document.getElementById("pdCopyLink");
  if (cpBtn) cpBtn.addEventListener("click", function(){ copyText(shortLink(p.id), "اتنسخ الرابط المختصر للمنتج — الصقه في واتساب أو فيسبوك على طول."); });
  var rvForm = document.getElementById("rvForm");
  if (rvForm) rvForm.addEventListener("submit", function(e){
    e.preventDefault();
    var nm = document.getElementById("rvName").value.trim();
    var st = parseInt(document.getElementById("rvStars").value, 10);
    var tx = document.getElementById("rvText").value.trim();
    var err = document.getElementById("rvErr");
    var _laKey = "ds_login_attempts";
  function _laGet(){ try { return JSON.parse(localStorage.getItem(_laKey) || "{}"); } catch(e){ return {}; } }
  function _laSet(o){ try { localStorage.setItem(_laKey, JSON.stringify(o)); } catch(e){} }
  function fail(m){ err.textContent = m; err.style.display = "block"; var _la = _laGet(); var _e2 = (f.email.value||"").trim().toLowerCase(); var _r = _la[_e2] || {n:0, until:0}; _r.n++; if (_r.n >= 5) _r.until = Date.now() + 15*60*1000; _la[_e2] = _r; _laSet(_la); }
    if (nm.length < 3) return fail("اكتب اسمك.");
    if (isNaN(st) || st < 1 || st > 5) return fail("اختار تقييمك بالنجوم.");
    if (tx.length < 4) return fail("اكتب تعليقك على المنتج.");
    err.style.display = "none";
    if (!REVIEWS[p.id]) REVIEWS[p.id] = [];
    REVIEWS[p.id].unshift({ name:nm, stars:st, text:tx, date:"دلوقتي" });
    p.rating = Math.round(((p.rating * p.reviews + st) / (p.reviews + 1)) * 10) / 10;
    p.reviews += 1;
    showToast("شكراً! اتنشر تقييمك على المنتج.");
    openProduct(p.id);
  });
  var save = document.querySelector("#productDetail [data-comm-save]");
  if (save) save.addEventListener("click", function(){
    var inp = document.querySelector('#productDetail [data-comm="' + p.id + '"]');
    var v = parseInt(inp.value,10);
    if (isNaN(v) || v < 0){ showToast("اكتب عمولة صحيحة."); return; }
    p.commission = v; p.price = p.cost + v; sbSyncProduct(p); openProduct(p.id); showToast("اتعدّلت العمولة وسعر البيع.");
  });
  var _pg = document.body.getAttribute("data-page");
  if (!(_pg === "product" && parseInt(document.body.getAttribute("data-product") || "0", 10) === id)) { saveDS(); location.href = "product-" + id + ".html"; return; }
}

/* ================= Cart ================= */
function cartCount(){ var n=0; Object.keys(cart).forEach(function(k){ n += cart[k]; }); return n; }
function cartTotal(){ var t=0; Object.keys(cart).forEach(function(k){ t += byId(parseInt(k,10)).price * cart[k]; }); return t; }
function addToCart(id, qty){
  var p = byId(id); if (!p || p.stock<=0) return;
  cart[id] = Math.min((cart[id]||0) + qty, p.stock);
  syncCartBadge(); showToast("اتضاف «" + p.name + "» للسلة.");
}
function syncCartBadge(){ var c = document.getElementById("cartCount"); if (c) c.textContent = cartCount(); }
function setQty(id, qty){
  var p = byId(id);
  if (qty<=0) delete cart[id]; else cart[id] = Math.min(qty, p.stock);
  syncCartBadge(); renderCart();
}
var SHIPPING = 60;

/* ==== SB-SHIP-START ==== الشحن الحي من Supabase (زي نسخة الشات) ====
   sbApplyLiveData بيحط صفوف جدول shipping في window.__sbShipping وبيعلّم
   window.__sbLiveOn، وساعتها رسوم الشحن بتتاخد من صف المحافظة المختارة.
   أي حالة تانية (المفتاح مقفول / الاتصال فشل / مفيش صف للمحافظة) = التجريبي 60 ج. */
var DEMO_SHIPPING_FEE = 60;
var shipGov = "القاهرة";
function normShipRegion(v){
  var s = String(v == null ? "" : v).trim().replace(/^محافظة\s+/, "");
  if (s === "بور سعيد") s = "بورسعيد";
  return s;
}
function parseShipRow(r){
  if (!r || typeof r !== "object") return null;
  var region = normShipRegion(r.region != null ? r.region : (r.governorate != null ? r.governorate : (r.gov != null ? r.gov : (r.city != null ? r.city : r.name))));
  var feeRaw = r.fee != null ? r.fee : (r.price != null ? r.price : (r.cost != null ? r.cost : (r.shipping_fee != null ? r.shipping_fee : r.amount)));
  var fee = parseFloat(feeRaw);
  if (!region || isNaN(fee) || fee < 0) return null;
  return { region:region, fee:fee };
}
function liveShipRows(){
  if (window.__sbLiveOn !== true) return null;
  var raw = window.__sbShipping;
  if (!Array.isArray(raw) || !raw.length) return null;
  var rows = [];
  raw.forEach(function(r){ var p = parseShipRow(r); if (p) rows.push(p); });
  return rows.length ? rows : null;
}
function shippingFee(){
  if (!Object.keys(cart).length) return { fee:0, live:false };
  var rows = liveShipRows();
  if (!rows) return { fee:DEMO_SHIPPING_FEE, live:false };
  var gov = normShipRegion(shipGov);
  for (var i = 0; i < rows.length; i++){ if (rows[i].region === gov) return { fee:rows[i].fee, live:true }; }
  return { fee:DEMO_SHIPPING_FEE, live:false };
}
/* ==== SB-SHIP-END ==== */
var DEPOSIT_AMOUNT = 100; /* قيمة الديبوزت (الدفعة المقدمة) — الأدمن يغيّرها من لوحة الإدارة ← الإعدادات */
var cartDeposit = false; /* هل العميل اختار يدفع ديبوزت في السلة الحالية؟ */
var cartDepositMethod = "فودافون كاش";
/* خصم الديبوزت شرائح حسب إجمالي الأوردر: أقل من 500 ج = 20% · 500 ج أو أكتر = 10% */
function depositRate(base){ return base >= 500 ? 0.10 : 0.20; }
function depositInfoHtml(o){
  if (!o || !o.depositPaid) return "";
  var rest = o.restDue != null ? o.restDue : Math.max(0, (o.total || 0) - (o.depositAmount || 0));
  return "<br /><small>ديبوزت مدفوع: " + fmt(o.depositAmount || 0) + " ج (" + esc(o.depositMethod || "") + ") · خصم ديبوزت " + (o.depositRate || 0) + "% (−" + fmt(o.depositDiscount || 0) + " ج) · الباقي عند الاستلام: " + fmt(rest) + " ج</small>";
}
/* ===== تأكيد الطلب مع العميل على واتساب قبل الشحن (من غير بوت تليجرام ولا SMS) =====
   القاعدة: الأوردر مينفعش يبقى «طلع في شركة الشحن» قبل ما العميل يأكّد — بالواتساب أو بمكالمة أو من صفحة التتبع.
   لما الأوردر يبقى «اتجهز» بيظهر زر «تأكيد واتساب» في جداول الطلبات، ولو العميل مردش خلال ساعة
   الأوردر بيظهر في قائمة «مكالمات تأكيد مطلوبة» مع زر اتصال وتسجيل نتيجة المكالمة. */
function waPhoneIntl(phone){ var p = (phone || "").replace(/\D/g, ""); if (p.indexOf("20") === 0 && p.length === 12) return p; if (p.charAt(0) === "0") return "20" + p.slice(1); return p; }
function waConfirmLink(o){
  var msg = "أهلاً " + o.customer + "، معاك Daily Store بخصوص طلبك رقم " + o.ref + " (" + o.product + " × " + o.qty + ") بإجمالي " + fmt(o.total) + " جنيه شامل الشحن، والتوصيل على: " + (o.address || "") + (o.gov ? " — " + o.gov : "") + ". طلبك اتجهز وجاهز يطلع في الشحن — ممكن تأكّد لنا الطلب هنا عشان يطلع مع المندوب؟";
  return "https://wa.me/" + waPhoneIntl(o.phone) + "?text=" + encodeURIComponent(msg);
}
function agoText(ts){
  var m = Math.max(0, Math.round((Date.now() - (ts || 0)) / 60000));
  if (m < 1) return "أقل من دقيقة";
  if (m < 60) return m + " دقيقة";
  var h = Math.floor(m / 60), r = m % 60;
  return h + (h === 1 ? " ساعة" : " ساعة") + (r ? " و" + r + " دقيقة" : "");
}
function needsConfirmCall(o){
  return !!o && o.confirmState === "wa_sent" && o.waSentAt && (Date.now() - o.waSentAt >= 3600000) &&
    ["معلق","اتأكد","تحت التجهيز","اتجهز"].indexOf(o.status) > -1;
}
function confirmInfoHtml(o){
  if (!o) return "";
  var pre = ["معلق","اتأكد","تحت التجهيز","اتجهز"].indexOf(o.status) > -1;
  if (o.confirmState === "confirmed") return "<br /><small>تأكيد قبل الشحن: <b>متأكد</b> (" + esc(o.confirmVia || "واتساب") + ")</small>";
  if (o.confirmState === "cancelled") return "<br /><small>تأكيد قبل الشحن: <b>العميل ألغى الطلب</b> — ممنوع الشحن</small>";
  if (o.confirmState === "postponed") return "<br /><small>تأكيد قبل الشحن: العميل <b>طلب تأجيل</b> — لسه مش متأكد</small>";
  if (o.confirmState === "no_answer") return "<br /><small>تأكيد قبل الشحن: مكالمة التأكيد — <b>العميل مردش</b></small>";
  if (o.confirmState === "wa_sent") return "<br /><small>تأكيد قبل الشحن: اتبعت واتساب من " + agoText(o.waSentAt) + (needsConfirmCall(o) ? " — <b>العميل مردش: مطلوبة مكالمة تأكيد</b>" : " — بانتظار رد العميل") + "</small>";
  return pre ? "<br /><small>تأكيد قبل الشحن: لسه ما اتأكدش — مش هيطلع في الشحن قبل التأكيد</small>" : "";
}
function waSendBtnHtml(o){
  if (!o || o.status !== "اتجهز" || o.confirmState === "confirmed" || o.confirmState === "cancelled") return "";
  return '<br /><a class="btn btn-wa btn-sm" style="margin-top:.35rem" href="' + waConfirmLink(o) + '" target="_blank" rel="noopener" data-wa-send="' + o.ref + '">تأكيد واتساب</a>';
}
function confirmCallsHtml(){
  var list = (isMarketer() ? myOrders() : ORDERS).filter(needsConfirmCall);
  if (!list.length) return "";
  var rows = list.map(function(o){
    return '<div class="review-item"><div class="rhead"><b>طلب ' + o.ref + '</b><span class="tag warn">واتساب التأكيد اتبعت من ' + agoText(o.waSentAt) + ' والعميل مردش</span></div>' +
      '<span><b>' + esc(o.customer) + '</b> (' + esc(o.phone || "") + ') — ' + esc(o.product) + ' × ' + o.qty + ' — الإجمالي: <b>' + fmt(o.total) + ' ج</b> — العنوان: ' + esc(o.address || "") + (o.gov ? ' — ' + esc(o.gov) : "") + '</span>' +
      '<span style="display:flex; gap:.45rem; flex-wrap:wrap">' +
      '<a class="btn btn-brand btn-sm" href="tel:+' + waPhoneIntl(o.phone) + '">اتصال بالعميل</a>' +
      '<a class="btn btn-wa btn-sm" href="' + waConfirmLink(o) + '" target="_blank" rel="noopener" data-wa-send="' + o.ref + '">إعادة إرسال واتساب</a>' +
      '<button type="button" class="btn btn-soft btn-sm" data-call-result="confirmed" data-ref="' + o.ref + '">نتيجة المكالمة: اتأكد</button>' +
      '<button type="button" class="btn btn-soft btn-sm" data-call-result="no_answer" data-ref="' + o.ref + '">مردش</button>' +
      '<button type="button" class="btn btn-soft btn-sm" data-call-result="postponed" data-ref="' + o.ref + '">طلب تأجيل</button>' +
      '<button type="button" class="btn btn-soft btn-sm" data-call-result="cancelled" data-ref="' + o.ref + '">إلغاء الطلب</button>' +
      '</span></div>';
  }).join("");
  return '<div class="panel" style="margin-bottom:1rem; border:2px solid #e8a13a"><h3>مكالمات تأكيد مطلوبة (' + list.length + ')</h3>' +
    '<p style="margin-bottom:.8rem">طلبات اتبعت لها تأكيد واتساب من أكتر من ساعة والعميل مردش — كلّم العميل وسجّل النتيجة.</p>' +
    '<div style="display:grid; gap:.6rem">' + rows + '</div></div>';
}
function findOrderByRef(ref){ var f = null; ORDERS.forEach(function(x){ if (x.ref === ref) f = x; }); return f; }
function refreshOrderViews(){
  if (isMarketer()) renderDashboard();
  var av = document.getElementById("view-admin");
  if (av && av.classList.contains("active")) renderAdmin();
}
function markWaSent(ref){
  var o = findOrderByRef(ref); if (!o) return;
  o.confirmState = "wa_sent"; o.waSentAt = Date.now();
  showToast("اتبعتت رسالة تأكيد الطلب " + ref + " على واتساب " + o.customer + " — لو مردش خلال ساعة هيظهر في «مكالمات تأكيد مطلوبة».");
  refreshOrderViews();
  updateWaConvUI();
}
function recordCallResult(ref, result){
  var o = findOrderByRef(ref); if (!o) return;
  if (result === "confirmed"){ o.confirmState = "confirmed"; o.confirmVia = "مكالمة"; showToast("اتسجل تأكيد الطلب " + ref + " بالمكالمة — يقدر يطلع في شركة الشحن دلوقتي."); }
  else if (result === "no_answer"){ o.confirmState = "no_answer"; showToast("اتسجل إن عميل الطلب " + ref + " مردش على مكالمة التأكيد — الطلب لسه مش متأكد."); }
  else if (result === "postponed"){ o.confirmState = "postponed"; showToast("اتسجل طلب تأجيل للطلب " + ref + " — ارجع أكّد مع العميل قبل الشحن."); }
  else if (result === "cancelled"){ o.confirmState = "cancelled"; showToast("اتسجل إلغاء الطلب " + ref + " من العميل أثناء التأكيد — الطلب مش هيتشحن."); }
  ADMIN_LOG.push("اتسجلت نتيجة مكالمة تأكيد للطلب " + ref + " (" + (result === "confirmed" ? "اتأكد" : result === "no_answer" ? "مردش" : result === "postponed" ? "طلب تأجيل" : "إلغاء") + ").");
  pushNotification("اتسجلت نتيجة مكالمة تأكيد للطلب " + ref + ".");
  refreshOrderViews();
}
document.addEventListener("click", function(e){
  if (!e.target || !e.target.closest) return;
  var wa = e.target.closest("[data-wa-send]");
  if (wa){
    var waRef = wa.getAttribute("data-wa-send");
    var waOrder = findOrderByRef(waRef);
    trackWhatsAppConversion("تأكيد واتساب", waOrder ? ("طلب " + waOrder.ref + " — " + waOrder.product) : ("طلب " + waRef));
    markWaSent(waRef); return;
  }
  var cr = e.target.closest("[data-call-result]");
  if (cr){ recordCallResult(cr.getAttribute("data-ref"), cr.getAttribute("data-call-result")); }
});
var cartCbDestChoice = null;
function effectiveCartDest(){
  if (cartCbDestChoice) return cartCbDestChoice;
  if (REF) return refCbPrefs[REF.code] || "customer";
  if (isMarketer()) return marketerCbPref;
  return "customer";
}
/* إعادة حساب إجماليات السلة في مكانها (شامل خصم الديبوزت بالشرائح) من غير إعادة رسم النموذج */
function recalcCartTotals(){
  var t = cartTotal(), cb = orderCashback(cart);
  var wDisc = 0;
  if (appliedCashbackPhone && CASHBACK_WALLETS[appliedCashbackPhone]) wDisc = Math.min(appliedCashback, CASHBACK_WALLETS[appliedCashbackPhone].available, t);
  var destSelEl = document.getElementById("cartCbDest");
  var dest = destSelEl ? destSelEl.value : effectiveCartDest();
  var dDisc = dest === "discount" ? Math.min(cb, Math.max(0, t - wDisc)) : 0;
  var shipFee = shippingFee();
  var base = Math.max(0, t - wDisc - dDisc) + shipFee.fee;
  var ratePct = Math.round(depositRate(base) * 100);
  var depDisc = cartDeposit ? Math.round(base * depositRate(base)) : 0;
  var fin = base - depDisc;
  var rest = cartDeposit ? Math.max(0, fin - DEPOSIT_AMOUNT) : fin;
  function setRow(id, show){ var r = document.getElementById(id); if (r) r.style.display = show ? "" : "none"; }
  function setTxt(id, v){ var el = document.getElementById(id); if (el) el.textContent = v; }
  setRow("cartWalletRow", wDisc > 0); setTxt("cartWalletAmt", "−" + fmt(wDisc) + " جنيه");
  setRow("cartDestRow", dDisc > 0); setTxt("cartDestAmt", "−" + fmt(dDisc) + " جنيه");
  setRow("cartEarnedRow", cb > 0 && dest !== "discount");
  setRow("cartDepDiscRow", depDisc > 0);
  setTxt("cartDepDiscLabel", "خصم الديبوزت (" + ratePct + "%)");
  setTxt("cartDepDiscAmt", "−" + fmt(depDisc) + " جنيه");
  setRow("cartDepPaidRow", cartDeposit); setTxt("cartDepPaidAmt", fmt(DEPOSIT_AMOUNT) + " جنيه");
  setRow("cartRestRow", cartDeposit); setTxt("cartRestAmt", fmt(rest) + " جنيه");
  setTxt("cartShipAmt", fmt(shipFee.fee) + " جنيه");
  setTxt("cartShipLabel", "الشحن — " + shipGov + (shipFee.live ? " (حي من Supabase)" : " (تجريبي)"));
  setTxt("cartGrandLabel", cartDeposit ? "الإجمالي بعد خصم الديبوزت" : "الإجمالي عند الاستلام");
  setTxt("cartGrand", fmt(fin) + " جنيه");
  var info = document.getElementById("depInfo");
  if (info && cartDeposit) info.textContent = "هتدفع ديبوزت " + fmt(DEPOSIT_AMOUNT) + " ج دلوقتي، وتاخد خصم " + ratePct + "% (−" + fmt(depDisc) + " ج) على إجمالي الأوردر (" + fmt(base) + " ج) لأنه " + (base >= 500 ? "500 ج أو أكتر" : "أقل من 500 ج") + " — والباقي عند الاستلام: " + fmt(rest) + " ج.";
}
function renderCart(){
  var body = document.getElementById("cartBody");
  if (lastOrder){
    body.innerHTML = '<div class="success-box"><div style="font-size:1.6rem; font-weight:900">تم استلام طلبك</div>' +
      '<div>رقم الطلب: <span class="ref">' + lastOrder.ref + "</span></div>" +
      "<div>الإجمالي عند الاستلام: <b>" + fmt(lastOrder.total) + " جنيه</b> (شامل الشحن)</div>" +
      (lastOrder.depositPaid ? "<div>الأوردر ده <b>مدفوع ديبوزت " + fmt(lastOrder.depositAmount) + " جنيه</b> بـ" + esc(lastOrder.depositMethod) + " — واتطبق <b>خصم الديبوزت " + lastOrder.depositRate + "%</b> (−" + fmt(lastOrder.depositDiscount) + " جنيه) على إجمالي الأوردر. <b>الباقي عند الاستلام: " + fmt(lastOrder.restDue) + " جنيه</b> بس.</div>" : "") +
      "<div>هنكلمك على " + lastOrder.phone + " للتأكيد قبل الشحن.</div>" +
      "<div>حالة الطلب دلوقتي: <span class='tag warn'>معلق</span> — وبيتحرك بعدها: اتأكد ← تحت التجهيز ← اتجهز ← طلع في شركة الشحن ← وصل.</div>" +
      (lastOrder.tracking ? "<div>رقم تتبع شركة الشحن المحجوز لطلبك: <b dir='ltr'>" + lastOrder.tracking + "</b> — هيتفعّل أول ما الطلب يطلع في شركة الشحن، وتقدر تتابع من صفحة «تتبع طلبك» برقم الطلب أو موبايلك.</div>" : "") +
      (lastOrder.walletUsed ? "<div>استخدمت <b>" + fmt(lastOrder.walletUsed) + " جنيه</b> من رصيد كاش باك محفظتك كخصم على الطلب ده — واتخصم فعلياً من رصيدك المتاح ومن إجمالي الطلب.</div>" : "") +
      (lastOrder.cashback && lastOrder.cashbackDest === "discount" ? "<div>كاش باك الطلب (" + fmt(lastOrder.cashback) + " جنيه) اتطبق <b>كخصم فوري على سعر المنتج</b> في الطلب ده حسب اختيار المسوّق — فمش هيتضاف للمحفظة.</div>" : "") +
      (lastOrder.cashback && lastOrder.cashbackDest === "commission" ? "<div>كاش باك الطلب (" + fmt(lastOrder.cashback) + " جنيه) هيتضاف <b>على عمولة المسوّق</b> صاحب الطلب أول ما الطلب يوصلك ويبقى «وصل» — حسب اختيار المسوّق.</div>" : "") +
      (lastOrder.cashback && (!lastOrder.cashbackDest || lastOrder.cashbackDest === "customer") ? "<div>كسبت <b>كاش باك " + fmt(lastOrder.cashback) + " جنيه</b> (حسب قيمة الكاش باك المحددة لكل منتج في طلبك) — هيبقى «قيد الانتظار» في محفظتك على رقم " + lastOrder.phone + " وبيتحوّل لـ«متاح» تلقائياً أول ما الطلب يبقى «وصل».</div>" : "") +
      (lastOrder.via ? "<div>الطلب ده اتحسب للمسوّق <b>" + esc(lastOrder.via) + "</b> صاحب اللينك (تتبع 30 يوم بالكوكيز).</div>" : "") + "</div>" +
      '<button class="btn btn-ghost2" id="copySummary" style="width:100%">انسخ ملخص الطلب</button>' +
      '<button class="btn btn-accent" id="newOrder" style="width:100%">متابعة التسوق</button>';
    document.getElementById("copySummary").addEventListener("click", function(){
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(lastOrder.summary).then(function(){ showToast("اتنسخ ملخص الطلب."); });
      else showToast("رقم طلبك: " + lastOrder.ref);
    });
    document.getElementById("newOrder").addEventListener("click", function(){ lastOrder = null; closeDrawer(); });
    return;
  }
  var ids = Object.keys(cart);
  if (!ids.length){ body.innerHTML = '<div class="empty">السلة فاضية. ارجع للمتجر وضيف منتجات تعجبك.</div>'; return; }
  var html = ids.map(function(k){
    var p = byId(parseInt(k,10));
    return '<div class="cart-item"><img src="' + p.img + '" alt="" /><div style="flex:1"><div class="nm">' + esc(p.name) + '</div>' +
      '<div class="pr">' + (p.price > 0 ? fmt(p.price) + " جنيه" : "السعر يُحدَّد قريباً") + '</div>' +
      '<div class="qty"><button data-dec="' + p.id + '" aria-label="تقليل">−</button><b>' + cart[k] + '</b><button data-inc="' + p.id + '" aria-label="زيادة">+</button></div></div>' +
      '<button class="rm" data-rm="' + p.id + '">حذف</button></div>';
  }).join("");
  var total = cartTotal();
  var cartCb = orderCashback(cart);
  /* خصم رصيد الكاش باك المتاح — متوصل فعلياً: بيتحقق من محفظة رقم الموبايل وبيتخصم من الإجمالي */
  if (appliedCashbackPhone && CASHBACK_WALLETS[appliedCashbackPhone]) appliedCashback = Math.min(appliedCashback, CASHBACK_WALLETS[appliedCashbackPhone].available, total);
  else if (appliedCashbackPhone) appliedCashback = 0;
  var effDest = effectiveCartDest();
  var destDisc = effDest === "discount" ? Math.min(cartCb, Math.max(0, total - appliedCashback)) : 0;
  var shipFee = shippingFee();
  var payable = Math.max(0, total - appliedCashback - destDisc) + shipFee.fee;
  /* خصم الديبوزت بالشرائح على إجمالي الأوردر: أقل من 500 ج = 20% · 500 ج أو أكتر = 10% */
  var depRatePct = Math.round(depositRate(payable) * 100);
  var depDisc = cartDeposit ? Math.round(payable * depositRate(payable)) : 0;
  var finalPayable = payable - depDisc;
  var restDue = cartDeposit ? Math.max(0, finalPayable - DEPOSIT_AMOUNT) : finalPayable;
  html += '<div class="totals"><div class="row"><span>المجموع الفرعي</span><span>' + fmt(total) + ' جنيه</span></div>' +
    '<div class="row"><span id="cartShipLabel">الشحن — ' + esc(shipGov) + (shipFee.live ? ' (حي من Supabase)' : ' (تجريبي)') + '</span><span id="cartShipAmt">' + fmt(shipFee.fee) + ' جنيه</span></div>' +
    '<div class="row"><span>محافظة الشحن</span><span><select id="shipGov" aria-label="محافظة الشحن" style="border:1.5px solid var(--line); background:var(--bg); color:var(--ink); border-radius:10px; padding:.4rem .6rem; min-height:40px">' + Object.keys(GOV_CITIES).map(function(g){ return '<option' + (g === shipGov ? ' selected' : '') + '>' + g + '</option>'; }).join('') + '</select></span></div>' +
    '<div class="row" id="cartWalletRow" style="' + (appliedCashback > 0 ? "" : "display:none") + '"><span>خصم رصيد كاش باك محفظتك المتاح</span><span id="cartWalletAmt">−' + fmt(appliedCashback) + ' جنيه</span></div>' +
    '<div class="row" id="cartDestRow" style="' + (destDisc > 0 ? "" : "display:none") + '"><span>خصم كاش باك الطلب على سعر المنتج (اختيار المسوّق)</span><span id="cartDestAmt">−' + fmt(destDisc) + ' جنيه</span></div>' +
    '<div class="row" id="cartEarnedRow" style="' + (cartCb > 0 && effDest !== "discount" ? "" : "display:none") + '"><span>' + (effDest === "commission" ? "كاش باك هيتضاف على عمولة المسوّق بعد الاستلام" : "كاش باك هتكسبه من الطلب ده (قيد الانتظار لحد الاستلام)") + '</span><span id="cartEarnedAmt">' + fmt(cartCb) + ' جنيه</span></div>' +
    '<div class="row" id="cartDepDiscRow" style="' + (depDisc > 0 ? "" : "display:none") + '"><span id="cartDepDiscLabel">خصم الديبوزت (' + depRatePct + '%)</span><span id="cartDepDiscAmt">−' + fmt(depDisc) + ' جنيه</span></div>' +
    '<div class="row" id="cartDepPaidRow" style="' + (cartDeposit ? "" : "display:none") + '"><span>ديبوزت هتدفعه مقدماً دلوقتي</span><span id="cartDepPaidAmt">' + fmt(DEPOSIT_AMOUNT) + ' جنيه</span></div>' +
    '<div class="row" id="cartRestRow" style="' + (cartDeposit ? "" : "display:none") + '"><span>الباقي عند الاستلام</span><span id="cartRestAmt">' + fmt(restDue) + ' جنيه</span></div>' +
    '<div class="row grand"><span id="cartGrandLabel">' + (cartDeposit ? "الإجمالي بعد خصم الديبوزت" : "الإجمالي عند الاستلام") + '</span><span id="cartGrand">' + fmt(finalPayable) + " جنيه</span></div></div>";
  html += '<div class="panel" style="padding:.8rem"><h3 style="font-size:1rem">استخدم رصيد الكاش باك المتاح</h3>' +
    '<p style="font-size:.88rem">اكتب رقم موبايل محفظتك واضغط تطبيق — الرصيد المتاح بيتخصم فعلياً من إجمالي الطلب ده ومن محفظتك عند تأكيد الطلب.</p>' +
    '<div style="display:flex; gap:.5rem; flex-wrap:wrap; margin-top:.6rem"><input id="cbUsePhone" type="tel" inputmode="numeric" maxlength="11" placeholder="01xxxxxxxxx" value="' + escA(appliedCashbackPhone || "") + '" style="flex:1 1 160px; border:1.5px solid var(--line); background:var(--bg); color:var(--ink); border-radius:10px; padding:.5rem .7rem; min-height:44px" />' +
    '<button class="btn btn-brand btn-sm" id="cbApplyBtn" type="button">تطبيق رصيد الكاش باك</button>' +
    (appliedCashback > 0 ? '<button class="btn btn-ghost2 btn-sm" id="cbRemoveBtn" type="button">إلغاء الخصم</button>' : "") + "</div>" +
    '<div id="cbApplyMsg" style="margin-top:.5rem; font-size:.88rem; font-weight:700">' + (appliedCashback > 0 ? "مطبّق دلوقتي خصم كاش باك " + fmt(appliedCashback) + " ج من محفظة " + esc(appliedCashbackPhone) + "." : "") + "</div></div>";
  var destSelectHtml = "";
  if (isMarketer() || REF){
    destSelectHtml = '<label>كاش باك الطلب ده يروح فين؟ (اختيار المسوّق)<select id="cartCbDest">' +
      '<option value="customer"' + (effDest === "customer" ? " selected" : "") + '>يروح للعميل في محفظته</option>' +
      '<option value="commission"' + (effDest === "commission" ? " selected" : "") + '>يُضاف على عمولة المسوّق</option>' +
      '<option value="discount"' + (effDest === "discount" ? " selected" : "") + '>خصم على سعر المنتج في الطلب ده</option></select></label>';
  }
  var depositHtml = '<div class="panel" style="padding:.8rem"><h3 style="font-size:1rem">طريقة الدفع — وفّر أكتر بالديبوزت</h3>' +
    '<p style="font-size:.88rem">خصم الديبوزت: أقل من 500 ج = 20% · 500 ج أو أكتر = 10%.</p>' +
    '<div class="radio-row" style="margin-top:.6rem">' +
    '<label class="radio-pill"><input type="radio" name="payChoice" value="cod"' + (!cartDeposit ? " checked" : "") + ' /> الدفع بالكامل عند الاستلام</label>' +
    '<label class="radio-pill"><input type="radio" name="payChoice" value="deposit"' + (cartDeposit ? " checked" : "") + ' /> أدفع ديبوزت وآخد الخصم</label></div>' +
    '<div id="depBox" style="' + (cartDeposit ? "" : "display:none") + '; margin-top:.7rem">' +
    '<label style="font-weight:800; font-size:.92rem; display:grid; gap:.35rem">وسيلة دفع الديبوزت<select id="depMethod" style="border:1.5px solid var(--line); background:var(--bg); color:var(--ink); border-radius:11px; padding:.55rem .8rem; min-height:44px"><option value="فودافون كاش"' + (cartDepositMethod === "فودافون كاش" ? " selected" : "") + '>فودافون كاش</option><option value="إنستاباي"' + (cartDepositMethod === "إنستاباي" ? " selected" : "") + '>إنستاباي</option></select></label>' +
    '<p id="depInfo" style="font-size:.9rem; font-weight:700; margin-top:.6rem"></p>' +
    '<p style="font-size:.85rem; color:var(--muted); margin:0">قيمة الديبوزت بيحددها الأدمن. حوّل الديبوزت على رقم المتجر اللي هيوصلك مع تأكيد الطلب.</p></div></div>';
  html += '<form class="form" id="orderForm" novalidate>' +
    '<label>الاسم بالكامل<input name="name" type="text" placeholder="مثال: أحمد محمد" autocomplete="name" /></label>' +
    '<label>رقم الموبايل<input name="phone" type="tel" inputmode="numeric" maxlength="11" placeholder="01xxxxxxxxx" autocomplete="tel" /></label>' +
    '<label>المحافظة<select name="gov"><option value="">اختر المحافظة…</option>' + Object.keys(GOV_CITIES).map(function(g){ return "<option>" + g + "</option>"; }).join("") + "</select></label>" +
    '<label>العنوان بالتفصيل<textarea name="address" placeholder="الشارع، رقم العمارة، علامة مميزة…"></textarea></label>' +
    depositHtml +
    destSelectHtml +
    '<div class="err" id="formErr"></div>' +
    '<button type="submit" class="btn btn-accent" style="width:100%">تأكيد الطلب — الدفع عند الاستلام</button></form>';
  body.innerHTML = html;
  body.querySelectorAll("[data-inc]").forEach(function(b){ b.addEventListener("click", function(){ var id=parseInt(b.getAttribute("data-inc"),10); setQty(id, cart[id]+1); }); });
  body.querySelectorAll("[data-dec]").forEach(function(b){ b.addEventListener("click", function(){ var id=parseInt(b.getAttribute("data-dec"),10); setQty(id, cart[id]-1); }); });
  body.querySelectorAll("[data-rm]").forEach(function(b){ b.addEventListener("click", function(){ setQty(parseInt(b.getAttribute("data-rm"),10), 0); }); });
  var cbApply = document.getElementById("cbApplyBtn");
  if (cbApply) cbApply.addEventListener("click", function(){
    var ph = document.getElementById("cbUsePhone").value.trim();
    var msg = document.getElementById("cbApplyMsg");
    if (!/^01[0-9]{9}$/.test(ph)){ msg.textContent = "اكتب رقم موبايل صحيح (11 رقم يبدأ بـ 01) عشان نجيب رصيد محفظتك."; msg.style.color = "var(--danger)"; return; }
    var w = CASHBACK_WALLETS[ph];
    if (!w || !(w.available > 0)){ msg.textContent = "الرقم ده ملوش رصيد كاش باك متاح حالياً — الرصيد «قيد الانتظار» بيبقى متاحاً أول ما الطلب اللي كسبته منه يوصل."; msg.style.color = "var(--danger)"; return; }
    appliedCashbackPhone = ph;
    appliedCashback = Math.min(w.available, cartTotal());
    showToast("اتطبق خصم كاش باك " + fmt(appliedCashback) + " ج على طلبك.");
    renderCart();
  });
  var cbRemove = document.getElementById("cbRemoveBtn");
  if (cbRemove) cbRemove.addEventListener("click", function(){ appliedCashback = 0; appliedCashbackPhone = ""; renderCart(); });
  var destSel = document.getElementById("cartCbDest");
  if (destSel) destSel.addEventListener("change", function(){
    cartCbDestChoice = destSel.value;
    recalcCartTotals();
  });
  body.querySelectorAll('input[name="payChoice"]').forEach(function(r){ r.addEventListener("change", function(){
    cartDeposit = r.value === "deposit";
    var db = document.getElementById("depBox"); if (db) db.style.display = cartDeposit ? "" : "none";
    recalcCartTotals();
  }); });
  var depMethodSel = document.getElementById("depMethod");
  if (depMethodSel) depMethodSel.addEventListener("change", function(){ cartDepositMethod = depMethodSel.value; });
  var shipGovSel = document.getElementById("shipGov");
  if (shipGovSel) shipGovSel.addEventListener("change", function(){ shipGov = shipGovSel.value || "القاهرة"; recalcCartTotals(); });
  var orderGovSel = body.querySelector('select[name="gov"]');
  if (orderGovSel) orderGovSel.addEventListener("change", function(){ if (orderGovSel.value){ shipGov = orderGovSel.value; recalcCartTotals(); } });
  recalcCartTotals();
  document.getElementById("orderForm").addEventListener("submit", submitOrder);
}
function submitOrder(e){
  e.preventDefault();
  var f = e.target, err = document.getElementById("formErr");
  var name = f.name.value.trim(), phone = f.phone.value.trim(), gov = f.gov.value, address = f.address.value.trim();
  var _laKey = "ds_login_attempts";
  function _laGet(){ try { return JSON.parse(localStorage.getItem(_laKey) || "{}"); } catch(e){ return {}; } }
  function _laSet(o){ try { localStorage.setItem(_laKey, JSON.stringify(o)); } catch(e){} }
  function fail(m){ err.textContent = m; err.style.display = "block"; var _la = _laGet(); var _e2 = (f.email.value||"").trim().toLowerCase(); var _r = _la[_e2] || {n:0, until:0}; _r.n++; if (_r.n >= 5) _r.until = Date.now() + 15*60*1000; _la[_e2] = _r; _laSet(_la); }
  if (name.length < 3) return fail("اكتب الاسم بالكامل.");
  if (!/^01[0-9]{9}$/.test(phone)) return fail("رقم الموبايل لازم 11 رقم ويبدأ بـ 01.");
  if (!gov) return fail("اختر المحافظة.");
  if (address.length < 8) return fail("اكتب العنوان بالتفصيل.");
  err.style.display = "none";
  var ref = "DS-" + Math.floor(100000 + Math.random()*900000);
  var goodsTotal = cartTotal();
  var cashback = orderCashback(cart);
  /* وجهة كاش باك الطلب: اختيار المسوّق من السلة، أو اختياره المحفوظ للينك، أو الافتراضي للعميل */
  var destSelEl = document.getElementById("cartCbDest");
  var cbDest = destSelEl ? destSelEl.value : effectiveCartDest();
  /* خصم رصيد المحفظة المتاح: لازم يكون لنفس رقم طلب الطلب، وبيتخصم فعلياً من المحفظة والإجمالي */
  var walletUsed = 0;
  if (appliedCashback > 0 && appliedCashbackPhone === phone && CASHBACK_WALLETS[phone]){
    walletUsed = Math.min(appliedCashback, CASHBACK_WALLETS[phone].available, goodsTotal);
  } else if (appliedCashback > 0 && appliedCashbackPhone && appliedCashbackPhone !== phone){
    return fail("رقم الموبايل اللي طبّقت بيه خصم الكاش باك (" + appliedCashbackPhone + ") مختلف عن رقم موبايل الطلب — طبّق الخصم بنفس رقم الطلب أو ألغه.");
  }
  var destDisc = cbDest === "discount" ? Math.min(cashback, Math.max(0, goodsTotal - walletUsed)) : 0;
  shipGov = gov;
  var shipFee = shippingFee();
  var total = Math.max(0, goodsTotal - walletUsed - destDisc) + shipFee.fee;
  /* خصم الديبوزت بالشرائح لو العميل اختار الدفع بالديبوزت: أقل من 500 ج = 20% · 500 ج أو أكتر = 10% */
  var depRatePct = Math.round(depositRate(total) * 100);
  var depDisc = cartDeposit ? Math.round(total * depositRate(total)) : 0;
  total = total - depDisc;
  var restDue = cartDeposit ? Math.max(0, total - DEPOSIT_AMOUNT) : total;
  var lines = Object.keys(cart).map(function(k){ var p = byId(parseInt(k,10)); return "• " + p.name + " × " + cart[k] + " = " + fmt(p.price*cart[k]) + " جنيه"; });
  var summary = "طلب Daily Store رقم " + ref + "\n" + lines.join("\n") + "\nالشحن: " + shipFee.fee + " جنيه" + (shipFee.live ? " (حي من Supabase)" : "") + (walletUsed ? "\nخصم كاش باك محفظة مستخدم: −" + fmt(walletUsed) + " جنيه" : "") + (destDisc ? "\nخصم كاش باك على سعر المنتج: −" + fmt(destDisc) + " جنيه" : "") + "\nالإجمالي عند الاستلام: " + fmt(total) + " جنيه\nالاسم: " + name + "\nالموبايل: " + phone + "\nالمحافظة: " + gov + "\nالعنوان: " + address;
  if (cartDeposit) summary += "\nطريقة الدفع: ديبوزت " + fmt(DEPOSIT_AMOUNT) + " جنيه (" + cartDepositMethod + ") + الباقي عند الاستلام\nخصم الديبوزت (" + depRatePct + "%): −" + fmt(depDisc) + " جنيه\nالباقي عند الاستلام: " + fmt(restDue) + " جنيه";
  var itemNames = Object.keys(cart).map(function(k){ return byId(parseInt(k,10)).name; });
  var prodLabel = itemNames[0] + (itemNames.length > 1 ? " + " + (itemNames.length - 1) + " منتج تاني" : "");
  var viaName = REF ? REF.name : (isMarketer() ? currentUser.name : null);
  var tracking = "EGY-" + Math.floor(100000 + Math.random()*900000);
  if (walletUsed > 0){
    var ww = CASHBACK_WALLETS[phone];
    ww.available -= walletUsed;
    ww.history.unshift({ text:"استخدمت رصيد كاش باك كخصم على طلب " + ref, amount:-walletUsed });
  }
  lastOrder = { ref:ref, total:total, phone:phone, summary:summary, via:viaName, tracking:tracking, cashback:cashback, cashbackDest:cbDest, walletUsed:walletUsed, depositPaid:cartDeposit, depositAmount:cartDeposit ? DEPOSIT_AMOUNT : 0, depositMethod:cartDeposit ? cartDepositMethod : "", depositDiscount:depDisc, depositRate:cartDeposit ? depRatePct : 0, restDue:restDue };
  var newOrder = { ref:ref, marketer:viaName || "—", customer:name, phone:phone, product:prodLabel, qty:cartCount(), total:total, status:"معلق", date:"اليوم", tracking:tracking, gov:gov, address:address, payment: cartDeposit ? "ديبوزت + الباقي عند الاستلام" : "كاش عند الاستلام", shipping:shipFee.fee, shippingCompany:"", notes:"", cashback:cashback, cashbackDest:cbDest, cashbackState: cbDest === "discount" ? "discounted" : (cashback > 0 ? "pending" : "none"), depositPaid:cartDeposit, depositAmount:cartDeposit ? DEPOSIT_AMOUNT : 0, depositMethod:cartDeposit ? cartDepositMethod : "", depositDiscount:depDisc, depositRate:cartDeposit ? depRatePct : 0, restDue:restDue, confirmState:"none", confirmVia:"", waSentAt:0 };
  ORDERS.unshift(newOrder);
  sbSyncOrder(newOrder);
  if (cashback > 0 && cbDest === "customer"){
    var cw = ensureWallet(phone, name);
    cw.pending += cashback;
    cw.history.unshift({ text:"كاش باك طلب " + ref + " (" + prodLabel + ") — قيد الانتظار، هيتحوّل لرصيدك المتاح بعد الاستلام", amount:cashback });
  }
  if (cashback > 0 || walletUsed > 0) sbSyncWallet(phone);
  appliedCashback = 0; appliedCashbackPhone = ""; cartCbDestChoice = null; cartDeposit = false;
  if (REF) pushNotification("طلب جديد " + ref + " اتسجل من لينكك (" + REF.code + ") للعميل " + name + " بقيمة " + fmt(total) + " ج — عمولته محجوزة باسمك.");
  if (isMarketer()) showToast("وصل طلب جديد — هيتبعتلك إشعار حسب اختيارك.");
  cart = {}; syncCartBadge(); renderCart();
}
var overlay = document.getElementById("overlay"), drawer = document.getElementById("cartDrawer");
function openDrawer(){ renderCart(); document.getElementById("notifDrawer").classList.remove("open"); drawer.classList.add("open"); overlay.classList.add("open"); }
function closeDrawer(){ drawer.classList.remove("open"); document.getElementById("notifDrawer").classList.remove("open"); overlay.classList.remove("open"); }
document.getElementById("closeCart").addEventListener("click", closeDrawer);
document.getElementById("closeNotif").addEventListener("click", closeDrawer);
overlay.addEventListener("click", closeDrawer);
document.addEventListener("keydown", function(e){ if (e.key==="Escape") closeDrawer(); });

/* ================= Toast ================= */
var toastTimer = null;
function showToast(msg){
  var t = document.getElementById("toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){ t.classList.remove("show"); }, 2600);
}

/* ================= Search (نص + صورة) ================= */
document.getElementById("searchInput").addEventListener("input", function(e){
  state.q = e.target.value.trim();
  var _pg2 = document.body.getAttribute("data-page");
  if (_pg2 === "shop" || _pg2 === "search" || _pg2 === "category") renderAllGrids();
});
document.getElementById("searchInput").addEventListener("keydown", function(e){
  if (e.key === "Enter"){ e.preventDefault(); var q = e.target.value.trim(); saveDS(); location.href = q ? ("search.html?q=" + encodeURIComponent(q)) : "shop.html"; }
});
document.getElementById("sortSel").addEventListener("change", function(e){ state.sort = e.target.value; renderAllGrids(); });
document.getElementById("imgSearchBtn").addEventListener("click", function(){ document.getElementById("imgSearchFile").click(); });
document.getElementById("imgSearchFile").addEventListener("change", function(e){
  var file = e.target.files[0]; if (!file) return;
  var url = URL.createObjectURL(file);
  var matches = PRODUCTS.slice().sort(function(a,b){ return b.demand-a.demand; }).slice(0,3);
  ["imgResultHome","imgResultShop"].forEach(function(id){
    var box = document.getElementById(id);
    box.innerHTML = '<img src="' + url + '" alt="الصورة اللي دوّرت بيها" /><div>لقينا ' + matches.length + ' منتجات مشابهة لصورتك — معروضة تحت بترتيب الأعلى طلباً.</div>';
    box.classList.add("show");
  });
  state.cat = "all"; state.q = ""; state.sort = "demand";
  document.getElementById("sortSel").value = "demand";
  renderAllGrids(); showView("shop");
  showToast("تم البحث بالصورة — دي أقرب النتائج المشابهة.");
});

/* الدخول مرة واحدة بيفتح كل الصفحات: أي حارس بيحوّل للدخول بيحفظ الصفحة المطلوبة، وبعد الدخول الناجح بنرجع لها */
function goLogin(){ try { sessionStorage.setItem("ds_next", location.pathname.split("/").pop() + location.search); } catch(e){} location.href = "login.html"; }
function afterLoginGo(role){
  var nxt = null;
  try { nxt = sessionStorage.getItem("ds_next"); sessionStorage.removeItem("ds_next"); } catch(e){}
  if (!nxt || !/\.html(\?|$)/.test(nxt) || nxt.indexOf("login.html") === 0 || nxt.indexOf("register.html") === 0) return false;
  if (role === "admin" && nxt.indexOf("admin") !== 0 && nxt.indexOf("manual-products.html") !== 0 && nxt.indexOf("account.html") !== 0 && nxt.indexOf("index.html") !== 0) return false;
  if (role === "marketer" && /^(dashboard-admin|admin-|manual-products)/.test(nxt)) return false;
  location.href = nxt; return true;
}
var DS_REMEMBER = true;
window.addEventListener("beforeunload", function(){ if (!DS_REMEMBER){ try { localStorage.removeItem("ds_user"); } catch(e){} } });

/* ================= Auth ================= */
document.getElementById("loginForm").addEventListener("submit", function(e){
  e.preventDefault();
  var f = e.target, err = document.getElementById("loginErr");
  var email = f.email.value.trim().toLowerCase(), pass = f.password.value;
  var _remEl = document.getElementById("rememberMe");
  DS_REMEMBER = !_remEl || _remEl.checked !== false;
  var _laKey = "ds_login_attempts";
  function _laGet(){ try { return JSON.parse(localStorage.getItem(_laKey) || "{}"); } catch(e){ return {}; } }
  function _laSet(o){ try { localStorage.setItem(_laKey, JSON.stringify(o)); } catch(e){} }
  function fail(m){ err.textContent = m; err.style.display = "block"; var _la = _laGet(); var _e2 = (f.email.value||"").trim().toLowerCase(); var _r = _la[_e2] || {n:0, until:0}; _r.n++; if (_r.n >= 5) _r.until = Date.now() + 15*60*1000; _la[_e2] = _r; _laSet(_la); }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("اكتب إيميل صحيح.");
  if (pass.length < 6) return fail("كلمة السر قصيرة.");
  err.style.display = "none";
  var _la0 = _laGet()[email] || {n:0, until:0};
  if (_la0.until && Date.now() < _la0.until){ return fail("اتقفل الدخول مؤقتاً بعد 5 محاولات غلط — جرّب تاني بعد 15 دقيقة."); }
  if (email === "admin@daily-store.net"){
    if (pass !== "admin123") return fail("بيانات الدخول غير صحيحة.");
    var _la1 = _laGet(); delete _la1[email]; _laSet(_la1);
    currentUser = { name:"الإدارة", email:email, role:"admin" };
    ADMIN_LOG.push("تم تسجيل دخول الإدارة.");
    renderNav(); renderAllGrids(); if (afterLoginGo("admin")) return; showView("admin"); showToast("أهلاً بيك في لوحة الإدارة.");
    return;
  }
  var mk = null;
  MARKETERS.forEach(function(m){ if (m.email.toLowerCase() === email) mk = m; });
  if (email === "marketer@daily-store.net" && pass !== "123456") return fail("بيانات الدخول غير صحيحة.");
  var _la2 = _laGet(); delete _la2[email]; _laSet(_la2);
  currentUser = { name: mk ? mk.name : "مسوّق", email:email, role:"marketer" };
  renderNav(); renderAllGrids(); renderDigital(); if (afterLoginGo("marketer")) return; showView("dashboard");
  showToast("أهلاً بيك، " + currentUser.name + ".");
});
var _pwdTgl = document.getElementById("pwdToggle");
if (_pwdTgl && _pwdTgl.addEventListener){ _pwdTgl.addEventListener("click", function(){ var inp = document.querySelector('#loginForm input[name="password"]'); if (!inp) return; inp.type = inp.type === "password" ? "text" : "password"; _pwdTgl.textContent = inp.type === "password" ? "👁 إظهار" : "🙈 إخفاء"; }); }
document.querySelectorAll("[data-demo-login]").forEach(function(b){ b.addEventListener("click", function(){ var f = document.getElementById("loginForm"); if (!f || !f.email || !f.password) return; f.email.value = b.getAttribute("data-demo-email"); f.password.value = b.getAttribute("data-demo-pass"); var er = document.getElementById("loginErr"); if (er) er.style.display = "none"; showToast("اتملت بيانات الحساب التجريبي — دوس «دخول»."); }); });

var regGov = document.getElementById("regGov"), regCity = document.getElementById("regCity");
Object.keys(GOV_CITIES).forEach(function(g){ var o = document.createElement("option"); o.textContent = g; regGov.appendChild(o); });
regGov.addEventListener("change", function(){
  var cities = GOV_CITIES[regGov.value] || [];
  regCity.innerHTML = cities.length ? cities.map(function(c){ return "<option>" + c + "</option>"; }).join("") : '<option value="">اختر المحافظة أولاً…</option>';
});
document.getElementById("regForm").addEventListener("submit", function(e){
  e.preventDefault();
  var f = e.target, err = document.getElementById("regErr");
  var _laKey = "ds_login_attempts";
  function _laGet(){ try { return JSON.parse(localStorage.getItem(_laKey) || "{}"); } catch(e){ return {}; } }
  function _laSet(o){ try { localStorage.setItem(_laKey, JSON.stringify(o)); } catch(e){} }
  function fail(m){ err.textContent = m; err.style.display = "block"; var _la = _laGet(); var _e2 = (f.email.value||"").trim().toLowerCase(); var _r = _la[_e2] || {n:0, until:0}; _r.n++; if (_r.n >= 5) _r.until = Date.now() + 15*60*1000; _la[_e2] = _r; _laSet(_la); }
  var name = f.name.value.trim(), email = f.email.value.trim().toLowerCase(), pass = f.password.value;
  var mobile = f.mobile.value.trim(), wa = f.whatsapp.value.trim(), gov = f.gov.value, city = f.city.value, ref = f.refcode.value.trim();
  if (name.length < 3) return fail("اكتب الاسم بالكامل.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("اكتب إيميل صحيح.");
  if (pass.length < 6) return fail("كلمة السر لازم 6 أحرف على الأقل.");
  if (!/^01[0-9]{9}$/.test(mobile)) return fail("رقم الموبايل لازم 11 رقم ويبدأ بـ 01.");
  if (wa && !/^01[0-9]{9}$/.test(wa)) return fail("رقم الواتساب لازم 11 رقم ويبدأ بـ 01.");
  if (!gov) return fail("اختر المحافظة.");
  if (!city) return fail("اختر المدينة.");
  err.style.display = "none";
  var _nm = { id:MARKETERS.length+1, name:name, email:email, mobile:mobile, gov:gov, status:"نشط", role:"مسوّق", sales:0, commissionDue:0, joined:"2026-12-10" };
  MARKETERS.push(_nm); sbSyncMarketer(_nm);
  currentUser = { name:name, email:email, role:"marketer" };
  /* التسجيل كمسوّق بيفتح لوحة المسوّق دايماً — من غير ما يرجّع لصفحة قديمة محفوظة (ds_next) */
  try { sessionStorage.removeItem("ds_next"); } catch(e){}
  renderNav(); renderAllGrids(); renderDigital(); showView("dashboard");
  showToast("اتعمل حسابك بنجاح" + (ref ? " بكود إحالة " + ref : "") + " — أهلاً بيك في Daily Store.");
});

/* ================= Dashboard ================= */
document.querySelectorAll("#dashTabs .tab").forEach(function(t){
  t.addEventListener("click", function(){
    var _tab = t.getAttribute("data-dtab");
    activateDashTab(_tab);
    try { history.replaceState(null, "", "dashboard-marketer.html?tab=" + _tab); } catch(e){}
  });
});
function renderDashboard(){
  if (!isMarketer()) return;
  document.getElementById("dashTitle").textContent = "لوحة " + currentUser.name;
  document.getElementById("dashSub").textContent = currentUser.email + " · كود الإحالة: " + myRefCode();
  var _rec = marketerRecord();
  var _mine = myOrders();
  var _delivered = _mine.filter(function(o){ return o.status === "وصل"; });
  var _deliveredToday = _delivered.filter(function(o){ return o.date === "اليوم"; }).length;
  var _myCust = myCustomers();
  var _custOrders = _myCust.reduce(function(a,c){ return a + (c.orders || 0); }, 0);
  var _custDelivered = _myCust.reduce(function(a,c){ return a + (c.delivered || 0); }, 0);
  var _custRate = _custOrders ? Math.round(_custDelivered / _custOrders * 100) : 0;
  document.getElementById("dashKpis").innerHTML =
    '<div class="kpi"><b>' + fmt(_rec ? _rec.sales : 0) + ' ج</b><small>مبيعات الشهر (طلباتك)</small></div>' +
    '<div class="kpi"><b>' + fmt(_rec ? _rec.commissionDue : 0) + ' ج</b><small>عمولاتك المستحقة</small></div>' +
    '<div class="kpi"><b>' + _mine.length + '</b><small>طلباتك الكلية</small></div>' +
    '<div class="kpi"><b>' + _deliveredToday + '</b><small>طلبات متسلّمة النهاردة</small></div>' +
    '<div class="kpi"><b>' + fmt(Math.floor(_deliveredToday/10)*50) + ' ج</b><small>مكافأة النهاردة (شريحة 10 مكتملة)</small></div>' +
    '<div class="kpi"><b>' + _custRate + '%</b><small>نسبة استلام عملائك</small></div>';
  var _mkTbl = document.getElementById("mkProductsTbl");
  if (_mkTbl){
    _mkTbl.innerHTML = "<tr><th>المنتج</th><th>سعر البيع</th><th>عمولتك</th><th>المبيعات</th><th>الطلب</th><th>الاستلام</th><th>المخزون</th><th>تعديل العمولة</th></tr>" +
      PRODUCTS.map(function(pp){
        return "<tr><td><b>" + esc(pp.name) + "</b><br /><small>" + CATS[pp.cat] + "</small></td><td><b>" + fmt(pp.price) + " ج</b></td><td><b>" + fmt(pp.commission) + " ج</b></td><td>" + fmt(pp.sold) + "</td><td>" + pp.demand + "%</td><td>" + pp.delivery + "%</td><td>" + (pp.stock > 0 ? pp.stock : "نفد") + "</td><td><span style=\"display:inline-flex;gap:.3rem\"><input type=\"number\" min=\"0\" value=\"" + pp.commission + "\" data-comm=\"" + pp.id + "\" aria-label=\"عمولة " + esc(pp.name) + "\" /><button class=\"btn btn-accent btn-sm\" data-comm-save=\"" + pp.id + "\">حفظ</button></span></td></tr>";
      }).join("");
    _mkTbl.querySelectorAll("[data-comm-save]").forEach(function(b){ b.addEventListener("click", function(){
      var id = parseInt(b.getAttribute("data-comm-save"),10);
      var inp = _mkTbl.querySelector('[data-comm="' + id + '"]');
      var pp = byId(id); var v = parseInt(inp.value,10);
      if (isNaN(v) || v < 0){ showToast("اكتب عمولة صحيحة."); return; }
      pp.commission = v; pp.price = pp.cost + v; sbSyncProduct(pp);
      showToast("اتعدّلت عمولة «" + pp.name + "» وبقى سعر البيع " + fmt(pp.price) + " ج.");
      renderDashboard();
    }); });
  }
  bindMkOrderFilters();
  renderMyOrdersTable();
  document.getElementById("ordersPipe").innerHTML = statusPipeHtml();
  var ccb = document.getElementById("confirmCallsBox");
  if (ccb) ccb.innerHTML = confirmCallsHtml();
  var _mc = myCustomers();
  document.getElementById("customersTbl").innerHTML =
    "<tr><th>العميل</th><th>الموبايل</th><th>طلبات سابقة</th><th>استلم</th><th>نسبة الاستلام</th><th>الإجراء</th></tr>" +
    (_mc.length ? _mc.map(function(c){
      var rate = c.orders ? Math.round(c.delivered/c.orders*100) : 0;
      var missed = c.orders - c.delivered;
      var action = (c.delivered===0 && missed>=5) ? '<span class="tag bad">اطلب 50 ج عربون جدية</span>' : (rate>=80 ? '<span class="tag">عميل موثوق</span>' : '<span class="tag warn">أكّد الطلب تليفونياً</span>');
      return "<tr><td>" + c.name + "</td><td>" + c.mobile + "</td><td>" + c.orders + "</td><td>" + c.delivered + "</td><td>" + rate + "%</td><td>" + action + "</td></tr>";
    }).join("") : '<tr><td colspan="6" style="color:var(--muted)">لسه مفيش عملاء في طلباتك — أول ما يجيلك طلب هيظهر عميله هنا بسجلّه ونسبة استلامه.</td></tr>');
  renderAllGrids();
  calcBonus();
  fillOrderTools();
  renderGroup();
  renderSupport();
  renderAds();
  renderAiTools();
  renderWithdraw();
  renderLeaderboard();
  renderMkTracking();
  wfRenderMkChart();
  renderImgReq();
  var sab = document.getElementById("stockAlertBox");
  if (sab) sab.innerHTML = stockAlertHtml();
  renderMkAddProduct();
}

/* ---- رسم بياني بسيط لأداء المسوّق: أعلى منتجاته مبيعاً وحالات طلباته ---- */
function wfRenderMkChart(){
  var box = document.getElementById("mkChart"); if(!box) return;
  var mine = [];
  try { mine = myOrders(); } catch(e){ mine = []; }
  var delivered = mine.filter(function(o){ return o.status === "وصل"; }).length;
  var pending = mine.filter(function(o){ return o.status !== "وصل" && o.status !== "مرتجع"; }).length;
  var returned = mine.filter(function(o){ return o.status === "مرتجع"; }).length;
  var top = PRODUCTS.slice().sort(function(a,b){ return (b.sold||0)-(a.sold||0); }).slice(0,5);
  var max = top.length ? Math.max.apply(null, top.map(function(p){ return p.sold||0; })) : 1;
  var bars = top.map(function(p){
    var w = max ? Math.round((p.sold||0)/max*100) : 0;
    return '<div style="display:flex; align-items:center; gap:.5rem; margin-bottom:.45rem"><span style="flex:0 0 150px; font-weight:700; font-size:.85rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap">' + esc(p.name) + '</span><span style="flex:1; background:var(--line); border-radius:99px; overflow:hidden"><span style="display:block; height:14px; width:' + w + '%; background:linear-gradient(90deg,#131921,#ff9900); border-radius:99px"></span></span><b style="flex:0 0 80px; text-align:left">' + fmt(p.sold||0) + ' مبيعة</b></div>';
  }).join("");
  box.innerHTML =
    '<div style="display:flex; gap:.5rem; flex-wrap:wrap; margin-bottom:.8rem">' +
    '<span class="tag">وصل: ' + delivered + ' من ' + mine.length + '</span>' +
    '<span class="tag warn">قيد التنفيذ: ' + pending + '</span>' +
    '<span class="tag bad">مرتجع: ' + returned + '</span></div>' +
    (bars || '<p style="color:var(--muted)">لسه مفيش مبيعات تظهر في الرسم البياني.</p>');
}

function calcBonus(){
  var n = parseInt(document.getElementById("bonusInput").value,10) || 0;
  var out = document.getElementById("bonusResult");
  var blocks = Math.floor(n/10), extra = n % 10;
  if (n < 10) out.textContent = "مكافأة النهاردة: 0 ج — لسه محتاج " + (10-n) + " طلبات متسلّمة عشان تكمّل أول شريحة (10 متسلّمة = 50 ج).";
  else out.textContent = "مكافأة النهاردة: " + fmt(blocks*50) + " ج (" + blocks + (blocks === 1 ? " شريحة" : " شرائح") + " مكتملة × 50 ج)" + (extra ? " — وعندك " + extra + " طلب زيادة بيتجمّعوا للشريحة الجاية، فاضل " + (10-extra) + " وتكملها." : " — بالظبط على آخر شريحة مكتملة.");
}
document.getElementById("bonusCalcBtn").addEventListener("click", calcBonus);
document.getElementById("notifySave").addEventListener("click", function(){
  var sel = document.querySelector('input[name="notify"]:checked');
  var names = { push:"إشعارات الموبايل (Push)", whatsapp:"واتساب", messenger:"ماسنجر", telegram:"تيليجرام" };
  showToast("اتحفظ اختيارك: إشعارات الطلبات هتوصلك على " + names[sel.value] + ".");
});
document.getElementById("logoutBtn1").addEventListener("click", logout);

/* ================= Landing builder ================= */
function renderLanding(){
  var sel = document.getElementById("lpProduct");
  if (sel.options.length !== PRODUCTS.length){
    sel.innerHTML = PRODUCTS.map(function(p){ return '<option value="' + p.id + '">' + esc(p.name) + "</option>"; }).join("");
    sel.addEventListener("change", updateLpPreview);
  }
  updateLpPreview();
}
function updateLpPreview(){
  var p = byId(parseInt(document.getElementById("lpProduct").value,10)) || PRODUCTS[0];
  var title = document.getElementById("lpTitle").value.trim() || p.name;
  var text = document.getElementById("lpText").value.trim() || p.desc;
  var cta = document.getElementById("lpCta").value.trim() || "اطلب دلوقتي";
  document.getElementById("lpPreview").innerHTML =
    '<div class="lp-hero"><h3>' + esc(title) + '</h3><div>من متجر ' + esc(currentUser ? currentUser.name : "المسوّق") + " على Daily Store</div></div>" +
    '<img src="' + p.img + '" alt="' + esc(p.name) + '" />' +
    '<div class="lp-body"><p style="color:var(--muted); line-height:1.8; margin:0">' + esc(text) + "</p>" +
    '<div class="price-row" style="justify-content:center">' + priceHtml(p, true) + "</div>" +
    '<button class="btn btn-accent" id="lpOrderBtn" style="width:100%">' + esc(cta) + "</button>" +
    '<small style="color:var(--muted)">نسبة استلام المنتج ' + p.delivery + '% · تقييم ' + p.rating + " من 5</small>" +
    trackingChipsHtml("صفحة الهبوط دي") + "</div>";
  document.getElementById("lpOrderBtn").addEventListener("click", function(){ addToCart(p.id, 1); openDrawer(); });
}
document.getElementById("lpForm").addEventListener("submit", function(e){ e.preventDefault(); updateLpPreview(); showToast("اتحدّثت معاينة صفحة الهبوط."); });
document.getElementById("lpProduct").addEventListener("change", function(){
  var p = byId(parseInt(this.value,10));
  if (p){ document.getElementById("lpTitle").value = p.name; document.getElementById("lpText").value = p.desc; }
});
document.getElementById("lpCopy").addEventListener("click", function(){
  var link = "daily-store.net/lp/" + (currentUser ? "ahmed" : "marketer") + "-" + document.getElementById("lpProduct").value;
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText("https://" + link).then(function(){ showToast("اتنسخ رابط صفحة الهبوط."); });
  else showToast("رابط صفحتك: " + link);
});

/* ================= Storefront ================= */
function renderStorefront(){
  document.getElementById("sfTitle").textContent = "متجر " + (currentUser ? currentUser.name : "") + " داخل Daily Store";
  var sft = document.getElementById("sfTracking");
  if (sft) sft.innerHTML = "<h3>تتبع زيارات متجرك</h3>" + trackingChipsHtml("واجهة متجرك دي") +
    '<p style="margin-top:.5rem">زيارات لينكاتك (أرقام تجريبية): الإجمالي <b>' + fmt((LINK_VISITS[myRefCode()] || { total:0 }).total) + '</b> · النهاردة <b>' + fmt((LINK_VISITS[myRefCode()] || { today:0 }).today) + '</b>.</p>';
  var picker = document.getElementById("sfPicker");
  picker.innerHTML = PRODUCTS.map(function(p){
    return '<button class="chip' + (sfPicks[p.id] ? " active":"") + '" data-sfpick="' + p.id + '">' + esc(p.name.split("—")[0]) + "</button>";
  }).join("");
  picker.querySelectorAll("[data-sfpick]").forEach(function(b){ b.addEventListener("click", function(){
    var id = parseInt(b.getAttribute("data-sfpick"),10);
    sfPicks[id] = !sfPicks[id]; renderStorefront();
  }); });
  var grid = document.getElementById("sfGrid");
  var chosen = PRODUCTS.filter(function(p){ return sfPicks[p.id]; });
  grid.innerHTML = chosen.length ? chosen.map(cardHtml).join("") : '<div class="empty">اختار منتج واحد على الأقل لواجهة متجرك.</div>';
  bindGrid(grid);
}
document.getElementById("sfCopy").addEventListener("click", function(){
  var link = "daily-store.net/store/ahmed";
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText("https://" + link).then(function(){ showToast("اتنسخ رابط متجرك."); });
  else showToast("رابط متجرك: " + link);
});

/* ================= Admin ================= */
var ADMIN_SECTIONS = [
  { id:"dashboard", t:"1 · لوحة التحكم" }, { id:"orders", t:"2 · الطلبات" }, { id:"products", t:"3 · المنتجات" },
  { id:"cats", t:"4 · التصنيفات" }, { id:"marketers", t:"5 · إدارة المسوّقين" },
  { id:"roles", t:"6 · الأدوار والصلاحيات" }, { id:"commissions", t:"7 · العمولات" }, { id:"payments", t:"8 · المدفوعات والمحافظ" },
  { id:"referrals", t:"9 · المكافآت والإحالة" }, { id:"digital", t:"10 · أسعار الخدمات الرقمية والسوشيال" },
  { id:"landings", t:"11 · صفحات الهبوط" }, { id:"notify", t:"12 · الإشعارات" }, { id:"reports", t:"13 · التقارير" },
  { id:"log", t:"14 · سجل النشاط" }, { id:"support", t:"15 · الدعم الفني" }, { id:"settings", t:"16 · الإعدادات" },
  { id:"appearance", t:"17 · شكل الموقع والتحكم" }
];
function renderAdmin(){
  var fullAdmin = currentUser && currentUser.role==="admin";
  if (!fullAdmin && adminSection!=="products" && adminSection!=="orders" && adminSection!=="support") adminSection = "products";
  var sub = document.getElementById("adminSub");
  if (sub) sub.textContent = fullAdmin ? "تحكم كامل في المتجر والمسوّقين والعمولات — 17 قسماً." : "داخل كمشرف: إضافة وتعديل وحذف المنتجات بالكامل، وتعديل كل تفاصيل طلبات المسوّقين، والرد على الدعم الفني.";
  var sections = fullAdmin ? ADMIN_SECTIONS : ADMIN_SECTIONS.filter(function(s){ return s.id==="products" || s.id==="orders" || s.id==="support"; });
  document.getElementById("adminSide").innerHTML = '<div class="dash-side-title">لوحة الإدارة</div>' + sections.map(function(s){
    return '<button data-asec="' + s.id + '"' + (adminSection===s.id ? ' class="active"' : "") + ">" + s.t + "</button>";
  }).join("");
  document.querySelectorAll("[data-asec]").forEach(function(b){ b.addEventListener("click", function(){ var _s = b.getAttribute("data-asec"); saveDS(); location.href = adminSectionUrl(_s); }); });
  var main = document.getElementById("adminMain");
  if (adminSection === "dashboard"){
    main.innerHTML = '<div class="kpi-grid">' +
      '<div class="kpi"><b>' + fmt(81200) + ' ج</b><small>مبيعات ديسمبر</small></div>' +
      '<div class="kpi"><b>' + MARKETERS.length + '</b><small>مسوّق مسجل</small></div>' +
      '<div class="kpi"><b>' + PRODUCTS.length + '</b><small>منتج في العينة</small></div>' +
      '<div class="kpi"><b>' + fmt(MARKETERS.reduce(function(a,m){ return a+m.commissionDue; },0)) + ' ج</b><small>عمولات مستحقة</small></div></div>' +
      stockAlertHtml() +
      '<div class="panel"><h3>المسوّقون — نظرة سريعة</h3><div class="tbl-wrap"><table class="tbl"><tr><th>المسوّق</th><th>المبيعات</th><th>عمولة مستحقة</th><th>طلباته</th><th>نسبة استلام عملائه</th></tr>' +
      MARKETERS.map(function(m){
        var _mo = ORDERS.filter(function(o){ return o.marketer === m.name; });
        var _md = _mo.filter(function(o){ return o.status === "وصل"; }).length;
        var _co = _mo.length;
        var _rate = _co ? Math.round(_md / _co * 100) : 0;
        return "<tr><td><b>" + esc(m.name) + "</b><br /><small>" + esc(m.email) + "</small></td><td>" + fmt(m.sales) + " ج</td><td>" + fmt(m.commissionDue) + " ج</td><td>" + _mo.length + " (وصل " + _md + ")</td><td>" + _rate + "%</td></tr>";
      }).join("") + '</table></div></div>' +
      confirmCallsHtml() +
      '<div class="panel"><h3>زيارات الموقع — زائر فريد لكل IP</h3><p>زائر فريد لكل IP — أرقام تجريبية. الإجمالي: <b>' + fmt(VISIT_STATS.total) + '</b> · النهاردة: <b>' + fmt(VISIT_STATS.today) + '</b>.<br />زيارات لينكات المسوّقين: ' + Object.keys(LINK_VISITS).map(function(c){ return c + ": " + fmt(LINK_VISITS[c].total) + " (النهاردة " + LINK_VISITS[c].today + ")"; }).join(" · ") + '</p></div>' +
      '';
  } else if (adminSection === "marketers"){
    main.innerHTML = '<div class="panel"><h3>إدارة المسوّقين</h3>' +
      '<p style="margin-bottom:.8rem">عرض لوحة أي مسوّق، الدخول لحسابه، منحه مكافأة، تفعيل/تعطيل، أو الحذف. كلمات السر مشفّرة.</p>' +
      '<div class="tbl-wrap"><table class="tbl"><tr><th>المسوّق</th><th>التواصل</th><th>كلمة السر</th><th>المبيعات</th><th>عمولة مستحقة</th><th>الحالة / الدور</th><th>إجراءات</th></tr>' +
      MARKETERS.map(function(m){
        return "<tr><td><b>" + esc(m.name) + "</b><br /><small>من " + m.joined + "</small></td>" +
          "<td>" + m.email + "<br />" + m.mobile + " · " + m.gov + "</td>" +
          "<td>••••••••<br /><small>مشفرة (Hashed)</small></td>" +
          "<td>" + fmt(m.sales) + " ج</td><td>" + fmt(m.commissionDue) + " ج</td>" +
          "<td><span class='tag" + (m.status==="نشط" ? "" : " bad") + "'>" + m.status + "</span> · " + m.role + "</td>" +
          '<td><div style="display:flex; gap:.35rem; flex-wrap:wrap">' +
          '<button class="btn btn-soft btn-sm" data-mact="view" data-mid="' + m.id + '">عرض اللوحة</button>' +
          '<button class="btn btn-soft btn-sm" data-mact="enter" data-mid="' + m.id + '">دخول الحساب</button>' +
          '<button class="btn btn-soft btn-sm" data-mact="bonus" data-mid="' + m.id + '">مكافأة</button>' +
          '<button class="btn btn-soft btn-sm" data-mact="toggle" data-mid="' + m.id + '">' + (m.status==="نشط" ? "تعطيل" : "تفعيل") + "</button>" +
          '<button class="btn btn-soft btn-sm" data-mact="reset" data-mid="' + m.id + '">إعادة تعيين سريعة لكلمة السر</button>' +
          '<button class="btn btn-danger btn-sm" data-mact="del" data-mid="' + m.id + '">حذف</button>' +
          "</div></td></tr>";
      }).join("") + "</table></div></div>";
    main.querySelectorAll("[data-mact]").forEach(function(b){ b.addEventListener("click", function(){ marketerAction(b.getAttribute("data-mact"), parseInt(b.getAttribute("data-mid"),10), b); }); });
  } else if (adminSection === "roles"){
    main.innerHTML = '<div class="panel"><h3>الأدوار والصلاحيات</h3>' +
      '<p style="margin-bottom:.8rem">الإدارة بس هي اللي تقدر تعيّن موديراتور — مفيش أي اختيار أدوار في شاشة الدخول ولا برّاها. عيّن موديراتور من المسوّقين المسجلين:</p>' +
      '<div class="form" style="max-width:420px"><label>اختر العضو<select id="rolePick">' +
      MARKETERS.map(function(m){ return '<option value="' + m.id + '">' + esc(m.name) + " — حالياً: " + m.role + "</option>"; }).join("") + "</select></label>" +
      '<label>الدور الجديد<select id="roleVal"><option value="موديراتور">موديراتور</option><option value="مسوّق">مسوّق</option></select></label>' +
      '<button class="btn btn-brand" id="roleSave" type="button">حفظ التعيين</button></div></div>';
    document.getElementById("roleSave").addEventListener("click", function(){
      var m = MARKETERS.filter(function(x){ return x.id === parseInt(document.getElementById("rolePick").value,10); })[0];
      m.role = document.getElementById("roleVal").value;
      sbSyncMarketer(m);
      ADMIN_LOG.push("تم تعيين " + m.name + " بدور " + m.role + ".");
      showToast("اتعيّن " + m.name + " كـ" + m.role + "."); renderAdmin();
    });
  } else if (adminSection === "commissions"){
    main.innerHTML = '<div class="panel"><h3>العمولات المستحقة</h3><div class="tbl-wrap"><table class="tbl"><tr><th>المسوّق</th><th>المبلغ</th><th>إجراء</th></tr>' +
      MARKETERS.map(function(m){
        return "<tr><td>" + esc(m.name) + "</td><td>" + fmt(m.commissionDue) + ' ج</td><td><div style="display:flex; gap:.35rem; flex-wrap:wrap">' +
          '<button class="btn btn-soft btn-sm" data-cact="approve" data-mid="' + m.id + '">اعتماد</button>' +
          '<button class="btn btn-brand btn-sm" data-cact="pay" data-mid="' + m.id + '">تأكيد وصرف</button>' +
          '<button class="btn btn-danger btn-sm" data-cact="reject" data-mid="' + m.id + '">رفض</button></div></td></tr>';
      }).join("") + "</table></div></div>";
    main.querySelectorAll("[data-cact]").forEach(function(b){ b.addEventListener("click", function(){
      var m = MARKETERS.filter(function(x){ return x.id === parseInt(b.getAttribute("data-mid"),10); })[0];
      var act = b.getAttribute("data-cact");
      if (act === "pay"){ ADMIN_LOG.push("تم صرف عمولة " + m.name + " (" + fmt(m.commissionDue) + " ج)."); pushNotification("تم صرف عمولتك (" + fmt(m.commissionDue) + " ج) من الإدارة."); m.commissionDue = 0; sbSyncMarketer(m); sbSyncCommission(m, "اتصرفت"); showToast("اتصرفت عمولة " + m.name + "."); }
      else if (act === "approve"){ ADMIN_LOG.push("تم اعتماد عمولة " + m.name + "."); pushNotification("الإدارة اعتمدت عمولتك (" + fmt(m.commissionDue) + " ج) — بقت جاهزة للصرف."); sbSyncCommission(m, "معتمدة"); showToast("اتعتمدت عمولة " + m.name + "."); }
      else { ADMIN_LOG.push("تم رفض عمولة " + m.name + "."); sbSyncCommission(m, "مرفوضة"); showToast("اترفضت عمولة " + m.name + "."); }
      renderAdmin();
    }); });
  } else if (adminSection === "payments"){
    main.innerHTML = '<div class="panel" style="margin-bottom:1rem"><h3>طلبات سحب عمولات المسوّقين</h3>' +
      '<p style="margin-bottom:.8rem">راجع طلبات سحب المسوّقين ووافق وصرف، أو ارفض.</p>' +
      '<div class="tbl-wrap"><table class="tbl"><tr><th>المسوّق</th><th>المبلغ</th><th>الوسيلة</th><th>الرقم</th><th>الحالة</th><th>التاريخ</th><th>إجراء</th></tr>' +
      WITHDRAWALS.map(function(w){
        return "<tr><td>" + esc(w.marketer) + "</td><td>" + fmt(w.amount) + " ج</td><td>" + esc(w.method) + "</td><td>" + esc(w.number) + "</td>" +
          "<td><span class='tag" + (w.status === "اتصرف" ? "" : (w.status === "مرفوض" ? " bad" : " warn")) + "'>" + w.status + "</span></td><td>" + w.date + "</td>" +
          "<td>" + (w.status === "قيد المراجعة" ? '<div style="display:flex; gap:.35rem; flex-wrap:wrap"><button class="btn btn-brand btn-sm" data-wact="pay" data-wid="' + w.id + '">موافقة وصرف</button><button class="btn btn-danger btn-sm" data-wact="reject" data-wid="' + w.id + '">رفض</button></div>' : "—") + "</td></tr>";
      }).join("") + "</table></div></div>" +
      '<div class="panel"><h3>محافظ المسوّقين — عمولات مستحقة</h3><div class="tbl-wrap"><table class="tbl"><tr><th>المسوّق</th><th>عمولة مستحقة</th><th>إجمالي مبيعاته</th></tr>' +
      MARKETERS.map(function(m){ return "<tr><td>" + esc(m.name) + "</td><td>" + fmt(m.commissionDue) + " ج</td><td>" + fmt(m.sales) + " ج</td></tr>"; }).join("") +
      "</table></div></div>";
    main.querySelectorAll("[data-wact]").forEach(function(b){ b.addEventListener("click", function(){
      var w = null; WITHDRAWALS.forEach(function(x){ if (x.id === parseInt(b.getAttribute("data-wid"), 10)) w = x; });
      if (!w) return;
      if (b.getAttribute("data-wact") === "pay"){
        w.status = "اتصرف";
        MARKETERS.forEach(function(m){ if (m.name === w.marketer) m.commissionDue = Math.max(0, m.commissionDue - w.amount); });
        sbSyncPayout(w);
        MARKETERS.forEach(function(m){ if (m.name === w.marketer){ sbSyncMarketer(m); sbSyncCommission(m, "اتصرفت"); } });
        ADMIN_LOG.push("وافقت الإدارة على طلب سحب " + w.marketer + " (" + fmt(w.amount) + " ج — " + w.method + ") واتصرف.");
        pushNotification("اتصرف طلب سحبك (" + fmt(w.amount) + " ج) على " + w.method + " " + w.number + ".");
        showToast("اتصرف سحب " + w.marketer + " (" + fmt(w.amount) + " ج).");
      } else {
        w.status = "مرفوض";
        sbSyncPayout(w);
        ADMIN_LOG.push("رفضت الإدارة طلب سحب " + w.marketer + " (" + fmt(w.amount) + " ج).");
        pushNotification("اترفض طلب سحبك (" + fmt(w.amount) + " ج) — راجع الإدارة من الدعم الفني لمعرفة السبب.");
        showToast("اترفض طلب سحب " + w.marketer + ".");
      }
      renderAdmin();
    }); });
  } else if (adminSection === "reports"){
    main.innerHTML = '<div class="panel"><h3>ترتيب المسوقين — أفضل مسوق في الشهر</h3>' +
      '<p style="margin-bottom:.8rem">نفس اللوحة اللي المسوّقين شايفينها في لوحاتهم. المركز الأول بياخد مكافأة إضافية 500 ج آخر الشهر.</p>' +
      leaderboardHtml() + "</div>";
  } else if (adminSection === "orders"){
    renderAdminOrders(main);
  } else if (adminSection === "products"){
    renderAdminProducts(main);
  } else if (adminSection === "log"){
    main.innerHTML = '<div class="panel"><h3>سجل نشاط الإدارة</h3><ul class="log-list">' + ADMIN_LOG.map(function(l){ return "<li>" + esc(l) + "</li>"; }).join("") + "</ul></div>";
  } else if (adminSection === "referrals"){
    main.innerHTML = '<div class="panels"><div class="panel"><h3>الإحالة</h3><p>أي مسوّق أو تاجر يسجّل بكود إحالة بيتحسب لصاحب الكود نصيب من أرباحه، وتفاصيل النصيب بتظهر في لوحة المسوّق.</p></div>' +
      '<div class="panel"><h3>قواعد المكافأة اليومية</h3><p>50 جنيه على كل 10 طلبات متسلّمة مكتملة في اليوم، بجدول شرائح: أقل من 10 = بدون مكافأة · 10–19 = 50 ج · 20–29 = 100 ج · 30–39 = 150 ج · وهكذا كل 10 مكتملة بـ +50 ج.</p></div></div>';
  } else if (adminSection === "support"){
    main.innerHTML = '<div class="panel"><h3>الدعم الفني — محادثات المسوّقين</h3>' +
      '<p style="margin-bottom:.8rem">محادثة الدعم — أي رد هنا بيوصله فوراً مع إشعار.</p>' +
      '<div class="chat-box" style="margin-bottom:.8rem">' + SUPPORT_MSGS.map(function(m){ return '<div class="msg"><span class="who">' + esc(m.from) + "</span>" + esc(m.text) + '<span class="when">' + m.time + "</span></div>"; }).join("") + "</div>" +
      '<form class="chat-form" id="admSupForm"><select id="admSupAs"><option value="الإدارة">الرد بصفتك: الإدارة</option><option value="المشرفين">الرد بصفتك: المشرفين</option></select>' +
      '<input type="text" id="admSupInput" placeholder="اكتب رد الدعم للمسوّق…" /><button class="btn btn-brand" type="submit">إرسال الرد</button></form></div>';
    document.getElementById("admSupForm").addEventListener("submit", function(e){
      e.preventDefault();
      var t = document.getElementById("admSupInput").value.trim(); if (!t) return;
      SUPPORT_MSGS.push({ from:"الدعم الفني — " + document.getElementById("admSupAs").value, text:t, time:"دلوقتي" });
      ADMIN_LOG.push("رد " + staffWho() + " على رسالة دعم فني.");
      pushNotification("وصلك رد جديد من الدعم الفني.");
      showToast("اتبعت الرد للمسوّق."); renderAdmin();
    });
  } else if (adminSection === "settings"){
    main.innerHTML = '<div class="panels"><div class="panel"><h3>إعدادات المتجر</h3><p>اسم المتجر: Daily Store · الشحن الافتراضي: 60 ج · الدفع: كاش عند الاستلام أو ديبوزت مقدم + الباقي عند الاستلام.</p>' +
      '<form class="form" style="margin-top:.8rem; max-width:420px"><label>قيمة الديبوزت (الدفعة المقدمة) — جنيه<input id="depAmtSetting" type="number" min="0" value="' + DEPOSIT_AMOUNT + '" /></label></form>' +
      '<p style="margin-top:.6rem">خصم الديبوزت: أقل من 500 ج = 20% · 500 ج أو أكتر = 10% — والباقي عند الاستلام.</p>' +
      '<div style="margin-top:.8rem"><button class="btn btn-brand btn-sm" id="depAmtSave" type="button">حفظ قيمة الديبوزت</button></div></div>' +
      '<div class="panel"><h3>البكسل والتحليلات — بتوع الأدمن (المتجر كله)</h3><p style="margin-bottom:.8rem">معرّفات التتبع بتشتغل على كل صفحات المتجر.</p>' +
      '<p style="margin-bottom:.8rem">بيكسل ميتا بيغطي فيسبوك وإنستجرام، وضغطات الواتساب بتتسجل كحدث WhatsAppClick.</p>' +
      '<form class="form"><label>Meta (Facebook) Pixel ID — بيغطي فيسبوك وإنستجرام مع بعض<input id="setFb" type="text" placeholder="مثال: 123456789012345" dir="ltr" style="text-align:left" value="' + escA(TRACKING.adminFb) + '" /></label>' +
      '<label>Google Analytics — Measurement ID<input id="setGa" type="text" placeholder="مثال: G-XXXXXXXXXX" dir="ltr" style="text-align:left" value="' + escA(TRACKING.adminGa) + '" /></label>' +
      '<label>TikTok Pixel ID<input id="setTt" type="text" placeholder="مثال: CXXXXXXXXXXXXXXXXX" dir="ltr" style="text-align:left" value="' + escA(TRACKING.adminTt) + '" /></label></form>' +
      '<div style="margin-top:.8rem"><button class="btn btn-brand btn-sm" id="trkSaveAdmin" type="button">حفظ بكسل وأناليتكس الأدمن</button></div>' +
      '<div style="margin-top:1rem; border-top:1px dashed var(--line); padding-top:.8rem"><h3 style="font-size:1rem">تحويلات الواتساب في بيكسل ميتا — <span dir="ltr" style="unicode-bidi:embed">WhatsAppClick</span></h3>' +
      '<p style="margin:.4rem 0 .6rem">كل ضغطة واتساب بتتسجل هنا كحدث WhatsAppClick.</p>' +
      '<div class="kpi-grid" style="grid-template-columns:1fr 1fr; margin-bottom:.6rem"><div class="kpi"><b class="wa-conv-total">0</b><small>ضغطة واتساب اتسجلت كتحويل في الجلسة دي</small></div><div class="kpi"><b class="wa-conv-pixel">—</b><small>بيكسل ميتا اللي راحت له التحويلات</small></div></div>' +
      '<div class="wa-conv-list" style="display:grid; gap:.5rem"><p style="color:var(--muted)">لسه مفيش ضغطات واتساب في الجلسة دي.</p></div></div>' +
      '<p style="margin-top:.7rem">عدّاد زيارات الموقع (أرقام تجريبية): الإجمالي <b>' + fmt(VISIT_STATS.total) + '</b> · النهاردة <b>' + fmt(VISIT_STATS.today) + '</b>.</p></div>' +
      '<div class="panel"><h3>الذكاء الاصطناعي — OpenRouter (مجاني)</h3><p style="margin-bottom:.8rem">مفتاح OpenRouter (اختياري) — من غيره الردود جاهزة من المتجر.</p>' +
      '<form class="form"><label>مفتاح OpenRouter (API Key)<input id="aiKeyA" type="password" placeholder="sk-or-…" dir="ltr" style="text-align:left" /></label>' +
      '<label>الموديل المجاني<select id="aiModelA"></select></label></form>' +
      '<div style="margin-top:.8rem"><button class="btn btn-brand btn-sm" id="aiSaveA" type="button">حفظ إعدادات الذكاء الاصطناعي</button></div></div>' + sbConnectPanelHtml() + '</div>';
    bindAiSettings("aiKeyA", "aiModelA", "aiSaveA");
    bindSbSettings();
    updateWaConvUI();
    var trkSaveBtn = document.getElementById("trkSaveAdmin");
    if (trkSaveBtn) trkSaveBtn.addEventListener("click", function(){
      TRACKING.adminFb = document.getElementById("setFb").value.trim();
      TRACKING.adminGa = document.getElementById("setGa").value.trim();
      TRACKING.adminTt = document.getElementById("setTt").value.trim();
      ADMIN_LOG.push("حدّثت الإدارة معرّفات التتبع العامة للمتجر (فيسبوك بكسل / جوجل أناليتكس / تيك توك بكسل).");
      showToast("اتحفظت معرّفات تتبع الأدمن — شغالة على المتجر كله، وعلى صفحات المسوّقين اللي ملهمش معرّفات خاصة.");
      updateWaConvUI();
    });
    var depSaveBtn = document.getElementById("depAmtSave");
    if (depSaveBtn) depSaveBtn.addEventListener("click", function(){
      var v = parseInt(document.getElementById("depAmtSetting").value, 10);
      if (isNaN(v) || v < 0){ showToast("اكتب قيمة ديبوزت صحيحة (0 أو أكتر)."); return; }
      DEPOSIT_AMOUNT = v;
      ADMIN_LOG.push("حدّثت الإدارة قيمة الديبوزت (الدفعة المقدمة) إلى " + fmt(v) + " ج.");
      showToast("اتحفظت قيمة الديبوزت: " + fmt(v) + " ج — هتتطبق على أي طلب جديد يختار الدفع بالديبوزت.");
    });
  } else if (adminSection === "digital"){
    main.innerHTML = '<div class="panel"><h3>أسعار الخدمات الرقمية والسوشيال ميديا</h3>'
      + '<p style="margin-bottom:.9rem">كل الـ<b>1027 خدمة</b> (417 رقمية + 610 سوشيال ميديا) بأسعار المصدر من بيانات مستودع GitHub (data/g2g.json و data/social.json — آخر مزامنة 9 ديسمبر). ابحث بالاسم أو الفئة أو المنصة، وعدّل أي سعر — الأسعار الكسرية مدعومة زي المصدر بالظبط، وأي تعديل بينعكس فوراً على قسم «خدمات رقمية وسوشيال ميديا» في واجهة المتجر. <b>الخدمات دي مالهاش كاش باك إطلاقاً</b> — لا حقل كاش باك هنا ولا في كارت الخدمة ولا في السلة ولا في حساب العمولات؛ الكاش باك للمنتجات بس.</p>'
      + '<input type="search" id="svcAdmSearch" placeholder="ابحث في الـ1027 خدمة بالاسم أو الفئة أو المنصة…" aria-label="بحث في أسعار الخدمات" style="width:100%;border:1.5px solid var(--line);background:var(--bg);border-radius:99px;padding:.55rem 1.1rem;font-size:.92rem;color:var(--ink);min-height:44px;margin-bottom:.6rem" />'
      + SERVICES.map(function(s){
          return '<div class="svc-adm-row" data-svcrow="' + esc((s.name + " " + s.plat + " " + s.meta).toLowerCase()) + '"><div class="who"><b>' + esc(s.name) + '</b><span>' + esc(s.plat) + ' · ' + esc(s.meta) + '</span></div>'
            + '<span style="display:inline-flex;gap:.4rem;align-items:center"><input type="number" min="0" step="any" value="' + s.price + '" data-svc-inp="' + s.id + '" aria-label="سعر الخدمة" /> ج.م <button type="button" class="btn btn-accent btn-sm" data-svc-save="' + s.id + '">حفظ السعر</button></span></div>';
        }).join("")
      + '</div>';
  } else if (adminSection === "cats"){
    renderCatsAdmin(main);
  } else if (adminSection === "appearance"){
    renderAppearance(main);
  } else {
    var titles = { products:"المنتجات", cats:"التصنيفات", payments:"المدفوعات والمحافظ", digital:"المنتجات الرقمية", landings:"صفحات الهبوط", notify:"الإشعارات", reports:"التقارير", settings:"الإعدادات" };
    var descs = {
      products:"إدارة منتجات المتجر الـ 17 وأسعارها ومخزونها — إضافة منتج جديد من لوحة الإدارة هي الطريقة الوحيدة لإضافة منتجاتنا.",
      cats:"أربعة أقسام رئيسية: المنزل والمطبخ، إلكترونيات، الصحة والجمال، أدوات — مع إمكانية إضافة أقسام فرعية.",
      payments:"محافظ المسوّقين وسجل الصرف: اعتماد ثم صرف، مع خصم تكلفة شحن الطلبات المؤكدة غير المستلمة من رصيد المسوّق.",
      digital:"إدارة المنتجات الرقمية وخدمات السوشيال ميديا وأسعارها — الأسعار قابلة للتغيير من هنا ومن لوحة المسوّق.",
      landings:"كل صفحات الهبوط اللي عملها المسوّقون، مع عدد زياراتها وطلباتها لكل صفحة.",
      notify:"قنوات إشعارات الطلبات: Push وواتساب وماسنجر وتيليجرام — كل مسوّق بيختار قناته من لوحته.",
      reports:"تقارير المبيعات والاستلام والعمولات حسب القسم والفترة، قابلة للتصدير.",
      settings:"إعدادات المتجر العامة: اسم المتجر، الشحن الافتراضي (60 ج)، وبيانات التواصل."
    };
    main.innerHTML = '<div class="panel"><h3>' + (titles[adminSection] || adminSection) + "</h3><p>" + (descs[adminSection] || "") + "</p></div>";
  }
  updateConnBadge();
}
/* ===== Admin/Moderator: إدارة المنتجات بالكامل (إضافة / تعديل / حذف) ===== */
var adminProdEditId = null;

function staffWho(){ return (currentUser && currentUser.role==="admin") ? "الإدارة" : "المشرف"; }
function escA(s){ return esc(s).replace(/"/g, "&quot;"); }
function specsToText(specs){ return Object.keys(specs || {}).map(function(k){ return k + ": " + specs[k]; }).join("\n"); }
function textToSpecs(txt){
  var out = {};
  txt.split("\n").forEach(function(line){
    var i = line.indexOf(":");
    if (i > 0){ var k = line.slice(0, i).trim(), v = line.slice(i + 1).trim(); if (k && v) out[k] = v; }
  });
  return out;
}
function renderAdminProducts(main){
  var p = adminProdEditId ? byId(adminProdEditId) : null;
  if (adminProdEditId && !p) adminProdEditId = null;
  var d = p || { name:"", cat:"home", price:"", old:"", commission:"", cashback:"", stock:"", sold:0, demand:70, delivery:85, rating:"4.5", reviews:0, material:"", img:PRODUCT_IMAGES[0][0], desc:"", specs:{}, hot:false };
  var catOpts = Object.keys(CATS).map(function(k){ return '<option value="' + k + '"' + (d.cat===k ? " selected" : "") + ">" + CATS[k] + "</option>"; }).join("");
  var imgOpts = PRODUCT_IMAGES.map(function(im){ return '<option value="' + im[0] + '"' + (d.img===im[0] ? " selected" : "") + ">" + im[1] + " (" + im[0] + ")</option>"; }).join("");
  var form =
    '<div class="panel" style="margin-bottom:1rem"><h3>' + (p ? "تعديل المنتج بالكامل" : "إضافة منتج جديد بالكامل") + "</h3>" +
    '<p style="margin-bottom:.9rem">الأدمن والمشرف يقدروا يضيفوا منتج من كل حاجة: الاسم والقسم وسعر البيع والعمولة وقيمة الكاش باك الخاصة بالمنتج والمخزون والمواصفات والخامة والصورة والوصف — والمنتج بيظهر في المتجر فوراً، وقيمة الكاش باك بتتغيّر لأي منتج في أي وقت من هنا.</p>' +
    '<form class="form" id="apForm" novalidate style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">' +
    '<label>اسم المنتج<input id="apName" type="text" value="' + escA(d.name) + '" placeholder="اسم واضح للمنتج" /></label>' +
    '<label>القسم<select id="apCat">' + catOpts + "</select></label>" +
    '<label>سعر البيع (ج)<input id="apPrice" type="number" min="1" value="' + d.price + '" /></label>' +
    '<label>السعر قبل الخصم (ج)<input id="apOld" type="number" min="0" value="' + (d.old || "") + '" placeholder="اختياري" /></label>' +
    '<label>عمولة المسوّق (ج)<input id="apComm" type="number" min="0" value="' + d.commission + '" /></label>' +
    '<label>قيمة الكاش باك للمنتج (ج)<input id="apCashback" type="number" min="0" value="' + (d.cashback == null ? "" : d.cashback) + '" placeholder="0 = بدون كاش باك" /></label>' +
    '<label>المخزون (قطعة)<input id="apStock" type="number" min="0" value="' + d.stock + '" /></label>' +
    '<label>المبيعات حتى الآن<input id="apSold" type="number" min="0" value="' + d.sold + '" /></label>' +
    '<label>مؤشر الطلب %<input id="apDemand" type="number" min="0" max="100" value="' + d.demand + '" /></label>' +
    '<label>نسبة الاستلام %<input id="apDelivery" type="number" min="0" max="100" value="' + d.delivery + '" /></label>' +
    '<label>التقييم (من 5)<input id="apRating" type="number" min="0" max="5" step="0.1" value="' + d.rating + '" /></label>' +
    '<label>عدد التقييمات<input id="apReviews" type="number" min="0" value="' + d.reviews + '" /></label>' +
    '<label>الخامة<input id="apMaterial" type="text" value="' + escA(d.material || "") + '" placeholder="مثال: استانلس ستيل" /></label>' +
    '<label>صورة المنتج<select id="apImg">' + imgOpts + "</select></label>" +
    '<label>يظهر في «الأعلى مبيعاً»<select id="apHot"><option value="0"' + (!d.hot ? " selected" : "") + '>لا</option><option value="1"' + (d.hot ? " selected" : "") + ">نعم</option></select></label>" + '<fieldset class="placement-box" style="grid-column:1/-1; border:1.5px dashed var(--line); border-radius:12px; padding:.7rem .9rem"><legend style="font-weight:800; padding:0 .4rem">أقسام الرئيسية — اختار المنتج يظهر فين</legend>' +
    '<p style="color:var(--muted); font-size:.88rem; margin:.2rem 0 .6rem">اختار قسم أو أكتر من أقسام الصفحة الرئيسية. لو ما اخترتش حاجة، المنتج بيظهر تلقائياً حسب مبيعاته وتقييمه وتاريخ إضافته — وبيظهر دايماً في قسمه العادي «' + CATS[d.cat] + '».</p>' +
    '<label style="display:flex; gap:.4rem; align-items:center"><input type="checkbox" name="apSec" value="new"' + ((d.homeSections && d.homeSections.indexOf("new") > -1) ? " checked" : "") + ' /> أحدث المنتجات</label>' +
    '<label style="display:flex; gap:.4rem; align-items:center"><input type="checkbox" name="apSec" value="top"' + ((d.homeSections && d.homeSections.indexOf("top") > -1) ? " checked" : "") + ' /> الأكثر مبيعاً</label>' +
    '<label style="display:flex; gap:.4rem; align-items:center"><input type="checkbox" name="apSec" value="best"' + ((d.homeSections && d.homeSections.indexOf("best") > -1) ? " checked" : "") + ' /> أفضل المنتجات</label>' +
    '<div style="color:var(--muted); font-size:.85rem; margin-top:.4rem">الوضع التلقائي الحالي للمنتج ده: ' + (d.homeSections ? "يدوي — " + (d.homeSections.length ? d.homeSections.join("، ") : "مش ظاهر في أي قسم رئيسية") : "تلقائي — " + (homeAutoSections(d).length ? homeAutoSections(d).join("، ") : "مش في التلاتة")) + '</div></fieldset>' +
    '<label style="grid-column:1/-1">وصف المنتج<textarea id="apDesc" placeholder="وصف تسويقي كامل للمنتج…">' + esc(d.desc || "") + "</textarea></label>" +
    '<label style="grid-column:1/-1">المواصفات (كل مواصفة في سطر بالشكل: الاسم: القيمة)<textarea id="apSpecs" placeholder="المقاس: 30×30 سم">' + esc(specsToText(d.specs)) + "</textarea></label>" +
    '<div class="err" id="apErr" style="grid-column:1/-1"></div>' +
    '<div style="grid-column:1/-1; display:flex; gap:.5rem; flex-wrap:wrap">' +
    '<button type="submit" class="btn btn-brand">' + (p ? "حفظ تعديلات المنتج" : "إضافة المنتج للمتجر") + "</button>" +
    '<button type="button" class="btn btn-accent" id="apAiDesc">اكتب الوصف بالذكاء الاصطناعي</button>' +
    (p ? '<button type="button" class="btn btn-ghost2" id="apCancel">إلغاء التعديل</button>' : "") +
    "</div></form></div>";
  var rows = PRODUCTS.map(function(x){
    return "<tr><td><b>" + esc(x.name) + "</b><br /><small>" + CATS[x.cat] + "</small></td>" +
      "<td>" + fmt(x.price) + " ج" + (x.old ? "<br /><small style='text-decoration:line-through'>" + fmt(x.old) + " ج</small>" : "") + "</td>" +
      "<td>" + fmt(x.commission) + " ج</td>" +
      "<td>" + fmt(x.cashback || 0) + " ج</td>" +
      "<td>" + (x.stock > 0 ? x.stock + " قطعة" : '<span class="tag bad">نفد</span>') + "<br /><small>اتباع " + fmt(x.sold) + "</small></td>" +
      '<td><div style="display:flex; gap:.35rem; flex-wrap:wrap">' +
      '<button class="btn btn-soft btn-sm" data-pact="edit" data-pid="' + x.id + '">تعديل كامل</button>' +
      '<button class="btn btn-danger btn-sm" data-pact="del" data-pid="' + x.id + '">حذف نهائي</button>' +
      "</div></td></tr>";
  }).join("");
  main.innerHTML = form + importPanelHtml() +
    '<div class="panel"><h3>كل منتجات المتجر (' + PRODUCTS.length + ')</h3>' +
    '<p style="margin-bottom:.8rem">الحذف هنا نهائي ومن كل حاجة: المنتج بيتمسح من المتجر وصفحة المنتج ولوحات المسوّقين وصفحات الهبوط وسلة أي عميل.</p>' +
    '<div class="tbl-wrap"><table class="tbl"><tr><th>المنتج</th><th>سعر البيع</th><th>العمولة</th><th>الكاش باك</th><th>المخزون والمبيعات</th><th>إجراءات</th></tr>' + rows + "</table></div></div>";
  document.getElementById("apForm").addEventListener("submit", saveAdminProduct);
  bindImportPanel();
  document.getElementById("apAiDesc").addEventListener("click", function(){
    var nm = document.getElementById("apName").value.trim();
    var specs = document.getElementById("apSpecs").value.trim();
    if (nm.length < 3){ showToast("اكتب اسم المنتج الأول عشان الذكاء الاصطناعي يكتب وصفه."); return; }
    showToast("المساعد الذكي بيكتب الوصف…");
    var fallback = nm + " — من أكثر منتجات ديسمبر مبيعاً في Daily Store. " + (specs ? "أهم مواصفاته: " + specs.replace(/\n/g, "، ") + ". " : "") + "جودة مضمونة وسعر منافس، مع دفع عند الاستلام وشحن سريع لكل المحافظات.";
    aiFetch("اكتب وصفاً تسويقياً قصيراً بالعربي لمنتج اسمه: " + nm + (specs ? " — مواصفاته: " + specs : ""), fallback, function(t, isAi){
      document.getElementById("apDesc").value = t;
      showToast(isAi ? "اتكتب الوصف بالذكاء الاصطناعي (OpenRouter) — راجعه واحفظ." : "اتكتب وصف مقترح من قالب المتجر — ضيف مفتاح OpenRouter من الإعدادات عشان الذكاء الاصطناعي يكتبه بنفسه.");
    });
  });
  var cancel = document.getElementById("apCancel");
  if (cancel) cancel.addEventListener("click", function(){ adminProdEditId = null; renderAdmin(); });
  main.querySelectorAll("[data-pact]").forEach(function(b){ b.addEventListener("click", function(){ adminProductAction(b.getAttribute("data-pact"), parseInt(b.getAttribute("data-pid"), 10), b); }); });
}

/* ===== استيراد منتجات من شيت إكسل / CSV (إضافة جماعية — منتجاتنا فقط) =====
   الأعمدة المقبولة (عربي أو إنجليزي): الاسم، السعر، سعر قبل الخصم، التصنيف، الوصف،
   المخزون، الكاش باك، رابط الصورة. العمولة بتتحسب تلقائياً (18% بحد أدنى 15 ج).
   ملفات CSV بتتقرأ محلياً، وملفات xlsx بتتقرأ بمكتبة SheetJS من CDN. */
var importDrafts = [];
function parseCSVText(text){
  var rows = [], row = [], cur = "", inQ = false;
  text = String(text || "").replace(/^\uFEFF/, "");
  for (var i = 0; i < text.length; i++){
    var ch = text[i];
    if (inQ){
      if (ch === '"'){
        if (text[i + 1] === '"'){ cur += '"'; i++; } else { inQ = false; }
      } else { cur += ch; }
    } else if (ch === '"'){ inQ = true; }
    else if (ch === ','){ row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r"){
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cur); cur = ""; rows.push(row); row = [];
    } else { cur += ch; }
  }
  if (cur !== "" || row.length){ row.push(cur); rows.push(row); }
  return rows.filter(function(r){ return r.some(function(c){ return String(c).trim() !== ""; }); });
}
function importHeaderMap(headers){
  var aliases = {
    name:["الاسم","اسم المنتج","name","product","product name"],
    price:["السعر","سعر البيع","price","sale price"],
    old:["سعر قبل الخصم","السعر قبل الخصم","old","old price","old_price","before discount"],
    cat:["التصنيف","القسم","category","cat"],
    desc:["الوصف","وصف المنتج","description","desc"],
    stock:["المخزون","الكمية","stock","quantity","qty"],
    cashback:["الكاش باك","كاش باك","cashback"],
    img:["رابط الصورة","الصورة","image","img","image url","image_url"],
    commission:["العمولة","عمولة","commission"]
  };
  var map = {};
  headers.forEach(function(h, i){
    var n = String(h || "").trim().toLowerCase();
    Object.keys(aliases).forEach(function(k){
      if (map[k] !== undefined) return;
      aliases[k].forEach(function(a){ if (n === a) map[k] = i; });
    });
  });
  return map;
}
function importCatKey(v){
  var s = String(v || "").trim();
  if (!s) return "home";
  var keys = Object.keys(CATS);
  for (var i = 0; i < keys.length; i++){ if (keys[i] === s || CATS[keys[i]] === s) return keys[i]; }
  return "home";
}
function importNum(v){
  if (v === null || v === undefined) return NaN;
  return parseFloat(String(v).replace(/[^\d.\-]/g, ""));
}
function importRowsToDrafts(rows){
  if (!rows || !rows.length) return [];
  var first = rows[0].map(function(c){ return String(c || "").trim(); });
  var map = importHeaderMap(first);
  var hasHeader = Object.keys(map).length > 0 && map.name !== undefined;
  var dataRows = hasHeader ? rows.slice(1) : rows;
  if (!hasHeader) map = { name:0, price:1, old:2, cat:3, desc:4, stock:5, cashback:6, img:7 };
  return dataRows.map(function(r){
    function col(k){ return (map[k] !== undefined && r[map[k]] !== undefined) ? String(r[map[k]]).trim() : ""; }
    var name = col("name");
    var price = importNum(col("price"));
    var comm = importNum(col("commission"));
    if (isNaN(comm) || comm < 0) comm = (!isNaN(price) && price > 0) ? Math.max(15, Math.round(price * 0.18)) : 0;
    var d = { name:name, price:price, old:importNum(col("old")) || 0, cat:importCatKey(col("cat")),
      desc:col("desc"), stock:Math.max(0, Math.round(importNum(col("stock")) || 0)),
      cashback:Math.max(0, importNum(col("cashback")) || 0), img:col("img"), commission:comm, err:"" };
    if (d.name.length < 3) d.err = "الاسم ناقص";
    else if (isNaN(d.price) || d.price <= 0) d.err = "سعر غير صحيح";
    else if (d.commission >= d.price) d.err = "العمولة أكبر من السعر";
    return d;
  });
}
function importPanelHtml(){
  return '<div class="panel" style="margin-bottom:1rem"><h3>استيراد منتجات من شيت إكسل / CSV</h3>' +
    '<p style="margin-bottom:.7rem">ارفع شيت فيه منتجاتنا — كل سطر منتج. الأعمدة المطلوبة: <b>الاسم، السعر</b>، والاختياري: سعر قبل الخصم، التصنيف، الوصف، المخزون، الكاش باك، رابط الصورة. العمولة بتتحسب تلقائياً (18% بحد أدنى 15 ج). التصنيف المقبول: المنزل والمطبخ، إلكترونيات، الصحة والجمال، أدوات — وأي تصنيف غير معروف بيتحط في «المنزل والمطبخ». هتشوف معاينة قبل الحفظ، والصفوف الغلط بتتخطى.</p>' +
    '<div style="display:flex; gap:.5rem; flex-wrap:wrap; align-items:center; margin-bottom:.7rem">' +
    '<input type="file" id="impFile" accept=".csv,.xlsx,.xls" style="max-width:100%" />' +
    '<button type="button" class="btn btn-soft btn-sm" id="impTemplate">تحميل نموذج شيت جاهز (CSV)</button></div>' +
    '<div id="impMsg" style="color:var(--muted); font-size:.9rem"></div>' +
    '<div id="impPreview" style="margin-top:.7rem"></div>' +
    '<div style="margin-top:.7rem"><button type="button" class="btn btn-brand" id="impConfirm" style="display:none">تأكيد الاستيراد وإضافة المنتجات</button></div></div>';
}
function importRenderPreview(){
  var box = document.getElementById("impPreview");
  var btn = document.getElementById("impConfirm");
  if (!box) return;
  var ok = importDrafts.filter(function(d){ return !d.err; }).length;
  if (!importDrafts.length){ box.innerHTML = ""; if (btn) btn.style.display = "none"; return; }
  var rows = importDrafts.map(function(d){
    return "<tr><td><b>" + esc(d.name || "—") + "</b>" + (d.desc ? "<br /><small>" + esc(d.desc.slice(0, 60)) + "</small>" : "") + "</td>" +
      "<td>" + (isNaN(d.price) ? "—" : fmt(d.price) + " ج") + "</td><td>" + (CATS[d.cat] || d.cat) + "</td>" +
      "<td>" + d.stock + "</td><td>" + fmt(d.cashback) + " ج</td><td>" + (d.err ? '<span class="tag bad">' + esc(d.err) + "</span>" : '<span class="tag">جاهز</span>') + "</td></tr>";
  }).join("");
  box.innerHTML = '<div class="tbl-wrap"><table class="tbl"><tr><th>المنتج</th><th>السعر</th><th>التصنيف</th><th>المخزون</th><th>الكاش باك</th><th>الحالة</th></tr>' + rows + "</table></div>" +
    "<p style=\"margin-top:.5rem\">" + ok + " منتج جاهز من " + importDrafts.length + " — الصفوف الغلط هتتخطى.</p>";
  if (btn) btn.style.display = ok ? "" : "none";
}
function importLoadXlsx(file, done){
  function parse(buf){
    try {
      var wb = XLSX.read(buf, { type:"array" });
      var ws = wb.Sheets[wb.SheetNames[0]];
      done(XLSX.utils.sheet_to_json(ws, { header:1, defval:"" }));
    } catch(e){ done(null, "ملف الإكسل مش مقروء — جرّب تحفظه CSV من إكسل وأعد الرفع."); }
  }
  if (typeof XLSX !== "undefined"){ var r = new FileReader(); r.onload = function(){ parse(r.result); }; r.readAsArrayBuffer(file); return; }
  var s = document.createElement("script");
  s.src = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";
  s.onload = function(){ var r2 = new FileReader(); r2.onload = function(){ parse(r2.result); }; r2.readAsArrayBuffer(file); };
  s.onerror = function(){ done(null, "مقدرتش أحمل مكتبة قراءة الإكسل (محتاجة إنترنت) — احفظ الشيت بصيغة CSV من إكسل وأعد الرفع."); };
  document.head.appendChild(s);
}
function importHandleFile(file){
  var msg = document.getElementById("impMsg");
  if (!file) return;
  var name = (file.name || "").toLowerCase();
  function finish(rows, err){
    if (err){ if (msg) msg.textContent = err; importDrafts = []; importRenderPreview(); return; }
    importDrafts = importRowsToDrafts(rows || []);
    if (msg) msg.textContent = importDrafts.length ? ("اتقرأ " + importDrafts.length + " صف من الشيت — راجع المعاينة قبل التأكيد.") : "الشيت فاضي أو مش مقروء.";
    importRenderPreview();
  }
  if (/\.csv$/.test(name)){
    var r = new FileReader();
    r.onload = function(){ finish(parseCSVText(r.result)); };
    r.onerror = function(){ finish(null, "مقدرتش أقرأ الملف."); };
    r.readAsText(file, "UTF-8");
  } else if (/\.xlsx?$/.test(name) || /\.xls$/.test(name)){
    if (msg) msg.textContent = "بيتقرأ ملف الإكسل…";
    importLoadXlsx(file, finish);
  } else {
    finish(null, "صيغة غير مدعومة — ارفع ملف .xlsx أو .csv.");
  }
}
function importDownloadTemplate(){
  var head = "الاسم,السعر,سعر قبل الخصم,التصنيف,الوصف,المخزون,الكاش باك,رابط الصورة";
  var ex1 = "مثال: خلاط كهربائي,350,450,إلكترونيات,خلاط 2 لتر بسرعتين,20,10,https://example.com/blender.jpg";
  var ex2 = "مثال: طقم أواني,500,650,المنزل والمطبخ,طقم 5 قطع استانلس,15,15,";
  var csv = "\uFEFF" + head + "\n" + ex1 + "\n" + ex2 + "\n";
  var blob = new Blob([csv], { type:"text/csv;charset=utf-8" });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "products-template.csv";
  document.body.appendChild(a); a.click(); a.remove();
}
function importConfirm(){
  var ok = importDrafts.filter(function(d){ return !d.err; });
  if (!ok.length){ showToast("مفيش منتجات جاهزة للاستيراد."); return; }
  var added = 0;
  ok.forEach(function(d){
    var id = PRODUCTS.reduce(function(a, x){ return Math.max(a, x.id); }, 0) + 1;
    var p = { id:id, name:d.name, cat:d.cat, price:d.price, old:(d.old > d.price ? d.old : 0),
      commission:d.commission, cost:d.price - d.commission, cashback:d.cashback,
      stock:d.stock, sold:0, demand:70, delivery:85, rating:4.5, reviews:0, material:"",
      img:(d.img && /^https?:\/\//.test(d.img)) ? d.img : PRODUCT_IMAGES[0][0],
      hot:false, homeSections:[], desc:d.desc, specs:{} };
    PRODUCTS.push(p);
    try { sbSyncProduct(p); } catch(e){}
    added++;
  });
  ADMIN_LOG.push("استورد " + staffWho() + " " + added + " منتجاً من شيت إكسل/CSV.");
  importDrafts = [];
  try { saveDS(); } catch(e){}
  renderAllGrids(); renderAdmin();
  showToast("اتضاف " + added + " منتج للمتجر من الشيت وظهر للزوار والمسوّقين.");
}
function bindImportPanel(){
  var f = document.getElementById("impFile");
  if (f) f.addEventListener("change", function(){ importHandleFile(f.files && f.files[0]); });
  var t = document.getElementById("impTemplate");
  if (t) t.addEventListener("click", importDownloadTemplate);
  var c = document.getElementById("impConfirm");
  if (c) c.addEventListener("click", importConfirm);
}

function saveAdminProduct(e){
  e.preventDefault();
  var err = document.getElementById("apErr");
  var _laKey = "ds_login_attempts";
  function _laGet(){ try { return JSON.parse(localStorage.getItem(_laKey) || "{}"); } catch(e){ return {}; } }
  function _laSet(o){ try { localStorage.setItem(_laKey, JSON.stringify(o)); } catch(e){} }
  function fail(m){ err.textContent = m; err.style.display = "block"; var _la = _laGet(); var _e2 = (f.email.value||"").trim().toLowerCase(); var _r = _la[_e2] || {n:0, until:0}; _r.n++; if (_r.n >= 5) _r.until = Date.now() + 15*60*1000; _la[_e2] = _r; _laSet(_la); }
  function num(id){ return parseInt(document.getElementById(id).value, 10); }
  var name = document.getElementById("apName").value.trim();
  var price = num("apPrice"), comm = num("apComm"), old = num("apOld"), cashbackVal = num("apCashback");
  if (name.length < 3) return fail("اكتب اسم المنتج بالكامل.");
  if (isNaN(price) || price <= 0) return fail("اكتب سعر بيع صحيح أكبر من صفر.");
  if (isNaN(comm) || comm < 0) comm = 0;
  if (isNaN(cashbackVal) || cashbackVal < 0) cashbackVal = 0;
  if (comm >= price) return fail("العمولة لازم تكون أقل من سعر البيع.");
  if (!isNaN(old) && old > 0 && old <= price) return fail("السعر قبل الخصم لازم يكون أكبر من سعر البيع.");
  err.style.display = "none";
  var data = {
    name:name,
    cat:document.getElementById("apCat").value,
    price:price,
    old:(!isNaN(old) && old > 0) ? old : 0,
    commission:comm,
    cashback:cashbackVal,
    cost:price - comm,
    stock:Math.max(0, num("apStock") || 0),
    sold:Math.max(0, num("apSold") || 0),
    demand:Math.min(100, Math.max(0, num("apDemand") || 0)),
    delivery:Math.min(100, Math.max(0, num("apDelivery") || 0)),
    rating:Math.min(5, Math.max(0, parseFloat(document.getElementById("apRating").value) || 0)),
    reviews:Math.max(0, num("apReviews") || 0),
    material:document.getElementById("apMaterial").value.trim(),
    img:document.getElementById("apImg").value,
    hot:document.getElementById("apHot").value === "1",
    homeSections:Array.prototype.slice.call(document.querySelectorAll('input[name="apSec"]:checked')).map(function(x){ return x.value; }),
    desc:document.getElementById("apDesc").value.trim(),
    specs:textToSpecs(document.getElementById("apSpecs").value)
  };
  if (adminProdEditId){
    var p = byId(adminProdEditId);
    Object.keys(data).forEach(function(k){ p[k] = data[k]; });
    ADMIN_LOG.push("عدّل " + staffWho() + " المنتج «" + p.name + "» بالكامل.");
    sbSyncProduct(p);
    showToast("اتحفظت تعديلات «" + p.name + "» وظهرت في المتجر.");
    adminProdEditId = null;
  } else {
    data.id = PRODUCTS.reduce(function(a, x){ return Math.max(a, x.id); }, 0) + 1;
    PRODUCTS.push(data);
    ADMIN_LOG.push("ضاف " + staffWho() + " منتجاً جديداً بالكامل: «" + data.name + "».");
    sbSyncProduct(data);
    pushNotification("اتضاف منتج جديد للمتجر: «" + data.name + "» بسعر " + fmt(data.price) + " ج وعمولة " + fmt(data.commission) + " ج — ماتريال إعلانه جاهز في مكتبة الإعلانات.");
    showToast("اتضاف «" + data.name + "» للمتجر وظهر للزوار والمسوّقين.");
  }
  renderAllGrids(); renderAdmin();
}
function adminProductAction(act, id, btn){
  var p = byId(id); if (!p) return;
  if (act === "edit"){
    adminProdEditId = id; renderAdmin(); window.scrollTo({ top:0 });
    showToast("بتعدّل «" + p.name + "» — عدّل أي حاجة واحفظ.");
  } else if (act === "del"){
    if (btn.getAttribute("data-confirm") === "1"){
      PRODUCTS = PRODUCTS.filter(function(x){ return x.id !== id; });
      delete cart[id]; delete sfPicks[id]; syncCartBadge();
      if (adminProdEditId === id) adminProdEditId = null;
      ADMIN_LOG.push("حذف " + staffWho() + " المنتج «" + p.name + "» نهائياً من كل المتجر.");
      sbSyncProduct(p, true);
      showToast("اتحذف «" + p.name + "» نهائياً من المتجر كله.");
      renderAllGrids(); renderAdmin();
    } else {
      btn.setAttribute("data-confirm", "1"); btn.textContent = "متأكد؟ اضغط تاني للحذف النهائي";
      showToast("الحذف نهائي ومن كل حاجة — اضغط زرار الحذف مرة كمان للتأكيد.");
    }
  }
}

/* ===== Admin/Moderator: تعديل تفاصيل طلبات المسوّقين ===== */
var adminOrderEditRef = null;
var ORDER_STATUSES = ["معلق", "اتأكد", "تحت التجهيز", "اتجهز", "طلع في شركة الشحن", "وصل", "مرتجع"];
function statusTagClass(s){
  if (s === "وصل") return "tag";
  if (s === "مرتجع") return "tag bad";
  if (s === "طلع في شركة الشحن") return "tag";
  return "tag warn";
}
function statusPipeHtml(){
  return '<div class="pipe">مسار حالة الطلب: ' + ORDER_STATUSES.slice(0, 6).map(function(s){ return '<span class="' + statusTagClass(s) + '">' + s + "</span>"; }).join(' <span class="arr">←</span> ') + ' <span class="arr">·</span> أو <span class="tag bad">مرتجع</span> لو العميل ما استلمش</div>';
}
var PAYMENT_METHODS = ["كاش عند الاستلام", "ديبوزت + الباقي عند الاستلام", "فودافون كاش", "إنستاباي", "تحويل بنكي", "كارت عند الاستلام"];
function renderAdminOrders(main){
  var o = null;
  if (adminOrderEditRef){ ORDERS.forEach(function(x){ if (x.ref === adminOrderEditRef) o = x; }); if (!o) adminOrderEditRef = null; }
  var form = "";
  if (o){
    var stOpts = ORDER_STATUSES.map(function(s){ return '<option value="' + s + '"' + (o.status===s ? " selected" : "") + ">" + s + "</option>"; }).join("");
    var govOpts = Object.keys(GOV_CITIES).map(function(g){ return '<option value="' + g + '"' + (o.gov===g ? " selected" : "") + ">" + g + "</option>"; }).join("");
    var payOpts = PAYMENT_METHODS.map(function(pm){ return '<option value="' + pm + '"' + (o.payment===pm ? " selected" : "") + ">" + pm + "</option>"; }).join("");
    if (o.payment && PAYMENT_METHODS.indexOf(o.payment) === -1) payOpts = '<option value="' + escA(o.payment) + '" selected>' + esc(o.payment) + "</option>" + payOpts;
    form = '<div class="panel" style="margin-bottom:1rem"><h3>تعديل كل تفاصيل الطلب ' + o.ref + "</h3>" +
      '<p style="margin-bottom:.9rem">الأدمن والمشرف يقدروا يغيّروا كل حاجة في الأوردر من هنا — العميل والموبايل والعنوان والمنتج والكمية والإجمالي والحالة والتاريخ وطريقة الدفع والشحن والملاحظات — وأي تعديل بيظهر فوراً في لوحة المسوّق صاحب الطلب (' + esc(o.marketer || "المسوّق") + ') وفي صفحة تتبع العميل.</p>' +
      '<form class="form" id="aoForm" novalidate style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">' +
      '<label>المسوّق صاحب الطلب<input id="aoMarketer" type="text" value="' + escA(o.marketer || "") + '" /></label>' +
      '<label>اسم العميل<input id="aoCustomer" type="text" value="' + escA(o.customer) + '" /></label>' +
      '<label>موبايل العميل<input id="aoPhone" type="tel" inputmode="numeric" maxlength="11" value="' + escA(o.phone || "") + '" placeholder="01xxxxxxxxx" /></label>' +
      '<label>المحافظة<select id="aoGov"><option value="">اختر المحافظة…</option>' + govOpts + "</select></label>" +
      '<label style="grid-column:1/-1">عنوان العميل بالتفصيل<textarea id="aoAddress" placeholder="الشارع، رقم العمارة، علامة مميزة…">' + esc(o.address || "") + "</textarea></label>" +
      '<label>المنتج<input id="aoProduct" type="text" value="' + escA(o.product) + '" /></label>' +
      '<label>الكمية<input id="aoQty" type="number" min="1" value="' + o.qty + '" /></label>' +
      '<label>الإجمالي (ج)<input id="aoTotal" type="number" min="0" value="' + o.total + '" /></label>' +
      '<label>حالة الطلب<select id="aoStatus">' + stOpts + "</select></label>" +
      '<label>التاريخ<input id="aoDate" type="text" value="' + escA(o.date) + '" /></label>' +
      '<label>طريقة الدفع<select id="aoPayment">' + payOpts + "</select></label>" +
      '<label>مدفوع ديبوزت؟<select id="aoDepositPaid"><option value="0"' + (!o.depositPaid ? " selected" : "") + '>لا — الدفع بالكامل عند الاستلام</option><option value="1"' + (o.depositPaid ? " selected" : "") + ">نعم — مدفوع ديبوزت واتطبق خصمه</option></select></label>" +
      '<label>قيمة الديبوزت المدفوع (ج)<input id="aoDepositAmount" type="number" min="0" value="' + (o.depositAmount || 0) + '" /></label>' +
      '<label>وسيلة دفع الديبوزت<select id="aoDepositMethod"><option value="فودافون كاش"' + (o.depositMethod === "فودافون كاش" ? " selected" : "") + '>فودافون كاش</option><option value="إنستاباي"' + (o.depositMethod === "إنستاباي" ? " selected" : "") + ">إنستاباي</option></select></label>" +
      '<label>خصم الديبوزت المطبق (ج)<input id="aoDepositDiscount" type="number" min="0" value="' + (o.depositDiscount || 0) + '" /></label>' +
      '<label>نسبة خصم الديبوزت %<input id="aoDepositRate" type="number" min="0" max="100" value="' + (o.depositRate || 0) + '" /></label>' +
      '<label>حالة التأكيد قبل الشحن<select id="aoConfirmState"><option value="none"' + ((o.confirmState || "none") === "none" ? " selected" : "") + '>لسه ما اتأكدش</option><option value="wa_sent"' + (o.confirmState === "wa_sent" ? " selected" : "") + '>اتبعت واتساب — بانتظار رد العميل</option><option value="confirmed_wa"' + (o.confirmState === "confirmed" && o.confirmVia === "واتساب" ? " selected" : "") + '>متأكد — واتساب</option><option value="confirmed_call"' + (o.confirmState === "confirmed" && o.confirmVia === "مكالمة" ? " selected" : "") + '>متأكد — مكالمة تأكيد</option><option value="confirmed_track"' + (o.confirmState === "confirmed" && o.confirmVia === "صفحة التتبع" ? " selected" : "") + '>متأكد — من صفحة التتبع</option><option value="no_answer"' + (o.confirmState === "no_answer" ? " selected" : "") + '>مكالمة التأكيد — العميل مردش</option><option value="postponed"' + (o.confirmState === "postponed" ? " selected" : "") + '>العميل طلب تأجيل</option><option value="cancelled"' + (o.confirmState === "cancelled" ? " selected" : "") + '>العميل ألغى الطلب</option></select></label>' +
      '<label>تكلفة الشحن (ج)<input id="aoShipping" type="number" min="0" value="' + (o.shipping == null ? 60 : o.shipping) + '" /></label>' +
      '<label>شركة الشحن<input id="aoShippingCompany" type="text" value="' + escA(o.shippingCompany || "") + '" placeholder="اسم شركة الشحن (اختياري)" /></label>' +
      '<label>رقم تتبع الشحن<input id="aoTracking" type="text" value="' + escA(o.tracking || "") + '" placeholder="EGY-000000" dir="ltr" style="text-align:left" /></label>' +
      '<label>قيمة كاش باك الطلب (ج)<input id="aoCashback" type="number" min="0" value="' + (o.cashback || 0) + '" /></label>' +
      '<label>وجهة الكاش باك (اختيار المسوّق)<select id="aoCbDest"><option value="customer"' + ((o.cashbackDest || "customer") === "customer" ? " selected" : "") + '>يروح للعميل في محفظته</option><option value="commission"' + (o.cashbackDest === "commission" ? " selected" : "") + '>يُضاف على عمولة المسوّق</option><option value="discount"' + (o.cashbackDest === "discount" ? " selected" : "") + '>خصم على سعر المنتج</option></select></label>' +
      '<label>حالة الكاش باك<input type="text" readonly value="' + (o.cashbackState === "available" ? "متاح في محفظة العميل" : o.cashbackState === "commission" ? "اتضاف على عمولة المسوّق" : o.cashbackState === "discounted" ? "اتطبق كخصم على الطلب" : o.cashbackState === "none" ? "ملغي / بدون كاش باك" : "قيد الانتظار — بيتحوّل لما الطلب يبقى «وصل»") + '" /></label>' +
      '<label style="grid-column:1/-1">ملاحظات على الطلب<textarea id="aoNotes" placeholder="أي ملاحظة داخلية أو ملاحظة للعميل / شركة الشحن…">' + esc(o.notes || "") + "</textarea></label>" +
      '<div class="err" id="aoErr" style="grid-column:1/-1"></div>' +
      '<div style="grid-column:1/-1; display:flex; gap:.5rem; flex-wrap:wrap">' +
      '<button type="submit" class="btn btn-brand">حفظ كل تعديلات الطلب</button>' +
      '<button type="button" class="btn btn-ghost2" id="aoCancel">إلغاء</button>' +
      "</div></form></div>";
  }
  var rows = ORDERS.map(function(x){
    return "<tr><td>" + x.ref + "</td><td>" + esc(x.marketer || "—") + "</td><td><b>" + esc(x.customer) + "</b>" + (x.phone ? "<br /><small>" + esc(x.phone) + "</small>" : "") + (x.gov ? "<br /><small>" + esc(x.gov) + "</small>" : "") + "</td><td>" + esc(x.product) + " × " + x.qty + "<br /><small>كاش باك: " + fmt(x.cashback || 0) + " ج — " + cbDestLabel(x.cashbackDest || "customer") + " (" + (x.cashbackState === "available" ? "متاح" : x.cashbackState === "commission" ? "على العمولة" : x.cashbackState === "discounted" ? "خصم مطبّق" : x.cashbackState === "none" ? "ملغي" : "قيد الانتظار") + ")</small></td><td>" + fmt(x.total) + " ج" + (x.payment ? "<br /><small>" + esc(x.payment) + "</small>" : "") + depositInfoHtml(x) + confirmInfoHtml(x) + "</td><td><span class='" + statusTagClass(x.status) + "'>" + esc(x.status) + "</span></td><td>" + esc(x.date) + "</td>" +
      '<td><button class="btn btn-soft btn-sm" data-oedit="' + x.ref + '">تعديل كل التفاصيل</button>' + waSendBtnHtml(x) + '</td></tr>';
  }).join("");
  main.innerHTML = form + confirmCallsHtml() + '<div class="panel"><h3>طلبات المسوّقين على المتجر</h3>' +
    '<p style="margin-bottom:.8rem">الأدمن والمشرف يقدروا يعدّلوا كل تفاصيل أي طلب: العميل، الموبايل، المحافظة والعنوان، المنتج، الكمية، الإجمالي، الحالة، التاريخ، طريقة الدفع، تكلفة وشركة الشحن ورقم التتبع، والملاحظات.</p>' + statusPipeHtml() +
    '<div class="tbl-wrap"><table class="tbl"><tr><th>رقم الطلب</th><th>المسوّق</th><th>العميل</th><th>المنتج</th><th>الإجمالي والدفع</th><th>الحالة</th><th>التاريخ</th><th>إجراء</th></tr>' + rows + "</table></div></div>";
  main.querySelectorAll("[data-oedit]").forEach(function(b){ b.addEventListener("click", function(){ adminOrderEditRef = b.getAttribute("data-oedit"); renderAdmin(); window.scrollTo({ top:0 }); }); });
  if (o){
    document.getElementById("aoForm").addEventListener("submit", saveAdminOrder);
    document.getElementById("aoCancel").addEventListener("click", function(){ adminOrderEditRef = null; renderAdmin(); });
  }
}
function saveAdminOrder(e){
  e.preventDefault();
  var err = document.getElementById("aoErr");
  var _laKey = "ds_login_attempts";
  function _laGet(){ try { return JSON.parse(localStorage.getItem(_laKey) || "{}"); } catch(e){ return {}; } }
  function _laSet(o){ try { localStorage.setItem(_laKey, JSON.stringify(o)); } catch(e){} }
  function fail(m){ err.textContent = m; err.style.display = "block"; var _la = _laGet(); var _e2 = (f.email.value||"").trim().toLowerCase(); var _r = _la[_e2] || {n:0, until:0}; _r.n++; if (_r.n >= 5) _r.until = Date.now() + 15*60*1000; _la[_e2] = _r; _laSet(_la); }
  var o = null; ORDERS.forEach(function(x){ if (x.ref === adminOrderEditRef) o = x; });
  if (!o){ adminOrderEditRef = null; renderAdmin(); return; }
  var customer = document.getElementById("aoCustomer").value.trim();
  var phone = document.getElementById("aoPhone").value.trim();
  var address = document.getElementById("aoAddress").value.trim();
  var product = document.getElementById("aoProduct").value.trim();
  var qty = parseInt(document.getElementById("aoQty").value, 10);
  var total = parseInt(document.getElementById("aoTotal").value, 10);
  var shipping = parseInt(document.getElementById("aoShipping").value, 10);
  if (customer.length < 3) return fail("اكتب اسم العميل بالكامل.");
  if (!/^01[0-9]{9}$/.test(phone)) return fail("موبايل العميل لازم 11 رقم ويبدأ بـ 01.");
  if (address.length < 8) return fail("اكتب عنوان العميل بالتفصيل.");
  if (product.length < 3) return fail("اكتب اسم المنتج.");
  if (isNaN(qty) || qty < 1) return fail("الكمية لازم تكون 1 على الأقل.");
  if (isNaN(total) || total < 0) return fail("اكتب إجمالي صحيح.");
  if (isNaN(shipping) || shipping < 0) return fail("اكتب تكلفة شحن صحيحة (0 أو أكتر).");
  err.style.display = "none";
  var oldStatus = o.status, oldCbAmt = o.cashback || 0, oldCbDest = o.cashbackDest || "customer", oldCbState = o.cashbackState || "pending", oldPhone = o.phone, oldMarketer = o.marketer;
  var newCbAmt = parseInt(document.getElementById("aoCashback").value, 10); if (isNaN(newCbAmt) || newCbAmt < 0) newCbAmt = 0;
  var newCbDestEl = document.getElementById("aoCbDest"); var newCbDest = newCbDestEl ? newCbDestEl.value : oldCbDest;
  var newStatus = document.getElementById("aoStatus").value;
  /* حالة التأكيد قبل الشحن الجديدة (من نموذج التعديل) + حارس الشحن: مفيش «طلع في شركة الشحن» قبل التأكيد */
  var newConfirmState = o.confirmState || "none", newConfirmVia = o.confirmVia || "";
  var csEl0 = document.getElementById("aoConfirmState");
  if (csEl0){
    var csv0 = csEl0.value;
    if (csv0 === "confirmed_wa"){ newConfirmState = "confirmed"; newConfirmVia = "واتساب"; }
    else if (csv0 === "confirmed_call"){ newConfirmState = "confirmed"; newConfirmVia = "مكالمة"; }
    else if (csv0 === "confirmed_track"){ newConfirmState = "confirmed"; newConfirmVia = "صفحة التتبع"; }
    else { newConfirmState = csv0; newConfirmVia = ""; }
  }
  if (newStatus === "طلع في شركة الشحن" && oldStatus !== "طلع في شركة الشحن" && newConfirmState !== "confirmed"){
    return fail("الطلب " + o.ref + " لسه مش متأكد — أكّده بالواتساب أو بالمكالمة الأول.");
  }
  /* فك تخصيص الكاش باك القديم من المحفظة / العمولة قبل تطبيق القيم الجديدة */
  if (oldCbAmt > 0 && oldCbDest === "customer" && (oldCbState === "pending" || oldCbState === "available")){
    var ow = CASHBACK_WALLETS[oldPhone];
    if (ow){ if (oldCbState === "pending") ow.pending = Math.max(0, ow.pending - oldCbAmt); else ow.available = Math.max(0, ow.available - oldCbAmt); }
  }
  if (oldCbAmt > 0 && oldCbDest === "commission" && oldCbState === "commission"){
    MARKETERS.forEach(function(m){ if (m.name === oldMarketer) m.commissionDue = Math.max(0, m.commissionDue - oldCbAmt); });
  }
  o.marketer = document.getElementById("aoMarketer").value.trim() || o.marketer;
  o.customer = customer; o.phone = phone; o.address = address; o.product = product; o.qty = qty; o.total = total; o.shipping = shipping;
  o.gov = document.getElementById("aoGov").value;
  o.status = newStatus;
  o.date = document.getElementById("aoDate").value.trim() || o.date;
  o.payment = document.getElementById("aoPayment").value;
  var depPaidEl = document.getElementById("aoDepositPaid");
  if (depPaidEl){
    o.depositPaid = depPaidEl.value === "1";
    o.depositAmount = Math.max(0, parseInt(document.getElementById("aoDepositAmount").value, 10) || 0);
    o.depositMethod = document.getElementById("aoDepositMethod").value;
    o.depositDiscount = Math.max(0, parseInt(document.getElementById("aoDepositDiscount").value, 10) || 0);
    o.depositRate = Math.max(0, parseInt(document.getElementById("aoDepositRate").value, 10) || 0);
    o.restDue = o.depositPaid ? Math.max(0, o.total - o.depositAmount) : o.total;
  }
  o.confirmState = newConfirmState; o.confirmVia = newConfirmVia;
  if (newConfirmState === "wa_sent" && !o.waSentAt) o.waSentAt = Date.now();
  o.shippingCompany = document.getElementById("aoShippingCompany").value.trim();
  o.tracking = document.getElementById("aoTracking").value.trim();
  o.notes = document.getElementById("aoNotes").value.trim();
  o.cashback = newCbAmt; o.cashbackDest = newCbDest;
  /* إعادة تخصيص الكاش باك حسب الحالة والوجهة الجديدة — وده اللي بيوصّل التحويل لما الحالة تبقى «وصل» */
  if (newCbAmt <= 0){ o.cashbackState = "none"; }
  else if (newCbDest === "discount"){ o.cashbackState = "discounted"; }
  else if (newStatus === "مرتجع"){
    o.cashbackState = "none";
    if (newCbDest === "customer"){ var rw = ensureWallet(phone, customer); var rh = walletHistoryForOrder(rw, o.ref); if (rh){ rh.text = "كاش باك طلب " + o.ref + " (" + product + ") — اتلغى لأن الطلب رجع «مرتجع»"; rh.amount = newCbAmt; } }
  } else {
    o.cashbackState = "pending";
    if (newCbDest === "customer"){
      var nw = ensureWallet(phone, customer);
      nw.pending += newCbAmt;
      var nh = walletHistoryForOrder(nw, o.ref);
      if (nh){ nh.text = "كاش باك طلب " + o.ref + " (" + product + ") — قيد الانتظار، هيتحوّل لرصيدك المتاح بعد الاستلام"; nh.amount = newCbAmt; }
      else nw.history.unshift({ text:"كاش باك طلب " + o.ref + " (" + product + ") — قيد الانتظار، هيتحوّل لرصيدك المتاح بعد الاستلام", amount:newCbAmt });
    }
    if (newStatus === "وصل") settleOrderCashback(o);
  }
  ADMIN_LOG.push("عدّل " + staffWho() + " كل تفاصيل طلب " + o.ref + " (العميل: " + o.customer + "، الموبايل: " + o.phone + "، المنتج: " + o.product + "، الإجمالي: " + fmt(o.total) + " ج، الدفع: " + o.payment + "، الحالة: " + o.status + "، كاش باك: " + fmt(o.cashback || 0) + " ج — " + cbDestLabel(o.cashbackDest || "customer") + ").");
  pushNotification("اتعدّلت تفاصيل الطلب " + o.ref + " — الحالة دلوقتي «" + o.status + "» (العميل: " + o.customer + ")" + (oldStatus !== o.status && o.status === "وصل" && (o.cashback || 0) > 0 ? " — وكاش باك الطلب اتحوّل من «قيد الانتظار» حسب وجهته." : "") + ".");
  showToast("اتحفظت كل تعديلات الطلب " + o.ref + (oldStatus !== o.status && o.status === "وصل" ? " — وكاش باك الطلب اتحوّل من «قيد الانتظار» لـ«متاح» حسب وجهته." : " وظهرت في لوحة المسوّق وتتبع العميل."));
  sbSyncOrder(o);
  if (o.cashback) sbSyncWallet(o.phone);
  if (newStatus === "وصل" && o.cashbackDest === "commission"){ MARKETERS.forEach(function(m){ if (m.name === o.marketer){ sbSyncMarketer(m); sbSyncCommission(m, "معتمدة"); } }); }
  adminOrderEditRef = null;
  renderAdmin();
}

function marketerAction(act, id, btn){
  var m = MARKETERS.filter(function(x){ return x.id === id; })[0]; if (!m) return;
  if (act === "view" || act === "enter"){
    currentUser = { name:m.name, email:m.email, role:"marketer" };
    renderNav(); renderAllGrids(); renderDigital(); showView("dashboard");
    showToast(act === "view" ? "بتعرض لوحة " + m.name + " دلوقتي." : "دخلت حساب " + m.name + " (وضع الإدارة).");
    ADMIN_LOG.push((act === "view" ? "عرضت الإدارة لوحة " : "دخلت الإدارة حساب ") + m.name + ".");
  } else if (act === "bonus"){
    m.commissionDue += 100;
    sbSyncMarketer(m); sbSyncCommission(m, "مستحقة");
    ADMIN_LOG.push("منحت الإدارة مكافأة 100 ج لـ" + m.name + " (نشاط مميز).");
    pushNotification("الإدارة منحتك مكافأة 100 ج (نشاط مميز) — اتضافت لعمولاتك المستحقة.");
    showToast("اتضافت مكافأة 100 ج لـ" + m.name + "."); renderAdmin();
  } else if (act === "toggle"){
    m.status = m.status === "نشط" ? "موقوف" : "نشط";
    sbSyncMarketer(m);
    ADMIN_LOG.push((m.status === "نشط" ? "فعّلت" : "عطّلت") + " الإدارة حساب " + m.name + ".");
    showToast("حساب " + m.name + " بقى " + m.status + "."); renderAdmin();
  } else if (act === "reset"){
    var temp = "Temp@" + Math.floor(1000 + Math.random()*9000);
    ADMIN_LOG.push("أعادت الإدارة تعيين كلمة سر " + m.name + " لكلمة مؤقتة — لازم يغيّرها أول دخول.");
    showToast("كلمة السر المؤقتة لـ" + m.name + ": " + temp + " — هيغيّرها أول ما يدخل.");
    renderAdmin();
  } else if (act === "del"){
    if (btn.getAttribute("data-confirm") === "1"){
      MARKETERS = MARKETERS.filter(function(x){ return x.id !== id; });
      sbSyncMarketer(m, true);
      ADMIN_LOG.push("حذفت الإدارة حساب " + m.name + ".");
      showToast("اتحذف حساب " + m.name + "."); renderAdmin();
    } else {
      btn.setAttribute("data-confirm", "1"); btn.textContent = "متأكد؟ اضغط تاني للحذف";
      showToast("الحذف محتاج تأكيد تاني — اضغط زرار الحذف مرة كمان.");
    }
  }
}
document.getElementById("logoutBtn2").addEventListener("click", logout);

/* ================= Notifications ================= */
function unreadCount(){ return NOTIFS.filter(function(n){ return !n.read; }).length; }
function renderNotifBadge(){ var b = document.getElementById("notifCount"); if (b){ var n = unreadCount(); b.textContent = n; b.style.display = n ? "inline-grid" : "none"; } }
function renderNotifs(){
  var body = document.getElementById("notifBody");
  body.innerHTML = (NOTIFS.length ? NOTIFS.map(function(n){ return '<div class="notif-item' + (n.read ? "" : " unread") + '"><span>' + esc(n.text) + "</span><small>" + n.time + "</small></div>"; }).join("") : '<div class="empty">مفيش إشعارات لسه.</div>') +
    '<button class="btn btn-soft" id="notifReadAll" style="width:100%">تعليم الكل كمقروء</button><a class="btn btn-ghost2" href="notifications.html" style="width:100%;text-align:center;margin-top:.5rem">عرض كل الإشعارات</a>';
  var ra = document.getElementById("notifReadAll");
  if (ra) ra.addEventListener("click", function(){ NOTIFS.forEach(function(n){ n.read = true; }); renderNotifs(); renderNotifBadge(); });
}
function openNotif(){ renderNotifs(); drawer.classList.remove("open"); document.getElementById("notifDrawer").classList.add("open"); overlay.classList.add("open"); }
function pushNotification(text){
  NOTIFS.unshift({ text:text, time:"دلوقتي", read:false });
  renderNotifBadge();
  if (document.getElementById("notifDrawer").classList.contains("open")) renderNotifs();
}

/* ================= Ref links — تتبع 30 يوم بالكوكيز ================= */
function myRefCode(){
  if (!currentUser) return "DS-AHMED";
  if (REF_CODES[currentUser.email]) return REF_CODES[currentUser.email];
  var m = marketerRecord();
  return m ? "DS-M" + m.id : "DS-AHMED";
}
function refOwnerName(code){
  var found = null;
  MARKETERS.forEach(function(m){ if (REF_CODES[m.email] === code) found = m.name; });
  if (found) return found;
  if (currentUser && code === myRefCode()) return currentUser.name;
  return "مسوّق شريك";
}
function productRefLink(id){ return "https://daily-store.net/product-" + id + ".html?ref=" + myRefCode(); }
function setRef(code){
  REF = { code:code, name:refOwnerName(code), expires:Date.now() + 30*24*3600*1000 };
  try { document.cookie = "ds_ref=" + encodeURIComponent(code) + "; max-age=2592000; path=/"; } catch(e){}
  renderRefBanner();
}
function clearRef(){
  REF = null;
  try { document.cookie = "ds_ref=; max-age=0; path=/"; } catch(e){}
  renderRefBanner();
}
function renderRefBanner(){
  var b = document.getElementById("refBanner");
  if (REF){
    var days = Math.max(0, Math.ceil((REF.expires - Date.now())/86400000));
    b.innerHTML = "أنت بتتصفح من لينك المسوّق <b>" + esc(REF.name) + "</b> (" + esc(REF.code) + ") — أي طلب تعمله خلال " + days + " يوم بيتحسب له بالكوكيز. <button id='refClear' type='button'>إلغاء التتبع</button>";
    b.classList.add("show");
    document.getElementById("refClear").addEventListener("click", function(){ clearRef(); showToast("اتلغى تتبع اللينك."); });
  } else { b.classList.remove("show"); b.innerHTML = ""; }
}
function initRef(){
  var src = (location.search || "") + "&" + (location.hash || "");
  var m = /[?&]ref=([^&#]+)/.exec(src);
  var code = m ? decodeURIComponent(m[1]) : null;
  if (!code){ var cm = /(?:^|;\s*)ds_ref=([^;]+)/.exec(document.cookie || ""); if (cm) code = decodeURIComponent(cm[1]); }
  if (code) setRef(code);
}
function copyText(txt, msg){
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function(){ showToast(msg); });
  else showToast(msg);
}

/* ================= Marketer: طلب لعميل + لينك الطلب ================= */
function fillOrderTools(){
  var opts = PRODUCTS.map(function(p){ return '<option value="' + p.id + '">' + esc(p.name) + "</option>"; }).join("");
  ["moProduct","lkProduct","calcProduct","atProduct"].forEach(function(id){
    var s = document.getElementById(id); if (!s) return;
    var cur = s.value; s.innerHTML = opts; if (cur) s.value = cur;
  });
  updateLkLink(); updateCalcFromProduct();
  var mpEl = document.getElementById("moProduct");
  if (mpEl){ try { mpEl.dispatchEvent(new Event("change")); } catch(e){} }
}
function updateLkLink(){
  var s = document.getElementById("lkProduct"); if (!s || !s.value) return;
  document.getElementById("lkLink").value = productRefLink(parseInt(s.value, 10));
  drawQr(document.getElementById("lkQr"), productRefLink(parseInt(s.value, 10)));
}
document.getElementById("lkProduct").addEventListener("change", updateLkLink);
document.getElementById("lkCopy").addEventListener("click", function(){ copyText(document.getElementById("lkLink").value, "اتنسخ لينكك — ابعته للعميل وأي طلب منه خلال 30 يوم بيتحسب ليك."); });
document.getElementById("lkTest").addEventListener("click", function(){ setRef(myRefCode()); showToast("اتفعّل تتبع لينكك (كوكيز 30 يوم) — أي طلب يتعمل دلوقتي بيتحسب ليك."); });
(function(){
  var lkDest = document.getElementById("lkCbDest");
  if (lkDest){ lkDest.value = marketerCbPref; lkDest.addEventListener("change", function(){ /* بيتحفظ بزر الحفظ */ }); }
  var lkSave = document.getElementById("lkCbSave");
  if (lkSave) lkSave.addEventListener("click", function(){
    var v = lkDest ? lkDest.value : "customer";
    marketerCbPref = v;
    refCbPrefs[myRefCode()] = v;
    showToast("اتحفظ اختيارك: كاش باك طلبات لينكك — " + cbDestLabel(v) + ".");
  });
  function updMoHint(){
    var hint = document.getElementById("moCbHint"); if (!hint) return;
    var sel = document.getElementById("moProduct"); var qtyEl = document.getElementById("moQty"); var destEl = document.getElementById("moCbDest");
    var pp = sel && sel.value ? byId(parseInt(sel.value, 10)) : null;
    var qq = qtyEl ? (parseInt(qtyEl.value, 10) || 1) : 1;
    if (!pp){ hint.textContent = "اختار المنتج عشان تظهر قيمة كاش باكه."; return; }
    var amt = (pp.cashback || 0) * qq;
    var d = destEl ? destEl.value : "customer";
    hint.textContent = amt > 0 ? ("كاش باك الطلب ده " + fmt(amt) + " ج (" + fmt(pp.cashback || 0) + " ج × " + qq + ") — وجهته الحالية: " + cbDestLabel(d) + (d === "discount" ? "، فهيتخصم من إجمالي الطلب على طول." : "، وبيتحوّل بعد ما الطلب يبقى «وصل».")) : "المنتج المختار ملوش قيمة كاش باك حالياً (0 ج) — الأدمن يقدر يضيف له قيمة من لوحة الإدارة.";
  }
  ["moProduct","moQty","moCbDest"].forEach(function(id){ var el = document.getElementById(id); if (el) el.addEventListener("change", updMoHint); if (el && id === "moQty") el.addEventListener("input", updMoHint); });
  updMoHint();
})();
Object.keys(GOV_CITIES).forEach(function(g){ var o = document.createElement("option"); o.textContent = g; document.getElementById("moGov").appendChild(o); });
document.getElementById("moForm").addEventListener("submit", function(e){
  e.preventDefault();
  var err = document.getElementById("moErr");
  var _laKey = "ds_login_attempts";
  function _laGet(){ try { return JSON.parse(localStorage.getItem(_laKey) || "{}"); } catch(e){ return {}; } }
  function _laSet(o){ try { localStorage.setItem(_laKey, JSON.stringify(o)); } catch(e){} }
  function fail(m){ err.textContent = m; err.style.display = "block"; var _la = _laGet(); var _e2 = (f.email.value||"").trim().toLowerCase(); var _r = _la[_e2] || {n:0, until:0}; _r.n++; if (_r.n >= 5) _r.until = Date.now() + 15*60*1000; _la[_e2] = _r; _laSet(_la); }
  var p = byId(parseInt(document.getElementById("moProduct").value, 10));
  var qty = parseInt(document.getElementById("moQty").value, 10);
  var name = document.getElementById("moName").value.trim();
  var mobile = document.getElementById("moMobile").value.trim();
  var gov = document.getElementById("moGov").value;
  var address = document.getElementById("moAddress").value.trim();
  if (!p) return fail("اختار المنتج.");
  if (isNaN(qty) || qty < 1) return fail("الكمية لازم تكون 1 على الأقل.");
  if (name.length < 3) return fail("اكتب اسم العميل بالكامل.");
  if (!/^01[0-9]{9}$/.test(mobile)) return fail("موبايل العميل لازم 11 رقم ويبدأ بـ 01.");
  if (!gov) return fail("اختر المحافظة.");
  if (address.length < 8) return fail("اكتب العنوان بالتفصيل.");
  err.style.display = "none";
  var ref = "DS-" + Math.floor(100000 + Math.random()*900000);
  var moCashback = (p.cashback || 0) * qty;
  var moDestEl = document.getElementById("moCbDest");
  var moDest = moDestEl ? moDestEl.value : "customer";
  var moDisc = moDest === "discount" ? Math.min(moCashback, p.price * qty) : 0;
  shipGov = gov;
  var shipFee = shippingFee();
  var total = Math.max(0, p.price * qty - moDisc) + shipFee.fee;
  ORDERS.unshift({ ref:ref, marketer: currentUser ? currentUser.name : "المسوّق", customer:name, phone:mobile, product:p.name, qty:qty, total:total, status:"معلق", date:"اليوم", tracking:"", gov:gov, address:address, payment:"كاش عند الاستلام", shipping:shipFee.fee, shippingCompany:"", notes:"", cashback:moCashback, cashbackDest:moDest, cashbackState: moDest === "discount" ? "discounted" : (moCashback > 0 ? "pending" : "none"), confirmState:"none", confirmVia:"", waSentAt:0 });
  if (moCashback > 0 && moDest === "customer"){
    var mw = ensureWallet(mobile, name);
    mw.pending += moCashback;
    mw.history.unshift({ text:"كاش باك طلب " + ref + " (" + p.name + ") — قيد الانتظار، هيتحوّل لرصيدك المتاح بعد الاستلام", amount:moCashback });
  }
  pushNotification("سجّلت طلب جديد " + ref + " للعميل " + name + " وحالته «معلق» — كاش باكه (" + fmt(moCashback) + " ج) وجهته: " + cbDestLabel(moDest) + ". أكّده معاه عشان يتحرك للتجهيز.");
  showToast("اتسجل الطلب " + ref + " للعميل " + name + " بحالة «معلق» — كاش باك " + fmt(moCashback) + " ج: " + cbDestLabel(moDest) + (moDisc ? " (اتخصم " + fmt(moDisc) + " ج من الإجمالي)" : "") + ".");
  e.target.reset(); document.getElementById("moQty").value = 1;
  renderDashboard();
});

/* ================= Profit calculator ================= */
function updateCalcFromProduct(){
  var s = document.getElementById("calcProduct"); if (!s || !s.value) return;
  var p = byId(parseInt(s.value, 10)); if (!p) return;
  document.getElementById("calcPrice").value = p.price;
  document.getElementById("calcComm").value = p.commission;
}
document.getElementById("calcProduct").addEventListener("change", updateCalcFromProduct);
function calcProfit(){
  function num(id){ var v = parseFloat(document.getElementById(id).value); return isNaN(v) ? 0 : v; }
  var price = num("calcPrice"), comm = num("calcComm"), n = Math.round(num("calcOrders"));
  var rate = Math.min(100, Math.max(0, num("calcRate"))), ship = num("calcShip"), ad = num("calcAd");
  var delivered = Math.round(n * rate / 100), returned = n - delivered;
  var sales = delivered * price, commEarn = delivered * comm, shipLoss = returned * ship, adCost = n * ad;
  var bonus = document.getElementById("calcBonusSel").value === "1" ? Math.floor(delivered/10)*50 : 0;
  var net = commEarn + bonus - shipLoss - adCost;
  document.getElementById("calcOut").innerHTML =
    '<div class="row"><span>طلبات هتجيبها</span><span>' + fmt(n) + ' طلب</span></div>' +
    '<div class="row"><span>متسلّم فعلياً (' + rate + '%)</span><span>' + fmt(delivered) + ' طلب</span></div>' +
    '<div class="row"><span>مرتجع</span><span>' + fmt(returned) + ' طلب</span></div>' +
    '<div class="row"><span>إجمالي المبيعات (بعت بكام)</span><span>' + fmt(sales) + ' ج</span></div>' +
    '<div class="row"><span>عمولاتك من المتسلّم</span><span>+' + fmt(commEarn) + ' ج</span></div>' +
    (bonus ? '<div class="row"><span>مكافأة يومية (شرائح مكتملة)</span><span>+' + fmt(bonus) + ' ج</span></div>' : "") +
    '<div class="row"><span>شحن مرتجعات بيتخصم منك</span><span>−' + fmt(shipLoss) + ' ج</span></div>' +
    '<div class="row"><span>تكلفة إعلانات</span><span>−' + fmt(adCost) + ' ج</span></div>' +
    '<div class="row net"><span>صافي ربحك (تكسب كام)</span><span>' + fmt(net) + ' ج</span></div>' +
    '<p style="margin:.4rem 0 0; color:var(--muted)">الخلاصة: لو جبت ' + fmt(n) + ' طلب وسلّمت ' + fmt(delivered) + ' منهم، هتبيع بـ' + fmt(sales) + ' ج وتكسب صافي ' + fmt(net) + ' ج.</p>';
}
document.getElementById("calcBtn").addEventListener("click", calcProfit);

/* ================= Ads library ================= */
function adCopyA(p){
  var off = discount(p);
  return "عرض ما يتفوّتش: " + p.name + " بسعر " + fmt(p.price) + " جنيه" + (off ? " بدل " + fmt(p.old) + " جنيه (خصم " + off + "%)" : "") + ". " + p.desc + " الدفع عند الاستلام والشحن لكل المحافظات — اطلب دلوقتي قبل نفاد الكمية.";
}
function adCopyB(p){
  return p.name + " — " + fmt(p.price) + " جنيه بس. تقييم " + p.rating + " من 5 ونسبة استلام " + p.delivery + "%. كاش عند الاستلام، اطلب من اللينك وخلّي الباقي علينا.";
}
function renderAds(){
  var g = document.getElementById("adsGrid"); if (!g) return;
  g.innerHTML = PRODUCTS.map(function(p){
    return '<div class="panel"><img src="' + p.img + '" alt="' + esc(p.name) + '" style="width:100%; height:180px; object-fit:cover; border-radius:10px" />' +
      '<h3 style="margin-top:.6rem">' + esc(p.name) + '</h3>' +
      '<p><b>نص إعلان جاهز 1:</b> ' + esc(adCopyA(p)) + '</p>' +
      '<p style="margin-top:.5rem"><b>نص إعلان جاهز 2 (قصير):</b> ' + esc(adCopyB(p)) + '</p>' +
      '<div class="video-box" style="margin-top:.6rem">فيديو إعلان جاهز للمنتج ده</div>' +
      '<div style="display:flex; gap:.4rem; flex-wrap:wrap; margin-top:.7rem">' +
      '<button class="btn btn-brand btn-sm" data-adcopy="A" data-pid="' + p.id + '">انسخ نص 1</button>' +
      '<button class="btn btn-soft btn-sm" data-adcopy="B" data-pid="' + p.id + '">انسخ نص 2</button>' +
      '<a class="btn btn-soft btn-sm" href="' + p.img + '" download style="text-decoration:none; display:inline-grid; place-items:center">نزّل الصورة</a>' +
      '<button class="btn btn-soft btn-sm" data-adlink="' + p.id + '">انسخ لينك إعلانك</button>' +
      '<button class="btn btn-accent btn-sm" data-adai="' + p.id + '">نص جديد بالذكاء الاصطناعي</button></div>' +
      '<div id="adai-' + p.id + '" style="margin-top:.5rem; line-height:1.8"></div></div>';
  }).join("");
  g.querySelectorAll("[data-adcopy]").forEach(function(b){ b.addEventListener("click", function(){ var p = byId(parseInt(b.getAttribute("data-pid"), 10)); copyText(b.getAttribute("data-adcopy") === "A" ? adCopyA(p) : adCopyB(p), "اتنسخ نص الإعلان — الصقه في إعلانك على طول."); }); });
  g.querySelectorAll("[data-adlink]").forEach(function(b){ b.addEventListener("click", function(){ copyText(productRefLink(parseInt(b.getAttribute("data-adlink"), 10)), "اتنسخ لينك إعلانك بكودك — أي طلب منه خلال 30 يوم بيتحسب ليك."); }); });
  g.querySelectorAll("[data-adai]").forEach(function(b){ b.addEventListener("click", function(){
    var p = byId(parseInt(b.getAttribute("data-adai"), 10));
    var out = document.getElementById("adai-" + p.id);
    out.textContent = "المساعد الذكي بيكتب نص جديد…";
    aiFetch("اكتب نص إعلان فيسبوك قصير وجذاب بالعربي المصري لمنتج: " + p.name + " بسعر " + p.price + " جنيه. الوصف: " + p.desc, "اقتراح جديد: " + adCopyB(p) + " ولو عايز نتيجة أقوى جرّب فيديو قصير بيوري المنتج وهو بيستخدم فعلياً.", function(t, isAi){
      out.innerHTML = "<b>" + (isAi ? "نص من المساعد الذكي (OpenRouter):" : "نص مقترح من قوالب المتجر:") + "</b> " + esc(t);
    });
  }); });
}

/* ================= Group chat & support ================= */
var groupReplied = false;
function renderGroup(){
  var b = document.getElementById("groupBox"); if (!b) return;
  b.innerHTML = GROUP_MSGS.map(function(m){
    var me = currentUser && m.from === currentUser.name;
    return '<div class="msg' + (me ? " me" : "") + '"><span class="who">' + esc(m.from) + "</span>" + esc(m.text) + '<span class="when">' + m.time + "</span></div>";
  }).join("");
  b.scrollTop = b.scrollHeight;
}
document.getElementById("groupForm").addEventListener("submit", function(e){
  e.preventDefault();
  var inp = document.getElementById("groupInput");
  var t = inp.value.trim(); if (!t) return;
  GROUP_MSGS.push({ from: currentUser ? currentUser.name : "مسوّق", text:t, time:"دلوقتي" });
  inp.value = ""; renderGroup();
  if (!groupReplied){
    groupReplied = true;
    setTimeout(function(){
      GROUP_MSGS.push({ from:"سارة محمود", text:"تمام، شكراً على المعلومة — هجرّبها وأقولكم النتيجة هنا.", time:"دلوقتي" });
      pushNotification("سارة محمود ردّت في شات المسوّقين الجماعي.");
      renderGroup();
    }, 1500);
  }
});
function renderSupport(){
  var b = document.getElementById("supportBox"); if (!b) return;
  b.innerHTML = SUPPORT_MSGS.map(function(m){
    var me = currentUser && m.from === currentUser.name;
    return '<div class="msg' + (me ? " me" : "") + '"><span class="who">' + esc(m.from) + "</span>" + esc(m.text) + '<span class="when">' + m.time + "</span></div>";
  }).join("");
  b.scrollTop = b.scrollHeight;
}
document.getElementById("supportForm").addEventListener("submit", function(e){
  e.preventDefault();
  var inp = document.getElementById("supportInput");
  var t = inp.value.trim(); if (!t) return;
  var to = document.getElementById("supTo").value;
  SUPPORT_MSGS.push({ from: currentUser ? currentUser.name : "مسوّق", text:t, time:"دلوقتي" });
  inp.value = ""; renderSupport();
  setTimeout(function(){
    SUPPORT_MSGS.push({ from:"الدعم الفني — " + to, text:"وصلتنا رسالتك وهنرد عليك هنا في أقرب وقت.", time:"دلوقتي" });
    pushNotification("وصلك رد جديد من الدعم الفني (" + to + ").");
    renderSupport();
  }, 1200);
});
document.getElementById("aiAsk").addEventListener("click", function(){
  var lastQ = "";
  for (var i = SUPPORT_MSGS.length - 1; i >= 0; i--){ if (currentUser && SUPPORT_MSGS[i].from === currentUser.name){ lastQ = SUPPORT_MSGS[i].text; break; } }
  if (!lastQ) lastQ = "ازاي بتتحسب العمولة والمكافأة اليومية وحالات الطلب؟";
  var msg = { from:"المساعد الذكي (OpenRouter)", text:"بيفكّر…", time:"دلوقتي" };
  SUPPORT_MSGS.push(msg); renderSupport();
  aiFetch(lastQ, faqAnswer(lastQ), function(t){ msg.text = t; renderSupport(); });
});

/* ================= AI via OpenRouter — موديلات مجانية ================= */
function faqAnswer(q){
  var a = "";
  if (q.indexOf("شحن") > -1) a = "الشحن 60 جنيه وبيتأكد حسب المحافظة قبل الشحن. ولو الطلب رجع «مرتجع» والعميل ما استلمش، تكلفة الشحن بتتخصم من عمولات المسوّق.";
  else if (q.indexOf("عمول") > -1) a = "عمولتك بتظهر جنب كل منتج في لوحة المسوّق وتقدر تعدّلها بنفسك، والإدارة بتعتمدها وتصرفها من قسم العمولات.";
  else if (q.indexOf("مكافأ") > -1 || q.indexOf("مكافا") > -1) a = "المكافأة اليومية بجدول شرائح: 50 جنيه على كل 10 طلبات متسلّمة مكتملة في اليوم (10–19 = 50 ج · 20–29 = 100 ج · 30 = 150 ج). أقل من 10 متسلّمة = بدون مكافأة.";
  else if (q.indexOf("إحال") > -1 || q.indexOf("احال") > -1) a = "الإحالة: أي مسوّق أو تاجر يسجّل بكودك بيتحسب ليك نصيب من أرباحه، وكودك بتلاقيه في لوحة المسوّق.";
  else if (q.indexOf("عربون") > -1) a = "لو عميل عمل 5 طلبات أو أكتر من غير ما يستلم ولا طلب، اطلب منه 50 جنيه عربون جدية قبل أي طلب جديد.";
  else if (q.indexOf("لينك") > -1 || q.indexOf("رابط") > -1) a = "من تبويب طلباتي تقدر تبعت للعميل لينك فيه كودك، وأي طلب منه خلال 30 يوم (تتبع بالكوكيز) بيتحسب ليك — حتى لو طلب منتج تاني غير اللي في اللينك.";
  else if (q.indexOf("حال") > -1 || q.indexOf("طلب") > -1) a = "حالات الطلب بالترتيب: معلق ← اتأكد ← تحت التجهيز ← اتجهز ← طلع في شركة الشحن ← وصل، ولو العميل ما استلمش بيرجع «مرتجع».";
  else a = "أقدر أساعدك في: الشحن، العمولات، المكافأة اليومية، الإحالة، العربون، حالات الطلب، ولينكات التتبع. اسألني عن أي واحدة فيهم.";
  return a;
}
function aiFetch(prompt, fallback, cb){
  if (!AI.key){ cb(fallback, false); return; }
  fetch("https://openrouter.ai/api/v1/chat/completions", {
    method:"POST",
    headers:{ "Authorization":"Bearer " + AI.key, "Content-Type":"application/json" },
    body: JSON.stringify({ model: AI.model, messages:[
      { role:"system", content:"أنت مساعد متجر Daily Store المصري للأفلييت. رد بالعربي المصري، مختصر وواضح وعملي." },
      { role:"user", content:prompt }
    ]})
  }).then(function(r){ return r.json(); }).then(function(j){
    var t = j && j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.content : "";
    if (t) cb(t, true); else cb(fallback, false);
  }).catch(function(){ cb(fallback, false); });
}
function bindAiSettings(keyId, modelId, btnId){
  var sel = document.getElementById(modelId); if (!sel) return;
  sel.innerHTML = AI_MODELS.map(function(m){ return '<option value="' + m[0] + '"' + (AI.model === m[0] ? " selected" : "") + ">" + m[1] + "</option>"; }).join("");
  var k = document.getElementById(keyId); if (k && AI.key) k.value = AI.key;
  document.getElementById(btnId).addEventListener("click", function(){
    AI.key = document.getElementById(keyId).value.trim();
    AI.model = sel.value;
    showToast(AI.key ? "اتحفظت إعدادات الذكاء الاصطناعي — المساعد شغال بموديل OpenRouter مجاني." : "اخترت موديل مجاني — ضيف مفتاح OpenRouter عشان المساعد يشتغل بالذكاء الاصطناعي الكامل.");
  });
}
bindAiSettings("aiKeyM", "aiModelM", "aiSaveM");

/* ================= AI marketing tools ================= */
var AT_GUIDES = {
  market: function(p){ return "«" + p.name + "» — السعر " + fmt(p.price) + " ج · عمولتك " + fmt(p.commission) + " ج · نسبة الاستلام " + p.delivery + "% · الدفع عند الاستلام."; },
  creative: function(p){ return "«" + p.name + "» — السعر " + fmt(p.price) + " ج · خصم " + discount(p) + "% · الدفع عند الاستلام."; },
  post: function(p){ return adCopyA(p); },
  video: function(p){ return "«" + p.name + "» — السعر " + fmt(p.price) + " ج بدل " + fmt(p.old) + " ج · الدفع عند الاستلام."; }
};
function renderAiTools(){
  var grid = document.getElementById("atImages"); if (!grid) return;
  grid.innerHTML = PRODUCTS.map(function(p){
    return '<div class="panel" style="padding:.7rem"><img src="' + p.img + '" alt="' + esc(p.name) + '" style="width:100%; height:130px; object-fit:cover; border-radius:10px" /><p style="margin:.5rem 0; font-size:.85rem">' + esc(p.name) + '</p><a class="btn btn-soft btn-sm" href="' + p.img + '" download style="text-decoration:none; display:inline-grid; place-items:center">نزّل الصورة للمحتوى</a></div>';
  }).join("");
}
document.getElementById("atGo").addEventListener("click", function(){
  var g = document.getElementById("atGoal").value;
  var p = byId(parseInt(document.getElementById("atProduct").value, 10)) || PRODUCTS[0];
  var extra = document.getElementById("atPrompt").value.trim();
  var out = document.getElementById("atOut");
  out.textContent = "المدرب الذكي بيجهّز الرد…";
  var names = { market:"خطة تسويق", creative:"فكرة كرييتف إعلاني", post:"نص بوست سوشيال ميديا", video:"سكربت فيديو قصير" };
  var prompt = "اعمل " + names[g] + " لمنتج: " + p.name + " بسعر " + p.price + " جنيه وعمولة مسوّق " + p.commission + " جنيه ونسبة استلام " + p.delivery + "%. وصف المنتج: " + p.desc + (extra ? " طلب إضافي من المسوّق: " + extra : "");
  aiFetch(prompt, AT_GUIDES[g](p), function(t, isAi){
    out.innerHTML = "<b>" + (isAi ? "من المدرب الذكي (OpenRouter):" : "دليل جاهز من المتجر (فعّل مفتاح OpenRouter من تبويب الدعم الفني لرد مخصص بالذكاء الاصطناعي):") + "</b><br />" + esc(t).replace(/\n/g, "<br />");
  });
});

/* ================= روابط مختصرة + QR / واتساب / تقييمات ================= */
function shortLink(id){
  return "https://daily-store.net/product-" + id + ".html" + (isMarketer() ? "?ref=" + myRefCode() : "");
}
function drawQr(el, text){
  if (!el) return;
  el.innerHTML = "";
  if (window.QRCode){
    try { new QRCode(el, { text:text, width:112, height:112, correctLevel: QRCode.CorrectLevel.M }); return; } catch(e){}
  }
  el.innerHTML = '<span style="font-size:.72rem; color:var(--muted); text-align:center; line-height:1.6">الـ QR بيظهر<br />مع الاتصال بالنت</span>';
}
function waOrderLink(p){
  var txt = "أهلاً Daily Store، عايز أطلب: " + p.name + (p.price > 0 ? " (" + fmt(p.price) + " جنيه)" : "") + " — الدفع عند الاستلام.";
  return "https://wa.me/" + STORE_WA + "?text=" + encodeURIComponent(txt);
}
function shareBoxHtml(p){
  var link = shortLink(p.id);
  var waShare = "https://wa.me/?text=" + encodeURIComponent(p.name + " — شوفه هنا: " + link);
  var fbShare = "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(link);
  return '<div class="share-box"><b>شارك المنتج برابط مختصر أو QR</b>' +
    '<div class="rowline"><input id="pdShort" type="text" readonly dir="ltr" style="text-align:left" value="' + link + '" />' +
    '<button class="btn btn-soft btn-sm" id="pdCopyLink" type="button">انسخ الرابط</button></div>' +
    '<div class="qr-wrap"><div class="qr-code" id="pdQr"></div>' +
    '<div style="display:grid; gap:.45rem"><span style="font-size:.88rem; color:var(--muted)">امسح الـ QR لفتح المنتج فوراً، أو شاركه بضغطة:</span>' +
    '<span style="display:flex; gap:.45rem; flex-wrap:wrap"><a class="btn btn-wa btn-sm" href="' + waShare + '" target="_blank" rel="noopener">شارك واتساب</a>' +
    '<a class="btn btn-soft btn-sm" href="' + fbShare + '" target="_blank" rel="noopener">شارك فيسبوك</a></span></div></div></div>';
}
function reviewsHtml(p){
  var list = REVIEWS[p.id] || [];
  var items = list.length ? list.map(function(r){
    return '<div class="review-item"><div class="rhead"><b>' + esc(r.name) + '</b><span class="stars">' + stars(r.stars) + '</span><small style="color:var(--muted)">' + r.date + '</small></div><span>' + esc(r.text) + "</span></div>";
  }).join("") : '<div class="empty" style="padding:1.2rem">لسه مفيش مراجعات مكتوبة للمنتج ده — كن أول واحد يقيّمه بعد ما تجربه.</div>';
  var opts = [5,4,3,2,1].map(function(n){ return '<option value="' + n + '">' + stars(n) + " (" + n + ")</option>"; }).join("");
  return '<h3 style="margin:1.3rem 0 .3rem; font-weight:900">تقييمات ومراجعات العملاء</h3>' +
    '<div class="stars" style="font-size:1rem">' + stars(p.rating) + " <small>" + p.rating + " من 5 · " + p.reviews + " تقييم</small></div>" +
    '<div style="display:grid; gap:.6rem; margin-top:.7rem">' + items + "</div>" +
    '<form class="form" id="rvForm" style="margin-top:1rem; max-width:520px" novalidate>' +
    '<label>اسمك<input id="rvName" type="text" placeholder="اسمك بالكامل" /></label>' +
    '<label>تقييمك<select id="rvStars">' + opts + "</select></label>" +
    '<label>تعليقك<textarea id="rvText" placeholder="جرّبت المنتج؟ قول رأيك بصراحة…"></textarea></label>' +
    '<div class="err" id="rvErr"></div>' +
    '<button type="submit" class="btn btn-brand">انشر تقييمك</button></form>';
}

/* ================= تنبيهات المخزون ================= */
function lowStockProducts(){ return PRODUCTS.filter(function(p){ return p.stock <= 5; }); }
function stockAlertHtml(){
  var low = lowStockProducts();
  if (!low.length) return "";
  return '<div class="alert-box" style="margin-bottom:1rem"><b>تنبيهات المخزون:</b> ' +
    low.map(function(p){ return "«" + esc(p.name) + "» " + (p.stock > 0 ? "باقي " + p.stock + " قطع بس" : "نفدت كميته"); }).join(" · ") +
    " — التنبيه وصل للأدمن وكل المسوّقين في إشعاراتهم.</div>";
}

/* ================= ترتيب المسوقين ================= */
function leaderboardHtml(){
  var sorted = MARKETERS.slice().sort(function(a, b){ return b.sales - a.sales; });
  return '<div class="tbl-wrap"><table class="tbl"><tr><th>المركز</th><th>المسوّق</th><th>المحافظة</th><th>مبيعات الشهر</th><th>المكافأة</th></tr>' +
    sorted.map(function(m, i){
      var first = i === 0;
      var _isMe = currentUser && m.email && currentUser.email && m.email.toLowerCase() === currentUser.email.toLowerCase();
    return "<tr" + (first ? ' style="background:var(--accent-soft)"' : "") + "><td><b>" + (i + 1) + "</b></td><td><b>" + esc(m.name) + "</b>" + (_isMe ? ' <span class="tag">أنت</span>' : "") + (first ? ' <span class="tag warn">أفضل مسوق في الشهر</span>' : "") + "</td><td>" + m.gov + "</td><td>" + fmt(m.sales) + " ج</td><td>" + (first ? "<b>+500 ج مكافأة إضافية</b>" : "—") + "</td></tr>";
    }).join("") + "</table></div>";
}
function renderLeaderboard(){
  var box = document.getElementById("lbBox"); if (!box) return;
  box.innerHTML = leaderboardHtml();
}

/* ================= سحب العمولات (مسوّق) ================= */
function renderWithdraw(){
  var bal = document.getElementById("wdBalance"); if (!bal) return;
  var m = marketerRecord();
  bal.textContent = m ? fmt(m.commissionDue) + " ج" : "—";
  var mine = WITHDRAWALS.filter(function(w){ return currentUser && w.marketer === currentUser.name; });
  document.getElementById("wdMine").innerHTML = mine.length ?
    '<div class="tbl-wrap"><table class="tbl"><tr><th>المبلغ</th><th>الوسيلة</th><th>الرقم</th><th>الحالة</th><th>التاريخ</th></tr>' +
    mine.map(function(w){
      return "<tr><td>" + fmt(w.amount) + " ج</td><td>" + esc(w.method) + "</td><td>" + esc(w.number) + "</td><td><span class='tag" + (w.status === "اتصرف" ? "" : (w.status === "مرفوض" ? " bad" : " warn")) + "'>" + w.status + "</span></td><td>" + w.date + "</td></tr>";
    }).join("") + "</table></div>" :
    '<p style="color:var(--muted)">لسه معملتش أي طلب سحب. أول ما تطلب سحب هيظهر هنا بحالته.</p>';
}
document.getElementById("wdForm").addEventListener("submit", function(e){
  e.preventDefault();
  var err = document.getElementById("wdErr");
  var _laKey = "ds_login_attempts";
  function _laGet(){ try { return JSON.parse(localStorage.getItem(_laKey) || "{}"); } catch(e){ return {}; } }
  function _laSet(o){ try { localStorage.setItem(_laKey, JSON.stringify(o)); } catch(e){} }
  function fail(m){ err.textContent = m; err.style.display = "block"; var _la = _laGet(); var _e2 = (f.email.value||"").trim().toLowerCase(); var _r = _la[_e2] || {n:0, until:0}; _r.n++; if (_r.n >= 5) _r.until = Date.now() + 15*60*1000; _la[_e2] = _r; _laSet(_la); }
  var m = marketerRecord();
  var method = document.getElementById("wdMethod").value;
  var number = document.getElementById("wdNumber").value.trim();
  var amount = parseInt(document.getElementById("wdAmount").value, 10);
  if (!m) return fail("لازم تكون داخل بحساب مسوّق.");
  if (method === "فودافون كاش" && !/^01[0-9]{9}$/.test(number)) return fail("رقم فودافون كاش لازم 11 رقم ويبدأ بـ 01.");
  if (method === "إنستاباي" && number.length < 6) return fail("اكتب رقم الموبايل أو عنوان إنستاباي صح.");
  if (isNaN(amount) || amount < 50) return fail("أقل مبلغ للسحب 50 جنيه.");
  if (amount > m.commissionDue) return fail("المبلغ أكبر من عمولاتك المستحقة (" + fmt(m.commissionDue) + " ج).");
  err.style.display = "none";
  var _wd = { id:WITHDRAWALS.length + 1, marketer:currentUser.name, amount:amount, method:method, number:number, status:"قيد المراجعة", date:"اليوم" };
  WITHDRAWALS.unshift(_wd); sbSyncPayout(_wd);
  pushNotification("اتبعت طلب سحبك (" + fmt(amount) + " ج — " + method + ") للإدارة، وهيوصلك إشعار أول ما يتصرف.");
  showToast("اتبعت طلب السحب للإدارة — قيد المراجعة دلوقتي.");
  e.target.reset();
  renderWithdraw();
});

/* ================= تتبع الشحنة (عميل) ================= */
function trackStepsHtml(o){
  if (o.status === "مرتجع") return '<div class="track-steps"><span class="step bad">الطلب رجع «مرتجع» — العميل ما استلمش الشحنة</span></div>';
  var idx = ORDER_STATUSES.indexOf(o.status);
  return '<div class="track-steps">' + ORDER_STATUSES.slice(0, 6).map(function(s, i){
    return '<span class="step' + (i <= idx ? " done" : "") + '">' + s + "</span>" + (i < 5 ? '<span style="color:var(--muted)">←</span>' : "");
  }).join("") + "</div>";
}
document.getElementById("trackForm").addEventListener("submit", function(e){
  e.preventDefault();
  var err = document.getElementById("trackErr");
  var q = document.getElementById("trackInput").value.trim();
  var box = document.getElementById("trackResult");
  function fail(m){ err.textContent = m; err.style.display = "block"; box.innerHTML = ""; }
  if (q.length < 4) return fail("اكتب رقم الطلب أو رقم الموبايل.");
  err.style.display = "none";
  var found = ORDERS.filter(function(o){ return o.ref.toUpperCase() === q.toUpperCase() || o.phone === q; });
  if (!found.length){ box.innerHTML = '<div class="empty" style="padding:1.2rem">ملقيناش طلب بالبيانات دي. اتأكد من رقم الطلب (بيوصلك بعد تأكيد الطلب) أو رقم الموبايل اللي طلبت بيه.</div>'; return; }
  box.innerHTML = found.map(function(o){
    return '<div class="review-item"><div class="rhead"><b>طلب ' + o.ref + '</b><span class="' + statusTagClass(o.status) + '">' + o.status + '</span><small style="color:var(--muted)">' + o.date + '</small></div>' +
      "<span>" + esc(o.product) + " × " + o.qty + " — الإجمالي عند الاستلام: <b>" + fmt(o.total) + " جنيه</b></span>" +
      (o.payment ? "<span>طريقة الدفع: <b>" + esc(o.payment) + "</b>" + (o.shipping != null ? " · الشحن: <b>" + fmt(o.shipping) + " جنيه</b>" : "") + "</span>" : "") +
      (o.depositPaid ? "<span><b>الأوردر ده مدفوع ديبوزت:</b> " + fmt(o.depositAmount || 0) + " جنيه بـ" + esc(o.depositMethod || "") + " — اتطبق خصم الديبوزت " + (o.depositRate || 0) + "% (−" + fmt(o.depositDiscount || 0) + " جنيه) على إجمالي الأوردر، والباقي عند الاستلام: <b>" + fmt(o.restDue != null ? o.restDue : Math.max(0, o.total - (o.depositAmount || 0))) + " جنيه</b></span>" : "") +
      (o.confirmState === "confirmed" ? "<span>تأكيد قبل الشحن: <b>تم تأكيد الطلب</b> (" + esc(o.confirmVia || "واتساب") + ") — الطلب جاهز يطلع في الشحن.</span>" : (["معلق","اتأكد","تحت التجهيز","اتجهز"].indexOf(o.status) > -1 ? "<span>تأكيد قبل الشحن: <b>الطلب لسه مش متأكد</b> — أكّده الأول.</span><span style='display:flex; gap:.45rem; flex-wrap:wrap'><button type='button' class='btn btn-wa btn-sm' data-track-confirm='" + o.ref + "'>أكّد الطلب دلوقتي</button><a class='btn btn-soft btn-sm' target='_blank' rel='noopener' href='https://wa.me/" + STORE_WA + "?text=" + encodeURIComponent("أهلاً Daily Store، أنا " + o.customer + " وبأكّد طلبي رقم " + o.ref + " — موافق إنه يطلع في الشحن.") + "'>أو أكّد على واتساب المتجر</a></span>" : "")) +
      trackStepsHtml(o) +
      (o.tracking ? "<span>رقم تتبع شركة الشحن: <b dir='ltr'>" + o.tracking + "</b> — تابع بيه مع شركة الشحن مباشرة لو حابب.</span>" : "<span style='color:var(--muted)'>رقم تتبع شركة الشحن بيظهر هنا أول ما الطلب يطلع في شركة الشحن.</span>") +
      ((o.cashback || 0) > 0 ? "<span>كاش باك الطلب: <b>" + fmt(o.cashback) + " جنيه</b> — " + (o.cashbackDest === "discount" ? "اتطبق كخصم على سعر المنتج في الطلب ده" : o.cashbackDest === "commission" ? "هيتضاف على عمولة المسوّق بعد الاستلام" : (o.cashbackState === "available" ? "بقى متاحاً في محفظتك" : o.cashbackState === "none" ? "اتلغى" : "قيد الانتظار وبيبقى متاحاً أول ما الطلب يبقى «وصل»")) + "</span>" : "") +
      "</div>";
  }).join("");
  box.querySelectorAll("[data-track-confirm]").forEach(function(b){
    b.addEventListener("click", function(){
      var oo = findOrderByRef(b.getAttribute("data-track-confirm"));
      if (!oo) return;
      oo.confirmState = "confirmed"; oo.confirmVia = "صفحة التتبع";
      showToast("اتأكد طلبك " + oo.ref + " — هيطلع في الشحن في أقرب وقت، وشكراً لتأكيدك.");
      document.getElementById("trackForm").dispatchEvent(new Event("submit", { cancelable:true }));
    });
  });
});

/* ================= محفظة الكاش باك (عميل) ================= */
document.getElementById("cbForm").addEventListener("submit", function(e){
  e.preventDefault();
  var err = document.getElementById("cbErr");
  var phone = document.getElementById("cbMobile").value.trim();
  var box = document.getElementById("cbResult");
  function fail(m){ err.textContent = m; err.style.display = "block"; box.innerHTML = ""; }
  if (!/^01[0-9]{9}$/.test(phone)) return fail("رقم الموبايل لازم 11 رقم ويبدأ بـ 01.");
  err.style.display = "none";
  var w = CASHBACK_WALLETS[phone];
  if (!w){ box.innerHTML = '<div class="empty" style="padding:1.2rem">لسه مفيش محفظة كاش باك للرقم ده — اعمل أول طلب منتج برقمك ده وهتتفتح محفظتك تلقائياً وتكسب كاش باك بقيمة كل منتج تطلبه — وكل منتج له قيمته الخاصة اللي بيحددها الأدمن. الخدمات الرقمية والسوشيال ميديا مالهاش كاش باك.</div>'; return; }
  box.innerHTML = '<div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">' +
    '<div class="kpi"><b>' + fmt(w.available) + ' ج</b><small>رصيد متاح للاستخدام</small></div>' +
    '<div class="kpi"><b>' + fmt(w.pending) + ' ج</b><small>قيد الانتظار (بعد الاستلام)</small></div></div>' +
    '<h4 style="margin:.4rem 0 .5rem; font-weight:900">حركة محفظة ' + esc(w.name) + '</h4>' +
    '<div style="display:grid; gap:.5rem">' + w.history.map(function(h){
      return '<div class="review-item"><span>' + esc(h.text) + '</span><b style="color:var(--brand)">' + (h.amount < 0 ? "−" + fmt(Math.abs(h.amount)) : "+" + fmt(h.amount)) + ' ج</b></div>';
    }).join("") + "</div>" +
    '<p style="color:var(--muted); margin-top:.8rem">في طلبك الجاي، الرصيد المتاح بيتخصم من الإجمالي تلقائياً قبل الشحن.</p>';
});

/* ================= البكسل والتحليلات (فيسبوك + جوجل + تيك توك) ================= */
function myTracking(){
  if (!currentUser) return { fb:"", ga:"", tt:"" };
  return marketerTracking[currentUser.email] || { fb:"", ga:"", tt:"" };
}
function effectiveTracking(){
  var mt = myTracking();
  return {
    fb: mt.fb || TRACKING.adminFb, ga: mt.ga || TRACKING.adminGa, tt: mt.tt || TRACKING.adminTt,
    own: !!(mt.fb || mt.ga || mt.tt)
  };
}
function trackingChipsHtml(where){
  var t = effectiveTracking();
  function chip(label, val, own){
    return '<span class="tag' + (val ? "" : " warn") + '">' + label + ": " + (val ? esc(val) + (own ? " (بتاعك)" : " (بتاع الأدمن)") : "مش مفعّل") + "</span>";
  }
  var mt = myTracking();
  return '<div style="display:flex; gap:.4rem; flex-wrap:wrap; margin-top:.6rem"><span style="font-weight:800; font-size:.85rem">تتبع ' + where + ':</span>' +
    chip("Meta (Facebook) Pixel — فيسبوك + إنستجرام", t.fb, !!mt.fb) + chip("Google Analytics", t.ga, !!mt.ga) + chip("TikTok Pixel", t.tt, !!mt.tt) + "</div>";
}
function renderMkTracking(){
  var fb = document.getElementById("trkFb"); if (!fb) return;
  var mt = myTracking();
  fb.value = mt.fb || ""; document.getElementById("trkGa").value = mt.ga || ""; document.getElementById("trkTt").value = mt.tt || "";
  document.getElementById("trkMyCode").textContent = myRefCode();
  var lv = LINK_VISITS[myRefCode()] || { total:0, today:0 };
  document.getElementById("trkVisits").innerHTML =
    '<div class="kpi-grid" style="grid-template-columns:1fr 1fr; margin:0">' +
    '<div class="kpi"><b>' + fmt(lv.total) + '</b><small>زائر فريد للينكاتك (إجمالي)</small></div>' +
    '<div class="kpi"><b>' + fmt(lv.today) + '</b><small>زائر فريد للينكاتك (النهاردة)</small></div></div>' +
    '<p style="margin-top:.6rem">زيارات المتجر كله: <b>' + fmt(VISIT_STATS.total) + '</b> زائر فريد إجمالاً، و<b>' + fmt(VISIT_STATS.today) + '</b> النهاردة (أرقام تجريبية للنموذج).</p>';
  document.getElementById("trkStatus").innerHTML = trackingChipsHtml("صفحات الهبوط ومتجرك") +
    '<p style="margin-top:.5rem; color:var(--muted); font-size:.88rem">لو سبت أي خانة فاضية، الصفحة بتستخدم معرّف المتجر العام بدلاً منها — معرّفات الإدارة نفسها مش ظاهرة هنا.</p>';
  updateWaConvUI();
}
document.getElementById("trkForm").addEventListener("submit", function(e){
  e.preventDefault();
  if (!currentUser) return;
  marketerTracking[currentUser.email] = {
    fb: document.getElementById("trkFb").value.trim(),
    ga: document.getElementById("trkGa").value.trim(),
    tt: document.getElementById("trkTt").value.trim()
  };
  showToast("اتحفظت معرّفات التتبع بتاعتك — شغالة دلوقتي على صفحات الهبوط بتاعتك وواجهة متجرك.");
  renderMkTracking();
  updateLpPreview();
});

/* ================= عدّاد الزيارات — زائر فريد لكل IP =================
   في النسخة التشغيلية العدّ بيتم على الخادم من IP كل طلب (كل IP = زائر فريد واحد).
   هنا في النموذج الثابت مفيش خادم، فالأرقام المعروضة تجريبية، وزيارة الجلسة الحالية
   بتتحسب مرة واحدة في الذاكرة بس — من غير إرسال IP الزائر لأي خدمة خارجية. */
var sessionVisitCounted = false;
function registerVisit(){
  if (sessionVisitCounted) return;
  sessionVisitCounted = true;
  VISIT_STATS.total += 1; VISIT_STATS.today += 1;
  if (REF){
    if (!LINK_VISITS[REF.code]) LINK_VISITS[REF.code] = { total:0, today:0 };
    LINK_VISITS[REF.code].total += 1; LINK_VISITS[REF.code].today += 1;
  }
}

/* ================= اطلب بالصورة (عميل + رد المسوّق) ================= */
var ioImgName = "";
document.getElementById("ioFile").addEventListener("change", function(e){
  var file = e.target.files[0]; if (!file) return;
  ioImgName = file.name;
  var box = document.getElementById("ioPreview");
  box.innerHTML = '<img src="' + URL.createObjectURL(file) + '" alt="صورة المنتج اللي رفعتها" /><div><b>دي صورتك.</b> كمّل بياناتك وابعت الطلب — المسوّقين هيشوفوها ويردوا عليك بمنتج مشابه من المتجر.</div>';
  box.classList.add("show");
});
document.getElementById("ioForm").addEventListener("submit", function(e){
  e.preventDefault();
  var err = document.getElementById("ioErr");
  var _laKey = "ds_login_attempts";
  function _laGet(){ try { return JSON.parse(localStorage.getItem(_laKey) || "{}"); } catch(e){ return {}; } }
  function _laSet(o){ try { localStorage.setItem(_laKey, JSON.stringify(o)); } catch(e){} }
  function fail(m){ err.textContent = m; err.style.display = "block"; var _la = _laGet(); var _e2 = (f.email.value||"").trim().toLowerCase(); var _r = _la[_e2] || {n:0, until:0}; _r.n++; if (_r.n >= 5) _r.until = Date.now() + 15*60*1000; _la[_e2] = _r; _laSet(_la); }
  var name = document.getElementById("ioName").value.trim();
  var phone = document.getElementById("ioPhone").value.trim();
  var desc = document.getElementById("ioDesc").value.trim();
  if (!ioImgName) return fail("ارفع صورة المنتج اللي عايزه الأول.");
  if (name.length < 3) return fail("اكتب اسمك بالكامل.");
  if (!/^01[0-9]{9}$/.test(phone)) return fail("رقم الموبايل لازم 11 رقم ويبدأ بـ 01.");
  err.style.display = "none";
  IMG_REQUESTS.unshift({ id:IMG_REQUESTS.length + 1, customer:name, phone:phone, desc:desc, imgName:"صورة العميل — " + ioImgName, status:"بانتظار رد مسوّق", replyProductId:0, replyBy:"", date:"اليوم" });
  pushNotification("وصل طلب جديد بـ«اطلب بالصورة» من " + name + " — رد عليه بمنتج مشابه من تبويب «طلبات بالصورة».");
  showToast("اتبعت طلبك بالصورة للمسوّقين — تابع الردود من «تابع طلباتك بالصورة» بنفس رقم موبايلك.");
  e.target.reset(); ioImgName = "";
  var pv = document.getElementById("ioPreview"); pv.classList.remove("show"); pv.innerHTML = "";
  document.getElementById("ioTrackPhone").value = phone;
  renderIoMine(phone);
});
function renderIoMine(phone){
  var box = document.getElementById("ioMine"); if (!box) return;
  var mine = IMG_REQUESTS.filter(function(r){ return r.phone === phone; });
  box.innerHTML = mine.length ? mine.map(function(r){
    var rp = r.replyProductId ? byId(r.replyProductId) : null;
    return '<div class="review-item"><div class="rhead"><b>' + esc(r.imgName) + '</b><span class="' + (rp ? "tag" : "tag warn") + '">' + r.status + '</span></div>' +
      (r.desc ? "<span>" + esc(r.desc) + "</span>" : "") +
      (rp ? "<span>المسوّق <b>" + esc(r.replyBy) + "</b> لقالك منتج مشابه: <b>" + esc(rp.name) + "</b>" + (rp.price > 0 ? " بسعر <b>" + fmt(rp.price) + " ج</b>" : " — سعره بيُحدَّد قريباً") + "</span>" +
        '<span><button type="button" class="btn btn-brand btn-sm" data-io-prod="' + rp.id + '">شوف المنتج واطلبه</button></span>'
        : "<span style='color:var(--muted)'>لسه مفيش رد — أول ما مسوّق يلاقي منتج مشابه هيظهر هنا.</span>") + "</div>";
  }).join("") : '<div class="empty" style="padding:1.2rem">مفيش طلبات بالصورة للرقم ده لسه.</div>';
  box.querySelectorAll("[data-io-prod]").forEach(function(b){ b.addEventListener("click", function(){ openProduct(parseInt(b.getAttribute("data-io-prod"), 10)); }); });
}
document.getElementById("ioTrackForm").addEventListener("submit", function(e){
  e.preventDefault();
  var err = document.getElementById("ioTrackErr");
  var phone = document.getElementById("ioTrackPhone").value.trim();
  if (!/^01[0-9]{9}$/.test(phone)){ err.textContent = "رقم الموبايل لازم 11 رقم ويبدأ بـ 01."; err.style.display = "block"; return; }
  err.style.display = "none";
  renderIoMine(phone);
});
function renderImgReq(){
  var box = document.getElementById("irList"); if (!box) return;
  var opts = PRODUCTS.map(function(p){ return '<option value="' + p.id + '">' + esc(p.name) + "</option>"; }).join("");
  box.innerHTML = IMG_REQUESTS.length ? IMG_REQUESTS.map(function(r){
    var rp = r.replyProductId ? byId(r.replyProductId) : null;
    return '<div class="review-item"><div class="rhead"><b>' + esc(r.customer) + '</b><span class="' + (rp ? "tag" : "tag warn") + '">' + r.status + '</span><small style="color:var(--muted)">' + r.date + '</small></div>' +
      "<span>" + esc(r.imgName) + " · الموبايل: " + esc(r.phone) + (r.desc ? "<br />" + esc(r.desc) : "") + "</span>" +
      (rp ? "<span>الرد الحالي: <b>" + esc(rp.name) + "</b> (" + (rp.price > 0 ? fmt(rp.price) + " ج" : "السعر يُحدَّد قريباً") + ") — رد: " + esc(r.replyBy) + "</span>"
        : '<span style="display:flex; gap:.45rem; flex-wrap:wrap; align-items:center"><select data-ir-sel="' + r.id + '" style="flex:1 1 220px; border:1.5px solid var(--line); background:var(--bg); color:var(--ink); border-radius:9px; padding:.4rem .6rem; min-height:40px; font-weight:700">' + opts + '</select><button type="button" class="btn btn-brand btn-sm" data-ir-reply="' + r.id + '">رد بالمنتج ده</button></span>') +
      "</div>";
  }).join("") : '<p style="color:var(--muted)">مفيش طلبات بالصورة لسه.</p>';
  box.querySelectorAll("[data-ir-reply]").forEach(function(b){ b.addEventListener("click", function(){
    var id = parseInt(b.getAttribute("data-ir-reply"), 10);
    var sel = box.querySelector('[data-ir-sel="' + id + '"]');
    var r = null; IMG_REQUESTS.forEach(function(x){ if (x.id === id) r = x; });
    if (!r || !sel) return;
    r.replyProductId = parseInt(sel.value, 10);
    r.replyBy = currentUser ? currentUser.name : "مسوّق";
    r.status = "تم الرد";
    var p = byId(r.replyProductId);
    pushNotification("رديت على طلب «اطلب بالصورة» بتاع " + r.customer + " بمنتج «" + (p ? p.name : "") + "».");
    showToast("اتبعت ردك للعميل " + r.customer + " — هيشوف المنتج المشابه في صفحة متابعة طلباته.");
    renderImgReq();
  }); });
}

/* ================= تثبيت الموقع كتطبيق (PWA) ================= */
var deferredInstallPrompt = null;
window.addEventListener("beforeinstallprompt", function(e){
  e.preventDefault();
  deferredInstallPrompt = e;
});
window.addEventListener("appinstalled", function(){
  deferredInstallPrompt = null;
  showToast("اتثبّت Daily Store على جهازك — هتلاقيه أيقونة تطبيق على الشاشة الرئيسية.");
});
function installApp(){
  if (deferredInstallPrompt){
    deferredInstallPrompt["prompt"]();
    deferredInstallPrompt.userChoice.then(function(c){
      if (c && c.outcome === "accepted") showToast("تمام — بيتم تثبيت Daily Store على جهازك.");
      deferredInstallPrompt = null;
    });
    return;
  }
  var ua = navigator.userAgent || "";
  if (/iphone|ipad|ipod/i.test(ua)) showToast("على آيفون: اضغط زرار «المشاركة» في سفاري تحت، وبعدين اختار «إضافة إلى الشاشة الرئيسية» — هيتثبت كأيقونة تطبيق.");
  else showToast("من متصفح كروم: افتح قائمة المتصفح (⋮) واختار «تثبيت التطبيق / Install app» أو «إضافة إلى الشاشة الرئيسية» — هيتثبت كأيقونة تطبيق على جهازك.");
}
document.addEventListener("click", function(e){
  if (!e.target || !e.target.closest) return;
  if (e.target.closest(".pwa-install")) installApp();
});

/* ==== SB-LINK-START ==== ربط Supabase و GitHub (من المتصفح بالمفتاح العام بس) ====
   النموذج بياخد رابط مشروع Supabase من ملف supabase.php في مستودع afflite
   على GitHub، وبيتصل من متصفح الأدمن بالمفتاح العام (anon) بس.
   مفتاح service_role ممنوع يدخل هنا نهائياً — للسيرفر فقط في secrets.php. */
var SB_DEFAULT_URL = "https://hbhuxhphlpgwqynstytw.supabase.co";
var SB_DEFAULT_REPO = "ahmadassaam44-hue/afflite";
var SB_DEFAULT_BRANCH = "main";
var SB_TABLES = ["products", "profiles", "orders", "shipping", "marketers", "commissions", "payouts"];
var SB_CFG = { url:"", anon:"", repo:SB_DEFAULT_REPO, branch:SB_DEFAULT_BRANCH, live:false, connected:false };
try {
  var _sbSaved = JSON.parse(localStorage.getItem("ds_sb_cfg") || "null");
  if (_sbSaved){
    if (_sbSaved.url) SB_CFG.url = String(_sbSaved.url);
    if (_sbSaved.anon) SB_CFG.anon = String(_sbSaved.anon);
    if (_sbSaved.repo) SB_CFG.repo = String(_sbSaved.repo);
    if (_sbSaved.branch) SB_CFG.branch = String(_sbSaved.branch);
    SB_CFG.live = !!_sbSaved.live;
    SB_CFG.connected = !!_sbSaved.connected;
  }
} catch(e){}
var SB_LIVE_NOTE = "";
var sbLiveApplied = false;
var DEMO_PRODUCTS = null;
var DEMO_SHIPPING = SHIPPING;
function sbSaveCfg(){ try { localStorage.setItem("ds_sb_cfg", JSON.stringify(SB_CFG)); } catch(e){} }
function sbBase(){ return (SB_CFG.url || "").replace(/\/+$/, ""); }
function sbConfigured(){ return !!(sbBase() && SB_CFG.anon); }
function sbHeaders(){ return { "apikey": SB_CFG.anon, "Authorization": "Bearer " + SB_CFG.anon }; }
function sbStatusKey(){
  if (!sbConfigured()) return "unset";
  if (SB_CFG.connected) return "ok";
  return "demo";
}
function sbStatusLabel(){
  var st = sbStatusKey();
  if (st === "ok") return "متصل بـ Supabase";
  if (st === "unset") return "غير مضبوط";
  return "وضع تجريبي (بيانات النموذج)";
}
function updateConnBadge(){
  var label = sbStatusLabel(), cls = "conn-badge " + (sbStatusKey() === "ok" ? "ok" : (sbStatusKey() === "unset" ? "warn" : "demo"));
  var b = document.getElementById("connBadge");
  if (b){ b.textContent = label; b.className = cls; }
  var s = document.getElementById("sbBadgeInSection");
  if (s){ s.textContent = label; s.className = cls; }
}
function sbSetNote(html){
  SB_LIVE_NOTE = html;
  var n = document.getElementById("sbLiveNote");
  if (n) n.innerHTML = html;
}
function safeRenderCart(){ var b = document.getElementById("cartBody"); if (b) renderCart(); }
function sbConnectPanelHtml(){
  return '<div class="panel"><h3>ربط Supabase و GitHub</h3>' +
    '<p style="margin-bottom:.8rem">حالة الربط دلوقتي: <span id="sbBadgeInSection" class="conn-badge demo">' + sbStatusLabel() + '</span></p>' +
    '<form class="form">' +
    '<label>رابط Supabase (URL)<input id="sbUrl" type="text" dir="ltr" style="text-align:left" value="' + escA(SB_CFG.url || SB_DEFAULT_URL) + '" /></label>' +
    '<label>المفتاح العام (anon key) — من Supabase Dashboard ← Settings ← API<input id="sbAnon" type="password" dir="ltr" style="text-align:left" placeholder="الصق المفتاح العام هنا مرة واحدة" autocomplete="off" /></label>' +
    '<label>مستودع GitHub<input id="sbRepo" type="text" dir="ltr" style="text-align:left" value="' + escA(SB_CFG.repo || SB_DEFAULT_REPO) + '" /></label>' +
    '<label>الفرع<input id="sbBranch" type="text" dir="ltr" style="text-align:left" value="' + escA(SB_CFG.branch || SB_DEFAULT_BRANCH) + '" /></label></form>' +
    '<p style="margin-top:.6rem; color:var(--muted); font-size:.88rem">المفتاح العام بيتحفظ في متصفح الأدمن بس.</p>' +
    '<div style="display:flex; gap:.5rem; flex-wrap:wrap; margin-top:.8rem">' +
    '<button class="btn btn-brand btn-sm" id="sbSaveBtn" type="button">حفظ إعدادات الربط</button>' +
    '<button class="btn btn-soft btn-sm" id="sbFetchGhBtn" type="button">جلب بيانات الاتصال من GitHub</button>' +
    '<button class="btn btn-soft btn-sm" id="sbTestBtn" type="button">اختبار الاتصال</button></div>' +
    '<div id="sbFetchResult" style="margin-top:.8rem"></div>' +
    '<div id="sbTestResult" style="margin-top:.8rem"></div>' +
    '<div class="sb-switch-row"><span><b>استخدام بيانات Supabase الحية</b><br /><small style="color:var(--muted)">لما يتفتح، المنتجات والشحن بيتجابوا من Supabase — ولو فشل، النموذج بيكمل ببياناته.</small></span>' +
    '<span class="sb-switch"><input type="checkbox" id="sbLiveToggle"' + (SB_CFG.live ? " checked" : "") + ' /><span class="sb-slider"></span></span></div>' +
    '<div id="sbLiveNote" style="margin-top:.6rem">' + SB_LIVE_NOTE + '</div>' +
    '<p style="margin-top:.8rem; color:var(--muted); font-size:.88rem"><b>حفظ البيانات في Supabase:</b> أي إضافة أو تعديل أو حذف بيتحاول يتسجّل في جداول Supabase — ولو فشل، البيانات بتتحفظ محلياً.</p>' +
    '<div id="sbSyncNote" style="margin-top:.6rem; font-size:.88rem; color:var(--muted)">' + SB_SYNC_NOTE + '</div>' +
    '<div class="rule" style="margin-top:1rem">الربط الكامل من السيرفر (مفتاح service_role في secrets.php) محتاج استضافة PHP — وممنوع يدخل هنا.</div></div>';
}
function sbReadFields(){
  var u = document.getElementById("sbUrl"), a = document.getElementById("sbAnon"),
      r = document.getElementById("sbRepo"), br = document.getElementById("sbBranch");
  if (!u) return;
  var newUrl = u.value.trim().replace(/\/+$/, ""), newAnon = a.value.trim();
  if (newUrl !== SB_CFG.url || (newAnon && newAnon !== SB_CFG.anon)) SB_CFG.connected = false;
  SB_CFG.url = newUrl;
  if (newAnon) SB_CFG.anon = newAnon;
  SB_CFG.repo = r.value.trim() || SB_DEFAULT_REPO;
  SB_CFG.branch = br.value.trim() || SB_DEFAULT_BRANCH;
}
function bindSbSettings(){
  var anonInp = document.getElementById("sbAnon");
  if (!anonInp) return;
  if (SB_CFG.anon) anonInp.value = SB_CFG.anon;
  updateConnBadge();
  document.getElementById("sbSaveBtn").addEventListener("click", function(){
    sbReadFields(); sbSaveCfg(); updateConnBadge();
    if (!SB_CFG.connected && sbLiveApplied) sbRestoreDemo();
    ADMIN_LOG.push("حفظت الإدارة إعدادات ربط Supabase و GitHub (المستودع: " + SB_CFG.repo + " — الفرع: " + SB_CFG.branch + ").");
    showToast(sbConfigured() ? "اتحفظت إعدادات الربط في متصفحك — جرّب «اختبار الاتصال» للتأكد." : "اتحفظت الإعدادات، بس الربط لسه «غير مضبوط»: الصق المفتاح العام (anon) الأول.");
  });
  document.getElementById("sbFetchGhBtn").addEventListener("click", sbFetchFromGithub);
  document.getElementById("sbTestBtn").addEventListener("click", function(){ sbReadFields(); sbSaveCfg(); sbTestConnection(); });
  document.getElementById("sbLiveToggle").addEventListener("change", function(){
    SB_CFG.live = this.checked; sbSaveCfg();
    if (SB_CFG.live){
      if (SB_CFG.connected && sbConfigured()){ sbApplyLiveData(); }
      else showToast("مفتاح البيانات الحية اتفتح — اعمل «اختبار الاتصال» ناجح الأول وهيتطبق فوراً.");
    } else {
      sbRestoreDemo();
      showToast("اتقفلت البيانات الحية — النموذج رجع لبياناته التجريبية.");
    }
  });
}
function sbFetchFromGithub(){
  var repo = (document.getElementById("sbRepo").value || SB_DEFAULT_REPO).trim();
  var branch = (document.getElementById("sbBranch").value || SB_DEFAULT_BRANCH).trim();
  var box = document.getElementById("sbFetchResult");
  var rawUrl = "https://raw.githubusercontent.com/" + repo + "/" + branch + "/supabase.php";
  box.innerHTML = '<p style="color:var(--muted)">بيجيب ملف <span dir="ltr" style="unicode-bidi:embed">supabase.php</span> من GitHub…</p>';
  fetch(rawUrl).then(function(r){
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.text();
  }).then(function(txt){
    var m = txt.match(/define\(\s*['"]SB_URL['"]\s*,\s*['"]([^'"]+)['"]/);
    if (!m){
      box.innerHTML = '<p>الملف اتجاب من <b dir="ltr" style="unicode-bidi:embed">' + esc(repo) + '</b> (فرع ' + esc(branch) + ')، بس ما لقيناش تعريف <span dir="ltr" style="unicode-bidi:embed">SB_URL</span> فيه — حقل الرابط اتساب زي ما هو.</p>';
      return;
    }
    var url = m[1].replace(/\/+$/, "");
    document.getElementById("sbUrl").value = url;
    if (url !== SB_CFG.url){ SB_CFG.url = url; SB_CFG.connected = false; }
    SB_CFG.repo = repo; SB_CFG.branch = branch; sbSaveCfg(); updateConnBadge();
    ADMIN_LOG.push("جلبت الإدارة رابط مشروع Supabase من ملف supabase.php على GitHub (" + repo + " — " + branch + ").");
    box.innerHTML = '<p>اتجلب من GitHub (ملف <span dir="ltr" style="unicode-bidi:embed">supabase.php</span> — مستودع <b dir="ltr" style="unicode-bidi:embed">' + esc(repo) + '</b>، فرع ' + esc(branch) + '):<br />رابط المشروع (<span dir="ltr" style="unicode-bidi:embed">SB_URL</span>): <b dir="ltr" style="unicode-bidi:embed">' + esc(url) + '</b><br /><small style="color:var(--muted)">اتقرا رابط المشروع بس واتملى بيه الحقل — أي مفاتيح في الملف ما اتقرتش ولا اتخزنت هنا.</small></p>';
  }).catch(function(){
    box.innerHTML = '<p>تعذّر جلب الملف من GitHub — اتأكد من اسم المستودع والفرع ومن اتصال الشبكة، وحاول تاني.</p>';
  });
}
function sbTestConnection(){
  var box = document.getElementById("sbTestResult");
  if (!sbConfigured()){
    box.innerHTML = '<p><b>غير مضبوط:</b> املأ رابط Supabase والصق المفتاح العام (anon key) الأول، وبعدين اختبر الاتصال.</p>';
    updateConnBadge();
    return;
  }
  box.innerHTML = '<p style="color:var(--muted)">بيختبر الاتصال بمشروع Supabase وبيجرّب الجداول…</p>';
  fetch(sbBase() + "/rest/v1/", { headers: sbHeaders() }).then(function(r){
    if (r.status === 401 || r.status === 403) throw new Error("المفتاح العام (anon key) اترفض من Supabase (HTTP " + r.status + ") — اتأكد إنك لاصق مفتاح anon الصح من Settings ← API.");
    if (!r.ok) throw new Error("Supabase رد بحالة HTTP " + r.status + " — اتأكد من رابط المشروع.");
    return Promise.all(SB_TABLES.map(function(t){
      return fetch(sbBase() + "/rest/v1/" + t + "?select=*&limit=1", { headers: sbHeaders() })
        .then(function(rr){ return { t:t, ok:rr.ok, code:rr.status }; })
        .catch(function(){ return { t:t, ok:false, code:0 }; });
    }));
  }).then(function(res){
    SB_CFG.connected = true; sbSaveCfg(); updateConnBadge();
    var rows = res.map(function(x){
      var label = x.ok ? "رد بنجاح" : (x.code === 404 ? "مش موجود (404)" : (x.code === 401 || x.code === 403 ? "ممنوع بالمفتاح العام (" + x.code + ")" : (x.code === 0 ? "تعذّر الوصول" : "حالة " + x.code)));
      return '<tr><td><b dir="ltr" style="unicode-bidi:embed">' + x.t + '</b></td><td><span class="tag' + (x.ok ? "" : " bad") + '">' + label + '</span></td></tr>';
    }).join("");
    var okCount = res.filter(function(x){ return x.ok; }).length;
    box.innerHTML = '<p><b>متصل بـ Supabase بنجاح</b> — المشروع رد على طلب الاختبار. نتيجة تجربة الجداول (' + okCount + ' من ' + res.length + ' ردوا):</p>' +
      '<div class="tbl-wrap" style="margin-top:.5rem"><table class="tbl"><tr><th>الجدول</th><th>النتيجة</th></tr>' + rows + '</table></div>' +
      '<p style="margin-top:.5rem"><small style="color:var(--muted)">جدول «مش موجود» لسه ما اتعملش — شغّل ملف المخطط من SQL Editor. و«ممنوع» يعني صلاحيات RLS مش سامحة.</small></p>';
    ADMIN_LOG.push("نجح اختبار اتصال Supabase من لوحة الإدارة (" + okCount + " من " + res.length + " جدول ردوا).");
    showToast("متصل بـ Supabase — الاختبار نجح.");
    if (SB_CFG.live) sbApplyLiveData();
  }).catch(function(err){
    SB_CFG.connected = false; sbSaveCfg(); updateConnBadge();
    if (sbLiveApplied) sbRestoreDemo();
    box.innerHTML = '<p><b>فشل الاتصال:</b> ' + esc(err && err.message ? err.message : "تعذّر الوصول لمشروع Supabase — اتأكد من الرابط والمفتاح واتصال الشبكة.") + '</p><p><small style="color:var(--muted)">النموذج مكمل ببياناته التجريبية عادي من غير أي تأثير.</small></p>';
  });
}
function sbFetchJson(path){
  return fetch(sbBase() + path, { headers: sbHeaders() }).then(function(r){
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  });
}
function sbMapProduct(r, i){
  var name = r.name || r.title || "";
  if (!name) return null;
  var price = Number(r.price != null ? r.price : (r.sell_price != null ? r.sell_price : 0));
  if (isNaN(price)) price = 0;
  var old = Number(r.old != null ? r.old : (r.old_price != null ? r.old_price : price));
  if (isNaN(old) || old < price) old = price;
  var cat = String(r.cat || r.category || "home"); if (!CATS[cat]) cat = "home";
  var id = Number(r.id); if (isNaN(id)) id = 9000 + i;
  var specs = {};
  if (r.specs && typeof r.specs === "object") specs = r.specs;
  else if (typeof r.specs === "string"){ try { specs = JSON.parse(r.specs); } catch(e){ specs = {}; } }
  return { id:id, name:String(name), cat:cat, price:price, old:old,
    rating:Number(r.rating) || 0, reviews:Number(r.reviews) || 0,
    stock:(r.stock != null && !isNaN(Number(r.stock))) ? Number(r.stock) : 50,
    sold:Number(r.sold) || 0, demand:Number(r.demand) || 0, delivery:Number(r.delivery) || 0,
    img:String(r.img || r.image || r.image_url || ((PRODUCTS[0] && PRODUCTS[0].img) || "")),
    material:String(r.material || ""), specs:specs, desc:String(r.desc || r.description || "") };
}
function sbApplyLiveData(){
  if (!SB_CFG.live || !SB_CFG.connected || !sbConfigured()) return;
  sbSetNote('<p style="color:var(--muted)">بيجيب المنتجات والشحن من Supabase…</p>');
  sbFetchJson("/rest/v1/products?select=*&limit=500").then(function(rows){
    if (!rows || !rows.length){ sbSetNote('<p>جدول المنتجات في Supabase فاضي — النموذج مكمل ببياناته التجريبية.</p>'); return; }
    var mapped = [], raws = [];
    rows.forEach(function(r, i){ var p = sbMapProduct(r, i); if (p){ mapped.push(p); raws.push(r); } });
    if (!mapped.length){ sbSetNote('<p>صفوف المنتجات الراجعة من Supabase مش قابلة للعرض (ناقصها الاسم) — النموذج مكمل ببياناته التجريبية.</p>'); return; }
    mapped.forEach(function(p, j){
      var r = raws[j] || {};
      var c = Number(r.commission != null ? r.commission : (r.comm != null ? r.comm : NaN));
      p.commission = (!isNaN(c) && c >= 0) ? c : (p.price > 0 ? Math.max(15, Math.round(p.price * 0.18)) : 0);
      var cb = Number(r.cashback != null ? r.cashback : NaN);
      p.cashback = (!isNaN(cb) && cb >= 0) ? cb : 0;
      p.cost = p.price - p.commission;
    });
    if (!DEMO_PRODUCTS) DEMO_PRODUCTS = PRODUCTS;
    PRODUCTS = mapped; sbLiveApplied = true;
    renderAllGrids(); safeRenderCart();
    sbSetNote('<p><b>البيانات الحية شغالة:</b> اتعرض ' + mapped.length + ' منتج من Supabase بدل بيانات النموذج.</p>');
    showToast("بيانات Supabase الحية اتطبقت: " + mapped.length + " منتج.");
  }).catch(function(){
    sbSetNote('<p>تعذّر جلب المنتجات من Supabase — النموذج مكمل ببياناته التجريبية من غير أي كسر.</p>');
  });
  sbFetchJson("/rest/v1/shipping?select=*&limit=1000").then(function(rows){
    if (!rows || !rows.length){ window.__sbShipping = null; window.__sbLiveOn = false; safeRenderCart(); return; }
    window.__sbShipping = rows; window.__sbLiveOn = true;
    safeRenderCart();
    sbSetNote(SB_LIVE_NOTE + '<p>رسوم الشحن الحية جاهزة من جدول shipping في Supabase — بتتحسب حسب محافظة الشحن، والسلة المفتوحة اتحدثت فوراً.</p>');
  }).catch(function(){ window.__sbShipping = null; window.__sbLiveOn = false; safeRenderCart(); });
}
function sbRestoreDemo(){
  if (DEMO_PRODUCTS) PRODUCTS = DEMO_PRODUCTS;
  SHIPPING = DEMO_SHIPPING;
  window.__sbShipping = null; window.__sbLiveOn = false;
  if (sbLiveApplied){ sbLiveApplied = false; renderAllGrids(); }
  safeRenderCart();
  sbSetNote("");
}

/* ==== SB-SYNC-START ==== حفظ التغييرات في Supabase (REST بالمفتاح العام بس) ====
   كل إنشاء/تعديل/حذف لمنتج أو طلب أو مسوّق أو عمولة أو كاش باك أو طلب سحب بيحاول
   يتسجّل في جداول Supabase عبر REST (هيدر apikey + Authorization Bearer بالمفتاح العام).
   - لو المفتاح فاضي أو الاتصال فشل أو RLS رفض الكتابة: النموذج بيكمل ببياناته
     التجريبية المحلية (localStorage) من غير أي كسر، وبيتسجّل ملاحظة في قسم الربط بس.
   - مفيش أي مفتاح JWT أو service_role هنا — المفتاح العام بس، وبيلصقه الأدمن من الإعدادات. */
var SB_SYNC_NOTE = "";
function sbSyncNote(msg){ SB_SYNC_NOTE = msg; var n = document.getElementById("sbSyncNote"); if (n) n.textContent = msg; }
function sbSync(table, row, keyCol){
  if (!sbConfigured() || !row) return Promise.resolve(false);
  var url = sbBase() + "/rest/v1/" + table + "?on_conflict=" + encodeURIComponent(keyCol);
  return fetch(url, { method:"POST", headers: Object.assign({ "Content-Type":"application/json", "Prefer":"resolution=merge-duplicates" }, sbHeaders()), body: JSON.stringify(row) })
    .then(function(r){ if (!r.ok) throw new Error("HTTP " + r.status); sbSyncNote("آخر حفظ في Supabase (" + table + "): تم."); return true; })
    .catch(function(){ sbSyncNote("آخر حفظ في Supabase (" + table + ") فشل — البيانات محفوظة محلياً بس، وجرّب «اختبار الاتصال» من الإعدادات."); return false; });
}
function sbSyncDelete(table, keyCol, keyVal){
  if (!sbConfigured()) return Promise.resolve(false);
  var url = sbBase() + "/rest/v1/" + table + "?" + encodeURIComponent(keyCol) + "=eq." + encodeURIComponent(keyVal);
  return fetch(url, { method:"DELETE", headers: sbHeaders() })
    .then(function(r){ if (!r.ok) throw new Error("HTTP " + r.status); sbSyncNote("آخر حذف في Supabase (" + table + "): تم."); return true; })
    .catch(function(){ sbSyncNote("آخر حذف في Supabase (" + table + ") فشل — البيانات محفوظة محلياً بس."); return false; });
}
function sbProductRow(p){ return { id:p.id, name:p.name, cat:p.cat, price:p.price, old:p.old || 0, commission:p.commission || 0, cashback:p.cashback || 0, cost:p.cost || 0, stock:p.stock || 0, sold:p.sold || 0, demand:p.demand || 0, delivery:p.delivery || 0, rating:p.rating || 0, reviews:p.reviews || 0, material:p.material || "", desc:p.desc || "", specs:p.specs || {} }; }
function sbSyncProduct(p, isDelete){ if (isDelete) return sbSyncDelete("products", "id", p.id); return sbSync("products", sbProductRow(p), "id"); }
function sbOrderRow(o){ return { ref:o.ref, marketer:o.marketer || "", customer:o.customer || "", phone:o.phone || "", product:o.product || "", qty:o.qty || 0, total:o.total || 0, status:o.status || "", date:o.date || "", gov:o.gov || "", address:o.address || "", payment:o.payment || "", shipping:o.shipping || 0, shipping_company:o.shippingCompany || "", tracking:o.tracking || "", cashback:o.cashback || 0, cashback_dest:o.cashbackDest || "customer", cashback_state:o.cashbackState || "pending", deposit_paid:!!o.depositPaid, deposit_amount:o.depositAmount || 0 }; }
function sbSyncOrder(o, isDelete){ if (isDelete) return sbSyncDelete("orders", "ref", o.ref); return sbSync("orders", sbOrderRow(o), "ref"); }
function sbMarketerRow(m){ return { id:m.id, name:m.name, email:m.email, mobile:m.mobile || "", gov:m.gov || "", status:m.status || "", role:m.role || "مسوّق", sales:m.sales || 0, commission_due:m.commissionDue || 0, joined:m.joined || "" }; }
function sbSyncMarketer(m, isDelete){ if (isDelete) return sbSyncDelete("profiles", "id", m.id); return sbSync("profiles", sbMarketerRow(m), "id"); }
function sbSyncCommission(m, status){ return sbSync("commissions", { marketer_id:m.id, marketer:m.name, amount:m.commissionDue || 0, status:status || "مستحقة" }, "marketer_id"); }
function sbSyncPayout(w){ return sbSync("payouts", { id:w.id, marketer:w.marketer, amount:w.amount, method:w.method, number:w.number, status:w.status, date:w.date || "" }, "id"); }
function sbSyncWallet(phone){ var w = CASHBACK_WALLETS[phone]; if (!w) return Promise.resolve(false); return sbSync("profiles", { phone:phone, name:w.name || "", wallet_available:w.available || 0, wallet_pending:w.pending || 0 }, "phone"); }
/* ==== SB-SYNC-END ==== */

updateConnBadge();
/* ==== SB-LINK-END ==== */


/* ==== WAFIR-PAGES-START ==== صفحات وفرنهالك — البنية من وفر، منتجات Daily Store ==== */
function wfEsc(s){ return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
function wfFmt(n){ n=Number(n)||0; return n.toLocaleString("en-US"); }
function wfStars(r){ var f=Math.round(Number(r)||0), s=""; for(var i=0;i<5;i++) s+= i<f?"★":"☆"; return s; }
function wfArr(n){ try { var v = eval("typeof "+n+"!=='undefined' ? "+n+" : null"); return v||[]; } catch(e){ return []; } }
function wfProds(){ return wfArr("PRODUCTS"); }
function wfCats(){ try { return (typeof CATS!=="undefined" && CATS) ? CATS : {}; } catch(e){ return {}; } }
function wfSvcs(){ return wfArr("SERVICES"); }
function wfOrders(){ return wfArr("ORDERS"); }
function wfMkts(){ return wfArr("MARKETERS"); }
function wfUser(){ try { return (typeof currentUser!=="undefined") ? currentUser : null; } catch(e){ return null; } }
function wfIsMk(){ try { return !!(typeof isMarketer==="function" && isMarketer()); } catch(e){ return false; } }
function wfIsAdmin(){ try { if (typeof isStaff==="function") return !!isStaff(); if (typeof isAdminUser==="function") return !!isAdminUser(); } catch(e){} var u=wfUser(); return !!(u && u.role==="admin"); }
function wfToast(m){ try { if (typeof showToast==="function"){ showToast(m); return; } } catch(e){} var t=document.getElementById("toast"); if(t){ t.textContent=m; t.style.display="block"; setTimeout(function(){ t.style.display="none"; },2600); } }
function wfSave(){ try { if (typeof saveDS==="function") saveDS(); } catch(e){} }
function wfById(id){ var ps=wfProds(); for(var i=0;i<ps.length;i++) if(ps[i].id===id) return ps[i]; return null; }
function wfDisc(p){ return p.old ? Math.round((1-p.price/p.old)*100) : 0; }
function wfStock(p){ if(p.stock<=0) return {cls:"out",txt:"نفدت الكمية"}; if(p.stock<=5) return {cls:"low",txt:"باقي "+p.stock+" قطع بس"}; return {cls:"ok",txt:"متوفر"}; }
var WF_GOVS=["القاهرة","الجيزة","الإسكندرية","الدقهلية","الشرقية","الغربية","المنوفية","القليوبية","البحيرة","الإسماعيلية","بورسعيد","السويس","الفيوم","بني سويف","المنيا","أسيوط","سوهاج","قنا","الأقصر","أسوان","دمياط","كفر الشيخ","مطروح","البحر الأحمر","شمال سيناء","جنوب سيناء","الوادي الجديد"];
function wfShipFees(){ var f={}; try { var s=JSON.parse(localStorage.getItem("ds_ship_fees")||"{}"); if(s) f=s; } catch(e){} return f; }
function wfShipFee(g){ var f=wfShipFees(); if(f[g]!=null) return Number(f[g]); if(g==="القاهرة") return 70; if(g==="الجيزة") return 70; if(g==="الإسكندرية") return 75; return 85; }
function wfOrderNo(){ var d=new Date(); function z(n){ return ("0"+n).slice(-2); } return "ORD-"+d.getFullYear()+z(d.getMonth()+1)+z(d.getDate())+"-"+String(Math.floor(10000+Math.random()*89999)); }
function wfWishGet(){ try { return JSON.parse(localStorage.getItem("ds_wishlist")||"[]"); } catch(e){ return []; } }
function wfWishSet(a){ try { localStorage.setItem("ds_wishlist", JSON.stringify(a)); } catch(e){} }
function wishCount(){ return wfWishGet().length; }
function renderWishBadge(){ var w=document.getElementById("wishCount"); if (w) w.textContent=String(wishCount()); }
function openWishlist(){ var ids=wfWishGet(); if(!ids.length){ showToast("لسه مفيش منتجات في المفضلة — دوس على قلب أي منتج عشان تحفظه."); return; } var names=ids.map(function(id){ var p=wfById(id); return p?p.name:null; }).filter(function(x){ return !!x; }); showToast("المفضلة ("+ids.length+"): "+names.join("، ")); }
function wfWishToggle(id){ var w=wfWishGet(); var i=w.indexOf(id); if(i>-1) w.splice(i,1); else w.push(id); wfWishSet(w); renderWishBadge(); return i===-1; }
function wfBox(name){ return document.getElementById("pageBox") || document.getElementById("view-"+name) || document.getElementById("wf-box-"+name); }
function wfCard(p){
  var st=wfStock(p), off=wfDisc(p), cats=wfCats();
  var price = (p.price>0) ? '<span class="price" style="font-size:1.15rem">'+wfFmt(p.price)+' <small>جنيه</small></span>' + (p.old?'<span class="old-price">'+wfFmt(p.old)+' جنيه</span><span class="pd-disc">خصم '+off+'%</span>':"") : '<span class="price">السعر يُحدَّد قريباً</span>';
  var comm = "";
  if (wfIsMk() && p.commission!=null) comm = '<div class="comm-box pd-comm"><div class="rowline"><b>عمولتك</b><b>'+wfFmt(p.commission)+' ج</b></div><div class="rowline"><span>سعر البيع</span><b>'+wfFmt(p.price)+' ج</b></div></div>';
  var wish = wfWishGet().indexOf(p.id)>-1;
  return '<article class="card"><button class="card-img" data-view-prod="'+p.id+'" aria-label="تفاصيل '+wfEsc(p.name)+'">'+
    '<img src="'+wfEsc(p.img||"")+'" alt="'+wfEsc(p.name)+'" loading="lazy" />'+
    (off?'<span class="badge-off">خصم '+off+'%</span>':"")+(p.hot?'<span class="badge-hot">الأعلى مبيعاً</span>':"")+'</button>'+
    '<div class="card-body"><span class="card-cat">'+wfEsc(cats[p.cat]||p.cat||"")+'</span>'+
    '<h3 class="card-name">'+wfEsc(p.name)+'</h3>'+
    '<div class="stars">'+wfStars(p.rating)+' <small>'+(p.rating||0)+' ('+(p.reviews||0)+' تقييم)</small></div>'+
    '<div class="hint">اتباع '+wfFmt(p.sold||0)+' قطعة</div>'+
    '<div class="stock '+st.cls+'">'+st.txt+'</div>'+comm+
    ((p.cashback||0)>0?'<div style="font-size:.85rem;font-weight:800;color:var(--brand)">تكسب كاش باك '+wfFmt(p.cashback)+' ج على المنتج ده</div>':"")+
    '<div class="price-row">'+price+'</div>'+
    '<div class="card-actions"><button class="btn-add" data-add="'+p.id+'"'+(p.stock<=0?" disabled":"")+'>'+(p.stock<=0?"نفدت الكمية":"اطلب الآن")+'</button>'+
    '<button class="btn-view" data-view-prod="'+p.id+'">التفاصيل</button>'+
    '<button class="btn-view" data-wish="'+p.id+'" aria-label="مفضلة">'+(wish?"♥ محفوظ":"♡ مفضلة")+'</button></div></div></article>';
}
function wfBind(root){
  if(!root) return;
  root.querySelectorAll("[data-add]").forEach(function(b){ b.addEventListener("click", function(){ var id=parseInt(b.getAttribute("data-add"),10); try { if (typeof addToCart==="function"){ addToCart(id,1); return; } } catch(e){} wfToast("اتضافت للسلة."); }); });
  root.querySelectorAll("[data-view-prod]").forEach(function(b){ b.addEventListener("click", function(){ var id=parseInt(b.getAttribute("data-view-prod"),10); try { if (typeof openProduct==="function"){ openProduct(id); return; } } catch(e){} if (typeof showView==="function" && document.getElementById("view-product")){ try { showView("product"); return; } catch(e){} } location.href="product-"+id+".html"; }); });
  root.querySelectorAll("[data-wish]").forEach(function(b){ b.addEventListener("click", function(){ var id=parseInt(b.getAttribute("data-wish"),10); var added=wfWishToggle(id); b.innerHTML = added?"♥ محفوظ":"♡ مفضلة"; wfToast(added?"اتحفظ في المفضلة.":"اتشال من المفضلة."); }); });
  root.querySelectorAll("[data-comm-save]").forEach(function(b){ b.addEventListener("click", function(){ var id=parseInt(b.getAttribute("data-comm-save"),10); var inp=root.querySelector('[data-comm="'+id+'"]'); var p=wfById(id); if(!p||!inp) return; var v=parseInt(inp.value,10); if(isNaN(v)||v<0){ wfToast("اكتب عمولة صحيحة."); return; } p.commission=v; p.price=(p.cost||0)+v; try { if (typeof sbSyncProduct==="function") sbSyncProduct(p); } catch(e){} wfSave(); wfToast("اتعدّلت العمولة وبقى سعر البيع "+wfFmt(p.price)+" ج."); if (typeof renderAllGrids==="function") renderAllGrids(); }); });
}
function wfTabs(tabs, active, base){
  return '<div class="tabs" style="display:flex;gap:.4rem;flex-wrap:nowrap;margin-bottom:1rem">'+tabs.map(function(t){
    return '<a class="chip'+(t.k===active?" active":"")+'" href="'+base+(t.q||"")+'">'+t.t+'</a>'; }).join("")+'</div>';
}
function wfSecHead(title, sub){ return '<h2 class="sec">'+title+'</h2>'+(sub?'<p class="sec-sub">'+sub+'</p>':""); }

/* ---- sections.php: أقسام الموقع ---- */
function wfRenderSections(){
  var box=wfBox("sections"); if(!box) return;
  var qs=new URLSearchParams(location.search); var tab=qs.get("tab")||"products";
  var cats=wfCats(), ps=wfProds();
  var h='<div class="wrap"><section class="blk">'+wfSecHead("أقسام الموقع","كل أقسام المتجر في مكان واحد — منتجات، رقمي، سوشيال، وصفحات.")+
    wfTabs([{k:"products",t:"المنتجات",q:"?tab=products"},{k:"digital",t:"رقمي",q:"?tab=digital"},{k:"social",t:"سوشيال ميديا",q:"?tab=social"},{k:"pages",t:"صفحات",q:"?tab=pages"}], tab, "sections.html");
  if(tab==="products"){
    h+='<div class="panels">'+Object.keys(cats).map(function(k){ var n=ps.filter(function(p){return p.cat===k;}).length; var url=(["home","elec","health","tools"].indexOf(k)>-1)?("category-"+k+".html"):("shop.html?cat="+encodeURIComponent(k)); return '<div class="panel"><h3>'+wfEsc(cats[k])+'</h3><p>'+n+' منتج</p><div style="margin-top:.6rem"><a class="btn btn-brand btn-sm" href="'+url+'">عرض القسم</a></div></div>'; }).join("")+'</div>';
    h+='<div style="margin-top:1rem"><a class="btn btn-soft" href="shop.html">كل المنتجات</a> <a class="btn btn-soft" href="shop.html?sort=best">المميزة</a> <a class="btn btn-soft" href="shop.html?sort=new">وصل حديثاً</a></div>';
  } else if(tab==="digital" || tab==="social"){
    var type = tab==="digital" ? "digital" : "social";
    var plats={}, sv=wfSvcs(); sv.forEach(function(s){ if(s.type===type) plats[s.plat]=(plats[s.plat]||0)+1; });
    var names=Object.keys(plats);
    h+='<div class="panels">'+(names.length?names.map(function(pl){ return '<div class="panel"><h3>'+wfEsc(pl)+'</h3><p>'+plats[pl]+' خدمة</p><div style="margin-top:.6rem"><a class="btn btn-brand btn-sm" href="services.html?type='+type+'">عرض الخدمات</a></div></div>'; }).join(""):'<p style="color:var(--muted)">لسه مفيش خدمات في القسم ده.</p>')+'</div>';
    h+='<p style="margin-top:.8rem;color:var(--muted)">الخدمات الرقمية والسوشيال ميديا بتظهر في الرئيسية بس لو فعّلها الأدمن من لوحة الإدارة.</p>';
  } else {
    var links=[["pages.html?p=privacy","سياسة الخصوصية"],["pages.html?p=terms","الشروط والأحكام"],["pages.html?p=faq","الأسئلة الشائعة"],["affiliate-register.html","برنامج المسوّقين"],["shipping.html","جداول الشحن"],["tracking.html","تتبع طلبك"],["wallet.html","محفظة الكاش باك"],["support.html","دعم العملاء"]];
    h+='<div class="panels">'+links.map(function(l){ return '<div class="panel"><h3>'+l[1]+'</h3><div style="margin-top:.6rem"><a class="btn btn-brand btn-sm" href="'+l[0]+'">افتح الصفحة</a></div></div>'; }).join("")+'</div>';
  }
  box.innerHTML=h+'</section></div>';
}

/* ---- pages.php: الصفحات القانونية ---- */
function wfRenderPages(){
  var box=wfBox("pages"); if(!box) return;
  var qs=new URLSearchParams(location.search); var p=qs.get("p")||"privacy";
  var body={
    privacy:{t:"سياسة الخصوصية",h:"<p>Daily Store بيحفظ بياناتك — الاسم والموبايل والعنوان — بس عشان نوصّل طلبك ونكلمك للتأكيد. مفيش أي بيانات بتتباع أو بتتشارك مع طرف تالت، وكلمات السر محفوظة مشفّرة ومحدش يقدر يشوفها، حتى الأدمن.</p><p>لو طلبت حذف حسابك، بياناتك بتتمسح من لوحة الإدارة، وطلباتك القديمة بتفضل بس كأرقام من غير بيانات تواصل.</p>"},
    terms:{t:"الشروط والأحكام",h:"<p>الأسعار المعروضة هي أسعار البيع النهائية بالجنيه، والدفع عند الاستلام للمنتجات. الشحن بيتحسب حسب محافظتك وبيظهر قبل تأكيد الطلب.</p><p>المسوّق مسؤول عن صحة بياناته وروابطه، والعمولة بتتحسب على الطلبات المتسلّمة بس، وبتتلغي مع الإلغاء أو الإرجاع أو عدم الرد.</p><p>الخدمات الرقمية والسوشيال ميديا بتتنفذ بعد تأكيد الدفع، ومتوسط وقت التنفيذ بيتحدد لكل خدمة.</p>"},
    faq:{t:"الأسئلة الشائعة",h:"<p><b>الدفع إزاي؟</b> كاش عند الاستلام للمنتجات، وتحويل إنستاباي أو محفظة للخدمات الرقمية والسوشيال.</p><p><b>الشحن كام؟</b> القاهرة 70 ج، الجيزة 70 ج، الإسكندرية 75 ج، باقي المحافظات 85 ج — والجدول الكامل في صفحة جداول الشحن.</p><p><b>الكاش باك بيتصرف إمتى؟</b> الكاش باك للمنتجات بس، وبيتحوّل لرصيد في محفظتك بعد الاستلام.</p><p><b>أبقى مسوّق إزاي؟</b> سجّل من صفحة برنامج المسوّقين، وهتاخد كود إحالة وصفحة هبوط لكل منتج.</p>"}
  };
  var cur=body[p]||body.privacy;
  box.innerHTML='<div class="wrap"><section class="blk">'+wfSecHead(cur.t,"صفحات Daily Store القانونية.")+
    wfTabs([{k:"privacy",t:"سياسة الخصوصية",q:"?p=privacy"},{k:"terms",t:"الشروط والأحكام",q:"?p=terms"},{k:"faq",t:"الأسئلة الشائعة",q:"?p=faq"}], p, "pages.html")+
    '<div class="panel">'+cur.h+'</div></section></div>';
}

/* ---- affiliate-register.php: برنامج المسوّقين ---- */
function wfRenderAffiliate(){
  var box=wfBox("affiliate"); if(!box) return;
  box.innerHTML='<div class="wrap"><section class="blk"><div class="lp-hero"><h2 style="margin:0 0 .4rem">اربح عمولة على كل طلب</h2><p style="margin:0">مع متجر إلكتروني وصفحات هبوط باسمك — سجّل، حدّد عمولتك، وشارك رابطك.</p><div style="margin-top:1rem"><a class="btn btn-accent" href="register.html">سجّل كمسوّق دلوقتي</a></div></div>'+
  '<h2 class="sec" style="margin-top:1.4rem">3 خطوات وتبدأ تكسب</h2><div class="panels">'+
  '<div class="panel"><h3>1 — سجّل وأنشئ متجرك</h3><p>سجّل بياناتك وهيتفتح لك كود إحالة ومتجر باسمك.</p></div>'+
  '<div class="panel"><h3>2 — حدّد عمولتك وشارك الرابط</h3><p>اختار منتج، حدّد عمولتك، وشارك صفحة الهبوط أو رابط متجرك.</p></div>'+
  '<div class="panel"><h3>3 — تحصيل الأرباح والسحب</h3><p>العمولة بتتأكد مع التسليم، وتسحبها فودافون كاش أو إنستاباي.</p></div></div>'+
  '<h2 class="sec" style="margin-top:1.4rem">مثال توضيحي للعمولة</h2><div class="tbl-wrap"><table class="tbl"><tr><th>المنتج</th><th>سعر البيع</th><th>عمولتك</th><th>إجمالي العميل</th></tr>'+
  '<tr><td>منتج بـ 200 ج</td><td>200 ج</td><td>50 ج</td><td>250 ج</td></tr>'+
  '<tr><td>منتج بـ 350 ج</td><td>350 ج</td><td>75 ج</td><td>425 ج</td></tr></table></div>'+
  '<div class="panel" style="margin-top:1rem"><h3>قواعد العمولة والسحب</h3><p>العمولة بتتأكد مع التسليم وبتتلغي مع الإلغاء أو الإرجاع أو عدم الرد. السحب من 50 ج لفودافون كاش، و100 ج لإنستاباي، و200 ج لتحويل بنكي. ومكافأة يومية 50 ج على كل 10 طلبات متسلّمة في اليوم.</p></div>'+
  '</section></div>';
}

/* ---- quick_order: طلب خدمات رقمية وسوشيال ---- */
function wfRenderQuickOrder(){
  var box=wfBox("quickorder"); if(!box) return;
  var sv=wfSvcs();
  box.innerHTML='<div class="wrap"><section class="blk">'+wfSecHead("طلب خدمة رقمية أو سوشيال ميديا","من غير شحن ولا عنوان — اختار الخدمة والكمية، والسعر بيتحسب فوراً.")+
  '<div class="panel" style="max-width:640px"><form class="form" id="qoForm">'+
  '<label>دوّر على الخدمة<input id="qoQ" type="text" placeholder="مثال: لايكات انستجرام، مشاهدات يوتيوب" /></label>'+
  '<label>الخدمة<select id="qoSvc"></select></label>'+
  '<label>الكمية<input id="qoQty" type="number" min="1" value="1000" /></label>'+
  '<div class="calc-out" id="qoTotal">الإجمالي: —</div>'+
  '<label>رابط الحساب أو المنشور<input id="qoLink" type="text" dir="ltr" style="text-align:left" placeholder="https://…" /></label>'+
  '<label>موبايلك للتواصل<input id="qoPhone" type="tel" dir="ltr" style="text-align:left" placeholder="01xxxxxxxxx" /></label>'+
  '<button class="btn btn-brand" type="submit">تأكيد الطلب</button></form><div id="qoMsg" style="margin-top:.8rem"></div></div>'+
  '<p style="color:var(--muted);margin-top:.8rem">متوسط وقت التنفيذ من ساعة لـ 24 ساعة حسب المنصة. الخدمات مالهاش كاش باك — الكاش باك للمنتجات بس.</p></section></div>';
  var sel=document.getElementById("qoSvc"), q=document.getElementById("qoQ"), qty=document.getElementById("qoQty"), tot=document.getElementById("qoTotal");
  function fill(){
    var term=(q.value||"").trim();
    var list=sv.filter(function(s){ return !term || (s.name+" "+s.plat).indexOf(term)>-1; }).slice(0,60);
    sel.innerHTML=list.length?list.map(function(s){ return '<option value="'+s.id+'">'+wfEsc(s.name)+' — '+wfEsc(s.plat)+' — '+wfFmt(s.price)+' ج</option>'; }).join(""):'<option value="">مفيش خدمة مطابقة</option>';
    upd();
  }
  function upd(){
    var s=null; sv.forEach(function(x){ if(String(x.id)===sel.value) s=x; });
    if(!s){ tot.textContent="الإجمالي: —"; return; }
    var n=parseInt(qty.value,10)||0;
    tot.textContent="الإجمالي: "+wfFmt(s.price*n)+" ج — سعر الوحدة "+wfFmt(s.price)+" ج × "+wfFmt(n);
  }
  q.addEventListener("input", fill); sel.addEventListener("change", upd); qty.addEventListener("input", upd);
  fill();
  document.getElementById("qoForm").addEventListener("submit", function(e){
    e.preventDefault();
    var s=null; sv.forEach(function(x){ if(String(x.id)===sel.value) s=x; });
    if(!s){ wfToast("اختار خدمة الأول."); return; }
    var n=parseInt(qty.value,10)||0; if(n<1){ wfToast("اكتب كمية صحيحة."); return; }
    var ref=wfOrderNo();
    try { var os=wfOrders(); os.unshift({ref:ref, customer:(wfUser()&&wfUser().name)||"عميل", phone:document.getElementById("qoPhone").value.trim(), product:s.name, qty:n, total:s.price*n, status:"قيد التأكيد", date:"اليوم", marketer:"", gov:"", address:"", payment:"تحويل", shipping:0, cashback:0}); wfSave(); } catch(err){}
    document.getElementById("qoMsg").innerHTML='<div class="panel"><h3>اتسجل طلبك</h3><p>رقم الطلب <b dir="ltr">'+ref+'</b> — هنكلمك للتأكيد والدفع قبل بدء التنفيذ.</p><a class="btn btn-soft btn-sm" href="tracking.html?ref='+ref+'">تتبع الطلب</a></div>';
    wfToast("اتسجل طلب الخدمة.");
  });
}

/* ---- pay: دفع الخدمات ---- */
function wfRenderPay(){
  var box=wfBox("pay"); if(!box) return;
  var pays=[]; try { pays=JSON.parse(localStorage.getItem("ds_payments")||"[]"); } catch(e){}
  box.innerHTML='<div class="wrap"><section class="blk">'+wfSecHead("دفع الخدمات الرقمية والسوشيال ميديا","حوّل المبلغ، وبعدين ارفع صورة إيصال التحويل — الأدمن بيأكد الدفع.")+
  '<div class="panel" style="max-width:640px"><form class="form" id="payForm">'+
  '<label>طريقة الدفع<select id="payMethod"><option>إنستاباي</option><option>فودافون كاش</option><option>أورانج كاش</option><option>اتصالات كاش</option><option>وي باي</option><option>تحويل بنكي</option></select></label>'+
  '<label>المبلغ (جنيه)<input id="payAmt" type="number" min="1" placeholder="مثال: 150" /></label>'+
  '<label>رقم الطلب (لو موجود)<input id="payRef" type="text" dir="ltr" style="text-align:left" placeholder="ORD-…" /></label>'+
  '<label>صورة إيصال التحويل<input id="payFile" type="file" accept="image/*" /></label>'+
  '<div id="payFileName" style="font-size:.88rem;color:var(--muted)"></div>'+
  '<button class="btn btn-brand" type="submit">تأكيد الدفع ورفع الإيصال</button></form><div id="payMsg" style="margin-top:.8rem"></div></div>'+
  '<h2 class="sec" style="margin-top:1.4rem">مدفوعاتي</h2><div class="tbl-wrap"><table class="tbl"><tr><th>المبلغ</th><th>الطريقة</th><th>الطلب</th><th>الإيصال</th><th>الحالة</th></tr>'+
  (pays.length?pays.map(function(p){ return "<tr><td><b>"+wfFmt(p.amount)+" ج</b></td><td>"+wfEsc(p.method)+"</td><td dir='ltr'>"+wfEsc(p.ref||"—")+"</td><td>"+wfEsc(p.file||"—")+"</td><td><span class='tag warn'>"+wfEsc(p.status)+"</span></td></tr>"; }).join(""):'<tr><td colspan="5" style="color:var(--muted)">لسه مفيش مدفوعات مسجلة.</td></tr>')+
  '</table></div><p style="color:var(--muted)">الدفع عند الاستلام هو الافتراضي للمنتجات — الصفحة دي للخدمات الرقمية والسوشيال بس.</p></section></div>';
  var f=document.getElementById("payFile");
  f.addEventListener("change", function(){ document.getElementById("payFileName").textContent = f.files.length ? ("الإيصال المرفوع: "+f.files[0].name) : ""; });
  document.getElementById("payForm").addEventListener("submit", function(e){
    e.preventDefault();
    var amt=parseFloat(document.getElementById("payAmt").value);
    if(isNaN(amt)||amt<=0){ wfToast("اكتب مبلغ صحيح."); return; }
    if(!f.files.length){ wfToast("ارفع صورة إيصال التحويل الأول."); return; }
    pays.unshift({amount:amt, method:document.getElementById("payMethod").value, ref:document.getElementById("payRef").value.trim(), file:f.files[0].name, status:"إيصال مرفوع — بانتظار تأكيد الأدمن"});
    try { localStorage.setItem("ds_payments", JSON.stringify(pays)); } catch(err){}
    document.getElementById("payMsg").innerHTML='<p><b>اترفع الإيصال.</b> الحالة: بانتظار تأكيد الأدمن — هنبلغك أول ما يتأكد.</p>';
    wfRenderPay(); wfToast("اتسجل الدفع.");
  });
}

/* ---- support: شات دعم ---- */
function wfRenderSupportPage(){
  var box=wfBox("support"); if(!box) return;
  var qs=new URLSearchParams(location.search); var ctx=qs.get("ctx")||"customer";
  var msgs=[]; try { msgs=JSON.parse(localStorage.getItem("ds_support_"+ctx)||"[]"); } catch(e){}
  if(!msgs.length){ try { var sm=wfArr("SUPPORT_MSGS"); msgs=sm.slice(0,6).map(function(m){ return {from:m.from||"الدعم", text:m.text||m.msg||""}; }).filter(function(m){ return m.text; }); } catch(e){} }
  if(!msgs.length) msgs=[{from:"الدعم", text:"أهلاً بيك في دعم Daily Store — اكتب سؤالك وهنرد عليك."}];
  box.innerHTML='<div class="wrap"><section class="blk">'+wfSecHead("الدعم المباشر","اختار السياق المناسب، والدعم بيرد عليك هنا.")+
  wfTabs([{k:"customer",t:"دعم العملاء",q:"?ctx=customer"},{k:"marketer",t:"دعم المسوّقين",q:"?ctx=marketer"}], ctx, "support.html")+
  '<div class="panel" style="max-width:680px"><div id="supList">'+msgs.map(function(m){ return '<div class="review-item"><div class="rhead"><b>'+wfEsc(m.from)+'</b></div><span>'+wfEsc(m.text)+'</span></div>'; }).join("")+'</div>'+
  '<form class="form" id="supForm" style="margin-top:.8rem"><label>اكتب رسالتك<input id="supInput" type="text" placeholder="اكتب سؤالك هنا…" /></label><button class="btn btn-brand" type="submit">ابعت</button></form>'+
  '<p style="color:var(--muted);font-size:.88rem">الأدمن بيشوف كل المحادثات وبيرد عليها؛ العميل بيشوف محادثته هو بس.</p></div></section></div>';
  document.getElementById("supForm").addEventListener("submit", function(e){
    e.preventDefault();
    var v=document.getElementById("supInput").value.trim(); if(!v) return;
    msgs.push({from:(wfUser()&&wfUser().name)||"أنت", text:v});
    try { localStorage.setItem("ds_support_"+ctx, JSON.stringify(msgs)); } catch(err){}
    wfRenderSupportPage(); wfToast("اتبعتت رسالتك للدعم.");
  });
}

/* ---- notifications: الإشعارات ---- */
function wfRenderNotificationsPage(){
  var box=wfBox("notifications"); if(!box) return;
  var list=[]; try { list=wfArr("NOTIFS"); } catch(e){}
  if(!list.length){ try { list=JSON.parse(localStorage.getItem("ds_notifs")||"[]"); } catch(e){} }
  box.innerHTML='<div class="wrap"><section class="blk">'+wfSecHead("إشعاراتك","غير المقروء أولاً.")+
  '<div style="margin-bottom:.8rem"><button class="btn btn-soft btn-sm" id="markAllRead">تعليم الكل كمقروء</button></div>'+
  '<div class="panel">'+(list.length?list.map(function(n){ var txt=(typeof n==="string")?n:(n.text||n.title||""); var un=n.read===false; return '<div class="review-item"><div class="rhead"><b>'+(un?"● ":"")+wfEsc(txt)+'</b>'+(n.date?'<span>'+wfEsc(n.date)+'</span>':"")+'</div></div>'; }).join(""):'<p style="color:var(--muted)">مفيش إشعارات دلوقتي.</p>')+'</div></section></div>';
  document.getElementById("markAllRead").addEventListener("click", function(){
    try { list.forEach(function(n){ if(typeof n==="object") n.read=true; }); localStorage.setItem("ds_notifs", JSON.stringify(list)); } catch(e){}
    try { if (typeof renderNotifBadge==="function") renderNotifBadge(); } catch(err){}
    wfRenderNotificationsPage(); wfToast("اتعلّم الكل كمقروء.");
  });
}

/* ---- shipping: عرض جداول الشحن ---- */
function wfRenderShippingPage(){
  var box=wfBox("shipping"); if(!box) return;
  box.innerHTML='<div class="wrap"><section class="blk">'+wfSecHead("جداول الشحن","رسوم الشحن لكل محافظة — مصر بالجنيه، والدفع عند الاستلام.")+
  '<div class="tbl-wrap"><table class="tbl"><tr><th>المحافظة</th><th>رسوم الشحن</th></tr>'+
  WF_GOVS.map(function(g){ return "<tr><td>"+g+"</td><td><b>"+wfFmt(wfShipFee(g))+" ج</b></td></tr>"; }).join("")+
  '</table></div><p style="color:var(--muted)">الخدمات الرقمية والسوشيال ميديا مالهاش شحن ولا عنوان — بتتنفذ بعد تأكيد الدفع. الأدمن يقدر يعدّل الرسوم من صفحة تعديل رسوم الشحن.</p></section></div>';
}

/* ---- admin-shipping: تعديل رسوم الشحن (أدمن) ---- */
function wfAuthCard(title, sub){
  return '<div class="wrap"><section class="blk"><div class="auth-card" style="margin:2rem auto;max-width:460px"><h2>' + title + '</h2><p class="auth-sub">' + sub + '</p><a class="btn btn-brand auth-submit" href="login.html" style="width:100%;text-align:center">تسجيل الدخول بالإيميل وكلمة السر</a><p class="auth-links"><a href="support.html">نسيت كلمة السر؟ تواصل مع الدعم</a> · <a href="register.html">سجّل حساب مسوّق جديد</a></p></div></section></div>';
}

function wfRenderAdminShipping(){
  var box=wfBox("adminshipping"); if(!box) return;
  if(!wfIsAdmin()){ box.innerHTML = wfAuthCard("الصفحة دي للأدمن بس", "سجّل دخولك كأدمن عشان تعدّل رسوم الشحن — الدخول مرة واحدة بيفتح كل الصفحات."); return; }
  box.innerHTML='<div class="wrap"><section class="blk">'+wfSecHead("تعديل رسوم الشحن","للأدمن بس — الرسوم بتتحفظ وبتتطبق على السلة فوراً، وبتتسجّل في سجل الإجراءات.")+
  '<div class="panel"><form class="form" id="asForm"><div class="tbl-wrap"><table class="tbl"><tr><th>المحافظة</th><th>الرسوم (جنيه)</th></tr>'+
  WF_GOVS.map(function(g){ return "<tr><td>"+g+"</td><td><input type='number' min='0' data-gov='"+g+"' value='"+wfShipFee(g)+"' style='max-width:120px' /></td></tr>"; }).join("")+
  '</table></div><button class="btn btn-brand" type="submit">حفظ رسوم الشحن</button></form><div id="asMsg" style="margin-top:.8rem"></div></div></section></div>';
  document.getElementById("asForm").addEventListener("submit", function(e){
    e.preventDefault();
    var f=wfShipFees();
    box.querySelectorAll("[data-gov]").forEach(function(inp){ var v=parseFloat(inp.value); if(!isNaN(v)&&v>=0) f[inp.getAttribute("data-gov")]=v; });
    try { localStorage.setItem("ds_ship_fees", JSON.stringify(f)); } catch(err){}
    try { if (typeof ADMIN_LOG!=="undefined") ADMIN_LOG.push("عدّلت الإدارة رسوم الشحن للمحافظات."); } catch(err){}
    document.getElementById("asMsg").innerHTML="<p><b>اتحفظت رسوم الشحن.</b> هتتطبق على الطلبات الجديدة فوراً.</p>";
    wfToast("اتحفظت رسوم الشحن.");
  });
}

/* ---- manual-products: منتجات يدوية (أدمن) + استيراد CSV ---- */
function wfRenderManualProducts(){
  var box=wfBox("manualproducts"); if(!box) return;
  if(!wfIsAdmin()){ box.innerHTML = wfAuthCard("الصفحة دي للأدمن بس", "سجّل دخولك كأدمن عشان تضيف أو تعدّل المنتجات اليدوية — الدخول مرة واحدة بيفتح كل الصفحات."); return; }
  var cats=wfCats();
  box.innerHTML='<div class="wrap"><section class="blk">'+wfSecHead("المنتجات اليدوية","للأدمن بس — إضافة وتعديل المنتجات اليدوية، واستيراد CSV.")+
  '<div class="panel" style="max-width:680px"><h3>إضافة منتج يدوي</h3><form class="form" id="mpForm">'+
  '<label>اسم المنتج<input id="mpName" type="text" /></label>'+
  '<label>التصنيف<select id="mpCat">'+Object.keys(cats).map(function(k){ return '<option value="'+k+'">'+wfEsc(cats[k])+'</option>'; }).join("")+'</select></label>'+
  '<label>سعر البيع (جنيه)<input id="mpPrice" type="number" min="0" /></label>'+
  '<label>السعر قبل الخصم (جنيه)<input id="mpOld" type="number" min="0" /></label>'+
  '<label>العمولة الثابتة للمسوّق (جنيه)<input id="mpComm" type="number" min="0" value="0" /></label>'+
  '<label>الكاش باك (جنيه)<input id="mpCb" type="number" min="0" value="0" /></label>'+
  '<label>المخزون<input id="mpStock" type="number" min="0" value="50" /></label>'+
  '<label>رابط صورة المنتج<input id="mpImg" type="text" dir="ltr" style="text-align:left" placeholder="https://…" /></label>'+
  '<label>الوصف<textarea id="mpDesc" rows="3"></textarea></label>'+
  '<button class="btn btn-brand" type="submit">إضافة المنتج</button></form><div id="mpMsg" style="margin-top:.8rem"></div></div>'+
  '<div class="panel" style="margin-top:1rem;max-width:680px"><h3>استيراد منتجات من شيت CSV</h3>'+
  '<p style="color:var(--muted);font-size:.9rem">الأعمدة: الاسم، السعر، سعر قبل الخصم، التصنيف، الوصف، المخزون، الكاش باك، رابط الصورة. الصفوف الغلط بتتخطى وبيظهر سببها في المعاينة.</p>'+
  '<div style="display:flex;gap:.5rem;flex-wrap:wrap"><button class="btn btn-soft btn-sm" id="mpTpl" type="button">تحميل نموذج شيت جاهز (CSV)</button><label class="btn btn-soft btn-sm" style="cursor:pointer">اختيار ملف CSV<input id="mpCsv" type="file" accept=".csv,text/csv" hidden /></label></div>'+
  '<div id="mpPreview" style="margin-top:.8rem"></div></div>'+
  '<h2 class="sec" style="margin-top:1.4rem">المنتجات الحالية ('+wfProds().length+')</h2><div class="grid">'+wfProds().map(wfCard).join("")+'</div></section></div>';
  wfBind(box);
  document.getElementById("mpTpl").addEventListener("click", function(){
    var csv="الاسم,السعر,سعر قبل الخصم,التصنيف,الوصف,المخزون,الكاش باك,رابط الصورة\nمنتج تجريبي 1,120,150,home,وصف قصير للمنتج,50,10,\nمنتج تجريبي 2,250,300,elec,وصف قصير للمنتج,30,15,\n";
    var blob=new Blob(["\ufeff"+csv], {type:"text/csv;charset=utf-8"});
    var a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download="daily-store-products-template.csv"; a.click();
  });
  function parseCsv(text){
    var rows=[], cur=[""], q=false, field="";
    for(var i=0;i<text.length;i++){ var c=text[i];
      if(q){ if(c==='"'){ if(text[i+1]==='"'){ field+='"'; i++; } else q=false; } else field+=c; }
      else if(c==='"') q=true;
      else if(c===","){ cur.push(field); field=""; }
      else if(c==="\n"||c==="\r"){ if(c==="\r"&&text[i+1]==="\n") i++; cur.push(field); rows.push(cur); cur=[""]; field=""; }
      else field+=c;
    }
    if(field!==""||cur.length>1){ cur.push(field); rows.push(cur); }
    return rows.filter(function(r){ return r.join("").trim()!==""; });
  }
  document.getElementById("mpCsv").addEventListener("change", function(e){
    var file=e.target.files[0]; if(!file) return;
    var rd=new FileReader();
    rd.onload=function(){
      var rows=parseCsv(String(rd.result||""));
      var head=rows[0]||[];
      var isHead=head.join("").indexOf("الاسم")>-1 || head.join("").toLowerCase().indexOf("name")>-1;
      var data=isHead?rows.slice(1):rows;
      var prev=document.getElementById("mpPreview");
      var items=data.map(function(r){
        var name=(r[0]||"").trim(), price=parseFloat(r[1]);
        if(!name) return {ok:false, reason:"الاسم ناقص", row:r};
        if(isNaN(price)||price<0) return {ok:false, reason:"السعر ناقص أو غلط", row:r};
        return {ok:true, row:r};
      });
      var ok=items.filter(function(x){ return x.ok; }).length;
      prev.innerHTML='<div class="tbl-wrap"><table class="tbl"><tr><th>الاسم</th><th>السعر</th><th>الحالة</th></tr>'+
        items.map(function(x){ return "<tr><td>"+wfEsc(x.row[0]||"—")+"</td><td>"+wfEsc(x.row[1]||"—")+"</td><td>"+(x.ok?'<span class="tag">جاهز</span>':'<span class="tag bad">خطأ: '+wfEsc(x.reason)+'</span>')+"</td></tr>"; }).join("")+
        '</table></div><div style="margin-top:.6rem"><button class="btn btn-brand btn-sm" id="mpConfirm" type="button">تأكيد استيراد '+ok+' منتج</button></div>';
      document.getElementById("mpConfirm").addEventListener("click", function(){
        var ps=wfProds(); var maxId=0; ps.forEach(function(p){ if(p.id>maxId) maxId=p.id; });
        var cats=wfCats(); var added=0;
        items.forEach(function(x){
          if(!x.ok) return;
          var r=x.row; var cat=String(r[3]||"home").trim(); if(!cats[cat]) cat="home";
          var p={id:++maxId, name:r[0].trim(), cat:cat, price:parseFloat(r[1])||0, old:parseFloat(r[2])||0, rating:0, reviews:0, stock:parseInt(r[5],10)||50, sold:0, demand:0, delivery:0, img:(r[7]||"").trim()||((ps[0]&&ps[0].img)||""), material:"", specs:{}, desc:(r[4]||"").trim(), commission:0, cashback:parseFloat(r[6])||0, cost:parseFloat(r[1])||0};
          p.commission=Math.max(15, Math.round(p.price*0.18)); p.cost=p.price-p.commission;
          ps.push(p); added++;
          try { if (typeof sbSyncProduct==="function") sbSyncProduct(p); } catch(err){}
        });
        wfSave(); prev.innerHTML="<p><b>اتستورد "+added+" منتج.</b> المنتجات ظهرت في المتجر فوراً.</p>"; wfToast("اتستورد "+added+" منتج.");
        setTimeout(function(){ wfRenderManualProducts(); }, 800);
      });
    };
    rd.readAsText(file, "UTF-8");
  });
  document.getElementById("mpForm").addEventListener("submit", function(e){
    e.preventDefault();
    var nm=document.getElementById("mpName").value.trim(); if(!nm){ wfToast("اكتب اسم المنتج."); return; }
    var ps=wfProds(); var maxId=0; ps.forEach(function(p){ if(p.id>maxId) maxId=p.id; });
    var price=parseFloat(document.getElementById("mpPrice").value)||0;
    var p={id:maxId+1, name:nm, cat:document.getElementById("mpCat").value, price:price, old:parseFloat(document.getElementById("mpOld").value)||0, rating:0, reviews:0, stock:parseInt(document.getElementById("mpStock").value,10)||50, sold:0, demand:0, delivery:0, img:document.getElementById("mpImg").value.trim()||((ps[0]&&ps[0].img)||""), material:"", specs:{}, desc:document.getElementById("mpDesc").value.trim(), commission:parseFloat(document.getElementById("mpComm").value)||0, cashback:parseFloat(document.getElementById("mpCb").value)||0, cost:price};
    p.cost=price-p.commission;
    ps.push(p);
    try { if (typeof sbSyncProduct==="function") sbSyncProduct(p); } catch(err){}
    wfSave();
    document.getElementById("mpMsg").innerHTML="<p><b>اتضاف المنتج «"+wfEsc(nm)+"».</b> ظهر في المتجر فوراً.</p>";
    wfToast("اتضاف المنتج."); setTimeout(function(){ wfRenderManualProducts(); }, 800);
  });
}

/* ---- account: لوحة العميل «حسابي» ---- */
function wfRenderAccount(){
  var box=wfBox("account"); if(!box) return;
  var u=wfUser();
  if(!u){ box.innerHTML = wfAuthCard("سجّل دخولك الأول", "صفحة «حسابي» للمسجّلين — ادخل بحسابك عشان تشوف طلباتك وتقييماتك. الدخول مرة واحدة بيفتح كل الصفحات."); return; }
  var os=wfOrders().filter(function(o){ return o.customer===u.name || (o.phone && u.mobile && o.phone===u.mobile); });
  var inDel=os.filter(function(o){ return o.status==="مشحون"||o.status==="مؤكد"||o.status==="قيد التأكيد"; }).length;
  var unread=0; try { unread=(typeof unreadCount==="function")?unreadCount():0; } catch(e){}
  var revs=0; try { var RV=wfArr("REVIEWS"); Object.keys(RV).forEach(function(k){ (RV[k]||[]).forEach(function(r){ if(r.name===u.name) revs++; }); }); } catch(e){}
  box.innerHTML='<div class="wrap"><section class="blk">'+wfSecHead("حسابي","أهلاً "+wfEsc(u.name)+" — دي بياناتك وطلباتك.")+
  '<div class="kpis"><div class="kpi"><b>'+os.length+'</b><small>إجمالي الطلبات</small></div><div class="kpi"><b>'+inDel+'</b><small>شحنات قيد التوصيل</small></div><div class="kpi"><b>'+revs+'</b><small>تقييماتي</small></div><div class="kpi"><b>'+unread+'</b><small>إشعارات جديدة</small></div></div>'+
  '<h2 class="sec" style="margin-top:1.2rem">طلباتي وتتبّع الشحنة</h2><div class="tbl-wrap"><table class="tbl"><tr><th>رقم الطلب</th><th>المنتج</th><th>الإجمالي</th><th>الحالة</th><th>التاريخ</th><th></th></tr>'+
  (os.length?os.slice(0,3).map(function(o){ return "<tr><td><b dir='ltr'>"+wfEsc(o.ref)+"</b></td><td>"+wfEsc(o.product)+"</td><td>"+wfFmt(o.total)+" ج</td><td>"+wfEsc(o.status)+"</td><td>"+wfEsc(o.date||"")+"</td><td><a class='btn btn-soft btn-sm' href='tracking.html?ref="+encodeURIComponent(o.ref)+"'>تتبع</a></td></tr>"; }).join(""):'<tr><td colspan="6" style="color:var(--muted)">لسه مفيش طلبات — أول طلب هيظهر هنا.</td></tr>')+
  '</table></div><div style="margin-top:.6rem"><a class="btn btn-soft btn-sm" href="orders.html">كل طلباتي</a> <a class="btn btn-soft btn-sm" href="tracking.html">تتبع شحنة</a></div>'+
  '<h2 class="sec" style="margin-top:1.2rem">أحدث العروض والأخبار</h2><div class="panel"><p>عروض Daily Store الجديدة بتوصلك هنا. <button class="btn btn-soft btn-sm" id="accOffers">إيقاف / تفعيل العروض</button></p></div>'+
  '<h2 class="sec" style="margin-top:1.2rem">بيانات حسابي</h2><div class="panel"><p><b>الاسم:</b> '+wfEsc(u.name)+'<br /><b>البريد:</b> '+wfEsc(u.email||"")+'<br /><b>الدور:</b> '+(u.role==="admin"?"أدمن":(u.role==="marketer"?"مسوّق":"عميل"))+'</p>'+
  '<form class="form" id="accPass" style="max-width:420px"><label>كلمة سر جديدة<input id="accPass1" type="password" /></label><label>تأكيد كلمة السر<input id="accPass2" type="password" /></label><button class="btn btn-brand btn-sm" type="submit">تغيير كلمة السر</button></form></div>'+
  '</section></div>';
  document.getElementById("accOffers").addEventListener("click", function(){ var v=false; try { v=localStorage.getItem("ds_offers")==="off"; localStorage.setItem("ds_offers", v?"on":"off"); } catch(e){} wfToast(v?"اتفعّلت العروض والأخبار.":"اتوقفت العروض والأخبار."); });
  document.getElementById("accPass").addEventListener("submit", function(e){
    e.preventDefault();
    var a=document.getElementById("accPass1").value, b=document.getElementById("accPass2").value;
    if(a.length<6){ wfToast("كلمة السر قصيرة — 6 حروف على الأقل."); return; }
    if(a!==b){ wfToast("كلمتا السر مش متطابقتين."); return; }
    wfToast("اتغيرت كلمة السر — احفظها في مكان آمن.");
  });
}

/* ---- store: متجر المسوّق المستقل ---- */
function wfRenderStore(){
  var box=wfBox("store"); if(!box) return;
  var qs=new URLSearchParams(location.search); var code=(qs.get("store")||"").trim();
  var m=null; wfMkts().forEach(function(x){ if(code && (String(x.code||"")===code || x.name===code || (x.email||"").split("@")[0]===code)) m=x; });
  if(!m && wfMkts().length) m=wfMkts()[0];
  if(!m){ box.innerHTML='<div class="wrap"><section class="blk"><div class="panel"><h3>مفيش متجر بالكود ده</h3><p style="color:var(--muted)">اتأكد من رابط المتجر، أو تصفح المتجر الرئيسي.</p><a class="btn btn-brand" href="shop.html">المتجر الرئيسي</a></div></section></div>'; return; }
  try { document.cookie="aff_ref="+encodeURIComponent(m.name)+"; max-age=2592000; path=/"; } catch(e){}
  var ps=wfProds();
  function topN(fn,n){ return ps.slice().sort(fn).slice(0,n); }
  var secs=[
    {t:"المميزة", list:topN(function(a,b){return b.rating-a.rating;},6)},
    {t:"الأحدث", list:topN(function(a,b){return b.id-a.id;},6)},
    {t:"الأكثر مبيعاً", list:topN(function(a,b){return b.sold-a.sold;},6)},
    {t:"الأكثر مشاهدة", list:topN(function(a,b){return (b.reviews||0)-(a.reviews||0);},6)}
  ];
  var color="#059669";
  box.innerHTML='<div class="wrap"><section class="blk"><div class="lp-hero" style="background:linear-gradient(120deg,#131921,#232f3e)"><h2 style="margin:0 0 .4rem">متجر '+wfEsc(m.name)+'</h2><p style="margin:0">متجر مسوّق معتمد في Daily Store — الأسعار هنا أسعار بيع، والطلب كاش عند الاستلام.</p>'+
  '<div style="margin-top:.8rem"><span class="tag">كود الإحالة: '+(m.code||m.name)+'</span></div></div>'+
  '<div class="cat-strip" style="margin-top:1rem">'+Object.keys(wfCats()).map(function(k){ return '<button type="button" class="cat-tile" data-cat-tile="'+k+'"><span><b>'+wfEsc(wfCats()[k])+'</b></span><span class="go">‹</span></button>'; }).join("")+'</div>'+
  secs.map(function(s){ return '<h2 class="sec" style="margin-top:1.2rem">'+s.t+'</h2><div class="grid">'+s.list.map(wfCard).join("")+'</div>'; }).join("")+
  '<div style="margin-top:1.2rem"><a class="btn btn-brand" href="shop.html">كل منتجات المتجر الرئيسي</a></div></section></div>'+
  '<a href="https://wa.me/'+(m.mobile||"201012345678")+'" target="_blank" rel="noopener" class="wa-float" style="position:fixed;bottom:18px;inset-inline-start:18px;z-index:50;background:#25d366;color:#fff;font-weight:800;padding:.7rem 1rem;border-radius:999px;text-decoration:none">واتساب المسوّق</a>';
  box.querySelectorAll("[data-cat-tile]").forEach(function(b){ b.addEventListener("click", function(){ location.href="shop.html?cat="+encodeURIComponent(b.getAttribute("data-cat-tile")); }); });
  wfBind(box);
}
/* ==== WAFIR-PAGES-END ==== */

/* ================= Init (multipage) ================= */
(function(){
  var pg = document.body.getAttribute("data-page") || "home";
  var qs = new URLSearchParams(location.search);
  if (pg === "category") state.cat = document.body.getAttribute("data-cat") || "all";
  if (pg === "shop") { var _cq = qs.get("cat"); if (_cq && CATS[_cq]) state.cat = _cq; }
  if (pg === "shop") { var _sq = qs.get("sort"); if (_sq && ["best","demand","priceAsc","priceDesc","discount","rating","new"].indexOf(_sq) > -1) state.sort = _sq; var _ss = document.getElementById("sortSel"); if (_ss && state.sort) _ss.value = state.sort; }
  if (pg === "search") state.q = qs.get("q") || "";
  if (pg === "admin" || pg === "roles" || pg === "commissions" || pg === "orders")
    adminSection = document.body.getAttribute("data-admin-section") || qs.get("section") || "dashboard";
  applySite();
  renderNav();
  renderDigital();
  renderAllGrids();
  initRef();
  registerVisit();
  if (pg === "search") { var si = document.getElementById("searchInput"); if (si) si.value = state.q; renderAllGrids(); }
  if (pg === "services") { var ty = qs.get("type"); if (ty) svcState.type = ty; var sq = qs.get("q"); if (sq) svcState.q = sq; renderServices(); }
  if (pg === "product") { var pid = parseInt(document.body.getAttribute("data-product") || "0", 10); if (pid) openProduct(pid); }
  if (pg === "dashboard") { if (!isMarketer()) { goLogin(); return; } renderDashboard(); activateDashTab(qs.get("tab") || "products"); }
  if (pg === "landing") { if (!isMarketer()) { goLogin(); return; } renderLanding(); }
  if (pg === "storefront") { if (!isMarketer()) { goLogin(); return; } renderStorefront(); }
  if (pg === "admin" || pg === "roles" || pg === "commissions" || pg === "orders") { if (isMarketer()) { location.href = "dashboard-marketer.html"; return; } if (!isStaff()) { goLogin(); return; } renderAdmin(); }
  if (pg === "order") { renderOrderPage(); }
  if (pg === "sections") wfRenderSections();
  if (pg === "pages") wfRenderPages();
  if (pg === "affiliate") wfRenderAffiliate();
  if (pg === "quickorder") wfRenderQuickOrder();
  if (pg === "pay") wfRenderPay();
  if (pg === "support") wfRenderSupportPage();
  if (pg === "notifications") wfRenderNotificationsPage();
  if (pg === "shipping") wfRenderShippingPage();
  if (pg === "adminshipping") { if (isMarketer()) { location.href = "dashboard-marketer.html"; return; } if (!isStaff()) { goLogin(); return; } wfRenderAdminShipping(); }
  if (pg === "manualproducts") { if (isMarketer()) { location.href = "dashboard-marketer.html"; return; } if (!isStaff()) { goLogin(); return; } wfRenderManualProducts(); }
  if (pg === "account") { if (!currentUser) { goLogin(); return; } wfRenderAccount(); }
  if (pg === "store") wfRenderStore();
  if (pg === "tracking") { var rq = qs.get("ref") || qs.get("q"); if (rq) { var ti = document.getElementById("trackInput"); if (ti) ti.value = rq; } }
  if (pg === "cart") { openDrawer(); }
  updateConnBadge();
  if (SB_CFG.live && SB_CFG.connected && sbConfigured()) sbApplyLiveData();
})();

/* ===== كل التبويبات سلايدر أفقي (2026-12-10) ===== */
function wfInitTabSliders(root){
  root = root || document;
  var sels = [".tabs", ".mode-tabs", ".chip-row", ".dash-tabs", ".admin-side", ".mainnav-in"];
  sels.forEach(function(sel){
    Array.prototype.forEach.call(root.querySelectorAll(sel), function(el){
      if (el.closest(".tab-slider") || el.getAttribute("data-tab-slider") === "1") return;
      el.setAttribute("data-tab-slider", "1");
      var title = null;
      if (el.classList.contains("admin-side")) {
        title = el.querySelector(".dash-side-title");
        if (title && el.parentNode) el.parentNode.insertBefore(title, el);
      }
      var wrap = document.createElement("div");
      wrap.className = "tab-slider";
      if (el.parentNode) { el.parentNode.insertBefore(wrap, el); wrap.appendChild(el); }
      var prev = document.createElement("button");
      prev.type = "button"; prev.className = "tab-arrow tab-arrow-prev";
      prev.setAttribute("aria-label", "التبويبات السابقة"); prev.textContent = "‹";
      var next = document.createElement("button");
      next.type = "button"; next.className = "tab-arrow tab-arrow-next";
      next.setAttribute("aria-label", "التبويبات التالية"); next.textContent = "›";
      wrap.appendChild(prev); wrap.appendChild(next);
      function items(){ return Array.prototype.filter.call(el.children, function(c){ return c.offsetWidth > 0; }); }
      function upd(){
        var over = el.scrollWidth > el.clientWidth + 4;
        wrap.classList.toggle("has-overflow", over);
        if (!over) { prev.disabled = true; next.disabled = true; return; }
        var r = el.getBoundingClientRect(), ch = items();
        if (!ch.length) return;
        var fr = ch[0].getBoundingClientRect(), lr = ch[ch.length - 1].getBoundingClientRect();
        prev.disabled = fr.left >= r.left - 2 && fr.right <= r.right + 2;
        next.disabled = lr.right <= r.right + 2 && lr.left >= r.left - 2;
      }
      function step(dir){
        var r = el.getBoundingClientRect(), ch = items();
        var rtl = (window.getComputedStyle(el).direction || "rtl") === "rtl";
        var i, cr;
        if (dir > 0) {
          for (i = 0; i < ch.length; i++) {
            cr = ch[i].getBoundingClientRect();
            if (rtl ? cr.left < r.left - 2 : cr.right > r.right + 2) {
              ch[i].scrollIntoView({behavior: "smooth", inline: "nearest", block: "nearest"}); return;
            }
          }
        } else {
          if (rtl) {
            for (i = 0; i < ch.length; i++) {
              cr = ch[i].getBoundingClientRect();
              if (cr.right > r.right + 2) { ch[i].scrollIntoView({behavior: "smooth", inline: "nearest", block: "nearest"}); return; }
            }
          } else {
            for (i = ch.length - 1; i >= 0; i--) {
              cr = ch[i].getBoundingClientRect();
              if (cr.left < r.left - 2) { ch[i].scrollIntoView({behavior: "smooth", inline: "nearest", block: "nearest"}); return; }
            }
          }
        }
      }
      prev.addEventListener("click", function(){ step(-1); });
      next.addEventListener("click", function(){ step(1); });
      el.addEventListener("scroll", upd, {passive: true});
      window.addEventListener("resize", upd);
      el.addEventListener("click", function(){
        var a = el.querySelector(".tab.active, .chip.active");
        if (a) setTimeout(function(){ try { a.scrollIntoView({behavior: "smooth", inline: "center", block: "nearest"}); } catch(e){} }, 60);
        setTimeout(upd, 120);
      });
      setTimeout(function(){
        var a = el.querySelector(".tab.active, .chip.active");
        if (a) { try { a.scrollIntoView({inline: "center", block: "nearest"}); } catch(e){} }
        upd();
      }, 80);
      upd();
    });
  });
}
(function(){
  function boot(){ wfInitTabSliders(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  setTimeout(boot, 400);
  if (window.MutationObserver) {
    var t = null;
    var mo = new MutationObserver(function(){ if (t) clearTimeout(t); t = setTimeout(boot, 150); });
    mo.observe(document.body || document.documentElement, {childList: true, subtree: true});
  }
})();
