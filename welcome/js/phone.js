import { $, RM, tabs } from './util.js';

/* Hero phone: working tabs. Advances by itself until someone touches it or it scrolls away. */
export function phone() {
  const el = $('#phone'); if (!el) return;
  let touched = false, visible = true, timer = 0;
  const t = tabs($('.tabs', el));
  const stop = () => { touched = true; clearInterval(timer); };
  ['pointerdown', 'keydown', 'focusin'].forEach((ev) => el.addEventListener(ev, stop, { once: true }));
  if (!RM) {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(el);
    timer = setInterval(() => { if (!touched && visible && !document.hidden) t.select((t.current() + 1) % t.count); }, 3800);
  }
  // the phone settles upward a little as the page scrolls; floats drift at their own depth
  if (!RM) {
    const floats = [...document.querySelectorAll('.float')];
    let raf = 0;
    const paint = () => {
      raf = 0;
      const y = Math.min(scrollY, 700);
      el.style.transform = `translateY(${y * -.05}px)`;
      floats.forEach((f, i) => { f.style.transform = `translateY(${y * -(.09 + i * .05)}px)`; });
    };
    addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(paint); }, { passive: true });
  }
}
