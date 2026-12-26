// Service worker minimal : permet d'installer l'espace admin comme une appli sur PC (Chrome, Edge).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
