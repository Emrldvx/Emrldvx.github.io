'use strict';
/* Kiroku Flip: compounding and risk calculator UI. The maths lives in flip-core.js (also used by flip-worker.js and the tests).
   Setup, scenarios and cleared challenges are stored in S.flip, so they follow the journal into backups and account sync. */
(function () {
  const { DEF, KEYS, validate, isValid: ok, sim, fsum, warns, mc, m, pc, fromTrades } = FlipCore;
  const MODEL = {
    script: ['Strategy script', 'The Trading Flip script as written: whole-dollar rounding, and each round starts from the take-home, the full target.'],
    real: ['Realistic', 'One batch a round. Each round starts from what the trades actually earned, after costs.']
  };
  const FD = [['cap', 'Starting capital', '$', 'any'], ['rr', 'Reward per $1 risked', '1 :', 'any'], ['n', 'Trades per batch', '', '1'], ['wr', 'Win rate', '%', 'any'], ['rounds', 'Rounds to complete', '', '1'], ['mult', 'Profit target', '×', 'any'], ['cost', 'Cost per trade', 'R', 'any']];
  const HINT = { rr: 'A win pays this many times a loss', n: 'Trades per round, same risk each', mult: 'Capital to reach each round, as a multiple', cost: 'Spread and fees per trade, in R (Realistic)' };
  let jb = '', autoFilled = false;   // jb: which instrument the journal suggestion is based on
  const PRESETS = [['cons', 'Cautious', { rr: 2, n: 20, wr: 45, mult: 2, rounds: 4 }], ['bal', 'Balanced', { rr: 3, n: 13, wr: 35, mult: 3, rounds: 4 }], ['agg', 'Aggressive', { rr: 5, n: 13, wr: 30, mult: 3, rounds: 4 }]];
  const TABS_FL = [['sim', 'Simulator'], ['risk', 'Risk'], ['chal', 'Challenges'], ['more', 'More']];
  const clone = x => JSON.parse(JSON.stringify(x));
  const sh = v => '$' + (v >= 1e12 ? (v / 1e12).toFixed(1) + 'T' : v >= 1e9 ? (v / 1e9).toFixed(1) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e4 ? Math.round(v / 1e3) + 'K' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : Math.round(v));
  const cl = x => x > 0.005 ? 'win' : x < -0.005 ? 'loss' : '';
  const num = v => isFinite(v) ? v : '';
  const SCOL = ['var(--acc)', 'var(--amb)', 'var(--win)', 'var(--loss)'];

  /* ---------- state ---------- */
  const START = () => Object.assign(clone(DEF), { model: 'real' });   // new setups open in Realistic; the script stays one tap away
  let qm = null, o = START(), rows = [], mcr = null, seed = 12345, saved = [], cleared = [], MCK = 1000, shown = 0, shareCode = '', LABD = [];
  const open = {}; let CO = null, tok = 0, vTimer = 0, vTok = 0;
  const CH = [
    { id: 'c1', t: 'Win while losing more', d: 'Make every round profitable with a win rate of 25% or less.', base: { cap: 100, rr: 2, n: 13, wr: 25, rounds: 4, mult: 3, mode: 'full', wd: 100, wp: 50 }, tune: ['rr', 'wr', 'n'], g: [
      { l: 'Every round makes a profit', t: x => x.rows.every(r => r.NP > 0.005), v: x => 'Round 1 net: ' + m(x.rows[0].NP) },
      { l: 'Win rate is 25% or less', t: x => x.q.wr <= 25, v: x => 'Yours: ' + x.q.wr + '%' }] },
    { id: 'c2', t: 'Hit the target every round', d: 'Reach the target in all rounds with a win rate of 40% or less.', base: { cap: 100, rr: 3, n: 13, wr: 30, rounds: 4, mult: 3, mode: 'full', wd: 100, wp: 50 }, tune: ['rr', 'wr', 'n'], g: [
      { l: 'Target reached in every round', t: x => x.rows.every(r => r.hit), v: x => x.rows.filter(r => r.hit).length + ' of ' + x.rows.length + ' rounds' },
      { l: 'Win rate is 40% or less', t: x => x.q.wr <= 40, v: x => 'Yours: ' + x.q.wr + '%' }] },
    { id: 'c3', t: 'Survive the streaks', d: 'Keep the account alive and avoid deep drawdowns across 1,000 random paths.', base: { cap: 100, rr: 5, n: 13, wr: 30, rounds: 4, mult: 3, mode: 'full', wd: 100, wp: 50 }, tune: ['rr', 'wr', 'n'], g: [
      { l: 'Drawdown of 50% or more in at most 25% of paths', t: x => x.mc.ddHalf <= .25, v: x => 'Yours: ' + pc(x.mc.ddHalf) },
      { l: 'Wipeout in at most 2% of paths', t: x => x.mc.pWipe <= .02, v: x => 'Yours: ' + pc(x.mc.pWipe) },
      { l: 'Ends above start in at least 60% of paths', t: x => x.mc.pProfit >= .6, v: x => 'Yours: ' + pc(x.mc.pProfit) }] },
    { id: 'c4', t: 'Beat the odds at 20%', d: 'The win rate is fixed at 20%. Tune the rest so most paths still profit.', base: { cap: 100, rr: 3, n: 13, wr: 20, rounds: 4, mult: 3, mode: 'full', wd: 100, wp: 50 }, tune: ['rr', 'n'], g: [
      { l: 'Ends above start in at least 50% of paths', t: x => x.mc.pProfit >= .5, v: x => 'Yours: ' + pc(x.mc.pProfit) },
      { l: 'Wipeout in at most 3% of paths', t: x => x.mc.pWipe <= .03, v: x => 'Yours: ' + pc(x.mc.pWipe) },
      { l: 'The projection shows a profit', t: x => x.s.np > 0, v: x => 'Net: ' + m(x.s.np) }] }];
  const LBL = { rr: 'Reward per $1 risked', wr: 'Win rate (%)', n: 'Trades per round' };
  const resetCO = () => { CO = CH.map(c => Object.assign({}, c.base)) };

  /* ---------- storage: S.flip, with a one-time import of the earlier standalone key ---------- */
  function cleanSetup(q) {
    if (!q || typeof q != 'object') return null;
    const n = clone(DEF); KEYS.forEach(k => { if (typeof q[k] == 'number') n[k] = q[k] });
    n.model = q.model === 'real' ? 'real' : 'script'; n.mode = 'full'; n.gate = false;
    return ok(n) ? n : null;
  }
  function pool() { return jb ? S.trades.filter(t => t.instr == jb) : S.trades }
  function load() {
    if (!CO) resetCO();
    let s = S.flip; if (!s) { try { s = JSON.parse(lsGet('kiroku_flip') || 'null') } catch (e) { } }
    if (!s || typeof s != 'object') {
      const f = !autoFilled && fromTrades(S.trades);   // first visit: start from the trader's own numbers
      if (f) { autoFilled = true; Object.assign(o, { wr: f.wr, rr: f.rr, n: Math.max(1, f.tpd) }) }
      return;
    }
    const n = cleanSetup(s.o); if (n) o = n;
    saved = Array.isArray(s.saved) ? s.saved.map(cleanSetup).filter(Boolean).slice(0, 4) : [];
    cleared = Array.isArray(s.cleared) ? s.cleared.filter(x => CH.some(c => c.id == x)) : [];
    if ([500, 1000, 2000, 5000].includes(s.mck)) MCK = s.mck;
  }
  const persist = () => { S.flip = { o, saved, cleared, mck: MCK }; save() };
  const recalc = () => { if (!ok(o)) return false; rows = sim(o); return true };

  /* ---------- Monte Carlo in a worker, with a plain fallback ---------- */
  let wk = null, wid = 0, pend = {};
  function mcAsync(q, sd, K) {
    return new Promise(res => {
      const fb = () => res(mc(q, sd, K, 2e7));
      try {
        if (!wk) {
          wk = new Worker('flip-worker.js');
          wk.onmessage = e => { const f = pend[e.data.id]; if (f) { delete pend[e.data.id]; f(e.data.r) } };
          wk.onerror = () => { wk = null; const ps = pend; pend = {}; Object.values(ps).forEach(f => f(null)) };
        }
        const id = ++wid; pend[id] = r => r ? res(r) : fb(); wk.postMessage({ id, q, seed: sd, K });
      } catch (e) { fb() }
    });
  }

  /* ---------- html: pieces ---------- */
  const cap = (icon, t) => `<h3 class="cap fl-cap">${ic(icon)}<span>${t}</span></h3>`;
  const dl = pairs => `<dl class="fl-dl">${pairs.map(p => `<div><dt>${p[0]}</dt><dd class="${p[2] || ''}">${p[1]}</dd></div>`).join('')}</dl>`;
  const stat3 = a => `<div class="stats3 fl-t3">${a.map(([l, v, c]) => `<div class="stat"><b class="${c || ''}">${v}</b><span>${l}</span></div>`).join('')}</div>`;
  const more = (title, body, raw) => `<details class="more2"><summary class="row row-sum"><span class="row-l">${title}</span>${ic('keyboard_arrow_down', 'row-ch')}</summary><div class="grp">${raw ? body : `<div class="fl-prose">${body}</div>`}</div></details>`;
  const stat4 = a => `<div class="stats4">${a.map(([l, v, c]) => `<div class="stat"><b class="${c || ''}">${v}</b><span>${l}</span></div>`).join('')}</div>`;
  const note = (kind, text) => `<div class="card slim fl-note ${kind}"><span class="tile ${kind == 'bad' ? 'loss' : kind == 'info' ? '' : 'amb'}">${ic(kind == 'info' ? 'info' : 'warning')}</span><span class="fl-nt">${text}</span></div>`;
  const tagOf = s => s == 'Reached' ? 'win' : s == 'Not reached' ? 'mute' : 'loss';
  const lnk = (act, icon, t, s, v) => `<button type="button" class="row link" data-a="fl" data-fl="${act}"${v != null ? ` data-v="${v}"` : ''}><span class="tile">${ic(icon)}</span><span class="row-t"><b>${t}</b><small>${s}</small></span>${ic('chevron_right', 'row-ch')}</button>`;
  const riskPct = () => 100 / o.n;

  function journalCard() {
    const pairs = {}; S.trades.forEach(t => { if (t.instr) pairs[t.instr] = (pairs[t.instr] || 0) + 1 });
    const top = Object.entries(pairs).filter(e => e[1] >= 5).sort((a, b) => b[1] - a[1]).slice(0, 4).map(e => e[0]);
    const f = fromTrades(pool(), jb ? 5 : 10), need = (jb ? 5 : 10) - pool().length;
    const chips = top.length ? `<div class="chips fl-pairs" role="group" aria-label="Base the suggestion on">${[['', 'All trades']].concat(top.map(x => [x, x])).map(([v, l]) => `<button type="button" class="chip${jb == v ? ' on' : ''}" aria-pressed="${jb == v}" data-a="fl" data-fl="jbasis" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>` : '';
    return `<div class="card slim fl-journal"><span class="tile">${ic('menu_book')}</span><span class="row-t"><b>${f ? `${f.wr}% wins · ${f.rr} : 1 · ${f.tpd} a day` : 'Start from your journal'}</b><small>${f ? `From your ${f.n} ${jb ? esc(jb) + ' ' : ''}trades` : `Log ${Math.max(1, need)} more ${jb ? esc(jb) + ' ' : ''}trade${need == 1 ? '' : 's'} to fill this in`}</small></span>${f ? `<button type="button" class="btn sm" data-a="fl" data-fl="journal">Use</button>` : ''}</div>${chips}`;
  }
  function setupHtml() {
    const fr = ([k, l, u, st]) => `<label class="row"${k == 'cost' ? ' id="fl_rcost"' + (o.model == 'script' ? ' hidden' : '') : ''}><span class="row-l">${HINT[k] ? `${l}<small class="fl-hint">${HINT[k]}</small>` : l}</span>${u ? `<span class="mute fl-u" aria-hidden="true">${u}</span>` : ''}<input id="fl_${k}" class="row-in fl-num" data-fk="${k}" type="number" inputmode="${st == '1' ? 'numeric' : 'decimal'}" step="${st}" value="${num(o[k])}" aria-invalid="false"></label>`;
    const main = FD.slice(0, 5).map(fr).join(''), adv = FD.slice(5).map(fr).join('');
    return `${cap('tune', 'Setup')}
    ${seg('Model', [['real', 'Realistic'], ['script', 'Strategy script']], o.model, 'flmodel', 'full fl-model')}
    <div class="grp fl-fields">${main}</div>
    <div id="fl_errs" role="alert"></div>
    ${journalCard()}
    <div class="chips fl-presets" role="group" aria-label="Presets">${PRESETS.map(([k, l]) => `<button type="button" class="chip" data-a="fl" data-fl="preset" data-v="${k}">${l}</button>`).join('')}</div>
    <details class="more2 fl-adv"${advErr() ? ' open' : ''}><summary class="row row-sum"><span class="row-l">More settings and help</span>${ic('keyboard_arrow_down', 'row-ch')}</summary>
     <div class="grp fl-fields">${adv}</div>
     <p class="foot" id="fl_modeh">${MODEL[o.model][1]}</p>
     <div class="grp"><div class="fl-prose"><ul><li><b>Round:</b> one batch of trades aiming to multiply the capital by the target.</li><li><b>Take-home:</b> in the script, the full target, which becomes the next round's capital whether or not the trades got there.</li><li><b>Wins needed:</b> the wins that really reach the target once the losing trades are paid for.</li><li><b>Risk per trade</b> is capital divided by trades in the round.</li></ul></div></div>
     <button type="button" class="btn g wide fl-reset" data-a="fl" data-fl="reset">${ic('refresh')} Reset to defaults</button></details>`;
  }
  const advErr = () => { const e = validate(o); return ['mult', 'cost'].some(k => e[k]) };
  function roundHtml(x) {
    const script = o.model == 'script';
    const body = script ? dl([['Starting capital', m(x.C)], ['Risk per trade', m(x.R)], ['Wins', x.W + ' expected · ' + (isFinite(x.realNeed) ? x.realNeed : '—') + ' needed'], ['Net profit', m(x.NP), cl(x.NP)], ['Capital after trades', m(x.E)], ['Take-home', m(x.tk), 'win']]) + (x.hit ? '' : `<p class="foot">Short of the target by ${m(x.T - x.E)}. The script still counts the full target as take-home.</p>`)
      : dl([['Starting capital', m(x.C)], ['Wins / losses', x.W + ' / ' + x.L], ['Net profit', m(x.NP), cl(x.NP)], ['Ending capital', m(x.E)], ['Target (' + o.mult + '×)', m(x.T)]]);
    return `<details class="fl-r" data-ri="${x.i}"${open[x.i] ? ' open' : ''}><summary class="row row-sum"><span class="row-t"><b>Round ${x.i}</b><small>${m(x.C)} → ${m(script ? x.tk : x.E)}</small></span><span class="tag ${tagOf(x.status)}">${x.hit ? 'On target' : 'Short'}</span>${ic('keyboard_arrow_down', 'row-ch')}</summary><div class="fl-rb">${body}</div></details>`;
  }
  function outHtml() {
    if (!rows.length) return '';
    const script = o.model == 'script', s = fsum(o, rows), z = rows[rows.length - 1], z0 = rows[0], rp = riskPct();
    const big = script ? s.keep : s.end, hl = (script ? 'Take-home after ' : 'Ending capital after ') + o.rounds + ' round' + (o.rounds > 1 ? 's' : '');
    const sentence = script ? (s.hits == rows.length ? `Your trades reach the ${o.mult}× target in every round.` : `Your trades reach ${o.mult}× in ${s.hits} of ${rows.length} rounds. On their own they leave ${m(z.E)}.`)
      : z.stalled ? `Stalls in round ${z.i} and cannot continue.` : s.np < 0 ? `Loses ${m(-s.np)} over ${o.rounds} round${o.rounds > 1 ? 's' : ''}.` : `Reaches ${o.mult}× in ${rows.filter(r => r.hit).length} of ${rows.length} rounds.`;
    const stats = script ? [['rounds on target', s.hits + ' of ' + rows.length, s.hits == rows.length ? 'win' : 'loss'], ['risk per trade', rp.toFixed(1) + '%', rp > 5 ? 'loss' : ''], ['wins needed · you expect ' + z0.W, isFinite(z0.realNeed) ? z0.realNeed : '—', z0.realNeed > z0.W ? 'loss' : 'win']]
      : [['net profit', m(s.np), cl(s.np)], ['return', pc(s.ret), cl(s.ret)], ['risk per trade', rp.toFixed(1) + '%', rp > 5 ? 'loss' : '']];
    const w = warns(o, rows), first = w.find(x => x[0] == 'bad') || null, rest = w.filter(x => x !== first).map(x => x[1]);
    if (rp > 5) rest.unshift(`Risking ${rp.toFixed(1)}% of capital per trade is aggressive: a losing streak can erase the account quickly. More trades per round lowers it.`);
    return `<div class="fl-top"><section class="headline" aria-label="Result"><p class="hl-l">${esc(hl)}</p><p class="hl-n fl-big" id="fl_big" data-to="${big}">${m(big)}</p><p class="hl-s">${esc(sentence)}</p></section>${stat3(stats)}</div>
    <div class="fl-rest">${first ? note('bad', esc(first[1])) : ''}
    <section class="card"><div class="card-h"><h2>Capital by round</h2></div><div id="fl_ch" class="chartbox"></div><p class="foot fl-leg"><i class="k0"></i>Start <i class="k1"></i>${script ? 'After trades' : 'End'} <i class="k2"></i>Target</p></section>
    ${more('Round by round', rows.map(roundHtml).join(''), true)}
    ${rest.length ? more(rest.length + ' more note' + (rest.length > 1 ? 's' : ''), '<ul>' + rest.map(x => `<li>${esc(x)}</li>`).join('') + '</ul>') : ''}
    <p class="foot fl-pf">A projection, not advice or a guarantee.</p></div>`;
  }
  const simHtml = () => `<div class="fl-sim"><div class="fl-set">${setupHtml()}</div><div id="fl_out" class="fl-res">${recalc() ? outHtml() : ''}</div></div>`;
  const invalidHtml = () => `<div class="card">${emptyState('calculate', 'Fix the setup first', 'Some setup values are not valid, so there is nothing to simulate yet.', '<button type="button" class="btn" data-a="fltab" data-v="sim">Open the simulator</button>')}</div>`;

  function mcHtml(M) {
    const script = o.model == 'script', up = M.pProfit >= .5, chg = v => `<small class="${cl(v - o.cap)}">${v >= o.cap ? '+' : '−'}${m(Math.abs(v - o.cap))}</small>`;
    const k = Math.round(M.pProfit * 10), lead = M.pProfit >= .95 ? 'Nearly all random paths' : M.pProfit <= .05 ? 'Almost no random paths' : `About ${k} in 10 random paths`;
    const sentence = `${lead} finish in profit${M.pWipe >= .005 ? `, and ${pc(M.pWipe)} are wiped out` : ''}.`;
    const d = [['Chance of hitting the target at least once', pc(M.pTarget)], ['Final value, 10th / median / 90th percentile', m(M.f10) + ' / ' + m(M.f50) + ' / ' + m(M.f90)], ['Max drawdown, 90th percentile', pc(M.dd90)], ['Chance of a drawdown of 50% or more', pc(M.ddHalf)]];
    return `<section class="headline" aria-label="Chance of profit"><p class="hl-l">Chance of profit</p><p class="hl-n ${up ? 'win' : 'loss'}">${Math.round(M.pProfit * 100)}%</p><p class="hl-s">${sentence}</p></section>
    <div class="grp fl-outc"><div class="row"><span class="row-l">Typical result</span><span class="row-v">${m(M.f50)}${chg(M.f50)}</span></div><div class="row"><span class="row-l">Bad case, 1 in 10</span><span class="row-v">${m(M.f10)}${chg(M.f10)}</span></div></div>
    ${stat3([['wipeout chance', pc(M.pWipe), M.pWipe > .05 ? 'loss' : ''], ['typical biggest drawdown', pc(M.ddMed)], ['longest losing streak, typical · worst', M.stkMed + ' · ' + M.stkMax]])}
    <section class="card"><div class="card-h"><h2>Where you could end up</h2></div><div id="fl_fan" class="chartbox"></div><p class="foot fl-leg"><i class="k3"></i>Median <i class="k4"></i>10th to 90th percentile</p>${script ? '<p class="foot">Risk uses what your trades actually earn each round, not the script’s take-home.</p>' : ''}</section>
    ${more('More detail', `<div class="fl-dl">${d.map(x => `<div><dt>${x[0]}</dt><dd>${x[1]}</dd></div>`).join('')}</div><p class="foot">${M.K.toLocaleString('en-US')} random paths${M.K < M.asked ? ' (capped to keep this quick)' : ''}. Each trade wins with your win rate as its probability.</p><div id="fl_hist" class="chartbox"></div><p class="foot">How often each longest losing streak occurred, in trades in a row.</p>`)}`;
  }
  const ROWS = [['Win rate', q => q.wr + '%'], ['Reward : risk', q => q.rr + ' : 1'], ['Result', (q, r, s) => q.model == 'real' ? s.end : s.keep, 1, m], ['Chance of profit', (q, r, s, M) => M.pProfit * 100, 1, v => v.toFixed(0) + '%'], ['Wipeout chance', (q, r, s, M) => M.pWipe * 100, -1, v => v.toFixed(1) + '%'], ['Typical biggest drawdown', (q, r, s, M) => M.ddMed * 100, -1, v => v.toFixed(0) + '%']];
  const L = i => String.fromCharCode(65 + i);
  function labHtml(D) {
    const head = `<button type="button" class="btn wide" data-a="fl" data-fl="save">${ic('bookmark_add')} Save this setup to compare</button>`;
    let body = head;
    if (saved.length && !D) body += `<p class="muted-note">${ic('casino')} Comparing ${saved.length} setup${saved.length > 1 ? 's' : ''}…</p>`;
    else if (saved.length) {
      let t = `<div class="fl-scroll" tabindex="0" role="region" aria-label="Setup comparison"><table class="fl-cmp"><thead><tr><th></th>${D.map((d, i) => `<th>${L(i)}<button class="fl-x" type="button" data-a="fl" data-fl="rm" data-v="${i}" aria-label="Remove setup ${L(i)}">${ic('close')}</button></th>`).join('')}</tr></thead><tbody>`;
      ROWS.forEach(rw => { t += `<tr><th scope="row">${rw[0]}</th>`; D.forEach(d => { const v = rw[1](d.q, d.r, d.s, d.M); t += `<td>${rw[3] ? rw[3](v) : v}</td>` }); t += '</tr>' });
      body += `<div id="fl_cmpch" class="chartbox"></div><p class="foot fl-leg">${D.map((d, i) => `<i class="kc" style="background:${SCOL[i]}"></i>${L(i)}`).join(' ')} · median path</p>` + t + '</tbody></table></div>';
    }
    return `<details class="more2" id="fl_cmp"${saved.length ? ' open' : ''}><summary class="row row-sum"><span class="row-l">Compare setups${saved.length ? ' · ' + saved.length : ''}</span>${ic('keyboard_arrow_down', 'row-ch')}</summary><div class="fl-cmpbody">${body}</div></details>`;
  }
  const riskHtml = () => ok(o) ? `<div id="fl_mc"><p class="muted-note">${ic('casino')} Running ${MCK.toLocaleString('en-US')} random paths…</p></div><div id="fl_lab">${labHtml(null)}</div>` : invalidHtml();

  function chalHtml() {
    return `<p class="takeaway">Tune the settings until every goal passes. Each challenge uses one batch of trades per round.</p><div class="grp">${CH.map((c, i) => {
      const done = cleared.includes(c.id), b = c.base;
      return `<details class="fl-r fl-ch" id="flch${i}"><summary class="row row-sum"><span class="row-ic ${done ? 'win' : 'mute'}">${ic(done ? 'check_circle' : 'radio_button_unchecked', done ? 'fill' : '')}</span><span class="row-t"><b>${c.t}</b><small>${c.d}</small></span>${ic('keyboard_arrow_down', 'row-ch')}</summary>
       <div class="fl-rb"><p class="foot">Fixed: ${m(b.cap)}, ${b.rounds} rounds, ${b.mult}x target${c.tune.includes('n') ? '' : ', ' + b.n + ' trades'}${c.tune.includes('wr') ? '' : ', ' + b.wr + '% win rate'}.</p>
       <div class="grp">${c.tune.map(k => `<label class="row"><span class="row-l">${LBL[k]}</span><input id="flt${i}${k}" class="row-in fl-num" data-fck="${i}:${k}" type="number" inputmode="decimal" step="any" value="${num(CO[i][k])}"></label>`).join('')}</div>
       <button type="button" class="btn wide" data-a="fl" data-fl="chk" data-v="${i}">${ic('emoji_events')} Check answer</button><div id="flcr${i}" aria-live="polite"></div></div></details>`;
    }).join('')}</div>`;
  }
  function moreHtml() {
    const det = (t, body) => `<details class="more2"><summary class="row row-sum"><span class="row-l">${t}</span>${ic('keyboard_arrow_down', 'row-ch')}</summary><div class="grp"><div class="fl-prose">${body}</div></div></details>`;
    return `${cap('ios_share', 'Export and share')}<div class="grp">${lnk('csv', 'table_view', 'Download CSV', 'Round by round results')}${lnk('report', 'picture_as_pdf', 'Print or save as PDF', 'Setup, projection and risk summary')}${lnk('share', 'content_copy', 'Copy share code', 'Load this setup on any device')}</div>
    <div class="grp" id="fl_shr"${shareCode ? '' : ' hidden'}><label class="row"><span class="row-l">Share code</span><input id="fl_code_out" class="row-in left" readonly value="${esc(shareCode)}" aria-label="Share code"></label></div>
    <div class="grp"><label class="row"><span class="row-l">Load a code</span><input id="fl_code" class="row-in left" placeholder="Paste a share code" aria-label="Share code to load" autocomplete="off" spellcheck="false"><button type="button" class="btn sm" data-a="fl" data-fl="load">Load</button></label></div>
    ${cap('tune', 'Simulation')}<div class="grp">
     <label class="row"><span class="row-l">Monte Carlo paths</span><select id="fl_mck" class="row-in fl-sel">${[500, 1000, 2000, 5000].map(v => `<option${v == MCK ? ' selected' : ''}>${v}</option>`).join('')}</select></label></div>
    <p class="foot">More paths give steadier odds and take a little longer. The Risk tab runs them in the background.</p>
    ${cap('menu_book', 'Method')}${det('How the script works', '<ul><li>Risk per trade = round(capital ÷ trades).</li><li>Profit per win = round(risk × reward ratio).</li><li>Wins = whole number of (trades × win rate).</li><li>Net profit = wins × profit − losses × risk.</li><li>Capital after trades = capital + net profit. Target = capital × multiple.</li><li>Take-home = the target, and it is the next round\'s starting capital.</li><li>Realistic mode replaces the last step: the next round starts from the capital after trades, less costs.</li></ul>')}${det('Definitions and limits', '<p>Drawdown is the biggest fall from a running peak, and a withdrawal resets the peak. A wipeout is a round where every trade loses. In Realistic mode costs are the per-trade figure you enter; nothing else is modelled.</p>')}
    ${cap('database', 'Saved data')}<div class="grp">${lnk('wsetup', 'refresh', 'Reset setup', 'Back to the defaults')}${lnk('wscen', 'delete', 'Clear saved scenarios', saved.length + ' saved')}${lnk('wchal', 'emoji_events', 'Reset challenges', cleared.length + ' of ' + CH.length + ' cleared')}</div>
    <p class="foot">Flip is saved with your journal, so it is included in backups and account sync.</p>
    <p class="foot">Projections, not financial advice or a guarantee. Risking capital divided by trade count is an aggressive allocation. Understand it before using it with real or funded accounts.</p>`;
  }
  const tabHtml = () => U.fl == 'risk' ? riskHtml() : U.fl == 'chal' ? chalHtml() : U.fl == 'more' ? moreHtml() : simHtml();

  /* ---------- charts (drawn at the real width so text stays readable) ---------- */
  const bw_ = box => Math.max(240, Math.round(box.clientWidth));
  const grid = (W, pl, pr, y, mx) => { let s = ''; for (let g = 0; g <= 3; g++) { const v = mx * g / 3; s += `<line class="gl" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${sh(v)}</text>` } return s };
  function drawCap() {
    const box = $('#fl_ch'); if (!box || !rows.length) return;
    const W = bw_(box), H = 230, pl = 52, pr = 6, pt = 22, pb = 28, ih = H - pt - pb, base = pt + ih, iw = W - pl - pr; let mx = 0;
    rows.forEach(x => { mx = Math.max(mx, x.C, x.E, x.T) }); if (qm) qm.up.slice(0, rows.length).forEach(v => { mx = Math.max(mx, v) }); mx = mx * 1.12 || 1;
    const y = v => base - v / mx * ih, sl = iw / rows.length, bw = Math.max(4, Math.min(30, sl / 2.6)); let s = grid(W, pl, pr, y, mx);
    rows.forEach((x, i) => {
      const cx = pl + sl * i + sl / 2;
      s += `<rect class="fl-b0" rx="4" x="${cx - bw - 2}" y="${y(x.C)}" width="${bw}" height="${Math.max(1, base - y(x.C))}"/><rect class="${x.E >= x.C ? 'fl-bg' : 'fl-bl'}" rx="4" x="${cx + 2}" y="${y(x.E)}" width="${bw}" height="${Math.max(1, base - y(x.E))}"/>`;
      s += `<line class="fl-tg" x1="${cx - sl / 2 + 3}" x2="${cx + sl / 2 - 3}" y1="${y(x.T)}" y2="${y(x.T)}"/>`;
      if (qm && qm.up[i] != null) { const wx = cx + 2 + bw / 2; s += `<line class="fl-wh" x1="${wx}" x2="${wx}" y1="${y(qm.lo[i])}" y2="${y(qm.up[i])}"/><line class="fl-wh" x1="${wx - 4}" x2="${wx + 4}" y1="${y(qm.md[i])}" y2="${y(qm.md[i])}"/>` }
      if (sl >= 46) s += `<text class="vl" x="${cx + 2 + bw / 2}" y="${y(x.E) - 5}" text-anchor="middle">${sh(x.E)}</text>`;
      if (rows.length <= 12 || i % 2 == 0) s += `<text class="ax" x="${cx}" y="${H - 8}" text-anchor="middle">R${x.i}</text>`;
    });
    box.innerHTML = `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Starting and ending capital for each of ${rows.length} rounds against the target. Values are in the list below.">${s}</svg>`;
  }
  function drawFan() {
    const box = $('#fl_fan'); if (!box || !mcr) return; const M = mcr;
    const W = bw_(box), H = 240, pl = 52, pr = 12, pt = 14, pb = 28, ih = H - pt - pb, base = pt + ih, iw = W - pl - pr, R = M.up.length; let mx = o.cap;
    M.up.concat(rows.map(x => x.E)).forEach(v => { mx = Math.max(mx, v) }); mx *= 1.1;
    const X = i => pl + iw * i / R, Y = v => base - v / mx * ih; let s = grid(W, pl, pr, Y, mx);
    const up = [o.cap].concat(M.up), lo = [o.cap].concat(M.lo), md = [o.cap].concat(M.md), dt = [o.cap].concat(rows.map(x => x.E)), P = a => a.map((v, i) => X(i) + ',' + Y(v)).join(' ');
    s += `<polygon class="fl-band" points="${P(up)} ${lo.map((v, i) => X(i) + ',' + Y(v)).reverse().join(' ')}"/><polyline class="fl-med" points="${P(md)}"/>`;
    for (let g = 0; g <= R; g++) if (R <= 12 || g % 2 == 0) s += `<text class="ax" x="${X(g)}" y="${H - 8}" text-anchor="middle">${g ? 'R' + g : 'Start'}</text>`;
    box.innerHTML = `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Range of simulated ending capital by round. Median ends at ${m(M.md[R - 1])}, 10th to 90th percentile ${m(M.lo[R - 1])} to ${m(M.up[R - 1])}.">${s}</svg>`;
  }
  function drawHist() {
    const box = $('#fl_hist'); if (!box || !mcr) return; const M = mcr;
    const W = bw_(box), H = 180, pl = 6, pb = 26, pt = 20, ih = H - pt - pb, b = M.hist, mx = Math.max.apply(null, b) || 1, sl = (W - pl * 2) / b.length; let s = '';
    b.forEach((c, i) => {
      const h = c / mx * ih, x = pl + sl * i + sl * .15, p = c / M.K;
      s += `<rect class="fl-hb" rx="3" x="${x}" y="${pt + ih - h}" width="${sl * .7}" height="${Math.max(0, h)}"/>`;
      if (p >= .01 && sl >= 20) s += `<text class="vl" x="${x + sl * .35}" y="${pt + ih - h - 5}" text-anchor="middle">${Math.round(p * 100)}%</text>`;
      if (b.length <= 12 || i % 2 == 0) s += `<text class="ax" x="${x + sl * .35}" y="${H - 8}" text-anchor="middle">${i}${i === M.mxl && M.n > M.mxl ? '+' : ''}</text>`;
    });
    box.innerHTML = `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="How often each longest losing streak length occurred across ${M.K} paths. Median is ${M.stkMed} trades.">${s}</svg>`;
  }
  function drawCmp() {
    const box = $('#fl_cmpch'); if (!box || !LABD.length) return;
    const W = bw_(box), H = 220, pl = 52, pr = 12, pt = 14, pb = 28, ih = H - pt - pb, base = pt + ih, iw = W - pl - pr, R = Math.max.apply(null, LABD.map(d => d.M.md.length)); let mx = 0;
    LABD.forEach(d => { mx = Math.max(mx, d.q.cap, ...d.M.md) }); mx *= 1.1;
    const X = i => pl + iw * i / R, Y = v => base - v / mx * ih; let s = grid(W, pl, pr, Y, mx);
    LABD.forEach((d, k) => { s += `<polyline fill="none" stroke="${SCOL[k]}" stroke-width="2.5" stroke-linejoin="round" points="${[d.q.cap].concat(d.M.md).map((v, i) => X(i) + ',' + Y(v)).join(' ')}"/>` });
    for (let g = 0; g <= R; g++) if (R <= 12 || g % 2 == 0) s += `<text class="ax" x="${X(g)}" y="${H - 8}" text-anchor="middle">${g ? 'R' + g : 'Start'}</text>`;
    box.innerHTML = `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Median ending capital by round for ${LABD.length} saved scenarios.">${s}</svg>`;
  }
  const drawAll = () => { drawCap(); drawFan(); drawHist(); drawCmp() };

  /* ---------- update / render ---------- */
  function markErrs(e) {
    KEYS.forEach(k => { const i = $('#fl_' + k); if (i) i.setAttribute('aria-invalid', e[k] ? 'true' : 'false') });
    const box = $('#fl_errs'); if (box) box.innerHTML = Object.keys(e).filter(k => k != 'maxA').map(k => `<p class="err">${esc(e[k])}</p>`).join('');
    const mx = $('#fl_emax'); if (mx) mx.textContent = e.maxA || '';
    const ad = $('.fl-adv'); if (ad && advErr()) ad.open = true;
  }
  function quickMC() {   // a small background run draws the likely-range whiskers (Realistic mode only: the script resets every round)
    clearTimeout(vTimer); if (o.model != 'real') { qm = null; return } const t = ++vTok;
    vTimer = setTimeout(() => mcAsync(o, seed, 400).then(M => { if (t !== vTok || !M) return; qm = M; drawCap(); const e = $('#fl_vmc'); if (e) e.textContent = ' About ' + Math.round(M.pProfit * 100) + '% of random paths finish in profit and ' + Math.round(M.pWipe * 100) + '% wipe out.' }), 350);
  }
  const stk = document.createElement('div'); stk.className = 'fl-stk'; stk.setAttribute('aria-hidden', 'true'); document.body.appendChild(stk);
  const stkUpdate = () => { const b = $('#fl_big'); const on = ROUTE.v == 'flip' && U.fl == 'sim' && b && b.getBoundingClientRect().bottom < 56; stk.classList.toggle('on', !!on); if (b) stk.innerHTML = `<span>${o.model == 'script' ? 'Take-home' : 'Ending capital'}</span><b>${b.textContent}</b>` };
  addEventListener('scroll', stkUpdate, { passive: true }); setInterval(() => { if (ROUTE.v == 'flip') stkUpdate() }, 400);   // also polls, because some embedded browsers do not send scroll events for programmatic scrolling addEventListener('hashchange', () => stk.classList.remove('on'));
  function outPost() {
    const out = $('#fl_out'); if (!out) return; stkUpdate();
    const big = $('#fl_big'); if (big) { const to = +big.dataset.to, from = shown; shown = to; if (!RM.matches && isFinite(from) && from != to) countTo(big, to, m, 350, from) }
    drawCap(); quickMC();
  }
  function upd() {
    const e = validate(o); markErrs(e);
    const out = $('#fl_out'); if (out) out.classList.toggle('fl-stale', !!Object.keys(e).filter(k => k != 'maxA').length);
    if (Object.keys(e).length) return;
    persist(); mcr = null; qm = null; recalc();
    if (out) { out.innerHTML = outHtml(); outPost() }
  }
  function modeUI() { }
  function runMC() {
    if (!$('#fl_mc')) return; const t = ++tok;
    const live = () => t === tok && $('#fl_mc');
    mcAsync(o, seed, MCK).then(M => {
      if (!live()) return; mcr = M; recalc(); $('#fl_mc').innerHTML = mcHtml(M); drawFan(); drawHist();
    });
    if (saved.length) Promise.all(saved.map((q, i) => mcAsync(q, 777 + i, 400))).then(Ms => {
      if (!live()) return; LABD = saved.map((q, i) => { const r = sim(q); return { q, r, s: fsum(q, r), M: Ms[i] } });
      const l = $('#fl_lab'); if (l) { l.innerHTML = labHtml(LABD); drawCmp() }
    });
  }
  function flPost() {
    if (U.fl == 'sim') { const first = !REV.flip; REV.flip = 1; outPost(); if (first && !RM.matches) { const big = $('#fl_big'); if (big) countTo(big, +big.dataset.to, m, 450, 0) } }
    else if (U.fl == 'risk') runMC();
  }
  window.flRefresh = function () {
    const x = $('#fl'); if (!x) return;
    x.innerHTML = tabHtml(); if (!RM.matches) { x.classList.remove('fade-in'); void x.offsetWidth; x.classList.add('fade-in') }
    flPost();
  };

  /* ---------- export ---------- */
  function saveFile(name, data, type) {
    try {
      const url = URL.createObjectURL(new Blob([data], { type })), a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast('Saved ' + name);
    } catch (e) { toast('Export is not available here.') }
  }
  function csv() {
    const script = o.model == 'script', Ls = ['# Kiroku Flip · ' + MODEL[o.model][0], '# Generated ' + new Date().toISOString(), '# Assumptions: capital ' + o.cap + ', reward:risk ' + o.rr + ':1, trades per round ' + o.n + ', win rate ' + o.wr + '%, rounds ' + o.rounds + ', target ' + o.mult + 'x' + (script ? '' : ', cost ' + (o.cost || 0) + 'R'), '# Deterministic projection. Not financial advice.'];
    if (script) { Ls.push('Round,Starting Capital,Risk per Trade,Wins,Losses,Profit,Loss,Net Profit,Capital After Round,Take Home'); rows.forEach(x => Ls.push([x.i, x.C, x.R, x.W, x.L, x.G, x.D, x.NP, x.E, x.tk].join(','))) }
    else { Ls.push('Round,Starting capital,Wins,Losses,Gross profit,Gross loss,Net profit,Ending capital,Target capital,Status,Next-round capital'); rows.forEach(x => Ls.push([x.i, x.C.toFixed(2), x.W, x.L, x.G.toFixed(2), x.D.toFixed(2), x.NP.toFixed(2), x.E.toFixed(2), x.T.toFixed(2), x.status, x.nx.toFixed(2)].join(','))) }
    return Ls.join('\n');
  }
  async function report() {   // printable page: works offline, and the browser's print dialog saves it as PDF
    const M = mcr || await mcAsync(o, seed, MCK); mcr = M; const s = fsum(o, rows);
    const r = (a, b) => `<div class="row"><span class="row-l">${a}</span><span class="row-v">${b}</span></div>`;
    closeAll(() => sheet({ cls: 'form report', label: 'Flip report', html: `<div class="sh-bar" data-np><button type="button" class="ib" data-a="x" aria-label="Close">${ic('close')}</button><h2>Report</h2><button type="button" class="btn sm" data-a="prt">Print / PDF</button></div><div class="sh-scroll"><div class="sh-in">
     <h1 class="rep-h">Flip report</h1><p class="sub">${esc(new Date().toLocaleString())}</p>
     ${cap('tune', 'Assumptions')}<div class="grp">${r('Starting capital', m(o.cap))}${r('Reward : risk', o.rr + ' : 1')}${r('Trades per round', o.n)}${r('Win rate', o.wr + '%')}${r('Rounds', o.rounds)}${r('Profit target', o.mult + '×')}${r('Model', MODEL[o.model][0])}${o.model == 'real' ? r('Cost per trade', (o.cost || 0) + 'R') : ''}</div>
     ${cap('trending_up', 'Projection')}<div class="grp">${r('Capital after the last round of trades', m(s.end))}${r(o.model == 'script' ? 'Take-home' : 'Kept in account', m(s.keep))}${r('Net trading profit', m(s.np))}${r('Return', pc(s.ret))}</div>
     ${cap('flag', 'Round by round')}<div class="grp">${rows.map(x => `<div class="row"><span class="row-t"><b>Round ${x.i} · ${x.status}</b><small>${m(x.C)} → ${m(x.E)} · target ${m(x.T)}</small></span><span class="row-v ${cl(x.NP)}">${m(x.NP)}</span></div>`).join('')}</div>
     ${cap('casino', 'Monte Carlo · ' + M.K.toLocaleString('en-US') + ' paths')}<div class="grp">${r('Chance of profit', pc(M.pProfit))}${r('Chance of hitting the target', pc(M.pTarget))}${r('Wipeout chance', pc(M.pWipe))}${r('Final value p10 / median / p90', m(M.f10) + ' / ' + m(M.f50) + ' / ' + m(M.f90))}${r('Max drawdown median / p90', pc(M.ddMed) + ' / ' + pc(M.dd90))}${r('Longest losing streak median / worst', M.stkMed + ' / ' + M.stkMax)}</div>
     <p class="foot">Projections, not financial advice or a guarantee.</p></div></div>` }));
  }
  function shareDo() {
    shareCode = btoa(JSON.stringify(o)); const box = $('#fl_shr'), i = $('#fl_code_out'); if (box) box.hidden = false; if (i) { i.value = shareCode; i.select() }
    try { navigator.clipboard.writeText(shareCode).then(() => toast('Share code copied')).catch(() => toast('Select the code and copy it')) } catch (e) { toast('Select the code and copy it') }
  }
  function loadCode() {
    const i = $('#fl_code'); try {
      const q = cleanSetup(JSON.parse(atob(i.value.trim()))); if (!q) throw 0;
      o = q; persist(); mcr = null; i.value = ''; U.fl = 'sim'; render({ anim: 'none' }); toast('Setup loaded');
    } catch (e) { toast('That code did not work. Check you copied all of it.') }
  }
  async function chk(i) {
    const c = CH[i], q = Object.assign({ gate: false }, CO[i]), R = $('#flcr' + i), er = validate(q);
    if (Object.keys(er).length) { R.innerHTML = `<p class="err">${esc(er[Object.keys(er)[0]])}</p>`; return }
    R.innerHTML = '<p class="foot">Checking…</p>';
    const r = sim(q), x = { q, rows: r, s: fsum(q, r), mc: await mcAsync(q, 2024, 1000) }; let pass = true;
    const R2 = $('#flcr' + i); if (!R2) return;
    const h = c.g.map(g => { const t = g.t(x); if (!t) pass = false; return `<div class="fl-goal ${t ? 'pass' : 'fail'}">${ic(t ? 'check_circle' : 'cancel', 'fill')}<span>${g.l}<small>${g.v(x)}</small></span></div>` }).join('');
    if (pass && !cleared.includes(c.id)) { cleared.push(c.id); persist() }
    if (pass) { const ico = $('#flch' + i + ' .row-ic'); if (ico) { ico.className = 'row-ic win'; ico.innerHTML = ic('check_circle', 'fill') } }
    R2.innerHTML = `<p class="fl-verdict ${pass ? 'pass' : 'fail'}">${pass ? 'Cleared' : 'Not yet. Adjust and check again.'}</p>${h}`;
  }
  function fromJournal() {
    const f = fromTrades(pool(), jb ? 5 : 10); if (!f) return toast('Log more trades first');
    const prev = clone(o); Object.assign(o, { wr: f.wr, rr: f.rr, n: Math.max(1, f.tpd) }); persist(); mcr = null; qm = null;
    flRefresh(); toast(`Filled from ${f.n} ${jb ? jb + ' ' : ''}trades: ${f.wr}% wins, ${f.rr}:1 reward, ${Math.max(1, f.tpd)} a day`, { undo() { o = prev; persist(); mcr = null; qm = null; flRefresh() } });
  }
  window.flSetModel = function (v) { o.model = v == 'real' ? 'real' : 'script'; o.mode = 'full'; o.gate = false; persist(); mcr = null; qm = null; flRefresh() };
  window.flApply = function (f, label) { Object.assign(o, { wr: f.wr, rr: f.rr, n: Math.max(1, f.tpd) }); jb = label || ''; persist(); mcr = null; qm = null; U.fl = 'sim' };
  /* ---------- actions (wired through main.js: data-a="fl" and data-a="fltab") ---------- */
  const wipe = (title, msg, f) => ask({ title, msg, ok: 'Confirm', tone: 'd', onOk: f });
  window.flAct = function (el) {
    const d = el.dataset, a = d.fl;
    if (a == 'reset') { o = START(); persist(); mcr = null; flRefresh() }
    else if (a == 'preset') { const p = PRESETS.find(x => x[0] == d.v); if (p) { Object.assign(o, p[2]); persist(); mcr = null; flRefresh(); toast(p[1] + ' preset applied') } }
    else if (a == 'journal') fromJournal();
    else if (a == 'jbasis') { jb = d.v || ''; flRefresh() }
    else if (a == 'mc') { seed++; mcr = null; flRefresh() }
    else if (a == 'save') { if (saved.length >= 4) return toast('Four scenarios is the limit. Remove one first.'); if (!ok(o)) return toast('Fix the setup first'); saved.push(clone(o)); persist(); flRefresh(); toast('Scenario ' + L(saved.length - 1) + ' saved') }
    else if (a == 'rm') { saved.splice(+d.v, 1); persist(); flRefresh() }
    else if (a == 'chk') chk(+d.v);
    else if (a == 'csv') { if (!recalc()) return toast('Fix the setup first'); saveFile('kiroku-flip.csv', csv(), 'text/csv') }
    else if (a == 'report') { if (!recalc()) return toast('Fix the setup first'); report() }
    else if (a == 'share') shareDo();
    else if (a == 'load') loadCode();
    else if (a == 'wsetup') wipe('Reset setup?', 'Your setup goes back to the defaults.', () => { o = START(); persist(); mcr = null; flRefresh(); toast('Setup reset') });
    else if (a == 'wscen') wipe('Clear scenarios?', 'All saved scenarios are removed.', () => { saved = []; persist(); flRefresh(); toast('Scenarios cleared') });
    else if (a == 'wchal') wipe('Reset challenges?', 'Your cleared challenges are marked unfinished again.', () => { cleared = []; resetCO(); persist(); flRefresh(); toast('Challenges reset') });
  };
  document.addEventListener('input', e => {
    const t = e.target, d = t.dataset || {};
    if (t.tagName != 'INPUT') return;
    if (d.fk) { o[d.fk] = t.value === '' ? NaN : Number(t.value); upd() }
    else if (d.fck) { const p = d.fck.split(':'); CO[p[0]][p[1]] = t.value === '' ? NaN : Number(t.value) }
  });
  document.addEventListener('change', e => {
    const t = e.target, d = t.dataset || {};
    if (t.tagName != 'SELECT') return;
    if (t.id == 'fl_mck') { MCK = +t.value; mcr = null; persist(); toast(MCK.toLocaleString('en-US') + ' paths') }
  });
  document.addEventListener('toggle', e => { const t = e.target; if (t.classList && t.classList.contains('fl-r') && t.dataset.ri) open[t.dataset.ri] = t.open; if (t.open && t.closest && t.closest('#fl')) requestAnimationFrame(() => drawAll()) }, true);
  document.addEventListener('keydown', e => { if (e.key == 'Enter' && e.target.id == 'fl_code') { e.preventDefault(); loadCode() } });
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (ROUTE.v == 'flip') drawAll() }, 140) });

  /* ---------- view ---------- */
  U.fl = U.fl || 'sim';
  VIEWS.flip = function () {
    load();
    return vhead('Flip calculator', { sub: 'Project how a strategy compounds, and how it holds up.' }) + seg('Flip section', TABS_FL, U.fl, 'fltab', 'wide fl-seg') + `<div id="fl" class="fade-in">${tabHtml()}</div>`;
  };
  POST.flip = function () { flPost() };
})();
