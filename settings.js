'use strict';
/* Kiroku settings: grouped list with drill-in pages, editors, appearance, data, and the Account (Google sign-in and sync) screens. */
const PALN = [['', 'Default', '#0E8F78'], ['sand', 'Sand', '#F9DBAC'], ['plum', 'Plum', '#7B2CBF'], ['mono', 'Black and white', '#FFFFFF']];
const palName = () => (PALN.find(p => p[0] == (S.pal || '')) || PALN[0])[1];
let LOCKOK = null; Lock.supported().then(v => { LOCKOK = v });
const THEMES = [['', 'Auto'], ['light', 'Light'], ['dark', 'Dark']];
function applyTh() {
  if (S.pal && !PALN.some(p => p[0] == S.pal)) S.pal = '';   // a retired palette falls back to the default
  const d = document.documentElement; S.theme ? d.dataset.theme = S.theme : delete d.dataset.theme; S.pal ? d.dataset.pal = S.pal : delete d.dataset.pal;
  requestAnimationFrame(() => {   // browser chrome follows the page background of the active theme
    const bg = getComputedStyle(d).getPropertyValue('--bg').trim() || '#F2F2F7';
    $$('meta[name=theme-color]').forEach(m => m.remove());
    const m = document.createElement('meta'); m.name = 'theme-color'; m.content = bg; document.head.appendChild(m);
  });
}
const back1 = ['Settings', '#/settings', 'settings'];
const link = (to, icon, label, val) => `<a class="row link" href="#/${to}" data-nav="${to}"><span class="row-ic tile">${ic(icon)}</span><span class="row-l">${label}</span>${val ? `<span class="row-v mute">${val}</span>` : ''}${ic('chevron_right', 'row-ch')}</a>`;
const sw = (on, a, label, extra) => `<button type="button" role="switch" aria-checked="${!!on}" class="sw${on ? ' on' : ''}" data-a="${a}" ${extra || ''} aria-label="${esc(label)}"><i></i></button>`;
const STEP = {
  lim: { get: () => S.limit, set: v => S.limit = v, min: 1, max: 20, step: 1, fmt: v => pl(v, 'trade') },
  mdl: { get: () => S.maxLoss, set: v => S.maxLoss = v, min: 0, max: 20, step: .5, fmt: v => v ? v + 'R' : 'Off' },
  mcl: { get: () => S.maxCL, set: v => S.maxCL = v, min: 0, max: 10, step: 1, fmt: v => v ? String(v) : 'Off' },
  thr: { get: () => S.thr, set: v => S.thr = v, min: 5, max: 100, step: 5, fmt: v => v + '%' }
};
const stepper = (k, name) => `<div class="stepper" role="group" aria-label="${name}"><button type="button" class="ib" data-a="step" data-k="${k}" data-d="-1" aria-label="Decrease ${name}">${ic('remove')}</button><output id="o_${k}" aria-live="polite">${STEP[k].fmt(STEP[k].get())}</output><button type="button" class="ib" data-a="step" data-k="${k}" data-d="1" aria-label="Increase ${name}">${ic('add')}</button></div>`;
function doStep(k, d) {
  const c = STEP[k], v = Math.min(c.max, Math.max(c.min, Math.round((c.get() + d * c.step) * 100) / 100)); c.set(v); save();
  const o = $('#o_' + k); if (o) o.textContent = c.fmt(v); wcheck();
}
function curBal(a) { return a.bal + sum(S.trades.filter(t => t.acc == a.id).map(t => t.pnl || 0)) }

