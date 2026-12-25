// RetroArcade Grand service worker: installable, offline-capable play.
//
// - On install, precache the "core" list from offline-manifest.json (pages,
//   styles, game code and the three.js modules the arcade imports).
// - Pages, code and styles load network-first (cache when offline), so a
//   release never mixes old and new modules; models, textures and sounds
//   are cache-first and refresh when the cache version changes.
// - "Save for offline" on the product page asks the worker to fetch the full
//   list (models, textures, sounds) and reports progress back.
// Only same-origin GET requests are handled. Analytics calls pass through.
const PREFIX = 'retroarcade-grand-';
const scopeUrl = new URL(self.registration.scope);
const at = p => new URL(p, scopeUrl).href;

async function manifest() {
  const res = await fetch(at('offline-manifest.json'), { cache: 'no-store' });
  if (!res.ok) throw new Error('offline manifest unavailable');
  return res.json();
}
const cacheName = version => PREFIX + version;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const m = await manifest();
    const cache = await caches.open(cacheName(m.version));
    await cache.put(at('offline-manifest.json'), new Response(JSON.stringify(m), { headers: { 'content-type': 'application/json' } }));
    // Add one at a time so a single missing file does not abort the install.
    for (const file of m.core) { try { await cache.add(at(file)); } catch {} }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const m = await manifest().catch(() => null);
    if (m) for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== cacheName(m.version)) await caches.delete(key);
    await self.clients.claim();
  })());
});

async function currentCache() {
  const keys = (await caches.keys()).filter(k => k.startsWith(PREFIX));
  return caches.open(keys.at(-1) || PREFIX + 'runtime');
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== scopeUrl.origin || !url.href.startsWith(scopeUrl.href)) return;
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await currentCache();
      try {
        const res = await fetch(req);
        if (res.ok) cache.put(url.origin + url.pathname, res.clone());
        return res;
      } catch {
        const page = url.origin + url.pathname;
        return (await cache.match(page)) || (page.endsWith('/') && await cache.match(page + 'index.html')) || (await cache.match(at('index.html'))) || Response.error();
      }
    })());
    return;
  }
  event.respondWith((async () => {
    const cache = await currentCache();
    const key = url.origin + url.pathname;
    // Code and styles: network first, so modules never mix two releases.
    if (/\.(m?js|css|json|webmanifest)$/.test(url.pathname)) {
      try { const res = await fetch(req); if (res.ok && res.type === 'basic') cache.put(key, res.clone()); return res; }
      catch { return (await cache.match(key)) || Response.error(); }
    }
    // Models, textures and sounds: cache first. Their sizes are part of the
    // cache version, so a changed asset arrives with the next release.
    const hit = await cache.match(key);
    if (hit) return hit;
    try { const res = await fetch(req); if (res.ok && res.type === 'basic') cache.put(key, res.clone()); return res; }
    catch { return Response.error(); }
  })());
});

// Save for offline: fetch everything, reporting progress to the page.
self.addEventListener('message', event => {
  if (event.data?.type !== 'cache-all') return;
  const port = event.ports[0];
  event.waitUntil((async () => {
    try {
      const m = await manifest();
      const cache = await caches.open(cacheName(m.version));
      const files = [...m.core, ...m.assets];
      let done = 0, failed = 0;
      for (const file of files) {
        const key = at(file);
        if (!(await cache.match(key))) { try { await cache.add(key); } catch { failed++; } }
        done++;
        if (done % 8 === 0 || done === files.length) port?.postMessage({ type: 'progress', done, total: files.length, failed });
      }
      port?.postMessage({ type: 'complete', total: files.length, failed });
    } catch (e) { port?.postMessage({ type: 'error', message: String(e.message || e) }); }
  })());
});
