export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Tabs with roving focus and arrow keys. `onChange(index)` fires after a switch. */
export function tabs(list, onChange) {
  const btns = $$('[role=tab]', list);
  const select = (i, focus) => {
    btns.forEach((b, k) => {
      const on = k === i;
      b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1;
      const p = document.getElementById(b.getAttribute('aria-controls')); if (p) { p.hidden = !on; p.classList.toggle('on', on); }
    });
    if (focus) btns[i].focus();
    onChange && onChange(i);
  };
  btns.forEach((b, i) => b.addEventListener('click', () => select(i)));
  list.addEventListener('keydown', (e) => {
    const cur = btns.findIndex((b) => b.classList.contains('on'));
    const next = e.key === 'ArrowRight' ? (cur + 1) % btns.length : e.key === 'ArrowLeft' ? (cur - 1 + btns.length) % btns.length : e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault(); select(next, true);
  });
  return { select, count: btns.length, current: () => btns.findIndex((b) => b.classList.contains('on')) };
}
