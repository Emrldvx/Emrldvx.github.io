'use strict';
/* Kiroku views: shell, Today, Journal, Watchlist. Analytics is in stats.js, Settings and Account in settings.js. */
const LOGO = '<svg class="logo" viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" rx="116" fill="#F9DBAC"/><circle cx="256" cy="256" r="216" fill="none" stroke="#E5472E" stroke-width="11"/><circle cx="256" cy="256" r="186" fill="#E5472E"/><path d="M200 166V346M200 256L306 172M200 256L312 346" fill="none" stroke="#FFF6E4" stroke-width="42" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const VIEWS = {}, POST = {};

/* ---------- shell ---------- */
function buildChrome() {
  const link = ([k, l, i]) => `<a href="#/${k}" data-nav="${k}" class="tab">${ic(i)}<span>${l}</span></a>`;
  $('#bn').innerHTML = `<i class="pill" aria-hidden="true"></i>${TABS.map(link).join('')}`;
  $('#side').innerHTML = `<a class="brand" href="#/today" data-nav="today">${LOGO}<span>Kiroku</span></a><div class="side-nav">${TABS.map(([k, l, i]) => `<a href="#/${k}" data-nav="${k}" class="tab">${ic(i)}<span>${TITLES[k]}</span></a>`).join('')}</div><button type="button" class="btn side-add" data-a="add">${ic('add')} New trade</button><button type="button" class="side-kb" data-a="kbd" aria-label="Keyboard shortcuts">${ic('keyboard')}<span>Shortcuts</span><kbd>?</kbd></button><div id="sideacct">${sideAcct()}</div>`;
}
function updateChrome() {
  if (!$('#bn').children.length) buildChrome();
  $$('[data-nav]').forEach(a => { const on = a.dataset.nav == ROUTE.v && a.classList.contains('tab'); a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current') });
  placePill();
}
/* Floating add button (phones and tablets): drag it anywhere; it remembers where it was left. */
const FABK = 'kiroku_fab';
let FABM = 0;
function fabPlace(x, y, save) {
  const f = $('#fab'); if (!f || !f.offsetWidth) return;
  const m = 12, w = f.offsetWidth, h = f.offsetHeight, W = innerWidth, H = innerHeight;
  x = Math.min(Math.max(x, m), Math.max(m, W - w - m)); y = Math.min(Math.max(y, m), Math.max(m, H - h - m));
  f.classList.add('moved'); f.style.left = x + 'px'; f.style.top = y + 'px';
  if (save) try { localStorage.setItem(FABK, JSON.stringify({ x: x / Math.max(1, W - w), y: y / Math.max(1, H - h) })) } catch (e) { }
}
function fabHome() {
  const f = $('#fab'); if (!f || !f.offsetWidth) return;
  let p = null; try { p = JSON.parse(localStorage.getItem(FABK)) } catch (e) { }
  if (p && isFinite(p.x) && isFinite(p.y)) { f.classList.add('moved'); const W = innerWidth, H = innerHeight, w = f.offsetWidth, h = f.offsetHeight; fabPlace(p.x * (W - w), p.y * (H - h)) }
  else { f.classList.remove('moved'); f.style.left = f.style.top = '' }   // untouched: CSS keeps it clear of content
}
(function () {
  const f = $('#fab'); if (!f) return;
  let sx, sy, ox, oy, drag = 0, id = null;
  f.addEventListener('pointerdown', e => { if (e.button) return; id = e.pointerId; sx = e.clientX; sy = e.clientY; ox = f.offsetLeft; oy = f.offsetTop; drag = 0; try { f.setPointerCapture(id) } catch (x) { } });
  f.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!drag && Math.hypot(dx, dy) < 8) return;
    drag = 1; f.classList.add('drag'); fabPlace(ox + dx, oy + dy);
  });
  const end = e => {
    if (e.pointerId !== id) return; id = null; f.classList.remove('drag');
    if (drag) { FABM = Date.now(); fabPlace(f.offsetLeft, f.offsetTop, true) }
  };
  f.addEventListener('pointerup', end); f.addEventListener('pointercancel', end);
  /* a drag must not also open the add menu */
  f.addEventListener('click', e => { if (Date.now() - FABM < 400) { e.stopImmediatePropagation(); e.preventDefault() } }, true);
  addEventListener('resize', fabHome);
  fabHome();
})();
function placePill() {
  const a = $('#bn .tab.on'), bn = $('#bn'); if (!a || !bn.offsetWidth) return;
  bn.style.setProperty('--px', a.offsetLeft + 'px'); bn.style.setProperty('--pw', a.offsetWidth + 'px'); bn.classList.add('ready');
}
function cleanFilters() {   // filters pointing at a deleted account or strategy would hide everything with no way to clear them
  [U.j, U.af].forEach(f => { if (f.a && !S.accs.some(a => a.id == f.a)) f.a = ''; if (f.s && !S.strats.some(s => s.id == f.s)) f.s = '' });
}
function render(o) {
  o = o || {}; cleanFilters();
  const r = ROUTE, key = hrefOf(r), saved = SCROLL[key] || 0, m = $('#main');
  const html = (VIEWS[r.v] || VIEWS.today)(r.sub, r.id);
  const anim = o.anim == 'none' || RM.matches ? 'still' : (o.anim || 'tab');
  m.innerHTML = `<div class="view v-${anim}" data-v="${r.v}">${html}</div>`;
  document.title = (r.v == 'settings' && r.sub && SUBT[r.sub] ? SUBT[r.sub] + ' · ' : '') + TITLES[r.v] + ' · Kiroku';
  updateChrome();
  POST[r.v] && POST[r.v](m, r);
  if (o.anim != 'none') scrollTo(0, o.restore ? saved : 0);
  if (o.focus && o.anim != 'none') m.focus({ preventScroll: true });
}
const SUBT = { alerts: 'Alerts', install: 'Install app', limits: 'Daily limits', accounts: 'Accounts', strategies: 'Strategies', strategy: 'Strategy', appearance: 'Appearance', privacy: 'Sharing and privacy', data: 'Data and backup', account: 'Account', about: 'About' };
const vhead = (title, o) => { o = o || {}; return `<header class="vh">${o.back ? `<a class="back" href="${o.back[1]}" data-nav="${o.back[2]}">${ic('chevron_left')}<span>${o.back[0]}</span></a>` : ''}<div class="vh-row"><div><h1>${title}</h1>${o.sub ? `<p class="sub">${o.sub}</p>` : ''}</div><div class="vh-act">${o.right || ''}${o.noacct ? '' : acctBtn()}</div></div></header>` };
const emptyState = (icon, title, text, btn) => `<section class="empty"><span class="tile big">${ic(icon)}</span><h2>${title}</h2><p>${text}</p>${btn || ''}</section>`;

