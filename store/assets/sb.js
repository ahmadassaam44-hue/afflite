/* ============================================================================
   sb.js — طبقة الاتصال بـ Supabase لمتجر Daily Store
   بتشتغل بـ fetch بس (مفيش مكتبات خارجية)، ولو Supabase مش متاح بترجع
   لوضع المعاينة (DEMO) ببيانات حقيقية مستخرجة من نفس المتجر.
   ========================================================================== */
(function (w) {
  'use strict';

  var CONFIG = {
    url: 'https://hbhuxhphlpgwqynstytw.supabase.co',
    anon: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhiaHV4aHBobHBnd3F5bnN0eXR3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY4OTA3NTAsImV4cCI6MjA5MjQ2Njc1MH0.THAVZoJvoZYAqDUFCk3JCuRXq2-gPa0gvtRbzrZHkqg'
  };

  var SESSION_KEY = 'ds_sb_session';
  var state = { mode: 'unknown', error: null };

  /* ---------------- أدوات صغيرة ---------------- */
  function jget(k, d) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; }
  }
  function jset(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  }
  function money(n) {
    n = Number(n) || 0;
    return n.toLocaleString('ar-EG', { maximumFractionDigits: 2 }) + ' ج';
  }
  function uid() {
    return 'ds-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  }

  /* ---------------- الجلسة ---------------- */
  function getSession() { return jget(SESSION_KEY, null); }
  function setSession(s) { jset(SESSION_KEY, s); }
  function signOut() {
    var s = getSession();
    if (s && s.access_token && state.mode === 'online') {
      fetch(CONFIG.url + '/auth/v1/logout', {
        method: 'POST',
        headers: { apikey: CONFIG.anon, Authorization: 'Bearer ' + s.access_token }
      }).catch(function () {});
    }
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
  }
  function user() {
    var s = getSession();
    if (!s) return null;
    return s.user || null;
  }

  /* ---------------- نداء REST ---------------- */
  function headers(extra) {
    var s = getSession();
    var h = { apikey: CONFIG.anon, Authorization: 'Bearer ' + ((s && s.access_token) || CONFIG.anon) };
    if (extra) { for (var k in extra) h[k] = extra[k]; }
    return h;
  }

  function rest(path, opts) {
    opts = opts || {};
    var url = CONFIG.url + '/rest/v1/' + path;
    return fetch(url, {
      method: opts.method || 'GET',
      headers: headers(opts.headers),
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      return r.text().then(function (t) {
        var data = null;
        try { data = t ? JSON.parse(t) : null; } catch (e) { data = t; }
        if (!r.ok) {
          var msg = (data && (data.message || data.hint || data.error_description)) || ('HTTP ' + r.status);
          var err = new Error(msg); err.status = r.status; err.data = data; throw err;
        }
        return data;
      });
    });
  }

  /* ---------------- فحص الاتصال ---------------- */
  function ping() {
    if (state.mode !== 'unknown') return Promise.resolve(state.mode);
    return fetch(CONFIG.url + '/rest/v1/services?select=id&limit=1', { headers: headers() })
      .then(function (r) {
        state.mode = r.ok ? 'online' : 'demo';
        if (!r.ok) state.error = 'HTTP ' + r.status;
        return state.mode;
      })
      .catch(function (e) {
        state.mode = 'demo';
        state.error = e.message || 'لا يوجد اتصال';
        return state.mode;
      });
  }

  /* ---------------- الخدمات ---------------- */
  var platCache = null;

  function demoFilter(o) {
    var list = (w.DEMO && w.DEMO.services) || [];
    var q = (o.q || '').trim();
    if (o.plat) list = list.filter(function (s) { return s.plat === o.plat; });
    if (q) {
      list = list.filter(function (s) {
        return (s.name + ' ' + s.plat).toLowerCase().indexOf(q.toLowerCase()) >= 0;
      });
    }
    return list;
  }

  function listServices(o) {
    o = o || {};
    var limit = o.limit || 24;
    var offset = o.offset || 0;
    return ping().then(function (mode) {
      if (mode === 'demo') {
        var all = demoFilter(o);
        return { rows: all.slice(offset, offset + limit), total: all.length, demo: true };
      }
      var qs = ['select=source_key,name,plat,type,price', 'active=eq.true', 'order=price.asc'];
      if (o.plat) qs.push('plat=eq.' + encodeURIComponent(o.plat));
      if (o.q) qs.push('name=ilike.' + encodeURIComponent('*' + o.q + '*'));
      return fetch(CONFIG.url + '/rest/v1/services?' + qs.join('&'), {
        headers: headers({ Range: offset + '-' + (offset + limit - 1), Prefer: 'count=exact' })
      }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        var cr = r.headers.get('content-range') || '';
        var total = parseInt((cr.split('/')[1] || '0'), 10) || 0;
        return r.json().then(function (rows) {
          return { rows: rows, total: total, demo: false };
        });
      });
    });
  }

  function plats() {
    if (platCache) return Promise.resolve(platCache);
    return ping().then(function (mode) {
      if (mode === 'demo') {
        platCache = (w.DEMO && w.DEMO.plats) || {};
        return platCache;
      }
      var c = jget('ds_plats', null);
      if (c && Date.now() - (c.at || 0) < 36e5) { platCache = c.data; return platCache; }
      return fetch(CONFIG.url + '/rest/v1/services?select=plat&active=eq.true&limit=5000', { headers: headers() })
        .then(function (r) { return r.ok ? r.json() : []; })
        .then(function (rows) {
          var m = {};
          rows.forEach(function (r) { m[r.plat || 'خدمات متنوعة'] = (m[r.plat || 'خدمات متنوعة'] || 0) + 1; });
          platCache = m;
          jset('ds_plats', { at: Date.now(), data: m });
          return m;
        });
    });
  }

  /* ---------------- المنتجات (بتتضاف يدوي أو من شيت إكسل) ---------------- */
  var CAT_AR = { home: 'المنزل والمطبخ', elec: 'إلكترونيات', health: 'الصحة والجمال', tools: 'أدوات' };

  function countProducts() {
    return ping().then(function (mode) {
      if (mode === 'demo') return 0;
      return fetch(CONFIG.url + '/rest/v1/products?select=id&active=eq.true&limit=1', {
        headers: headers({ Prefer: 'count=exact', Range: '0-0' })
      }).then(function (r) {
        var cr = r.headers.get('content-range') || '';
        return parseInt((cr.split('/')[1] || '0'), 10) || 0;
      }).catch(function () { return 0; });
    });
  }

  function listProducts(o) {
    o = o || {};
    var limit = o.limit || 24, offset = o.offset || 0;
    return ping().then(function (mode) {
      if (mode === 'demo') return { rows: [], total: 0, demo: true };
      var qs = ['select=id,source_key,name,cat,price,old_price,stock,image_url,description,hot',
        'active=eq.true', 'order=hot.desc,id.desc'];
      if (o.cat) qs.push('cat=eq.' + encodeURIComponent(o.cat));
      if (o.q) qs.push('name=ilike.' + encodeURIComponent('*' + o.q + '*'));
      return fetch(CONFIG.url + '/rest/v1/products?' + qs.join('&'), {
        headers: headers({ Range: offset + '-' + (offset + limit - 1), Prefer: 'count=exact' })
      }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        var cr = r.headers.get('content-range') || '';
        var total = parseInt((cr.split('/')[1] || '0'), 10) || 0;
        return r.json().then(function (rows) { return { rows: rows, total: total, demo: false }; });
      });
    });
  }

  /* ---------------- الأوردرات ---------------- */
  function createOrder(o) {
    var s = getSession();
    var row = {
      code: o.code || uid(),
      customer_name: o.name,
      phone: o.phone,
      address: o.address || '',
      gov: o.gov || '',
      items: o.items || [],
      subtotal: o.subtotal || 0,
      shipping: o.shipping || 0,
      total: o.total || 0,
      status: 'new',
      marketer_uid: (s && s.user && s.user.id) || null,
      ref_code: o.ref || (s && s.ref) || null,
      note: o.note || ''
    };
    return ping().then(function (mode) {
      if (mode === 'demo') {
        var db = jget('ds_demo_orders', []);
        row.id = Date.now();
        row.created_at = new Date().toISOString();
        db.unshift(row);
        jset('ds_demo_orders', db);
        return { row: row, demo: true };
      }
      return rest('orders?select=*', { method: 'POST', body: row, headers: { Prefer: 'return=representation' } })
        .then(function (res) { return { row: (res && res[0]) || row, demo: false }; });
    });
  }

  function myOrders() {
    var s = getSession();
    if (!s || !s.user) return Promise.resolve([]);
    return ping().then(function (mode) {
      if (mode === 'demo') return jget('ds_demo_orders', []);
      return rest('orders?select=*&marketer_uid=eq.' + s.user.id + '&order=created_at.desc&limit=200')
        .catch(function () { return []; });
    });
  }

  function myStats() {
    var s = getSession();
    if (!s || !s.user) return Promise.resolve(null);
    return ping().then(function (mode) {
      if (mode === 'demo') {
        var os = jget('ds_demo_orders', []);
        return {
          orders_count: os.length,
          orders_total: os.reduce(function (a, o) { return a + (Number(o.total) || 0); }, 0),
          delivered_count: os.filter(function (o) { return o.status === 'delivered'; }).length,
          earned: 0
        };
      }
      return rest('marketer_stats?select=*&uid=eq.' + s.user.id).then(function (r) {
        return (r && r[0]) || { orders_count: 0, orders_total: 0, delivered_count: 0, earned: 0 };
      }).catch(function () { return { orders_count: 0, orders_total: 0, delivered_count: 0, earned: 0 }; });
    });
  }

  function myCommissions() {
    var s = getSession();
    if (!s || !s.user) return Promise.resolve([]);
    return ping().then(function (mode) {
      if (mode === 'demo') return [];
      return rest('commissions?select=*&marketer_uid=eq.' + s.user.id + '&order=created_at.desc&limit=100')
        .catch(function () { return []; });
    });
  }

  function myNotifs() {
    var s = getSession();
    if (!s || !s.user) return Promise.resolve([]);
    return ping().then(function (mode) {
      if (mode === 'demo') return [];
      return rest('notifications?select=*&user_uid=eq.' + s.user.id + '&order=created_at.desc&limit=50')
        .catch(function () { return []; });
    });
  }

  /* ---------------- دخول / تسجيل ---------------- */
  function authCall(path, body) {
    return fetch(CONFIG.url + '/auth/v1/' + path, {
      method: 'POST',
      headers: { apikey: CONFIG.anon, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.text().then(function (t) {
        var d = null;
        try { d = t ? JSON.parse(t) : null; } catch (e) { d = t; }
        if (!r.ok) {
          var m = (d && (d.error_description || d.msg || d.message)) || ('HTTP ' + r.status);
          if (/Invalid login credentials/i.test(m)) m = 'الإيميل أو كلمة السر غلط';
          if (/Email not confirmed/i.test(m)) m = 'الإيميل مش متأكد منه — راجع بريدك';
          throw new Error(m);
        }
        return d;
      });
    });
  }

  function signIn(email, pass) {
    return ping().then(function (mode) {
      if (mode === 'demo') {
        setSession({ demo: true, user: { id: 'demo-user', email: email, user_metadata: { full_name: email.split('@')[0] } } });
        return getSession();
      }
      return authCall('token?grant_type=password', { email: email, password: pass }).then(function (d) {
        var s = { access_token: d.access_token, refresh_token: d.refresh_token, user: d.user };
        setSession(s);
        return s;
      });
    });
  }

  function signUp(email, pass, name, phone) {
    return ping().then(function (mode) {
      if (mode === 'demo') {
        setSession({ demo: true, user: { id: 'demo-user', email: email, user_metadata: { full_name: name } } });
        return { demo: true };
      }
      return authCall('signup', { email: email, password: pass, data: { full_name: name, phone: phone || '' } })
        .then(function (d) {
          if (d && d.access_token) {
            setSession({ access_token: d.access_token, refresh_token: d.refresh_token, user: d.user });
          }
          return d;
        });
    });
  }

  /* ---------------- واجهة الحالة ---------------- */
  function banner() {
    var el = document.getElementById('sbBanner');
    if (!el) return;
    if (state.mode === 'demo') {
      el.className = 'sb-banner demo';
      el.innerHTML = '<b>وضع المعاينة</b> — الربط بـ Supabase مش متاح من هنا، فالصفحة شغالة ببيانات حقيقية محفوظة محليًا. ' +
        'لما تفتح الموقع من الاستضافة هيتصل بقاعدة البيانات مباشرة.';
      el.hidden = false;
    } else if (state.mode === 'online') {
      el.hidden = true;
    }
  }

  w.SB = {
    config: CONFIG,
    state: state,
    ping: ping,
    banner: banner,
    get mode() { return state.mode; },
    session: getSession,
    user: user,
    signIn: signIn,
    signUp: signUp,
    signOut: signOut,
    listServices: listServices,
    listProducts: listProducts,
    countProducts: countProducts,
    CAT_AR: CAT_AR,
    plats: plats,
    createOrder: createOrder,
    myOrders: myOrders,
    myStats: myStats,
    myCommissions: myCommissions,
    myNotifs: myNotifs,
    money: money,
    uid: uid
  };
})(window);
