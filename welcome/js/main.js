/* Kiroku website. No dependencies, no build step. */
import { $, $$, RM } from './util.js';
import { phone } from './phone.js';
import { discipline } from './discipline.js';
import { pairs } from './pairs.js';
import { flip } from './flip.js';
import { install } from './install.js';
import { touch } from './touch.js';

/* nav: scroll progress, section spy, mobile menu */
function nav() {
  const prog = $('#prog'), burger = $('#burger'), links = $('#links');
  const onScroll = () => { const h = document.documentElement.scrollHeight - innerHeight; prog.style.width = (h > 0 ? scrollY / h * 100 : 0) + '%'; };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  const setMenu = (open) => { links.classList.toggle('open', open); burger.setAttribute('aria-expanded', open); burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); $('.ms', burger).textContent = open ? 'close' : 'menu'; };
  burger.addEventListener('click', () => setMenu(!links.classList.contains('open')));
  links.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && links.classList.contains('open')) { setMenu(false); burger.focus(); } });
  const as = $$('a', links);
  const spy = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) as.forEach((a) => { const on = a.getAttribute('href') === '#' + e.target.id; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); }); }), { rootMargin: '-45% 0px -50% 0px' });
  $$('main section[id]').forEach((s) => spy.observe(s));
}

/* theme: follows the system until the visitor chooses */
function theme() {
  const btn = $('#theme'), root = document.documentElement, mq = matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : mq.matches);
  const paint = () => { const d = isDark(); $('.ms', btn).textContent = d ? 'light_mode' : 'dark_mode'; btn.setAttribute('aria-label', d ? 'Switch to light theme' : 'Switch to dark theme'); };
  btn.addEventListener('click', () => { const next = isDark() ? 'light' : 'dark'; root.dataset.theme = next; try { localStorage.setItem('kiroku_site_theme', next); } catch (e) { /* private mode */ } paint(); });
  mq.addEventListener('change', paint); paint();
}

/* reveal once, with a small stagger between siblings; counters run when their block appears */
function reveal() {
  const countUp = (el) => {
    const to = +el.dataset.count;
    if (RM || to === 0) { el.textContent = to; return; }
    const t0 = performance.now();
    (function step(t) { const p = Math.min(1, (t - t0) / 1100), e = 1 - Math.pow(1 - p, 3); el.textContent = Math.round(to * e); if (p < 1) requestAnimationFrame(step); })(t0);
  };
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target); e.target.classList.add('in');
    $$('[data-count]', e.target).forEach(countUp);
  }), { threshold: .12, rootMargin: '0px 0px -6% 0px' });
  $$('.reveal').forEach((el) => {
    const sibs = [...el.parentElement.children].filter((c) => c.classList.contains('reveal'));
    if (!RM) el.style.transitionDelay = Math.min(sibs.indexOf(el), 4) * 70 + 'ms';
    io.observe(el);
  });
}

[nav, theme, reveal, phone, discipline, pairs, flip, install, touch].forEach((fn) => {
  try { fn(); } catch (err) { console.error('[kiroku site]', fn.name, err); }
});
