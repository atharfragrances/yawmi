/* يومي v5 — service worker (offline-first app shell) */
var CACHE = 'yawmi-v7';
var RUNTIME = 'yawmi-rt-v7';
var CORE = ['./', './index.html', './app.html', './manifest.webmanifest',
  './cairo-arabic.woff2', './cairo-latin.woff2', './amiri-quran.woff2',
  './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png',
  './quran.json', './adhkar.json', './reciters.json'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(CORE.map(function (u) {
      return c.add(u).catch(function () { return null; });
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE && k !== RUNTIME; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('message', function (e) {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

function isTafsir(url) {
  return url.hostname === 'api.alquran.cloud' || url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'api.quran.com';
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);

  /* app shell: network-first so updates land, cache as offline fallback */
  if (url.origin === self.location.origin && (req.mode === 'navigate' || (req.headers.get('accept') || '').indexOf('text/html') >= 0)) {
    e.respondWith(fetch(req).then(function (res) {
      if (res && res.status === 200) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        return hit || caches.match('./index.html') || caches.match('./app.html');
      });
    }));
    return;
  }

  /* local data + assets: cache-first */
  if (url.origin === self.location.origin) {
    e.respondWith(caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.status === 200) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
        return res;
      }).catch(function () { return new Response('', { status: 504 }); });
    }));
    return;
  }

  /* tafsir APIs: network-first, cached for offline */
  if (isTafsir(url)) {
    e.respondWith(fetch(req).then(function (res) {
      if (res && res.status === 200) { var copy = res.clone(); caches.open(RUNTIME).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () { return caches.match(req).then(function (hit) { return hit || new Response('{"error":"offline"}', { status: 504, headers: { 'content-type': 'application/json' } }); }); }));
    return;
  }
  /* everything else (audio) goes to the network */
});
