// L'application s'ouvre depuis le téléphone, sans attendre le réseau ; la nouvelle version s'installe en arrière-plan.
// VERSION est l'empreinte des fichiers : lancer tools/version.sh avant chaque mise en ligne.
const VERSION = 'c475a5caaddf';
importScripts('/cle.js?' + VERSION);
const CACHE = 'break-app-' + VERSION, EXTRA = 'break-extra';
const FILES = {"/": "9acc10c07c9d9899", "/boot.js": "6d708c3ce78d9b3f", "/themes.css": "59b32d0416228716", "/themes.js": "43a56693cb9382b1", "/cle.js": "5219ffeed911877d", "/style.css": "8ec2efaa8df9aeb2", "/icons.js": "692fbfe59d2d917f", "/config.js": "82686d02f76a414f", "/app.js": "c8d346c00b3aa6b8", "/emoji.json": "2e61cab76784a840", "/vendor/supabase-2.121.0.js": "4ec3b7e87b1e41c3", "/manifest.webmanifest": "c2d2a40553623f6f", "/icons/icon.svg": "65f2f261258ade76", "/icons/bulle.svg": "03b0b6ad7adbdb8e", "/icons/filigrane.svg": "dc282b9959401642", "/icons/icon-192.png": "83b3cb5910593220", "/icons/badge-96.png": "33cb36900e4ce2ce", "/fonts/figtree-latin-wght-normal.woff2": "4ba7d3d096695818", "/fonts/unbounded-latin-wght-normal.woff2": "22f9b928aa3928a8", "/img/accueil-m.webp": "ec74e41b1a5f4eff", "/img/amis.webp": "9bf6853b09b4c0cd", "/img/appel.webp": "2e9ae6b09825906b", "/img/canal.webp": "cc260ecddb90c998", "/img/statut.webp": "e52fb1cd4b203acf", "/img/contacts.webp": "3566033455a76ce0", "/img/profil.webp": "51a2cf5c29489b29"}; // empreinte de chaque fichier nécessaire à l'ouverture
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
  const u = new URL(e.request.url); if (u.origin === location.origin && u.pathname.startsWith('/clair/')) return e.respondWith(film(e.request, u.pathname.slice(7)).catch(() => new Response('', { status: 502 })));
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname === '/sw.js' || u.pathname.startsWith('/envoi/')) return;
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
  if (d.enc) try { const dev = await CLE.device(String(d.token).split('.')[0]), k = await CLE.key(dev, d.ek, d.conv, () => ({ wrapped: d.wrapped, by_device: d.by, by_pub: d.by_pub, conversation_id: d.conv })); const x = await CLE.open(k, { id: d.mid, conversation_id: d.conv, sender_id: d.from, enc: d.enc }), y = x.f?.y || ''; d.body = (d.pre || '') + (x.t || (!x.f ? 'Nouveau message' : x.f.wv ? 'Message vocal' : /^image\//.test(y) ? 'Photo' : /^video\//.test(y) ? 'Vidéo' : x.f.n)).slice(0, 180); } catch {}
  await self.registration.showNotification(d.title, { body: d.body || '', tag: d.tag, renotify: !open, silent: open, icon: d.icon || '/icons/icon-192.png', badge: '/icons/badge-96.png', data: { url: d.url, token: d.token, title: d.title, tag: d.tag, ek: d.ek, conv: d.conv, wrapped: d.wrapped, by: d.by, by_pub: d.by_pub }, requireInteraction: d.kind === 'call', ...(d.token && d.kind === 'call' && !open ? { actions: [{ action: 'accept', title: 'Répondre' }, { action: 'decline', title: 'Refuser' }] } : d.token && !open ? { actions: [{ action: 'reply', type: 'text', title: 'Répondre', placeholder: 'Votre message' }, { action: 'read', title: 'Marquer comme lu' }] } : {}), ...(open ? {} : { vibrate: d.kind === 'call' ? [400, 200, 400, 200, 400, 200, 400] : [200] }) });
  if (open) (await self.registration.getNotifications({ tag: d.tag })).forEach(n => n.close());
})()));
// Réponse écrite dans la notification : envoyée sans ouvrir Break. Le jeton ne vaut que pour cette discussion.
async function answer(n, action, text) {
  const id = crypto.randomUUID(), x = n.data, m = { action, token: x.token, id, text, call: (x.tag || '').slice(2) };
  // Discussion chiffrée : le texte est chiffré ici, le serveur ne le voit jamais.
  if (action === 'reply' && x.ek) try { const me = String(x.token).split('.')[0], k = await CLE.key(await CLE.device(me), x.ek, x.conv, () => ({ wrapped: x.wrapped, by_device: x.by, by_pub: x.by_pub, conversation_id: x.conv })); m.enc = await CLE.seal(k, { id, conversation_id: x.conv, sender_id: me }, text); m.ek = x.ek; delete m.text; } catch { m.text = ''; }
  const body = JSON.stringify(m);
  for (let k = 0; k < 3; k++) try {
    const r = await fetch('https://ocqsblbvbaaxxorghhtp.supabase.co/functions/v1/notifier', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    if (r.ok) return n.close(); if (r.status < 500) break;
  } catch { await new Promise(ok => setTimeout(ok, 1500)); }
  if (action === 'reply') await self.registration.showNotification(n.data.title, { body: 'Réponse non envoyée. Touchez pour ouvrir.', tag: n.data.tag, icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', data: { url: n.data.url } });
}
self.addEventListener('notificationclick', e => { const n = e.notification, text = (e.reply || '').trim();
  if (n.data?.token && (e.action === 'read' || e.action === 'decline' || (e.action === 'reply' && text))) return e.waitUntil(answer(n, e.action, text));
  n.close(); e.waitUntil((async () => {
  const url = (n.data?.url || '/') + (e.action === 'accept' ? '&ok=1' : ''), l = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }), c = l.find(x => new URL(x.url).pathname === '/');
  if (c) { try { await c.focus(); c.postMessage({ open: url }); return; } catch {} } await self.clients.openWindow(url);
})()); });

// Vidéo chiffrée : on ne télécharge et ne déchiffre que la partie demandée par le lecteur.
async function film(req, id) {
  const x = await tx('files', 'readonly', o => o.get('clair-' + id)); if (!x) return new Response('', { status: 404 });
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.get('range') || 'bytes=0-'), a = +m[1], b = Math.min(m[2] ? +m[2] : Infinity, a + 2097151, x.size - 1); if (a >= x.size) return new Response('', { status: 416, headers: { 'Content-Range': 'bytes */' + x.size } });
  const d = await CLE.fpart(x, a, b); return new Response(d, { status: 206, headers: { 'Content-Type': x.type, 'Content-Length': String(d.size), 'Content-Range': `bytes ${a}-${b}/${x.size}`, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' } });
}

// Fin d'un envoi confié au téléphone : on assemble le fichier et on publie le message, même application fermée.
const base = () => new Promise((ok, no) => { const q = indexedDB.open('break', 1); q.onupgradeneeded = () => { q.result.createObjectStore('jobs', { keyPath: 'id' }); q.result.createObjectStore('files', { keyPath: 'id' }); }; q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const tx = async (s, mode, f) => { const d = await base(); try { return await new Promise((ok, no) => { const t = d.transaction(s, mode), q = f(t.objectStore(s)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
const tell = async (envoi, ok) => (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).forEach(c => c.postMessage({ envoi, ok }));
async function gather(reg, id) {
  const j = await tx('jobs', 'readonly', o => o.get(id)); if (!j) return null; j.st.tags ||= [];
  for (const r of await reg.matchAll()) try { const a = await r.responseReady, n = Number(new URL(r.request.url).searchParams.get('partNumber')), t = a.headers.get('etag'); if (a.ok && t && n) j.st.tags[n - 1] = t; } catch {}
  j.bg = false; await tx('jobs', 'readwrite', o => o.put(j)); return j;
}
async function giveUp(id, j) {
  await tell(id, false); const seen = (await self.clients.matchAll({ type: 'window' })).some(c => c.visibilityState === 'visible');
  if (j && !seen && self.Notification && Notification.permission === 'granted') await self.registration.showNotification('Envoi interrompu', { body: 'Ouvrez Break pour le reprendre.', tag: 'envoi', icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', data: { url: j.to.k === 'chat' ? '/?m=' + j.to.id : '/' } });
}
self.addEventListener('backgroundfetchsuccess', e => e.waitUntil((async () => {
  const id = e.registration.id.replace('envoi-', ''), j = await gather(e.registration, id); if (!j) return;
  for (let k = 0; k < 5; k++) try {
    const r = await fetch('https://ocqsblbvbaaxxorghhtp.supabase.co/functions/v1/fichiers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'finish', ticket: j.ticket, uploadId: j.st.up.uploadId, etags: j.st.tags, kind: j.to.k, row: j.row }) });
    if (r.ok) { await tx('jobs', 'readwrite', o => o.delete(id)); await tx('files', 'readwrite', o => o.delete(id)); try { await e.updateUI({ title: 'Envoi terminé' }); } catch {} return void await tell(id, true); }
    if (r.status < 500) break;
  } catch { await new Promise(ok => setTimeout(ok, 1500 * 2 ** k)); }
  await giveUp(id, j);
})()));
for (const x of ['backgroundfetchfail', 'backgroundfetchabort']) self.addEventListener(x, e => e.waitUntil((async () => { const id = e.registration.id.replace('envoi-', ''); await giveUp(id, await gather(e.registration, id)); })()));
self.addEventListener('backgroundfetchclick', e => e.waitUntil((async () => { const j = await tx('jobs', 'readonly', o => o.get(e.registration.id.replace('envoi-', ''))).catch(() => null), c = (await self.clients.matchAll({ type: 'window' }))[0]; const url = j && j.to.k === 'chat' ? '/?m=' + j.to.id : '/'; if (c) { await c.focus(); c.postMessage({ open: url }); } else await self.clients.openWindow(url); })()));

// Le réseau revient alors que Break est fermé (Android et ordinateur) : on envoie les messages en attente.
self.addEventListener('sync', e => { if (e.tag === 'messages') e.waitUntil((async () => {
  const tabs = await self.clients.matchAll({ type: 'window' }); if (tabs.some(c => c.visibilityState === 'visible')) return tabs.forEach(c => c.postMessage({ boite: true }));
  const l = (await tx('files', 'readonly', o => o.getAll(IDBKeyRange.bound('msg-', 'msg.')))).sort((a, b) => new Date(a.at) - new Date(b.at)); let left = 0;
  for (const x of l) {
    let r; if (x.token && !x.wait) r = await fetch('https://ocqsblbvbaaxxorghhtp.supabase.co/rest/v1/messages', { method: 'POST', headers: { apikey: x.key, Authorization: 'Bearer ' + x.token, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(x.row) });
    if (r && r.status >= 500) throw Error('serveur'); if (r && (r.ok || r.status === 409)) await tx('files', 'readwrite', o => o.delete(x.id)); else { left = l.length - l.indexOf(x); break; }
  }
  tabs.forEach(c => c.postMessage({ boite: true }));
  if (left && self.Notification && Notification.permission === 'granted') await self.registration.showNotification(left > 1 ? left + ' messages en attente' : 'Un message en attente', { body: 'Ouvrez Break pour l’envoi.', tag: 'envoi', icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', data: { url: '/' } });
})()); });
