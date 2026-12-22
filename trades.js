'use strict';
/* Kiroku trades: add / edit trade, trade detail, missed trades, add menu, watch item editor, deletes with Undo. */
let D = null, X = null, WD = null;
const EMO = ['Calm', 'Confident', 'Anxious', 'FOMO', 'Revenge', 'Bored', 'Tired'];
const WHY = ['Hesitated', "Wasn't at my screen", 'Afraid after a loss', "Didn't meet my rules", 'Daily limit reached', 'Distracted', 'Other'];
const RES = [['win', 'Win', 'w'], ['loss', 'Loss', 'l'], ['be', 'Breakeven', '']];
const mR = m => m.res == 'win' ? Math.abs(+m.r || 0) : m.res == 'loss' ? -(Math.abs(+m.r) || 1) : 0;
const mShow = m => m.res == 'unk' || (m.res == 'win' && !(+m.r)) ? '—' : fR(mR(m));
const mTag = m => m.res == 'win' ? ['Would have won', 'win'] : m.res == 'loss' ? ['Would have lost', 'loss'] : ['Unsure', 'mute'];
const resTag = t => t.result == 'win' ? ['Win', 'win'] : t.result == 'loss' ? ['Loss', 'loss'] : ['Breakeven', 'mute'];
function recentInstr() {
  const seen = [], add = s => { s = (s || '').trim(); if (s && !seen.includes(s)) seen.push(s) };
  [...S.trades].sort((a, b) => b.ts - a.ts).forEach(t => add(t.instr)); S.miss.forEach(m => add(m.instr)); S.watch.forEach(w => add(w.sym));
  return seen.slice(0, 5);
}
function fieldErr(id, msg, focus) {
  const e = $('#' + id); if (!e) return; e.textContent = msg;
  const f = focus && (focus == 'seg' ? $('.seg button', e.previousElementSibling) : $('#' + focus));
  (f || e).scrollIntoView({ block: 'center', behavior: RM.matches ? 'auto' : 'smooth' }); f && f.focus({ preventScroll: true });
}
const clearErr = () => $$('.err').forEach(e => { e.textContent = '' });

/* ---------- add menu (centre +) ---------- */
function addMenu() {
  const r = (a, i, t, s) => `<button type="button" class="row link" data-a="${a}"><span class="tile">${ic(i)}</span><span class="row-t"><b>${t}</b><small>${s}</small></span>${ic('chevron_right', 'row-ch')}</button>`;
  sheet({ cls: 'action', label: 'Add', html: `<div class="sh-grab" aria-hidden="true"></div><div class="sh-bar"><span class="ib-sp"></span><h2>Add</h2><button type="button" class="ib" data-a="x" aria-label="Close">${ic('close')}</button></div>
  <div class="sh-scroll"><div class="sh-in"><div class="grp">${r('add', 'edit_note', 'New trade', 'Log a trade against your rules')}${r('addmiss', 'visibility_off', 'Missed trade', 'A setup you saw but didn’t take')}${r('addwatch', 'add_alert', 'Watch a setup', 'Get a reminder to check in')}</div></div></div>` });
}

