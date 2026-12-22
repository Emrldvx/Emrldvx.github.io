/* Public view of one shared track record. Reads a single document by its long random id (in the address after the #).
   Nothing is listed or searched; the owner can stop sharing at any time.
   SECURITY: the document is written by someone else, so nothing from it is trusted. Every number goes through num(),
   every string through esc(), and the page's Content-Security-Policy (vercel.json) blocks inline script as a second layer. */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getFirestore, doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
const app = document.getElementById('app');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, lo = -1e9, hi = 1e9) => { const n = typeof v === 'number' ? v : NaN; return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : 0; };
const R = v => (v > 0 ? '+' : '') + num(v).toFixed(2) + 'R';
const day = ms => new Date(num(ms, 0, 4e12)).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
const cls = v => v > 0 ? 'win' : v < 0 ? 'loss' : '';
const LOGO = '<svg class="logo" viewBox="0 0 512 512" width="32" height="32" role="img" aria-label="Kiroku"><rect width="512" height="512" rx="116" fill="#F9DBAC"/><circle cx="256" cy="256" r="216" fill="none" stroke="#E5472E" stroke-width="11"/><circle cx="256" cy="256" r="186" fill="#E5472E"/><path d="M200 166V346M200 256L306 172M200 256L312 346" fill="none" stroke="#FFF6E4" stroke-width="42" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function curve(pts) {
  if (pts.length < 2) return '';
  const W = 640, H = 220, p = 8, mn = Math.min(0, ...pts), mx = Math.max(0, ...pts), sp = (mx - mn) || 1;
  const X = i => p + i / (pts.length - 1) * (W - 2 * p), Y = v => H - p - (v - mn) / sp * (H - 2 * p);
  const d = pts.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Equity curve in R, ending at ${R(pts[pts.length - 1])}"><line x1="${p}" x2="${W - p}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="var(--line)" stroke-dasharray="4 4"/><path d="${d}" fill="none" stroke="var(--acc)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function view(d) {
  const st = d && typeof d.stats === 'object' && d.stats ? d.stats : {}, sh = d && typeof d.show === 'object' && d.show ? d.show : {};
  const s = { n: Math.round(num(st.n, 0)), wr: Math.round(num(st.wr, 0, 100)), avgR: num(st.avgR), totR: num(st.totR), score: Math.round(num(st.score, 0, 100)), streak: Math.round(num(st.streak, 0)), best: Math.round(num(st.best, 0)) };
  const days = Math.round(num(d.days, 0, 3650)), from = num(d.from, 0, 4e12), to = num(d.to, 0, 4e12), upd = num(d.u, 0, 4e12);
  const who = typeof d.name === 'string' && d.name.trim() ? esc(d.name.slice(0, 30)) : 'A Kiroku trader';
  const per = days ? `Last ${days} days` : 'All time';
  let h = `<a class="brand" href="../">${LOGO}Kiroku</a><h1>${who}’s track record</h1><p class="sub">${per}${s.n && from ? ' · ' + day(from) + ' to ' + day(to) : ''}</p>`;
  h += `<div class="grid"><div class="stat"><small>Trades</small><b>${s.n}</b></div><div class="stat"><small>Win rate</small><b>${s.wr}%</b></div><div class="stat"><small>Average</small><b class="${cls(s.avgR)}">${R(s.avgR)}</b></div><div class="stat"><small>Total</small><b class="${cls(s.totR)}">${R(s.totR)}</b></div>`;
  if (sh.score === true) h += `<div class="stat"><small>Rules followed</small><b>${s.score}%</b></div>`;
  if (sh.streak === true) h += `<div class="stat"><small>Win streak</small><b>${s.streak}</b><small>best ${s.best}</small></div>`;
  h += '</div>';
  const pts = Array.isArray(d.curve) ? d.curve.slice(0, 120).map(v => num(v, -1e6, 1e6)) : [];
  if (sh.curve === true && pts.length > 1) h += `<div class="card"><h2>Equity curve (R)</h2>${curve(pts)}</div>`;
  const pairs = Array.isArray(d.pairs) ? d.pairs.slice(0, 6).filter(p => p && typeof p === 'object') : [];
  if (sh.pairs === true && pairs.length) h += `<div class="card"><h2>Pairs</h2><table><tr><th>Pair</th><th>Trades</th><th>Win %</th><th>Avg R</th></tr>${pairs.map(p => { const r = num(p.r); return `<tr><td>${esc(String(p.s).slice(0, 12))}</td><td>${Math.round(num(p.n, 0))}</td><td>${Math.round(num(p.w, 0, 100))}%</td><td class="${cls(r)}">${R(r)}</td></tr>`; }).join('')}</table></div>`;
  h += `<p class="note">Self-reported by the trader with Kiroku. It is not verified, and it is not financial advice.${upd ? ' Updated ' + day(upd) + '.' : ''}</p><a class="cta" href="../">Track your own discipline</a>`;
  return h;
}
const gone = () => { app.innerHTML = `<a class="brand" href="../">${LOGO}Kiroku</a><p class="msg">This track record is not available. The link may have expired, or the owner stopped sharing.</p>`; };
(async () => {
  const token = decodeURIComponent(location.hash.slice(1)).trim();
  document.title = 'Track record · Kiroku';
  if (!/^[\w-]{20,64}$/.test(token) || !(window.KIRO_CLOUD && window.KIRO_CLOUD.firebase)) return gone();
  try {
    const db = getFirestore(initializeApp(window.KIRO_CLOUD.firebase, 'track'));
    const snap = await getDoc(doc(db, 'shares', token));
    if (!snap.exists()) return gone();
    app.innerHTML = view(snap.data());
  } catch (e) { gone(); }
})();
addEventListener('hashchange', () => location.reload());
