// Keeps the app opening without signal. Network first; game data is never cached.
const NAME = 'stride-wars-4';
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches
      .open(NAME)
      .then((c) =>
        c.addAll([
          '/play',
          '/css/play.css',
          '/game/helpers.js',
          '/game/map.js',
          '/game/run.js',
          '/game/results.js',
          '/game/practice.js',
          '/game/panels.js',
          '/game/start.js',
          '/core.js',
          '/icon.svg',
        ]),
      ),
  );
});
self.addEventListener('activate', (e) => e.waitUntil(clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (
    e.request.method !== 'GET' ||
    u.pathname.startsWith('/api/') ||
    !(u.origin === location.origin || u.hostname === 'cdn.jsdelivr.net')
  )
    return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) {
          const k = r.clone();
          caches.open(NAME).then((c) => c.put(e.request, k));
        }
        return r;
      })
      .catch(() => caches.match(e.request).then((r) => r || Response.error())),
  );
});
