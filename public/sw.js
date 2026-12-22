// Réseau d'abord, copie locale ensuite : toujours à jour en ligne, utilisable hors ligne.
const CACHE = 'break-v3';
const SHELL = ['/', '/style.css', '/icons.js', '/config.js', '/app.js', '/vendor/supabase-2.121.0.js', '/vendor/tus-4.3.1.js', '/demo/', '/demo/data.js', '/demo/app.js', '/img/awa-a.jpg', '/img/awa.jpg', '/img/concert.jpg', '/img/f10.jpg', '/img/f11.jpg', '/img/f2.jpg', '/img/f3.jpg', '/img/f4.jpg', '/img/f5.jpg', '/img/f6.jpg', '/img/f7.jpg', '/img/f8.jpg', '/img/f9.jpg', '/img/hero.jpg', '/img/i-appel.jpg', '/img/i-canal.jpg', '/img/i-fichier.jpg', '/img/i-groupe.jpg', '/img/moi-a.jpg', '/img/moi.jpg', '/img/plage.jpg', '/img/repas.jpg', '/icons/icon.svg', '/manifest.webmanifest',
  '/fonts/figtree-latin-wght-normal.woff2', '/fonts/gabarito-latin-wght-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    // Les pages sont gardées sans leurs paramètres : un code de connexion n'est jamais mis en cache.
    const key = e.request.mode === 'navigate' ? u.pathname : e.request;
    try { const r = await fetch(e.request); if (r.status === 200) e.waitUntil(c.put(key, r.clone())); return r; }
    catch { return (await c.match(key)) || (e.request.mode === 'navigate' && await c.match('/')) || Response.error(); }
  })());
});
