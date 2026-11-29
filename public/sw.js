/* FolioStudio — Service Worker (offline app shell)
 * Strategi: vendor/* cache-first (immutable), app shell network-first (selalu fresh saat online,
 * tetap jalan saat offline). Tidak pernah mengirim data ke jaringan luar. */
const CACHE_NAME = 'foliostudio-v1';
const CORE = [
  './',
  './index.html',
  './manifest.json',
  './favicon.svg',
  './css/tokens.css',
  './css/main.css',
  './js/core/state.js',
  './js/core/navigation.js',
  './js/core/ui.js',
  './js/core/dropzone.js',
  './js/core/pdf-engine.js',
  './js/tools/office-tools.js',
  './js/tools/pdf-ops.js',
  './js/tools/sign-pdf.js',
  './js/core/init.js',
  './js/edit-pdf.js',
  './js/dev-tools.js',
  './vendor/fonts/inter.css',
  './vendor/fonts/jbmono.css',
];
const VENDOR = [
  './vendor/pdf-lib.min.js',
  './vendor/pdf.min.js',
  './vendor/pdf.worker.min.js',
  './vendor/qrcode.min.js',
  './vendor/jszip.min.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all([...CORE, ...VENDOR].map((url) =>
      cache.add(url).catch(() => { /* lewati aset yang tidak ada */ })
    ));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isVendor = url.pathname.includes('/vendor/');

  if (isVendor) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      } catch (err) {
        return hit || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const shell = await cache.match('./index.html');
        if (shell) return shell;
      }
      return Response.error();
    }
  })());
});
