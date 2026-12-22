import { $, $$ } from './util.js';

/* The app's nine default rules (core.js seed). Tick them and the score responds. */
const RULES = ['Identified setup', 'HTF bias confirmed', 'Entry meets strategy', 'Stop loss defined', 'Risk within limit', 'RR ≥ 1:4', 'No emotional entry', 'No revenge trade', 'Followed exit plan'];
const START = [1, 1, 1, 1, 1, 1, 1, 1, 0];

export function discipline() {
  const list = $('#checks'); if (!list) return;
  list.innerHTML = RULES.map((r, i) => `<li><label><input type="checkbox" ${START[i] ? 'checked' : ''}><span class="box"><span class="ms" aria-hidden="true">check</span></span><span class="txt">${r}</span></label></li>`).join('');
  const boxes = $$('input', list), ring = $('#scoreRing'), box = $('.scorebox');
  const update = () => {
    const n = boxes.filter((b) => b.checked).length, pct = Math.round(n / boxes.length * 100);
    ring.style.setProperty('--v', n / boxes.length);
    $('#scoreNum').textContent = pct + '%';
    // 80% is the app's default threshold for a disciplined trade
    const [grade, key, line] = pct === 100 ? ['Excellent', 'top', 'Every rule followed. This is the trade to repeat.']
      : pct >= 80 ? ['Good', 'ok', 'Above your 80% threshold. It counts toward your streak.']
      : pct >= 50 ? ['Needs work', 'mid', 'Below your 80% threshold. Your streak resets.']
      : ['Off plan', 'low', 'This one was not your strategy. Worth a note on why.'];
    $('#scoreGrade').textContent = grade; box.dataset.grade = key;
    $('#scoreLine').textContent = `${n} of ${boxes.length} rules followed. ${line}`;
  };
  list.addEventListener('change', update);
  $('#rulesAll').addEventListener('click', () => { boxes.forEach((b) => { b.checked = true; }); update(); });
  $('#rulesNone').addEventListener('click', () => { boxes.forEach((b) => { b.checked = false; }); update(); });
  update();
}
