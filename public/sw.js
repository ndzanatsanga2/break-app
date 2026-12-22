// L'application s'ouvre depuis le téléphone, sans attendre le réseau ; la nouvelle version s'installe en arrière-plan.
// VERSION est l'empreinte des fichiers : lancer tools/version.sh avant chaque mise en ligne.
const VERSION = 'a7c54e8769e2';
const CACHE = 'break-app-' + VERSION, EXTRA = 'break-extra';
const FILES = {"/": "e5434be300a5cd2f", "/boot.js": "2092de102aeca457", "/style.css": "2db72528932daeb8", "/icons.js": "622eab7441061c4d", "/config.js": "82686d02f76a414f", "/app.js": "ed6b40509bad493a", "/vendor/supabase-2.121.0.js": "4ec3b7e87b1e41c3", "/manifest.webmanifest": "f26ee738c1dc6056", "/icons/icon.svg": "5d6e7d8c26261958", "/icons/icon-192.png": "8e053cf888ee50ea", "/icons/badge-96.png": "33cb36900e4ce2ce", "/fonts/figtree-latin-wght-normal.woff2": "4ba7d3d096695818", "/fonts/gabarito-latin-wght-normal.woff2": "780dd129f53815f2", "/img/hero.jpg": "7a3495c01f452a14", "/img/i-appel.jpg": "ee20fb797cf6f29d", "/img/i-canal.jpg": "27d7eb1287d72182", "/img/i-groupe.jpg": "616090a91635cd08"}; // empreinte de chaque fichier nécessaire à l'ouverture
const SHELL = Object.keys(FILES);
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE); // tout ou rien : jamais un mélange de deux versions
  // Pendant une mise en ligne, le site peut servir un ancien fichier quelques secondes : on refuse et on réessaiera.
  const got = await Promise.all(SHELL.map(async u => {
    const r = await fetch(u, { cache: 'reload' }), h = new Uint8Array(await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer()));
    if (!r.ok || [...h.slice(0, 8)].map(x => x.toString(16).padStart(2, '0')).join('') !== FILES[u]) throw Error('version incomplète : ' + u); return [u, r];
  }));
  await Promise.all(got.map(([u, r]) => c.put(u, r))); await self.skipWaiting();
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

// Notification reçue, même application fermée.
self.addEventListener('push', e => e.waitUntil((async () => {
  let d; try { d = e.data.json(); } catch { d = { title: 'Break', body: 'Vous avez du nouveau', tag: 'break', url: '/' }; }
  const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).some(c => c.visibilityState === 'visible');
  // Break déjà à l'écran : rien à ajouter. Safari exige pourtant une notification à chaque envoi : on l'affiche et on la retire.
  const safari = /safari/i.test(navigator.userAgent) && !/chrome|chromium|android/i.test(navigator.userAgent); if (open && !safari) return;
  await self.registration.showNotification(d.title, { body: d.body || '', tag: d.tag, renotify: !open, silent: open, icon: d.icon || '/icons/icon-192.png', badge: '/icons/badge-96.png', data: { url: d.url }, requireInteraction: d.kind === 'call', ...(open ? {} : { vibrate: d.kind === 'call' ? [400, 200, 400, 200, 400, 200, 400] : [200] }) });
  if (open) (await self.registration.getNotifications({ tag: d.tag })).forEach(n => n.close());
})()));
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil((async () => {
  const url = e.notification.data?.url || '/', l = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }), c = l.find(x => !new URL(x.url).pathname.startsWith('/demo'));
  if (c) { try { await c.focus(); c.postMessage({ open: url }); return; } catch {} } await self.clients.openWindow(url);
})()); });