/* ---------- Today ---------- */
function trow(t, swipe) {
  const [rt, c] = resTag(t), sk = t.rules.filter(r => !r.ok), tot = t.rules.length;
  const rules = tot ? `${tot - sk.length} of ${tot} rules${sk.length ? ' · Skipped: ' + sk.slice(0, 2).map(r => r.t).join(', ') + (sk.length > 2 ? ' +' + (sk.length - 2) : '') : ''}` : 'No rules checked';
  const body = `<button type="button" class="trow${swipe ? ' swipe-f' : ''}" data-a="open" data-id="${t.id}"><span class="tr-main"><b>${esc(t.instr || 'Untitled')}</b><small>${fmtTime(t.ts)}${S.strats.length > 1 && t.sname ? ' · ' + esc(t.sname) : ''}${t.ovr ? ' · over limit' : ''}</small><small class="tr-rules${sk.length ? '' : ' ok'}">${esc(rules)}</small></span><span class="tr-r"><b class="${c}">${fR(t.r || 0)}</b><span class="tag ${c}">${rt}</span></span>${ic('chevron_right', 'row-ch')}</button>`;
  return swipe ? `<div class="swipe"><div class="swipe-a"><button type="button" class="sa" data-a="edit" data-id="${t.id}" tabindex="-1">${ic('edit')}<span>Edit</span></button><button type="button" class="sa d" data-a="del" data-id="${t.id}" tabindex="-1">${ic('delete')}<span>Delete</span></button></div>${body}</div>` : body;
}
function weekDays() { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return Array.from({ length: 7 }, (_, i) => { const x = new Date(d); x.setDate(d.getDate() + i); return x }) }
/* A message from Kiroku about the account, shown only when the admin chose to notify this person. */
function noticeCard() {
  const n = window.Cloud && Cloud.notice && Cloud.notice(); if (!n || !n.status) return '';
  if (n.status !== 'blocked') { try { if (+localStorage.getItem('kiroku_notice_seen') >= +n.at) return '' } catch (e) { } }
  const M = { blocked: ['warning', 'Your account is restricted', 'Syncing and sharing are paused. Kiroku still works on this device and you can export your data.'],
    flagged: ['flag', 'Your account has been flagged', 'Your account has been flagged for review.'],
    cleared: ['check_circle', 'Your account is in good standing', 'The restriction on your account has been lifted.'] }[n.status] || ['info', 'Account notice', ''];
  return `<section class="card slim${n.status == 'blocked' ? ' warn' : ''}" role="status"><span class="tile">${ic(M[0])}</span><span class="row-t"><b>${M[1]}</b><small>${esc(n.notice || M[2])}</small></span>${n.status == 'blocked' ? '' : '<button type="button" class="btn sm g" data-a="nclose">Dismiss</button>'}</section>`;
}
function wbanner() {
  const d = S.watch.filter(w => !w.done && w.due && new Date(w.due).getTime() <= Date.now());
  return d.length ? `<a class="card slim warn" href="#/watch" data-nav="watch"><span class="tile amb">${ic('alarm')}</span><span class="row-t"><b>${pl(d.length, 'reminder')} due</b><small>${d.slice(0, 3).map(w => esc(w.sym)).join(', ')}${d.length > 3 ? ' +' + (d.length - 3) : ''}</small></span><span class="row-v link">Open</span>${ic('chevron_right', 'row-ch')}</a>` : '';
}
function nudgeRow() {
  if (Cloud.nudge()) return `<div class="card slim"><span class="tile">${ic('cloud_sync')}</span><span class="row-t"><b>Keep your journal safe</b><small>Sign in with Google to back it up and open it on any device.</small></span><button type="button" class="btn sm" data-cl="acct">Sign in</button><button type="button" class="ib sm" data-cl="later" aria-label="Not now">${ic('close')}</button></div>`;
  if (Cloud.mode() != 'in' && S.trades.length && (!S.lastBk || Date.now() - S.lastBk > 12096e5)) return `<div class="card slim"><span class="tile amb">${ic('backup')}</span><span class="row-t"><b>Back up your journal</b><small>${S.lastBk ? 'Your last backup was over two weeks ago.' : 'You haven’t made a backup yet.'} It lives only in this browser.</small></span><button type="button" class="btn sm g" data-a="dlbk">Back up</button></div>`;
  return '';
}
VIEWS.today = function () {
  const td = ymd(new Date()), ts = S.trades.filter(t => t.date == td).sort((a, b) => a.ts - b.ts), n = ts.length, L = S.limit, h = new Date().getHours(), st = streaks(), sc = n ? dScore(ts) : null, full = n >= L, any = S.trades.length > 0;
  const first = !REV.today, C = 326.73, off = C * (1 - (sc || 0) / 100), good = sc != null && sc >= S.thr;
  const dots = Array.from({ length: Math.min(L, 12) }, (_, i) => `<span class="dot${i < n ? ' f' : ''}"></span>`).join('');
  const greet = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const head = `<header class="vh"><div class="vh-row"><div><p class="eyebrow">${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p><h1>${greet}${myName() ? ', ' + esc(myName()) : ''}</h1></div><div class="vh-act">${acctBtn()}</div></div></header>` + noticeCard();
  if (!any && !S.miss.length && !S.watch.length) return head + wbanner() + `<section class="card">${emptyState('edit_note', 'Log your first trade', 'Tick your rules before each entry. Kiroku scores the rules you follow and tracks your streak.', `<button type="button" class="btn" data-a="add">Log first trade</button>`)}</section>` + nudgeRow();
  const wk = S.trades.filter(t => t.ts >= Date.now() - 6048e5), ww = wk.filter(t => t.result == 'win').length, wr = sum(wk.map(t => t.r || 0)), miss = {};
  wk.forEach(t => t.rules.forEach(r => { if (!r.ok) miss[r.t] = (miss[r.t] || 0) + 1 }));
  const top = Object.entries(miss).sort((a, b) => b[1] - a[1])[0], bd = byDay(S.trades);
  const hero = `<section class="card hero" aria-label="Today"><div class="ring${first ? ' anim' : ''}"><svg viewBox="0 0 120 120" role="img" aria-label="${sc == null ? 'No rules-followed score yet' : 'Rules followed ' + Math.round(sc) + ' percent'}"><circle class="ring-t" cx="60" cy="60" r="52"/><circle class="ring-p ${good ? 'good' : ''}" cx="60" cy="60" r="52" style="--c:${C};--o:${off}"/></svg><div class="ring-n">${sc == null ? '<b>—</b>' : `<b data-count="${Math.round(sc)}" data-fmt="pct">${Math.round(sc)}%</b>`}<small>Rules followed</small></div></div>
   <div class="hero-b"><h2>${sc == null ? 'No trades yet today' : lab(sc)}</h2><div class="dots" role="img" aria-label="${n} of ${L} trades today">${dots}</div><p class="mute">${n} of ${L} trades today</p>
   ${full ? `<p class="lim">${ic('warning', 'fill')}<span>Daily limit reached. Your job is done for today.</span></p>` : ''}${n ? '' : '<button type="button" class="btn sm" data-a="add">Log a trade</button>'}</div></section>`;
  const strip = weekDays().map(d => {
    const k = ymd(d), t = bd[k], lbl = d.toLocaleDateString(undefined, { weekday: 'short' }), fut = k > td;
    const st2 = t ? (dScore(t) >= S.thr ? 'ok' : 'low') : '', nm = d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
    return `<li>${t ? `<button type="button" class="wd ${st2}" data-a="day" data-v="${k}" aria-label="${nm}, ${t.length} ${t.length == 1 ? 'trade' : 'trades'}, rules followed ${Math.round(dScore(t))} percent">${ic(st2 == 'ok' ? 'check' : 'remove')}</button>` : `<span class="wd${fut ? ' fut' : ''}" aria-label="${nm}, ${fut ? 'upcoming' : 'no trades'}"></span>`}<small${k == td ? ' class="now"' : ''}>${lbl.slice(0, 3)}</small></li>`;
  }).join('');
  const grp = `<section class="grp metrics" aria-label="Streak and last 7 days">
   <div class="row"><span class="row-ic amb">${ic('local_fire_department', 'fill')}</span><span class="row-t"><b>Rules streak</b><small>Best ${st.best} ${st.best == 1 ? 'day' : 'days'}</small></span><span class="row-v big" ${st.cur ? `data-count="${st.cur}" data-fmt="days"` : ''}>${st.cur} ${st.cur == 1 ? 'day' : 'days'}</span></div>
   <div class="row"><span class="row-ic">${ic('date_range')}</span><span class="row-t"><b>Last 7 days</b><small>${wk.length ? `${pl(wk.length, 'trade')} · ${Math.round(ww / wk.length * 100)}% wins · ${Math.round(dScore(wk))}% rules` : 'No trades yet'}</small></span><span class="row-v big ${tone(wr)}">${wk.length ? fR(wr) : '—'}</span></div>
   ${top ? `<div class="row"><span class="row-ic">${ic('rule')}</span><span class="row-t"><b>Most skipped rule</b><small>${esc(top[0])}</small></span><span class="row-v">${top[1]}×</span></div>` : ''}
   <div class="row wk"><ul class="weekstrip" aria-label="This week">${strip}</ul></div></section>`;
  const list = n ? `<div class="grp">${ts.map(t => trow(t)).join('')}</div>` : '<p class="muted-note">Nothing logged yet today.</p>';
  return head + wbanner() + `<div class="today-grid"><div class="today-top">${hero}${grp}</div><div class="today-side">` + nudgeRow() + `<h2 class="sec">Today’s trades</h2>${list}</div></div>`;
};
POST.today = function (m) { const v = $('.view', m); if (reveal('today', v)) v.classList.add('rev') };

