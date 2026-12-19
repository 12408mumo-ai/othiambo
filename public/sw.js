// Network-only service worker. No fetch handler, Cache API, or offline storage:
// requests, including authenticated responses, always go directly to the network.
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', event => { event.waitUntil(self.clients.claim()); });
