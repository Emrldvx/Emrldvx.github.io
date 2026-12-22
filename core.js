'use strict';
/* Kiroku core: state, helpers, icons, router, dialogs, toast, motion helpers.
   Plain scripts, no build step. Load order: firebase-config.js, cloud.js, core.js, trades.js, views.js, settings.js, onboarding.js, main.js */
window.Cloud = window.Cloud || { configured: false, info: () => ({ configured: false, mode: 'off', state: 'idle', pending: 0 }), mode: () => 'off', nudge: () => false, needsWelcome: () => false, init() { }, start() { }, changed() { } };

const K = 'tht_v1', OBK = 'kiroku_ob';
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lsGet = k => { try { return localStorage.getItem(k) } catch (e) { return null } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true } catch (e) { return false } };
const lsDel = k => { try { localStorage.removeItem(k) } catch (e) { } };
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const ic = (n, c) => `<span class="ms${c ? ' ' + c : ''}" aria-hidden="true">${n}</span>`;

/* ---------- data ---------- */
function seed() {
  const r = ['Identified setup', 'HTF bias confirmed', 'Entry meets strategy', 'Stop loss defined', 'Risk within limit', 'RR ≥ 1:4', 'No emotional entry', 'No revenge trade', 'Followed exit plan'].map(t => ({ id: uid(), t, on: 1 }));
  return { accs: [{ id: uid(), name: 'Main account', bal: 10000, risk: 1 }], strats: [{ id: uid(), name: 'My strategy', rules: r }], trades: [], limit: 3, thr: 80 };
}
const defs = () => ({ maxLoss: 0, maxCL: 0, theme: '', pal: '', eqRisk: 0, lastBk: 0, last: {}, watch: [], miss: [], flip: null, snd: 1, vib: 1, push: 0, nick: '', pic: '' });
function load() { try { const s = JSON.parse(lsGet(K)); if (s) return s } catch (e) { } return seed() }
const blank = () => Object.assign(defs(), seed());
let S = Object.assign(defs(), load());
function save() { if (!lsSet(K, JSON.stringify(S))) toast('Storage is full. Download a backup, then free some space.'); window.Cloud && Cloud.changed(); window.pushSoon && pushSoon() }