/* ---------- pages ---------- */
VIEWS.settings = function (sub, id) {
  if (sub == 'limits') return vhead('Daily limits', { back: back1, noacct: true, sub: 'Stop yourself before a bad day gets worse.' }) + `<div class="grp">
   <div class="row"><span class="row-t"><b>Maximum trades per day</b><small>Kiroku pauses you when you reach it.</small></span>${stepper('lim', 'maximum trades per day')}</div>
   <div class="row"><span class="row-t"><b>Maximum daily loss</b><small>Pauses you once you are down this many R today.</small></span>${stepper('mdl', 'maximum daily loss in R')}</div>
   <div class="row"><span class="row-t"><b>Maximum losses in a row</b><small>Pauses you after this many losses in a row.</small></span>${stepper('mcl', 'maximum losses in a row')}</div></div>
   <h3 class="cap">Rules streak</h3><div class="grp"><div class="row"><span class="row-t"><b>Score needed for a streak day</b><small>A day counts when its rules-followed score meets this. Profit is never required.</small></span>${stepper('thr', 'rules streak score')}</div></div>`;
  if (sub == 'accounts') return vhead('Accounts', { back: back1, noacct: true }) + `<div class="grp">${S.accs.map(a => `<button type="button" class="row link${a.arch ? ' arch' : ''}" data-a="acced" data-id="${a.id}"><span class="row-t"><b>${esc(a.name)}</b><small>${a.arch ? 'Archived · ' : ''}Started with $${(+a.bal).toLocaleString()} · now $${Math.round(curBal(a)).toLocaleString()} · risk ${a.risk}%</small></span>${ic('chevron_right', 'row-ch')}</button>`).join('')}<button type="button" class="row link add" data-a="accadd"><span class="row-ic">${ic('add_circle')}</span><span class="row-l">Add account</span></button></div>
   <h3 class="cap">Risk sizing</h3><div class="grp"><div class="row"><span class="row-t"><b>Size risk on current balance</b><small>Off: risk is a percentage of the starting balance. On: starting balance plus profit and loss. Used when you enter R or P&amp;L and the other is worked out.</small></span>${sw(S.eqRisk, 'eqr', 'Size risk on current balance')}</div></div>`;
  if (sub == 'strategies') return vhead('Strategies and rules', { back: back1, noacct: true, sub: 'Rules are what you check before every entry.' }) + `<div class="grp">${S.strats.map(s => `<a class="row link" href="#/settings/strategy/${s.id}" data-nav="settings/strategy/${s.id}"><span class="row-t"><b>${esc(s.name)}</b><small>${pl(s.rules.filter(r => r.on).length, 'active rule')}${s.rules.some(r => !r.on) ? ' · ' + s.rules.filter(r => !r.on).length + ' off' : ''}</small></span>${ic('chevron_right', 'row-ch')}</a>`).join('')}<button type="button" class="row link add" data-a="stadd"><span class="row-ic">${ic('add_circle')}</span><span class="row-l">Add strategy</span></button></div>`;
  if (sub == 'strategy') {
    const s = strat(id); if (!s) return vhead('Strategy', { back: ['Strategies', '#/settings/strategies', 'settings/strategies'], noacct: true }) + `<p class="muted-note">That strategy no longer exists.</p>`;
    return vhead(esc(s.name), { back: ['Strategies', '#/settings/strategies', 'settings/strategies'], noacct: true }) + `<div class="grp"><label class="row"><span class="row-l">Name</span><input class="row-in" data-c="sn:${s.id}" value="${esc(s.name)}" autocomplete="off"></label></div>
   <h3 class="cap">Rules</h3><div class="grp rules" id="rules" data-sid="${s.id}">${s.rules.map(r => `<div class="row rule${r.on ? '' : ' off'}" data-rid="${r.id}"><button type="button" class="ck${r.on ? ' on' : ''}" role="checkbox" aria-checked="${!!r.on}" data-a="rtog" data-v="${s.id}:${r.id}" aria-label="Use this rule: ${esc(r.t)}"><i class="cb">${ic('check')}</i></button><button type="button" class="rule-main" data-a="redit" data-v="${s.id}:${r.id}"><span class="row-l">${esc(r.t)}</span><span class="row-v mute">${(r.w || 1) == 1 ? '' : '×' + (r.w || 1)}</span></button><button type="button" class="grip" data-drag aria-label="Drag to reorder ${esc(r.t)}">${ic('drag_indicator')}</button></div>`).join('')}<button type="button" class="row link add" data-a="radd" data-v="${s.id}"><span class="row-ic">${ic('add_circle')}</span><span class="row-l">Add rule</span></button></div>
   <p class="foot">Tap a rule to rename it, change its weight or delete it. Weight is how much a rule counts toward your rules-followed score; 1 is equal. Drag the handle to reorder.</p>
   ${S.strats.length > 1 ? `<button type="button" class="btn g d wide" data-a="stdel" data-v="${s.id}">${ic('delete')} Delete strategy</button>` : ''}`;
  }
  if (sub == 'appearance') return vhead('Appearance', { back: back1, noacct: true }) + `<h3 class="cap">Theme</h3><div class="grp"><div class="row seg-row">${seg('Theme', THEMES, S.theme || '', 'theme', 'full')}</div></div>
   <h3 class="cap">Palette</h3><div class="grp" role="radiogroup" aria-label="Palette">${PALN.map(([k, n, c]) => `<button type="button" role="radio" aria-checked="${(S.pal || '') == k}" class="row link" data-a="pal" data-v="${k}"><i class="swatch" style="background:${c}"></i><span class="row-l">${n}</span>${(S.pal || '') == k ? ic('check', 'row-ch on') : ''}</button>`).join('')}</div><p class="foot">Theme and palette stay on this device.</p>`;
  if (sub == 'privacy') return privacyView();
  if (sub == 'security') { const on = Lock.enabled(); return vhead('App lock', { back: back1, noacct: true, sub: 'Keep your journal private on this phone.' }) + `<div class="grp">
   <div class="row"><span class="row-ic tile">${ic('fingerprint')}</span><span class="row-t"><b>Unlock with fingerprint or face</b><small>${LOCKOK === false ? 'Not available on this device or browser' : 'Your phone’s PIN or pattern works as a backup'}</small></span>${sw(on, 'lockt', 'Unlock with fingerprint or face', LOCKOK === false && !on ? 'disabled' : '')}</div>
   ${on ? `<div class="row seg-row">${seg('Lock after leaving the app', Lock.GRACE.map(g => [String(g[0]), g[1]]), String(Lock.after()), 'lockafter', 'full')}</div>` : ''}</div>
   <p class="foot">${on ? 'Kiroku locks when you open it and after you have been away for the time above. Switching to your camera or gallery to add a chart will not lock it within that time.' : 'When on, Kiroku asks for your fingerprint, face or screen lock each time you open it.'} The lock is for this phone only. Your fingerprint never leaves the phone and is not stored by Kiroku.</p>`; }
  if (sub == 'data') return vhead('Data and backup', { back: back1, noacct: true, sub: S.lastBk ? 'Last backup: ' + new Date(S.lastBk).toLocaleDateString() : 'No backup yet.' }) + `<div class="grp">
   <button type="button" class="row link" data-a="dlbk"><span class="row-ic tile">${ic('download')}</span><span class="row-t"><b>Download a backup</b><small>One file with every trade and chart</small></span></button>
   <label class="row link"><span class="row-ic tile">${ic('upload_file')}</span><span class="row-t"><b>Restore from a file</b><small>Replaces what is on this device</small></span><input type="file" accept=".json,application/json" data-bf class="vis-h"></label>
   <button type="button" class="row link" data-a="bktext"><span class="row-ic tile">${ic('content_paste')}</span><span class="row-t"><b>Copy or paste backup text</b><small>Without charts</small></span>${ic('chevron_right', 'row-ch')}</button>
   <button type="button" class="row link" data-a="csv"><span class="row-ic tile">${ic('table_view')}</span><span class="row-t"><b>Export CSV</b><small>Every trade, for a spreadsheet</small></span></button></div><p class="foot">${storageInfo()}</p>`;
  if (sub == 'about') return vhead('About Kiroku', { back: back1, noacct: true }) + `<section class="about">${LOGO}<h2>Kiroku</h2><p class="mute">A trading journal that scores your discipline, not your profit.</p></section><div class="grp"><button type="button" class="row link" data-a="replay"><span class="row-ic tile">${ic('waving_hand')}</span><span class="row-l">Show the welcome tour again</span></button><a class="row link" href="privacy.html"><span class="row-ic tile">${ic('shield')}</span><span class="row-l">Privacy policy</span>${ic('open_in_new', 'row-ch')}</a><a class="row link" href="terms.html"><span class="row-ic tile">${ic('description')}</span><span class="row-l">Terms of use</span>${ic('open_in_new', 'row-ch')}</a></div>`;
  if (sub == 'alerts') { const perm = 'Notification' in window ? Notification.permission : 'unsupported'; return vhead('Alerts', { back: back1, noacct: true, sub: 'Sound and vibration for reminders.' }) + `<div class="grp">
   <div class="row"><span class="row-ic tile">${ic('volume_up')}</span><span class="row-t"><b>Sound</b><small>A short chime when a reminder is due</small></span>${sw(S.snd, 'snd', 'Notification sound')}</div>
   <div class="row"><span class="row-ic tile">${ic('vibration')}</span><span class="row-t"><b>Vibration</b><small>A buzz on phones that support it</small></span>${sw(S.vib, 'vib', 'Vibration')}</div>
   <button type="button" class="row link" data-a="wnotif"${perm == 'granted' || perm == 'unsupported' ? ' disabled' : ''}><span class="row-ic tile">${ic('notifications')}</span><span class="row-t"><b>Phone notifications</b><small>${perm == 'granted' ? 'On. Reminders also appear when the app is in the background.' : perm == 'denied' ? 'Blocked. Allow notifications for Kiroku in your phone settings.' : perm == 'unsupported' ? 'Not available in this browser.' : 'Tap to allow'}</small></span></button>
   <button type="button" class="row link" data-a="alerttest"><span class="row-ic tile">${ic('notifications_active')}</span><span class="row-t"><b>Send a test alert</b><small>Hear and feel it now</small></span></button></div>
   <h3 class="cap">When the app is closed</h3>
   <div class="grp"><div class="row"><span class="row-ic tile">${ic('notifications_active')}</span><span class="row-t"><b>Closed-app reminders</b><small>${{ unsupported: 'Not supported in this browser. On iPhone, add Kiroku to the Home Screen first.', denied: 'Blocked. Allow notifications for Kiroku in your phone settings.', on: 'On. A due reminder reaches this phone even when Kiroku is not open.', off: 'Off. Turn on to get reminders when the app is closed.' }[pushState()]}</small></span>${sw(pushState() == 'on', 'pushtoggle', 'Closed-app reminders', pushState() == 'unsupported' || pushState() == 'denied' ? 'disabled' : '')}</div>
   <button type="button" class="row link" data-a="pushtest"${pushState() == 'on' ? '' : ' disabled'}><span class="row-ic tile">${ic('notifications')}</span><span class="row-t"><b>Send a test push</b><small>Checks the whole path to this phone</small></span></button></div>
   <p class="foot" id="pushstat">Checking the reminder server…</p>
   <p class="foot">Without closed-app reminders, alerts fire while Kiroku is open or running in the background. The system notification sound follows your phone's own notification settings.</p>`; }
  if (sub == 'install') return vhead('Install app', { back: back1, noacct: true, sub: 'Use Kiroku like a native app.' }) + `<div class="grp">
   <button type="button" class="row link" data-a="apkdl"><span class="row-ic tile">${ic('android')}</span><span class="row-t"><b>Download for Android</b><small>APK file, installs like any app</small></span>${ic('download', 'row-ch')}</button>
   <button type="button" class="row link" data-a="pwa"><span class="row-ic tile">${ic('install_mobile')}</span><span class="row-t"><b>Install from the browser</b><small>Android, iPhone and desktop</small></span>${ic('chevron_right', 'row-ch')}</button></div>
   <h3 class="cap">Installing the APK</h3><div class="grp"><div class="fl-prose"><ol><li>On your Android phone, open this page and tap Download for Android.</li><li>Open the downloaded file. If asked, allow your browser to install apps from this source.</li><li>Tap Install. Kiroku then appears with your other apps.</li></ol></div></div>
   <p class="foot">The app opens Kiroku online, so you always get the latest version, and your journal syncs with your account. Only install an APK downloaded from this page.</p>`;
  if (sub == 'account') return acctv();
  const nR = sum(S.strats.map(s => s.rules.filter(r => r.on).length));
  return vhead('Settings', { noacct: true }) + `<div class="grp acct-card">${profileRow()}${acctRow()}</div><h3 class="cap">Trading</h3><div class="grp">${link('settings/limits', 'speed', 'Daily limits', pl(S.limit, 'trade') + ' a day')}${link('settings/accounts', 'account_balance_wallet', 'Accounts', pl(S.accs.filter(a => !a.arch).length, 'account'))}${link('settings/strategies', 'rule', 'Strategies and rules', pl(nR, 'rule'))}</div>
   <h3 class="cap">Preferences</h3><div class="grp">${link('settings/appearance', 'palette', 'Appearance', (THEMES.find(t => t[0] == S.theme) || THEMES[0])[1] + ' · ' + palName())}${link('settings/security', 'fingerprint', 'App lock', Lock.enabled() ? 'On' : 'Off')}${link('settings/privacy', 'shield', 'Sharing and privacy', PV.share ? 'Sharing' : '')}${link('settings/alerts', 'notifications_active', 'Alerts', (S.snd ? 'Sound' : 'No sound') + ' · ' + (S.vib ? 'Vibration' : 'No vibration'))}${link('settings/install', 'install_mobile', 'Install app', 'Free')}${link('settings/data', 'database', 'Data and backup', S.lastBk ? 'Backed up ' + new Date(S.lastBk).toLocaleDateString() : 'No backup yet')}</div>
   <h3 class="cap">About</h3><div class="grp">${link('settings/about', 'info', 'About Kiroku', '')}<a class="row link" href="welcome/"><span class="row-ic tile">${ic('open_in_new')}</span><span class="row-l">Kiroku website</span>${ic('chevron_right', 'row-ch')}</a></div>`;
};

