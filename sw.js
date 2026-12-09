// Keeps the whole guide on the phone after the first visit, so it still
// opens on the trail without signal. Change VERSION whenever content changes,
// together with the "Versió" line in the footer of index.html.
const VERSION = 'rutes-v14';
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'postal.js',
  'img/torrent-cascada.webp',
  'img/torrent-escala.webp',
  'img/ferrada-paret.webp',
  'img/ferrada-rapel.webp',
  'img/ferrada-montserrat.webp',
  'img/pont-vell.webp',
  'img/cafe-bures.webp',
  'img/plat-1.webp',
  'img/plat-2.webp',
  'img/icon-192.png',
  'img/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;

  // Other pages of the site (e.g. expedicions/): network first, saved copy if offline.
  var root = new URL('./', location).pathname;
  var path = new URL(req.url).pathname;
  if (req.mode === 'navigate' && path !== root && path !== root + 'index.html') {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req)));
    return;
  }

  // The guide: show the saved copy at once (weak signal outdoors), refresh it in the background.
  if (req.mode === 'navigate') {
    const fresh = fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put('./', copy));
      }
      return res;
    });
    e.respondWith(caches.match('./').then((hit) => hit || fresh).catch(() => fresh));
    e.waitUntil(fresh.catch(() => {}));
    return;
  }

  // Photos and the rest: saved copy first, network if missing.
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});
