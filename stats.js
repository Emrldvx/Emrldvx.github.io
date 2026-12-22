'use strict';
/* Kiroku analytics: range control, headline number, charts with a scrubber, rules and patterns. */
const shortD = d => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
function rangeB() {
  const a = U.anchor, y = a.getFullYear(), m = a.getMonth();
  if (U.rg == 'all') return null;
  if (U.rg == 'm') return [ymd(new Date(y, m, 1)), ymd(new Date(y, m + 1, 0)), new Date(y, m).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })];
  if (U.rg == 'y') return [y + '-01-01', y + '-12-31', String(y)];
  const d = new Date(a); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const e = new Date(d); e.setDate(d.getDate() + 6);
  return [ymd(d), ymd(e), shortD(ymd(d)) + ' – ' + shortD(ymd(e))];
}
const rangeLabel = () => { const b = rangeB(); return b ? b[2] : 'All time' };
function sTrades() { const b = rangeB(); return S.trades.filter(t => (!b || (t.date >= b[0] && t.date <= b[1])) && (!U.af.a || t.acc == U.af.a) && (!U.af.s || t.st == U.af.s)).sort((a, b) => a.ts - b.ts) }
function shiftRange(d) {
  const a = new Date(U.anchor);
  if (U.rg == 'm') { a.setDate(1); a.setMonth(a.getMonth() + d) } else if (U.rg == 'y') a.setFullYear(a.getFullYear() + d); else a.setDate(a.getDate() + 7 * d);
  U.anchor = a;
}
const atEnd = () => { const b = rangeB(); return !b || b[1] >= ymd(new Date()) };

function rangeBarHtml() {
  const multi = S.accs.length > 1 || S.strats.length > 1, n = (U.af.a ? 1 : 0) + (U.af.s ? 1 : 0);
  const filt = multi ? `<button type="button" class="ib tint" data-a="afilter" aria-label="Filters${n ? ', ' + n + ' active' : ''}">${ic('tune')}${n ? `<i class="badge">${n}</i>` : ''}</button>` : '';
  if (U.rg == 'all') return `<div class="stepr"><span class="stepr-l">All time</span>${filt}</div>`;
  return `<div class="stepr"><button type="button" class="ib" data-a="rshift" data-v="-1" aria-label="Previous ${({ w: 'week', m: 'month', y: 'year' })[U.rg]}">${ic('chevron_left')}</button><span class="stepr-l" aria-live="polite">${esc(rangeLabel())}</span><button type="button" class="ib" data-a="rshift" data-v="1" aria-label="Next ${({ w: 'week', m: 'month', y: 'year' })[U.rg]}" ${atEnd() ? 'disabled' : ''}>${ic('chevron_right')}</button>${filt}</div>`;
}
const srow = (l, v, c) => `<div class="row"><span class="row-l">${l}</span><span class="row-v ${c || ''}">${v}</span></div>`;
const trow2 = (name, sub, val, c) => `<div class="row"><span class="row-t"><b>${esc(name)}</b><small>${sub}</small></span><span class="row-v big ${c || ''}">${val}</span></div>`;

function anBody() {
  const ts = sTrades();
  if (!ts.length) return emptyState('event_busy', 'No trades in ' + esc(rangeLabel()), U.rg == 'all' ? 'Nothing matches these filters.' : 'Try another period, or look at everything you’ve logged.', U.rg == 'all' ? '' : '<button type="button" class="btn" data-a="rg" data-v="all">View all time</button>');
  const tot = sum(ts.map(t => t.r || 0)), w = ts.filter(t => t.result == 'win').length;
  return `<section class="headline" aria-label="Summary"><p class="hl-l">Total R · ${esc(rangeLabel())}</p><p class="hl-n ${tone(tot)}" data-count="${tot}" data-fmt="r">${fR(tot)}</p><p class="hl-s">${pl(ts.length, 'trade')} · ${Math.round(w / ts.length * 100)}% win rate · rules followed ${Math.round(dScore(ts))}%</p><p class="hl-s small">R is the amount you risk on a trade, so +2R means you made twice that.</p></section>`
    + seg('Analytics section', [['ov', 'Overview'], ['rules', 'Rules'], ['pat', 'Patterns'], ['pairs', 'Pairs']], U.st, 'sttab', 'wide fl-seg') + `<div id="an" class="fade-in">${tabHtml(ts)}</div>`;
}
function tabHtml(ts) { return U.st == 'rules' ? rulesTab(ts) : U.st == 'pat' ? patTab(ts) : U.st == 'pairs' ? pairsTab(ts) : overviewTab(ts) }

