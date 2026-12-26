// Garde l'appli disponible même sans réseau (pour appeler ou envoyer un SMS).
const C = 'ks-web-v1';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'icons.js', 'config.js', 'seed.json', 'logo-160.png', 'icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== C).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const same = u.origin === location.origin;
  const lib = /gstatic\.com\/firebasejs|cdn\.jsdelivr\.net\/npm\/leaflet|fonts\.(googleapis|gstatic)\.com/.test(u.href);
  if (!same && !lib) return;
  // Réseau d'abord (toujours à jour), copie locale si pas de réseau.
  e.respondWith(fetch(e.request).then((r) => { if (r.ok || r.type === 'opaque') { const cp = r.clone(); caches.open(C).then((c) => c.put(e.request, cp)); } return r; })
    .catch(() => caches.match(e.request).then((r) => r || (e.request.mode === 'navigate' ? caches.match('index.html') : undefined))));
});