/* ---------- formatting ---------- */
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const fR = r => (r > 0 ? '+' : '') + (+(+r).toFixed(2)) + 'R';
const fM = v => (v < 0 ? '-' : v > 0 ? '+' : '') + '$' + Math.abs(+(+v).toFixed(2)).toLocaleString();
const fP = v => Math.round(v) + '%';
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const sum = a => a.reduce((x, y) => x + y, 0);
const pl = (n, w) => n + ' ' + w + (n == 1 ? '' : 's');
const tone = v => v > 0 ? 'win' : v < 0 ? 'loss' : '';
const fmtDay = d => { const t = new Date(d + 'T12:00:00'); return isNaN(t) ? esc(d) : t.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) };
const fmtTime = ts => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dtl = ms => { const d = new Date(ms); return ymd(d) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') };
function fmtWhen(v) {
  const d = new Date(v); if (isNaN(d)) return 'Choose';
  const k = ymd(d), t = ymd(new Date()), y = ymd(new Date(Date.now() - 864e5));
  return (k == t ? 'Today' : k == y ? 'Yesterday' : d.toLocaleDateString([], { month: 'short', day: 'numeric' })) + ', ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
/* Imported backups and synced records are untrusted: keep ids, numbers and dates in the shapes the templates assume. Idempotent for good data. */
const SAFE_ID = /^[\w-]{1,64}$/, DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/* Profile: a nickname and a small square photo, kept with the journal so they sync. The photo is a JPEG data URL made by avatarShrink. */
const NICK_MAX = 24, PIC_MAX = 120000, PIC_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
function sanitize(st) {
  const id = (o, k) => { if (o && typeof o[k] == 'string' && !SAFE_ID.test(o[k])) o[k] = o[k].replace(/[^\w-]/g, '_').slice(0, 64) || uid(); else if (o && o[k] != null && typeof o[k] != 'string' && typeof o[k] != 'number') o[k] = uid() };
  const nm = (o, ks) => ks.forEach(k => { if (typeof o[k] != 'number' || !isFinite(o[k])) o[k] = +o[k] || 0 });
  const arr = a => Array.isArray(a) ? a.filter(x => x && typeof x == 'object') : [];
  if (!st || typeof st != 'object') return st;
  ['accs', 'strats', 'trades', 'miss', 'watch'].forEach(k => { if (st[k] != null) st[k] = arr(st[k]) });
  nm(st, ['limit', 'thr', 'maxLoss', 'maxCL']);
  st.nick = typeof st.nick == 'string' ? st.nick.replace(/\s+/g, ' ').trim().slice(0, NICK_MAX) : '';
  st.pic = typeof st.pic == 'string' && PIC_RE.test(st.pic) && st.pic.length <= PIC_MAX ? st.pic : '';
  st.accs.forEach(a => { id(a, 'id'); nm(a, ['bal', 'risk']) });
  st.strats.forEach(s => { id(s, 'id'); s.rules = arr(s.rules); s.rules.forEach(r => { id(r, 'id'); if (r.w != null) { nm(r, ['w']); if (!r.w) r.w = 1 } }) });
  st.trades.forEach(t => { id(t, 'id'); id(t, 'acc'); id(t, 'st'); nm(t, ['ts', 'r', 'pnl', 'score']); if (!DATE_RE.test(t.date)) t.date = ymd(new Date(t.ts)); t.rules = arr(t.rules) });
  st.miss.forEach(m => { id(m, 'id'); id(m, 'st'); nm(m, ['ts']); if (!DATE_RE.test(m.date)) m.date = ymd(new Date(m.ts)) });
  st.watch.forEach(w => { id(w, 'id') });
  return st;
}
sanitize(S);
const acc = id => S.accs.find(a => a.id == id) || { name: '(deleted)', bal: 0, risk: 0 };
const strat = id => S.strats.find(a => a.id == id);
const img = (id, k) => lsGet('tht_img_' + id + k);
const lab = s => s >= 90 ? 'Excellent' : s >= 75 ? 'Good' : 'Needs focus';
const byDay = ts => { const m = {}; ts.forEach(t => (m[t.date] = m[t.date] || []).push(t)); return m };
const dScore = ts => avg(ts.map(t => t.score));
function streaks() {
  const m = byDay(S.trades), ds = Object.keys(m).sort(); let run = 0, best = 0;
  ds.forEach(d => { if (dScore(m[d]) >= S.thr) { run++; best = Math.max(best, run) } else run = 0 });
  let tr = 0; const c = new Date(); if (!m[ymd(c)]) c.setDate(c.getDate() - 1); while (m[ymd(c)]) { tr++; c.setDate(c.getDate() - 1) }
  const o = [...S.trades].sort((a, b) => a.ts - b.ts); let w = 0; for (let i = o.length - 1; i >= 0 && o[i].result == 'win'; i--) w++;
  return { cur: run, best, trade: tr, win: w };
}
/* Profile photo: centre-crop to a square and shrink to 256px, so it stays small enough to sync with settings. */
function avatarShrink(f) {
  return new Promise((res, rej) => {
    const i = new Image, u = URL.createObjectURL(f);
    i.onload = () => { const d = Math.min(i.width, i.height), c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(i, (i.width - d) / 2, (i.height - d) / 2, d, d, 0, 0, 256, 256); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', .82)) };
    i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('bad image')) };
    i.src = u;
  });
}
/* The name to greet someone by: their nickname, else the first name on their Google account, else nothing. */
function myName() { if (S.nick) return S.nick; const i = window.Cloud && Cloud.info(), n = i && i.mode == 'in' && i.user && i.user.name; return n ? n.trim().split(/\s+/)[0] : '' }
function compress(f) {
  return new Promise((res, rej) => {
    const i = new Image, u = URL.createObjectURL(f);
    i.onload = () => { const s = Math.min(1, 1000 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = i.width * s; c.height = i.height * s; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', .72)) };
    i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('bad image')) };
    i.src = u;
  });
}

/* ---------- UI state (not saved) ---------- */
const U = { jt: 'taken', j: { q: '', a: '', s: '', r: '', day: '' }, mf: '', rg: 'm', anchor: new Date(), st: 'ov', eq: 'r', hm: 'd', af: { a: '', s: '' }, wopen: false };
const REV = {};           // views whose numbers and charts have already been revealed in this visit

/* ---------- toast with Undo ---------- */
let toastT;
function hideToast() { const t = $('#toast'); t.classList.remove('on'); t.inert = true; clearTimeout(toastT) }
function toast(msg, o) {
  o = o || {}; const t = $('#toast'); clearTimeout(toastT);
  t.innerHTML = `<span class="tmsg">${esc(msg)}</span>${o.undo ? '<button type="button" class="tundo" data-a="undo">Undo</button>' : ''}`;
  t._undo = o.undo || null; t.inert = false;
  const host = SH.length ? SH[SH.length - 1].el : document.body; if (t.parentNode !== host) host.appendChild(t);   // inside the open dialog so it stays visible and tappable
  t.classList.remove('on'); void t.offsetWidth; t.classList.add('on');
  toastT = setTimeout(hideToast, o.ms || (o.undo ? 5000 : 2600));
}

/* ---------- router: one history entry per view and per open sheet ---------- */
const TABS = [['today', 'Today', 'today'], ['journal', 'Journal', 'menu_book'], ['stats', 'Stats', 'monitoring'], ['flip', 'Flip', 'calculate'], ['settings', 'Settings', 'settings']];
const TITLES = { today: 'Today', journal: 'Journal', watch: 'Watchlist', stats: 'Analytics', flip: 'Flip', settings: 'Settings' };
let ROUTE = { v: 'today', sub: '', id: '' };
const SCROLL = {}, SH = [];
let PEND = null;
const hrefOf = r => '#/' + [r.v, r.sub, r.id].filter(Boolean).join('/');
const depthOf = r => (r.sub ? 1 : 0) + (r.id ? 1 : 0);
const alias = r => { if (r.v == 'watch') { U.jt = 'watch'; r.v = 'journal' } return r };   // the watchlist now lives inside Journal; old links still work
function parseHash() { const p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean); return alias({ v: TITLES[p[0]] ? p[0] : 'today', sub: p[1] || '', id: p[2] || '' }) }
function nav(to, o) {
  const p = String(to).replace(/^#?\/?/, '').split('/'), r = alias({ v: p[0] || 'today', sub: p[1] || '', id: p[2] || '' });
  closeAll(() => { if (hrefOf(r) == hrefOf(ROUTE)) { if (o && o.force) render({ anim: o.anim || 'tab', restore: true }); return } history.pushState({ d: 0 }, '', hrefOf(r)); setRoute(r, o) });
}
function setRoute(r, o) {
  const old = ROUTE; ROUTE = r;
  const kind = old.v != r.v ? 'tab' : depthOf(r) > depthOf(old) ? 'in' : depthOf(r) < depthOf(old) ? 'back' : 'tab';
  render({ anim: kind, restore: kind != 'in', focus: true });
}
const back = () => history.length > 1 ? history.back() : nav('/' + ROUTE.v);
addEventListener('scroll', () => { SCROLL[hrefOf(ROUTE)] = scrollY }, { passive: true });
addEventListener('popstate', () => {
  const d = (history.state && history.state.d) || 0;
  if (d < SH.length) {
    const top = SH[SH.length - 1];
    if (top.guard && top.guard()) { PEND = null; top.el.style.transform = ''; history.pushState({ d: SH.length }, ''); top.blocked && top.blocked(); return }
    while (SH.length > d) removeSheet(SH.pop());
    if (PEND && SH.length <= PEND.d) { const f = PEND.f; PEND = null; f() }
    return;
  }
  if (d > SH.length) { history.replaceState({ d: SH.length }, ''); return }
  if (window.flowPop && flowPop(history.state)) return;
  const r = parseHash(); if (hrefOf(r) != hrefOf(ROUTE)) setRoute(r);
});
function initRoute() {
  try { history.scrollRestoration = 'manual' } catch (e) { }
  ROUTE = parseHash(); history.replaceState({ d: 0 }, '', hrefOf(ROUTE));
}

/* ---------- dialogs: one helper for every sheet (role=dialog, focus trap, Esc, history, swipe to dismiss) ---------- */
const CB = {};
function sheet(o) {
  const el = document.createElement('dialog');
  el.className = 'sh ' + (o.cls || 'form'); el.setAttribute('aria-label', o.label || 'Dialog'); el.innerHTML = o.html;
  const rec = { el, guard: o.guard, blocked: o.blocked, onClose: o.onClose, opener: document.activeElement };
  SH.push(rec); history.pushState({ d: SH.length }, '');
  document.body.appendChild(el); document.documentElement.classList.add('sheet-open');
  el.showModal();
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
  el.addEventListener('cancel', e => { e.preventDefault(); closeTop() });
  el.addEventListener('click', e => { if (e.target === el) closeTop() });
  dragDismiss(el);
  return el;
}
function closeTop(then) { if (!SH.length) { then && then(); return } PEND = then ? { f: then, d: SH.length - 1 } : null; history.back() }
function closeAll(then) { if (!SH.length) { then && then(); return } SH.forEach(s => { s.guard = null }); PEND = then ? { f: then, d: 0 } : null; history.go(-SH.length) }
function removeSheet(rec) {
  const el = rec.el; el.classList.remove('in');
  const done = () => { const tt = $('#toast'); if (tt && el.contains(tt)) { const up = SH.length ? SH[SH.length - 1].el : document.body; up.appendChild(tt) } try { el.close() } catch (e) { } el.remove(); rec.onClose && rec.onClose(); if (!SH.length) document.documentElement.classList.remove('sheet-open'); const o = rec.opener; if (o && document.contains(o) && !SH.length) o.focus({ preventScroll: true }) };
  setTimeout(done, RM.matches ? 120 : 240);
}
function dragDismiss(el) {
  let y0 = null, dy = 0, t0 = 0;
  el.addEventListener('pointerdown', e => {
    if (e.pointerType == 'mouse' || !matchMedia('(max-width:599px)').matches || !e.target.closest('.sh-grab,.sh-bar') || e.target.closest('button,input,select,textarea,a')) return;
    y0 = e.clientY; dy = 0; t0 = e.timeStamp; el.setPointerCapture(e.pointerId); el.classList.add('drag');
  });
  el.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); el.style.transform = `translateY(${dy}px)` });
  const end = e => {
    if (y0 == null) return; const v = dy / Math.max(1, e.timeStamp - t0); y0 = null; el.classList.remove('drag');
    if (dy > 110 || (dy > 40 && v > .6)) { el.style.transform = 'translateY(100%)'; closeTop() } else el.style.transform = '';
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
function setSheet(el, html) {   // replace a sheet's body without losing scroll or focus
  const b = $('.sh-scroll', el), st = b ? b.scrollTop : 0, f = document.activeElement, key = f && f.id;
  el.innerHTML = html; const nb = $('.sh-scroll', el); if (nb) nb.scrollTop = st;
  if (key) { const n = el.querySelector('#' + key); if (n) { n.focus({ preventScroll: true }); try { n.setSelectionRange(f.selectionStart, f.selectionEnd) } catch (e) { } } }
}
function ask(o) {   // small centred confirmation: {title, msg, ok, tone, onOk, cancel}
  const id = uid(); CB[id] = o.onOk;
  return sheet({ cls: 'alert', label: o.title, html: `<div class="al"><h2>${esc(o.title)}</h2><p>${esc(o.msg)}</p><div class="al-b"><button type="button" class="btn g" data-a="x">${esc(o.cancel || 'Cancel')}</button><button type="button" class="btn ${o.tone || ''}" data-a="cb" data-cb="${id}">${esc(o.ok || 'OK')}</button></div></div>` });
}
const sheetBar = (title, right, left) => `<div class="sh-grab" aria-hidden="true"></div><div class="sh-bar">${left || `<button type="button" class="ib" data-a="x" aria-label="Close">${ic('close')}</button>`}<h2>${esc(title)}</h2>${right || '<span class="ib-sp"></span>'}</div>`;

/* ---------- segmented control with a sliding thumb ---------- */
function seg(label, opts, cur, act, extra) {
  const f = opts.findIndex(o => o[0] == cur), i = Math.max(0, f);
  return `<div class="seg ${extra || ''}${f < 0 ? ' none' : ''}" role="radiogroup" aria-label="${esc(label)}" style="--n:${opts.length};--i:${i}" data-tone="${f < 0 ? '' : (opts[i] || [])[2] || ''}"><i class="thumb" aria-hidden="true"></i>${opts.map(([v, l, c]) => `<button type="button" role="radio" aria-checked="${v == cur}" class="${v == cur ? 'on' : ''}" data-a="${act}" data-v="${esc(v)}" data-tone="${c || ''}">${esc(l)}</button>`).join('')}</div>`;
}
function setSeg(box, v) {
  const bs = $$('button', box), f = bs.findIndex(b => b.dataset.v == v), i = Math.max(0, f);
  box.style.setProperty('--i', i); box.classList.toggle('none', f < 0); box.dataset.tone = f < 0 ? '' : bs[i].dataset.tone || '';
  bs.forEach((b, k) => { b.classList.toggle('on', k == f); b.setAttribute('aria-checked', k == f) });
}

/* ---------- motion helpers ---------- */
function countTo(el, to, fmt, ms, from) {
  if (RM.matches) { el.textContent = fmt(to); return }
  const t0 = performance.now(), d = ms || 450, f0 = from || 0;
  const step = t => { const p = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - p, 3); el.textContent = fmt(f0 + (to - f0) * e); if (p < 1) requestAnimationFrame(step); else el.textContent = fmt(to) };
  requestAnimationFrame(step);
}
const FMT = { pct: v => Math.round(v) + '%', r: v => fR(v), int: v => String(Math.round(v)), days: v => Math.round(v) + (Math.round(v) == 1 ? ' day' : ' days') };
function reveal(key, root) {   // count numbers up once per visit
  const first = !REV[key]; REV[key] = 1;
  $$('[data-count]', root).forEach(el => { const f = FMT[el.dataset.fmt] || FMT.int; if (first) { el.textContent = f(0); countTo(el, +el.dataset.count, f) } });
  return first;
}