function overviewTab(ts) {
  const m2 = byDay(ts), days = Object.keys(m2).sort(), w = ts.filter(t => t.result == 'win').length, l = ts.filter(t => t.result == 'loss').length, be = ts.length - w - l, tot = sum(ts.map(t => t.r || 0));
  const dr = days.map(d => [d, sum(m2[d].map(t => t.r || 0))]), bst = dr.reduce((a, b) => b[1] > a[1] ? b : a), wst = dr.reduce((a, b) => b[1] < a[1] ? b : a);
  let cw = 0, cl = 0, xw = 0, xl = 0; ts.forEach(t => { if (t.result == 'win') { cw++; cl = 0 } else if (t.result == 'loss') { cl++; cw = 0 } else cw = cl = 0; xw = Math.max(xw, cw); xl = Math.max(xl, cl) });
  let run = 0, md = 0; days.forEach(d => { if (dScore(m2[d]) >= S.thr) { run++; md = Math.max(md, run) } else run = 0 });
  const gw = sum(ts.filter(t => t.r > 0).map(t => t.r)), gl = -sum(ts.filter(t => t.r < 0).map(t => t.r)), pf = gl ? (gw / gl).toFixed(2) : (gw ? '∞' : '—');
  let pk = 0, cr = 0, mdd = 0; ts.forEach(t => { cr += t.r || 0; pk = Math.max(pk, cr); mdd = Math.max(mdd, pk - cr) });
  const all = ts.filter(t => t.score == 100).map(t => t.r || 0), oth = ts.filter(t => t.score < 100).map(t => t.r || 0);
  return `<div class="an-pair"><section class="card"><div class="card-h"><h2>Equity</h2>${seg('Equity unit', [['r', 'R'], ['p', 'P&L'], ['eq', 'Equity %']], U.eq, 'eq', 'sm')}</div><p class="readout" id="eq_read">&nbsp;</p><div id="c_eq" class="chartbox"></div></section>
  <section class="card"><div class="card-h"><h2>Daily rules followed</h2><span class="small mute">Dashed line: ${S.thr}% target</span></div><div id="c_bars" class="chartbox"></div></section></div>
  ${U.rg == 'm' ? calHtml(m2) : ''}
  <h3 class="cap">Key numbers</h3>
  <div class="kcards">
    <div class="kc"><small>Average per trade</small><b class="${tone(tot)}">${fR(tot / ts.length)}</b><span class="kc-s">Wins ${fR(avg(ts.filter(t => t.r > 0).map(t => t.r)))} · losses ${fR(avg(ts.filter(t => t.r < 0).map(t => t.r)))}</span></div>
    <div class="kc"><small>Profit factor</small><b>${pf}</b><span class="kc-s">${w} wins · ${l} losses · ${be} even</span></div>
    <div class="kc"><small>Max drawdown</small><b class="${mdd ? 'loss' : ''}">${fR(-mdd)}</b><span class="kc-s">Longest losing run ${pl(xl, 'trade')}</span></div>
    <div class="kc"><small>Rules streak</small><b>${pl(md, 'day')}</b><span class="kc-s">${all.length ? 'Avg ' + fR(avg(all)) + ' when every rule was followed' : 'Best run of days at or above ' + S.thr + '%'}</span></div>
  </div>
  <div class="bw">
    <div><small>Best day · ${esc(shortD(bst[0]))}</small><b class="${tone(bst[1])}">${fR(bst[1])}</b></div>
    <div><small>Worst day · ${esc(shortD(wst[0]))}</small><b class="${tone(wst[1])}">${fR(wst[1])}</b></div>
  </div>
  <details class="more an-all" id="an_all" ${U.ao === undefined ? (matchMedia('(min-width:1000px)').matches ? 'open' : '') : (U.ao ? 'open' : '')}><summary class="row row-sum"><span class="row-l">All stats</span><span class="row-v mute">16 numbers</span>${ic('keyboard_arrow_down', 'row-ch')}</summary>
  <div class="an-trio"><div><h3 class="cap">Results</h3><div class="grp">${srow('Trading days', days.length)}${srow('Trades', ts.length)}${srow('Wins · losses · breakeven', `${w} · ${l} · ${be}`)}${srow('Average R per trade', fR(tot / ts.length), tone(tot))}${srow('Profit factor', pf)}${srow('Average win · loss', fR(avg(ts.filter(t => t.r > 0).map(t => t.r))) + ' · ' + fR(avg(ts.filter(t => t.r < 0).map(t => t.r))))}${srow('Max drawdown', fR(-mdd), mdd ? 'loss' : '')}</div>
  </div><div><h3 class="cap">Best and worst</h3><div class="grp">${srow('Best day', shortD(bst[0]) + ' · ' + fR(bst[1]), tone(bst[1]))}${srow('Worst day', shortD(wst[0]) + ' · ' + fR(wst[1]), tone(wst[1]))}${srow('Longest winning run', pl(xw, 'trade'))}${srow('Longest losing run', pl(xl, 'trade'))}</div>
  </div><div><h3 class="cap">Rules followed</h3><div class="grp">${srow('Longest rules streak', pl(md, 'day'))}${srow('Avg R when every rule was followed', all.length ? fR(avg(all)) : '—', tone(avg(all)))}${srow('Avg R when a rule was skipped', oth.length ? fR(avg(oth)) : '—', tone(avg(oth)))}${srow('Trades with both charts', Math.round(ts.filter(t => t.b && t.a).length / ts.length * 100) + '%')}${srow('Logged after a daily limit', ts.filter(t => t.ovr).length)}</div></div></div></details>`;
}
function calHtml(m2) {
  const y = U.anchor.getFullYear(), m = U.anchor.getMonth(), n = new Date(y, m + 1, 0).getDate(), o = (new Date(y, m, 1).getDay() + 6) % 7;
  let c = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span class="cal-d" aria-hidden="true">${d}</span>`).join('') + '<span></span>'.repeat(o);
  for (let i = 1; i <= n; i++) {
    const k = ymd(new Date(y, m, i)), t = m2[k];
    if (!t) { c += `<span class="cal-c"><i class="dn">${i}</i></span>`; continue }
    const s = dScore(t), rs = sum(t.map(x => x.r || 0)), cls = U.hm == 'r' ? (rs > 0 ? 'w' : rs < 0 ? 'l' : 'n') : (s >= S.thr ? 'w' : 'a');
    c += `<button type="button" class="cal-c has ${cls}" data-a="caldy" data-v="${k}" aria-label="${fmtDay(k)}, ${pl(t.length, 'trade')}, ${fR(rs)}, rules followed ${Math.round(s)} percent"><i class="dn">${i}</i><span class="rv"><b>${rs > 0 ? '+' : ''}${+rs.toFixed(1)}</b><i>R</i></span></button>`;
  }
  return `<section class="card" id="cal"><div class="card-h"><h2>Calendar</h2>${seg('Calendar colours', [['d', 'Rules'], ['r', 'Result']], U.hm, 'hm', 'sm')}</div><div class="cal">${c}</div><p class="small mute legend"><i class="key w"></i>${U.hm == 'r' ? 'Profit' : S.thr + '% or more'} <i class="key ${U.hm == 'r' ? 'l' : 'a'}"></i>${U.hm == 'r' ? 'Loss' : 'Below ' + S.thr + '%'} · numbers are R · tap a day for its trades</p></section>`;
}
function impactRows(ts) {
  const m = {}; ts.forEach(t => t.rules.forEach(r => { const o = m[r.t] = m[r.t] || { f: [], s: [] }; (r.ok ? o.f : o.s).push(t.r || 0) }));
  return Object.entries(m).filter(([k, o]) => o.s.length && o.f.length).map(([k, o]) => ({ k, f: o.f, s: o.s, d: avg(o.f) - avg(o.s) })).sort((a, b) => b.d - a.d);
}
function rulesTab(ts) {
  const ra = {}; ts.forEach(t => t.rules.forEach(r => { const o = ra[r.t] = ra[r.t] || [0, 0]; o[1]++; if (r.ok) o[0]++ }));
  const imp = impactRows(ts), top = imp.find(x => x.d > 0);
  const take = top ? `Skipping “${esc(top.k)}” costs you the most: ${fR(avg(top.f))} on average when followed, ${fR(avg(top.s))} when skipped.` : 'Follow your rules on every trade and skip them on a few, and Kiroku shows which ones matter most.';
  const rows = Object.entries(ra);
  return `<p class="takeaway">${take}</p><section class="grp" aria-label="Rule adherence">${rows.length ? rows.map(([k, [a, b]]) => `<div class="row adh"><span class="row-t"><b>${esc(k)}</b><small>${a} of ${b} trades · ${Math.round(a / b * 100)}%</small></span><span class="bar" aria-hidden="true"><i style="width:${a / b * 100}%"></i></span></div>`).join('') : '<p class="row mute">No rules were checked in this period.</p>'}</section>
  ${imp.length ? `<details class="more2"><summary class="row row-sum"><span class="row-l">Rule impact details</span>${ic('keyboard_arrow_down', 'row-ch')}</summary><div class="grp">${imp.map(x => trow2(x.k, `Followed ${fR(avg(x.f))} (${x.f.length}) · Skipped ${fR(avg(x.s))} (${x.s.length})`, (x.d > 0 ? '+' : '') + (+x.d.toFixed(2)) + 'R', tone(x.d))).join('')}</div></details>` : ''}`;
}
function groupRows(ts, kf, order) {
  const m = {}; ts.forEach(t => (m[kf(t)] = m[kf(t)] || []).push(t));
  return Object.entries(m).sort((a, b) => order ? order.indexOf(a[0]) - order.indexOf(b[0]) : b[1].length - a[1].length).map(([k, a]) => { const r = avg(a.map(t => t.r || 0)); return trow2(k, `${pl(a.length, 'trade')} · ${Math.round(a.filter(t => t.result == 'win').length / a.length * 100)}% wins · rules followed ${Math.round(dScore(a))}%`, fR(r), tone(r)) }).join('');
}
function patTab(ts) {
  const em = {}; ts.forEach(t => (t.emo || []).forEach(e => (em[e] = em[e] || []).push(t)));
  const ee = Object.entries(em).filter(([k, a]) => a.length >= 2).map(([k, a]) => [k, avg(a.map(t => t.r || 0)), a.length]).sort((a, b) => b[1] - a[1]);
  const ftake = ee.length >= 2 ? `Your best trades came when you felt ${esc(ee[0][0])} (${fR(ee[0][1])} on average over ${ee[0][2]} trades). ${esc(ee[ee.length - 1][0])} was the hardest (${fR(ee[ee.length - 1][1])} over ${ee[ee.length - 1][2]}).` : 'Tag how you felt on each trade. After a few, Kiroku shows which moods help and which cost you.';
  const B = ['Night (00–06)', 'Morning (06–12)', 'Afternoon (12–18)', 'Evening (18–24)'], tb = {}; ts.forEach(t => { const k = B[Math.floor(new Date(t.ts).getHours() / 6)]; (tb[k] = tb[k] || []).push(t) });
  const tbe = Object.entries(tb).map(([k, a]) => [k, avg(a.map(t => t.r || 0)), a.length]).sort((a, b) => b[1] - a[1]);
  const ttake = tbe.length >= 2 ? `You trade best in the ${esc(tbe[0][0].split(' ')[0].toLowerCase())} (${fR(tbe[0][1])} on average over ${tbe[0][2]} trades).` : 'Trade at different times of day to see when you perform best.';
  const sn = new Set(ts.map(t => t.sname)).size > 1, st = streaks();
  const frows = Object.entries(em).sort((a, b) => b[1].length - a[1].length).map(([k, a]) => { const r = avg(a.map(t => t.r || 0)); return trow2(k, `${pl(a.length, 'trade')} · ${Math.round(a.filter(t => t.result == 'win').length / a.length * 100)}% wins`, fR(r), tone(r)) }).join('');
  return `<h3 class="cap">Feelings</h3><p class="takeaway">${ftake}</p>${frows ? `<details class="more2"><summary class="row row-sum"><span class="row-l">Feelings by outcome</span>${ic('keyboard_arrow_down', 'row-ch')}</summary><div class="grp">${frows}</div></details>` : ''}
  ${sn ? `<h3 class="cap">Strategies</h3><div class="grp">${groupRows(ts, t => t.sname || 'No strategy')}</div>` : ''}
  <h3 class="cap">Time of day</h3><p class="takeaway">${ttake}</p><div class="grp">${groupRows(ts, t => B[Math.floor(new Date(t.ts).getHours() / 6)], B)}</div>
  <h3 class="cap">Streaks</h3><div class="grp">${srow('Rules streak', pl(st.cur, 'day') + ' · best ' + st.best)}${srow('Days with a trade logged', pl(st.trade, 'day'))}${srow('Winning run', pl(st.win, 'trade'))}</div>`;
}

/* ---------- charts (SVG drawn at the real width, so text stays readable) ---------- */
function eqData(ts) {
  const m2 = byDay(ts), days = Object.keys(m2).sort(), tb = sum(S.accs.map(c => c.bal)) || 1; let cum = 0;
  return { days, v: days.map(d => { cum += sum(m2[d].map(t => U.eq == 'r' ? t.r || 0 : t.pnl || 0)); return U.eq == 'eq' ? cum / tb * 100 : cum }) };
}
const eqFmt = () => U.eq == 'r' ? fR : U.eq == 'p' ? fM : v => (v > 0 ? '+' : '') + v.toFixed(2) + '%';
function drawEq(animate) {
  const box = $('#c_eq'); if (!box) return; const { days, v } = eqData(sTrades()); if (!v.length) return;
  const f = eqFmt(), W = Math.max(240, Math.round(box.clientWidth)), H = 200, pl_ = 14, pr = 14, pt = 12, pb = 28, n = v.length;
  const mn = Math.min(0, ...v), mx = Math.max(0, ...v), rg = (mx - mn) || 1, x = i => n < 2 ? W / 2 : pl_ + i * (W - pl_ - pr) / (n - 1), y = a => H - pb - (a - mn) / rg * (H - pb - pt);
  const pts = v.map((a, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(a).toFixed(1)).join(''), last = v[n - 1], col = last >= 0 ? 'var(--win)' : 'var(--loss)';
  box.innerHTML = `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Equity curve from ${shortD(days[0])} to ${shortD(days[n - 1])}, ending at ${f(last)}. Highest ${f(Math.max(...v))}, lowest ${f(Math.min(...v))}.">
   <line x1="${pl_}" x2="${W - pr}" y1="${y(0)}" y2="${y(0)}" class="zero"/>
   ${n > 1 ? `<path d="${pts}L${x(n - 1)} ${y(0)}L${x(0)} ${y(0)}Z" class="area" style="fill:${col}"/>` : ''}
   <path class="ln" d="${pts}" style="stroke:${col}"/>${n <= 31 ? v.map((a, i) => `<circle cx="${x(i)}" cy="${y(a)}" r="3" style="fill:${col}"/>`).join('') : ''}
   <text x="${pl_}" y="${H - 8}" class="ax">${shortD(days[0])}</text><text x="${W - pr}" y="${H - 8}" class="ax" text-anchor="end">${n > 1 ? shortD(days[n - 1]) : ''}</text>
   <line class="guide" y1="${pt}" y2="${H - pb}" x1="0" x2="0"/><circle class="gdot" r="5" cx="0" cy="0" style="fill:${col}"/></svg>`;
  const rd = $('#eq_read'), svg = $('svg', box), guide = $('.guide', box), gdot = $('.gdot', box);
  const show = i => { rd.textContent = shortD(days[i]) + ' · ' + f(v[i]); rd.classList.remove('idle'); guide.setAttribute('x1', x(i)); guide.setAttribute('x2', x(i)); guide.style.opacity = 1; gdot.setAttribute('cx', x(i)); gdot.setAttribute('cy', y(v[i])); gdot.style.opacity = 1 };
  const reset = () => { rd.textContent = shortD(days[n - 1]) + ' · ' + f(last); rd.classList.add('idle'); guide.style.opacity = 0; gdot.style.opacity = 0 };
  const at = e => { const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) * (W / r.width); let b = 0, bd = 1e9; for (let i = 0; i < n; i++) { const d = Math.abs(x(i) - px); if (d < bd) { bd = d; b = i } } show(b) };
  svg.addEventListener('pointerdown', at); svg.addEventListener('pointermove', at); svg.addEventListener('pointerleave', reset); svg.addEventListener('pointerup', e => { if (e.pointerType != 'mouse') setTimeout(reset, 1400) });
  reset();
  if (animate && !RM.matches && n > 1) { const p = $('.ln', box), L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L; p.getBoundingClientRect(); p.style.transition = 'stroke-dashoffset 600ms var(--ease-out)'; p.style.strokeDashoffset = 0; $('.area', box).classList.add('fadein') }
}
function drawBars(animate) {
  const box = $('#c_bars'); if (!box) return; const m2 = byDay(sTrades()), days = Object.keys(m2).sort(), v = days.map(d => dScore(m2[d])); if (!v.length) return;
  const W = Math.max(240, Math.round(box.clientWidth)), H = 170, pl_ = 8, pr = 8, pt = 22, pb = 26, n = v.length, st = (W - pl_ - pr) / n, bw = Math.max(3, Math.min(34, st * .7)), ty = H - pb - S.thr / 100 * (H - pt - pb);
  box.innerHTML = `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily rules followed from ${shortD(days[0])} to ${shortD(days[n - 1])}. Average ${Math.round(avg(v))} percent. ${v.filter(a => a >= S.thr).length} of ${n} days met the ${S.thr} percent target.">
   ${v.map((a, i) => { const h = Math.max(2, a / 100 * (H - pt - pb)), bx = pl_ + i * st + (st - bw) / 2; return `<rect class="bar${animate ? ' grow' : ''}" style="fill:${a >= S.thr ? 'var(--acc)' : 'var(--amb)'};animation-delay:${i * 20}ms" x="${bx}" y="${H - pb - h}" width="${bw}" height="${h}" rx="${Math.min(4, bw / 2)}"/>${n <= 14 ? `<text x="${bx + bw / 2}" y="${H - pb - h - 5}" class="ax" text-anchor="middle">${Math.round(a)}</text>` : ''}` }).join('')}
   <line x1="${pl_}" x2="${W - pr}" y1="${ty}" y2="${ty}" class="zero"/>
   <text x="${pl_}" y="${H - 8}" class="ax">${shortD(days[0])}</text><text x="${W - pr}" y="${H - 8}" class="ax" text-anchor="end">${n > 1 ? shortD(days[n - 1]) : ''}</text></svg>`;
}

/* ---------- view ---------- */
VIEWS.stats = function () {
  const head = vhead('Analytics', { sub: 'How well did I trade, and what did it produce?', right: S.trades.length ? `<button type="button" class="ib" data-a="share" aria-label="Share or export">${ic('ios_share')}</button>` : '' });
  if (!S.trades.length) return head + emptyState('monitoring', 'Not enough data yet', 'Log a few trades and your performance charts appear here.', '<button type="button" class="btn" data-a="add">Log first trade</button>');
  return head + `<div class="an-ctl">` + seg('Range', [['w', 'Week'], ['m', 'Month'], ['y', 'Year'], ['all', 'All']], U.rg, 'rg', 'wide') + `<div id="anr">${rangeBarHtml()}</div></div><div id="anb">${anBody()}</div>`;
};
POST.stats = function (m) { anPost(m) };
function anPost(root, force) { const first = reveal('stats', root); drawEq(first); drawBars(first) }
function anRefresh(fade) {
  const r = $('#anr'), b = $('#anb'); if (!r || !b) return; r.innerHTML = rangeBarHtml(); b.innerHTML = anBody();
  if (fade && !RM.matches) { b.classList.remove('fade-in'); void b.offsetWidth; b.classList.add('fade-in') }
  drawEq(false); drawBars(false);
}
function anTabRefresh() { const a = $('#an'); if (!a) return; a.innerHTML = tabHtml(sTrades()); if (!RM.matches) { a.classList.remove('fade-in'); void a.offsetWidth; a.classList.add('fade-in') } drawEq(false); drawBars(false) }
function shareSheet() {
  const r = (a, i, t, s) => `<button type="button" class="row link" data-a="${a}"><span class="tile">${ic(i)}</span><span class="row-t"><b>${t}</b><small>${s}</small></span>${ic('chevron_right', 'row-ch')}</button>`;
  sheet({ cls: 'action', label: 'Share or export', html: sheetBar('Share', '') + `<div class="sh-scroll"><div class="sh-in"><div class="grp">${r('rep', 'print', 'Print or save as PDF', 'A report of ' + esc(rangeLabel()))}${r('csv', 'table_view', 'Export CSV', 'Every trade, for a spreadsheet')}</div></div></div>` });
}
function rep() {
  const ts = sTrades(); if (!ts.length) return toast('No trades in this period');
  const w = ts.filter(t => t.result == 'win').length, tot = sum(ts.map(t => t.r || 0)), pnl = sum(ts.map(t => t.pnl || 0));
  closeAll(() => sheet({ cls: 'form report', label: 'Trading report', html: `<div class="sh-bar" data-np><button type="button" class="ib" data-a="x" aria-label="Close">${ic('close')}</button><h2>Report</h2><button type="button" class="btn sm" data-a="prt">Print / PDF</button></div><div class="sh-scroll"><div class="sh-in">
   <h1 class="rep-h">Trading report · ${esc(rangeLabel())}</h1><p class="sub">${U.af.a ? esc(acc(U.af.a).name) + ' · ' : ''}${U.af.s && strat(U.af.s) ? esc(strat(U.af.s).name) + ' · ' : ''}${pl(ts.length, 'trade')} · ${Math.round(w / ts.length * 100)}% win rate · ${fR(tot)} · ${fM(pnl)} · rules followed ${Math.round(dScore(ts))}%</p>
   <div class="grp">${ts.map(t => `<div class="row"><span class="row-t"><b>${esc(t.instr || 'Untitled')}</b><small>${esc(String(t.date).slice(5))} · ${esc(t.sname)} · ${resTag(t)[0]} · rules followed ${Math.round(t.score)}%</small></span><span class="row-v ${resTag(t)[1]}">${fR(t.r)} · ${fM(t.pnl || 0)}</span></div>`).join('')}</div></div></div>` }));
}

/* a day opened from the calendar: its trades in a drawer, without leaving Analytics */
function daySheet(d) {
  const ts = S.trades.filter(t => t.date == d).sort((a, b) => a.ts - b.ts), r = sum(ts.map(t => t.r || 0));
  sheet({ cls: 'form', label: fmtDay(d), html: sheetBar(fmtDay(d), '') + `<div class="sh-scroll"><div class="sh-in">
   <section class="dh"><div class="dh-l"><span class="tag ${tone(r)}">${pl(ts.length, 'trade')}</span><p class="mute">Rules followed ${Math.round(dScore(ts))}%</p></div><div class="dh-r ${tone(r)}">${fR(r)}</div></section>
   <div class="grp">${ts.map(t => trow(t)).join('')}</div>
   <button type="button" class="btn g wide" data-a="day" data-v="${d}">Open in Journal</button></div></div>` });
}

/* ---------- Pairs: which instruments are worth trading, from your own results ---------- */
U.pf = U.pf || { min: 5, sort: 'exp', side: '' };
const PSORT = [['exp', 'Best expectancy'], ['tot', 'Total R'], ['wr', 'Win rate'], ['n', 'Most traded'], ['disc', 'Most rules followed']];
function pairStats(ts) {
  const g = {}; ts.filter(t => !U.pf.side || t.side == U.pf.side).forEach(t => { const k = t.instr || 'Untitled'; (g[k] = g[k] || []).push(t) });
  return Object.entries(g).map(([k, a]) => {
    const w = a.filter(t => t.result == 'win'), l = a.filter(t => t.result == 'loss'), gw = sum(w.map(t => t.r || 0)), gl = -sum(l.map(t => t.r || 0));
    return { k, n: a.length, wr: w.length / a.length * 100, exp: avg(a.map(t => t.r || 0)), tot: sum(a.map(t => t.r || 0)), pf: gl ? gw / gl : gw ? Infinity : 0, disc: avg(a.map(t => t.score)) };
  });
}
const pairTone = p => p.exp > 0.05 ? 'fav' : p.exp < -0.05 ? 'avoid' : 'flat';
const conf = n => n >= 20 ? 'solid sample' : n >= 8 ? 'building a sample' : 'early read';
function pairsTab(ts) {
  const min = U.pf.min, all = pairStats(ts), ok_ = all.filter(p => p.n >= Math.max(1, min)), key = U.pf.sort;
  const list = ok_.slice().sort((a, b) => key == 'n' ? b.n - a.n : (b[key] - a[key]) || b.n - a.n);
  const best = list.find(p => pairTone(p) == 'fav' && (key != 'exp' || true)), avoid = ok_.filter(p => pairTone(p) == 'avoid' && p.n >= Math.max(3, min)).sort((a, b) => a.exp - b.exp);
  const pf = v => v === Infinity ? '∞' : v ? v.toFixed(1) : '0';
  const hero = best ? `<section class="card pair-hero"><div class="card-h"><h2>Best pair to trade</h2><span class="tag win">${conf(best.n)}</span></div>
    <p class="pair-name">${esc(best.k)}</p><p class="mute">${Math.round(best.wr)}% wins · ${fR(best.exp)} a trade over ${pl(best.n, 'trade')} · profit factor ${pf(best.pf)} · rules followed ${Math.round(best.disc)}%</p>
    <div class="pair-acts"><button type="button" class="btn sm" data-a="pairflip" data-v="${esc(best.k)}">${ic('calculate')} Use in Flip</button><button type="button" class="btn sm g" data-a="pairopen" data-v="${esc(best.k)}">${ic('menu_book')} Its trades</button></div></section>`
    : `<section class="card">${emptyState('search', all.length ? 'No pair qualifies yet' : 'No trades to compare', all.length ? 'Lower the minimum trades, or keep logging. A pair needs a positive average R to be favourable.' : 'Log trades on a few instruments and the best ones show up here.', '')}</section>`;
  const filters = `<h3 class="cap">Filter</h3><div class="grp"><div class="row seg-row">${seg('Minimum trades', [[0, 'Any'], [3, '3+'], [5, '5+'], [10, '10+']].map(([v, l]) => [String(v), l]), String(min), 'pfmin', 'full')}</div></div>
   <div class="chips scroll" role="group" aria-label="Sort pairs">${PSORT.map(([v, l]) => `<button type="button" class="chip${key == v ? ' on' : ''}" aria-pressed="${key == v}" data-a="pfsort" data-v="${v}">${l}</button>`).join('')}</div>
   <div class="chips" role="group" aria-label="Direction">${[['', 'Long and short'], ['long', 'Long only'], ['short', 'Short only']].map(([v, l]) => `<button type="button" class="chip${U.pf.side == v ? ' on' : ''}" aria-pressed="${U.pf.side == v}" data-a="pfside" data-v="${v}">${l}</button>`).join('')}</div>`;
  const rows = list.length ? `<div class="grp">${list.map(p => { const t = pairTone(p); return `<button type="button" class="row link pair-row" data-a="pairopen" data-v="${esc(p.k)}"><span class="row-t"><b>${esc(p.k)}</b><small>${pl(p.n, 'trade')} · ${Math.round(p.wr)}% wins · rules ${Math.round(p.disc)}%</small><span class="bar" aria-hidden="true"><i style="width:${Math.round(p.wr)}%"></i></span></span><span class="pair-v"><b class="${tone(p.exp)}">${fR(p.exp)}</b><span class="tag ${t == 'fav' ? 'win' : t == 'avoid' ? 'loss' : 'mute'}">${t == 'fav' ? 'Favourable' : t == 'avoid' ? 'Avoid' : 'Flat'}</span></span>${ic('chevron_right', 'row-ch')}</button>` }).join('')}</div>` : '';
  const warn = avoid.length ? `<p class="takeaway">Cut or shrink: ${avoid.slice(0, 3).map(p => `<b>${esc(p.k)}</b> (${fR(p.exp)} over ${pl(p.n, 'trade')})`).join(', ')}.</p>` : '';
  return `<div class="pairs-grid"><div class="pairs-l">${hero}${filters}</div><div class="pairs-r"><h3 class="cap">All pairs · ${list.length}</h3>${warn}${rows}</div></div><p class="foot">Expectancy is the average R per trade. Small samples mislead: treat anything under 8 trades as an early read. Uses the range and filters selected above.</p>`;
}

/* remember whether "All stats" is open while the tab redraws */
document.addEventListener('toggle', e => { if (e.target && e.target.id == 'an_all' && typeof U !== 'undefined') U.ao = e.target.open }, true);