/* ---------- editors ---------- */
function accSheet(id) {
  const a = S.accs.find(x => x.id == id); if (!a) return;
  sheet({ cls: 'form short', label: 'Account', html: sheetBar('Account', '<button type="button" class="btn sm" data-a="x">Done</button>') + `<div class="sh-scroll"><div class="sh-in"><div class="grp">
   <label class="row"><span class="row-l">Name</span><input class="row-in" data-c="an:${a.id}" value="${esc(a.name)}" autocomplete="off"></label>
   <label class="row"><span class="row-l">Starting balance ($)</span><input class="row-in" data-c="ab:${a.id}" type="number" inputmode="decimal" value="${a.bal}"></label>
   <label class="row"><span class="row-l">Risk per trade (%)</span><input class="row-in" data-c="ar:${a.id}" type="number" step="any" inputmode="decimal" value="${a.risk}"></label>
   <div class="row"><span class="row-t"><b>Archived</b><small>Hidden when you log a trade. Past trades stay.</small></span>${sw(a.arch, 'arch', 'Archive this account', `data-id="${a.id}"`)}</div></div></div></div>`, onClose: () => render({ anim: 'none' }) });
}
function ruleHtml(sid, rid) {
  const s = strat(sid), r = s && s.rules.find(x => x.id == rid); if (!r) return ''; const i = s.rules.indexOf(r);
  return sheetBar('Rule', '<button type="button" class="btn sm" data-a="x">Done</button>') + `<div class="sh-scroll"><div class="sh-in"><div class="grp">
   <label class="row"><span class="row-l">Rule</span><input id="r_n" class="row-in" data-c="rn:${sid}:${rid}" value="${esc(r.t)}" autocomplete="off"></label>
   <div class="row"><span class="row-t"><b>Weight</b><small>How much it counts toward your rules-followed score. 1 is equal.</small></span><div class="stepper" role="group" aria-label="Weight"><button type="button" class="ib" data-a="rw" data-v="${sid}:${rid}" data-d="-0.5" aria-label="Decrease weight">${ic('remove')}</button><output id="o_rw" aria-live="polite">${r.w || 1}</output><button type="button" class="ib" data-a="rw" data-v="${sid}:${rid}" data-d="0.5" aria-label="Increase weight">${ic('add')}</button></div></div>
   <div class="row"><span class="row-t"><b>Use this rule</b><small>Off keeps it here but skips it when you log a trade.</small></span>${sw(r.on, 'rtog2', 'Use this rule', `data-v="${sid}:${rid}"`)}</div></div>
   <div class="grp"><button type="button" class="row link" data-a="rmv" data-v="${sid}:${rid}:-1" ${i == 0 ? 'disabled' : ''}><span class="row-ic">${ic('arrow_upward')}</span><span class="row-l">Move up</span></button><button type="button" class="row link" data-a="rmv" data-v="${sid}:${rid}:1" ${i == s.rules.length - 1 ? 'disabled' : ''}><span class="row-ic">${ic('arrow_downward')}</span><span class="row-l">Move down</span></button></div>
   <button type="button" class="btn g d wide" data-a="rdel" data-v="${sid}:${rid}">${ic('delete')} Delete rule</button></div></div>`;
}
function ruleSheet(sid, rid) { if (!ruleHtml(sid, rid)) return; sheet({ cls: 'form short', label: 'Rule', html: ruleHtml(sid, rid), onClose: () => render({ anim: 'none' }) }) }
function delRule(sid, rid) {
  const s = strat(sid), i = s ? s.rules.findIndex(r => r.id == rid) : -1; if (i < 0) return; const r = s.rules[i];
  const run = () => { s.rules.splice(i, 1); save(); render({ anim: 'none' }); toast('Rule deleted', { undo() { s.rules.splice(Math.min(i, s.rules.length), 0, r); save(); render({ anim: 'none' }) } }) };
  SH.length ? closeAll(run) : run();
}
function delStrat(id) {
  const s = strat(id); if (!s || S.strats.length < 2) return; const i = S.strats.indexOf(s);
  S.strats.splice(i, 1); save(); nav('/settings/strategies');
  toast('Strategy deleted', { undo() { S.strats.splice(Math.min(i, S.strats.length), 0, s); save(); render({ anim: 'none' }) } });
}
(function () {   // drag to reorder rules
  let d = null;
  document.addEventListener('pointerdown', e => {
    const h = e.target.closest('[data-drag]'); if (!h) return; e.preventDefault();
    const row = h.closest('.rule'), list = row.parentElement, rows = $$('.rule', list);
    d = { row, rows, h: row.offsetHeight, i0: rows.indexOf(row), i: rows.indexOf(row), y0: e.clientY, sid: list.dataset.sid }; row.classList.add('lift'); h.setPointerCapture(e.pointerId);
  });
  document.addEventListener('pointermove', e => {
    if (!d) return; const dy = e.clientY - d.y0; d.row.style.transform = `translateY(${dy}px)`;
    const ni = Math.max(0, Math.min(d.rows.length - 1, Math.round(d.i0 + dy / d.h)));
    if (ni != d.i) { d.i = ni; d.rows.forEach((r, k) => { if (r === d.row) return; r.style.transform = (d.i0 < ni && k > d.i0 && k <= ni) ? `translateY(${-d.h}px)` : (d.i0 > ni && k < d.i0 && k >= ni) ? `translateY(${d.h}px)` : '' }) }
  });
  const end = () => { if (!d) return; const x = d; d = null; if (x.i != x.i0) { const st = strat(x.sid), [m] = st.rules.splice(x.i0, 1); st.rules.splice(x.i, 0, m); save() } render({ anim: 'none' }) };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
})();