/* ---------- add / edit trade ---------- */
function limitWhy(n) {
  const ts = S.trades.filter(t => t.date == ymd(new Date())).sort((a, b) => a.ts - b.ts), R = sum(ts.map(t => t.r || 0)); let c = 0;
  for (let i = ts.length - 1; i >= 0 && ts[i].result == 'loss'; i--) c++;
  return n >= S.limit ? `You’ve taken ${n} of ${S.limit} trades today.` : S.maxLoss && R <= -S.maxLoss ? `You’re at ${fR(R)} today, your max daily loss.` : S.maxCL && c >= S.maxCL ? `That’s ${c} losses in a row, your limit.` : '';
}
function openAdd(force, pre, wid) {
  const td = ymd(new Date()), n = S.trades.filter(t => t.date == td).length, why = limitWhy(n);
  if (why && !force) return ask({ title: 'Pause here', msg: why + ' Your job is done for today. Protect the account. Log another trade only if you really need to.', ok: 'Log anyway', cancel: 'Stay disciplined', onOk: () => openAdd(1, pre, wid) });
  const A = S.accs.filter(a => !a.arch);
  if (!A.length || !S.strats.length) return toast('Add an account and a strategy in Settings first');
  const L = S.last || {};
  D = { acc: A.some(a => a.id == L.acc) ? L.acc : A[0].id, st: strat(L.st) ? L.st : S.strats[0].id, chk: {}, res: '', instr: pre || L.instr || '', r: '', pnl: '', notes: '', b: null, a: null, when: dtl(Date.now()), side: '', emo: [], e: '', s: '', x: '', ovr: (force && why) ? 1 : 0, wid: wid || '' };
  const WI = wid && S.watch.find(x => x.id == wid); if (WI) { D.side = WI.dir || ''; D.b = img(WI.id, 'w') || null; if (D.b) D._more = 1 }
  drawAdd(true);
}
function editTrade(id) {
  const t = S.trades.find(x => x.id == id), st = t && strat(t.st); if (!st) return toast('The original strategy was deleted');
  const ok = {}; t.rules.forEach(r => ok[r.t] = r.ok); const c = {}; st.rules.forEach(r => c[r.id] = !!ok[r.t]);
  D = { edit: id, acc: t.acc, st: t.st, chk: c, res: t.result, instr: t.instr, r: t.r, pnl: t.pnl, notes: t.notes, b: img(id, 'b'), a: img(id, 'a'), when: dtl(t.ts), side: t.side || '', emo: [...(t.emo || [])], e: t.e ?? '', s: t.s ?? '', x: t.x ?? '', ovr: t.ovr || 0 };
  drawAdd(true);
}
function aScore() { const rs = strat(D.st).rules.filter(r => r.on), T = sum(rs.map(r => r.w || 1)); return T ? sum(rs.filter(r => D.chk[r.id]).map(r => r.w || 1)) / T * 100 : 100 }
function addHtml() {
  const A = S.accs.filter(a => !a.arch), st = strat(D.st), rs = st.rules.filter(r => r.on), rc = recentInstr(), opt = (arr, cur, f) => arr.map(a => `<option value="${a.id}" ${cur == a.id ? 'selected' : ''}>${esc(f(a))}</option>`).join('');
  const more = D.emo.length || D.notes || D.b || D.a || D._more;
  const shot = (k, l) => D[k] ? `<div class="shot"><img src="${D[k]}" alt="${l} chart"><button type="button" class="ib sm x" data-a="rmimg" data-k="${k}" aria-label="Remove ${l.toLowerCase()} chart">${ic('close')}</button></div>`
    : `<label class="shot add"><input type="file" accept="image/png,image/jpeg,image/webp" data-f="${k}" class="vis-h">${ic('add_photo_alternate')}<span>Upload ${l.toLowerCase()} chart</span></label>`;
  return sheetBar(D.edit ? 'Edit trade' : 'New trade', `<button type="button" class="btn sm" data-a="save" id="f_save" ${D.instr.trim() ? '' : 'disabled'}>Save</button>`) + `<div class="sh-scroll"><div class="sh-in">
  <div class="grp">
   <label class="row"><span class="row-l">Instrument</span><input id="f_i" class="row-in" value="${esc(D.instr)}" placeholder="XAUUSD" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done"></label>
   ${rc.length ? `<div class="chips pad" role="group" aria-label="Recent instruments">${rc.map(s => `<button type="button" class="chip" data-a="rinstr" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
   <div class="row"><span class="row-l">Direction</span>${seg('Direction', [['long', 'Long'], ['short', 'Short']], D.side, 'side', 'sm')}</div>
   <label class="row pick-row"><span class="row-l">When</span><span class="row-v" id="f_wv">${esc(fmtWhen(D.when))}</span>${ic('keyboard_arrow_down', 'row-ch')}<input id="f_t" class="pick" type="datetime-local" value="${esc(D.when)}" max="${dtl(Date.now())}"></label>
   ${A.length > 1 ? `<label class="row"><span class="row-l">Account</span><select id="f_a" class="row-in">${opt(A, D.acc, a => a.name)}</select></label>` : ''}
   ${S.strats.length > 1 ? `<label class="row"><span class="row-l">Strategy</span><select id="f_st" class="row-in">${opt(S.strats, D.st, a => a.name)}</select></label>` : ''}
  </div><p class="err" id="e_when" role="alert"></p>
  <h3 class="cap">Result</h3>
  <div class="grp"><div class="row seg-row">${seg('Result', RES, D.res, 'res', 'full')}</div>
   <div class="chips pad fl-rq" role="group" aria-label="Quick result in R">${[-1, 1, 2, 3, 5].map(v => `<button type="button" class="chip${D.r !== '' && D.res == (v < 0 ? 'loss' : 'win') && Math.abs(+D.r) == Math.abs(v) ? ' on' : ''}" aria-pressed="${D.r !== '' && D.res == (v < 0 ? 'loss' : 'win') && Math.abs(+D.r) == Math.abs(v)}" data-a="rq" data-v="${v}">${v > 0 ? '+' : '−'}${Math.abs(v)}R</button>`).join('')}</div>
   <label class="row"><span class="row-l">R multiple</span><input id="f_r" class="row-in" type="number" step="any" inputmode="decimal" value="${esc(D.r)}" placeholder="e.g. 4"></label>
   <label class="row"><span class="row-l">P&amp;L ($)</span><input id="f_p" class="row-in" type="number" step="any" inputmode="decimal" value="${esc(D.pnl)}" placeholder="e.g. 200"></label></div>
  <p class="err" id="e_res" role="alert"></p>
  <p class="foot">R is what you risked on the trade: +2R means you made twice that, −1R means you lost it. Enter R or P&amp;L and the other is worked out from your balance and risk.</p>
  <div class="cap-r"><h3 class="cap">Before entry</h3><b class="score" id="sc" data-v="${Math.round(aScore())}">${Math.round(aScore())}%</b></div>
  <div class="grp" role="group" aria-label="Rules to check before entry">${rs.length ? rs.map(r => `<button type="button" class="row chk${D.chk[r.id] ? ' on' : ''}" role="checkbox" aria-checked="${!!D.chk[r.id]}" data-a="chk" data-v="${r.id}"><i class="cb">${ic('check')}</i><span class="row-l">${esc(r.t)}</span></button>`).join('') : '<p class="row mute">No active rules for this strategy. Add some in Settings.</p>'}</div>
  <h3 class="cap">Charts</h3><div class="shots">${shot('b', 'Before')}${shot('a', 'After')}</div>
  <p class="foot">Upload screenshots from your gallery or camera. They stay on this device.</p>
  <details class="more" id="f_more" ${more ? 'open' : ''}><summary class="row row-sum"><span class="row-l">More details</span><span class="row-v mute">Feelings and notes</span>${ic('keyboard_arrow_down', 'row-ch')}</summary>
   <h3 class="cap">How did you feel?</h3><div class="chips pad0" role="group" aria-label="Feelings">${EMO.map((e, i) => `<button type="button" class="chip${D.emo.includes(e) ? ' on' : ''}" aria-pressed="${D.emo.includes(e)}" data-a="emo" data-v="${i}">${e}</button>`).join('')}</div>
   <h3 class="cap">Notes</h3><div class="grp"><textarea id="f_n" class="area" aria-label="Notes" placeholder="What happened?">${esc(D.notes)}</textarea></div>
  </details></div></div>`;
}
function drawAdd(first) {
  const html = addHtml();
  if (first) sheet({ cls: 'form', label: D.edit ? 'Edit trade' : 'New trade', html, guard: () => D && D._dirty, blocked: () => ask({ title: 'Discard this trade?', msg: 'What you entered won’t be saved.', ok: 'Discard', tone: 'd', cancel: 'Keep editing', onOk: () => { D._dirty = 0; closeTop() } }), onClose: () => { D = null } });
  else setSheet(SH[SH.length - 1].el, html);
}
function saveTrade() {
  if (!D || D._saved) return;
  const d = D, a = acc(d.acc), st = strat(d.st), rs = st.rules.filter(r => r.on); clearErr();
  if (!d.instr.trim()) return $('#f_i').focus();
  const tv = new Date(d.when).getTime();
  if (isNaN(tv)) return fieldErr('e_when', 'Choose a date and time.', 'f_t');
  if (tv > Date.now() + 6e4) return fieldErr('e_when', 'That time is in the future.', 'f_t');
  let r = d.r === '' ? null : +d.r, p = d.pnl === '' ? null : +d.pnl, res = d.res;
  if (r == null && p == null && d.e !== '' && d.s !== '' && d.x !== '') { const E = +d.e, Sx = +d.s, Xx = +d.x, sd = d.side || (Sx < E ? 'long' : 'short'), den = sd == 'long' ? E - Sx : Sx - E; if (den > 0) r = (sd == 'long' ? Xx - E : E - Xx) / den }
  const unit = unitFor(a, d.edit);
  if (!res) { if (r != null || p != null) { const v = r != null ? r : p; res = v > 0 ? 'win' : v < 0 ? 'loss' : 'be' } else return fieldErr('e_res', 'Choose Win, Loss or Breakeven, or enter R or P&L.', 'seg') }
  if (r == null && p != null && unit) r = p / unit; if (p == null && r != null && unit) p = r * unit;
  const sg = res == 'win' ? 1 : res == 'loss' ? -1 : 0; r = sg ? sg * Math.abs(r || 0) : 0; p = sg ? sg * Math.abs(p || 0) : 0;
  d._saved = 1;
  const old = d.edit && S.trades.find(x => x.id == d.edit), id = old ? old.id : uid(), dd = ymd(new Date(tv)), sc = aScore();
  const oldCopy = old ? JSON.parse(JSON.stringify(old)) : null, oldImg = old ? { b: img(id, 'b'), a: img(id, 'a') } : null;
  const t = { id, ts: tv, date: dd, side: d.side || '', e: d.e, s: d.s, x: d.x, emo: d.emo || [], ovr: (d.ovr && dd == ymd(new Date())) ? 1 : 0, acc: d.acc, st: d.st, sname: st.name, instr: d.instr.trim().toUpperCase(), result: res, r, pnl: p, notes: d.notes.trim(), score: sc, rules: rs.map(x => ({ t: x.t, ok: !!d.chk[x.id], w: x.w || 1 })), b: !!d.b, a: !!d.a };
  let imgFail = false; ['b', 'a'].forEach(k => { if (d[k]) { if (!lsSet('tht_img_' + id + k, d[k])) imgFail = true } else lsDel('tht_img_' + id + k) });
  if (imgFail) { t.b = !!img(id, 'b'); t.a = !!img(id, 'a') }
  if (old) S.trades[S.trades.indexOf(old)] = t; else { S.last = { acc: d.acc, st: d.st, instr: t.instr }; S.trades.push(t) }
  if (d.wid) { const w = S.watch.find(x => x.id == d.wid); if (w) w.done = 1 }
  save(); tapBuzz();
  const goT = !['today', 'journal'].includes(ROUTE.v), isEdit = !!old;
  d._dirty = 0;
  closeAll(() => {
    if (goT) nav('/today'); else render({ anim: 'none' });
    const tdt = S.trades.filter(x => x.date == ymd(new Date())), dayTxt = dd == ymd(new Date()) ? ` · today ${tdt.length} of ${S.limit} (${fR(sum(tdt.map(x => x.r || 0)))})` : '';
    toast(`${isEdit ? 'Trade updated' : 'Trade saved'} · ${fR(r)} · rules ${Math.round(sc)}%${dayTxt}${imgFail ? ' · a chart was too large to keep' : ''}`, {
      undo() {
        if (isEdit) { S.trades[S.trades.findIndex(x => x.id == id)] = oldCopy; ['b', 'a'].forEach(k => oldImg[k] ? lsSet('tht_img_' + id + k, oldImg[k]) : lsDel('tht_img_' + id + k)) }
        else { S.trades = S.trades.filter(x => x.id != id); ['b', 'a'].forEach(k => lsDel('tht_img_' + id + k)) }
        save(); render({ anim: 'none' });
      }
    });
  });
}
function unitFor(a, ex) { const base = S.eqRisk ? a.bal + sum(S.trades.filter(t => t.acc == a.id && t.id != ex).map(t => t.pnl || 0)) : a.bal; return Math.max(0, base) * a.risk / 100 }

/* ---------- trade detail ---------- */
function tradeBits(t) {
  return [t.side ? (t.side == 'long' ? 'Long' : 'Short') : '', t.e !== '' && t.e != null ? 'Entry ' + esc(t.e) : '', t.s !== '' && t.s != null ? 'Stop ' + esc(t.s) : '', t.x !== '' && t.x != null ? 'Exit ' + esc(t.x) : ''].filter(Boolean).join(' · ');
}
function detail(id) {
  const t = S.trades.find(x => x.id == id); if (!t) return;
  const [rt, c] = resTag(t), B = t.b && img(id, 'b'), A2 = t.a && img(id, 'a'), bits = tradeBits(t);
  const row = (l, v) => `<div class="row"><span class="row-l mute">${l}</span><span class="row-v">${v}</span></div>`;
  sheet({ cls: 'form', label: 'Trade details', html: sheetBar(t.instr || 'Trade', `<button type="button" class="btn sm g" data-a="edit" data-id="${id}">Edit</button>`) + `<div class="sh-scroll"><div class="sh-in">
   <section class="dh"><div class="dh-l"><span class="tag ${c}">${rt}</span><p class="mute">${esc(new Date(t.ts).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}</p></div><div class="dh-r ${c}">${fR(t.r || 0)}</div></section>
   <div class="grp">${row('P&amp;L', `<span class="${c}">${fM(t.pnl || 0)}</span>`)}${row('Rules followed', Math.round(t.score) + '%')}${S.strats.length > 1 || !t.sname ? row('Strategy', esc(t.sname)) : ''}${S.accs.length > 1 ? row('Account', esc(acc(t.acc).name)) : ''}${bits ? row('Details', bits) : ''}${(t.emo || []).length ? row('Felt', t.emo.map(esc).join(', ')) : ''}${t.ovr ? `<div class="row"><span class="row-l amb">${ic('warning')} Logged after hitting a daily limit</span></div>` : ''}</div>
   <h3 class="cap">Rules</h3><div class="grp">${t.rules.length ? t.rules.map(r => `<div class="row"><span class="row-ic ${r.ok ? 'win' : 'loss'}">${ic(r.ok ? 'check_circle' : 'cancel', 'fill')}</span><span class="row-l">${esc(r.t)}</span><span class="row-v ${r.ok ? 'win' : 'loss'}">${r.ok ? 'Followed' : 'Skipped'}</span></div>`).join('') : '<p class="row mute">No rules were active for this trade.</p>'}</div>
   ${B || A2 ? `<h3 class="cap">Charts</h3><div class="shots">${B ? `<figure class="shot"><img src="${B}" alt="Before chart"><figcaption>Before</figcaption></figure>` : ''}${A2 ? `<figure class="shot"><img src="${A2}" alt="After chart"><figcaption>After</figcaption></figure>` : ''}</div>` : ''}
   ${t.notes ? `<h3 class="cap">Notes</h3><div class="grp"><p class="row note-t">${esc(t.notes)}</p></div>` : ''}
   <button type="button" class="btn g d wide" data-a="del" data-id="${id}">${ic('delete')} Delete trade</button></div></div>` });
}
function delTrade(id) {
  const t = S.trades.find(x => x.id == id); if (!t) return;
  const im = { b: img(id, 'b'), a: img(id, 'a') };
  closeAll(() => {
    S.trades = S.trades.filter(x => x.id != id); ['b', 'a'].forEach(k => lsDel('tht_img_' + id + k)); save(); render({ anim: 'none' });
    toast('Trade deleted', { undo() { S.trades.push(t); ['b', 'a'].forEach(k => im[k] && lsSet('tht_img_' + id + k, im[k])); save(); render({ anim: 'none' }) } });
  });
}

/* ---------- missed trades ---------- */
function openMiss(id, pre, wid) {
  const o = id && S.miss.find(m => m.id == id), L = S.last || {};
  X = o ? { ...o, why: [...(o.why || [])], img: img(id, 'm') || null, edit: 1 } : { id: uid(), dir: 'long', date: ymd(new Date()), st: strat(L.st) ? L.st : (S.strats[0] || {}).id, res: 'unk', r: '', why: [], notes: '', instr: pre || '', img: null, wid: wid || '' };
  const WI = !o && wid && S.watch.find(x => x.id == wid); if (WI) { X.dir = WI.dir || 'long'; X.img = img(WI.id, 'w') || null }
  drawMiss(true);
}
function missHtml() {
  const x = X;
  return sheetBar(x.edit ? 'Edit missed trade' : 'Missed trade', `<button type="button" class="btn sm" data-a="msave" id="m_save" ${x.instr.trim() ? '' : 'disabled'}>Save</button>`) + `<div class="sh-scroll"><div class="sh-in">
  <div class="grp">
   <label class="row"><span class="row-l">Instrument</span><input id="m_i" class="row-in" value="${esc(x.instr)}" placeholder="XAUUSD" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false"></label>
   <div class="row"><span class="row-l">Direction</span>${seg('Direction', [['long', 'Long'], ['short', 'Short']], x.dir, 'mdir', 'sm')}</div>
   <label class="row"><span class="row-l">Date</span><input id="m_d" class="row-in" type="date" value="${esc(x.date)}" max="${ymd(new Date())}"></label>
   ${S.strats.length > 1 ? `<label class="row"><span class="row-l">Strategy</span><select id="m_st" class="row-in">${S.strats.map(s => `<option value="${s.id}" ${x.st == s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>` : ''}</div>
  <h3 class="cap">If you had taken it</h3>
  <div class="grp"><div class="row seg-row">${seg('Outcome if taken', [['win', 'Win', 'w'], ['loss', 'Loss', 'l'], ['unk', 'Unsure', '']], x.res, 'mres', 'full')}</div>
   <label class="row"><span class="row-l">Result in R</span><input id="m_r" class="row-in" type="number" step="any" inputmode="decimal" value="${esc(x.r)}" placeholder="${x.res == 'loss' ? '-1' : 'e.g. 4'}"></label></div>
  <h3 class="cap">Why didn’t you take it?</h3><div class="chips pad0" role="group" aria-label="Reasons">${WHY.map((w, i) => `<button type="button" class="chip${x.why.includes(w) ? ' on' : ''}" aria-pressed="${x.why.includes(w)}" data-a="mwhy" data-v="${i}">${esc(w)}</button>`).join('')}</div>
  <h3 class="cap">Chart</h3>${x.img ? `<div class="shot wide-shot"><img src="${x.img}" alt="Chart screenshot"><button type="button" class="ib sm x" data-a="mrmimg" aria-label="Remove chart">${ic('close')}</button></div>` : `<label class="shot add wide-shot"><input type="file" accept="image/png,image/jpeg,image/webp" data-mf class="vis-h">${ic('add_photo_alternate')}<span>Upload chart screenshot</span></label>`}
  <h3 class="cap">Notes</h3><div class="grp"><textarea id="m_n" class="area" aria-label="Notes" placeholder="What was going on? What will you do differently?">${esc(x.notes)}</textarea></div>
  <p class="foot">A setup you saw but didn’t take. Capture what happened while it’s fresh.</p></div></div>`;
}
function drawMiss(first) {
  const html = missHtml();
  if (first) sheet({ cls: 'form', label: X.edit ? 'Edit missed trade' : 'Missed trade', html, guard: () => X && X._dirty, blocked: () => ask({ title: 'Discard this entry?', msg: 'What you entered won’t be saved.', ok: 'Discard', tone: 'd', cancel: 'Keep editing', onOk: () => { X._dirty = 0; closeTop() } }), onClose: () => { X = null } });
  else setSheet(SH[SH.length - 1].el, html);
}
function saveMiss() {
  const x = X; if (!x || x._saved) return; if (!x.instr.trim()) return $('#m_i').focus();
  x._saved = 1;
  const rec = { id: x.id, ts: x.ts || Date.now(), date: x.date || ymd(new Date()), instr: x.instr.trim().toUpperCase(), dir: x.dir, st: x.st, sname: (strat(x.st) || {}).name || '', res: x.res, r: x.r, why: x.why, notes: x.notes.trim(), img: !!x.img };
  const oldRec = S.miss.find(m => m.id == x.id), oldCopy = oldRec ? JSON.parse(JSON.stringify(oldRec)) : null, oldImg = oldRec ? img(x.id, 'm') : null;
  if (x.img) { if (!lsSet('tht_img_' + x.id + 'm', x.img)) { rec.img = false; toast('That chart is too large to keep') } } else lsDel('tht_img_' + x.id + 'm');
  const i = S.miss.findIndex(m => m.id == x.id); i >= 0 ? S.miss[i] = rec : S.miss.push(rec);
  if (x.wid) { const w = S.watch.find(w => w.id == x.wid); if (w) w.done = 1 }
  save(); x._dirty = 0; U.jt = 'miss';
  closeAll(() => {
    nav('/journal', { force: true, anim: 'none' });
    toast(oldCopy ? 'Missed trade updated' : 'Saved to Missed', { undo() { if (oldCopy) { S.miss[S.miss.findIndex(m => m.id == rec.id)] = oldCopy; oldImg ? lsSet('tht_img_' + rec.id + 'm', oldImg) : lsDel('tht_img_' + rec.id + 'm') } else { S.miss = S.miss.filter(m => m.id != rec.id); lsDel('tht_img_' + rec.id + 'm') } save(); render({ anim: 'none' }) } });
  });
}
function mdetail(id) {
  const m = S.miss.find(x => x.id == id); if (!m) return; const [t, c] = mTag(m), im = img(id, 'm');
  const row = (l, v) => `<div class="row"><span class="row-l mute">${l}</span><span class="row-v">${v}</span></div>`;
  sheet({ cls: 'form', label: 'Missed trade details', html: sheetBar(m.instr || 'Missed trade', `<button type="button" class="btn sm g" data-a="medit" data-id="${id}">Edit</button>`) + `<div class="sh-scroll"><div class="sh-in">
   ${im ? `<div class="shot wide-shot"><img src="${im}" alt="Chart screenshot"></div>` : ''}
   <section class="dh"><div class="dh-l"><span class="tag ${c}">${t}</span></div><div class="dh-r ${c}">${mShow(m)}</div></section>
   ${(m.why || []).length ? `<h3 class="cap">Why you skipped</h3><div class="chips pad0">${m.why.map(w => `<span class="chip static">${esc(w)}</span>`).join('')}</div>` : ''}
   ${m.notes ? `<h3 class="cap">Notes</h3><div class="grp"><p class="row note-t">${esc(m.notes)}</p></div>` : ''}
   <h3 class="cap">Details</h3><div class="grp">${row('Date', fmtDay(m.date))}${row('Direction', m.dir == 'short' ? 'Short' : 'Long')}${m.sname && S.strats.length > 1 ? row('Strategy', esc(m.sname)) : ''}</div>
   <button type="button" class="btn g d wide" data-a="mdel" data-id="${id}">${ic('delete')} Delete</button></div></div>` });
}
function delMiss(id) {
  const m = S.miss.find(x => x.id == id); if (!m) return; const im = img(id, 'm');
  closeAll(() => {
    S.miss = S.miss.filter(x => x.id != id); lsDel('tht_img_' + id + 'm'); save(); render({ anim: 'none' });
    toast('Missed trade deleted', { undo() { S.miss.push(m); im && lsSet('tht_img_' + id + 'm', im); save(); render({ anim: 'none' }) } });
  });
}

/* ---------- watch item editor ---------- */
/* Quick times: hours from now, then days and weeks at 9:00 in the morning. The same list drives the reminder picker and Snooze. */
const QGROUPS = [
  ['Later today', [['h1', '1 hour'], ['h2', '2 hours'], ['h3', '3 hours'], ['h4', '4 hours'], ['h6', '6 hours'], ['h8', '8 hours'], ['eve', 'This evening']]],
  ['Days', [['morn', 'Tomorrow'], ['d2', 'In 2 days'], ['d3', 'In 3 days'], ['d5', 'In 5 days']]],
  ['Weeks', [['w1', 'In 1 week'], ['w2', 'In 2 weeks'], ['w4', 'In 4 weeks']]]
];
const QLABEL = {}; QGROUPS.forEach(g => g[1].forEach(([v, l]) => { QLABEL[v] = l }));
function quickDue(q) {
  const n = new Date(); let m;
  if ((m = /^h(\d+)$/.exec(q))) return dtl(Date.now() + (+m[1]) * 36e5);
  if (q == 'eve') { const d = new Date(n); d.setHours(18, 0, 0, 0); if (d <= n) d.setHours(21, 0, 0, 0); return d > n ? dtl(d) : dtl(Date.now() + 36e5) }
  let days = 0;
  if (q == 'morn') days = 1; else if ((m = /^d(\d+)$/.exec(q))) days = +m[1]; else if ((m = /^w(\d+)$/.exec(q))) days = (+m[1]) * 7;
  if (days) { const d = new Date(n); d.setDate(d.getDate() + days); d.setHours(9, 0, 0, 0); return dtl(d) }
  return '';
}
function openWatch(id) {
  const w = id && S.watch.find(x => x.id == id);
  WD = w ? { ...w, edit: 1, q: w.due ? 'custom' : 'none', dir: w.dir || '', img: img(w.id, 'w') || null } : { id: uid(), sym: '', note: '', due: '', ts: Date.now(), done: 0, fired: 0, q: 'h1', dir: '', img: null };
  if (!w) WD.due = quickDue('h1');
  drawWatch(true);
}
function watchHtml() {
  const w = WD;
  return sheetBar(w.edit ? 'Edit watch item' : 'Watch a setup', `<button type="button" class="btn sm" data-a="wsave" id="w_save" ${w.sym.trim() ? '' : 'disabled'}>Save</button>`) + `<div class="sh-scroll"><div class="sh-in">
  <div class="grp"><label class="row"><span class="row-l">Symbol</span><input id="w_s" class="row-in" value="${esc(w.sym)}" placeholder="XAUUSD" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false"></label>
   <label class="row"><span class="row-l">Waiting for</span><input id="w_n" class="row-in" value="${esc(w.note)}" placeholder="Asian low sweep"></label>
   <div class="row"><span class="row-l">Direction</span>${seg('Direction', [['', 'Any'], ['long', 'Long'], ['short', 'Short']], w.dir || '', 'wdir', 'sm')}</div></div>
  <h3 class="cap">Picture</h3>${w.img ? `<div class="shot wide-shot"><img src="${w.img}" alt="Setup chart"><button type="button" class="ib sm x" data-a="wrmimg" aria-label="Remove picture">${ic('close')}</button></div>` : `<label class="shot add wide-shot"><input type="file" accept="image/png,image/jpeg,image/webp" data-wf class="vis-h">${ic('add_photo_alternate')}<span>Add a picture of the setup</span></label>`}
  <details class="more qwhen" id="w_more" ${w._qo ? 'open' : ''}><summary class="row row-sum"><span class="row-ic tile">${ic('notifications_active')}</span><span class="row-l">Remind me</span><span class="row-v mute">${esc(w.q == 'none' ? 'No reminder' : w.q == 'custom' ? (w.due ? fmtWhen(w.due) : 'Pick a time') : (QLABEL[w.q] || '') + (w.due ? ' · ' + fmtWhen(w.due) : ''))}</span>${ic('keyboard_arrow_down', 'row-ch')}</summary>
   ${QGROUPS.map(([g, list]) => `<p class="qg">${g}</p><div class="chips pad0" role="radiogroup" aria-label="${g}">${list.map(([v, l]) => `<button type="button" role="radio" aria-checked="${w.q == v}" class="chip${w.q == v ? ' on' : ''}" data-a="wq" data-v="${v}">${l}</button>`).join('')}</div>`).join('')}
   <p class="qg">Or</p><div class="chips pad0" role="radiogroup" aria-label="Other"><button type="button" role="radio" aria-checked="${w.q == 'custom'}" class="chip${w.q == 'custom' ? ' on' : ''}" data-a="wq" data-v="custom">${ic('schedule')} Pick a time</button><button type="button" role="radio" aria-checked="${w.q == 'none'}" class="chip${w.q == 'none' ? ' on' : ''}" data-a="wq" data-v="none">No reminder</button></div>
  </details>
  ${w.q == 'custom' ? `<div class="grp mt"><label class="row pick-row"><span class="row-l">At</span><span class="row-v" id="w_dv">${w.due ? esc(fmtWhen(w.due)) : 'Choose a time'}</span>${ic('keyboard_arrow_down', 'row-ch')}<input id="w_d" class="pick" type="datetime-local" value="${esc(w.due)}"></label></div>` : ''}
  <p class="foot">${w.q == 'none' ? 'No reminder. The item stays on your watchlist until you finish it.' : 'Reminders show on Today and on this list. Device notifications only fire while Kiroku is open.'}</p></div></div>`;
}
function drawWatch(first) {
  const html = watchHtml();
  if (first) sheet({ cls: 'form short', label: WD.edit ? 'Edit watch item' : 'Watch a setup', html, guard: () => WD && WD._dirty, blocked: () => ask({ title: 'Discard this item?', msg: 'What you entered won’t be saved.', ok: 'Discard', tone: 'd', cancel: 'Keep editing', onOk: () => { WD._dirty = 0; closeTop() } }), onClose: () => { WD = null } });
  else setSheet(SH[SH.length - 1].el, html);
}
function saveWatch() {
  const w = WD; if (!w || w._saved) return; const sym = w.sym.trim().toUpperCase(); if (!sym) return $('#w_s').focus();
  if (w.q == 'custom' && !w.due) { $('#w_d').focus(); return toast('Choose a reminder time') }
  w._saved = 1;
  let imgFail = false;
  if (w.img) { if (!lsSet('tht_img_' + w.id + 'w', w.img)) imgFail = true } else lsDel('tht_img_' + w.id + 'w');
  const rec = { id: w.id, sym, note: w.note.trim(), due: w.q == 'none' ? '' : w.due, ts: w.ts, done: w.done || 0, fired: 0, dir: w.dir || '', img: !!img(w.id, 'w') };
  const i = S.watch.findIndex(x => x.id == w.id), was = i >= 0; i >= 0 ? S.watch[i] = rec : S.watch.push(rec);
  save(); w._dirty = 0;
  closeAll(() => { render({ anim: 'none' }); toast((was ? 'Watch item updated' : 'Added to watchlist') + (imgFail ? ' · the picture was too large to keep' : '')); wcheck() });
}

/* Full-screen picture viewer: tap a picture to open it, tap it again to zoom, tap the dark area or press back to close. */
function viewPic(src, label) {
  if (typeof src != 'string' || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(src)) return;
  sheet({ cls: 'view', label: label || 'Picture', html: `<button type="button" class="ib vw-x" data-a="x" aria-label="Close picture">${ic('close')}</button><div class="vw-s"><img class="vw-i" src="${src}" alt="${esc(label || 'Picture')}"></div><p class="vw-h">Tap the picture to zoom</p>` });
}
document.addEventListener('click', e => {
  const z = e.target.closest('.vw-i'); if (z) { z.parentElement.classList.toggle('z'); return }
  if (e.target.classList && e.target.classList.contains('vw-s')) { closeTop(); return }
  const b = e.target.closest('.wc-pic, .shot:not(.add) img'); if (!b) return;
  const im = b.tagName == 'IMG' ? b : b.querySelector('img'); if (!im) return;
  if (b.closest('dialog.view')) return;
  e.preventDefault(); viewPic(im.getAttribute('src'), im.getAttribute('alt'));
});
