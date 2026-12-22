import { $, $$ } from './util.js';

/* Live Flip demo. Leads with Realistic maths (each round starts from what the trades actually earned).
   The original Trading Flip script is available for comparison and is labelled optimistic. */
const pyRound = (x) => { const r = Math.round(x); return (Math.abs(x % 1) === .5 && r % 2 !== 0) ? r - 1 : r; };
const fmt = (v) => '$' + Math.round(v).toLocaleString('en-US');
const R = (v) => (v > 0 ? '+' : '') + v.toFixed(2) + 'R';

export function flip() {
  const cap = $('#dCap'), rr = $('#dRR'), nn = $('#dN'), wr = $('#dWR'); if (!cap) return;
  const err = $('#capErr'), inp = cap.closest('.inp'), warn = $('#oWarn');
  let model = 'real';
  const fill = (r) => r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100) + '%');
  function run() {
    const raw = cap.value.trim(), bad = raw === '' || !(+raw >= 1);
    inp.classList.toggle('bad', bad); cap.setAttribute('aria-invalid', bad);
    err.textContent = bad ? 'Enter a starting capital of $1 or more.' : '';
    const C0 = Math.max(1, +raw || 1), RR = +rr.value, N = +nn.value, WR = +wr.value;
    $('#vRR').textContent = RR; $('#vN').textContent = N; $('#vWR').textContent = WR;
    [rr, nn, wr].forEach(fill);
    const wins = Math.floor(N * WR / 100 + 1e-9), losses = N - wins; let C = C0, hit = 0, last = 0, mx = 0; const rows = [];
    for (let i = 1; i <= 4; i++) {
      if (model === 'real') {
        const risk = C / N, after = Math.max(0, C + wins * risk * RR - losses * risk);
        rows.push({ i, after, T: 0, ok: after >= C }); mx = Math.max(mx, after); C = after; last = C;
      } else {
        const risk = pyRound(C / N), profit = pyRound(risk * RR), after = C + wins * profit - losses * risk, T = C * 3, ok = after >= T;
        if (ok) hit++; rows.push({ i, after, T, ok }); mx = Math.max(mx, T, after); C = pyRound(T); last = C;
      }
    }
    const exp = (wins * RR - losses) / N;
    if (model === 'real') {
      $('#oTakeL').textContent = 'Capital after 4 rounds'; $('#oTake').textContent = fmt(last);
      $('#oHitL').textContent = 'Expectancy per trade'; $('#oHit').textContent = R(exp);
      warn.hidden = exp > 0.0005;
      warn.textContent = exp > 0.0005 ? '' : 'This setup does not make money over time. A higher win rate or reward ratio is needed before the plan is worth trading.';
    } else {
      $('#oTakeL').textContent = 'Script take-home after 4 rounds'; $('#oTake').textContent = fmt(last);
      $('#oHitL').textContent = 'Rounds your trades reach 3×'; $('#oHit').textContent = hit + ' of 4';
      warn.hidden = false;
      warn.textContent = 'Optimistic: the script credits the full 3× target to the next round even when the trades fall short of it. Switch to Realistic for what the trades earned.';
    }
    const ul = $('#oRounds');
    if (ul.children.length !== rows.length) ul.innerHTML = rows.map((r) => `<li><span>R${r.i}</span><span class="bt"><i class="tr"></i><i class="tg"></i></span><b></b></li>`).join('');
    rows.forEach((r, k) => {
      const li = ul.children[k]; li.className = r.ok ? '' : 'miss';
      li.querySelector('.tr').style.width = (model === 'script' ? Math.min(100, r.T / mx * 100) : 0) + '%';
      li.querySelector('.tg').style.width = Math.min(100, Math.max(0, r.after) / mx * 100) + '%';
      li.querySelector('b').textContent = fmt(r.after);
    });
  }
  $$('.mdl button').forEach((b) => b.addEventListener('click', () => {
    model = b.dataset.m;
    $$('.mdl button').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
    run();
  }));
  [cap, rr, nn, wr].forEach((i) => i.addEventListener('input', run)); run();
}
