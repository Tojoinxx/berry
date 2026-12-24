// Liefert die App aus dem Gerätespeicher, damit sie offline läuft. Andere Anfragen als die App-Dateien werden abgelehnt.
const V = '__NAME__-__HASH__', FILES = ['./', 'index.html', 'manifest.webmanifest', 'symbol-180.png', 'symbol-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('__NAME__-') && x !== V).map(x => caches.delete(x))))));
self.addEventListener('fetch', e => e.respondWith(caches.open(V).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await c.match('index.html')) || Response.error())));
