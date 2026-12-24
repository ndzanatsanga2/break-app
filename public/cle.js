// Chiffrement de bout en bout, commun à l'application et au service des notifications. Uniquement les outils du navigateur (WebCrypto).
// Chaque appareil a sa paire de clés P-256, dont la partie secrète ne peut pas être exportée. Chaque discussion a une clé AES-256,
// scellée pour chaque appareil avec ECDH + HKDF. Les textes sont chiffrés avec AES-GCM, liés à leur discussion et à leur numéro.
'use strict';
const CLE = (() => {
  const S = crypto.subtle, te = new TextEncoder(), td = new TextDecoder(), EC = { name: 'ECDH', namedCurve: 'P-256' }, mem = new Map(), none = new Set();
  const b64 = b => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const un = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const join = (...l) => { const o = new Uint8Array(l.reduce((n, x) => n + x.byteLength, 0)); let i = 0; for (const x of l) { o.set(new Uint8Array(x), i); i += x.byteLength; } return o; };
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));
  const base = () => new Promise((ok, no) => { const q = indexedDB.open('break', 1); q.onupgradeneeded = () => { q.result.createObjectStore('jobs', { keyPath: 'id' }); q.result.createObjectStore('files', { keyPath: 'id' }); }; q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  const io = async (mode, f) => { const d = await base(); try { return await new Promise((ok, no) => { const t = d.transaction('files', mode), q = f(t.objectStore('files')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
  const get = id => io('readonly', o => o.get(id)), put = v => io('readwrite', o => o.put(v));

  // Clé de cet appareil pour ce compte. « add » échoue si un autre onglet l'a créée entre-temps : on garde la première.
  async function device(uid, make) {
    let d = await get('cle-' + uid); if (d || !make) return d;
    const k = await S.generateKey(EC, false, ['deriveBits']), n = { id: 'cle-' + uid, dev: crypto.randomUUID(), priv: k.privateKey, pub: b64(await S.exportKey('raw', k.publicKey)) };
    try { await io('readwrite', o => o.add(n)); } catch {} return get('cle-' + uid);
  }
  async function shared(priv, pub, salt, info, use) {
    const bits = await S.deriveBits({ name: 'ECDH', public: await S.importKey('raw', un(pub), EC, false, []) }, priv, 256);
    return S.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: te.encode(info) }, await S.importKey('raw', bits, 'HKDF', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, [use]);
  }
  const about = (ek, conv, by, to) => ['break-cle-1', ek, conv, by, to].join('|');
  const aes = raw => S.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  // Nouvelle clé de discussion, scellée pour chaque appareil. Seul cet appareil a pu la sceller : le serveur ne peut pas en glisser une fausse.
  async function create(d, conv, devices) {
    const id = crypto.randomUUID(), raw = rnd(32), keys = [];
    for (const x of devices) { const salt = rnd(16), iv = rnd(12); keys.push({ device: x.id, wrapped: b64(join(salt, iv, await S.encrypt({ name: 'AES-GCM', iv }, await shared(d.priv, x.pub, salt, about(id, conv, d.dev, x.id), 'encrypt'), raw))) }); }
    return { id, keys, key: await aes(raw) };
  }
  async function keep(id, conv, key) { mem.set(id, { key, conv }); none.delete(id); await put({ id: 'ck-' + id, key, conv }).catch(() => {}); }
  // Clé d'une discussion : en mémoire, sur l'appareil, sinon ouverte depuis sa version scellée.
  async function key(d, ek, conv, ask) {
    let k = mem.get(ek) || await get('ck-' + ek);
    if (!k) {
      if (none.has(ek) || !d) return null; const w = await ask(ek); if (!w) { none.add(ek); return null; }
      if (w.conversation_id !== conv) return null; const b = un(w.wrapped);
      k = { conv, key: await aes(await S.decrypt({ name: 'AES-GCM', iv: b.slice(16, 28) }, await shared(d.priv, w.by_pub, b.slice(0, 16), about(ek, conv, w.by_device, d.dev), 'decrypt'), b.slice(28))) }; await keep(ek, conv, k.key);
    }
    mem.set(ek, k); return k.conv === conv ? k.key : null;
  }
  const aad = m => te.encode(['break-msg-1', m.conversation_id, m.id].join('|'));
  // Le texte est complété par des espaces : sa longueur exacte ne se devine pas.
  async function seal(k, m, text, f) { const s = te.encode(JSON.stringify({ t: text || '', s: m.sender_id, ...(f ? { f } : {}) })), iv = rnd(12), p = new Uint8Array(Math.ceil((s.length + 1) / 64) * 64).fill(32); p.set(s); return b64(join(iv, await S.encrypt({ name: 'AES-GCM', iv, additionalData: aad(m) }, k, p))); }
  async function open(k, m) { const b = un(m.enc), x = JSON.parse(td.decode(await S.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: aad(m) }, k, b.slice(12)))); if (typeof x.t !== 'string' || (m.sender_id && x.s !== m.sender_id)) throw Error('auteur'); return x; }
  // Code à comparer de vive voix : le même des deux côtés si personne ne s'est glissé au milieu.
  async function digits(devices) { const h = new Uint8Array(await S.digest('SHA-512', te.encode('break-code-1|' + devices.map(d => [d.user_id, d.id, d.pub].join(':')).sort().join('|')))), o = []; for (let i = 0; i < 12; i++) { let n = 0; for (let j = 0; j < 5; j++) n = n * 256 + h[i * 5 + j]; o.push(String(n % 1e5).padStart(5, '0')); } return o; }
  // Fichiers : une clé neuve par fichier, transmise dans le message chiffré. Morceaux de 1 Mo, numérotés, le dernier marqué :
  // impossible d'en retirer, d'en déplacer ou de couper la fin sans que cela se voie.
  const CH = 1048576, PC = CH - 16, csize = n => n + 16 * Math.max(1, Math.ceil(n / PC)), count = n => Math.max(1, Math.ceil(n / PC));
  const spot = (i, n, thumb) => { const v = new Uint8Array(12); v[0] = i === n - 1 ? 1 : 0; v[1] = thumb ? 1 : 0; new DataView(v.buffer).setUint32(8, i); return v; };
  const fkey = () => b64(rnd(32)), fkeys = new Map(), fopen = k => { if (!fkeys.has(k)) fkeys.set(k, aes(un(k))); return fkeys.get(k); };
  // Chiffre la partie [a, b[ du fichier chiffré ; « a » tombe toujours au début d'un morceau.
  async function fseal(k, blob, a = 0, b = csize(blob.size), thumb) {
    const key = await fopen(k), n = count(blob.size), out = [];
    for (let i = a / CH; i < Math.ceil(b / CH); i++) out.push(await S.encrypt({ name: 'AES-GCM', iv: spot(i, n, thumb) }, key, await blob.slice(i * PC, Math.min(blob.size, (i + 1) * PC)).arrayBuffer()));
    return new Blob(out);
  }
  const fchunk = async (k, bytes, i, size, thumb) => new Uint8Array(await S.decrypt({ name: 'AES-GCM', iv: spot(i, count(size), thumb) }, await fopen(k), bytes));
  // Lit une réponse du réseau et rend le fichier en clair, sans jamais tout garder en double.
  async function fread(k, res, size, type, thumb, seen) {
    const rd = res.body.getReader(), n = count(size), parts = []; let buf = [], len = 0, i = 0, got = 0;
    const flat = m => { const o = new Uint8Array(m); let p = 0; while (p < m) { const x = buf[0], t = Math.min(x.length, m - p); o.set(x.subarray(0, t), p); p += t; t === x.length ? buf.shift() : buf[0] = x.subarray(t); } len -= m; return o; };
    for (;;) { const { done, value } = await rd.read(); if (value) { buf.push(value); len += value.length; got += value.length; seen?.(got / csize(size)); } while (len >= CH || (done && len)) { if (i >= n) throw Error('fichier'); parts.push(new Blob([await fchunk(k, flat(Math.min(CH, len)), i++, size, thumb)])); } if (done) break; }
    if (i !== n) throw Error('fichier incomplet'); const o = new Blob(parts, { type }); if (o.size !== size) throw Error('fichier'); return o;
  }
  // Lecture d'une vidéo par morceaux, pour le service en arrière-plan.
  async function fpart(x, from, to) {
    const a = Math.floor(from / PC), b = Math.floor(to / PC), r = await fetch(x.url, { headers: { Range: `bytes=${a * CH}-${Math.min((b + 1) * CH, csize(x.size)) - 1}` } }); if (r.status !== 206) throw Error('stockage ' + r.status);
    const c = new Uint8Array(await r.arrayBuffer()), o = []; for (let i = a; i <= b; i++) o.push(await fchunk(x.key, c.subarray((i - a) * CH, (i - a + 1) * CH), i, x.size)); return new Blob(o).slice(from - a * PC, to + 1 - a * PC);
  }
  return { fkey, csize, fseal, fread, fpart, device, create, keep, key, seal, open, digits, forget: () => { mem.clear(); none.clear(); fkeys.clear(); } };
})();
