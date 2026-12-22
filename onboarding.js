'use strict';
/* Kiroku onboarding: a short first-run flow (welcome, account, daily limit, rules, done) and the sign-in welcome. */
let OB = null, FPEND = null, OBFROM = 0;
const OB_STEPS = 5;
const OB_BEN = [['rule', 'Check your rules first', 'Tick your checklist before every entry and get a rules-followed score.'], ['visibility_off', 'Review what you missed', 'Log setups you skipped and see what hesitation costs.'], ['monitoring', 'Find what pays off', 'See which rules and moods improve your results.']];

function showFlow() { const f = $('#flow'); f.hidden = false; f.classList.remove('out'); ['#side', '#main', '#bn', '#fab'].forEach(s => { $(s).inert = true }); document.documentElement.classList.add('flow-open') }
function hideFlow() {
  const f = $('#flow'); if (f.hidden) return; f.classList.add('out');
  ['#side', '#main', '#bn', '#fab'].forEach(s => { $(s).inert = false });
  setTimeout(() => { f.hidden = true; f.innerHTML = ''; f.classList.remove('out'); document.documentElement.classList.remove('flow-open') }, RM.matches ? 0 : 200);
}
const termsLine = () => `<p class="legal">By continuing you agree to the <a href="terms.html" target="_blank" rel="noopener">Terms</a> and <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</p>`;

/* ---------- sign-in welcome (after sign out or account deletion) ---------- */
function showWelcome() {
  const inapp = Cloud.inAppBrowser && Cloud.inAppBrowser();
  $('#flow').innerHTML = `<div class="fl-in"><div class="au" role="dialog" aria-modal="true" aria-labelledby="au_t" tabindex="-1"><div class="wm">${LOGO}<span>Kiroku</span></div><h1 id="au_t">Your journal, on every device</h1>
   <p class="lead">Sign in and your trades, missed trades and rules follow you from phone to laptop.</p>
   ${inapp ? `<div class="au-warn" role="note"><b>Open this page in Chrome or Safari.</b> Google sign-in doesn’t work inside this app’s browser.<button type="button" class="lnk" data-cl="copylink">Copy link</button></div>` : ''}
   ${gbtn()}<p class="au-err" role="alert"></p><p class="au-note">Kiroku sees only your name, email and photo. Your journal is private to your account.</p>
   <div class="au-or"><span>or</span></div><button type="button" class="btn g wide guest" data-cl="guest">Continue without an account</button><p class="au-note">Your journal then stays on this device. You can sign in later from Settings.</p>${termsLine()}</div></div>`;
  showFlow(); Cloud.warm && Cloud.warm(); setTimeout(() => { const b = $('.au', $('#flow')); b && b.focus({ preventScroll: true }) }, 60);
}

