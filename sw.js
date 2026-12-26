// Los archivos con versión no cambian: salen de lo guardado. Lo demás, red primero y lo guardado si no hay conexión.
const C = 'ajedrez-21';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
const keep = (k, r) => { if (r.ok) { const c = r.clone(); caches.open(C).then(x => x.put(k, c)); } return r; };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.search.startsWith('?v=')) { if (!C.endsWith('-' + u.search.slice(3))) return; return e.respondWith(caches.open(C).then(c => c.match(e.request)).then(r => r || fetch(e.request, { cache: 'no-cache' }).then(r => keep(e.request, r)))); }
  const nav = e.request.mode === 'navigate', key = nav ? u.origin + u.pathname : e.request; if (u.search && !nav) return;
  e.respondWith(fetch(nav ? e.request : e.request, nav ? {} : { cache: 'no-cache' }).then(r => keep(key, r)).catch(() => caches.match(key)));
});
