import { $, $$, RM } from './util.js';

/* A few small touches, all optional: a soft light follows the pointer over tiles,
   the hero phone leans toward the pointer, and a back-to-top button appears after the hero.
   Everything here is skipped for reduced motion, and the tilt and light only run with a mouse. */
export function touch() {
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

  if (fine && !RM) {
    $$('.tile').forEach((t) => {
      t.addEventListener('pointermove', (e) => {
        const r = t.getBoundingClientRect();
        t.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        t.style.setProperty('--my', (e.clientY - r.top) + 'px');
      }, { passive: true });
    });

    const stage = $('.stage'), ph = $('#phone');
    if (stage && ph) {
      let raf = 0, dx = 0, dy = 0;
      const paint = () => {
        raf = 0;
        const a = Math.hypot(dx, dy) * 5;   // at most 5 degrees
        ph.style.rotate = a < .05 ? 'none' : `${-dy} ${dx} 0 ${a}deg`;
      };
      stage.addEventListener('pointermove', (e) => {
        const r = stage.getBoundingClientRect();
        dx = Math.max(-1, Math.min(1, (e.clientX - r.left) / r.width * 2 - 1));
        dy = Math.max(-1, Math.min(1, (e.clientY - r.top) / r.height * 2 - 1));
        if (!raf) raf = requestAnimationFrame(paint);
      }, { passive: true });
      stage.addEventListener('pointerleave', () => { dx = dy = 0; if (!raf) raf = requestAnimationFrame(paint); });
    }
  }

  const top = $('#totop');
  if (top) {
    const show = () => { top.classList.toggle('on', scrollY > 900); };
    addEventListener('scroll', show, { passive: true }); show();
    top.addEventListener('click', () => scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' }));
  }
}
