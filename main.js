'use strict';
/* Kiroku main: one delegated click handler per kind of control, form wiring, sync glue, start-up. */
/* ---------- alerts: a chime, a vibration pattern, and a system notification when the app is in the background ---------- */
let AC = null;
const audioCtx = () => { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state == 'suspended') AC.resume(); return AC } catch (e) { return null } };
['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, () => audioCtx(), { once: true, passive: true }));   // browsers only allow sound after a first tap
function chime() {
  const c = audioCtx(); if (!c) return; const t = c.currentTime;
  [[880, 0], [1318.5, .15], [1760, .3]].forEach(([f, d]) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.22, t + d + .015); g.gain.exponentialRampToValueAtTime(.0001, t + d + .55); o.connect(g); g.connect(c.destination); o.start(t + d); o.stop(t + d + .6) });
}
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p) } catch (e) { } };
const VIB = [200, 100, 200, 100, 320];
async function sysNotify(title, body, tag) {
  try {
    if (window.kirokuDesktop) { window.kirokuDesktop.notify(title, body, !!S.snd); return true }   // Windows app: a native pop-up
    if (!('Notification' in window) || Notification.permission != 'granted') return false;
    const o = { body, tag: tag || 'kiroku', renotify: false, icon: 'icon-192.png', badge: 'icon-192.png', vibrate: S.vib ? VIB : [], silent: !S.snd && !S.vib, data: { url: './#/watch' } };
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (reg && reg.showNotification) await reg.showNotification(title, o); else new Notification(title, o);
    return true;
  } catch (e) { return false }
}
function alertUser(title, body, tag) {
  const desk = !!window.kirokuDesktop;   // the Windows app shows a pop-up whether or not the window is in front, and plays its own sound
  if (S.snd && !desk) chime(); if (S.vib) buzz(VIB);
  if (document.hidden || desk) sysNotify(title, body, tag || 'kiroku-watch');
}
const tapBuzz = () => { if (S.vib) buzz(18) };   // a light tick when something is saved

