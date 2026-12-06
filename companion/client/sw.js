// Minimal service worker — caches the shell so the Companion opens
// instantly on phones (even before the WS handshake completes), and
// survives a brief WiFi blip without showing a browser error page.
// WebSocket traffic isn't intercepted; only static assets are.

const CACHE = 'livepads-companion-v13';   // v13: «Acordes» y ruedas de bend/mod desde el móvil; v12: aviso entre canciones en el escenario; v11: contador de repeticiones en el escenario; v10: notas de la banda por sección y cejilla automática; v9: avisa si está en modo escenario; v8: código de 6 cifras; v7: recarga al actualizar; v5: tema de LivePads; v3: modo líder, indicaciones y acordes por instrumento
const SHELL = [
  './',
  './index.html',
  './companion.css',
  './companion.js',
  './instrument.js',
  './cloud.js',
  './cloud-config.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  // Only intercept same-origin GET requests for our shell. WebSocket
  // upgrades go through their own protocol and never hit `fetch`.
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Stale-while-revalidate: serve from cache fast, refresh in background
  // so the next load picks up any client updates the cabin shipped.
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req);
      const network = fetch(req).then((res) => {
        if (res.ok) cache.put(req, res.clone()).catch(() => {});
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
