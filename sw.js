/* Offline support: keeps the app files on the phone so it opens with no network.
   Change VERSION whenever you upload new app files, so phones pick up the update. */
const VERSION = 'pole-report-v2.3.0';
const OCR_CACHE = 'pole-cdn-libs-v2';   // OCR, PDF + Excel tools from the CDN (pinned versions)
const SHELL = ['./', './index.html', './config.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== OCR_CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // photo-reading (OCR) and PDF tools from the CDN: download once, then serve from the phone
  if (url.hostname === 'cdn.jsdelivr.net' && /tesseract|jspdf|html2canvas|exceljs/.test(url.pathname)) {
    e.respondWith(caches.open(OCR_CACHE).then(c => c.match(req).then(hit => hit ||
      // ask with CORS: a plain <script> request gives an unreadable ("opaque") reply that could not be checked or saved
      fetch(req.url, { mode: 'cors', credentials: 'omit' }).then(res => {
        if (res.ok) c.put(req, res.clone());
        return res;
      }))));
    return;
  }
  if (url.origin !== self.location.origin) return;          // API goes straight to the network

  const isPage = req.mode === 'navigate' || /\/(index\.html|config\.js)?$/.test(url.pathname) || url.pathname.endsWith('config.js');
  if (isPage) {
    // network first (to get updates), fall back to the saved copy when offline
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match('./index.html'))));
    return;
  }
  // icons, manifest: cache first
  e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  })));
});