/* ---------- data: backup, restore, CSV ---------- */
function dl(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }
function dlbk() {
  const imgs = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('tht_img_')) imgs[k] = localStorage.getItem(k) } } catch (e) { }
  S.lastBk = Date.now(); save(); dl('kiroku-backup-' + ymd(new Date()) + '.json', JSON.stringify({ ...S, imgs }), 'application/json'); toast('Backup downloaded'); if (['today', 'settings'].includes(ROUTE.v) && !SH.length) render({ anim: 'none' });
}
function csv() {
  const q = v => { v = v ?? ''; if (typeof v == 'string' && /^[=+\-@]/.test(v)) v = "'" + v; return '"' + String(v).replace(/"/g, '""') + '"' }, H = ['Date', 'Time', 'Instrument', 'Strategy', 'Account', 'Side', 'Result', 'R', 'PnL', 'Rules followed %', 'Entry', 'Stop', 'Exit', 'Feelings', 'Limit override', 'Notes'];
  const rows = S.trades.slice().sort((a, b) => a.ts - b.ts).map(t => [t.date, new Date(t.ts).toTimeString().slice(0, 5), t.instr, t.sname, acc(t.acc).name, t.side || '', t.result, t.r, t.pnl, Math.round(t.score), t.e ?? '', t.s ?? '', t.x ?? '', (t.emo || []).join('; '), t.ovr ? 'yes' : '', t.notes].map(q).join(','));
  dl('kiroku-trades-' + ymd(new Date()) + '.csv', '﻿' + [H.map(q).join(','), ...rows].join('\r\n'), 'text/csv'); toast('CSV exported');
}
function restoreFrom(txt) {
  let bad = 0;
  try {
    const p = JSON.parse(txt); if (!Array.isArray(p.accs) || !Array.isArray(p.trades) || !Array.isArray(p.strats)) throw 0;
    const { imgs, ...rest } = p; S = sanitize(Object.assign(defs(), rest));
    if (imgs && typeof imgs == 'object') Object.entries(imgs).forEach(([k, v]) => { if (k.startsWith('tht_img_') && typeof v == 'string' && v.startsWith('data:image/')) { if (!lsSet(k, v)) bad = 1 } });
    save(); applyTh(); closeAll(() => { render({ anim: 'none' }); toast(bad ? 'Restored. Some charts did not fit.' : 'Restored') });
  } catch (e) { toast('That backup is not valid') }
}
function storageInfo() { try { let n = 0; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); n += k.length + (localStorage.getItem(k) || '').length } return 'Browser storage used: about ' + Math.min(100, Math.round(n / 5e4)) + '%. Download a backup regularly.' } catch (e) { return '' } }
function bkTextSheet() {
  sheet({ cls: 'form short', label: 'Backup text', html: sheetBar('Backup text', '<button type="button" class="btn sm" data-a="x">Close</button>') + `<div class="sh-scroll"><div class="sh-in"><p class="foot">Copy this to keep it, or paste a backup here and restore. Restoring replaces what is on this device. Charts are not included.</p><div class="grp"><textarea id="bk" class="area mono" aria-label="Backup text">${esc(JSON.stringify(S))}</textarea></div><button type="button" class="btn g d wide" data-a="restore">Restore from this text</button></div></div>` });
}

