/* Kiroku service worker: offline shell. Same-origin files are served from cache and refreshed in the background,
   so a new deploy shows up on the next visit. Fonts are cached as they are used. Everything else (sign-in, sync) goes straight to the network. */
const V = 'kiroku-v37', FONTS = 'kiroku-fonts-v1';
const SHELL = ['./', 'index.html', 'styles.css', 'lock.js', 'core.js', 'cloud.js', 'firebase-config.js', 'trades.js', 'views.js', 'stats.js', 'settings.js', 'flip-core.js', 'flip.js', 'push.js', 'flip-worker.js', 'onboarding.js', 'main.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'privacy.html', 'terms.html'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())) });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k != V && k != FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim())) });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method != 'GET' || u.pathname.includes('/__/') || u.pathname.endsWith('.apk') || u.pathname.endsWith('version.json') || u.pathname.startsWith('/api/') || u.pathname.startsWith('/admin/') || u.pathname.startsWith('/track/')) return;
  if (u.origin == location.origin) {
    /* The app's own code is fetched from the network first (3.5 s), so people always get the newest build, and falls back to the cache offline.
       Images and other big files keep the quick cache-first path and refresh in the background. */
    if (/\.(js|css|html|json|webmanifest)$/.test(u.pathname) || u.pathname.endsWith('/') || r.mode == 'navigate') e.respondWith(netFirst(r));
    else e.respondWith(caches.open(V).then(c => c.match(r, { ignoreSearch: true }).then(hit => {
      const net = fetch(r).then(res => { if (res.ok) c.put(r, res.clone()); return res }).catch(() => hit);
      return hit || net;
    })));
  } else if (u.hostname == 'fonts.googleapis.com' || u.hostname == 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(c => c.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok || res.type == 'opaque') c.put(r, res.clone()); return res }))).catch(() => Response.error()));
  }
});

self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { const c = cs.find(x => 'focus' in x); return c ? c.focus().then(w => w && w.navigate ? w.navigate(url) : w) : clients.openWindow(url) }));
});

/* A push from the server: show it, unless Kiroku is open and visible, in which case the app alerts for itself. */
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {} } catch (x) { }
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const seen = cs.filter(c => c.visibilityState == 'visible');
    if (seen.length) { seen.forEach(c => c.postMessage({ type: 'push', title: d.title, body: d.body, tag: d.tag })); return }
    return self.registration.showNotification(d.title || 'Kiroku', { body: d.body || '', tag: d.tag || 'kiroku', renotify: false, icon: 'icon-192.png', badge: 'icon-192.png', vibrate: d.vib === false ? [] : [200, 100, 200, 100, 320], silent: !!d.silent, data: { url: d.url || './' } });
  }));
});

async function netFirst(r) {
  const c = await caches.open(V);
  try {
    const res = await Promise.race([fetch(r), new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 3500))]);
    if (res && res.ok) c.put(r, res.clone());
    return res;
  } catch (e) {
    const hit = await c.match(r, { ignoreSearch: true });
    return hit || (r.mode == 'navigate' ? c.match('index.html') : Response.error());
  }
}
