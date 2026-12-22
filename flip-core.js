/* Kiroku Flip core: the maths only (no DOM), so it runs in the page, in a Web Worker and in the tests.
   Costs: `cost` is a per-trade cost in R. A win pays (rr - cost) R, a loss costs (1 + cost) R. */
var FlipCore = (function () {
  'use strict';
  var DEF = { cap: 100, rr: 5, n: 13, wr: 30, rounds: 4, mult: 3, cost: 0, model: 'script', mode: 'full', wd: 100, wp: 50, gate: false, maxA: 50 };
  var KEYS = ['cap', 'rr', 'n', 'wr', 'rounds', 'mult', 'cost', 'wd', 'wp', 'maxA'];
  var MODELS = ['script', 'real'];
  var fm = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  var fm0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  var fmc = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 });
  function m(x) { var a = Math.abs(x); return !isFinite(x) ? '—' : a >= 1e9 ? fmc.format(x) : a >= 1e5 ? fm0.format(x) : fm.format(x); }
  function pc(x) { return (x * 100).toFixed(1) + '%'; }
  var cost = function (q) { return q.cost > 0 ? q.cost : 0; };
  /* The Trading Flip script rounds with Python's round(), which sends .5 to the nearest even number. */
  function pyRound(x) { var r = Math.round(x); return (Math.abs(x % 1) === 0.5 && r % 2 !== 0) ? r - 1 : r; }
  /* model 'script' is the original Trading Flip script: whole-dollar rounding, and the next round starts from the target (take-home).
     Any other model leaves the setup as given ('real': one batch a round, compounding what the trades actually earn). */
  function norm(q) { return q.model === 'script' ? Object.assign({}, q, { mode: 'legacy', gate: false, cost: 0, script: true }) : q; }

  function validate(q) {
    var e = {};
    if (!(q.cap > 0)) e.cap = 'Starting capital must be above 0.'; else if (q.cap > 1e9) e.cap = 'Starting capital: use 1 billion or less.';
    if (!(q.rr > 0)) e.rr = 'Reward ratio must be above 0.'; else if (q.rr > 1000) e.rr = 'Reward ratio: use 1000 or less.';
    if (!(q.n > 0) || q.n % 1) e.n = 'Trades must be a whole number above 0.'; else if (q.n > 500) e.n = 'Use 500 trades or fewer per batch.';
    if (!(q.wr >= 0 && q.wr <= 100)) e.wr = 'Win rate must be from 0 to 100.';
    if (!(q.rounds > 0) || q.rounds % 1) e.rounds = 'Rounds must be a whole number above 0.'; else if (q.rounds > 24) e.rounds = 'Use 24 rounds or fewer.';
    if (!(q.mult > 0)) e.mult = 'Target multiple must be above 0.'; else if (q.mult > 1000) e.mult = 'Target multiple: use 1000 or less.';
    if (q.cost !== undefined && !(q.cost >= 0 && q.cost < q.rr && q.cost <= 5)) e.cost = 'Cost per trade must be 0 or more, and below the reward ratio.';
    if (q.mode === 'target' && !(q.wd >= 0)) e.wd = 'Withdrawal must be 0 or more.';
    if (q.mode === 'custom' && !(q.wp >= 0 && q.wp <= 100)) e.wp = 'Share must be from 0 to 100.';
    if (q.maxA !== undefined && !(q.maxA >= 1 && q.maxA <= 500 && q.maxA % 1 === 0)) e.maxA = 'Max batches must be a whole number from 1 to 500.';
    return e;
  }
  function isValid(q) { return !Object.keys(validate(q)).length; }

  function simScript(q) {
    var r = [], C = q.cap, wins = Math.floor(q.n * (q.wr / 100) + 1e-9);
    for (var i = 1; i <= q.rounds; i++) {
      var risk = pyRound(C / q.n), profit = pyRound(risk * q.rr), losses = q.n - wins;
      var G = wins * profit, D = losses * risk, NP = G - D, E = C + NP, T = C * q.mult;
      var need = profit > 0 ? pyRound(T / profit) : Infinity;
      /* wins that really get the capital to the target once the losing trades are paid for */
      var real = profit + risk > 0 ? Math.ceil((T - C + q.n * risk) / (profit + risk) - 1e-9) : Infinity;
      var take = pyRound(T);
      r.push({ i: i, C: C, R: risk, P: profit, W: wins, L: losses, G: G, D: D, NP: NP, E: E, T: T, need: need, realNeed: real, hit: E >= T - 1e-9, tk: take, nx: take, att: 1, steps: [{ C: C, R: risk, P: profit, W: wins, L: losses, NP: NP, E: E }], status: E >= T - 1e-9 ? 'Reached' : 'Not reached', stalled: false });
      C = take;
    }
    return r;
  }
  function sim(q0) {
    var q = norm(q0); if (q.script) return simScript(q);
    var r = [], c = cost(q), need = Math.ceil(q.n * (q.mult + c) / (q.rr + 1) - 1e-9), g = q.gate === true, ma = g ? (q.maxA > 0 ? q.maxA : 50) : 1;
    var wa = Math.floor(q.n * q.wr / 100 + 1e-9), la = q.n - wa, C = q.cap;
    for (var i = 1; i <= q.rounds; i++) {
      var T = q.mult * C, b = C, GG = 0, DD = 0, hit = false, st = [];
      for (var a = 0; a < ma; a++) {
        var Rk = b / q.n, P = Rk * (q.rr - c), G = wa * P, D = la * Rk * (1 + c), NP = G - D, E = Math.max(0, b + NP);
        st.push({ C: b, R: Rk, P: P, W: wa, L: la, G: G, D: D, NP: E - b, E: E }); GG += G; DD += D; b = E;
        if (b >= T - 1e-9) { hit = true; break; }
        if (NP <= 1e-9 || b <= 1e-9) break;
      }
      var stalled = g && !hit, status = hit ? 'Reached' : stalled ? (b <= 1e-9 ? 'Wiped out' : 'Stalled') : 'Not reached', tk = 0, nx = b;
      if (q.mode === 'target' && hit) { tk = Math.min(q.wd, b); nx = b - tk; } else if (q.mode === 'custom') { tk = b * q.wp / 100; nx = b - tk; } else if (q.mode === 'legacy') { tk = T; nx = T; }
      r.push({ i: i, C: C, R: st[0].R, P: st[0].P, W: wa * st.length, L: la * st.length, G: GG, D: DD, NP: b - C, E: b, T: T, need: need, hit: hit, tk: tk, nx: nx, att: st.length, steps: st, status: status, stalled: stalled });
      if (stalled) break;
      C = nx;
    }
    return r;
  }
  function fsum(q0, r) {
    var q = norm(q0), s = { g: 0, d: 0, np: 0, w: 0, l: 0, tk: 0, att: 0 };
    r.forEach(function (x) { s.g += x.G; s.d += x.D; s.np += x.NP; s.w += x.W; s.l += x.L; s.tk += x.tk; s.att += x.att; });
    var z = r[r.length - 1]; if (q.mode === 'legacy' && !q.script) s.tk = 0;
    if (q.script) { s.tk = z.tk; s.hits = r.filter(function (x) { return x.hit; }).length; s.keep = z.nx; s.end = z.E; s.total = z.nx; s.ret = (z.nx - q.cap) / q.cap; s.tradeRet = (z.E - q.cap) / q.cap; return s; }
    s.end = z.E; s.keep = z.nx; s.total = s.keep + s.tk; s.ret = (s.total - q.cap) / q.cap; return s;
  }
  function warns(q0, r) {
    var q = norm(q0);
    if (q.script) {
      var w0 = [], be0 = 1 / (q.rr + 1), miss = r.filter(function (x) { return !x.hit; }), z0 = r[0];
      if (q.wr / 100 < be0) w0.push(['bad', 'A ' + q.wr + '% win rate is below the ' + pc(be0) + ' break-even for ' + q.rr + ':1, so trading alone loses money over time.']);
      if (miss.length) w0.push(['bad', 'In ' + miss.length + ' of ' + r.length + ' rounds the trades fall short of the ' + q.mult + 'x target (round ' + miss[0].i + ': ' + m(miss[0].E) + ' against ' + m(miss[0].T) + '). The script still credits the target as take-home, so its later rounds are optimistic.']);
      if (z0.realNeed > q.n) w0.push(['bad', 'Reaching the target needs ' + z0.realNeed + ' wins in a batch of only ' + q.n + ' trades, so it cannot be reached.']);
      else if (miss.length) w0.push(['', 'Round 1 needs about ' + z0.realNeed + ' wins out of ' + q.n + ' to reach the target. Your win rate gives ' + z0.W + '.']);
      if (Math.abs(z0.W / q.n * 100 - q.wr) > 0.05) w0.push(['info', 'Wins are rounded down: ' + q.wr + '% of ' + q.n + ' trades is ' + z0.W + ' wins (' + pc(z0.W / q.n) + ').']);
      if (r.some(function (x) { return x.C / q.n !== x.R; })) w0.push(['info', 'Risk per trade and profit per win are rounded to whole dollars, as in the script.']);
      w0.push(['info', 'Next round starts from the take-home, the full target, not from what the trades earned.']);
      return w0;
    }
    var w = [], c = cost(q), be = (1 + c) / (q.rr + 1), wa = Math.floor(q.n * q.wr / 100 + 1e-9), eff = wa / q.n, g = q.gate === true, z = r[r.length - 1], gain = (wa * (q.rr + 1) - q.n * (1 + c)) / q.n;
    if (q.wr / 100 < be) w.push(['bad', 'A ' + q.wr + '% win rate is below the ' + pc(be) + ' break-even for ' + q.rr + ':1' + (c ? ' after costs' : '') + ', so expected results are negative.']);
    else if (eff < be) w.push(['bad', 'After rounding down to whole wins, the effective win rate is ' + pc(eff) + ', below the ' + pc(be) + ' break-even.']);
    if (g) {
      if (z.stalled) w.push(['bad', z.status === 'Wiped out' ? 'Round ' + z.i + ' wiped out the account, so no later round can start.' : gain <= 0 ? 'Round ' + z.i + ' cannot reach its ' + m(z.T) + ' target: each batch of ' + q.n + ' trades returns ' + pc(gain) + '. No later round can start.' : 'Round ' + z.i + ' did not reach its ' + m(z.T) + ' target within ' + (q.maxA || 50) + ' batches, so no later round can start.']);
      else w.push(['info', 'Each round waits for its ' + q.mult + 'x target. That took ' + r.reduce(function (a, x) { return a + x.att; }, 0) + ' batches of trades across ' + r.length + ' round' + (r.length > 1 ? 's' : '') + '.']);
    } else {
      var neg = r.filter(function (x) { return x.NP < -0.005; }).map(function (x) { return x.i; }), need = r[0].need;
      if (neg.length) w.push(['bad', 'Net loss in round' + (neg.length > 1 ? 's ' : ' ') + neg.join(', ') + '.']);
      if (need > q.n) w.push(['bad', 'The target needs ' + need + ' wins but each round has only ' + q.n + ' trades, so it cannot be reached.']);
      else { var mi = r.filter(function (x) { return !x.hit; }).length; if (mi) w.push(['', 'The ' + q.mult + 'x target is not reached in ' + mi + ' of ' + r.length + ' rounds. Expected wins are ' + wa + ' against ' + need + ' needed.']); }
    }
    if (Math.abs(eff * 100 - q.wr) > 0.05) w.push(['info', 'Wins are rounded down: ' + q.wr + '% of ' + q.n + ' trades is ' + wa + ' wins (' + pc(eff) + ').']);
    if (q.mode === 'legacy') w.push(['bad', 'Original script mode copies the target into the next round instead of using what you earned, so ending capital, return and the random paths are overstated. Use another mode for realistic numbers.']);
    return w;
  }

  function rng(s) { return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function pct(a, p) { return a[Math.min(a.length - 1, Math.floor(p * a.length))]; }
  /* lim: work budget in simulated trades. The page uses a small one, the worker a big one. */
  function mc(q0, sd, K, lim) {
    var q = norm(q0); if (q.script) q = Object.assign({}, q, { mode: 'full', script: false });   /* risk always uses what the trades actually earn, never the script's take-home */
    var rnd = rng(sd), p = q.wr / 100, c = cost(q), R = q.rounds, g = q.gate === true, ma = g ? (q.maxA > 0 ? q.maxA : 50) : 1, fin = [], dds = [], stk = [], by = [], mxl = Math.min(q.n, 20), hs = [], i;
    var wipe = 0, hit = 0, stall = 0, att = 0, ra = 0, tc = 0; lim = lim || 2e7;
    for (i = 0; i < R; i++) by.push([]); for (i = 0; i <= mxl; i++) hs.push(0);
    for (var k = 0; k < K; k++) {
      if (tc > lim && k >= 100) break;
      var C = q.cap, tk = 0, pk = C, dd = 0, run = 0, best = 0, h = false, wp = false, sx = false;
      for (var r = 0; r < R; r++) {
        var T = q.mult * C, b = C, a = 0;
        while (a < ma) {
          var Rk = b / q.n; a++; tc += q.n;
          for (var t = 0; t < q.n; t++) {
            if (rnd() < p) { b += Rk * (q.rr - c); run = 0; } else { b -= Rk * (1 + c); if (b < 0) b = 0; run++; if (run > best) best = run; }
            if (b > pk) pk = b; var d = pk > 0 ? (pk - b) / pk : 0; if (d > dd) dd = d;
          }
          if (b <= 1e-9 * q.cap || b >= T - 1e-9) break;
        }
        var good = b >= T - 1e-9; att += a; ra++; by[r].push(b); if (good) h = true;
        if (b <= 1e-9 * q.cap) { C = 0; wp = true; for (var z = r + 1; z < R; z++) by[z].push(0); break; }
        if (g && !good) { C = b; sx = true; for (var z2 = r + 1; z2 < R; z2++) by[z2].push(b); break; }
        var w = 0, nx = b;
        if (q.mode === 'target' && good) { w = Math.min(q.wd, b); nx = b - w; } else if (q.mode === 'custom') { w = b * q.wp / 100; nx = b - w; }
        if (q.mode === 'legacy') { nx = T; pk = T; }
        tk += w; if (w > 0) pk = nx; C = nx;
      }
      fin.push(C + tk); dds.push(dd); stk.push(best); if (wp) wipe++; if (sx) stall++; if (h) hit++; hs[Math.min(best, mxl)]++;
    }
    var N = fin.length, asc = function (x, y) { return x - y; }; fin.sort(asc); dds.sort(asc); stk.sort(asc);
    var lo = [], md = [], up = []; by.forEach(function (a) { a.sort(asc); lo.push(pct(a, .1)); md.push(pct(a, .5)); up.push(pct(a, .9)); });
    return { K: N, asked: K, pProfit: fin.filter(function (x) { return x > q.cap; }).length / N, pTarget: hit / N, pWipe: wipe / N, pStall: stall / N, avgAtt: ra ? att / ra : 0, f10: pct(fin, .1), f50: pct(fin, .5), f90: pct(fin, .9), ddMed: pct(dds, .5), dd90: pct(dds, .9), ddHalf: dds.filter(function (x) { return x >= .5; }).length / N, stkMed: pct(stk, .5), stkMax: stk[N - 1], hist: hs, lo: lo, md: md, up: up, mxl: mxl, n: q.n };
  }

  /* Suggest a setup from real journal trades (Kiroku trade objects: result, r). Returns null when there is too little data. */
  function fromTrades(trades, min) {
    var t = trades.filter(function (x) { return x && (x.result === 'win' || x.result === 'loss' || x.result === 'be'); });
    if (t.length < (min || 10)) return null;
    var wins = t.filter(function (x) { return x.result === 'win'; }), loss = t.filter(function (x) { return x.result === 'loss'; });
    var avg = function (a) { return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : 0; };
    var aw = avg(wins.map(function (x) { return Math.abs(x.r || 0); })), al = avg(loss.map(function (x) { return Math.abs(x.r || 0); }));
    var days = {}; t.forEach(function (x) { days[x.date] = (days[x.date] || 0) + 1; });
    var perDay = t.length / Math.max(1, Object.keys(days).length);
    var rr = al > 0 ? aw / al : aw;
    return { n: t.length, wr: Math.round(wins.length / t.length * 1000) / 10, rr: Math.round(Math.max(.1, rr || 1) * 100) / 100, tpd: Math.max(1, Math.min(500, Math.round(perDay))) };
  }

  return { pyRound: pyRound, norm: norm, DEF: DEF, KEYS: KEYS, validate: validate, isValid: isValid, sim: sim, fsum: fsum, warns: warns, mc: mc, rng: rng, m: m, pc: pc, fromTrades: fromTrades };
})();
