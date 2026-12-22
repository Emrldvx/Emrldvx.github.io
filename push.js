'use strict';
/* Kiroku push: lets reminders reach this device when the app is closed.
   The app sends its push address and its upcoming reminders to /api/subscribe. A scheduler calls /api/cron every minute, and the server sends the push. */
(function () {
  const VAPID = 'BKB98p39WClreeaHqvBh5pxY5xGF7-JmejUs67dfZRluoCO5pvRq5SI719AyWUmPhEePsp7M-iW17JLbzQgkJnc';
  const can = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const key = () => { const p = '='.repeat((4 - VAPID.length % 4) % 4), b = atob((VAPID + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)) };
  let sig = '', timer = 0;
  async function sub(create) {
    if (!can()) return null;
    const reg = await navigator.serviceWorker.ready; let s = await reg.pushManager.getSubscription();
    /* a subscription made for a different server key can never receive pushes: drop it and make a fresh one */
    try {
      const k = s && s.options && s.options.applicationServerKey;
      if (k && btoa(String.fromCharCode(...new Uint8Array(k))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') !== VAPID) { await s.unsubscribe(); s = null }
    } catch (e) { }
    if (!s && create) s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key() });
    return s;
  }
  const items = () => S.watch.filter(w => !w.done && w.due).map(w => ({ id: w.id, sym: w.sym, note: w.note || '', due: new Date(w.due).getTime() })).filter(i => isFinite(i.due));
  async function post(body) {
    const r = await fetch('/api/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { ok: r.ok, status: r.status };
  }
  async function sync(force, test) {
    if (!S.push || !can() || Notification.permission != 'granted') return { ok: false, status: 0 };
    const s = await sub(false); if (!s) return { ok: false, status: 0 };
    const body = { sub: s.toJSON(), items: items(), prefs: { snd: S.snd ? 1 : 0, vib: S.vib ? 1 : 0 } }, next = JSON.stringify([body.items, body.prefs]);
    if (!force && !test && next == sig) return { ok: true, status: 200 };
    if (test) body.test = true;
    const r = await post(body).catch(() => ({ ok: false, status: 0 })); if (r.ok && !test) sig = next; return r;
  }
  window.pushSoon = () => { if (!S.push) return; clearTimeout(timer); timer = setTimeout(() => sync(false).catch(() => { }), 1500) };
  window.pushSupported = can;
  window.pushState = () => !can() ? 'unsupported' : Notification.permission == 'denied' ? 'denied' : (S.push && Notification.permission == 'granted') ? 'on' : 'off';
  window.pushEnable = async function () {
    if (!can()) return toast('Push is not supported in this browser');
    const st = await pushStatus(); if (!st || !st.ready) { if (ROUTE.sub == 'alerts') render({ anim: 'none' }); return toast('Closed-app reminders need the reminder server, which is not set up yet.') }
    try {
      const perm = await Notification.requestPermission(); if (perm != 'granted') return toast('Notifications were not allowed');
      await sub(true); S.push = 1; save();
      const r = await sync(true);
      toast(r.ok ? 'Reminders will reach you when the app is closed' : r.status == 503 ? 'Saved on this phone. The server is not set up yet.' : 'Could not reach the server. Try again.');
    } catch (e) { toast('Could not turn on push here') }
    if (ROUTE.sub == 'alerts') render({ anim: 'none' });
  };
  window.pushDisable = async function () {
    try { const s = await sub(false); if (s) { await post({ sub: s.toJSON(), off: true }).catch(() => { }); await s.unsubscribe() } } catch (e) { }
    S.push = 0; sig = ''; save(); toast('Closed-app reminders are off'); if (ROUTE.sub == 'alerts') render({ anim: 'none' });
  };
  window.pushTest = async function () {
    if (pushState() != 'on') return toast('Turn on closed-app reminders first');
    const r = await sync(true, true).catch(() => ({ ok: false, status: 0 }));
    toast(r.ok ? 'Test push sent. It should arrive in a moment.' : r.status == 503 ? 'The server is not set up yet' : r.status == 410 ? 'This phone’s push address expired. Turn it off and on again.' : 'Could not send the test');
  };
  window.pushStatus = async function () {
    if (/github\.io$/.test(location.hostname)) return null;
    try { const r = await fetch('/api/status', { cache: 'no-store' }); if (!r.ok) throw 0; return await r.json() } catch (e) { return null }
  };
  /* keep the schedule fresh, and drop the setting if the permission was taken away */
  addEventListener('load', () => setTimeout(() => { if (S.push && can()) { if (Notification.permission != 'granted') { S.push = 0; save() } else sync(true).catch(() => { }) } }, 2500));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.push) pushSoon() });
})();