/* ---------- versions: a one-time "what's new" and an update banner for people already running the app ---------- */
const APP_VER = '2026.10.46';
const WHATS_NEW = [
  ['mail', 'Sign in with email', 'Type your email, then the 6-digit code we send you. No password, and it opens the same account as Google.'],
  ['monitoring', 'A simpler Analytics overview', 'Four key numbers and your best and worst day come first. The full list of stats is one tap away under All stats.'],
  ['schedule', 'Quicker reminder times', 'Pick 1 to 8 hours, 2 to 5 days, or 1 to 4 weeks in one tap, and see the exact time it sets. Snooze now offers the same choices.'],
  ['calculate', 'Flip starts in Realistic mode', 'New Flip setups now start each round from what your trades actually earned. The original script is still one tap away.'],
  ['shield', 'Sharing and privacy', 'Create a private link to your track record, see who has opened your journal, and choose whether support can help. Settings, Sharing and privacy.'],
  ['palette', 'Black dark mode and a Sand theme', 'Dark mode now sits on true black with green cards. The cream look is still here as the Sand theme in Settings, Appearance.'],
  ['palette', 'A new look', 'Kiroku now wears deep green with orange and sand accents, white text in dark mode, and the new Hanko stamp as its logo.'],
  ['visibility', 'Square watch cards', 'Each watch item is its own square card. Tap its picture to see it full screen, and tap again to zoom.'],
  ['add_photo_alternate', 'Pictures and direction on watch items', 'Add a screenshot of the setup and mark it Long or Short. When you log the trade or a miss, both come with it.'],
  ['waving_hand', 'A nickname and your own photo', 'Settings, Your profile lets you pick a nickname and a profile picture. Kiroku greets you by name on Today.'],
  ['add', 'A plus button you can move', 'On a phone or tablet, the add button now floats over the page. Drag it anywhere you like. The bottom bar is five even tabs.'],
  ['fingerprint', 'Unlock with your fingerprint', 'Settings, App lock keeps your journal private. Kiroku opens with your fingerprint, face or phone screen lock.'],
  ['calculate', 'Flip, rebuilt on your numbers', 'The simulator now runs the Trading Flip script as written, and starts from your own win rate, reward and trades a day.'],
  ['monitoring', 'Best pair to trade', 'Analytics has a new Pairs tab. It ranks your instruments by average R, flags the ones to cut, and sends the best to Flip.'],
  ['notifications_active', 'Alerts with sound and vibration', 'Watchlist reminders now chime and vibrate, and show as a phone notification when the app is in the background. Turn them on or off in Settings, Alerts.'],
  ['visibility', 'Tidier navigation', 'Watching now lives inside Journal, so the bar at the bottom has five clear tabs. "Discipline" is now called "Rules followed" everywhere.'],
  ['keyboard', 'Built for big screens', 'On a laptop or monitor, Today, Analytics and Pairs open into side-by-side panes. Text stays the same size. Press ? for keyboard shortcuts.'],
  ['calculate', 'A simpler Flip', 'The simulator and risk tabs now lead with the one answer that matters and fold the rest away. Risk shows what your trades actually earn.'],
  ['notifications_active', 'Reminders when the app is closed', 'Turn on closed-app reminders in Settings, Alerts, and a due watchlist item reaches your phone with a chime and buzz even when Kiroku is not open.'],
  ['install_mobile', 'Get the app', 'Settings, Install app: download the Android APK, or install from your browser.']
];
function whatsNew() {
  sheet({ cls: 'form', label: 'What’s new', html: sheetBar('What’s new', '<button type="button" class="btn sm" data-a="x">Done</button>') + `<div class="sh-scroll"><div class="sh-in"><p class="foot">Kiroku updated to ${APP_VER}.</p><div class="grp">${WHATS_NEW.map(([i, t, d]) => `<div class="row"><span class="tile">${ic(i)}</span><span class="row-t"><b>${t}</b><small>${d}</small></span></div>`).join('')}</div></div></div>` });
}
let lastVerCheck = 0;
function checkUpdate() {
  if (Date.now() - lastVerCheck < 6e5) return; lastVerCheck = Date.now();
  fetch('version.json?' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(v => { if (v && v.version && v.version !== APP_VER && !$('#upd')) {
    const b = document.createElement('div'); b.id = 'upd'; b.className = 'card slim upd'; b.setAttribute('role', 'status');
    b.innerHTML = `<span class="tile">${ic('refresh')}</span><span class="row-t"><b>A new version of Kiroku is ready</b><small>${esc(v.summary || 'Reload to get the latest changes.')}</small></span><button type="button" class="btn sm" data-a="reloadapp">Reload</button>`; document.body.appendChild(b);
  } }).catch(() => { });
}
const A = {
  x() { closeTop() },
  profile() { profileSheet() },
  picrm() { S.pic = ''; save(); profileDraw(); toast('Photo removed') },
  cb(el) { const f = CB[el.dataset.cb]; delete CB[el.dataset.cb]; closeTop(f) },
  undo() { const t = $('#toast'), f = t._undo; hideToast(); f && f() },
  skip() { $('#main').focus() },
  addmenu() { addMenu() }, add() { closeAll(() => openAdd()) }, addmiss() { closeAll(() => openMiss()) }, addwatch() { closeAll(() => openWatch()) },
  open(el) { detail(el.dataset.id) }, edit(el) { closeAll(() => editTrade(el.dataset.id)) }, del(el) { delTrade(el.dataset.id) },
  mopen(el) { mdetail(el.dataset.id) }, medit(el) { closeAll(() => openMiss(el.dataset.id)) }, mdel(el) { delMiss(el.dataset.id) },
  /* journal */
  jt(el) { U.jt = el.dataset.v; setSeg(el.closest('.seg'), U.jt); jRefresh(true) },
  jres(el) { U.j.r = el.dataset.v; $$('[data-a="jres"]').forEach(b => { const on = b.dataset.v == U.j.r; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on) }); jListOnly() },
  mf(el) { U.mf = el.dataset.v; jRefresh(false) },
  jfilter() { filterSheet('j') }, afilter() { filterSheet('af') },
  jset(el) { U.j[el.dataset.k] = el.dataset.v; setSheet(SH[SH.length - 1].el, filterHtml('j')); jListOnly() },
  aset(el) { U.af[el.dataset.k] = el.dataset.v; setSheet(SH[SH.length - 1].el, filterHtml('af')); anRefresh(false) },
  jclr(el) { const v = el.dataset.v; if (v == 'all') { U.j.a = ''; U.j.s = ''; U.j.day = '' } else U.j[v] = ''; const t = SH.length && SH[SH.length - 1].el; if (t && $('.sh-bar h2', t) && $('.sh-bar h2', t).textContent == 'Filters') setSheet(t, filterHtml('j')); jListOnly() },
  aclr() { U.af.a = ''; U.af.s = ''; setSheet(SH[SH.length - 1].el, filterHtml('af')); anRefresh(false) },
  day(el) { U.j.day = el.dataset.v; U.jt = 'taken'; U.j.r = ''; U.j.q = ''; nav('/journal') },
  /* analytics */
  rg(el) { U.rg = el.dataset.v; const s = $('.seg[aria-label="Range"]'); s && setSeg(s, U.rg); anRefresh(true) },
  rshift(el) { shiftRange(+el.dataset.v); anRefresh(true) },
  sttab(el) { U.st = el.dataset.v; setSeg(el.closest('.seg'), U.st); anTabRefresh() },
  eq(el) { U.eq = el.dataset.v; setSeg(el.closest('.seg'), U.eq); drawEq(false) },
  hm(el) { U.hm = el.dataset.v; setSeg(el.closest('.seg'), U.hm); const c = $('#cal'); if (c) { const k = $('#c_eq') ? 1 : 0; const t = document.createElement('div'); t.innerHTML = calHtml(byDay(sTrades())); c.replaceWith(t.firstElementChild) } },
  share() { shareSheet() }, rep() { rep() }, prt() { try { print() } catch (e) { toast('Printing is blocked here. Open Kiroku in its own tab.') } }, csv() { closeAll(csv) },
  /* trade form */
  save() { saveTrade() }, msave() { saveMiss() }, wsave() { saveWatch() },
  res(el) { D.res = el.dataset.v; D._dirty = 1; setSeg(el.closest('.seg'), D.res); $('#e_res').textContent = '' },
  side(el) { D.side = D.side == el.dataset.v ? '' : el.dataset.v; D._dirty = 1; setSeg(el.closest('.seg'), D.side) },
  chk(el) {
    const id = el.dataset.v, from = aScore(); D.chk[id] = !D.chk[id]; D._dirty = 1; el.classList.toggle('on', D.chk[id]); el.setAttribute('aria-checked', D.chk[id]);
    const s = $('#sc'), to = aScore(); s.dataset.v = Math.round(to); if (RM.matches) s.textContent = Math.round(to) + '%'; else countTo(s, to, FMT.pct, 160, from);
  },
  emo(el) { const e = EMO[+el.dataset.v]; D.emo = D.emo.includes(e) ? D.emo.filter(z => z != e) : [...D.emo, e]; D._dirty = 1; el.classList.toggle('on'); el.setAttribute('aria-pressed', el.classList.contains('on')) },
  rinstr(el) { D.instr = el.dataset.v; D._dirty = 1; $('#f_i').value = D.instr; $('#f_save').disabled = false },
  rmimg(el) { D[el.dataset.k] = null; D._dirty = 1; D._more = 1; drawAdd() },
  mdir(el) { X.dir = el.dataset.v; X._dirty = 1; setSeg(el.closest('.seg'), X.dir) },
  mres(el) { X.res = el.dataset.v; X._dirty = 1; setSeg(el.closest('.seg'), X.res); $('#m_r').placeholder = X.res == 'loss' ? '-1' : 'e.g. 4' },
  mwhy(el) { const w = WHY[+el.dataset.v]; X.why = X.why.includes(w) ? X.why.filter(z => z != w) : [...X.why, w]; X._dirty = 1; el.classList.toggle('on'); el.setAttribute('aria-pressed', el.classList.contains('on')) },
  mrmimg() { X.img = null; X._dirty = 1; drawMiss() },
  wdir(el) { WD.dir = el.dataset.v; WD._dirty = 1; setSeg(el.closest('.seg'), WD.dir) },
  wrmimg() { WD.img = null; WD._dirty = 1; drawWatch() },
  wq(el) { WD.q = el.dataset.v; WD._dirty = 1; WD._qo = false; if (WD.q != 'custom') WD.due = quickDue(WD.q); drawWatch(); if (WD.q == 'custom') { const i = $('#w_d'); i && i.focus() } },
  /* watchlist */
  wdone(el) {
    const w = S.watch.find(x => x.id == el.dataset.id); if (!w) return; w.done = w.done ? 0 : 1; save();
    const li = el.closest('.wi'); if (li) { el.classList.toggle('on', !!w.done); el.setAttribute('aria-checked', !!w.done); li.classList.add('leaving') }
    SH.length ? closeAll(() => render({ anim: 'none' })) : setTimeout(() => render({ anim: 'none' }), RM.matches ? 0 : 230);
  },
  wedit(el) { closeAll(() => openWatch(el.dataset.id)) }, wmenu(el) { wmenu(el.dataset.id) },
  wtrade(el) { const w = S.watch.find(x => x.id == el.dataset.id); w && openAdd(0, w.sym, w.id) },
  wmiss(el) { const w = S.watch.find(x => x.id == el.dataset.id); w && closeAll(() => openMiss(0, w.sym, w.id)) },
  wsnz(el) {
    const id = el.dataset.id, q = el.dataset.v, w = S.watch.find(x => x.id == id); if (!w) return;
    if (!q) { closeAll(() => snoozeSheet(id)); return }
    w.due = quickDue(q); w.fired = 0; save();
    closeAll(() => { render({ anim: 'none' }); toast('Snoozed until ' + fmtWhen(w.due)); wcheck() });
  },
  wdel(el) {
    const id = el.dataset.id, i = S.watch.findIndex(x => x.id == id); if (i < 0) return; const w = S.watch[i];
    const wimg = img(id, 'w'); closeAll(() => { S.watch.splice(i, 1); lsDel('tht_img_' + id + 'w'); save(); render({ anim: 'none' }); toast('Removed from watchlist', { undo() { S.watch.splice(Math.min(i, S.watch.length), 0, w); if (wimg) lsSet('tht_img_' + id + 'w', wimg); save(); render({ anim: 'none' }) } }) });
  },
  wnotif() { try { Notification.requestPermission().then(p => { toast(p == 'granted' ? 'Device reminders on' : 'Notifications not allowed'); if (p == 'granted') sysNotify('Kiroku', 'Device reminders are on.', 'kiroku-test'); render({ anim: 'none' }) }) } catch (e) { toast('Notifications are unavailable here') } },
  /* settings */
  step(el) { doStep(el.dataset.k, +el.dataset.d) },
  rw(el) { const [s, r] = el.dataset.v.split(':'), x = strat(s).rules.find(q => q.id == r); x.w = Math.max(.1, Math.round(((x.w || 1) + +el.dataset.d) * 10) / 10); save(); $('#o_rw').textContent = x.w },
  rtog(el) { const [s, r] = el.dataset.v.split(':'), x = strat(s).rules.find(q => q.id == r); x.on = x.on ? 0 : 1; save(); el.classList.toggle('on', !!x.on); el.setAttribute('aria-checked', !!x.on); el.closest('.rule').classList.toggle('off', !x.on) },
  rtog2(el) { const [s, r] = el.dataset.v.split(':'), x = strat(s).rules.find(q => q.id == r); x.on = x.on ? 0 : 1; save(); el.classList.toggle('on', !!x.on); el.setAttribute('aria-checked', !!x.on) },
  redit(el) { const [s, r] = el.dataset.v.split(':'); ruleSheet(s, r) },
  radd(el) { const s = strat(el.dataset.v), r = { id: uid(), t: 'New rule', on: 1 }; s.rules.push(r); save(); render({ anim: 'none' }); ruleSheet(s.id, r.id); setTimeout(() => { const i = $('#r_n'); i && (i.focus(), i.select()) }, 380) },
  rdel(el) { const [s, r] = el.dataset.v.split(':'); delRule(s, r) },
  rmv(el) { const [s, r, d] = el.dataset.v.split(':'), st = strat(s), i = st.rules.findIndex(q => q.id == r), j = i + +d; if (j >= 0 && j < st.rules.length) { [st.rules[i], st.rules[j]] = [st.rules[j], st.rules[i]]; save(); setSheet(SH[SH.length - 1].el, ruleHtml(s, r)) } },
  stadd() { const s = { id: uid(), name: 'New strategy', rules: [{ id: uid(), t: 'New rule', on: 1 }] }; S.strats.push(s); save(); nav('/settings/strategy/' + s.id) },
  stdel(el) { delStrat(el.dataset.v) },
  acced(el) { accSheet(el.dataset.id) },
  accadd() { const a = { id: uid(), name: 'New account', bal: 10000, risk: 1 }; S.accs.push(a); save(); render({ anim: 'none' }); accSheet(a.id); setTimeout(() => { const i = $('.sh [data-c^="an:"]'); i && (i.focus(), i.select()) }, 380) },
  arch(el) { const a = acc(el.dataset.id); a.arch = !a.arch; save(); el.classList.toggle('on', !!a.arch); el.setAttribute('aria-checked', !!a.arch) },
  eqr(el) { S.eqRisk = S.eqRisk ? 0 : 1; save(); el.classList.toggle('on', !!S.eqRisk); el.setAttribute('aria-checked', !!S.eqRisk) },
  pvopt(el) { const k = el.dataset.v; PV.o[k] = PV.o[k] ? 0 : 1; el.classList.toggle('on', !!PV.o[k]); el.setAttribute('aria-checked', !!PV.o[k]) },
  pvdays(el) { PV.o.days = +el.dataset.v; setSeg(el.closest('.seg'), el.dataset.v) },
  pvexp(el) { PV.o.exp = +el.dataset.v; setSeg(el.closest('.seg'), el.dataset.v) },
  pvshare() { privacyPublish() }, pvstop() { privacyStop() }, pvsup(el) { privacySupport(el) },
  pvcopy() { try { navigator.clipboard.writeText(shareUrl(PV.share.token)).then(() => toast('Link copied')) } catch (x) { toast('Select the link and copy it') } },
  nclose() { const n = Cloud.notice && Cloud.notice(); try { if (n) localStorage.setItem('kiroku_notice_seen', String(n.at)) } catch (e) { } render({ anim: 'none' }) },
  async lockt(el) {
    if (el.dataset.busy) return; el.dataset.busy = 1;
    try {
      if (Lock.enabled()) { await Lock.disable(); toast('App lock is off') }
      else { await Lock.enable(); toast('App lock is on') }
    } catch (e) { toast(Lock.msg(e)) }
    delete el.dataset.busy; render({ anim: 'none' });
  },
  lockafter(el) { Lock.setAfter(+el.dataset.v); setSeg(el.closest('.seg'), el.dataset.v) },
  theme(el) { S.theme = el.dataset.v; applyTh(); save(); setSeg(el.closest('.seg'), S.theme) },
  dlbk() { dlbk() }, bktext() { bkTextSheet() }, restore() { restoreFrom($('#bk').value) },
  replay() { startOnboarding(true) },
  /* flip calculator */
  reloadapp() {
    const go = () => location.reload();
    Promise.all([navigator.serviceWorker ? navigator.serviceWorker.getRegistrations().then(rs => Promise.all(rs.map(r => r.unregister()))) : 0, window.caches ? caches.keys().then(ks => Promise.all(ks.filter(k => !k.includes('fonts')).map(k => caches.delete(k)))) : 0]).then(go, go);
  },
  snd(el) { S.snd = S.snd ? 0 : 1; save(); el.classList.toggle('on', !!S.snd); el.setAttribute('aria-checked', !!S.snd); if (S.snd) chime() },
  vib(el) { S.vib = S.vib ? 0 : 1; save(); el.classList.toggle('on', !!S.vib); el.setAttribute('aria-checked', !!S.vib); if (S.vib) buzz(VIB) },
  pushtoggle() { pushState() == 'on' ? pushDisable() : pushEnable() }, pushtest() { pushTest() },
  alerttest() { if (S.snd && !window.kirokuDesktop) chime(); if (S.vib) buzz(VIB); sysNotify('Kiroku test alert', 'This is how your reminders will sound and feel.', 'kiroku-test').then(ok => toast(ok ? 'Test alert sent' : (S.snd || S.vib ? 'Sound and vibration played. Turn on phone notifications to see it as a notification.' : 'Both are off in Settings'))) },
  rq(el) { const v = +el.dataset.v; D.res = v < 0 ? 'loss' : 'win'; D.r = Math.abs(v); D._dirty = 1; drawAdd() },
  caldy(el) { daySheet(el.dataset.v) },
  jmore() { U.j.lim = (U.j.lim || 120) + 120; jListOnly() },
  apkdl() { fetch('downloads/kiroku.apk', { method: 'HEAD' }).then(r => { if (!r.ok) throw 0; const a = document.createElement('a'); a.href = 'downloads/kiroku.apk'; a.download = 'kiroku.apk'; document.body.appendChild(a); a.click(); a.remove(); toast('Downloading kiroku.apk') }).catch(() => toast('The APK is not published yet. Use Install from the browser.')) },
  pwa() { const p = window._ip; if (p) { p.prompt(); p.userChoice.finally(() => { window._ip = null }) } else ask({ title: 'Install Kiroku', msg: /iPad|iPhone|iPod/.test(navigator.userAgent) ? 'Tap the Share button, then Add to Home Screen.' : 'Open the browser menu and choose Install app, or Add to Home screen.', ok: 'Got it' }) },
  flmodel(el) { flSetModel(el.dataset.v) },
  flmode(el) { flSetMode(el.dataset.v) },
  pfmin(el) { U.pf.min = +el.dataset.v; setSeg(el.closest('.seg'), el.dataset.v); anTabRefresh() },
  pfsort(el) { U.pf.sort = el.dataset.v; anTabRefresh() },
  pfside(el) { U.pf.side = el.dataset.v; anTabRefresh() },
  pairopen(el) { U.j.q = el.dataset.v; U.jt = 'taken'; U.j.r = ''; U.j.day = ''; nav('/journal') },
  pairflip(el) { const f = FlipCore.fromTrades(S.trades.filter(t => t.instr == el.dataset.v), 5); if (!f) return toast('Log at least 5 trades on ' + el.dataset.v + ' first'); flApply(f, el.dataset.v); nav('/flip', { force: true }); toast('Flip set from your ' + el.dataset.v + ' trades') },
  kbd() { shortcutSheet() },
  fltab(el) { U.fl = el.dataset.v; const s = $('.seg[aria-label="Flip section"]'); s && setSeg(s, U.fl); flRefresh() },
  fl(el) { flAct(el) }
};
document.addEventListener('click', e => {
  const nv = e.target.closest('a[data-nav]');
  if (nv && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button == 0) { e.preventDefault(); if (nv.classList.contains('tab') && nv.dataset.nav == ROUTE.v && !ROUTE.sub) scrollTo({ top: 0, behavior: RM.matches ? 'auto' : 'smooth' }); else nav('/' + nv.dataset.nav); return }
  const el = e.target.closest('[data-a]'); if (!el || el.disabled) return;
  const f = A[el.dataset.a]; if (!f) return; if (el.tagName == 'A') e.preventDefault(); f(el, e);
});
document.addEventListener('keydown', e => {   // arrow keys move between options in a segmented control
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  const b = e.target.closest('.seg [role="radio"]'); if (!b) return; e.preventDefault();
  const bs = $$('[role="radio"]', b.parentElement), i = bs.indexOf(b), n = bs[(i + (e.key == 'ArrowLeft' || e.key == 'ArrowUp' ? -1 : 1) + bs.length) % bs.length]; n.focus(); n.click();
});
document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('done-d')) U.wopen = e.target.open }, true);
document.addEventListener('click', e => { const p = e.target.closest('.pick'); if (p) { try { p.showPicker() } catch (x) { } } });