/* ---------- Journal ---------- */
const jActive = () => (U.j.a ? 1 : 0) + (U.j.s ? 1 : 0) + (U.j.day ? 1 : 0);
function jFiltered() {
  const q = U.j.q.trim().toLowerCase();
  return S.trades.filter(t => (!U.j.a || t.acc == U.j.a) && (!U.j.s || t.st == U.j.s) && (!U.j.r || t.result == U.j.r) && (!U.j.day || t.date == U.j.day) && (!q || (t.instr + ' ' + t.sname + ' ' + t.notes).toLowerCase().includes(q))).sort((a, b) => b.ts - a.ts);
}
function jlistHtml() {
  const all = jFiltered(), lim = U.j.lim || 120, ts = all.slice(0, lim);
  if (!ts.length) return `<p class="muted-note">${S.trades.length ? 'No trades match. Try clearing a filter.' : ''}</p>`;
  const g = []; ts.forEach(t => { const l = g[g.length - 1]; if (l && l.d == t.date) l.t.push(t); else g.push({ d: t.date, t: [t] }) });
  return g.map(x => { const r = sum(x.t.map(t => t.r || 0)); return `<section class="dgrp"><h3 class="day-h"><span>${fmtDay(x.d)}</span><span class="${tone(r)}">${fR(r)} · ${pl(x.t.length, 'trade')}</span></h3><div class="grp">${x.t.map(t => trow(t, true)).join('')}</div></section>` }).join('') + (all.length > lim ? `<button type="button" class="btn g wide" data-a="jmore">Show ${Math.min(120, all.length - lim)} more of ${all.length - lim} older</button>` : '');
}
function jfilters() {
  const f = [];
  if (U.j.day) f.push(['day', fmtDay(U.j.day)]); if (U.j.a) f.push(['a', acc(U.j.a).name]); if (U.j.s) f.push(['s', (strat(U.j.s) || {}).name || 'Strategy']);
  return f.length ? f.map(([k, l]) => `<button type="button" class="chip on x" data-a="jclr" data-v="${k}" aria-label="Remove filter ${esc(l)}">${esc(l)}${ic('close')}</button>`).join('') + (f.length > 1 ? '<button type="button" class="chip lnk" data-a="jclr" data-v="all">Clear all</button>' : '') : '';
}
const RESF = [['', 'All'], ['win', 'Wins'], ['loss', 'Losses'], ['be', 'Breakeven']];
function takenHtml() {
  if (!S.trades.length) return emptyState('menu_book', 'No trades yet', 'Your trading history starts here. Log a trade and it shows up in this list.', `<button type="button" class="btn" data-a="add">Log first trade</button>`);
  const multi = S.accs.length > 1 || S.strats.length > 1, n = jActive();
  return `<div class="sbar"><label class="search">${ic('search')}<input id="jq" type="search" aria-label="Search trades" placeholder="Search trades" value="${esc(U.j.q)}" enterkeyhint="search" autocomplete="off"></label>${multi || U.j.day ? `<button type="button" class="ib tint" data-a="jfilter" aria-label="Filters${n ? ', ' + n + ' active' : ''}">${ic('tune')}${n ? `<i class="badge">${n}</i>` : ''}</button>` : ''}</div>
  <div class="chips scroll" role="group" aria-label="Result">${RESF.map(([v, l]) => `<button type="button" class="chip${U.j.r == v ? ' on' : ''}" aria-pressed="${U.j.r == v}" data-a="jres" data-v="${v}">${l}</button>`).join('')}</div>
  <div class="chips" id="jf">${jfilters()}</div><div id="jl">${jlistHtml()}</div>`;
}
function mcard(m) {
  const [t, c] = mTag(m), im = img(m.id, 'm');
  return `<button type="button" class="mcard" data-a="mopen" data-id="${m.id}">${im ? `<img src="${im}" alt="Chart for ${esc(m.instr)}" loading="lazy">` : ''}<span class="mc-pad"><span class="row sp-b"><span><b class="mc-t">${esc(m.instr || 'Untitled')}</b> <span class="mute">${m.dir == 'short' ? 'Short' : 'Long'}</span><br><span class="tag ${c}">${t}</span></span><b class="mc-r ${c}">${mShow(m)}</b></span>${(m.why || []).length ? `<span class="chips pad0 mt">${m.why.map(w => `<span class="chip static">${esc(w)}</span>`).join('')}</span>` : ''}<span class="mc-m"><span>${fmtDay(m.date)}</span><span>${S.strats.length > 1 ? esc(m.sname || '') : ''}</span></span></span></button>`;
}
function missedHtml() {
  const L = S.miss.slice().sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts), q = U.mf ? L.filter(m => m.res == U.mf) : L;
  if (!L.length) return emptyState('visibility_off', 'No missed trades yet', 'Log setups you saw but didn’t take. Reviewing them shows where hesitation costs you.', `<button type="button" class="btn" data-a="addmiss">Log a missed trade</button>`);
  const left = sum(L.filter(m => m.res == 'win').map(mR)), av = -sum(L.filter(m => m.res == 'loss').map(mR)), cnt = {};
  L.forEach(m => (m.why || []).forEach(w => cnt[w] = (cnt[w] || 0) + 1)); const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
  return `<div class="stats3"><div class="stat"><b>${L.length}</b><span>Missed</span></div><div class="stat"><b class="win">${fR(left)}</b><span>Left on the table</span></div><div class="stat"><b>${fR(av)}</b><span>Losses avoided</span></div></div>
  ${top ? `<div class="grp"><div class="row"><span class="row-ic">${ic('psychology')}</span><span class="row-t"><b>Most common reason</b><small>${esc(top[0])} · ${top[1]} of ${L.length}</small></span></div></div>` : ''}
  <div class="chips scroll" role="group" aria-label="Outcome">${[['', 'All'], ['win', 'Won'], ['loss', 'Lost'], ['unk', 'Unsure']].map(([v, l]) => `<button type="button" class="chip${U.mf == v ? ' on' : ''}" aria-pressed="${U.mf == v}" data-a="mf" data-v="${v}">${l}</button>`).join('')}</div>
  <div class="mgrid">${q.length ? q.map(mcard).join('') : '<p class="muted-note">Nothing matches this filter.</p>'}</div>${q.length ? '<p class="end">That’s all so far</p>' : ''}`;
}
const JSUB = { taken: 'Your complete trading history.', miss: 'Setups you saw but didn’t take.', watch: 'Setups you’re waiting on.' };
const jBody = () => U.jt == 'miss' ? missedHtml() : U.jt == 'watch' ? watchBody() : takenHtml();
VIEWS.journal = function () {
  const wn = S.watch.filter(w => !w.done).length;
  return vhead('Journal', { sub: JSUB[U.jt] || JSUB.taken }) + seg('Journal section', [['taken', 'Taken'], ['miss', 'Missed' + (S.miss.length ? ' · ' + S.miss.length : '')], ['watch', 'Watching' + (wn ? ' · ' + wn : '')]], U.jt, 'jt', 'wide fl-seg') + `<div id="jx" class="fade-in">${jBody()}</div>`;
};
function jRefresh(fadeIn) { const x = $('#jx'); if (!x) return; x.innerHTML = jBody(); if (fadeIn && !RM.matches) { x.classList.remove('fade-in'); void x.offsetWidth; x.classList.add('fade-in') } const s = $('.vh .sub'); if (s) s.textContent = JSUB[U.jt] || JSUB.taken }
function jListOnly() { const l = $('#jl'); if (l) { l.innerHTML = jlistHtml(); l.classList.remove('fade-in'); void l.offsetWidth; if (!RM.matches) l.classList.add('fade-in') } const f = $('#jf'); if (f) f.innerHTML = jfilters(); const b = $('[data-a="jfilter"]'); if (b) { const n = jActive(); b.setAttribute('aria-label', 'Filters' + (n ? ', ' + n + ' active' : '')); const i = $('.badge', b); if (n) { if (i) i.textContent = n; else b.insertAdjacentHTML('beforeend', `<i class="badge">${n}</i>`) } else if (i) i.remove() } }
function filterHtml(w) {
  const cur = U[w], opts = (k, arr, all) => `<div class="grp" role="radiogroup" aria-label="${all}">${[['', all], ...arr.map(a => [a.id, a.name])].map(([v, l]) => `<button type="button" role="radio" aria-checked="${cur[k] == v}" class="row link" data-a="${w == 'j' ? 'jset' : 'aset'}" data-k="${k}" data-v="${v}"><span class="row-l">${esc(l)}</span>${cur[k] == v ? ic('check', 'row-ch on') : ''}</button>`).join('')}</div>`;
  const act = w == 'j' ? jActive() : (U.af.a ? 1 : 0) + (U.af.s ? 1 : 0);
  return sheetBar('Filters', '<button type="button" class="btn sm" data-a="x">Done</button>') + `<div class="sh-scroll"><div class="sh-in">${S.accs.length > 1 ? `<h3 class="cap">Account</h3>${opts('a', S.accs, 'All accounts')}` : ''}${S.strats.length > 1 ? `<h3 class="cap">Strategy</h3>${opts('s', S.strats, 'All strategies')}` : ''}${act ? `<button type="button" class="btn g wide" data-a="${w == 'j' ? 'jclr' : 'aclr'}" data-v="all">Clear all filters</button>` : ''}</div></div>`;
}
function filterSheet(w) { sheet({ cls: 'action', label: 'Filter', html: filterHtml(w) }) }