/* ---------- first-run flow ---------- */
function needsOnboarding() {
  if (lsGet(OBK)) return false;
  if (S.trades.length || S.miss.length || S.watch.length) { lsSet(OBK, '1'); return false }   // existing users never see it
  const m = Cloud.mode(); if (m == 'in' || m == 'guest' || m == 'expired') { lsSet(OBK, '1'); return false }
  try { if (Cloud.isPristine && !Cloud.isPristine()) { lsSet(OBK, '1'); return false } } catch (e) { }   // customised accounts or rules count as existing use
  return true;
}
function startOnboarding(replay) {
  const st = S.strats[0] || { rules: [] }, a = S.accs[0] || { bal: 10000, risk: 1 };
  OB = { step: 0, bal: String(a.bal), risk: String(a.risk), lim: S.limit || 3, mcl: S.maxCL || 0, rules: st.rules.map(r => ({ id: r.id, t: r.t, on: !!r.on, w: r.w })), replay: !!replay, signed: false, first: false };
  history.replaceState({ d: 0, ob: 0 }, '', location.href);
  OBFROM = 0; showFlow(); obDraw('fwd');
}
function obValid() { return OB.step != 1 || (+OB.bal > 0 && +OB.risk > 0 && +OB.risk <= 100) }
function obBody() {
  const o = OB;
  if (o.step == 0) return `<div class="wm">${LOGO}<span>Kiroku</span></div><h1 class="ob-h" id="ob_t" tabindex="-1">Trade your plan. Track your discipline.</h1><p class="lead">Kiroku is a trading journal that scores how well you followed your rules, not just whether you made money.</p>
   <ul class="ben">${OB_BEN.map(([i, t, d], k) => `<li style="--k:${k}"><span class="tile">${ic(i)}</span><span class="row-t"><b>${t}</b><small>${d}</small></span></li>`).join('')}</ul>`;
  if (o.step == 1) return `<h1 class="ob-h" id="ob_t" tabindex="-1">Your trading account</h1><p class="lead">Kiroku turns R into dollars using your balance and the share you risk per trade. You can change this any time.</p>
   <div class="grp"><label class="row"><span class="row-l">Starting balance ($)</span><input id="ob_bal" class="row-in" type="number" inputmode="decimal" min="1" step="any" value="${esc(o.bal)}" data-ob="bal" enterkeyhint="next"></label>
   <label class="row"><span class="row-l">Risk per trade (%)</span><input id="ob_risk" class="row-in" type="number" inputmode="decimal" min="0.1" max="100" step="any" value="${esc(o.risk)}" data-ob="risk" enterkeyhint="done"></label></div><p class="foot">Most traders risk between 0.5% and 2% of their balance on each trade.</p>`;
  if (o.step == 2) return `<h1 class="ob-h" id="ob_t" tabindex="-1">How many trades is enough?</h1><p class="lead">Set a daily limit. Kiroku pauses you when you reach it, before a bad day gets worse.</p>
   <div class="bigstep" role="group" aria-label="Maximum trades per day"><button type="button" class="ib lg" data-ob="lim-" aria-label="Fewer trades">${ic('remove')}</button><div><output id="ob_lim" aria-live="polite">${o.lim}</output><span>${o.lim == 1 ? 'trade' : 'trades'} a day</span></div><button type="button" class="ib lg" data-ob="lim+" aria-label="More trades">${ic('add')}</button></div>
   <h3 class="cap">Stop after losing in a row</h3>${seg('Stop after losses in a row', [[0, 'Off'], [2, '2 losses'], [3, '3 losses']], o.mcl, 'obmcl', 'full')}<p class="foot">You can still log a trade after a pause. Kiroku just asks you to think first.</p>`;
  if (o.step == 3) return `<h1 class="ob-h" id="ob_t" tabindex="-1">What do you check before every entry?</h1><p class="lead">Pick the rules for your strategy. Before each trade you tick the ones you followed, and Kiroku scores you.</p>
   <div class="grp" role="group" aria-label="Rules" id="ob_rules">${o.rules.map(r => `<button type="button" class="row chk${r.on ? ' on' : ''}" role="checkbox" aria-checked="${r.on}" data-ob="rule" data-v="${r.id}"><i class="cb">${ic('check')}</i><span class="row-l">${esc(r.t)}</span></button>`).join('')}
   <form class="row add-r" data-ob-form="rule"><input id="ob_rn" class="row-in left" aria-label="Add your own rule" placeholder="Add your own rule" autocomplete="off" maxlength="80"><button type="submit" class="ib" aria-label="Add rule">${ic('add_circle')}</button></form></div><p class="foot" id="ob_rc">${obRuleCount()}</p>`;
  const n = o.rules.filter(r => r.on).length, cfg = Cloud.info().configured && !signedIn(Cloud.info());
  return `<span class="tile big ok">${ic('check_circle', 'fill')}</span><h1 class="ob-h" id="ob_t" tabindex="-1">You’re all set</h1><p class="lead">Here’s how Kiroku is set up. You can change any of it in Settings.</p>
   <div class="grp"><div class="row"><span class="row-ic">${ic('account_balance_wallet')}</span><span class="row-t"><b>$${(+o.bal).toLocaleString()} account</b><small>Risking ${+o.risk}% per trade</small></span></div><div class="row"><span class="row-ic">${ic('speed')}</span><span class="row-t"><b>${pl(o.lim, 'trade')} a day</b><small>${o.mcl ? 'Pause after ' + o.mcl + ' losses in a row' : 'No loss-streak pause'}</small></span></div><div class="row"><span class="row-ic">${ic('rule')}</span><span class="row-t"><b>${pl(n, 'rule')} to check</b><small>Scored before every trade</small></span></div></div>
   ${cfg ? `<div class="ob-sync"><p class="mute">Back it up with Google to keep your journal safe and open it on any device.</p>${gbtn('Back up with Google')}<p class="au-err" role="alert"></p></div>` : ''}`;
}
const obRuleCount = () => { const n = OB.rules.filter(r => r.on).length; return n ? pl(n, 'rule') + ' selected.' : 'Pick at least one rule to continue.' };
function obDraw(dir) {
  const o = OB, from = OBFROM || (o.step + 1), last = o.step == OB_STEPS - 1, cfg = Cloud.info().configured && !signedIn(Cloud.info());
  OBFROM = o.step + 1;
  const cta = o.step == 0 ? `<button type="button" class="btn lg" data-ob="next">${o.replay ? 'Continue' : 'Get started'}</button>${cfg && !o.replay ? `<button type="button" class="lnk" data-ob="signin"><span>I already have an account</span></button><p class="au-err" role="alert"></p>` : ''}${o.replay ? '' : termsLine()}`
    : last ? (o.replay ? `<button type="button" class="btn lg" data-ob="finish0">Save changes</button>` : `<button type="button" class="btn lg" data-ob="finish1">Log my first trade</button><button type="button" class="lnk" data-ob="finish0">${cfg ? 'Not now, take me to Today' : 'Take me to Today'}</button>`)
      : `<button type="button" class="btn lg" data-ob="next" id="ob_next" ${obOk() ? '' : 'disabled'}>Continue</button>`;
  $('#flow').innerHTML = `<div class="fl-in ob"><div class="ob-top">${o.step > 0 ? `<button type="button" class="ib" data-ob="back" aria-label="Back">${ic('arrow_back_ios_new')}</button>` : '<span class="ib-sp"></span>'}<div class="ob-prog" role="progressbar" aria-valuemin="1" aria-valuemax="${OB_STEPS}" aria-valuenow="${o.step + 1}" aria-label="Step ${o.step + 1} of ${OB_STEPS}"><i style="transform:scaleX(${from / OB_STEPS})" data-to="${(o.step + 1) / OB_STEPS}"></i></div>${o.step > 0 && !last ? `<button type="button" class="lnk sm" data-ob="skip">Skip</button>` : '<span class="ib-sp"></span>'}</div>
   <div class="ob-step s-${dir}" role="dialog" aria-modal="true" aria-labelledby="ob_t"><div class="ob-body">${obBody()}</div></div><div class="ob-cta">${cta}</div></div>`;
  const pi = $('#flow .ob-prog i'); if (pi) { if (RM.matches) pi.style.transform = `scaleX(${pi.dataset.to})`; else requestAnimationFrame(() => requestAnimationFrame(() => { pi.style.transform = `scaleX(${pi.dataset.to})` })) }
  const t = $('#ob_t'); t && t.focus({ preventScroll: true });
}
const obOk = () => OB.step == 1 ? (+OB.bal > 0 && +OB.risk > 0 && +OB.risk <= 100) : OB.step == 3 ? OB.rules.some(r => r.on) : true;
function obShow(n, dir) { OB.step = Math.max(0, Math.min(OB_STEPS - 1, n)); obDraw(dir) }
function obNext() { if (!obOk()) return; if (OB.step >= OB_STEPS - 1) return; history.pushState({ d: 0, ob: OB.step + 1 }, '', location.href); obShow(OB.step + 1, 'fwd') }
function obApply() {
  const o = OB, a = S.accs[0], st = S.strats[0];
  if (a) { a.bal = +o.bal > 0 ? +o.bal : a.bal; a.risk = +o.risk > 0 ? +o.risk : a.risk }
  S.limit = o.lim; S.maxCL = o.mcl;
  if (st) st.rules = o.rules.map(r => ({ id: r.id, t: r.t, on: r.on ? 1 : 0, ...(r.w ? { w: r.w } : {}) }));
  save();
}
function obFinish(apply, first) {
  if (apply) obApply();
  lsSet(OBK, '1'); if (Cloud.configured && !['in', 'expired'].includes(Cloud.mode())) Cloud.guest();
  const n = OB.step, done = () => { OB = null; history.replaceState({ d: 0 }, '', hrefOf(ROUTE)); hideFlow(); nav('/today', { force: true }); if (first) setTimeout(() => openAdd(), 320) };
  if (n > 0) { FPEND = done; history.go(-n) } else done();
}
function obSignedIn(advance) {   // called after Google sign-in during the flow
  if (!OB) return;
  if (!Cloud.isPristine()) { obFinish(false); return }   // a returning account: its own settings win
  OB.signed = true; if (advance) obNext(); else obDraw('still');
}
function flowPop(st) {
  if (FPEND && st && st.ob === 0) { const f = FPEND; FPEND = null; f(); return true }
  if (OB && st && st.ob != null) { obShow(st.ob, st.ob > OB.step ? 'fwd' : 'back'); return true }
  return false;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ob]'); if (!b || !OB) return; const a = b.dataset.ob;
  if (a == 'next') obNext(); else if (a == 'back') history.back();
  else if (a == 'skip') obFinish(false); else if (a == 'finish0') obFinish(true); else if (a == 'finish1') obFinish(true, true);
  else if (a == 'lim-' || a == 'lim+') { OB.lim = Math.max(1, Math.min(20, OB.lim + (a == 'lim+' ? 1 : -1))); const o = $('#ob_lim'); o.textContent = OB.lim; o.nextElementSibling.textContent = OB.lim == 1 ? 'trade a day' : 'trades a day' }
  else if (a == 'rule') { const r = OB.rules.find(x => x.id == b.dataset.v); r.on = !r.on; b.classList.toggle('on', r.on); b.setAttribute('aria-checked', r.on); $('#ob_rc').textContent = obRuleCount(); $('#ob_next').disabled = !obOk() }
  else if (a == 'signin') doSignIn(b, () => obSignedIn(true));
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a="obmcl"]'); if (!b || !OB) return; OB.mcl = +b.dataset.v; setSeg(b.closest('.seg'), b.dataset.v);
});
document.addEventListener('input', e => {
  if (!OB) return; const t = e.target;
  if (t.dataset.ob == 'bal' || t.dataset.ob == 'risk') { OB[t.dataset.ob] = t.value; const n = $('#ob_next'); if (n) n.disabled = !obOk() }
});
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-ob-form]'); if (!f || !OB) return; e.preventDefault();
  const i = $('#ob_rn'), v = i.value.trim(); if (!v) return;
  OB.rules.push({ id: uid(), t: v, on: true }); obDraw('still'); const n = $('#ob_rn'); n && n.focus();
});
document.addEventListener('keydown', e => { if (OB && e.key == 'Enter' && e.target.matches('[data-ob="bal"],[data-ob="risk"]')) { e.preventDefault(); obNext() } });