/* ---------- form wiring ---------- */
const FMAP = { f_i: 'instr', f_r: 'r', f_p: 'pnl', f_n: 'notes', f_e: 'e', f_s: 's', f_x: 'x' }, MMAP = { m_i: 'instr', m_r: 'r', m_n: 'notes' }, WMAP = { w_s: 'sym', w_n: 'note' };
document.addEventListener('input', e => {
  const t = e.target, id = t.id;
  if (D && FMAP[id]) { D[FMAP[id]] = t.value; D._dirty = 1; clearErr(); if (id == 'f_i') $('#f_save').disabled = !t.value.trim() }
  else if (X && MMAP[id]) { X[MMAP[id]] = t.value; X._dirty = 1; if (id == 'm_i') $('#m_save').disabled = !t.value.trim() }
  else if (WD && WMAP[id]) { WD[WMAP[id]] = t.value; WD._dirty = 1; if (id == 'w_s') $('#w_save').disabled = !t.value.trim() }
  else if (id == 'jq') { U.j.q = t.value; jListOnly() }
});
document.addEventListener('change', async e => {
  const t = e.target, id = t.id;
  try {
    if (D && id == 'f_t') { D.when = t.value; D._dirty = 1; $('#f_wv').textContent = fmtWhen(D.when); $('#e_when').textContent = ''; return }
    if (D && id == 'f_a') { D.acc = t.value; D._dirty = 1; drawAdd(); return }
    if (D && id == 'f_st') { D.st = t.value; D.chk = {}; D._dirty = 1; drawAdd(); return }
    if (X && id == 'm_d') { X.date = t.value; X._dirty = 1; return }
    if (X && id == 'm_st') { X.st = t.value; X._dirty = 1; return }
    if (WD && id == 'w_d') { WD.due = t.value; WD._dirty = 1; $('#w_dv').textContent = t.value ? fmtWhen(t.value) : 'Choose a time'; return }
    if (D && t.dataset.f) { const f = t.files[0]; if (f) { D[t.dataset.f] = await compress(f); D._dirty = 1; D._more = 1; drawAdd() } return }
    if (WD && t.hasAttribute('data-wf')) { const f = t.files[0]; if (f) { WD.img = await compress(f); WD._dirty = 1; drawWatch() } return }
    if (X && t.hasAttribute('data-mf')) { const f = t.files[0]; if (f) { X.img = await compress(f); X._dirty = 1; drawMiss() } return }
    if (t.hasAttribute('data-pf')) {
      const f = t.files[0]; if (!f) return;
      if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { toast('Choose a PNG, JPEG or WebP image.'); return }
      const p = await avatarShrink(f); if (!PIC_RE.test(p) || p.length > PIC_MAX) { toast('That photo could not be used. Try another one.'); return }
      S.pic = p; save(); profileDraw(); toast('Photo updated'); return
    }
    if (t.hasAttribute('data-bf')) { const f = t.files[0]; if (f) restoreFrom(await f.text()); return }
    const c = t.dataset.c; if (!c) return; const [k, i, x] = c.split(':'), v = t.value;
    if (k == 'nick') { S.nick = v.replace(/\s+/g, ' ').trim().slice(0, NICK_MAX); t.value = S.nick; save(); return }
    if (k == 'an') acc(i).name = v.trim() || acc(i).name; else if (k == 'ab') acc(i).bal = +v || 0; else if (k == 'ar') acc(i).risk = Math.min(100, Math.max(0, +v || 0)); else if (k == 'sn') strat(i).name = v.trim() || strat(i).name;
    else if (k == 'rn') { const r = strat(i).rules.find(r => r.id == x); r.t = v.trim() || r.t }
    save();
  } catch (err) { toast('That didn’t work. Try again.') }
});
document.addEventListener('paste', async e => {
  if (!D && !X && !WD) return; const it = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/')); if (!it) return; e.preventDefault();
  try { if (D) { const k = D.b ? 'a' : 'b'; D[k] = await compress(it.getAsFile()); D._dirty = 1; D._more = 1; drawAdd(); toast('Pasted as ' + (k == 'b' ? 'before' : 'after') + ' chart') } else if (X) { X.img = await compress(it.getAsFile()); X._dirty = 1; drawMiss(); toast('Pasted chart') } else { WD.img = await compress(it.getAsFile()); WD._dirty = 1; drawWatch(); toast('Pasted picture') } } catch (x) { toast('That image couldn’t be read') }
});
document.addEventListener('keydown', e => {
  if (e.key == 'Enter' && e.target.matches('#f_i,#m_i,#w_s') && !e.isComposing) { e.preventDefault(); e.target.blur() }
});

