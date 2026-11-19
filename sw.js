// 16x16 Multi-Chart Service Worker
const CACHE_NAME = 'multi-chart-16x16-v35';
const ASSETS_TO_CACHE = [
  './',
  './favicon.ico',
  './index.html',
  './radar-window.html',
  './manifest.json',
  './css/app.css',
  './css/components.css',
  './css/mobile.css',
  './js/app.js',
  './js/mobile.js',
  './js/drawing-engine.js',
  './js/dual-screen.js',
  './js/chart-manager.js',
  './js/data-feed.js',
  './js/indicators.js',
  './js/pine-engine.js',
  './js/confluence-radar.js',
  './js/storage.js',
  './js/alerts.js',
  './js/vendor/lightweight-charts.standalone.production.js',
  './icons/favicon.svg',
  './icons/favicon-32x32.png',
  './icons/favicon-16x16.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // Cache each asset independently: one 404 must not leave the whole cache empty.
      return Promise.all(
        ASSETS_TO_CACHE.map((url) =>
          cache.add(url).catch((err) => {
            console.warn('[SW] Skipping asset that failed to cache:', url, err);
          })
        )
      );
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('[SW] Deleting old cache:', key);
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // External APIs and WebSockets bypass cache completely
  if (url.origin !== location.origin) {
    event.respondWith(fetch(event.request));
    return;
  }

  // Network-First with background cache and offline fallback
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      })
      .catch(() =>
        // Offline: serve the cached copy; navigations fall back to the app shell
        // instead of resolving to undefined (which white-screens the app).
        caches.match(event.request, { ignoreSearch: true }).then((cached) => {
          if (cached) return cached;
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html', { ignoreSearch: true });
          }
          return new Response('', { status: 504, statusText: 'Offline' });
        })
      )
  );
});