/* ---------- account and sync ---------- */
const GLOGO = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
const ini = n => ((n || '').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('') || '?').toUpperCase();
/* A custom photo and nickname win over the Google ones. */
const avatar = (u, s, dot) => { const p = S.pic || (u && u.photo), n = S.nick || (u && (u.name || u.email)); return `<span class="av" style="--s:${s}px">${p ? `<img src="${esc(p)}" alt="" referrerpolicy="no-referrer">` : n ? esc(ini(n)) : ic('person')}${dot ? `<i class="sd ${dot}"></i>` : ''}</span>` };
const hasProfile = () => !!(S.nick || S.pic);
function profileRow() {
  return `<button type="button" class="row link acct-r" id="profrow" data-a="profile">${avatar(null, 40, '')}<span class="row-t"><b>${S.nick ? esc(S.nick) : 'Your profile'}</b><small>${hasProfile() ? 'Nickname and photo' : 'Add a nickname and a photo'}</small></span>${ic('chevron_right', 'row-ch')}</button>`;
}
function profileBody() {
  return `<div class="pf-hd">${avatar(null, 96, '')}<div class="pf-act"><label class="btn sm g"><input type="file" accept="image/png,image/jpeg,image/webp" data-pf class="vis-h">${ic('add_photo_alternate')} ${S.pic ? 'Change photo' : 'Choose photo'}</label>${S.pic ? `<button type="button" class="lnk d" data-a="picrm">Remove photo</button>` : ''}</div></div>
   <div class="grp"><label class="row"><span class="row-l">Nickname</span><input class="row-in" id="pf_nick" data-c="nick" value="${esc(S.nick)}" maxlength="${NICK_MAX}" autocomplete="nickname" autocapitalize="words" placeholder="What should we call you?" aria-describedby="pf_note"></label></div>
   <p class="foot" id="pf_note">Kiroku greets you by this name. Your photo is cropped to a square. Both are saved with your journal${Cloud.info().mode == 'in' ? ' and sync to your other devices' : ''}.</p>`;
}
function profileDraw() { const b = $('#pf_body'); if (!b) return; const v = $('#pf_nick'), keep = v ? v.value : null; b.innerHTML = profileBody(); if (keep != null) $('#pf_nick').value = keep }
function profileSheet() {
  sheet({ cls: 'form short', label: 'Your profile', html: sheetBar('Your profile', '<button type="button" class="btn sm" data-a="x">Done</button>') + `<div class="sh-scroll"><div class="sh-in" id="pf_body">${profileBody()}</div></div>`, onClose: () => render({ anim: 'none' }) });
}
const agoT = t => { if (!t) return 'Not yet'; const s = (Date.now() - t) / 1e3; return s < 45 ? 'Just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : new Date(t).toLocaleDateString() };
function stateTxt(i) { return i.state == 'synced' ? 'Synced' : i.state == 'syncing' ? 'Syncing…' : i.state == 'offline' ? 'Offline' + (i.pending ? ' · ' + pl(i.pending, 'change') + ' waiting' : '') : i.state == 'error' ? 'Sync paused · retrying' : 'Not signed in' }
const stateWord = i => i.state == 'offline' ? 'Offline' : i.state == 'error' ? 'Sync paused' : stateTxt(i);
const signedIn = i => i.mode == 'in' && i.user;
/* Email sign-in only shows once the server can send mail (/api/status says emailLogin). */
let EML = false;
if (!/github\.io$/.test(location.hostname)) fetch('/api/status', { cache: 'no-store' }).then(r => r.json()).then(j => { EML = !!(j && j.emailLogin) }).catch(() => { });
const gbtn = l => `<button type="button" class="gbtn" data-cl="signin">${GLOGO}<span>${l || 'Continue with Google'}</span></button>${EML ? `<button type="button" class="gbtn ebtn" data-cl="email">${ic('mail')}<span>Continue with email</span></button>` : ''}`;
function acctBtn() {
  const i = Cloud.info(); if (!i.configured) return hasProfile() ? `<button type="button" class="acb" data-a="profile" aria-label="Your profile">${avatar(null, 36, '')}</button>` : '';
  return `<button type="button" class="acb" data-cl="acct" aria-label="${signedIn(i) ? 'Account, ' + esc(stateTxt(i)) : 'Sign in to sync'}">${signedIn(i) ? avatar(i.user, 36, i.state) : avatar(null, 36, '')}</button>`;
}
function sideAcct() {
  const i = Cloud.info(); if (!i.configured) return '';
  return `<button type="button" class="sacct${ROUTE.sub == 'account' ? ' on' : ''}" data-cl="acct">${signedIn(i) ? avatar(i.user, 34, i.state) + `<span><b>${esc(S.nick || i.user.name || i.user.email)}</b><small>${esc(stateTxt(i))}</small></span>` : `<span class="av" style="--s:34px">${ic('person')}</span><span><b>Sign in</b><small>Sync across devices</small></span>`}</button>`;
}
function acctRow() {
  const i = Cloud.info(); if (!i.configured) return '';
  return `<a class="row link acct-r" id="acctrow" href="#/settings/account" data-nav="settings/account">${signedIn(i) ? avatar(i.user, 40, i.state) : `<span class="tile acct-ic">${ic('cloud_sync')}</span>`}<span class="row-t"><b>${signedIn(i) ? esc(i.user.name || 'Your account') : 'Sign in to sync'}</b><small>${signedIn(i) ? esc(i.user.email) + ' · ' + esc(stateTxt(i)) : 'Back up and open on any device'}</small></span>${signedIn(i) ? '' : '<span class="tag acct-go">Sign in</span>'}${ic('chevron_right', 'row-ch')}</a>`;
}
function acctv() {
  const i = Cloud.info(), c = Cloud.counts ? Cloud.counts() : { trades: S.trades.length, miss: S.miss.length, images: 0 }, bk = ['Settings', '#/settings', 'settings'];
  if (!i.configured) return vhead('Account', { back: bk, noacct: true, sub: 'Cloud sync isn’t set up on this site yet. Your journal is saved on this device.' });
  if (signedIn(i)) {
    const st = i.state;
    return vhead('Account', { back: bk, noacct: true, sub: 'Your journal is saved to your Kiroku account, so every device you sign in on shows the same records.' }) + `<div class="grp"><div class="row acct-hd">${avatar(i.user, 64, '')}<span class="row-t"><b>${esc(S.nick || i.user.name || 'Your account')}</b><small>${esc(i.user.email)}</small><small>Signed in with Google</small></span></div></div>
   <h3 class="cap">Sync</h3><div class="grp"><div class="row"><span class="row-l">Status</span><span class="row-v st" role="status"><i class="sdi ${st}"></i>${esc(stateWord(i))}</span></div>
   <div class="row"><span class="row-l">Last synced</span><span class="row-v mute" data-ago="${i.last || 0}">${agoT(i.last)}</span></div>
   <div class="row"><span class="row-l">In your account</span><span class="row-v mute">${pl(c.trades, 'trade')} · ${pl(c.miss, 'missed trade')}</span></div>
   ${i.skipped ? `<div class="row"><span class="row-l">Charts</span><span class="row-v amb">${pl(i.skipped, 'one')} didn’t fit here</span></div>` : ''}
   <button type="button" class="row link center" data-cl="syncnow" ${st == 'syncing' ? 'disabled' : ''}>Sync now</button></div>
   ${i.state == 'offline' && i.pending ? `<p class="foot amb" role="status">${pl(i.pending, 'change')} saved on this device. ${i.pending == 1 ? 'It' : 'They'} will sync when you’re back online.</p>` : ''}${i.msg ? `<p class="foot amb" role="alert">${esc(i.msg)}</p>` : ''}
   <p class="foot">Changes sync automatically. Offline, they’re saved on this device and sent when you reconnect. Theme and palette stay on each device.</p>
   <div class="grp"><button type="button" class="row link" data-a="dlbk"><span class="row-ic tile">${ic('download')}</span><span class="row-l">Download a backup file</span></button></div>
   <button type="button" class="btn g d wide" data-cl="signout">${ic('logout')} Sign out</button><p class="foot center">Signing out removes your journal from this browser. It stays in your account.</p>
   <div class="center"><button type="button" class="lnk d" data-cl="delacct">Delete account…</button></div>`;
  }
  const has = c.trades || c.miss;
  return vhead('Account', { back: bk, noacct: true }) + (i.mode == 'expired' ? `<div class="au-warn" role="status"><b>You were signed out.</b> Sign in again to keep syncing. Your changes since then are saved on this device.</div>` : '')
    + `<section class="card center sync-card"><span class="tile big">${ic('cloud_sync')}</span><h2>Sync your journal</h2><p class="mute">Sign in with Google to back up your journal and open it on any device.</p>${gbtn()}<p class="au-err" role="alert"></p>${has ? `<p class="au-note">${[c.trades ? pl(c.trades, 'trade') : '', c.miss ? pl(c.miss, 'missed trade') : ''].filter(Boolean).join(' and ')} on this device will be added to your account.</p>` : ''}</section>
   <h3 class="cap">What syncs</h3><div class="grp"><p class="row note-t">Trades and their charts, missed trades, your watchlist, accounts, strategies and rules, and daily limits. Theme and palette stay on each device.</p></div>`;
}
const err = m => $$('.au-err').forEach(e => { e.textContent = m || '' });
async function doSignIn(btn, done) {
  if (btn.disabled) return; const lab = $('span', btn), old = lab.textContent;
  btn.disabled = true; btn.classList.add('busy'); btn.setAttribute('aria-busy', 'true'); lab.textContent = 'Opening Google…'; err('');
  try { await Cloud.signIn(() => { lab.textContent = 'Loading your journal…' }); toast(Cloud.report().msg || 'Signed in', { ms: 4200 }); if (done) done(); else { lsSet(OBK, '1'); hideFlow(); render({ anim: 'none' }) } }
  catch (e) { btn.disabled = false; btn.classList.remove('busy'); btn.removeAttribute('aria-busy'); lab.textContent = old; err(Cloud.errMsg(e)) }
}
function confirmOut() {
  const n = Cloud.info().pending;
  sheet({ cls: 'alert', label: 'Sign out', html: `<div class="al"><h2>Sign out of Kiroku?</h2><p>${n ? `${pl(n, 'change')} ${n == 1 ? 'hasn’t' : 'haven’t'} synced yet. Signing out now removes ${n == 1 ? 'it' : 'them'} with the rest of the journal from this browser. Reconnect first to save ${n == 1 ? 'it' : 'them'}.` : 'Your journal stays in your account. It will be removed from this browser.'}</p><div class="al-b"><button type="button" class="btn g" data-a="x">Cancel</button><button type="button" class="btn d" data-cl="outgo">${n ? 'Sign out anyway' : 'Sign out'}</button></div></div>` });
}
function confirmDel() {
  const c = Cloud.counts();
  sheet({ cls: 'alert', label: 'Delete account', html: `<div class="al"><h2>Delete your account?</h2><p>This permanently deletes your Kiroku account and its Google sign-in link, ${pl(c.trades, 'trade')}, ${pl(c.miss, 'missed trade')}, ${pl(c.images, 'chart')}, your watchlist, accounts, strategies and rules. It also clears this browser. This can’t be undone, and you’ll be asked to confirm with Google.</p><button type="button" class="btn g wide" data-a="dlbk">Download a backup first</button><p class="au-err" role="alert"></p><div class="al-b"><button type="button" class="btn g" data-a="x">Cancel</button><button type="button" class="btn d" data-cl="delgo">Delete everything</button></div></div>` });
}
async function doOut(b) { b.disabled = true; b.textContent = 'Signing out…'; await Cloud.signOut(); closeAll(() => { nav('/today'); showWelcome() }) }
async function doDel(b) {
  b.disabled = true; b.textContent = 'Deleting…'; err('');
  try { await Cloud.deleteAccount(); lsDel(OBK); closeAll(() => { nav('/today'); showWelcome(); toast('Account deleted') }) } catch (e) { b.disabled = false; b.textContent = 'Delete everything'; err(Cloud.errMsg(e)) }
}

/* Alerts page: show whether the reminder server and its scheduler are alive */
POST.settings = function () {
  const el = $('#pushstat'); if (!el) return;
  pushStatus().then(s => {
    const e = $('#pushstat'); if (!e) return;
    const lock = msg => { const t = $('[data-a="pushtoggle"]'), p = $('[data-a="pushtest"]'); if (t) { t.disabled = true; t.setAttribute('aria-checked', 'false'); t.classList.remove('on'); const small = t.closest('.row') && $('small', t.closest('.row')); if (small) small.textContent = msg } if (p) p.disabled = true };
    if (!s) { e.textContent = 'Could not reach the reminder server.'; lock('Not available right now: the reminder server cannot be reached.'); return }
    if (!s.ready) { e.textContent = 'Reminder server: not set up yet. Missing: ' + [!s.storage && 'storage', !s.keys && 'push key', !s.secret && 'scheduler key'].filter(Boolean).join(', ') + '.'; lock('Not available yet: the reminder server is not set up.'); return }
    const mins = s.lastCron ? Math.round((Date.now() - s.lastCron) / 6e4) : null;
    e.textContent = mins == null ? 'Reminder server is ready. Waiting for the scheduler’s first run.' : mins > 3 ? 'The scheduler has not run for ' + mins + ' minutes. Reminders will be late until it does.' : 'Reminder server ready. The scheduler ran ' + (mins < 1 ? 'just now' : mins + ' min ago') + '.';
  });
};

/* ---------- Sharing and privacy: a private track-record link, and time-limited support access ---------- */
const PV = { loaded: 0, busy: 0, share: null, sup: 0, log: [], err: '', o: { name: '', days: 0, exp: 30, curve: 1, score: 1, streak: 1, pairs: 0 } };
const shareUrl = t => location.origin + '/track/#' + t;
const SUP_DAYS = 7;
function trackSnap(o) {
  const now = Date.now(), cut = o.days ? now - o.days * 864e5 : 0;
  const ts = S.trades.filter(t => t.ts >= cut).sort((a, b) => a.ts - b.ts), n = ts.length;
  const w = ts.filter(t => t.result == 'win').length, l = ts.filter(t => t.result == 'loss').length, rs = ts.map(t => +t.r || 0), r2 = v => Math.round(v * 100) / 100;
  let cw = 0, bw = 0, run = 0; ts.forEach(t => { if (t.result == 'win') { run++; bw = Math.max(bw, run) } else run = 0 }); for (let i = n - 1; i >= 0 && ts[i].result == 'win'; i--) cw++;
  const curve = []; let c = 0; const pts = rs.map(v => (c += v, r2(c))), step = Math.max(1, Math.ceil(n / 100)); pts.forEach((v, i) => { if (i % step == 0 || i == n - 1) curve.push(v) });
  const by = {}; ts.forEach(t => { const k = String(t.instr || '').toUpperCase().slice(0, 12); if (k) (by[k] = by[k] || []).push(t) });
  const pairs = Object.entries(by).filter(([k, a]) => a.length >= 3).sort((a, b) => b[1].length - a[1].length).slice(0, 6).map(([k, a]) => ({ s: k, n: a.length, r: r2(avg(a.map(t => +t.r || 0))), w: Math.round(a.filter(t => t.result == 'win').length / a.length * 100) }));
  return { stats: { n, w, l, be: n - w - l, wr: n ? Math.round(w / n * 100) : 0, avgR: r2(avg(rs)), totR: r2(sum(rs)), score: n ? Math.round(avg(ts.map(t => +t.score || 0))) : 0, streak: cw, best: bw },
    curve: o.curve ? curve : [], pairs: o.pairs ? pairs : [], from: n ? ts[0].ts : 0, to: n ? ts[n - 1].ts : 0 };
}
function randToken() { const a = crypto.getRandomValues(new Uint8Array(18)); return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
function privacyView() {
  const head = vhead('Sharing and privacy', { back: back1, noacct: true, sub: 'You decide who can see your journal.' });
  if (Cloud.mode() != 'in') return head + `<div class="grp"><p class="row note-t">Sign in with Google (Settings, Account) to share a track record or to let support help you. Without an account your journal never leaves this device.</p></div>`;
  const o = PV.o, sh = PV.share, on = !!sh, fd = ms => new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const supOn = PV.sup > Date.now();
  const opt = (k, label, small) => `<div class="row"><span class="row-t"><b>${label}</b><small>${small}</small></span>${sw(o[k], 'pvopt', label, 'data-v="' + k + '"')}</div>`;
  const stale = on && sh.data && Date.now() - (sh.data.u || 0) > 36e5;
  return head + `${PV.loaded ? '' : '<p class="foot center">Loading your sharing settings…</p>'}${PV.err ? `<p class="foot center loss" role="alert">${esc(PV.err)}</p>` : ''}
   <h3 class="cap">Share my track record</h3>
   <div class="grp">
    <div class="row"><label class="row-l" for="pv_n">Name shown</label><input id="pv_n" class="row-in" value="${esc(o.name)}" maxlength="30" placeholder="A Kiroku trader" autocomplete="off"></div>
    <div class="row seg-row">${seg('Period', [['0', 'All time'], ['90', '90 days'], ['30', '30 days']], String(o.days), 'pvdays', 'full')}</div>
    <div class="row seg-row">${seg('Link lasts', [['7', '7 days'], ['30', '30 days'], ['0', 'No expiry']], String(o.exp), 'pvexp', 'full')}</div>
    ${opt('curve', 'Equity curve', 'A line of your results in R')}${opt('score', 'Rules followed score', 'Your average score')}${opt('streak', 'Win streaks', 'Current and best')}${opt('pairs', 'Best pairs', 'Instruments with 3 or more trades')}
   </div>
   <p class="foot">The link always shows trades, win rate, average and total R. It never shows balances, money amounts, notes or screenshots. Anyone with the link can see it; nobody can search for it.</p>
   ${on ? `<div class="grp"><div class="row"><span class="row-t"><b>Your link is live</b><small>${sh.data && sh.data.exp ? 'Expires ' + fd(sh.data.exp) : 'No expiry'} · updated ${sh.data && sh.data.u ? fd(sh.data.u) : ''}</small></span></div>
     <div class="row"><input class="row-in" readonly value="${esc(shareUrl(sh.token))}" aria-label="Your track record link" data-sel></div></div>
     <div style="display:flex;gap:8px;margin:12px 0"><button type="button" class="btn" data-a="pvcopy">${ic('content_copy')} Copy link</button><button type="button" class="btn g" data-a="pvshare" ${PV.busy ? 'disabled' : ''}>${ic('refresh')} ${stale ? 'Update now' : 'Update'}</button></div>
     <button type="button" class="btn g d wide" data-a="pvstop" ${PV.busy ? 'disabled' : ''}>${ic('cancel')} Stop sharing</button>`
   : `<button type="button" class="btn wide" data-a="pvshare" ${PV.busy ? 'disabled' : ''}>${ic('ios_share')} ${PV.busy ? 'Creating…' : 'Create my link'}</button>`}
   <h3 class="cap">Kiroku support</h3>
   <div class="grp"><div class="row"><span class="row-t"><b>Let support view my journal</b><small>${supOn ? 'Open until ' + fd(PV.sup) : 'Off. Kiroku staff cannot read your journal.'}</small></span>${sw(supOn, 'pvsup', 'Let Kiroku support view my journal')}</div></div>
   <p class="foot">Only turn this on if you asked support for help. It lasts ${SUP_DAYS} days or until you turn it off, and every time someone opens your journal it is written to the list below. Staff otherwise see only your name, email, when you joined and last opened Kiroku, how many trades you have and your app version.</p>
   <h3 class="cap">Who opened my journal</h3>
   <div class="grp">${PV.log.length ? PV.log.map(e => `<div class="row"><span class="row-t"><b>${esc(e.by || 'Kiroku support')}</b><small>${fd(e.t)}</small></span></div>`).join('') : '<p class="row note-t">Nobody has opened your journal.</p>'}</div>`;
}
async function privacyLoad(force) {
  if (Cloud.mode() != 'in' || (PV.loaded && !force)) return;
  try {
    const [sh, sup, log] = await Promise.all([Cloud.share.get(), Cloud.support.state(), Cloud.support.log()]);
    PV.share = sh; PV.sup = sup; PV.log = log; PV.err = ''; PV.loaded = 1;
    if (sh && sh.data) { const d = sh.data; Object.assign(PV.o, { name: d.name || '', days: d.days || 0, exp: d.exp ? (Math.round((d.exp - (d.t || d.u || Date.now())) / 864e5) <= 7 ? 7 : 30) : 0, curve: d.show && d.show.curve ? 1 : 0, score: d.show && d.show.score ? 1 : 0, streak: d.show && d.show.streak ? 1 : 0, pairs: d.show && d.show.pairs ? 1 : 0 }) }
  } catch (e) { PV.err = 'Could not load your sharing settings. Check your connection and try again.' }
  if (ROUTE.sub == 'privacy' && !SH.length) render({ anim: 'none' });
}
async function privacyPublish() {
  PV.busy = 1; PV.err = ''; render({ anim: 'none' });
  try {
    const o = PV.o, now = Date.now(), token = PV.share ? PV.share.token : randToken(), snap = trackSnap(o);
    const data = { uid: '', t: PV.share && PV.share.data ? PV.share.data.t || now : now, u: now, exp: o.exp ? now + o.exp * 864e5 : 0, name: o.name.trim().slice(0, 30), days: o.days, show: { curve: !!o.curve, score: !!o.score, streak: !!o.streak, pairs: !!o.pairs }, ...snap };
    data.uid = Cloud.info().user.uid;
    await Cloud.share.publish(token, data); PV.share = { token, data }; toast(PV.share ? 'Your link is live' : 'Link created');
  } catch (e) { PV.err = 'Could not publish. Check your connection, and that sharing is switched on for this project.' }
  PV.busy = 0; render({ anim: 'none' });
}
async function privacyStop() { PV.busy = 1; render({ anim: 'none' }); try { await Cloud.share.stop(); PV.share = null; toast('Sharing stopped. The link no longer works.') } catch (e) { PV.err = 'Could not stop sharing. Try again.' } PV.busy = 0; render({ anim: 'none' }) }
async function privacySupport(el) {
  const until = PV.sup > Date.now() ? 0 : Date.now() + SUP_DAYS * 864e5;
  try { await Cloud.support.set(until); PV.sup = until; toast(until ? 'Support can view your journal for ' + SUP_DAYS + ' days' : 'Support access is off') } catch (e) { PV.err = 'Could not change support access. Try again.' }
  render({ anim: 'none' });
}
document.addEventListener('input', e => { if (e.target.id == 'pv_n') PV.o.name = e.target.value });
const POST_PREV = POST.settings;
POST.settings = function (m, r) { POST_PREV && POST_PREV(m, r); if (r.sub == 'privacy') { if (!PV.loaded) privacyLoad(); else if (PV.share && PV.share.data && Date.now() - (PV.share.data.u || 0) > 864e5 && !PV.busy) { PV.share.data.u = Date.now(); privacyPublish() } } };

document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('input[data-sel]')) e.target.select() });

