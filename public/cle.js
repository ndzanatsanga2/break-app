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
  async function seal(k, m, text) { const s = te.encode(JSON.stringify({ t: text, s: m.sender_id })), iv = rnd(12), p = new Uint8Array(Math.ceil((s.length + 1) / 64) * 64).fill(32); p.set(s); return b64(join(iv, await S.encrypt({ name: 'AES-GCM', iv, additionalData: aad(m) }, k, p))); }
  async function open(k, m) { const b = un(m.enc), x = JSON.parse(td.decode(await S.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: aad(m) }, k, b.slice(12)))); if (typeof x.t !== 'string' || (m.sender_id && x.s !== m.sender_id)) throw Error('auteur'); return x.t; }
  // Code à comparer de vive voix : le même des deux côtés si personne ne s'est glissé au milieu.
  async function digits(devices) { const h = new Uint8Array(await S.digest('SHA-512', te.encode('break-code-1|' + devices.map(d => [d.user_id, d.id, d.pub].join(':')).sort().join('|')))), o = []; for (let i = 0; i < 12; i++) { let n = 0; for (let j = 0; j < 5; j++) n = n * 256 + h[i * 5 + j]; o.push(String(n % 1e5).padStart(5, '0')); } return o; }
  return { device, create, keep, key, seal, open, digits, forget: () => { mem.clear(); none.clear(); } };
})();