/* ---------- account actions (data-cl) ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-cl]'); if (!el) return; const a = el.dataset.cl;
  if (a == 'signin') doSignIn(el, OB ? () => obSignedIn(false) : undefined);
  else if (a == 'email') emailSheet(OB ? () => obSignedIn(false) : undefined);
  else if (a == 'guest') { Cloud.guest(); lsSet(OBK, '1'); hideFlow(); render({ anim: 'none' }) }
  else if (a == 'acct') nav('/settings/account');
  else if (a == 'syncnow') Cloud.syncNow();
  else if (a == 'signout') confirmOut(); else if (a == 'outgo') doOut(el); else if (a == 'delacct') confirmDel(); else if (a == 'delgo') doDel(el);
  else if (a == 'later') { Cloud.dismissNudge(); render({ anim: 'none' }) }
  else if (a == 'copylink') { try { navigator.clipboard.writeText(location.href).then(() => toast('Link copied')) } catch (x) { toast('Copy the address from your browser') } }
});
let rsT;
function renderSoon() { clearTimeout(rsT); sanitize(S); const run = () => { const f = document.activeElement; if (SH.length || !$('#flow').hidden || (f && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName))) rsT = setTimeout(run, 1500); else render({ anim: 'none' }) }; run() }
function uiSync() {
  sanitize(S);
  $$('.acb').forEach(b => { b.outerHTML = acctBtn() }); const s = $('#sideacct'); if (s) s.innerHTML = sideAcct();
  const r = $('#acctrow'); if (r) r.outerHTML = acctRow();
  if (ROUTE.sub == 'account' && !SH.length && $('#flow').hidden && !$('.gbtn.busy')) render({ anim: 'none' });
}
Cloud.init({
  key: K, get: () => S, seed, persist: () => { lsSet(K, JSON.stringify(S)) },
  reset: empty => { const keep = { theme: S.theme, lastBk: S.lastBk }; S = Object.assign(blank(), keep); if (empty) { S.accs = []; S.strats = [] } lsSet(K, JSON.stringify(S)); applyTh() },
  ensureBasics: () => { const d = seed(); if (!S.accs.length) S.accs = d.accs; if (!S.strats.length) S.strats = d.strats },
  refresh: renderSoon, ui: uiSync, tick: () => $$('[data-ago]').forEach(e => { e.textContent = agoT(+e.dataset.ago || 0) }), err
});

/* ---------- start ---------- */
try { navigator.storage && navigator.storage.persist && navigator.storage.persist() } catch (e) { }
setInterval(wcheck, 30000); addEventListener('focus', wcheck); document.addEventListener('visibilitychange', wcheck);
let rzT; addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { placePill(); if (ROUTE.v == 'stats') { drawEq(false); drawBars(false) } }, 140) });
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTh) } catch (e) { }
applyTh(); initRoute(); buildChrome(); render({ anim: 'none' });
document.fonts && document.fonts.load('24px "Material Symbols Rounded"').then(() => { document.documentElement.classList.add('icons'); placePill(); fabHome() }).catch(() => { });
if (needsOnboarding()) { startOnboarding(); lsSet('kiroku_ver', APP_VER) } else if (Cloud.needsWelcome()) showWelcome();
else { const seen = lsGet('kiroku_ver'); if (seen !== APP_VER) { lsSet('kiroku_ver', APP_VER); if (seen || lsGet(OBK)) setTimeout(whatsNew, 900) } }
setTimeout(checkUpdate, 600); addEventListener('focus', checkUpdate); document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate() });
wcheck(); Cloud.start();