/* Sign in with an emailed 6-digit code */
function emailSheet(done) {
  let step = 0, em = '', busy = 0, msg = '', left = 0, tm = 0;
  const post = async (path, body) => { const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); let j = {}; try { j = await r.json() } catch (e) { } return { ok: r.ok, status: r.status, j } };
  const html = () => sheetBar('Sign in with email', '') + `<div class="sh-scroll"><div class="sh-in">${step == 0
    ? `<p class="foot" style="margin:4px 16px 14px">We will email you a 6-digit code. No password to remember.</p><div class="grp"><label class="row"><span class="row-l">Email</span><input id="el_e" class="row-in" type="email" inputmode="email" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="name@example.com" value="${esc(em)}"></label></div><button type="button" class="btn wide" id="el_send" ${busy ? 'disabled' : ''}>${busy ? 'Sending…' : 'Send code'}</button>`
    : `<p class="foot" style="margin:4px 16px 14px">We sent a 6-digit code to <b>${esc(em)}</b>. It lasts 10 minutes.</p><div class="grp"><label class="row"><span class="row-l">Code</span><input id="el_c" class="row-in" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" placeholder="123456"></label></div><button type="button" class="btn wide" id="el_ok" ${busy ? 'disabled' : ''}>${busy ? 'Checking…' : 'Sign in'}</button><div style="display:flex;justify-content:space-between;margin-top:6px"><button type="button" class="lnk" id="el_re" ${left > 0 || busy ? 'disabled' : ''}>${left > 0 ? 'Resend in ' + left + 's' : 'Resend code'}</button><button type="button" class="lnk" id="el_chg">Use a different email</button></div>`}
    <p class="err" id="el_err" role="alert">${esc(msg)}</p></div></div>`;
  const el = sheet({ cls: 'form short', label: 'Sign in with email', html: html(), onClose: () => clearInterval(tm) });
  const draw = () => { setSheet(el, html()); const f = $('#el_c', el) || $('#el_e', el); f && f.focus() };
  const tick = () => { left = 45; clearInterval(tm); tm = setInterval(() => { left = Math.max(0, left - 1); const b = $('#el_re', el); if (b) { b.textContent = left > 0 ? 'Resend in ' + left + 's' : 'Resend code'; b.disabled = left > 0 } if (left <= 0) clearInterval(tm) }, 1000) };
  async function send() {
    const v = ($('#el_e', el) ? $('#el_e', el).value : em).trim().toLowerCase(); em = v;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { msg = 'Enter a valid email address.'; return draw() }
    busy = 1; msg = ''; draw();
    const r = await post('/api/login-code', { email: v }).catch(() => ({ ok: false, status: 0, j: {} }));
    busy = 0;
    if (r.ok) { step = 1; msg = ''; tick() }
    else msg = r.status == 429 ? (r.j.retry ? 'Wait ' + r.j.retry + ' seconds, then ask again.' : 'Too many codes. Try again later.') : r.status == 400 ? 'Enter a valid email address.' : r.status == 503 ? 'Email sign-in is not available yet.' : 'Could not send the code. Check your connection and try again.';
    draw();
  }
  async function verify() {
    const c = ($('#el_c', el) || {}).value || ''; if (!/^\d{6}$/.test(c.trim())) { msg = 'Enter the 6 digits from the email.'; return draw() }
    busy = 1; msg = ''; draw();
    const r = await post('/api/login-verify', { email: em, code: c.trim() }).catch(() => ({ ok: false, status: 0, j: {} }));
    if (r.ok && r.j.token) {
      try { await Cloud.signInWithToken(r.j.token); closeAll(() => { toast(Cloud.report().msg || 'Signed in', { ms: 4200 }); if (done) done(); else { lsSet(OBK, '1'); hideFlow(); render({ anim: 'none' }) } }); return }
      catch (e) { busy = 0; msg = Cloud.errMsg(e); return draw() }
    }
    busy = 0;
    msg = r.status == 401 ? 'That code did not match. Check it and try again.' : r.status == 410 ? 'That code expired. Send a new one.' : r.status == 429 ? 'Too many tries. Send a new code.' : r.status == 403 ? 'This account has been disabled. Contact support if you think this is a mistake.' : 'Could not sign you in. Try again.';
    if (r.status == 410 || r.status == 429) { step = 0 } draw();
  }
  el.addEventListener('click', e => {
    const id = e.target.closest('button') && e.target.closest('button').id;
    if (id == 'el_send') send(); else if (id == 'el_ok') verify();
    else if (id == 'el_re') { step = 0; send() } else if (id == 'el_chg') { step = 0; msg = ''; draw() }
  });
  el.addEventListener('input', e => { if (e.target.id == 'el_c') { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); if (e.target.value.length == 6) verify() } });
  el.addEventListener('keydown', e => { if (e.key == 'Enter') { e.preventDefault(); step == 0 ? send() : verify() } });
  setTimeout(() => { const f = $('#el_e', el); f && f.focus() }, 350);
}
