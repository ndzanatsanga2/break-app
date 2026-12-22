// L'application s'ouvre depuis le téléphone, sans attendre le réseau ; la nouvelle version s'installe en arrière-plan.
// VERSION est l'empreinte des fichiers : lancer tools/version.sh avant chaque mise en ligne.
const VERSION = '1dd7ec497b54';
const CACHE = 'break-app-' + VERSION, EXTRA = 'break-extra';
const SHELL = ['/', '/boot.js', '/style.css', '/icons.js', '/config.js', '/app.js', '/vendor/supabase-2.121.0.js', '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png',
  '/fonts/figtree-latin-wght-normal.woff2', '/fonts/gabarito-latin-wght-normal.woff2', '/img/hero.jpg', '/img/i-appel.jpg', '/img/i-canal.jpg', '/img/i-groupe.jpg'];
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE); // tout ou rien : jamais un mélange de deux versions
  await c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))); await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE && k !== EXTRA) await caches.delete(k);
  await self.clients.claim();
})()));
const net = (req, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(Error('lent')), ms); fetch(req).then(r => { clearTimeout(t); ok(r); }, e => { clearTimeout(t); no(e); }); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname === '/sw.js') return;
  e.respondWith((async () => {
    // « / » même avec des paramètres (retour de Google, liens) : la page les lit elle-même.
    const mine = SHELL.includes(u.pathname) && await caches.match(u.pathname, { cacheName: CACHE }).catch(() => null); if (mine) return mine;
    const page = e.request.mode === 'navigate', key = page ? u.pathname : e.request;
    try { const r = await net(e.request, page ? 6000 : 30000); if (r.status === 200) { const copy = r.clone(); e.waitUntil(caches.open(EXTRA).then(c => c.put(key, copy)).catch(() => {})); } return r; }
    catch { return await caches.match(key).catch(() => null) || (page && await caches.match('/').catch(() => null)) || Response.error(); }
  })());
});
