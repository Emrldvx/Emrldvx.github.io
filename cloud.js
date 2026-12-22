/* Kiroku cloud: Google sign-in and cross-device sync.
   Local-first. The app keeps reading and writing localStorage exactly as before; this layer
   mirrors changes to the signed-in user's private space in Firestore and pulls changes made
   on other devices. Firebase's SDK is loaded on demand so signed-out users never download it.

   Data model (per user):  users/{uid}/records/{collection_id}  {c, id, j:<json>, u:<ms>, x:<deleted>}
                           users/{uid}/images/{tht_img_key}     {k, d:<dataURL>, u:<ms>, x:<deleted>}
                           users/{uid}/records/settings         {c:'settings', j:<json array>, u}
   Conflicts: last write wins per record (u is monotonic against everything this device has seen).
   Deletes are tombstones so they reach other devices. */
(function () {
  'use strict';
  var CFG = window.KIRO_CLOUD || {}, FB = CFG.firebase || {};
  var configured = !!(FB.apiKey && FB.projectId);
  var SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';
  var COLS = ['accs', 'strats', 'trades', 'miss', 'watch'];
  var SETKEYS = ['limit', 'thr', 'maxLoss', 'maxCL', 'eqRisk', 'flip', 'nick', 'pic'];
  var IMG = 'tht_img_', MK = 'kiro_sync_v1', MODE = 'kiro_mode', PROF = 'kiro_profile', OUTP = 'kiro_signout', NUDGE = 'kiro_nudge';

  var ls = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { } }
  };
  var A = null;                       // adapter supplied by the app (state access, rendering)
  var fb = null, sdkP = null;         // loaded Firebase modules
  var meta = readMeta();
  var mode = ls.get(MODE) || '';      // '' (never chose) | 'guest' | 'in' | 'expired'
  var profile = readProf();
  var status = mode === 'in' ? 'syncing' : 'idle';   // idle | syncing | synced | offline | error
  var statusMsg = '', report = { msg: '' }, skipped = 0;
  var attachedUid = '', attachP = null, unsubs = [], pushing = false, leaving = false;
  var tPush = null, tRetry = null, retryN = 0, listening = false;

  /* ---------- small helpers ---------- */
  function freshMeta() { return { v: 1, owner: '', maxU: 0, lp: { rec: 0, img: 0 }, rec: {}, img: {}, set: null, last: 0 }; }
  function readMeta() { try { var m = JSON.parse(ls.get(MK)); if (m && m.v === 1) return m; } catch (e) { } return freshMeta(); }
  function writeMeta() { ls.set(MK, JSON.stringify(meta)); }
  function readProf() { try { return JSON.parse(ls.get(PROF)) || null; } catch (e) { return null; } }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function timeout(p, ms) {
    return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { var e = new Error('timeout'); e.code = 'timeout'; rej(e); }, ms || 25000); })]);
  }
  function hash(s) {   // cyrb53
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  function ihash(v) { var n = v.length, st = Math.max(1, Math.floor(n / 512)), s = ''; for (var i = 0; i < n; i += st) s += v[i]; return n + ':' + hash(s); }
  function tick() { var t = Math.max(Date.now(), meta.maxU + 1); meta.maxU = t; return t; }
  function seenU(u) { if (u > meta.maxU) meta.maxU = u; }
  function docId(c, id) { return encodeURIComponent(c + '_' + id).replace(/\./g, '%2E'); }
  function splitKey(key) { var i = key.indexOf(':'); return [key.slice(0, i), key.slice(i + 1)]; }
  function imgKeys() { var o = {}; try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(IMG) === 0) o[k] = 1; } } catch (e) { } return o; }
  function pending() {
    var n = 0, k; for (k in meta.rec) if (meta.rec[k].d) n++;
    for (k in meta.img) if (meta.img[k].d) n++;
    if (meta.set && meta.set.d) n++;
    return n;
  }
  function setStatus(s, msg) { status = s; statusMsg = msg || ''; ui(); }
  var uiQ = false;
  function ui() { if (uiQ) return; uiQ = true; Promise.resolve().then(function () { uiQ = false; if (A && A.ui) A.ui(); }); }

  /* ---------- state classification ---------- */
  function isDefAcc(a) { return !!a && a.name === 'Main account' && a.bal === 10000 && a.risk === 1 && !a.arch; }
  function isDefStrat(s) {
    if (!s || s.name !== 'My strategy') return false;
    var d = A.seed().strats[0].rules.map(function (r) { return r.t; });
    return s.rules.length === d.length && s.rules.every(function (r, i) { return r.t === d[i] && r.on && (r.w == null || r.w === 1); });
  }
  function isPristine(S) {
    S = S || A.get();
    return !(S.trades || []).length && !(S.miss || []).length && !(S.watch || []).length &&
      (S.accs || []).length === 1 && isDefAcc(S.accs[0]) && (S.strats || []).length === 1 && isDefStrat(S.strats[0]) && !Object.keys(imgKeys()).length;
  }

  /* ---------- change detection (local state -> dirty flags) ---------- */
  function scan() {
    var S = A.get(), n = 0, seen = {}, k;
    COLS.forEach(function (c) {
      (S[c] || []).forEach(function (it) {
        if (!it || it.id == null) return;
        var key = c + ':' + it.id, h = hash(JSON.stringify(it)), m = meta.rec[key];
        seen[key] = 1;
        if (!m || m.x || m.h !== h) { meta.rec[key] = { h: h, u: tick(), d: 1 }; n++; }
      });
    });
    for (k in meta.rec) { var m = meta.rec[k]; if (!seen[k] && !m.x) { meta.rec[k] = { h: '', u: tick(), x: 1, d: 1 }; n++; } }
    var sh = hash(JSON.stringify(SETKEYS.map(function (q) { return S[q]; })));
    if (!meta.set || meta.set.h !== sh) { meta.set = { h: sh, u: tick(), d: 1 }; n++; }
    var have = imgKeys();
    for (k in have) {
      var v = ls.get(k); if (typeof v !== 'string') continue;
      var ih = ihash(v), mi = meta.img[k];
      if (!mi || mi.x || mi.h !== ih) { meta.img[k] = { h: ih, u: tick(), d: 1 }; n++; }
    }
    for (k in meta.img) { var q = meta.img[k]; if (!have[k] && !q.x && !q.skip) { meta.img[k] = { h: '', u: tick(), x: 1, d: 1 }; n++; } }
    return n;
  }

  /* ---------- remote -> local ---------- */
  function applyRecords(docs) {
    var S = A.get(), changed = false;
    docs.sort(function (a, b) { return a.u - b.u; });
    docs.forEach(function (d) {
      seenU(d.u); if (d.u > meta.lp.rec) meta.lp.rec = d.u;
      if (d.c === 'settings') {
        if (meta.set && meta.set.u >= d.u) return;
        try { var vals = JSON.parse(d.j); SETKEYS.forEach(function (k, i) { if (vals[i] != null) S[k] = vals[i]; }); } catch (e) { return; }
        meta.set = { h: hash(JSON.stringify(SETKEYS.map(function (q) { return S[q]; }))), u: d.u }; changed = true; return;
      }
      if (COLS.indexOf(d.c) < 0) return;
      var key = d.c + ':' + d.id, m = meta.rec[key];
      if (m && m.u >= d.u) return;
      var arr = S[d.c] || (S[d.c] = []), id = String(d.id), i;
      if (d.x) {
        S[d.c] = arr.filter(function (it) { return String(it.id) !== id; });
        meta.rec[key] = { h: '', u: d.u, x: 1 };
      } else {
        var it; try { it = JSON.parse(d.j); } catch (e) { return; }
        i = -1; for (var z = 0; z < arr.length; z++) if (String(arr[z].id) === id) { i = z; break; }
        if (i >= 0) arr[i] = it; else arr.push(it);
        meta.rec[key] = { h: hash(JSON.stringify(it)), u: d.u };
      }
      changed = true;
    });
    return changed;
  }
  function applyImages(docs) {
    var changed = false;
    docs.sort(function (a, b) { return b.u - a.u; });   // newest first, so the most recent screenshots win if storage runs short
    docs.forEach(function (d) {
      seenU(d.u); if (d.u > meta.lp.img) meta.lp.img = d.u;
      var m = meta.img[d.k]; if (m && m.u >= d.u) return;
      if (d.x) { ls.del(d.k); meta.img[d.k] = { h: '', u: d.u, x: 1 }; }
      else if (typeof d.d === 'string' && ls.set(d.k, d.d)) meta.img[d.k] = { h: ihash(d.d), u: d.u };
      else { meta.img[d.k] = { h: '', u: d.u, skip: 1 }; skipped++; }
      changed = true;
    });
    return changed;
  }
  function pulled(changed) { if (changed) { writeMeta(); A.persist(); A.refresh(); } else writeMeta(); }

  /* ---------- Firebase loading ---------- */
  function loadSdk() {
    if (!configured) return Promise.reject(Object.assign(new Error('not configured'), { code: 'kiro/not-configured' }));
    if (sdkP) return sdkP;
    sdkP = Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]).then(function (m) {
      var host = location.hostname, domain = (CFG.prodHost && host === CFG.prodHost) ? CFG.prodHost : FB.authDomain;
      var cfg = {}; for (var k in FB) cfg[k] = FB[k]; cfg.authDomain = domain;
      var app = m[0].initializeApp(cfg);
      fb = {}; m.forEach(function (x) { for (var k in x) fb[k] = x[k]; });
      fb.app = app; fb.auth = fb.getAuth(app);
      fb.db = fb.initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
      var go = function () { fb.onAuthStateChanged(fb.auth, handleUser, function (e) { fail(e); }); };
      if (ls.get(OUTP)) return fb.signOut(fb.auth).catch(function () { }).then(function () { ls.del(OUTP); go(); return fb; });
      go(); return fb;
    }).catch(function (e) { sdkP = null; throw e; });
    return sdkP;
  }

  /* ---------- auth state ---------- */
  function handleUser(u) {
    if (!u) {
      detach(); attachedUid = ''; attachP = null;
      if (mode === 'in' && !leaving) { mode = 'expired'; ls.set(MODE, 'expired'); }
      setStatus('idle'); return Promise.resolve();
    }
    if (attachedUid === u.uid) return attachP || Promise.resolve();
    attachedUid = u.uid;
    profile = { uid: u.uid, name: u.displayName || '', email: u.email || '', photo: u.photoURL || '' };
    ls.set(PROF, JSON.stringify(profile));
    mode = 'in'; ls.set(MODE, 'in');
    attachP = attach(u);
    return attachP;
  }

  function attach(u) {
    setStatus('syncing'); retryN = 0;
    return (async function () {
      try {
        if (meta.owner && meta.owner !== u.uid) { wipeLocal(); A.reset(); meta = freshMeta(); }   // another account's leftovers
        var S = A.get(), first = !meta.owner, p = { pulled: 0, pushed: 0, adopted: false }, localTrades = S.trades.length;
        if (first) {
          var got = await timeout(Promise.all([getAll('records', 0), getAll('images', 0)]), 40000);
          var rs = got[0], is = got[1], cloudHas = rs.length > 0 || is.length > 0, pristine = isPristine(S);
          meta.owner = u.uid;
          if (cloudHas && pristine) { A.reset(true); p.adopted = true; }
          else if (cloudHas) reconcileDefaults(S, rs);
          applyRecords(rs); applyImages(is);
          if (p.adopted) A.ensureBasics();            // an account with no accounts or strategies would be unusable
          p.pulled = rs.filter(function (d) { return d.c === 'trades' && !d.x; }).length;
          pulled(true);
        }
        try { await writeProfile(u); } catch (e) { }
        await push(true);
        listen(u.uid);
        report = first ? {
          msg: p.adopted ? (p.pulled ? 'Signed in. Loaded ' + p.pulled + ' trade' + (p.pulled === 1 ? '' : 's') + ' from your account.' : 'Signed in. Your journal is ready.')
            : (localTrades && p.pulled ? 'Signed in. Merged the ' + localTrades + ' trade' + (localTrades === 1 ? '' : 's') + ' on this device with ' + p.pulled + ' from your account.'
              : localTrades ? 'Signed in. ' + localTrades + ' trade' + (localTrades === 1 ? '' : 's') + ' saved to your account.'
                : 'Signed in. Your journal is saved to your account.')
        } : { msg: '' };
      } catch (e) { attachedUid = ''; attachP = null; fail(e); throw e; }
    })();
  }

  // A device used as a guest holds untouched placeholder "Main account" / "My strategy" records. When the
  // account already has its own, point any local trades at those and drop the placeholders, so nothing doubles up.
  function reconcileDefaults(S, rs) {
    var first = function (col, ok) {
      var out = null;
      rs.slice().sort(function (a, b) { return a.u - b.u; }).forEach(function (d) {
        if (out || d.c !== col || d.x) return;
        try { var it = JSON.parse(d.j); if (!ok || ok(it)) out = it; } catch (e) { }
      });
      return out;
    };
    var ra = first('accs', function (a) { return !a.arch; }), rst = first('strats');
    var remap = function (key, from, to) {
      S.trades.forEach(function (t) { if (t[key] == from) t[key] = to; });
      if (key === 'st') S.miss.forEach(function (m) { if (m.st == from) m.st = to; });
      if (S.last && S.last[key == 'acc' ? 'acc' : 'st'] == from) S.last[key == 'acc' ? 'acc' : 'st'] = to;
    };
    if (ra) {
      S.accs.filter(isDefAcc).forEach(function (a) { remap('acc', a.id, ra.id); });
      S.accs = S.accs.filter(function (a) { return !isDefAcc(a); });
    }
    if (rst) {
      S.strats.filter(isDefStrat).forEach(function (s) { remap('st', s.id, rst.id); });
      S.strats = S.strats.filter(function (s) { return !isDefStrat(s); });
    }
  }

  async function getAll(name, since) {
    var q = fb.query(fb.collection(fb.db, 'users', attachedUid, name), fb.where('u', '>', since));
    var snap = await fb.getDocs(q), out = [];
    snap.docs.forEach(function (d) { out.push(d.data()); });
    return out;
  }

  function listen(uid) {
    detach(); listening = true;
    var mk = function (name, lp, apply) {
      var q = fb.query(fb.collection(fb.db, 'users', uid, name), fb.where('u', '>', lp));
      return fb.onSnapshot(q, function (snap) {
        var docs = [];
        snap.docChanges().forEach(function (c) { if (c.type !== 'removed' && !(c.doc.metadata && c.doc.metadata.hasPendingWrites)) docs.push(c.doc.data()); });
        if (docs.length) pulled(apply(docs));
      }, function (e) { fail(e); });
    };
    unsubs = [mk('records', meta.lp.rec, applyRecords), mk('images', meta.lp.img, applyImages)];
  }
  function detach() { unsubs.forEach(function (f) { try { f(); } catch (e) { } }); unsubs = []; listening = false; }

  /* ---------- local -> remote ---------- */
  async function push(initial) {
    if (!fb || !attachedUid || mode !== 'in' || pushing) return;
    if (!navigator.onLine) { setStatus('offline'); return; }
    pushing = true;
    try {
      var S = A.get(); scan();
      var ops = [], k, m;
      for (k in meta.rec) {
        m = meta.rec[k]; if (!m.d) continue;
        var sp = splitKey(k), c = sp[0], id = sp[1], data;
        if (m.x) data = { c: c, id: id, j: '', u: m.u, x: true };
        else {
          var it = (S[c] || []).filter(function (z) { return String(z.id) === id; })[0]; if (!it) continue;
          data = { c: c, id: id, j: JSON.stringify(it), u: m.u, x: false };
        }
        ops.push({ t: 'rec', key: k, u: m.u, ref: docId(c, id), data: data });
      }
      if (meta.set && meta.set.d) ops.push({ t: 'set', u: meta.set.u, ref: 'settings', data: { c: 'settings', id: 'settings', j: JSON.stringify(SETKEYS.map(function (q) { return S[q]; })), u: meta.set.u, x: false } });
      var total = ops.length + Object.keys(meta.img).filter(function (q) { return meta.img[q].d; }).length;
      if (total) setStatus('syncing');
      for (var i = 0; i < ops.length; i += 18) {
        var part = ops.slice(i, i + 18), b = fb.writeBatch(fb.db);
        part.forEach(function (o) { b.set(fb.doc(fb.db, 'users', attachedUid, 'records', o.ref), o.data); });
        await timeout(b.commit());
        part.forEach(function (o) { var cur = o.t === 'set' ? meta.set : meta.rec[o.key]; if (cur && cur.u === o.u) delete cur.d; });
        writeMeta();
      }
      var ik = Object.keys(meta.img).filter(function (q) { return meta.img[q].d; });
      for (var j = 0; j < ik.length; j++) {
        var key = ik[j], mi = meta.img[key], row;
        if (mi.x) row = { k: key, d: '', u: mi.u, x: true };
        else {
          var v = ls.get(key); if (typeof v !== 'string') continue;
          if (v.length > 950000) { mi.skip = 1; delete mi.d; skipped++; continue; }   // over Firestore's document limit
          row = { k: key, d: v, u: mi.u, x: false };
        }
        await timeout(fb.setDoc(fb.doc(fb.db, 'users', attachedUid, 'images', docId('i', key)), row), 40000);
        if (meta.img[key] && meta.img[key].u === row.u) delete meta.img[key].d;
        writeMeta();
      }
      meta.last = Date.now(); retryN = 0; writeMeta();
      /* keep the account facts fresh: when a count changes (at most once a minute), and at least every 15 minutes while open */
      if (attachedUid && fb.auth.currentUser) { var age = Date.now() - lastProf; if ((age > 60e3 && JSON.stringify(counts()) !== lastCounts) || age > 15 * 60e3) writeProfile(fb.auth.currentUser).catch(function () { }); }
      setStatus(pending() ? 'syncing' : 'synced');
      if (pending() && !initial) pushSoon(400);
    } catch (e) { fail(e); }
    finally { pushing = false; }
  }
  /* The account facts document (users/{uid}): who, when, how much. Never any journal content. The admin dashboard reads only this. */
  var lastProf = 0, lastCounts = '', lastNick = null, notice = null;
  /* What the admin chose to tell this person (notices/{uid}); absent when they were not notified. */
  async function refreshNotice(uid) {
    try {
      var s = await fb.getDoc(fb.doc(fb.db, 'notices', uid)), n = s.exists() ? s.data() : null;
      if (JSON.stringify(n) !== JSON.stringify(notice)) { notice = n; ui(); if (A && A.refresh) A.refresh(); }
    } catch (e) { }
  }
  function counts() { var S = A.get(); return { tr: (S.trades || []).length, ms: (S.miss || []).length, wl: (S.watch || []).filter(function (w) { return !w.done; }).length, pu: S.push ? 1 : 0, nk: typeof S.nick === 'string' ? S.nick : '' }; }
  function platform() { var ua = navigator.userAgent || ''; return /Android/i.test(ua) ? 'android' : /iPhone|iPad|iPod/i.test(ua) ? 'ios' : 'web'; }
  async function writeProfile(u) {
    refreshNotice(u.uid);
    var S = A.get(), ref = fb.doc(fb.db, 'users', u.uid);
    var d = { name: profile ? profile.name : (u.displayName || ''), email: profile ? profile.email : (u.email || ''), photo: profile ? profile.photo : (u.photoURL || ''),
      seen: Date.now(), ts: fb.serverTimestamp(), v: typeof APP_VER !== 'undefined' ? APP_VER : '', plat: platform() };
    var n = counts(); d.tr = n.tr; d.ms = n.ms; d.wl = n.wl; d.pu = n.pu;
    try { var cur = await fb.getDoc(ref), c = cur.exists() ? cur.data().created : 0; if (!c) { var ct = u.metadata && Date.parse(u.metadata.creationTime); d.created = ct && isFinite(ct) ? ct : Date.now(); } } catch (e) { }
    await fb.setDoc(ref, d, { merge: true }); lastProf = Date.now(); lastCounts = JSON.stringify(n);
    /* the nickname goes in its own write, so a rules mismatch on this one field can never stop the counts above */
    if (n.nk !== lastNick) { try { await fb.setDoc(ref, { nick: n.nk.slice(0, 24) }, { merge: true }); lastNick = n.nk; } catch (e) { } }
  }
  function pushSoon(ms) { clearTimeout(tPush); tPush = setTimeout(function () { push(); }, ms == null ? 800 : ms); }

  function fail(e) {
    try { console.warn('[kiro sync]', e && (e.code || e.message || e)); } catch (x) { }
    var code = e && e.code || '';
    if (code === 'permission-denied') { setStatus('error', notice && notice.status === 'blocked' ? 'Sync is paused for this account. Your journal is safe on this device.' : 'Sync was refused for this account. Sign out and back in.'); return; }
    if (!navigator.onLine || code === 'unavailable' || code === 'timeout' || /network|import|fetch/i.test(String(e && e.message))) setStatus('offline');
    else setStatus('error', 'Something went wrong while syncing.');
    clearTimeout(tRetry); retryN = Math.min(retryN + 1, 6);
    tRetry = setTimeout(retry, Math.min(60000, 2000 * Math.pow(2, retryN)));
  }
  function retry() {
    if (mode !== 'in') return;
    if (!fb) { start(); return; }
    if (!attachedUid && fb.auth.currentUser) { handleUser(fb.auth.currentUser).catch(function () { }); return; }
    push(); if (!listening && attachedUid) listen(attachedUid);
  }

  /* ---------- local wipe ---------- */
  function wipeLocal() {
    ls.del(A.key); var ks = imgKeys(); for (var k in ks) ls.del(k);
  }

  /* ---------- public API ---------- */
  var Cloud = {
    configured: configured,
    init: function (adapter) { A = adapter; },
    start: function () {
      if (!configured) return;
      window.addEventListener('online', function () { if (mode === 'in') { clearTimeout(tRetry); retry(); } ui(); });
      window.addEventListener('offline', function () { if (mode === 'in') setStatus('offline'); });
      document.addEventListener('visibilitychange', function () { if (!document.hidden && mode === 'in') pushSoon(300); });
      setInterval(function () { if (!document.hidden && mode === 'in') { if (pending()) pushSoon(100); } if (A.tick) A.tick(); }, 30000);
      var back = false; try { back = !!sessionStorage.getItem('kiro_redirect'); } catch (e) { }
      if (mode === 'in' || back) start();       // everyone else loads the SDK only when they reach for sign-in
    },
    mode: function () { return configured ? mode : 'off'; },
    info: function () {
      var p = mode === 'in' ? pending() : 0, s = status;
      if (mode === 'in') { if (!navigator.onLine) s = 'offline'; else if (s === 'synced' && p) s = 'syncing'; }
      return { configured: configured, mode: configured ? mode : 'off', state: s, pending: p, last: meta.last, msg: statusMsg, user: profile, skipped: skipped };
    },
    report: function () { return report; },
    needsWelcome: function () { return configured && !mode && isPristine(); },
    nudge: function () { return configured && mode !== 'in' && !isPristine() && (Date.now() - Number(ls.get(NUDGE) || 0)) > 6048e5; },
    dismissNudge: function () { ls.set(NUDGE, String(Date.now())); },
    guest: function () { mode = 'guest'; ls.set(MODE, 'guest'); ui(); },
    warm: function () { if (configured) loadSdk().catch(function () { }); },
    changed: function () { if (mode !== 'in') return; clearTimeout(tPush); tPush = setTimeout(function () { scan(); writeMeta(); ui(); push(); }, 800); },
    syncNow: async function () {
      if (mode !== 'in') return;
      if (!navigator.onLine) { setStatus('offline'); return; }
      clearTimeout(tRetry);
      if (!fb) { await start(); }
      else if (!attachedUid && fb.auth.currentUser) await handleUser(fb.auth.currentUser).catch(function () { });
      await push(); if (!listening && attachedUid) listen(attachedUid);
    },
    signIn: async function (phase) {
      var f = await loadSdk();
      var p = new f.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
      var r;
      try { r = await f.signInWithPopup(f.auth, p); }
      catch (e) {
        var c = e && e.code;
        if (c === 'auth/popup-blocked' || c === 'auth/operation-not-supported-in-this-environment') {
          try { sessionStorage.setItem('kiro_redirect', '1'); } catch (x) { }
          await f.signInWithRedirect(f.auth, p); return new Promise(function () { });
        }
        throw e;
      }
      if (phase) phase('load');
      await handleUser(r.user);
      return Cloud.info();
    },
    errMsg: function (e) {
      var c = e && e.code || '';
      if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request' || c === 'auth/user-cancelled') return '';
      if (c === 'auth/user-disabled') return 'This account has been disabled. Contact support if you think this is a mistake.';
      if (c === 'auth/network-request-failed' || c === 'timeout' || c === 'unavailable' || !navigator.onLine || /import|fetch|network/i.test(String(e && e.message))) return 'Can’t reach Google. Check your connection and try again.';
      if (c === 'auth/unauthorized-domain') return 'This web address isn’t approved for sign-in yet.';
      if (c === 'permission-denied') return 'Your account was created, but saving is switched off for it. Try again in a minute.';
      if (c === 'auth/user-mismatch') return 'That’s a different Google account. Choose the one you’re signed in with.';
      if (c === 'kiro/not-configured') return 'Sign-in isn’t set up on this site yet.';
      return 'Sign-in didn’t finish. Try again.';
    },
    signInWithToken: async function (token) {
      var f = await loadSdk(), r = await f.signInWithCustomToken(f.auth, token);
      await handleUser(r.user);
      return Cloud.info();
    },
    signOut: async function () {
      leaving = true;
      try { if (navigator.onLine && fb && attachedUid) { clearTimeout(tPush); await Promise.race([push(), sleep(7000)]); } } catch (e) { }
      detach(); clearTimeout(tRetry); clearTimeout(tPush);
      try { var f = await timeout(loadSdk(), 6000); await timeout(f.signOut(f.auth), 6000); } catch (e) { ls.set(OUTP, '1'); }
      wipeLocal(); meta = freshMeta(); writeMeta();
      mode = ''; ls.del(MODE); ls.del(PROF); profile = null; attachedUid = ''; attachP = null; skipped = 0; status = 'idle';
      A.reset(); leaving = false; ui();
    },
    deleteAccount: async function () {
      var f = await loadSdk(), u = f.auth.currentUser;
      if (!u) throw Object.assign(new Error('no user'), { code: 'auth/no-current-user' });
      var p = new f.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account', login_hint: u.email || '' });
      await f.reauthenticateWithPopup(u, p);                 // must happen first, while the click is fresh
      leaving = true; detach(); clearTimeout(tPush); clearTimeout(tRetry);
      var uid = u.uid;
      try { var ud = await f.getDoc(f.doc(f.db, 'users', uid)); if (ud.exists() && ud.data().share) await f.deleteDoc(f.doc(f.db, 'shares', ud.data().share)); } catch (e) { }
      for (var n = 0; n < 3; n++) {
        var name = ['records', 'images', 'access'][n], snap = await f.getDocs(f.collection(f.db, 'users', uid, name)), docs = snap.docs;
        for (var i = 0; i < docs.length; i += 400) {
          var b = f.writeBatch(f.db); docs.slice(i, i + 400).forEach(function (d) { b.delete(d.ref); }); await b.commit();
        }
      }
      await f.deleteDoc(f.doc(f.db, 'users', uid));
      await f.deleteUser(u);
      wipeLocal(); meta = freshMeta(); writeMeta();
      mode = ''; ls.del(MODE); ls.del(PROF); profile = null; attachedUid = ''; attachP = null; skipped = 0; status = 'idle';
      A.reset(); leaving = false; ui();
    },
    /* ---- sharing and support access (all per signed-in user) ---- */
    share: {
      get: async function () {
        var f = await who(), u = await f.getDoc(f.doc(f.db, 'users', f.uid)), t = u.exists() && u.data().share;
        if (!t) return null;
        var s = await f.getDoc(f.doc(f.db, 'shares', t)); return s.exists() ? { token: t, data: s.data() } : null;
      },
      publish: async function (token, data) {
        var f = await who(); await f.setDoc(f.doc(f.db, 'shares', token), data);
        await f.setDoc(f.doc(f.db, 'users', f.uid), { share: token, shareT: Date.now(), shareExp: data.exp || 0 }, { merge: true });
      },
      stop: async function () {
        var f = await who(), u = await f.getDoc(f.doc(f.db, 'users', f.uid)), t = u.exists() && u.data().share;
        if (t) await f.deleteDoc(f.doc(f.db, 'shares', t));
        await f.setDoc(f.doc(f.db, 'users', f.uid), { share: '', shareExp: 0 }, { merge: true });
      }
    },
    support: {
      state: async function () { var f = await who(), u = await f.getDoc(f.doc(f.db, 'users', f.uid)); return u.exists() ? (+u.data().sup || 0) : 0; },
      set: async function (until) { var f = await who(); await f.setDoc(f.doc(f.db, 'users', f.uid), { sup: until }, { merge: true }); },
      log: async function () {
        var f = await who(), q = f.query(f.collection(f.db, 'users', f.uid, 'access'), f.orderBy('t', 'desc'), f.limit(20)), s = await f.getDocs(q);
        return s.docs.map(function (d) { return d.data(); });
      }
    },
    notice: function () { return notice; },
    isPristine: function () { return isPristine(); },
    counts: function () {
      var S = A.get(); return { trades: (S.trades || []).length, miss: (S.miss || []).length, images: Object.keys(imgKeys()).length };
    },
    inAppBrowser: function () { var ua = navigator.userAgent || ''; return /FBAN|FBAV|Instagram|Line\/|Twitter|MicroMessenger|TikTok|; wv\)/i.test(ua) || (/(iPhone|iPod|iPad)/.test(ua) && !/Safari|CriOS|FxiOS/.test(ua)); }
  };

  async function who() {
    var f = await loadSdk(), u = f.auth.currentUser;
    if (!u) throw Object.assign(new Error('no user'), { code: 'auth/no-current-user' });
    var o = Object.create(f); o.uid = u.uid; return o;
  }
  function start() {
    if (!configured) return Promise.resolve();
    return loadSdk().then(function () {
      try { if (sessionStorage.getItem('kiro_redirect')) { sessionStorage.removeItem('kiro_redirect'); fb.getRedirectResult(fb.auth).catch(function (e) { if (A && A.err) A.err(Cloud.errMsg(e)); }); } } catch (e) { }
    }).catch(function (e) { if (mode === 'in') fail(e); });
  }

  window.Cloud = Cloud;
})();
