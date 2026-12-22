import { $, $$, RM } from './util.js';

/* Sample pair results (same figures as the original site). */
const PAIRS = [['XAUUSD', 1.4], ['NAS100', 0.8], ['BTCUSD', 0.6], ['GBPUSD', 0.5], ['US30', 0.3], ['EURUSD', 0.2], ['USDJPY', -0.4], ['GBPJPY', -1.0]];
const fmtR = (v) => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(1) + 'R';

export function pairs() {
  const ol = $('#rank'); if (!ol) return;
  const max = Math.max(...PAIRS.map(([, v]) => Math.abs(v)));
  const draw = (order) => {
    // FLIP: remember where each row was, re-order, then animate from the old spot
    const before = new Map($$('li', ol).map((li) => [li.dataset.p, li.getBoundingClientRect().top]));
    const rows = [...PAIRS].sort((a, b) => (order === 'best' ? b[1] - a[1] : a[1] - b[1]));
    ol.innerHTML = rows.map(([p, v], i) => `<li data-p="${p}" class="${v < 0 ? 'bad' : ''}"><span class="pos">${i + 1}</span><span class="name">${p}</span><span class="bt" aria-hidden="true"><i data-w="${Math.abs(v) / max * 100}"></i></span><span class="val">${fmtR(v)}<span class="tag">${v < 0 ? 'Avoid' : 'Favourable'}</span></span></li>`).join('');
    $$('li', ol).forEach((li) => {
      const bar = $('.bt i', li);
      if (!before.size) return; // first paint: bars wait for the reveal
      bar.style.transition = 'none'; bar.style.width = bar.dataset.w + '%';
      const old = before.get(li.dataset.p), dy = old - li.getBoundingClientRect().top;
      if (RM || !dy) return;
      li.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.22,.61,.36,1)' });
    });
  };
  draw('best');
  $$('[data-sort]').forEach((b) => b.addEventListener('click', () => {
    $$('[data-sort]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    draw(b.dataset.sort);
  }));
  new IntersectionObserver(([e], io) => {
    if (!e.isIntersecting) return; io.disconnect();
    $$('.bt i', ol).forEach((b, i) => setTimeout(() => { b.style.width = b.dataset.w + '%'; }, RM ? 0 : i * 70));
  }, { threshold: .25 }).observe(ol);
}