/* ---------- Watchlist ---------- */
function witem(w, due) {
  const t = w.due ? new Date(w.due).getTime() : 0, od = !w.done && t && t <= Date.now(), pic = w.img && img(w.id, 'w');
  const dir = w.dir ? `<span class="wc-dir">${ic(w.dir == 'short' ? 'arrow_downward' : 'arrow_upward')}<span class="vis-h">${w.dir == 'short' ? 'Short' : 'Long'}</span></span>` : '';
  return `<li class="wi wc${od ? ' due' : ''}${w.done ? ' done' : ''}${pic ? ' has-pic' : ''}" data-id="${w.id}">
   ${pic ? `<button type="button" class="wc-pic" data-zoom aria-label="View ${esc(w.sym)} picture"><img src="${pic}" alt="${esc(w.sym)} setup chart"></button>` : ''}
   <div class="wc-top"><button type="button" class="wc-main" data-a="wedit" data-id="${w.id}"><b class="wc-sym">${dir}${esc(w.sym)}</b>${w.due ? `<span class="wi-d ${od ? 'loss' : ''}">${ic('schedule')}<span class="wi-dt">${od ? 'Due ' : ''}${esc(fmtWhen(w.due))}</span></span>` : ''}${w.note ? `<span class="wi-n">${esc(w.note)}</span>` : ''}</button>
    <button type="button" class="ib sm wc-more" data-a="wmenu" data-id="${w.id}" aria-label="More actions for ${esc(w.sym)}">${ic('more_horiz')}</button></div>
   <div class="wc-bot"><button type="button" class="ck${w.done ? ' on' : ''}" role="checkbox" aria-checked="${!!w.done}" data-a="wdone" data-id="${w.id}" aria-label="${esc(w.sym)} done"><i class="cb">${ic('check')}</i></button>${w.done ? '' : `<button type="button" class="btn sm wc-log" data-a="wtrade" data-id="${w.id}" aria-label="Log a trade for ${esc(w.sym)}">Log</button>`}</div></li>`;
}
function watchBody() {
  const now = Date.now(), tm = w => w.due ? new Date(w.due).getTime() : 9e15;
  const open = S.watch.filter(w => !w.done).sort((a, b) => tm(a) - tm(b) || b.ts - a.ts), done = S.watch.filter(w => w.done).sort((a, b) => b.ts - a.ts);
  const due = open.filter(w => w.due && tm(w) <= now), wait = open.filter(w => !(w.due && tm(w) <= now));
  const sec = (t, arr, cls) => arr.length ? `<h2 class="sec ${cls || ''}">${t}</h2><ul class="wgrid">${arr.map(w => witem(w)).join('')}</ul>` : '';
  const notif = 'Notification' in window && Notification.permission != 'granted' && Notification.permission != 'denied';
  return `<button type="button" class="newrow" data-a="addwatch"><span class="tile">${ic('add')}</span><span>New watch item</span></button>`
    + (S.watch.length ? sec('Due now', due, 'loss') + sec('Watching', wait) + (done.length ? `<details class="done-d" ${U.wopen ? 'open' : ''}><summary class="sec-sum"><span>Completed · ${done.length}</span>${ic('keyboard_arrow_down')}</summary><ul class="wlist grp">${done.map(w => witem(w)).join('')}</ul></details>` : '')
      : emptyState('visibility', 'Nothing on your watchlist', 'Add a setup you’re waiting on and a time to check back. It shows up on Today when it’s due.', '')) + `<div class="grp mt2"><div class="row"><span class="row-ic">${ic('notifications')}</span><span class="row-t"><b>Device reminders</b><small>Notifications only fire while Kiroku is open.</small></span>${notif ? '<button type="button" class="btn sm g" data-a="wnotif">Enable</button>' : ''}</div></div>`;
}
VIEWS.watch = function () { return vhead('Watchlist', { sub: 'Setups you’re waiting on.' }) + watchBody() };
function wmenu(id) {
  const w = S.watch.find(x => x.id == id); if (!w) return; const od = !w.done && w.due && new Date(w.due).getTime() <= Date.now();
  const r = (a, i, t, c) => `<button type="button" class="row link ${c || ''}" data-a="${a}" data-id="${id}"><span class="row-ic ${c || ''}">${ic(i)}</span><span class="row-l">${t}</span></button>`;
  sheet({ cls: 'action', label: 'Watch item actions', html: sheetBar(w.sym, '') + `<div class="sh-scroll"><div class="sh-in"><div class="grp">${r('wedit', 'edit', 'Edit')}${w.done ? r('wdone', 'undo', 'Reopen') : r('wmiss', 'visibility_off', 'Missed it')}${od ? r('wsnz', 'snooze', 'Snooze…') : ''}</div><div class="grp">${r('wdel', 'delete', 'Delete', 'loss')}</div></div></div>` });
}
/* Snooze: the same quick times as the reminder picker, each with the time it resolves to. */
function snoozeSheet(id) {
  const w = S.watch.find(x => x.id == id); if (!w) return;
  const opts = ['h1', 'h2', 'h4', 'h8', 'eve', 'morn', 'd3', 'w1'];
  const row = v => `<button type="button" class="row link" data-a="wsnz" data-id="${id}" data-v="${v}"><span class="row-t"><b>${QLABEL[v]}</b><small>${esc(fmtWhen(quickDue(v)))}</small></span>${ic('chevron_right', 'row-ch')}</button>`;
  sheet({ cls: 'action', label: 'Snooze', html: sheetBar('Snooze ' + w.sym, '') + `<div class="sh-scroll"><div class="sh-in"><div class="grp">${opts.map(row).join('')}</div><button type="button" class="row link" data-a="wedit" data-id="${id}"><span class="row-ic">${ic('schedule')}</span><span class="row-l">Pick a different time…</span></button></div></div>` });
}
function wcheck() {   // a reminder that came due while the app was closed was already pushed, so it only marks itself fired
  const now = Date.now(); let n = 0;
  S.watch.forEach(w => { if (!w.done && w.due && !w.fired && new Date(w.due).getTime() <= now) { w.fired = 1; n++; if (!(S.push && new Date(w.due).getTime() < now - 12e4)) alertUser('Watchlist: ' + w.sym, w.note || 'Time to check in', 'w-' + w.id); } });
  if (n) { save(); toast('Watchlist reminder due'); if ((ROUTE.v == 'today' || (ROUTE.v == 'journal' && U.jt == 'watch')) && !SH.length) render({ anim: 'none' }) }
}

