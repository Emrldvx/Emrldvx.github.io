/* Flip core tests. Open tests/index.html in a browser, or run with any JS runtime that loads flip-core.js first. */
(function (g) {
  const F = g.FlipCore, out = []; let fails = 0;
  const eq = (a, b, name, tol) => { const ok = tol != null ? Math.abs(a - b) <= tol : JSON.stringify(a) === JSON.stringify(b); if (!ok) fails++; out.push((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' (got ' + a + ', want ' + b + ')')) };
  const base = Object.assign({}, F.DEF, { model: 'real', gate: false, cost: 0, mode: 'full' });

  eq(F.isValid(F.DEF), true, 'defaults are valid');
  eq(!!F.validate(Object.assign({}, base, { n: 0 })).n, true, 'zero trades rejected');
  eq(!!F.validate(Object.assign({}, base, { wr: 101 })).wr, true, 'win rate above 100 rejected');
  eq(!!F.validate(Object.assign({}, base, { cost: 6 })).cost, true, 'cost above reward rejected');
  eq(!!F.validate(Object.assign({}, base, { cap: NaN })).cap, true, 'NaN capital rejected');

  // 13 trades, 30% win => 3 wins, 10 losses, 5:1. Risk per trade 100/13. Net = (3*5 - 10) * 100/13.
  let r = F.sim(base); eq(r.length, 4, 'four rounds');
  eq(r[0].W, 3, 'wins rounded down', 0); eq(r[0].L, 10, 'losses');
  eq(r[0].NP, 5 * 100 / 13, 'round 1 net profit', 1e-9);
  eq(r[1].C, r[0].E, 'full compounding carries capital', 1e-9);

  // Costs: win pays (rr - c), loss costs (1 + c)
  r = F.sim(Object.assign({}, base, { cost: .1 }));
  eq(r[0].NP, (3 * (5 - .1) - 10 * 1.1) * 100 / 13, 'cost reduces profit', 1e-9);
  eq(F.sim(Object.assign({}, base, { cost: .1 }))[0].need, Math.ceil(13 * 3.1 / 6 - 1e-9), 'wins needed with cost');

  // Gate: keeps going until the target is reached
  r = F.sim(Object.assign({}, base, { gate: true })); eq(r.every(x => x.hit), true, 'gated rounds reach target'); eq(r[0].att > 1, true, 'gated round takes several batches');
  // Stall: negative edge never reaches target
  r = F.sim(Object.assign({}, base, { gate: true, wr: 5 })); eq(r[r.length - 1].stalled, true, 'negative edge stalls');

  // Withdraw modes
  r = F.sim(Object.assign({}, base, { mode: 'custom', wp: 50 })); eq(r[0].tk, r[0].E / 2, 'custom withdraws a share', 1e-9);
  r = F.sim(Object.assign({}, base, { mode: 'target', wd: 1e9, gate: true })); eq(r[0].tk, r[0].E, 'target withdrawal capped at capital', 1e-9);

  // Totals
  r = F.sim(base); const s = F.fsum(base, r); eq(s.np, r.reduce((a, x) => a + x.NP, 0), 'summary net adds up', 1e-9);

  // Monte Carlo is deterministic per seed and bounded
  const a = F.mc(base, 1, 300), b = F.mc(base, 1, 300), c = F.mc(base, 2, 300);
  eq(a.pProfit, b.pProfit, 'same seed, same result'); eq(a.pProfit === c.pProfit && a.f50 === c.f50, false, 'different seed differs');
  eq(a.pProfit >= 0 && a.pProfit <= 1 && a.pWipe >= 0 && a.pWipe <= 1, true, 'probabilities bounded');
  eq(a.hist.reduce((x, y) => x + y, 0), a.K, 'histogram counts every path');
  eq(F.mc(Object.assign({}, base, { wr: 100, rr: 1 }), 3, 100).pProfit, 1, 'certain wins always profit');
  eq(F.mc(Object.assign({}, base, { cost: 4.9, rr: 5, wr: 50 }), 3, 100).pProfit < .5, true, 'huge cost hurts');

  // Journal import
  const mk = (res, rr, d) => ({ result: res, r: res == 'win' ? rr : res == 'loss' ? -1 : 0, date: d });
  eq(F.fromTrades([mk('win', 2, 'a')]), null, 'too few trades gives nothing');
  const ts = []; for (let i = 0; i < 10; i++) ts.push(mk(i < 4 ? 'win' : 'loss', 3, 'd' + (i % 5)));
  const f = F.fromTrades(ts); eq(f.wr, 40, 'journal win rate'); eq(f.rr, 3, 'journal reward ratio'); eq(f.tpd, 2, 'journal trades per day');

  // The Trading Flip script: whole-dollar rounding, Python round(), take-home = target
  eq(F.pyRound(7.5), 8, 'python round 7.5 goes to even 8'); eq(F.pyRound(2.5), 2, 'python round 2.5 goes to even 2'); eq(F.pyRound(7.69), 8, 'python round 7.69');
  const sc = F.sim(Object.assign({}, F.DEF, { model: 'script' }));
  eq([sc[0].R, sc[0].P, sc[0].W, sc[0].G, sc[0].D, sc[0].NP, sc[0].E, sc[0].T, sc[0].need, sc[0].tk], [8, 40, 3, 120, 80, 40, 140, 300, 8, 300], 'script round 1 matches the Python output');
  eq([sc[1].C, sc[1].R, sc[1].P, sc[1].NP, sc[1].E, sc[1].T, sc[1].tk], [300, 23, 115, 115, 415, 900, 900], 'script round 2 starts from take-home');
  eq(sc.every(x => !x.hit), true, 'script flags rounds that miss the target');
  eq(F.fsum(F.DEF, sc).keep, sc[3].tk, 'script final take-home');
  eq(F.sim(Object.assign({}, F.DEF, { model: 'script', cap: 1000, n: 10, wr: 50, rr: 5 }))[0].hit, true, 'script flags a round that hits the target');
  eq(F.warns(F.DEF, sc).some(w => w[0] == 'bad'), true, 'script warns when trades fall short');
  // Risk on the script uses what trades actually earn, so outcomes spread out
  const rm = F.mc(Object.assign({}, F.DEF, { model: 'script' }), 5, 300); eq(rm.f10 < rm.f50 && rm.f50 <= rm.f90, true, 'script risk paths spread out');
  eq(rm.f10 !== F.sim(F.DEF)[3].tk, true, 'script risk is not pinned to the take-home');
  g.FLIP_TEST_RESULT = { out, fails };
  if (g.document) { const pre = g.document.getElementById('out'); if (pre) pre.textContent = out.join('\n') + '\n\n' + (fails ? fails + ' FAILED' : 'ALL ' + out.length + ' PASSED') }
})(typeof window != 'undefined' ? window : globalThis);
