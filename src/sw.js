// Liefert die App aus dem Gerätespeicher, damit sie offline läuft. Andere Anfragen als die App-Dateien werden abgelehnt.
const H = '__HASH__', V = '__NAME__-' + H, FILES = ['./', 'index.html', 'manifest.webmanifest', 'symbol-180.png', 'symbol-512.png'];
const load = f => fetch(new Request(f, { cache: 'reload' })).then(r => { if (!r.ok) throw new Error(f); return r; });
// Eine neue Version gilt nur, wenn wirklich ihre Seite ankam und keine alte aus einem Zwischenspeicher
async function page() {
  const r = await load('index.html'), d = new Uint8Array(await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer()));
  if ([...d].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 12) !== H) throw new Error('Seite passt nicht zur Version'); return r;
}
async function fill() { const c = await caches.open(V), r = await page(); await Promise.all(FILES.slice(2).map(async f => c.put(f, await load(f)))); await c.put('./', r.clone()); await c.put('index.html', r); }
self.addEventListener('install', e => e.waitUntil(fill().then(() => self.skipWaiting()))); // die App ist eine einzige Seite, ein Wechsel im Betrieb schadet nicht
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('__NAME__-') && x !== V).map(x => caches.delete(x))))));
self.addEventListener('fetch', e => e.respondWith((async () => {
  const c = await caches.open(V), nav = e.request.mode === 'navigate', hit = await c.match(e.request, { ignoreSearch: true }) || nav && await c.match('index.html'); if (hit) return hit;
  // Gerätespeicher geleert: nur die eigenen Dateien frisch holen, sonst ließe sich die App nicht mehr öffnen
  const own = FILES.find(f => new URL(f, self.registration.scope).href === e.request.url.split(/[?#]/)[0]); if (!nav && !own) return Response.error();
  try { const r = await load(nav ? 'index.html' : own); e.waitUntil(fill().catch(() => {})); return r; } catch { return Response.error(); }
})()));