/* ---------- swipe rows (touch): reveal Edit / Delete ---------- */
(function () {
  let row = null, x0 = 0, y0 = 0, base = 0, lock = '', cur = 0, open = null; const W = 144;
  const close = r => { if (!r) return; r.classList.remove('open'); $('.swipe-f', r).style.transform = ''; $$('.sa', r).forEach(b => b.tabIndex = -1); if (open === r) open = null };
  document.addEventListener('pointerdown', e => {
    const r = e.target.closest('.swipe');
    if (open && open !== r) close(open);
    if (!r || e.pointerType == 'mouse' || e.target.closest('.swipe-a')) return;
    row = r; x0 = e.clientX; y0 = e.clientY; lock = ''; cur = 0; base = r.classList.contains('open') ? -W : 0; $('.swipe-f', r).style.transition = 'none'; r.classList.add('moving');
  });
  document.addEventListener('pointermove', e => {
    if (!row) return; const dx = e.clientX - x0, dy = e.clientY - y0;
    if (!lock) { if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.4) lock = 'x'; else if (Math.abs(dy) > 8) { lock = 'y'; end(true) } }
    if (lock == 'x') { cur = Math.max(-W - 24, Math.min(0, base + dx)); $('.swipe-f', row).style.transform = `translateX(${cur}px)` }
  });
  function end(abort) {
    if (!row) return; const r = row, f = $('.swipe-f', r); row = null; f.style.transition = ''; setTimeout(() => r.classList.remove('moving'), 260);
    if (abort || lock != 'x') { f.style.transform = r.classList.contains('open') ? `translateX(${-W}px)` : ''; return }
    window.__swiped = Date.now();
    if (cur < -W / 2) { r.classList.add('open'); f.style.transform = `translateX(${-W}px)`; $$('.sa', r).forEach(b => b.tabIndex = 0); open = r } else close(r);
  }
  document.addEventListener('pointerup', () => end()); document.addEventListener('pointercancel', () => end(true));
  document.addEventListener('click', e => { if (window.__swiped && Date.now() - window.__swiped < 350) { e.stopPropagation(); e.preventDefault() } }, true);
})();
