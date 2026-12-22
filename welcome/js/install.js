import { $, tabs } from './util.js';

export function install() {
  const list = $('#install [role=tablist]'); if (!list) return;
  const t = tabs(list);
  // open on the tab that matches the visitor's device
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua)) t.select(1); else if (!/Android/.test(ua)) t.select(2);

  // install from the browser
  let prompt = null; const note = $('#pwaNote');
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; });
  $('#pwa').addEventListener('click', () => {
    if (prompt) { prompt.prompt(); prompt = null; return; }
    note.textContent = 'Open the Kiroku app first, then choose Install app (or Add to Home screen) from your browser menu.';
  });

  // feel an alert: chime plus vibration (phones)
  let AC = null;
  $('#demo').addEventListener('click', () => {
    let buzzed = false;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); const t0 = AC.currentTime;
      [[880, 0], [1318.5, .15], [1760, .3]].forEach(([f, d]) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t0 + d); g.gain.linearRampToValueAtTime(.22, t0 + d + .015); g.gain.exponentialRampToValueAtTime(.0001, t0 + d + .55); o.connect(g); g.connect(AC.destination); o.start(t0 + d); o.stop(t0 + d + .6); });
    } catch (x) { /* no audio: the note below still explains */ }
    try { buzzed = !!(navigator.vibrate && navigator.vibrate([200, 100, 200, 100, 320])); } catch (x) { /* desktop */ }
    $('#demoNote').textContent = buzzed ? 'That chime and buzz is what a Kiroku reminder feels like.' : 'That chime is what a Kiroku reminder sounds like. Vibration works on phones.';
  });
}