try { if ('serviceWorker' in navigator && (location.protocol == 'https:' || location.hostname == 'localhost')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { })) } catch (e) { }

addEventListener('beforeinstallprompt', e => { e.preventDefault(); window._ip = e });

/* ---------- keyboard shortcuts (desktop) ---------- */
const KEYS_HELP = [['N', 'New trade'], ['G then T', 'Today'], ['G then J', 'Journal'], ['G then W', 'Watchlist'], ['G then S', 'Analytics'], ['G then F', 'Flip calculator'], ['G then ,', 'Settings'], ['/', 'Search the journal'], ['?', 'This list']];
function shortcutSheet() { sheet({ cls: 'form short', label: 'Keyboard shortcuts', html: sheetBar('Shortcuts', '<button type="button" class="btn sm" data-a="x">Done</button>') + `<div class="sh-scroll"><div class="sh-in"><div class="grp">${KEYS_HELP.map(([k, l]) => `<div class="row"><span class="row-l">${l}</span><span class="row-v">${k.split(' then ').map(x => `<kbd>${x}</kbd>`).join(' then ')}</span></div>`).join('')}</div></div></div>` }) }
let gPend = 0;
document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || !matchMedia('(pointer:fine)').matches) return;
  const t = e.target; if (t && t.closest && t.closest('input,textarea,select,[contenteditable],[role=radio]')) return;
  const k = e.key;
  if (SH.length || !$('#flow').hidden) { if (k == '?' && !SH.length) return; return }
  if (gPend) { gPend = 0; const go = { t: 'today', j: 'journal', w: 'watch', s: 'stats', f: 'flip', ',': 'settings' }[k.toLowerCase()]; if (go) { e.preventDefault(); if (go == 'watch') { U.jt = 'watch'; nav('/journal', { force: true }) } else nav('/' + go) } return }
  if (k == 'n' || k == 'N') { e.preventDefault(); openAdd() }
  else if (k == 'g' || k == 'G') { gPend = 1; setTimeout(() => { gPend = 0 }, 1200) }
  else if (k == '/') { e.preventDefault(); U.jt = 'taken'; nav('/journal'); setTimeout(() => { const i = $('#jq'); i && i.focus() }, 300) }
  else if (k == '?') { e.preventDefault(); shortcutSheet() }
});

/* remember whether the reminder times are open while the sheet redraws */
document.addEventListener('toggle', e => { if (e.target && e.target.id == 'w_more' && typeof WD !== 'undefined' && WD) WD._qo = e.target.open }, true);
