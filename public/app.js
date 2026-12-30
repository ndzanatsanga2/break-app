// Fonction et non simple bloc : Safari d'iOS 16 perd les variables d'un bloc dans ses fonctions.
(function () {
'use strict';
/* ---------- Outils ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const I = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const ib = (n, a, l, v = '') => `<button type="button" class="ib" data-a="${a}" data-v="${esc(v)}" aria-label="${l}" title="${l}">${I(n)}</button>`;
const logo = () => '<img src="/icons/icon.svg" alt="">';
const G = `<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.500c3.500 0 6.700 1.200 9.200 3.600l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M47 24.600c0-1.600-.2-3.100-.4-4.600H24v9h12.900c-.6 3-2.200 5.500-4.800 7.200l7.700 6C44.400 38 47 31.800 47 24.600z"/><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600l8-6.200z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.400-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>`;
let tt; const note = $('#toast'), toast = t => { const o = note; o.textContent = t; if (!o.showPopover) ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(o); else { o.popover = 'manual'; if (o.matches(':popover-open')) o.hidePopover(); o.showPopover(); } o.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => o.classList.remove('on'), 3200); };
const HUES = ['#B3264C', '#3B3FB8', '#17695A', '#1F5FA8', '#A14600', '#7A3E93', '#8A6100', '#0F6B7D'];
const mem = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const nap = ms => new Promise(ok => setTimeout(ok, ms));
// Photo si elle existe, sinon initiales sur une couleur stable.
function av(name, url, seed = name, cls = 'av') {
  if (/^https:\/\//.test(url || '')) return `<img class="${cls}" src="${esc(url)}" alt="" referrerpolicy="no-referrer">`;
  const w = String(name || '?').trim().split(/\s+/), t = ([...w[0]][0] || '?') + (w[1] ? [...w[1]][0] : '');
  const h = [...String(seed)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return `<span class="${cls} ini" style="background:${HUES[h % HUES.length]}" aria-hidden="true">${esc(t.toUpperCase())}</span>`;
}
const hm = d => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
function dayName(d) {
  const x = new Date(d), n = new Date(), k = v => new Date(v.getFullYear(), v.getMonth(), v.getDate()), diff = Math.round((k(n) - k(x)) / 864e5);
  if (diff <= 0) return 'Aujourd’hui'; if (diff === 1) return 'Hier';
  const s = x.toLocaleDateString('fr-FR', diff < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long', year: x.getFullYear() === n.getFullYear() ? undefined : 'numeric' });
  return s[0].toUpperCase() + s.slice(1);
}
// Traduit les erreurs du serveur en phrases utiles.
function explain(e) {
  const c = e?.code || '', m = e?.message || '';
  if (c === '23505') return 'Cet identifiant est déjà pris';
  if (c === 'P0002' || c === '22023') return m;
  if (/provider is not enabled|unsupported phone provider|phone_provider_disabled/i.test(m + c)) return 'Ce mode de connexion n’est pas encore activé';
  if (/otp_expired|invalid.*otp|token has expired/i.test(m + c)) return 'Code incorrect ou expiré, demandez-en un nouveau';
  if (/rate limit|over_.*limit|429/i.test(m + c + e?.status)) return 'Trop d’essais, patientez une minute';
  if (/fetch|network|load failed/i.test(m) || !navigator.onLine) return 'Pas de connexion, vérifiez votre réseau';
  return 'L’action n’a pas abouti, réessayez';
}
const run = async p => { const { data, error } = await p; if (error) throw error; return data; };

const sb = supabase.createClient(CONFIG.url, CONFIG.key, { auth: { flowType: 'pkce' } });
const fresh = () => ({ me: null, tab: 'chats', chat: null, filter: 'all', q: '', convs: [], mem: new Map(), msgs: new Map(), more: new Map(), reply: null, typing: new Map(), online: new Set(), sts: null, chans: null, chan: null, posts: new Map(), postsMore: new Set(), cq: '', calls: null, blocks: [], set: {} });
let S = fresh(), step = 'hello', phone = '', providers = null, installer = null, live = null, room = null;

/* ---------- Connexion ---------- */
function auth() {
  $('#auth').hidden = false; $('#app').hidden = true;
  const brand = `<div class="brand">${logo()}<span>Break</span></div>`, back = v => `<button class="row mut" data-a="step" data-v="${v}">${I('arrow-left')} Retour</button>`;
  const p = providers, V = {
    hello: () => `${brand}<h1>Faites une pause avec ceux que vous aimez</h1><p class="mut">Messages, vocaux, appels et photos, sur téléphone et sur ordinateur.</p>
      ${!p ? '<p class="mut" role="status">Connexion au serveur…</p>' : `${p.google ? `<button class="b" data-a="google">${G} Continuer avec Google</button>` : ''}${p.phone ? `${p.google ? '<div class="or">ou</div>' : ''}<button class="b ${p.google ? 'alt' : ''}" data-a="step" data-v="phone">${I('phone')} Continuer avec mon numéro</button>` : ''}
      ${p.error ? '<p>Le serveur ne répond pas. Vérifiez votre réseau.</p><button class="b" data-a="retry">Réessayer</button>' : !p.google && !p.phone ? '<p>L’inscription ouvre très bientôt.</p>' : '<p class="mut s">Nouveau ici ? Votre compte est créé à la première connexion.</p>'}`}
      <p class="s"><a class="mut" href="/confidentialite/">Confidentialité</a></p>`,
    phone: () => `${back('hello')}<h1>Votre numéro</h1><p class="mut">Vous recevrez un code par SMS pour vérifier que c’est bien vous.</p>
      <form data-f="phone"><label>Numéro avec l’indicatif du pays<input id="tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="+33 6 12 34 56 78" value="${esc(phone)}"></label><button class="b">Recevoir le code</button></form>`,
    code: () => `${back('phone')}<h1>Entrez le code</h1><p class="mut">Envoyé au ${esc(phone)}.</p><form data-f="code"><label>Code à six chiffres<input id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="······"></label><button class="b">Vérifier</button></form>`,
    profile: () => `${brand}<h1>À quoi vous reconnaît-on ?</h1><p class="mut">Vos contacts voient votre nom. Votre identifiant leur sert à vous trouver.</p>${profileForm('Commencer à discuter', true)}`,
  };
  $('#auth').innerHTML = `<div class="art" role="img" aria-label="Trois amis rient ensemble en buvant un café"></div><div class="form">${V[step]()}</div>`;
}
let draft = null; // saisie gardée pendant le choix de la photo
const photoBlock = (k, name, url, id) => `<div class="pf">${av(name, url, id, 'av xxl')}<div><button type="button" class="b alt sm" data-a="photo" data-v="${k}">${I('camera')} ${url ? 'Changer la photo' : 'Ajouter une photo'}</button>${url ? `<button type="button" class="miss s" data-a="nophoto" data-v="${k}">Retirer la photo</button>` : ''}</div></div>`;
const profileForm = (label, first) => { const v = draft ? { name: draft.nom, handle: draft.han, about: draft.abo } : { name: first && S.me.name === 'Nouveau membre' ? '' : S.me.name, handle: first ? '' : S.me.handle, about: S.me.about || '' };
  return `<form data-f="profile">${photoBlock('me', S.me.name, S.me.avatar_url, S.me.id)}
  <label>Nom affiché<input id="nom" autocomplete="name" maxlength="40" value="${esc(v.name)}"></label>
  <label>Identifiant<input id="han" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="24" placeholder="awa_kone" value="${esc(v.handle)}"><span class="s mut" style="font-weight:400">3 à 24 caractères : lettres sans accent, chiffres et _</span></label>
  <label>À propos<input id="abo" maxlength="140" placeholder="Disponible, au travail, en voyage…" value="${esc(v.about)}"></label><button class="b">${label}</button></form>`; };
const keepDraft = () => { draft = Object.fromEntries([...document.querySelectorAll('.pf ~ label input')].map(i => [i.id, i.value])); };
async function loadProviders() {
  try { const r = await fetch(CONFIG.url + '/auth/v1/settings', { headers: { apikey: CONFIG.key } }); if (!r.ok) throw 0; const x = (await r.json()).external; providers = { google: x.google, phone: x.phone }; }
  catch { providers = { error: true }; }
  if (!S.me && step === 'hello') auth();
}
const autoHandle = h => /^u[0-9a-f]{16}$/.test(h);
let opening = null; // la bibliothèque annonce parfois deux fois la même session
async function signedIn(uid) {
  if (S.me?.id === uid || opening === uid) return;
  opening = uid; let me;
  try { me = await soon(run(sb.from('profiles').select('*').eq('id', uid).single()), 9000); }
  catch (e) { if (S.me?.id === uid || (isNet(e) && await fromCache(uid))) return; toast(explain(e)); if (e?.code === 'PGRST116') sb.auth.signOut(); else { providers = { error: true }; step = 'hello'; auth(); } return; }
  finally { if (opening === uid) opening = null; else me = null; }
  if (!me) return; if (S.me?.id === uid) { S.me = me; return; }
  const old = await savedCache(uid); S = fresh(); S.me = me; if (old) S.msgs = new Map(old.msgs);
  if (autoHandle(S.me.handle)) { step = 'profile'; return auth(); }
  enter();
}
async function enter() {
  $('#auth').hidden = true; $('#app').hidden = false; draw();
  await restoreBox(); await refresh(); if (S.cached) return invite(); goLive(); invite(); googleBack();
  // Le module d'appel est chargé d'avance : décrocher devient immédiat.
  setTimeout(() => { if (!eco()) livekit().catch(() => {}); }, 2500);
}
// Tout ce qui demande le réseau : au démarrage, ou à son retour si Break s'est ouvert sans lui.
function goLive() { if (S.live) return; S.live = true; E2E.init().catch(() => {}); loadPause(); listen(); syncPush(); loadMe(); restoreJobs(); const me = S.me.id; setTimeout(() => S.me?.id === me && stockUp(), 4000); }

/* ---------- Chiffrement de bout en bout ---------- */
const E2E = {
  st: new Map(), seen: new Map(), dev: null, job: null,
  // Clé de l'appareil, puis inscription de sa partie publique.
  local() { const me = S.me.id; return this.dev?.id === 'cle-' + me ? Promise.resolve(this.dev) : (this.making ||= CLE.device(me, true).then(d => this.dev = d).finally(() => { this.making = null; })); },
  init() { return this.job ||= (async () => { const d = await this.local(); await run(sb.rpc('register_device', { p_id: d.dev, p_pub: d.pub, p_label: thisDevice() })); return d; })().catch(e => { this.job = null; throw e; }); },
  ask: async ek => { const d = await E2E.local(), w = (await run(sb.rpc('my_key', { p_id: ek, p_device: d.dev })))[0]; if (w?.by_user) E2E.note([{ id: w.by_device, user_id: w.by_user, pub: w.by_pub }], w.conversation_id); return w; },
  // État d'une discussion : ses appareils et sa clé actuelle. Gardé cinq minutes, ou jusqu'au prochain changement annoncé.
  state(c, fresh) { const o = this.st.get(c); if (!fresh && o && Date.now() - o.at < 3e5) return o.p; const p = this.init().then(() => run(sb.rpc('conv_crypto', { p_conversation: c }))).then(x => { this.note(x.devices, c); return x; }); this.st.set(c, { p, at: Date.now() }); p.catch(() => this.st.delete(c)); return p; },
  // Chiffre le texte d'un message. Renvoie null tant que la discussion n'est pas prête ; ensuite, plus jamais de texte en clair.
  async seal(m, fresh) {
    const c = m.conversation_id, was = conv(c)?.ek; let d; try { d = await this.local(); } catch { if (was) throw { code: 'cle' }; return null; } const last = async ek => { const k = ek && await CLE.key(d, ek, c, this.ask); return k && { enc: await CLE.seal(k, m, m.body, m.fk && metaOf(m)), ek }; };
    for (let n = 0; n < 4; n++) {
      let x; try { if (!navigator.onLine) throw { message: 'fetch' }; x = await soon(this.state(c, fresh || n), 15e3); } catch (e) { if (!was) { if (!navigator.onLine) return null; throw e; } const o = isNet(e) && await last(was).catch(() => null); if (o) return o; throw e; }
      if (!x.ready && !x.ek) return null; if (x.ok) { const o = await last(x.ek).catch(() => null); if (o) return o; }
      const k = await CLE.create(d, c, x.devices);
      try { await run(sb.rpc('new_epoch', { p_id: k.id, p_conversation: c, p_device: d.dev, p_keys: k.keys })); } catch (e) { if (e.code === 'BK003') return null; if (e.code === 'BK001') { this.job = null; continue; } throw e; }
      await CLE.keep(k.id, c, k.key); this.st.set(c, { p: Promise.resolve({ ...x, ek: k.id, ok: true }), at: Date.now() }); const v = conv(c); if (v) v.ek = k.id; return last(k.id);
    }
    throw { message: 'fetch' };
  },
  // Un fichier doit-il partir chiffré ? Oui dès que la discussion l'est, ou peut l'être.
  async can(c) { if (conv(c)?.ek) return true; if (!navigator.onLine) return false; const x = await soon(this.state(c), 9e3); return !!(x.ek || x.ready); },
  // Déchiffre sur place. Un message chiffré avant l'arrivée de cet appareil reste illisible.
  async open(l) {
    for (const m of l) { if (!m.enc || m.deleted_at) continue; const id = m.id + m.ek; const show = x => { m.body = x.t || null; if (x.f) Object.assign(m, { fk: x.f.k, file_name: x.f.n, file_type: x.f.y, file_size: x.f.z, file_w: x.f.w || null, file_h: x.f.h || null, file_ms: x.f.ms || null, file_wave: x.f.wv || null, tz: x.f.tz || 0 }); }; if (this.seen.has(id)) { show(this.seen.get(id)); continue; }
      try { const k = await CLE.key(await this.local(), m.ek, m.conversation_id, this.ask); if (!k) { m.locked = true; continue; } const x = await CLE.open(k, m); show(x); if (this.seen.size > 3000) this.seen.clear(); this.seen.set(id, x); } catch { m.locked = true; } }
    return l;
  },
  // Prévient quand une personne connue apparaît avec un nouvel appareil.
  note(devices, c) {
    let k; try { k = JSON.parse(mem.get('appareils')) || {}; } catch { k = {}; } const now = Date.now(), fresh = new Set();
    for (const d of devices) { if (d.user_id === S.me?.id) continue; const u = k[d.user_id] ||= {}; if (u[d.id]?.[0] === d.pub) continue; if (Object.keys(u).length) fresh.add(d.user_id); u[d.id] = [d.pub, now]; }
    mem.set('appareils', JSON.stringify(k)); fresh.forEach(u => { const p = people(c).find(x => x.id === u); if (p) toast(p.name.split(' ')[0] + ' utilise un nouvel appareil'); });
  },
  reset() { this.st.clear(); this.seen.clear(); this.dev = this.job = null; CLE.forget(); },
};
const thisDevice = () => { const u = navigator.userAgent; return (/iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || apple ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : 'Ordinateur') + ', ' + (/Edg\//.test(u) ? 'Edge' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Chrome|CriOS/.test(u) ? 'Chrome' : 'Safari'); };

/* ---------- Sans réseau ---------- */
// Une copie des discussions récentes reste sur l'appareil, et les messages écrits hors connexion attendent leur tour.
const soon = (p, ms) => Promise.race([p, nap(ms).then(() => { throw { message: 'fetch timeout' }; })]);
const isNet = e => !e?.code || /^PGRST[03]/.test(e.code);
const savedCache = async uid => { try { const c = await DB.get('files', 'cache'); return c?.me?.id === uid ? c : null; } catch { return null; } };
async function fromCache(uid) { const c = await savedCache(uid); if (S.me?.id === uid) return true; if (!c || S.me) return false; S = fresh(); Object.assign(S, { me: c.me, convs: c.convs, mem: new Map(c.mem), msgs: new Map(c.msgs), ready: true, cached: true }); setDown(true); enter(); return true; }
let kt; const keepCache = () => { clearTimeout(kt); kt = setTimeout(() => { if (!S.me || !S.ready || S.cached) return; DB.put('files', { id: 'cache', me: S.me, convs: S.convs, mem: [...S.mem], msgs: [...S.msgs].filter(([k]) => conv(k)).map(([k, l]) => [k, l.filter(m => !m.pending && !m.failed && !m.job).slice(-40)]).filter(x => x[1].length) }).catch(() => {}); }, 1200); };
// Charge d'avance les discussions récentes, pour pouvoir les lire sans réseau.
async function stockUp() { if (eco()) return; const me = S.me.id; for (const c of S.convs.slice(0, 12)) { if (S.me?.id !== me || down) return; if (c.id === S.chat || (S.msgs.get(c.id) || []).some(m => new Date(m.created_at) >= new Date(c.last_message_at))) continue; try { await load(c.id); } catch { return; } } keepCache(); }
let down = false, dt; const setDown = v => { if (down !== v) { down = v; document.querySelectorAll('.net').forEach(o => { o.hidden = !v; }); head(); } clearTimeout(dt); if (v || queued().length) dt = setTimeout(() => S.me && !document.hidden && navigator.onLine ? refresh() : setDown(down), 12e3); };
const queued = () => [...S.msgs.values()].flat().filter(m => m.queued).sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
const dropBox = id => DB.del('files', 'msg-' + id).catch(() => {});
const ahead = m => { const c = conv(m.conversation_id); if (c) { Object.assign(c, { last_sender: S.me.id, last_body: m.body, last_locked: false, last_deleted: false, last_file_type: m.file_type || null, last_file_name: m.file_name || null, last_file_wave: m.file_wave || null, last_message_at: m.created_at }); if (S.tab === 'chats') rows(); } };
function hold(m) {
  m.pending = m.queued = true; ahead(m);
  if (S.chat === m.conversation_id) log(); setDown(down || !navigator.onLine); if (!m.sync) { m.sync = true; navigator.serviceWorker?.ready.then(r => r.sync?.register('messages')).catch(() => {}); }
}
let flushing = false;
async function flush() { if (flushing) return; flushing = true; try { for (let m; (m = queued()[0]) && S.me;) { await deliver(m); if (m.queued) break; } } finally { flushing = false; } }
async function restoreBox() { let l; try { l = await DB.do('files', 'readonly', o => o.getAll(IDBKeyRange.bound('msg-', 'msg.'))); } catch { return; } for (const x of l) if (x.me === S.me?.id && !(S.msgs.get(x.row.conversation_id) || []).some(m => m.id === x.row.id)) merge(x.row.conversation_id, [{ ...x.row, body: x.text ?? x.row.body, enc: undefined, created_at: x.at, reactions: [], pending: true, queued: true }]); queued().forEach(ahead); }
addEventListener('offline', () => S.me && setDown(true));
navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.boite && S.me) flush(); });
// Une session expirée ne peut pas être renouvelée sans réseau : on ouvre quand même la copie de l'appareil.
setTimeout(() => { if (S.me) return; let uid; try { uid = JSON.parse(localStorage.getItem('sb-' + new URL(CONFIG.url).hostname.split('.')[0] + '-auth-token')).user.id; } catch {} if (uid) fromCache(uid); }, navigator.onLine ? 5000 : 0);

function signedOut() { opening = null; AR.pos = AR.evs = AR.friends = null; Object.assign(SH, { feed: null, orders: null, mine: undefined, prods: null, inbox: null }); Object.assign(MO, { list: null, at: 0, scope: 'all', one: null }); FOL.ids = null; Object.assign(OF, { feed: null, list: null }); SH.only = null; MO.who.clear(); MO.urls.clear(); ['partage', 'position'].forEach(k => mem.set(k, null)); E2E.reset(); mem.set('appareils', null); DB.do('files', 'readwrite', o => o.delete(IDBKeyRange.bound('ck-', 'ck.'))).catch(() => {}); down = false; clearTimeout(dt); clearTimeout(kt); ['cache', 'msg-', 'clair-'].forEach(k => DB.do('files', 'readwrite', o => o.delete(IDBKeyRange.bound(k, k + '\uffff'))).catch(() => {})); mem.set('contacts', null); mem.set('fonds', null); fondUrls.clear(); DB.do('files', 'readwrite', o => o.delete(IDBKeyRange.bound('fond-', 'fond.'))).catch(() => {}); DB.do('files', 'readwrite', o => o.delete(IDBKeyRange.bound('brouillon-', 'brouillon.'))).catch(() => {}); found = null; if (rec) stopRec(false); stopVoice(); ups.forEach(m => m.job.stop()); ups.clear(); wait.clear(); if (call) endCall(); urls.clear(); $('#view').close(); $('#story').close(); stopRoom(); if (live) sb.removeChannel(live); live = null; S = fresh(); step = 'hello'; $('#sheet').close(); auth(); if (!providers) loadProviders(); }
// Lien d'invitation : https://…/?u=identifiant, gardé pendant la connexion.
const store = { get: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch {} } };
function invite() { const e = store.get('ecran'); if (e) { store.set('ecran', null); try { const x = JSON.parse(e); if (x.chat && conv(x.chat)) openChat(x.chat); else if (x.chan) A.chan(x.chan); else if (x.shop) A.goshop(x.shop); else if (x.tab !== 'chats') A.tab(x.tab); } catch {} } if (store.get('pause')) { store.set('pause', null); loadPause().then(() => S.pause && sheets.pz()); } const m = store.get('ouvrir'); if (m) { store.set('ouvrir', null); if (store.get('repondre')) loadCalls(); if (conv(m)) return openChat(m); } const c = store.get('canal'); if (c) { store.set('canal', null); return A.chan(c); } const g = store.get('groupe'); if (g) { store.set('groupe', null); return A.gjoin(g).catch(e => toast(explain(e))); } const h = store.get('invite'); if (!h) return; store.set('invite', null); if (h !== S.me.handle) { sheets.new(); $('#fh').value = h; F.find(); } }

/* ---------- Données ---------- */
async function all(make) { const out = []; for (let i = 0; ; i += 1000) { const r = await run(make().range(i, i + 999)); out.push(...r); if (r.length < 1000) return out; } }
let rt; const soonRefresh = () => { clearTimeout(rt); rt = setTimeout(refresh, 250); };
// Déchiffre le dernier message de chaque discussion, pour la liste.
async function openLast(convs) {
  const last = convs.filter(c => c.last_enc).map(c => ({ c, id: c.last_id, conversation_id: c.id, sender_id: c.last_sender, enc: c.last_enc, ek: c.last_ek })); await E2E.open(last);
  last.forEach(m => { m.c.last_body = m.body || null; m.c.last_locked = !!m.locked; if (m.fk) Object.assign(m.c, { last_file_type: m.file_type, last_file_name: m.file_name, last_file_wave: m.file_wave }); });
}
// Un message arrive : on ne relit que sa discussion. Discussion inconnue ou rechargement en cours : on relit tout.
let refreshing = 0; const turn = new Map();
async function refreshOne(cid) {
  const who = S.me?.id; if (!who) return; if (!S.ready || S.cached || down || !conv(cid)) return refresh(); if (refreshing) return soonRefresh();
  const t = (turn.get(cid) || 0) + 1; turn.set(cid, t);
  try {
    const l = await soon(run(sb.rpc('my_conversation', { p_id: cid })), 20e3); await openLast(l);
    if (S.me?.id !== who || turn.get(cid) !== t) return; if (!l.length || refreshing) return soonRefresh();
    S.convs = [l[0], ...S.convs.filter(c => c.id !== cid)].sort((a, b) => new Date(b.last_message_at) - new Date(a.last_message_at));
    rail(); if (S.tab === 'chats') rows(); if (S.chat === cid) { head(); log(true); } keepCache(); flush();
  } catch { return refresh(); }
}
// Quelqu'un a reçu ou lu : le serveur dit qui et quand, rien à recharger.
function onRead({ conversation_id: cid, read, at, got }) {
  const p = people(cid).find(x => x.id === read), c = conv(cid); if (!p || !c) return soonRefresh(); const later = new Date(at) > new Date(p.read);
  if (later) p.read = at; if (got && !(new Date(p.got) > new Date(got))) p.got = got;
  if (read === S.me.id) { if (later && c.unread > 0) refreshOne(cid); return; } if (S.chat === cid) log(true); if (S.tab === 'chats' && c.last_sender === S.me.id) rows();
}
// Prévient l'expéditeur que ses messages sont arrivés sur cet appareil. Le serveur n'écrit rien s'il n'y a rien de nouveau.
let gotT; const received = () => { clearTimeout(gotT); gotT = setTimeout(() => S.me && !S.cached && run(sb.rpc('mark_received')).catch(() => {}), 200); };
// Un trait : envoyé. Deux traits : reçu par tous. Deux traits colorés : lu par tous.
function ticks(c, at) {
  const l = people(c.id).filter(p => p.id !== S.me.id), d = new Date(at), read = l.length > 0 && l.every(p => new Date(p.read) >= d), got = read || (l.length > 0 && l.every(p => new Date(p.read) >= d || new Date(p.got) >= d));
  return `<span class="ck ${read ? 'read' : ''}" role="img" aria-label="${read ? 'Lu' : got ? 'Reçu' : 'Envoyé'}">${I(got ? 'check-check' : 'check')}</span>`;
}
async function refresh() { refreshing++; try { await refreshAll(); } finally { refreshing--; } }
async function refreshAll() {
  const who = S.me?.id; if (!who) return;
  try {
    if (!(await soon(sb.auth.getSession(), 15e3)).data.session) throw { message: 'fetch' };
    const [convs, mem] = await soon(Promise.all([run(sb.rpc('my_conversations')), all(() => sb.from('members').select('conversation_id,user_id,role,last_read_at,received_at,profiles(name,handle,avatar_url,about)').order('conversation_id').order('user_id'))]), 20e3);
    await openLast(convs);
    if (S.me?.id !== who) return; setDown(false); const back = S.cached; S.cached = false; if (back) goLive();
    S.convs = convs; S.mem = new Map(); mem.forEach(m => { if (!S.mem.has(m.conversation_id)) S.mem.set(m.conversation_id, []); S.mem.get(m.conversation_id).push({ ...m.profiles, id: m.user_id, role: m.role, read: m.last_read_at, got: m.received_at }); });
    if (!S.ready) { S.ready = true; nudge(); }
    if (S.chat && !conv(S.chat)) { S.chat = null; stopRoom(); toast('Vous ne faites plus partie de cette discussion'); draw(); }
    else { rail(); if (S.tab === 'chats') rows(); head(); log(true); }
    keepCache(); flush();
  } catch (e) { if (isNet(e) && S.me?.id === who) setDown(true); if (!S.ready) { S.failed = true; if ($('#rows')) rows(); } }
}
const conv = id => S.convs.find(c => c.id === id), people = id => S.mem.get(id) || [], other = id => people(id).find(p => p.id !== S.me.id);
const title = c => c.kind === 'group' ? c.name : other(c.id)?.name || 'Compte supprimé';
const pic = (c, cls) => c.kind === 'group' ? av(c.name, c.avatar_url, c.id, cls) : av(title(c), other(c.id)?.avatar_url, other(c.id)?.id || c.id, cls);
const contacts = () => { const m = new Map(); S.mem.forEach(l => l.forEach(p => p.id !== S.me.id && m.set(p.id, p))); return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr')); };
const FILE = ['file_path', 'file_name', 'file_type', 'file_size', 'file_w', 'file_h', 'file_r2', 'file_ms', 'file_wave'];
// Ce que le serveur voit d'un fichier chiffré : ni son nom, ni son type. Le reste voyage dans le message chiffré.
const metaOf = m => ({ k: m.fk, n: m.file_name, y: m.file_type, z: m.file_size, w: m.file_w || undefined, h: m.file_h || undefined, ms: m.file_ms || undefined, wv: m.file_wave || undefined, tz: m.tz || undefined });
const wireOf = m => !m.file_path ? {} : m.fk ? { file_path: m.file_path, file_name: 'fichier', file_type: 'application/octet-stream', file_size: CLE.csize(m.file_size), file_w: null, file_h: null, file_r2: true, file_ms: null, file_wave: null } : Object.fromEntries(FILE.map(k => [k, m[k]]));
const wsize = m => m.fk ? CLE.csize(m.file_size) : m.file_size;
const MSG = 'id,conversation_id,sender_id,body,' + FILE.join() + ',enc,ek,reply_to,created_at,deleted_at,expires_at,reactions(user_id,emoji)';
function merge(cid, list) {
  const m = new Map((S.msgs.get(cid) || []).map(x => [x.id, x])); list.forEach(x => { const o = m.get(x.id); if (x.locked && !x.deleted_at && (o?.body || o?.fk)) { FILE.concat('body', 'fk', 'tz').forEach(k => { x[k] = o[k]; }); x.locked = false; } m.set(x.id, x); });
  S.msgs.set(cid, [...m.values()].sort((a, b) => new Date(a.created_at) - new Date(b.created_at)));
}
async function load(cid, older) {
  const have = S.msgs.get(cid) || [];
  let q = sb.from('messages').select(MSG).eq('conversation_id', cid).order('created_at', { ascending: false }).limit(50);
  if (older && have.length) q = q.lt('created_at', have[0].created_at);
  const l = await E2E.open(await run(q));
  if (older || !S.more.has(cid)) S.more.set(cid, l.length === 50);
  // Une longue coupure a pu laisser un trou : on repart alors des derniers messages.
  if (!older && have.length && l.length === 50 && !l.some(m => have.some(h => h.id === m.id))) { S.msgs.set(cid, have.filter(m => m.pending || m.failed)); S.more.set(cid, true); }
  merge(cid, l);
  await cited(cid, l);
}
const quotes = new Map();
// Texte des messages cités qui ne sont pas encore chargés à l'écran.
async function cited(cid, l) {
  const known = new Set((S.msgs.get(cid) || []).map(m => m.id)), miss = [...new Set(l.map(m => m.reply_to).filter(r => r && !known.has(r) && !quotes.has(r)))];
  if (miss.length) (await E2E.open(await run(sb.from('messages').select('id,conversation_id,sender_id,body,enc,ek,deleted_at,file_type,file_name,file_wave').in('id', miss)))).forEach(m => quotes.set(m.id, m));
}
async function readNow() {
  const c = conv(S.chat); if (!c || S.tab !== 'chats' || document.hidden) return;
  unnote('m:' + c.id);
  if (c.unread > 0) { c.unread = 0; rail(); rows(); try { await run(sb.rpc('mark_read', { p_conversation: c.id })); } catch { soonRefresh(); } }
}

/* ---------- Temps réel ---------- */
async function listen() {
  if (live) sb.removeChannel(live);
  await sb.realtime.setAuth();
  live = sb.channel('user:' + S.me.id, { config: { private: true } })
    .on('broadcast', { event: 'message' }, ({ payload }) => onMessage(payload))
    .on('broadcast', { event: 'members' }, ({ payload }) => { if (payload?.read) return onRead(payload); E2E.st.delete(payload?.conversation_id); soonRefresh(); })
    .on('broadcast', { event: 'programme' }, () => progFails())
    .on('broadcast', { event: 'cles' }, () => { E2E.st.clear(); setTimeout(() => S.chat && plainBar(), 1500); })
    .on('broadcast', { event: 'call' }, () => loadCalls())
    .on('broadcast', { event: 'status' }, () => loadSts())
    .on('broadcast', { event: 'moment' }, () => S.tab === 'moments' && loadMoms())
    .on('broadcast', { event: 'order' }, () => SHOP_TABS.includes(S.tab) ? loadShop() : loadMine().then(() => S.tab === 'settings' && list()))
    .on('broadcast', { event: 'channel' }, ({ payload }) => { loadChans(); if (S.chan === payload.channel_id) loadPosts(S.chan); })
    .subscribe(s => { if (s === 'SUBSCRIBED') catchUp(); });
}
async function onMessage({ conversation_id: c, message_id: id }) {
  if (S.msgs.has(c)) try { const l = await E2E.open(await run(sb.from('messages').select(MSG).eq('id', id))); merge(c, l); await cited(c, l); const w = l[0]?.sender_id; if (S.chat === c && S.typing.has(w)) { clearTimeout(S.typing.get(w)); S.typing.delete(w); head(); } if (S.chat === c) log(); } catch {}
  await refreshOne(c); if (S.chat === c && S.tab === 'chats' && !document.hidden) readNow(); else if (conv(c)?.unread > 0) received();
}
// Rattrape ce qui a été manqué (veille du téléphone, coupure).
async function catchUp() { if (!S.me) return; loadMe(); loadPause(); loadSts(); loadChans(); if (S.chan) loadPosts(S.chan); await refresh(); received(); loadCalls(); progFails(); if (S.chat) try { await load(S.chat); log(); readNow(); } catch {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.me && !$('#app').hidden) catchUp(); });
addEventListener('online', () => S.me && !$('#app').hidden && setTimeout(catchUp, 300));
function stopRoom() { if (room) sb.removeChannel(room); room = null; S.typing.clear(); S.online.clear(); }
function openRoom(id) {
  stopRoom(); const r = room = sb.channel('conv:' + id, { config: { private: true, presence: { key: S.me.id } } });
  r.on('broadcast', { event: 'typing' }, ({ payload }) => { const p = people(id).find(x => x.id === payload?.id); if (!p || p.id === S.me.id || room !== r) return; clearTimeout(S.typing.get(p.id)); S.typing.set(p.id, setTimeout(() => { S.typing.delete(p.id); head(); }, 3500)); head(); })
    .on('presence', { event: 'sync' }, () => { if (room !== r) return; S.online = new Set(Object.keys(r.presenceState())); head(); })
    .subscribe(s => { if (s === 'SUBSCRIBED') r.track({ at: Date.now() }); });
}
let lastTyped = 0; const typed = () => { if (room && Date.now() - lastTyped > 2000) { lastTyped = Date.now(); room.send({ type: 'broadcast', event: 'typing', payload: { id: S.me.id } }); } };

/* ---------- Écrans ---------- */
const TABS = [['chats', 'message-circle', 'Discussions'], ['status', 'circle-dashed', 'Actus'], ['around', 'map-pin', 'Autour'], ['shop', 'shopping-bag', 'Boutique'], ['calls', 'phone', 'Appels']];
function draw() { rail(); list(); pane(); }
function rail() {
  const nb = { chats: S.convs.filter(c => c.unread > 0 && !c.muted).length, status: groups().filter(g => g.items.some(x => !x.seen)).length + (S.chans || []).filter(c => c.unread > 0).length };
  const u = nb.chats; navigator.setAppBadge?.(u)?.catch(() => {}); document.title = u ? `(${u}) Break` : 'Break';
  $('#rail').innerHTML = `<div class="logo">${logo()}</div>` + TABS.map(([k, i, l]) => `<button data-a="tab" data-v="${k}" title="${l}" ${S.tab === k || (k === 'status' && ['channels', 'moments', 'officials'].includes(S.tab)) || (k === 'shop' && S.tab === 'orders') ? 'aria-current="page"' : ''}>${I(i)}<span>${l}</span>${nb[k] ? `<span class="n" aria-label="${nb[k]} à voir">${nb[k]}</span>` : ''}</button>`).join('') +
    `<button class="me" data-a="tab" data-v="settings" title="Profil" ${['settings', 'myshop'].includes(S.tab) ? 'aria-current="page"' : ''}>${av(S.me.name, S.me.avatar_url, S.me.id, 'mini')}<span>Profil</span></button>`;
}
function list() {
  const h = (t, b = '') => `<div class="head"><h2>${t}</h2>${b}</div><p class="net" role="status" ${down ? '' : 'hidden'}>Hors connexion. Vos messages partiront au retour du réseau.</p>`;
  if (S.tab === 'chats') { $('#list').innerHTML = h('Discussions', ib('search', 'gfind', 'Rechercher dans Break') + ib('layout-grid', 'mps', 'Mini-programmes') + ib('plus', 'new', 'Nouvelle discussion')) + `<div class="find">${I('search')}<input id="q" type="search" placeholder="Rechercher" aria-label="Rechercher" value="${esc(S.q)}"></div><div class="body"><div id="pz"></div><div class="chips">${[['all', 'Toutes'], ['new', 'Non lues'], ['grp', 'Groupes']].map(([k, l]) => `<button data-a="filter" data-v="${k}" aria-pressed="${S.filter === k}">${l}</button>`).join('')}</div><div id="nudge"></div><div id="rows"></div></div>`; nudge(); pauseCard(); return rows(); }
  if (S.tab === 'settings') return void ($('#list').innerHTML = h('Profil') + `<div class="body"><button class="it" data-a="edit">${av(S.me.name, S.me.avatar_url, S.me.id, 'av xl')}<span class="grow"><b class="cut" style="display:block;font-size:20px">${esc(S.me.name)}</b><span class="sub">@${esc(S.me.handle)}</span>${S.me.about ? `<span class="s" style="display:block">${esc(S.me.about)}</span>` : ''}</span>${I('chevron-right')}</button>
    ${[[['palette', 'look', 'Apparence', THEMES.find(t => t[0] === (mem.get('theme') || 'majorelle'))?.[1] || ''], [pushed() ? 'bell' : 'bell-off', 'notif', 'Notifications', pushed() ? 'Activées sur cet appareil' : 'Désactivées sur cet appareil'], ['lock', 'verrou', 'Verrouiller Break', LOCK.cfg() ? (LOCK.cfg().bio ? 'Activé, avec empreinte ou visage' : 'Activé') : 'Code, mot de passe, empreinte ou visage'], ['gauge', 'eco', 'Économie de données', ECO[ecoMode()] + (eco() ? ' · active' : '')]],
      [['users', 'myprof', 'Mon profil public', 'Abonnés, abonnements et moments'], ['smartphone', 'devices', 'Mes appareils', 'Clés de chiffrement'], ['book-user', 'contacts', 'Mes contacts', 'Téléphone et Google'], ['user-plus', 'copy', 'Copier mon lien d’invitation', 'À envoyer à vos proches'], ['qr-code', 'myqr', 'Mon code QR', 'À faire scanner, ou scanner un code'], ['ban', 'blocked', 'Personnes bloquées', S.blocks.length ? S.blocks.length + (S.blocks.length > 1 ? ' personnes' : ' personne') : 'Aucune']],
      [['package', 'trade', trader() ? 'Espace commerçant' : 'Devenir commerçant', trader() ? SH.mine.name : SH.mine?.status === 'pending' ? 'Demande en cours d’examen' : SH.mine ? 'Demande refusée' : 'Vendre vos articles sur Break']], [...(S.set.moderator ? [['shield', 'moderation', 'Modération', S.set.open_reports > 0 ? S.set.open_reports + ' à examiner' : 'Rien à examiner']] : []), ['smartphone', 'install', 'Installer Break', 'Sur téléphone, tablette et ordinateur'], ['info', 'about', 'À propos', 'Confidentialité et crédits photo']]].map(g => `<div class="box">${g.map(([i, a, t, d]) => `<button class="it" data-a="${a}"><span class="ib">${I(i)}</span><span class="grow"><b>${t}</b><span class="sub"><span class="cut">${esc(d)}</span></span></span></button>`).join('')}</div>`).join('')}
    <div class="box"><button class="it miss" data-a="logout"><span class="ib">${I('log-out')}</span><b>Se déconnecter</b></button><button class="it miss" data-a="delacct"><span class="ib">${I('trash-2')}</span><b>Supprimer mon compte</b></button></div></div>`);
  const seg = `<div class="seg act2" role="group" aria-label="Actus">${[['status', 'Statuts'], ['moments', 'Moments'], ['channels', 'Canaux'], ['officials', 'Officiels']].map(([k, n]) => `<button data-a="tab" data-v="${k}" aria-pressed="${S.tab === k}">${n}</button>`).join('')}</div>`;
  if (S.tab === 'status') return void ($('#list').innerHTML = h('Actus', ib('type', 'newstory', 'Statut texte') + ib('camera', 'storyfile', 'Photo ou vidéo')) + seg + `<div class="body">${stsHTML()}</div>`);
  if (S.tab === 'officials') return void ($('#list').innerHTML = h('Actus') + seg + `<div class="body">${ofcHTML()}</div>`);
  if (S.tab === 'moments') return void ($('#list').innerHTML = h('Actus', ib('plus', 'mnew', 'Publier un moment')) + seg + `<div class="chips">${[['all', 'Pour vous'], ['subs', 'Abonnements']].map(([k, l]) => `<button data-a="mscope" data-v="${k}" aria-pressed="${MO.scope === k}">${l}</button>`).join('')}</div>` + momHTML(), momWatch());
  if (S.tab === 'channels') { $('#list').innerHTML = h('Actus', ib('plus', 'newchan', 'Créer un canal')) + seg + `<div class="find">${I('search')}<input id="cq" type="search" placeholder="Chercher un canal" aria-label="Chercher un canal" value="${esc(S.cq)}"></div><div class="body" id="crows"></div>`; return crows(); }
  if (S.tab === 'around') { $('#list').innerHTML = h('Autour', ib('map', 'armap', 'Voir la carte').replace('"ib"', '"ib only-m"') + ib('calendar-plus', 'evnew', 'Proposer un événement')) + '<div class="body" id="arw"></div>'; return aroundList(); }
  if (S.tab === 'myshop') return void ($('#list').innerHTML = h(trader() ? 'Espace commerçant' : 'Devenir commerçant', trader() && SH.sec === 'items' ? ib('plus', 'pnew', 'Nouvel article') : '').replace('<h2>', ib('arrow-left', 'tradeout', 'Quitter l’espace commerçant') + '<h2 class="grow">')
    + (trader() ? `<div class="seg act2" role="group" aria-label="Espace commerçant">${[['inbox', 'Commandes'], ['items', 'Articles'], ['shop', 'Ma boutique']].map(([k, n]) => `<button data-a="shsec" data-v="${k}" aria-pressed="${SH.sec === k}">${n}</button>`).join('')}</div>` : '') + `<div class="body" id="shw">${tradeHTML()}</div>`);
  if (SHOP_TABS.includes(S.tab)) return void ($('#list').innerHTML = h('Boutique', trader() ? ib('package', 'trade', 'Espace commerçant') : '') + `<div class="seg act2" role="group" aria-label="Boutique">${[['shop', 'Fil'], ['orders', 'Mes commandes']].map(([k, n]) => `<button data-a="tab" data-v="${k}" aria-pressed="${S.tab === k}">${n}</button>`).join('')}</div><div class="body" id="shw">${S.tab === 'shop' ? shopTools() : ''}${S.tab === 'shop' && SH.only ? '<div class="ord"><div class="row"><span class="grow s">Articles d’une seule boutique</span><button class="b sm alt" data-a="shopall">Tout le fil</button></div></div>' : ''}${shopHTML()}</div>`);
  $('#list').innerHTML = h('Appels', ib('trash-2', 'callsclear', 'Effacer l’historique') + ib('plus', 'newcall', 'Nouvel appel')) + '<div class="body" id="clog"></div>'; callRows();
}
const deleted = 'Message supprimé';
// Les statuts des proches, en haut des discussions.
function rows() {
  const o = $('#rows'); if (!o) return;
  if (!S.ready) return void (o.innerHTML = S.failed ? '<div class="empty"><p>Impossible de charger vos discussions.</p><button class="b sm" data-a="reload">Réessayer</button></div>' : '<div class="empty"><p class="mut" role="status">Chargement…</p></div>');
  if (!S.convs.length) return void (o.innerHTML = '<div class="empty"><span class="big-i">' + I('message-circle') + '</span><h3>Retrouvez vos proches</h3><p class="mut">Cherchez dans vos contacts, ou envoyez votre lien.</p><button class="b sm" data-a="contacts">Voir mes contacts</button><button class="b sm alt" data-a="copy">Copier mon lien</button></div>');
  const q = S.q.trim().toLowerCase();
  o.innerHTML = S.convs.filter(c => (S.filter === 'all' || (S.filter === 'new' ? c.unread > 0 : c.kind === 'group')) && title(c).toLowerCase().includes(q)).map(c => {
    const mine = c.last_sender === S.me.id && !c.last_deleted, p = c.last_sender === S.me.id ? '' : c.kind === 'group' && c.last_sender ? (people(c.id).find(x => x.id === c.last_sender)?.name.split(' ')[0] || 'Ancien membre') + ' : ' : '';
    const d = dayName(c.last_message_at), t = c.last_deleted ? deleted : c.last_body || c.last_locked || c.last_file_type ? p + brief({ body: c.last_body, locked: c.last_locked && !c.last_body, file_type: c.last_file_type, file_name: c.last_file_name, file_wave: c.last_file_wave }) : c.kind === 'group' ? 'Groupe créé, dites bonjour' : 'Dites bonjour';
    return `<button class="it" data-a="chat" data-v="${c.id}" ${S.chat === c.id ? 'aria-current="true"' : ''}>${pic(c)}<span class="grow"><span class="top"><b class="cut">${esc(title(c))}</b><time>${d === 'Aujourd’hui' ? hm(c.last_message_at) : d}</time></span><span class="sub">${mine ? ticks(c, c.last_message_at) : ''}<span class="cut">${esc(t)}</span>${c.muted ? I('bell-off') : ''}${c.unread > 0 ? `<span class="n">${c.unread > 99 ? '99+' : c.unread}</span>` : ''}</span></span></button>`;
  }).join('') || '<div class="empty"><p class="mut">Aucune discussion ne correspond.</p></div>';
}
/* Fond des discussions : un choix pour toutes, et un choix possible pour chacune. Gardé sur cet appareil. */
const FONDS = [['motif', 'Filigrane'], ['uni', 'Uni'], ['menthe', 'Menthe'], ['peche', 'Pêche'], ['ciel', 'Ciel'], ['lavande', 'Lavande'], ['sable', 'Sable'], ['rose', 'Rose'], ['plage', 'Plage'], ['desert', 'Désert'], ['palmes', 'Palmes'], ['montagne', 'Montagne'], ['aube', 'Aube'], ['ville', 'Ville']];
const fonds = () => { try { return JSON.parse(mem.get('fonds')) || {}; } catch { return {}; } }, fondUrls = new Map();
const fondOf = id => { const f = fonds(); return id && f[id] ? [f[id], id] : [f.all || 'motif', 'all']; };
async function fondUrl(k) { if (!fondUrls.has(k)) { const f = await DB.get('files', 'fond-' + k); if (!f) return null; if (!fondUrls.has(k)) fondUrls.set(k, URL.createObjectURL(f.blob)); } return fondUrls.get(k); }
async function dress(o, v, k) { o.dataset.fd = v; o.style.removeProperty('--perso'); if (v !== 'perso') return; const u = await fondUrl(k).catch(() => null); if (o.dataset.fd !== 'perso') return; u ? o.style.setProperty('--perso', `url("${u}")`) : o.dataset.fd = 'motif'; }
const bubbles = (o, id) => { const f = fonds(); for (const w of ['me', 'ot']) { const v = (id && f[w + '|' + id]) || f[w + '|all'] || 'theme'; v === 'theme' ? delete o.dataset['b' + w] : o.dataset['b' + w] = v; } };
const hang = () => { if (S.chat && $('#log')) { dress($('#pane'), ...fondOf(S.chat)); bubbles($('#pane'), S.chat); } };
const fondInput = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true }); document.body.append(fondInput);
function pane() {
  ['fd', 'bme', 'bot'].forEach(k => delete $('#pane').dataset[k]);
  const c = S.tab === 'chats' && conv(S.chat), k = S.tab === 'channels' && chanOf(S.chan); $('#app').classList.toggle('open', !!(c || k || (S.tab === 'around' && S.map))); if (S.tab === 'around') return mapPane(); if (AR.map) { AR.map.remove(); AR.map = null; }
  if (k) return chanPane(k);
  if (!c) {
    const E = { status: ['circle-dashed', 'Un moment, pendant 24 heures', 'Partagez une photo, une vidéo ou quelques mots avec les personnes à qui vous écrivez.', 'newstory', 'Ajouter un statut'], channels: ['radio', 'Faites passer le message', 'Un canal diffuse vos publications à tous ceux qui le suivent.', 'newchan', 'Créer un canal'], officials: ['badge-check', 'Des comptes vérifiés', 'Commerces, associations et institutions publient ici leurs articles. Un canal peut demander le badge officiel à la modération.', 'newchan', 'Créer un canal'], moments: ['heart', 'Vos moments, en images', 'Publiez du texte, des photos ou une vidéo. Tous les membres de Break les voient, sauf les personnes bloquées.', 'mnew', 'Publier un moment'], calls: ['phone', 'Se voir, même de loin', 'Appelez une personne ou tout un groupe, en audio ou en vidéo.', 'newcall', 'Démarrer un appel'], shop: ['shopping-bag', 'Trouvez votre bonheur', 'Touchez un article pour voir sa fiche et le commander. Le paiement se règle avec le vendeur.', 'pnew', 'Vendre un article'], orders: ['package', 'Suivez vos commandes', 'Le vendeur accepte votre commande, puis la marque livrée.', 'pnew', 'Vendre un article'], myshop: ['package', 'Vendez sur Break', 'Publiez vos articles avec photo et prix en FCFA, puis acceptez les commandes.', 'pnew', 'Ajouter un article'] }[S.tab];
    if (E) return void ($('#pane').innerHTML = `<div class="empty"><span class="big-i">${I(E[0])}</span><h2>${E[1]}</h2><p class="mut">${E[2]}</p><button class="b sm" data-a="${E[3]}">${E[4]}</button></div>`);
    const [i, t, d] = S.tab === 'settings' ? ['smartphone', 'Break, partout avec vous', 'Installez l’application pour la retrouver sur votre écran d’accueil.'] : ['message-circle', 'Choisissez une discussion', 'Ou créez un groupe.'];
    return void ($('#pane').innerHTML = `<div class="empty"><span class="big-i">${I(i)}</span><h2>${t}</h2><p class="mut">${d}</p>${S.tab === 'settings' ? '<button class="b sm" data-a="install">Installer</button>' : '<button class="b sm" data-a="newgroup">Créer un groupe</button>'}</div>`);
  }
  $('#pane').innerHTML = `<header class="bar">${ib('arrow-left', 'back', 'Retour').replace('"ib"', '"ib back"')}<button class="who" data-a="info" id="hd"></button>${ib('phone', 'call', 'Appel audio', c.id)}${ib('video', 'vcall', 'Appel vidéo', c.id)}${ib('ellipsis-vertical', 'info', 'Infos')}${ib('x', 'back', 'Fermer la discussion').replace('"ib"', '"ib shut"')}</header><div id="oncall"></div><div id="log" tabindex="0" aria-label="Messages"></div><div id="clair"></div><div id="rep"></div><div id="foot"></div>`;
  hang(); foot(); head(); log(); onCallBar();
}
const COMP = ph => `<form id="comp" data-f="${ph[0]}">${ib('smile', 'emoji', 'Émojis')}<textarea id="txt" rows="1" maxlength="8000" placeholder="${ph[1]}" aria-label="${ph[1]}"></textarea>${ib('paperclip', 'attach', 'Joindre une photo, une vidéo ou un fichier')}${ph[0] === 'send' ? `<button type="button" class="ib go mic" data-a="voice" aria-label="Enregistrer un message vocal" title="Message vocal">${I('mic')}</button>` : ''}<button class="ib go ${ph[0] === 'send' ? 'send' : ''}" aria-label="${ph[0] === 'send' ? 'Envoyer' : 'Publier'}">${I('send')}</button></form><div id="emos"></div>`;
// Bas de la discussion : écrire, ou dire pourquoi ce n'est pas possible.
function foot() {
  const o = $('#foot'), c = conv(S.chat); if (!o || !c || rec) return; const p = c.kind === 'direct' && other(c.id), b = p && S.blocks.some(x => x.id === p.id), k = S.set.suspended ? 'susp' : b ? 'bloc' : 'ok';
  if (o.dataset.k === k) return; o.dataset.k = k;
  o.innerHTML = k === 'ok' ? COMP(['send', 'Votre message']) : `<div class="stopb"><span class="grow">${b && k === 'bloc' ? `Vous avez bloqué ${esc(p.name)}.` : 'Votre compte est suspendu : vous pouvez lire, mais pas écrire.'}</span>${k === 'bloc' ? `<button class="follow" data-a="unblock" data-v="${p.id}">Débloquer</button>` : ''}</div>`;
}
function head() {
  const c = conv(S.chat), o = $('#hd'); if (!c || !o) return;
  const ty = people(c.id).filter(p => S.typing.has(p.id)).map(p => p.name.split(' ')[0]), n = people(c.id);
  const sub = down ? 'Hors connexion' : ty.length ? (c.kind === 'group' ? ty.join(', ') + (ty.length > 1 ? ' écrivent…' : ' écrit…') : 'Écrit…') : c.kind === 'group' ? n.length + (n.length > 1 ? ' membres' : ' membre') : S.online.has(other(c.id)?.id) ? 'En ligne' : other(c.id) ? '@' + other(c.id).handle : '';
  o.innerHTML = `${pic(c)}<span><b class="cut" style="display:block">${esc(title(c))}</b><span class="s mut cut" style="display:block" aria-live="polite">${esc(ty.length && !down ? sub.replace('…', '') : sub)}${ty.length && !down ? '<span class="dots3"><i></i><i></i><i></i></span>' : ''}</span></span>`;
}
const jumbo = t => t.length < 40 && /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|[\u200d\ufe0f\s])+$/u.test(t) && t.replace(/[\u200d\ufe0f\s]/g, '').length <= 8;
function linkify(t) { return esc(t).replace(/https?:\/\/(?:(?!&lt;|&gt;|&quot;|&#39;)[^\s])+/g, u => { const e = u.match(/[.,!?;:)]+$/)?.[0] || '', x = e ? u.slice(0, -e.length) : u; return `<a href="${x}" target="_blank" rel="noopener noreferrer nofollow">${x}</a>${e}`; }); }
// Remplace le contenu en gardant les images déjà affichées, pour éviter tout clignotement.
function swap(o, html) {
  const kept = new Map([...o.querySelectorAll('img.big')].map(i => [i.src, i])); o.innerHTML = html;
  o.querySelectorAll('img.big').forEach(i => { const k = kept.get(i.src); if (k && k !== i) { k.style.cssText = i.style.cssText; i.replaceWith(k); } });
}
let drawn = { c: null, s: null };
// Tant qu'une personne n'a pas de clé, les messages partent sans chiffrement de bout en bout : on le dit au-dessus de la saisie.
async function plainBar() {
  const id = S.chat, c = conv(id), put = h => { const o = $('#clair'); if (S.chat === id && o && o.innerHTML !== h) o.innerHTML = h; }; if (!c || c.ek) return put('');
  let who = '', x; try { x = await E2E.state(id); if (x.ek || x.ready) return put(''); const l = people(id).filter(p => !x.devices.some(d => d.user_id === p.id)); who = l.length === 1 ? `${esc(l[0].name.split(' ')[0])} doit ouvrir la nouvelle version de Break.` : l.length ? `${l.length} personnes doivent ouvrir la nouvelle version de Break.` : ''; } catch {}
  if (!conv(id)?.ek) put(`<button class="clair" data-a="crypt">${I('info')}<span><b>Messages pas encore chiffrés de bout en bout.</b> ${who}</span></button>`);
}
function log(keep) {
  const o = $('#log'), c = conv(S.chat); if (!o || !c) return;
  const l = S.msgs.get(c.id), atEnd = o.scrollHeight - o.scrollTop - o.clientHeight < 80, top = o.scrollTop;
  if (!l) return void (o.innerHTML = `<div class="empty"><p class="mut" role="status">${S.loadFail ? '' : 'Chargement…'}</p>${S.loadFail ? '<p>Messages indisponibles.</p><button class="b sm" data-a="chat" data-v="' + c.id + '">Réessayer</button>' : ''}</div>`);
  const who = new Map(people(c.id).map(p => [p.id, p]));
  const nameOf = id => id === S.me.id ? 'Vous' : who.get(id)?.name || 'Ancien membre';
  const known = drawn.c === c.id ? drawn.s : null; drawn = { c: c.id, s: new Set(l.map(m => m.id)) };
  let day = '', prev = null;
  swap(o, (S.more.get(c.id) ? '<button class="b alt sm" style="align-self:center" data-a="older">Messages précédents</button>' : c.ek ? `<button class="day lk" data-a="crypt">${I('lock')}Messages et fichiers chiffrés de bout en bout</button>` : '') + (l.length ? '' : '<div class="day">Aucun message pour le moment</div>') + l.filter(unexp).map(m => {
    const mine = m.sender_id === S.me.id, d = dayName(m.created_at), nd = d !== day, first = nd || prev !== m.sender_id; day = d; prev = m.sender_id;
    const q = m.reply_to && (l.find(x => x.id === m.reply_to) || quotes.get(m.reply_to)), rs = Object.entries((m.reactions || []).reduce((a, r) => (a[r.emoji] = (a[r.emoji] || 0) + 1, a), {}));
    const st = !mine || m.deleted_at ? '' : m.failed ? '' : m.pending ? (m.job && !m.sent ? '' : m.queued ? `<span class="wt">${I('clock')}En attente</span>${m.file_path ? '' : `<button data-a="unsend" data-v="${m.id}">Annuler</button>`}` : 'Envoi…') : ticks(c, m.created_at);
    return (nd ? `<div class="day">${d}</div>` : '') + `<div class="m ${mine ? 'me' : ''} ${first ? 'first' : ''} ${rs.length ? 'r' : ''} ${pictured(m) ? 'pic2' : ''} ${known && !known.has(m.id) ? 'in' : ''}" data-m="${m.id}">${c.kind === 'group' && !mine && first ? `<div class="name">${esc(nameOf(m.sender_id))}</div>` : ''}
      ${m.deleted_at ? `<i class="mut">${deleted}</i>` : `${m.reply_to ? `<button class="q" data-a="jump" data-v="${m.reply_to}" aria-label="Voir le message cité"><b>${esc(q ? nameOf(q.sender_id) : '')}</b><span class="cut" style="display:block">${esc(q ? brief(q) : 'Message')}</span></button>` : ''}${m.file_path && !m.locked ? media(m) : ''}${m.body ? `<span class="tx ${jumbo(m.body) ? 'jumbo' : ''}">${bodyHTML(m, c)}</span>` : m.locked ? `<i class="mut lk">${I('lock')}Message chiffré, illisible sur cet appareil</i>` : ''}`}
      <div class="h">${m.failed ? `<button class="miss" data-a="resend" data-v="${m.id}">Non envoyé, réessayer</button>` : (m.expires_at ? `<span role="img" aria-label="Message éphémère" title="Disparaît ${esc(new Date(m.expires_at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}">${I('timer')}</span>` : '') + hm(m.created_at) + ' ' + st}${m.deleted_at || m.pending || m.failed ? '' : `<button class="act rep" data-a="reply" data-v="${m.id}" aria-label="Répondre à ce message" title="Répondre">${I('reply')}</button><button class="act" data-a="act" data-v="${m.id}" aria-label="Actions sur le message">${I('smile')}</button>`}</div>${rs.length ? `<span class="re">${rs.map(([e, n]) => esc(e) + (n > 1 ? ' ' + n : '')).join(' ')}</span>` : ''}</div>`;
  }).join(''));
  sign(l.flatMap(m => m.file_path && pictured(m) && shown(m) ? m.locked ? [] : [[shown(m), m.file_r2, m]] : m.file_wave ? [[m.file_path, m.file_r2, m]] : []));
  if (vox.id) paintVoice(); pinBar(); plainBar();
  o.scrollTop = keep && !atEnd ? top : atEnd || !keep ? o.scrollHeight : top;
}
function replyBar() { const m = S.reply; $('#rep').innerHTML = m ? `<div class="row" style="padding:8px 12px 0;background:var(--bg)"><div class="q grow" style="margin:0"><b>Réponse à ${m.sender_id === S.me.id ? 'vous-même' : esc(people(S.chat).find(p => p.id === m.sender_id)?.name || 'un ancien membre')}</b><span class="cut" style="display:block">${esc(brief(m))}</span></div>${ib('x', 'unreply', 'Annuler la réponse')}</div>` : ''; }
const grow = () => { const t = $('#txt'); if (!t) return; $('#comp').classList.toggle('has', !!t.value.trim()); t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 2, 140) + 'px'; };

async function openChat(id) {
  if (rec) stopRec(false);
  S.tab = 'chats'; S.chat = id; S.reply = null; S.loadFail = false; draw(); openRoom(id); grpExtras(id);
  try { await load(id); keepCache(); if (S.chat === id) { log(); readNow(); if (matchMedia('(hover:none)').matches && !mem.get('geste') && S.msgs.get(id).some(m => m.sender_id !== S.me.id)) { mem.set('geste', '1'); toast('Glissez un message vers la droite pour y répondre'); } } } catch { if (S.chat === id) { S.loadFail = true; log(); } if (S.msgs.has(id)) await cited(id, S.msgs.get(id)).catch(() => {}); }
}
async function deliver(m) {
  m.pending = true; m.failed = false; if (S.chat === m.conversation_id) log();
  // Le texte part chiffré dès que la discussion l'est. S'il ne peut pas l'être maintenant, il attend ici, jamais en clair.
  const make = async fresh => { if (m.body || m.fk) m.sealed = await E2E.seal(m, fresh); if (m.fk && !m.sealed) throw { code: 'cle' }; return { id: m.id, conversation_id: m.conversation_id, sender_id: m.sender_id, body: m.sealed ? null : m.body, enc: m.sealed?.enc || null, ek: m.sealed?.ek || null, reply_to: m.reply_to, ...wireOf(m) }; };
  const box = (row, wait) => { if (!m.file_path && !m.gone) DB.put('files', { id: 'msg-' + m.id, me: m.sender_id, at: m.created_at, token: bearer, key: CONFIG.key, text: m.body, wait, row: row || { id: m.id, conversation_id: m.conversation_id, sender_id: m.sender_id, reply_to: m.reply_to } }).catch(() => {}); };
  let row = null, bad = null; box(null, true); try { row = await make(); box(row, false); } catch (e) { bad = e; }
  if (m.gone) return; if (bad) { if (isNet(bad)) return hold(m); m.queued = m.pending = false; m.failed = true; dropBox(m.id); if (S.chat === m.conversation_id) log(); return toast('Message non chiffré, donc non envoyé'); }
  if (!navigator.onLine || (!m.queued && queued().length)) { hold(m); if (navigator.onLine) flush(); return; }
  let error; try { if (!(await soon(sb.auth.getSession(), 15e3)).data.session) throw { message: 'fetch' }; ({ error } = await soon(sb.from('messages').insert(row), 20e3)); if (error?.code === 'BK001' || error?.code === 'BK004') { row = await make(true); ({ error } = await soon(sb.from('messages').insert(row), 20e3)); } } catch (e) { error = e; }
  if (m.gone) return; if (error && isNet(error)) return hold(m);
  m.queued = false; dropBox(m.id);
  if (error && error.code !== '23505') { m.pending = false; m.failed = true; if (S.chat === m.conversation_id) log(); if (error.code === '42501') toast(conv(m.conversation_id)?.kind === 'direct' ? 'Cette personne ne reçoit pas vos messages' : 'Envoi refusé'); return; }
  if (m.job) dropJob(m.id);
  try { merge(m.conversation_id, await E2E.open(await run(sb.from('messages').select(MSG).eq('id', m.id)))); } catch { m.pending = false; }
  if (S.chat === m.conversation_id) log(); keepCache(); refreshOne(m.conversation_id);
}

// Au doigt : glisser un message vers la droite pour y répondre, appui long pour les autres actions.
(() => {
  let g = null; const stop = () => { if (!g) return; clearTimeout(g.t); g.el.style.transition = 'transform .15s'; g.el.style.transform = ''; g = null; };
  const start = e => { stop(); const el = e.target.closest?.('#log .m'), m = el && e.touches.length === 1 && msgOf(el.dataset.m); if (!m || m.deleted_at || m.pending || m.failed) return; const t = e.touches[0]; g = { el, id: m.id, x: t.clientX, y: t.clientY, dx: 0, t: setTimeout(() => { if (g && !g.on) { const id = g.id; g.held = true; stop(); held = Date.now(); try { navigator.vibrate?.(15); } catch {} sheets.act(id); } }, 480) }; };
  const move = e => { if (!g) return; const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y; if (!g.on) { if (Math.abs(dy) > 10 || dx < -10) return stop(); if (dx < 12) return; g.on = true; clearTimeout(g.t); g.el.style.transition = 'none'; } const was = g.dx; g.dx = Math.max(0, Math.min(76, dx)); g.el.style.transform = `translateX(${g.dx}px)`; if (was < 54 && g.dx >= 54) try { navigator.vibrate?.(10); } catch {} };
  const end = () => { if (!g) return; const { id, dx, on } = g; if (on) held = Date.now(); stop(); if (on && dx >= 54 && msgOf(id)) A.reply(id); };
  let held = 0; document.addEventListener('touchstart', start, { passive: true }); document.addEventListener('touchmove', move, { passive: true }); document.addEventListener('touchend', end); document.addEventListener('touchcancel', stop);
  // Le relâchement ne doit pas en plus ouvrir une photo ou un lien.
  document.addEventListener('click', e => { if (Date.now() - held < 400 && e.target.closest('#log .m')) { e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('contextmenu', e => { if (matchMedia('(hover:none)').matches && e.target.closest('#log .m')) e.preventDefault(); });
})();

/* ---------- Photos, vidéos, fichiers ---------- */
const MAX = 5 * 1024 ** 3, TTL = 4 * 3600, box = sb.storage.from('fichiers');
const size = n => n < 1e3 ? n + ' o' : n < 1048576 ? Math.ceil(n / 1024) + ' Ko' : n < 1073741824 ? (n / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: n < 10485760 ? 1 : 0 }) + ' Mo' : (n / 1073741824).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Go';
const isPhoto = m => /^image\//.test(m.file_type || '') && !!m.file_w, isVideo = m => /^video\//.test(m.file_type || '');
const pictured = m => !m.deleted_at && (isPhoto(m) || isVideo(m)), shown = m => !isVideo(m) ? m.file_path : m.file_w ? m.file_path + '.jpg' : null;
const brief = m => m.body || (m.locked ? 'Message chiffré' : '') || (!m.file_type ? deleted : m.file_wave ? 'Message vocal' : isVideo(m) ? 'Vidéo' : /^image\//.test(m.file_type) ? 'Photo' : m.file_name || 'Fichier');
// Adresses temporaires : le stockage est privé.
const urls = new Map(), ups = new Map();
// iPhone : une application web n'écrit pas directement dans Photos ou Fichiers. On prépare le fichier, puis le menu d'Apple l'enregistre.
let kept = null;
const viewBar = m => `<div class="vb"><span class="grow cut">${esc(S.tab === 'channels' ? chanOf(S.chan)?.name : m.sender_id === S.me.id ? 'Vous' : people(S.chat).find(p => p.id === m.sender_id)?.name || 'Ancien membre')}</span>${ib('download', 'download', 'Enregistrer', m.id)}${ib('x', 'unview', 'Fermer')}</div>`;
// Vidéo chiffrée : courte, on la déchiffre entière ; longue, le service en arrière-plan la déchiffre au fil de la lecture.
async function watch(m, whole) {
  const v = $('#view'), stop = new AbortController(), here = () => v.open && v.dataset.id === m.id && !stop.signal.aborted; v.addEventListener('close', () => { stop.abort(); DB.del('files', 'clair-' + m.id).catch(() => {}); }, { once: true });
  v.innerHTML = viewBar(m) + '<p class="txt" role="status" id="vload">Préparation de la vidéo…</p>'; if (!v.open) v.showModal();
  const play = (src, bad) => { $('#vload')?.remove(); const o = Object.assign(document.createElement('video'), { controls: true, autoplay: true, playsInline: true }); o.onerror = bad; o.src = src; v.append(o); };
  try {
    if (!whole && m.file_size > 3e7 && navigator.serviceWorker?.controller) {
      await DB.put('files', { id: 'clair-' + m.id, url: (await r2('get', { paths: [m.file_path] })).urls[m.file_path], key: m.fk, size: m.file_size, type: m.file_type }); if (here()) play('/clair/' + m.id, () => { if (here()) { v.querySelector('video')?.remove(); watch(m, true); } }); return;
    }
    const b = await clearBlob(m, false, p => { if ($('#vload') && here()) $('#vload').textContent = `Préparation de la vidéo, ${Math.round(p * 100)} %`; }, stop.signal); if (!here()) return; local(m.file_path, b); play(urls.get(m.file_path).url, () => toast('Cette vidéo ne se lit pas ici, enregistrez-la'));
  } catch (e) { if (here() && e?.name !== 'AbortError') { v.close(); toast('Vidéo indisponible, vérifiez votre réseau'); } }
}
async function keepFile(m) {
  const share = apple && !!navigator.canShare, pic = /^image\//.test(m.file_type), vid = isVideo(m), stop = new AbortController(); kept = null;
  sheet('Enregistrer', `<div class="kf" data-id="${m.id}"><p class="cut"><b>${esc(m.file_name)}</b> <span class="mut">${size(m.file_size)}</span></p><div class="track" id="kfb"><i style="width:0"></i></div><button class="b" data-a="keepfile" disabled>Préparation…</button><p class="s mut">${!share ? 'Le fichier est déchiffré sur cet appareil.' : pic || vid ? `Choisissez ensuite « Enregistrer ${pic ? 'l’image' : 'la vidéo'} » pour la retrouver dans Photos.` : 'Choisissez ensuite « Enregistrer dans Fichiers ».'}</p></div>`);
  const here = () => !!$(`#sheet .kf[data-id="${m.id}"]`) && $('#sheet').open; $('#sheet').addEventListener('close', () => stop.abort(), { once: true });
  const bar = p => { if (here()) $('#kfb i').style.width = Math.min(100, p * 100) + '%'; };
  try {
    if (m.fk) { const b = await clearBlob(m, false, bar, stop.signal); if (!here()) return; if (!share) { const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = m.file_name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 6e4); $('#sheet').close(); return toast('Enregistrement dans Téléchargements'); } return ready([b]); }
    const u = m.file_r2 ? (await r2('get', { paths: [m.file_path] })).urls[m.file_path] : (await run(box.createSignedUrl(m.file_path, 300))).signedUrl, r = await fetch(u, { signal: stop.signal }); if (!r.ok) throw { message: 'fetch' };
    const parts = [], rd = r.body.getReader(); let n = 0; for (let x; !(x = await rd.read()).done;) { parts.push(x.value); n += x.value.length; bar(n / m.file_size); }
    ready(parts);
  } catch (e) { if (e?.name !== 'AbortError' && here()) { $('#sheet').close(); toast(explain(e)); } }
  function ready(parts) {
    if (!here()) return; kept = new File(parts, m.file_name, { type: m.file_type || 'application/octet-stream' }); if (!navigator.canShare({ files: [kept] })) kept = new File(parts, m.file_name, { type: 'application/octet-stream' });
    const b = $('#sheet .kf .b'); b.disabled = false; b.textContent = 'Enregistrer sur l’iPhone';
  }
}
// Télécharge et déchiffre un fichier, ou l'aperçu d'une vidéo.
async function clearBlob(m, thumb, seen, signal) {
  const path = m.file_path + (thumb ? '.jpg' : ''), u = (await r2('get', { paths: [path] })).urls[path]; if (!u) throw { message: 'fetch' };
  const r = await fetch(u, { signal }); if (!r.ok) throw { message: 'fetch' }; return CLE.fread(m.fk, r, thumb ? m.tz : m.file_size, thumb ? 'image/jpeg' : m.file_type, thumb, seen);
}
let clearing = Promise.resolve();
async function sign(items) {
  const shut = items.filter(([p, , m]) => m?.fk && !(urls.get(p)?.exp > Date.now())); items = items.filter(([, , m]) => !m?.fk);
  // Fichiers chiffrés : quatre à la fois, puis on rafraîchit l'écran.
  if (shut.length) { shut.forEach(([p]) => urls.set(p, { exp: Infinity })); clearing = clearing.then(async () => { const q = [...shut]; await Promise.all([0, 1, 2, 3].map(async () => { for (let x; (x = q.shift());) { const [p, , m] = x; try { local(p, await clearBlob(m, p !== m.file_path)); log(true); } catch { urls.set(p, { exp: Date.now() + 2e4 }); } } })); }); if (!items.length) return clearing; }
  const now = Date.now(), need = items.filter(([p]) => !(urls.get(p)?.exp > now)); if (!need.length) return;
  need.forEach(([p]) => urls.set(p, { exp: now + 15e3 }));
  const put = (p, url) => urls.set(p, { url, exp: now + (url ? TTL - 600 : 60) * 1e3 }), a = [...new Set(need.filter(x => x[1]).map(x => x[0]))], b = [...new Set(need.filter(x => !x[1]).map(x => x[0]))];
  try { await Promise.all([a.length && r2('get', { paths: a }).then(d => a.forEach(p => put(p, d.urls[p]))), b.length && run(box.createSignedUrls(b, TTL)).then(l => l.forEach(x => put(x.path, x.signedUrl)))]); }
  catch { need.forEach(([p]) => urls.get(p)?.url || urls.delete(p)); return; }
  log(true); feed();
}
const local = (path, blob) => urls.set(path, { url: URL.createObjectURL(blob), exp: Infinity });
function media(m) {
  const up = m.job && !m.sent ? `<div class="up" id="up-${m.id}">${barHTML(m)}</div>` : '', u = urls.get(shown(m))?.url;
  if (pictured(m)) {
    const st = `aspect-ratio:${Math.min(1.8, Math.max(.75, (m.file_w || 4) / (m.file_h || 3))).toFixed(3)}`, v = isVideo(m);
    return `<button class="shot" data-a="view" data-v="${m.id}" aria-label="${v ? 'Lire la vidéo' : 'Agrandir la photo'}">${u ? `<img class="big" src="${esc(u)}" alt="" style="${st}">` : `<span class="big" style="${st}"></span>`}${v ? `<span class="play">${I('play')}</span><span class="len">${size(m.file_size)}</span>` : ''}</button>${up}`;
  }
  if (m.file_wave) return voiceHTML(m) + up;
  return `<button class="doc" data-a="download" data-v="${m.id}" ${up ? 'disabled' : ''}><span class="play">${I('file')}</span><span class="grow"><b class="cut" style="display:block">${esc(m.file_name)}</b><span class="s">${size(m.file_size)}</span></span></button>${up}`;
}
const barHTML = m => `<div class="track"><i style="width:${m.p || 0}%"></i></div><div class="row s"><span class="grow" role="status">${m.bg ? Math.floor(m.p || 0) + ' %, continue même Break fermé' : m.failed ? 'Envoi interrompu' : m.paused ? 'En pause' : Math.floor(m.p || 0) + ' %'}</span>${m.failed || m.bg ? '' : ib(m.paused ? 'play' : 'pause', 'pause', m.paused ? 'Reprendre' : 'Mettre en pause', m.id)}${ib('x', 'cancel', 'Annuler l’envoi', m.id)}</div>`;
const bar = m => { const o = document.getElementById('up-' + m.id); if (o) o.innerHTML = barHTML(m); };
// Gros fichiers : la fonction « fichiers » délivre des adresses temporaires, le navigateur envoie droit vers R2.
async function r2(action, body) {
  const { data, error } = await sb.functions.invoke('fichiers', { body: { action, ...body } }); if (!error) return data;
  const st = error.context?.status; let msg; try { msg = (await error.context.json()).message; } catch {}
  throw st >= 400 && st < 500 && msg ? { code: '22023', message: msg, status: st } : { message: st ? 'serveur' : 'fetch', status: st };
}
// Envoi par morceaux de 8 Mo : une coupure ne fait perdre que les morceaux en cours, la pause garde le reste.
function sender(m, x, on, seed = {}) {
  const path = m.file_path, fk = m.fk, total = wsize(m), type = fk ? 'application/octet-stream' : m.file_type; let turn = 0, live = new Map(), up = seed.up || null, tags = seed.tags || [], urls2 = {}, thumbed = !x.thumb || !!seed.thumbed, opened = !!seed.up;
  // Morceaux déjà chiffrés, gardés seulement quand le téléphone doit pouvoir finir l'envoi sans l'application.
  const kept = new Map(), cut = (a, b) => { if (!fk) return x.blob.slice(a, b); if (kept.has(a)) return kept.get(a); const p = CLE.fseal(fk, x.blob, a, b); if (canBg() && total > PIECE && total <= 5e8) { kept.set(a, p); p.catch(() => kept.delete(a)); } return p; }; m.cut = cut;
  const thumb = () => fk ? CLE.fseal(fk, x.thumb, 0, undefined, true) : x.thumb;
  const save = () => on.save?.({ up, tags: [...tags], thumbed });
  const sent = () => { let n = 0; tags.forEach((t, i) => { if (t && up) n += Math.min(up.part, total - i * up.part); }); live.forEach(v => { n += v; }); on.progress(Math.min(99.9, n / total * 100)); };
  const put = (url, blob, type, count = true) => new Promise((ok, no) => {
    const q = new XMLHttpRequest(); let dog; const alive = () => { clearTimeout(dog); dog = setTimeout(() => q.abort(), 60e3); };
    const end = f => () => { clearTimeout(dog); live.delete(q); f(); }; live.set(q, 0);
    q.open('PUT', url); if (type) q.setRequestHeader('Content-Type', type);
    q.upload.onprogress = e => { alive(); if (count && live.has(q)) { live.set(q, e.loaded); sent(); } };
    q.onload = end(() => q.status < 300 ? ok(q.getResponseHeader('ETag')) : no({ status: q.status })); q.onerror = q.onabort = end(() => no({ message: 'fetch' })); alive(); q.send(blob);
  });
  // Réessaie tant que l'erreur peut être passagère ; hors ligne, attend le retour du réseau.
  async function retry(me, f) {
    for (let k = 0; ; k++) try { if (me !== turn) throw { stop: true }; return await f(); } catch (e) {
      if (e.stop || me !== turn) throw { stop: true }; if (e.code || k >= 8) throw e;
      await nap(Math.min(15e3, 700 * 2 ** k)); while (!navigator.onLine && me === turn) await nap(1000);
    }
  }
  const start = () => r2('start', { path, size: total, type, thumb: thumbed ? undefined : fk ? CLE.csize(x.thumb.size) : x.thumb.size, uploadId: up?.uploadId });
  async function go(me) {
    const first = await retry(me, async () => { const d = await start(); opened = true; return d; }); if (me !== turn) { if (first.uploadId && !up) up = first; throw { stop: true }; }
    if (!up && first.uploadId) up = first; save();
    if (!thumbed) await retry(me, async () => { const b = await thumb(); await put((await start()).thumb, b, 'image/jpeg', false); thumbed = true; save(); });
    if (!up) { let url = first.url; const b = fk ? await cut(0, total) : x.blob; return retry(me, async () => { const u = url || (await start()).url; url = null; await put(u, b, type); }); }
    const n = Math.ceil(total / up.part), busy = new Set();
    let ask = null; // une seule demande d'adresses à la fois
    const url = async i => { while (!urls2[i]) { ask ||= r2('parts', { path, uploadId: up.uploadId, from: i }).then(d => d.urls.forEach((u, k) => { urls2[i + k] = u; })).finally(() => { ask = null; }); await ask; } return urls2[i]; };
    const work = async () => { for (let i = 0; i < n; i++) { if (tags[i] || busy.has(i)) continue; busy.add(i);
      const t = await retry(me, async () => { const u = await url(i); try { return await put(u, await cut(i * up.part, Math.min(total, (i + 1) * up.part))); } catch (e) { if (e.status) delete urls2[i]; throw e; } });
      if (!t) throw { code: '22023', message: 'Le stockage refuse l’envoi, prévenez l’administrateur' }; tags[i] = t; kept.delete(i * up.part); sent(); save(); } };
    await Promise.all([work(), work(), work()]);
    await retry(me, () => r2('complete', { path, uploadId: up.uploadId, etags: tags }));
  }
  const halt = () => { turn++; [...live.keys()].forEach(q => q.abort()); };
  return { stop: halt, state: () => ({ up, tags: [...tags], thumbed }), start() { halt(); const me = turn; go(me).then(() => me === turn && on.done(), e => { if (e.stop || me !== turn) return; halt(); on.fail(e); }); },
    drop() { if (opened) nap(300).then(() => r2('remove', { path, uploadId: up?.uploadId })).catch(() => {}); } };
}
// Garde l'écran allumé pendant un envoi, sinon le téléphone le suspend.
let lock = null;
async function awake() { const busy = [...ups.values()].some(m => m.pending && !m.bg) || !!call; try { if (busy && !lock && !document.hidden) { lock = await navigator.wakeLock.request('screen'); lock.onrelease = () => { lock = null; }; } else if (!busy && lock) await lock.release(); } catch {} }
document.addEventListener('visibilitychange', awake);
// Photo : réduite et réenregistrée, ce qui retire aussi le lieu de prise de vue. Vidéo : une image d'aperçu.
const toBlob = (src, w, h, max) => new Promise((ok, no) => { const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height); c.toBlob(b => b ? ok({ b, w: c.width, h: c.height }) : no(Error('image')), 'image/jpeg', .85); });
async function photo(f) {
  const u = URL.createObjectURL(f), i = new Image(); i.src = u;
  try { await i.decode(); if (f.type === 'image/gif') return { b: f, w: i.naturalWidth, h: i.naturalHeight }; return await toBlob(i, i.naturalWidth, i.naturalHeight, 2048); } finally { URL.revokeObjectURL(u); }
}
async function poster(f) {
  const u = URL.createObjectURL(f), v = document.createElement('video'); v.muted = v.playsInline = true; v.preload = 'auto';
  const wait = (ev, go) => new Promise((ok, no) => { const t = setTimeout(() => no(Error('video')), 6000); v.addEventListener(ev, () => { clearTimeout(t); ok(); }, { once: true }); v.addEventListener('error', () => { clearTimeout(t); no(Error('video')); }, { once: true }); go(); });
  try { await wait('loadeddata', () => { v.src = u; v.load(); }); await wait('seeked', () => { v.currentTime = Math.min(.2, (v.duration || 1) / 2); }); return { ...await toBlob(v, v.videoWidth, v.videoHeight, 720), vw: v.videoWidth, vh: v.videoHeight }; }
  catch { return null; } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); }
}
const input = Object.assign(document.createElement('input'), { type: 'file', multiple: true, hidden: true }); document.body.append(input);
const MAXS = { status: 200 * 1024 ** 2 }, maxOf = to => MAXS[to.k] || MAX;
const here = () => S.tab === 'chats' && S.chat ? { k: 'chat', id: S.chat } : S.tab === 'channels' && chanOf(S.chan)?.mine ? { k: 'chan', id: S.chan } : null;
const still = to => to.k === 'status' || here()?.id === to.id;
function pick(accept, raw, to = here()) { input.accept = accept; input.multiple = true; input.value = ''; input.onchange = () => choose([...input.files], raw, to); input.click(); }
let chosen = null;
async function choose(files, raw, to = here()) {
  if (!files.length || !to) return;
  if (files.length > 10) toast('Dix fichiers à la fois au maximum');
  const MAX = maxOf(to); let list = []; sheet('Préparation…', '<p class="mut" role="status">Un instant.</p>');
  for (const f of files.slice(0, 10)) {
    const type = /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(f.type) ? f.type : 'application/octet-stream', x = { name: f.name || 'fichier', type, blob: f };
    if (!raw && /^image\//.test(type) && type !== 'image/svg+xml') try { const p = await photo(f); x.blob = p.b; x.w = p.w; x.h = p.h; x.type = p.b.type; if (p.b !== f) x.name = x.name.replace(/\.[^.]*$/, '') + '.jpg'; } catch {}
    if (/^video\//.test(type)) { const p = await poster(f); if (p) { x.thumb = p.b; x.w = p.vw; x.h = p.vh; } }
    if (x.blob.size) list.push(x);
  }
  if (!still(to) || !$('#sheet').open) return;
  if (to.k === 'status') { list = list.filter(x => /^video\//.test(x.type) || (/^image\//.test(x.type) && x.w)); if (!list.length) return sheet('Fichier non pris en charge', '<p>Un statut accepte une photo ou une vidéo.</p><button class="b" data-a="close">D’accord</button>'); }
  const big = list.filter(x => x.blob.size > MAX), ok = list.filter(x => x.blob.size <= MAX);
  if (!ok.length) { return sheet('Fichier trop lourd', `<p>${big.length ? `${esc(big[0].name)} pèse ${size(big[0].blob.size)}. La limite est de ${size(MAX)}.` : 'Ce fichier est vide.'}</p><button class="b" data-a="close">D’accord</button>`); }
  chosen = { to, list: ok, big: big.length }; preview();
}
function preview() {
  const cap = $('#cap')?.value || '', n = chosen.list.length, MAX = maxOf(chosen.to), act = { chat: 'Envoyer', chan: 'Publier', status: 'Publier pour 24 heures' }[chosen.to.k];
  sheet(chosen.to.k === 'status' ? 'Nouveau statut' : n > 1 ? `${act} ${n} fichiers` : act, `<div class="thumbs">${chosen.list.map((x, i) => { const b = x.thumb || (x.w && /^image\//.test(x.type) ? x.blob : null); if (b && !x.url) x.url = URL.createObjectURL(b); return `<figure>${x.url ? `<img src="${x.url}" alt="">` : `<span>${I(/^video\//.test(x.type) ? 'video' : 'file')}</span>`}<figcaption class="cut">${esc(x.name)}<br>${size(x.blob.size)}</figcaption>${n > 1 ? ib('x', 'unpick', 'Retirer', i) : ''}</figure>`; }).join('')}</div>${chosen.big ? `<p class="miss">${chosen.big > 1 ? chosen.big + ' fichiers dépassent' : 'Un fichier dépasse'} ${size(MAX)} et ne ${chosen.big > 1 ? 'partiront' : 'partira'} pas.</p>` : ''}<form data-f="sendfiles"><label>Légende<input id="cap" maxlength="1000" value="${esc(cap)}" placeholder="Facultative"></label><button class="b">${act}</button></form>`);
}
const shortName = n => { if (n.length <= 200) return n; const e = n.match(/\.[^.]{1,8}$/)?.[0] || ''; return n.slice(0, 200 - e.length) + e; };
const wait = new Map(); // statuts et publications pas encore en ligne
const repaint = m => { if (!m.to || m.to.k === 'chat') { if (S.chat === m.conversation_id) log(true); } else if (m.to.k === 'status') { if (S.tab === 'status') list(); } else feed(); };
async function publish(m) {
  m.pending = true; m.failed = false; repaint(m);
  const st = m.to.k === 'status', row = { id: m.id, body: m.body || null, ...(m.file_path ? Object.fromEntries(FILE.slice(0, 6).map(k => [k, m[k]])) : {}), ...(st ? { user_id: S.me.id, bg: m.bg || null, font: m.font || null } : { channel_id: m.to.id }) };
  const { error } = await sb.from(st ? 'statuses' : 'posts').insert(row);
  if (error && error.code !== '23505') { m.pending = false; m.failed = true; toast(explain(error)); return repaint(m); }
  if (m.job) dropJob(m.id); wait.delete(m.id); if (st) { toast('Statut publié'); await loadSts(); } else { await loadPosts(m.to.id); loadChans(); }
}
const waiting = (k, id) => [...wait.values()].filter(m => m.to.k === k && m.to.id === id).map(m => `<div class="card"><div class="row">${urls.get(shown(m))?.url ? `<img class="mini2" src="${esc(urls.get(shown(m)).url)}" alt="">` : `<span class="ib">${I('file')}</span>`}<b class="grow cut">${esc(m.body || m.file_name || 'Publication')}</b></div>${m.job && !m.sent ? `<div class="up" id="up-${m.id}">${barHTML(m)}</div>` : m.pending ? '<p class="s mut">Publication…</p>' : ''}${m.failed ? `<div class="row"><button class="miss grow" data-a="resend" data-v="${m.id}">Non publié, réessayer</button>${m.sent || !m.job ? ib('x', 'cancel', 'Abandonner', m.id) : ''}</div>` : ''}</div>`).join('');
function upload(m) {
  if (m.bg) return; m.pending = true; m.failed = m.paused = false; ups.set(m.id, m); repaint(m); m.job.start(); awake();
}
/* Envois qui survivent à la fermeture de Break. Le fichier et l'avancement sont gardés sur l'appareil. */
const DB = {
  db: null, open() { return this.db ||= new Promise((ok, no) => { const q = indexedDB.open('break', 1); q.onupgradeneeded = () => { q.result.createObjectStore('jobs', { keyPath: 'id' }); q.result.createObjectStore('files', { keyPath: 'id' }); }; q.onsuccess = () => ok(q.result); q.onerror = () => { this.db = null; no(q.error); }; }); },
  async do(store, mode, f) { const d = await this.open(); return new Promise((ok, no) => { const t = d.transaction(store, mode), q = f(t.objectStore(store)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); },
  put(s, v) { return this.do(s, 'readwrite', o => o.put(v)); }, get(s, k) { return this.do(s, 'readonly', o => o.get(k)); }, all(s) { return this.do(s, 'readonly', o => o.getAll()); }, del(s, k) { return this.do(s, 'readwrite', o => o.delete(k)); }, clear(s) { return this.do(s, 'readwrite', o => o.clear()); },
};
const PIECE = 8 * 1024 * 1024;
const jobOf = m => ({ id: m.id, me: S.me?.id, to: m.to, at: m.created_at, text: m.body || null, row: { id: m.id, body: m.sealed ? null : m.body || null, enc: m.sealed?.enc || null, ek: m.sealed?.ek || null, reply_to: m.reply_to || null, ...(m.to.k === 'chat' ? wireOf(m) : Object.fromEntries(FILE.map(k => [k, m[k]]))) }, meta: { ...Object.fromEntries(FILE.map(k => [k, m[k]])), fk: m.fk || null }, st: m.st || {}, ticket: m.plan?.ticket || null, bg: !!m.bg });
const keepJob = (m, st) => { m.st = st; if (st.up && canBg() && !m.plan && wsize(m) > PIECE) plan(m); DB.get('jobs', m.id).then(j => j && DB.put('jobs', jobOf(m))).catch(() => {}); };
const dropJob = id => { DB.del('jobs', id).catch(() => {}); DB.del('files', id).catch(() => {}); };
// Android (Chrome) sait terminer un envoi sans l'application : on lui passe les morceaux restants quand on quitte Break.
const canBg = () => 'BackgroundFetchManager' in window && !!navigator.serviceWorker?.controller && matchMedia('(hover:none)').matches;
const plan = m => { m.plan = {}; r2('plan', { path: m.file_path, uploadId: m.st.up.uploadId }).then(d => { m.plan = d; keepJob(m, m.st); }).catch(() => { m.plan = null; }); };
async function handOff(m) {
  const st = m.job.state(), total = wsize(m); if (m.fk && total > 5e8) return false; if (m.bg || !m.pending || !st.up || !st.thumbed || !m.plan?.urls) return false; const n = Math.ceil(total / PIECE), left = []; for (let i = 0; i < n; i++) if (!st.tags[i]) left.push(i); if (!left.length) return false;
  if ((m.body || m.fk) && m.to.k === 'chat' && !m.sealed) { try { m.sealed = await E2E.seal(m); if (m.fk && !m.sealed) return false; } catch { return false; } if (!m.pending || m.bg) return false; }
  m.job.stop(); m.bg = true; m.st = st;
  try {
    await DB.put('jobs', jobOf(m)); const reg = await navigator.serviceWorker.ready, bits = await Promise.all(left.map(i => m.cut(i * PIECE, Math.min(total, (i + 1) * PIECE))));
    const f = await reg.backgroundFetch.fetch('envoi-' + m.id, left.map((i, k) => new Request(m.plan.urls[i].replace(/^https:\/\/[^/]+\/[^/]+\//, '/envoi/'), { method: 'PUT', body: bits[k] })), { title: isVideo(m) ? 'Envoi d’une vidéo' : /^image/.test(m.file_type) ? 'Envoi d’une photo' : 'Envoi d’un fichier', icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }], uploadTotal: left.reduce((t, i) => t + Math.min(PIECE, total - i * PIECE), 0) });
    follow(m, f); repaint(m); return true;
  } catch { m.bg = false; if (ups.has(m.id)) upload(m); return false; }
}
function follow(m, f) { const all = wsize(m), base = all - f.uploadTotal; f.onprogress = () => { m.p = Math.min(99.9, (base + f.uploaded) / all * 100); bar(m); }; m.fetch = f; m.p = Math.max(m.p || 0, (base + f.uploaded) / all * 100); }
// Le service en arrière-plan prévient quand il a terminé, ou qu'il faut reprendre ici.
async function bgDone(id, ok) {
  const m = ups.get(id) || wait.get(id); if (!m) { if (ok) { catchUp(); } return; } m.bg = false; m.fetch = null; if (!ok) { const j = await DB.get('jobs', id).catch(() => null); if (j?.st) m.job = m.remake(j.st); return document.hidden ? void (m.failed = true) : upload(m); }
  ups.delete(id); m.sent = true; awake(); if (wait.delete(id)) { m.to.k === 'status' ? await loadSts() : await loadPosts(m.to.id); return repaint(m); }
  m.pending = false; try { merge(m.conversation_id, await E2E.open(await run(sb.from('messages').select(MSG).eq('id', id)))); } catch {} repaint(m); soonRefresh();
}
// À l'ouverture : reprend les envois restés en plan, sans rien demander.
async function restoreJobs() {
  let l; try { l = await DB.all('jobs'); } catch { return; } const reg = canBg() ? await navigator.serviceWorker.ready : null;
  for (const j of l) {
    if (j.me !== S.me?.id || ups.has(j.id) || wait.has(j.id)) continue; if (Date.now() - new Date(j.at) > 6 * 864e5) { dropJob(j.id); continue; } const f = await DB.get('files', j.id).catch(() => null); if (!f?.blob) { dropJob(j.id); continue; }
    if (j.to.k === 'chat' && !conv(j.to.id)) { dropJob(j.id); continue; } const w = { ...j.row, ...j.meta }, m = prepare({ name: w.file_name, type: w.file_type, fk: w.fk, blob: f.blob, thumb: f.thumb, w: w.file_w, h: w.file_h, ms: w.file_ms, wave: w.file_wave }, j.text ?? w.body, w.reply_to, j, j.st || {}); m.st = j.st; if (j.st?.up) m.p = Math.min(99, j.st.tags.filter(Boolean).length * PIECE / w.file_size * 100);
    const b = j.bg && await reg?.backgroundFetch.get('envoi-' + j.id).catch(() => null); if (b && !b.result) { m.bg = m.pending = true; ups.set(m.id, m); follow(m, b); repaint(m); } else upload(m);
  }
}
document.addEventListener('visibilitychange', async () => {
  const l = [...ups.values()]; if (document.hidden) {
    if (canBg()) l.forEach(handOff); else if (apple && installed() && pushed() && l.some(m => m.pending)) navigator.serviceWorker.ready.then(g => document.hidden && g.showNotification('Envoi en pause', { body: 'Rouvrez Break pour le terminer.', tag: 'envoi', icon: '/icons/icon-192.png', data: { url: '/' } })).catch(() => {});
  } else { unnote('envoi'); l.forEach(m => { if (m.failed && !m.sent && !m.bg) upload(m); }); }
});
navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.envoi) bgDone(e.data.envoi, e.data.ok); });
function prepare(x, body, reply, old, seed) {
  const id = old?.id || crypto.randomUUID(), ext = x.fk ? 'bin' : x.name.match(/\.([a-z0-9]{1,8})$/i)?.[1].toLowerCase(), to = old?.to || chosen.to, path = old?.row.file_path || `${to.id}/${S.me.id}/${id}${ext ? '.' + ext : ''}`;
  const m = { id, to, conversation_id: to.k === 'chat' ? to.id : undefined, sender_id: S.me.id, body, reply_to: reply, created_at: old?.at || new Date().toISOString(), reactions: [], file_path: path, file_name: shortName(x.name), file_type: x.type, file_size: x.blob.size, file_w: x.w || null, file_h: x.h || null, file_r2: true, file_ms: x.ms || null, file_wave: x.wave || null, fk: x.fk || undefined, tz: x.thumb?.size || 0, p: 0 };
  local(path, x.blob); if (x.thumb) local(path + '.jpg', x.thumb);
  m.blob = x.blob; const events = {
    progress: p => { m.p = p; bar(m); },
    fail: e => { if (!ups.has(id)) return; m.pending = false; m.failed = true; if (e.code) toast(e.message); repaint(m); awake(); },
    done: () => { if (!ups.delete(id)) return; m.sent = true; awake(); to.k === 'chat' ? deliver(m) : publish(m); }, save: st => keepJob(m, st) }; m.remake = st => sender(m, x, events, st); m.job = m.remake(seed);
  if (!seed) DB.put('files', { id, blob: x.blob, thumb: x.thumb || null }).then(() => { return ups.has(id) || wait.has(id) || m.pending ? DB.put('jobs', jobOf(m)) : DB.del('files', id); }).catch(() => {});
  if (to.k !== 'chat') { wait.set(id, m); return m; }
  if (!S.msgs.has(m.conversation_id)) S.msgs.set(m.conversation_id, []);
  merge(m.conversation_id, [m]); return m;
}
addEventListener('beforeunload', e => { if ([...ups.values()].some(m => m.pending && !m.bg)) e.preventDefault(); });
addEventListener('paste', e => { const f = [...e.clipboardData?.files || []]; if (f.length && here() && !document.querySelector('dialog[open]')) { e.preventDefault(); choose(f, false); } });
addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
addEventListener('drop', e => { const f = [...e.dataTransfer?.files || []]; if (f.length) { e.preventDefault(); if (here() && !document.querySelector('dialog[open]')) choose(f, false); } });
$('#sheet').addEventListener('close', () => { kept = null; });
$('#view').addEventListener('close', e => { e.target.innerHTML = ''; });

/* ---------- Statuts ---------- */
const ago = d => { const m = Math.max(0, Math.floor((Date.now() - new Date(d)) / 6e4)); return m < 1 ? 'À l’instant' : m < 60 ? `Il y a ${m} min` : m < 1440 ? `Il y a ${Math.floor(m / 60)} h` : dayName(d) + ' à ' + hm(d); };
async function loadSts() {
  const who = S.me?.id; if (!who) return;
  try { const l = await run(sb.rpc('status_feed')); if (S.me?.id !== who) return; S.sts = l.map(x => ({ ...x, file_r2: true })); S.stsFail = false; } catch { S.stsFail = !S.sts; }
  rail(); if (!story) { if (S.tab === 'status') list(); }
}
const fresh24 = () => (S.sts || []).filter(x => new Date(x.expires_at) > Date.now());
const mySts = () => fresh24().filter(x => x.user_id === S.me.id);
// Un groupe par personne, les plus récents d'abord.
const groups = () => { const m = new Map(); fresh24().forEach(x => { if (x.user_id === S.me.id) return; if (!m.has(x.user_id)) m.set(x.user_id, { id: x.user_id, name: x.name, avatar_url: x.avatar_url, items: [] }); m.get(x.user_id).items.push(x); }); return [...m.values()].sort((a, b) => new Date(b.items.at(-1).created_at) - new Date(a.items.at(-1).created_at)); };
function stsHTML() {
  const mine = mySts(), g = groups(), views = mine.reduce((n, x) => n + Number(x.views || 0), 0);
  const row = (p, seen) => `<button class="it" data-a="story" data-v="${p.id}"><span class="ring ${seen ? 'seen' : ''}">${av(p.name, p.avatar_url, p.id)}</span><span class="grow"><b class="cut" style="display:block">${esc(p.name)}</b><span class="sub">${ago(p.items.at(-1).created_at)}</span></span></button>`;
  const part = (t, l, s) => l.length ? `<h3 class="sec">${t}</h3>` + l.map(p => row(p, s)).join('') : '';
  return `<button class="it" data-a="${mine.length ? 'story' : 'newstory'}" data-v="${S.me.id}"><span class="ring ${mine.length ? '' : 'seen'}">${av(S.me.name, S.me.avatar_url, S.me.id)}${mine.length ? '' : `<i>${I('plus')}</i>`}</span><span class="grow"><b>Mon statut</b><span class="sub">${mine.length ? `${mine.length} en ligne, ${views ? views + (views > 1 ? ' vues' : ' vue') : 'pas encore vu'}` : 'Il disparaît après 24 heures'}</span></span></button>
    ${waiting('status', S.me.id)}${part('Récents', g.filter(p => p.items.some(x => !x.seen)), 0)}${part('Déjà vus', g.filter(p => p.items.every(x => x.seen)), 1)}
    ${S.stsFail ? '<div class="empty"><p>Statuts indisponibles.</p><button class="b sm" data-a="tab" data-v="status">Réessayer</button></div>' : !S.sts ? '<p class="mut" role="status" style="padding:12px 20px">Chargement…</p>' : g.length ? '' : '<div class="empty"><span class="big-i">' + I('circle-dashed') + '</span><h3>Partagez votre moment</h3><p class="mut">Les statuts des personnes qui vous écrivent s’afficheront ici pendant 24 heures.</p><button class="b sm" data-a="newstory">Ajouter un statut</button></div>'}`;
}
let story = null, color = '#2B2FC2', police = 'unbounded'; // story : { who, n, order }
const storyItems = () => story.who === S.me.id ? mySts() : groups().find(g => g.id === story.who)?.items || [];
function openStory(who) {
  const mine = who === S.me.id, it = mine ? mySts() : groups().find(g => g.id === who)?.items; if (!it?.length) return toast('Ce statut n’est plus disponible');
  const g = groups(), un = g.filter(p => p.items.some(x => !x.seen)), order = mine ? [who] : [...un, ...g.filter(p => !un.includes(p))].map(p => p.id);
  story = { who, n: mine ? 0 : Math.max(0, it.findIndex(x => !x.seen)), order }; if (!$('#story').open) $('#story').showModal(); drawStory();
}
async function drawStory() {
  const L = storyItems(), x = L[story.n]; if (!x) return $('#story').close();
  const me = story, n = story.n, mine = x.user_id === S.me.id, v = isVideo(x), p = mine ? S.me : x, views = Number(x.views || 0);
  $('#story').innerHTML = `<div class="stage" style="background:${/^#[0-9A-F]{6}$/.test(x.bg) ? x.bg : '#22091F'}">${x.file_path ? '<div class="txt s" role="status">Chargement…</div>' : `<div class="txt"><span style="${face(x.font)}">${esc(x.body)}</span></div>`}
    <div class="nav"><button data-a="sprev" aria-label="Précédent"></button><button data-a="snext" aria-label="Suivant"></button></div>
    <div class="ov"><div class="bars">${L.map((_, j) => `<span class="${j < n ? 'done' : j === n ? 'now' : ''}"><i></i></span>`).join('')}</div><div class="row">${av(p.name, p.avatar_url, p.id === x.id ? x.user_id : p.id)}<span class="grow"><b class="cut" style="display:block">${mine ? 'Mon statut' : esc(x.name)}</b><span class="s">${ago(x.created_at)}</span></span>${v ? ib('mic-off', 'ssound', 'Couper ou remettre le son') : ''}${ib('ellipsis-vertical', 'storymenu', 'Options du statut', x.id)}${ib('x', 'sclose', 'Fermer')}</div></div>
    <div class="ft">${x.file_path && x.body ? `<span>${esc(x.body)}</span>` : ''}${mine ? `<span class="row" style="justify-content:center"><button class="pill" data-a="viewers" data-v="${x.id}">${I('eye')} ${views ? views + (views > 1 ? ' vues' : ' vue') : 'Pas encore vu'}</button></span>` : `<form data-f="sreply"><input id="sr" maxlength="2000" placeholder="Répondre" aria-label="Répondre" autocomplete="off"><button class="ib" aria-label="Envoyer">${I('send')}</button></form>`}</div></div>`;
  const i = $('#story .now i'), ok = () => story === me && me.n === n && i.isConnected; i.style.animationPlayState = 'paused'; i.onanimationend = () => stepStory(1);
  const go = () => { if (ok()) { i.style.animationPlayState = ''; if (!mine && !x.seen) { x.seen = true; sb.from('status_views').insert({ status_id: x.id, user_id: S.me.id }).then(() => {}); } } };
  if (!x.file_path) return go();
  await sign([[x.file_path, true]]); if (!ok()) return; const u = urls.get(x.file_path)?.url, t = $('#story .txt'), bad = () => { if (ok()) t.textContent = v ? 'Cette vidéo ne se lit pas ici' : 'Photo indisponible'; go(); };
  if (!u) return bad();
  const el = document.createElement(v ? 'video' : 'img'); el.className = 'media'; el.onerror = () => { el.remove(); bad(); };
  if (v) { el.playsInline = true; el.src = u; el.onplaying = () => { t.textContent = ''; i.style.animation = 'none'; go(); }; el.ontimeupdate = () => { if (el.duration) i.style.width = el.currentTime / el.duration * 100 + '%'; }; el.onended = () => ok() && stepStory(1); t.after(el); el.play().catch(() => { el.muted = true; el.play().catch(() => {}); }); }
  else { el.alt = x.body || 'Photo'; el.onload = () => { t.textContent = ''; go(); }; el.src = u; t.after(el); }
}
function stepStory(d) {
  if (!story) return; const L = storyItems(); story.n += d; const k = story.order.indexOf(story.who);
  if (story.n >= L.length) { if (k >= story.order.length - 1) return $('#story').close(); story.who = story.order[k + 1]; story.n = 0; }
  else if (story.n < 0) { if (k > 0) story.who = story.order[k - 1]; story.n = 0; }
  drawStory();
}
// Au doigt, comme dans WhatsApp : glisser à gauche ou à droite change de personne, vers le bas ferme, vers le haut répond ; appuyer met en pause.
function swapStory(d) {
  if (!story) return; const st = $('#story .stage'), k = story.order.indexOf(story.who) + d; if (k >= story.order.length) return $('#story').close(); if (k < 0) return home(st);
  const w = innerWidth, me = story; st.style.transition = 'transform .2s ease-in'; st.style.transform = `translateX(${-d * w}px)`;
  setTimeout(() => { if (story !== me) return; story.who = story.order[k]; const it = storyItems(); story.n = Math.max(0, it.findIndex(x => !x.seen)); drawStory(); const n = $('#story .stage'); if (!n) return; n.style.transform = `translateX(${d * w}px)`; n.offsetWidth; home(n); }, 190);
}
const home = el => { el.style.transition = 'transform .26s cubic-bezier(.2,.8,.2,1),opacity .2s'; el.style.transform = ''; el.style.opacity = ''; };
{
  let g = null, mute = 0; const o = $('#story');
  o.addEventListener('touchstart', e => { if (!story || e.touches.length > 1 || e.target.closest('.ov .ib,.ft')) { g = null; return; } const t = e.touches[0]; g = { x: t.clientX, y: t.clientY, at: Date.now(), t: setTimeout(() => { if (g && !g.ax) { g.held = true; holdStory(true); $('#story .stage')?.classList.add('held'); } }, 220) }; }, { passive: true });
  o.addEventListener('touchmove', e => {
    if (!g) return; const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y; if (!g.ax) { if (Math.hypot(dx, dy) < 9) return; g.ax = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; clearTimeout(g.t); holdStory(true); }
    const st = $('#story .stage'); if (!st) return; g.dx = dx; g.dy = dy; st.style.transition = 'none';
    if (g.ax === 'x') { const k = story.order.indexOf(story.who); st.style.transform = `translateX(${dx > 0 && k === 0 ? dx / 4 : dx}px)`; } else if (dy > 0) { st.style.transform = `translateY(${dy}px) scale(${1 - Math.min(.16, dy / 2200)})`; st.style.opacity = 1 - Math.min(.5, dy / 700); }
  }, { passive: true });
  const end = () => {
    if (!g) return; const { ax, dx = 0, dy = 0, held, at } = g, fast = Date.now() - at < 260; clearTimeout(g.t); g = null; const st = $('#story .stage'); st?.classList.remove('held'); if (!ax && !held) return; mute = Date.now(); if (!st) return;
    if (ax === 'x' && Math.abs(dx) > (fast ? 40 : innerWidth / 4)) return swapStory(dx < 0 ? 1 : -1);
    if (ax === 'y' && dy > (fast ? 60 : 130)) { st.style.transition = 'transform .18s ease-in,opacity .18s'; st.style.transform = `translateY(${innerHeight}px)`; return void setTimeout(() => o.close(), 170); }
    home(st); if (ax === 'y' && dy < -60) { const f = $('#sr'), v = $('#story [data-a=viewers]'); if (f) return f.focus(); if (v) return v.click(); } holdStory(false);
  };
  o.addEventListener('touchend', end); o.addEventListener('touchcancel', end);
  o.addEventListener('click', e => { if (Date.now() - mute < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
}
const holdStory = on => { const i = $('#story .now i'), v = $('#story video'); if (i) i.style.animationPlayState = on ? 'paused' : ''; if (v) on ? v.pause() : v.play().catch(() => {}); };
$('#story').addEventListener('close', () => { $('#story').innerHTML = ''; story = null; if (S.me && !$('#app').hidden) { rail(); if (S.tab === 'status') list(); loadSts(); } });
$('#story').addEventListener('focusin', e => { if (e.target.id === 'sr') holdStory(true); });
$('#story').addEventListener('focusout', e => { if (e.target.id === 'sr' && !e.target.value) holdStory(false); });
$('#sheet').addEventListener('close', () => { if (story) holdStory(false); });

/* ---------- Canaux ---------- */
const nf = n => Number(n).toLocaleString('fr-FR'), subs = c => nf(c.followers) + (c.followers > 1 ? ' abonnés' : ' abonné');
const chanOf = id => (S.chans || []).find(c => c.id === id);
let chanTurn = 0, chanJob = null;
const loadChans = () => (chanJob = fetchChans());
async function fetchChans() {
  const who = S.me?.id, me = ++chanTurn; if (!who) return;
  try { const l = await run(sb.rpc('channel_list', { p_query: S.cq, p_id: S.chan })); if (S.me?.id !== who) return; if (me !== chanTurn) return chanJob; const had = S.chan && chanOf(S.chan); S.chans = l; S.chansFail = false; if (had && !chanOf(S.chan)) { S.chan = null; toast('Ce canal n’existe plus'); if (S.tab === 'channels') pane(); } }
  catch { S.chansFail = !S.chans; }
  rail(); if (S.tab === 'channels') { crows(); chanHead(); }
}
function crows() {
  const o = $('#crows'); if (!o) return;
  if (!S.chans) return void (o.innerHTML = S.chansFail ? '<div class="empty"><p>Canaux indisponibles.</p><button class="b sm" data-a="tab" data-v="channels">Réessayer</button></div>' : '<p class="mut" role="status" style="padding:12px 20px">Chargement…</p>');
  const q = S.cq.trim().toLowerCase(), l = S.chans.filter(c => c.name.toLowerCase().includes(q)), part = (t, x) => x.length ? `<h3 class="sec">${t}</h3>` + x.map(c => `<div class="it" ${S.chan === c.id ? 'aria-current="true"' : ''}><button class="row grow" data-a="chan" data-v="${c.id}">${av(c.name, c.avatar_url, c.id)}<span class="grow"><b class="cut" style="display:block">${esc(c.name)} ${ofc(c)}</b><span class="sub"><span class="cut">${c.mine || !c.following || !(c.last_body || c.last_file_type) ? subs(c) : esc(brief({ body: c.last_body, file_type: c.last_file_type, file_name: c.last_file_name }))}</span></span></span>${c.unread > 0 ? `<span class="n">${c.unread > 99 ? '99+' : c.unread}</span>` : ''}</button>${c.mine || c.following ? '' : `<button class="follow" data-a="follow" data-v="${c.id}" aria-label="Suivre ${esc(c.name)}">Suivre</button>`}</div>`).join('') : '';
  o.innerHTML = part('Mes canaux', l.filter(c => c.mine)) + part('Suivis', l.filter(c => c.following)) + part('À découvrir', l.filter(c => !c.mine && !c.following)) || `<div class="empty">${q ? '<p class="mut">Aucun canal ne porte ce nom.</p>' : '<img src="/img/canal.webp" alt=""><h3>Créez le premier canal</h3><p class="mut">Vous publiez, vos abonnés lisent et réagissent.</p><button class="b sm" data-a="newchan">Créer un canal</button>'}</div>`;
}
function chanPane(c) {
  $('#pane').innerHTML = `<header class="bar">${ib('arrow-left', 'back', 'Retour').replace('"ib"', '"ib back"')}<div class="who" id="ch"></div><span id="cf"></span>${ib('ellipsis-vertical', 'chaninfo', 'Options du canal')}${ib('x', 'back', 'Fermer le canal').replace('"ib"', '"ib shut"')}</header><div class="feed" id="feed" tabindex="0" aria-label="Publications"></div>${c.mine ? COMP(['post', 'Écrire à vos abonnés']) : ''}`;
  chanHead(); feed();
}
function chanHead() {
  const c = chanOf(S.chan), o = $('#ch'); if (!c || !o) return;
  o.innerHTML = `${av(c.name, c.avatar_url, c.id)}<span><b class="cut" style="display:block">${esc(c.name)} ${ofc(c)}</b><span class="s mut">${subs(c)}</span></span>`;
  $('#cf').innerHTML = c.mine ? '' : `<button class="follow ${c.following ? 'on' : ''}" data-a="follow" data-v="${c.id}" aria-pressed="${c.following}">${c.following ? 'Suivi' : 'Suivre'}</button>`;
}
function feed() {
  const o = $('#feed'), c = chanOf(S.chan); if (!o || !c) return; const l = S.posts.get(c.id), top = o.scrollTop;
  swap(o, `<div class="in">${c.description ? `<p class="desc">${linkify(c.description)}</p>` : '<span></span>'}${waiting('chan', c.id)}
    ${!l ? (S.loadFail ? `<div class="empty"><p>Publications indisponibles.</p><button class="b sm" data-a="chan" data-v="${c.id}">Réessayer</button></div>` : '<p class="mut" role="status">Chargement…</p>') : l.length ? '' : `<p class="mut">${c.mine ? 'Écrivez votre première publication ci-dessous.' : 'Rien de publié pour le moment.'}</p>`}
    ${(l || []).map(p => `<article class="card">${p.title ? artTop(p) : (p.file_path ? media(p) : '') + (p.body ? `<p class="tx">${linkify(p.body)}</p>` : '')}<div class="row"><button class="like" data-a="like" data-v="${p.id}" aria-pressed="${p.liked}" aria-label="J’aime">${I('heart')}${nf(p.likes)}</button><span class="grow s mut">${ago(p.created_at)}</span>${c.mine ? ib('trash-2', 'delpost', 'Supprimer la publication', p.id) : ib('flag', 'signaler', 'Signaler', 'post|' + p.id)}</div></article>`).join('')}
    ${S.postsMore.has(c.id) ? '<button class="b alt sm" data-a="moreposts" style="justify-self:center">Publications précédentes</button>' : ''}</div>`);
  sign((l || []).flatMap(m => m.file_path && pictured(m) && shown(m) ? [[shown(m), true]] : [])); o.scrollTop = top;
}
async function loadPosts(id, older) {
  const have = S.posts.get(id) || [];
  try {
    const l = (await run(sb.rpc('channel_posts', { p_channel: id, p_before: older && have.length ? have.at(-1).created_at : null }))).map(p => ({ ...p, file_r2: true, likes: Number(p.likes) }));
    S.posts.set(id, older ? [...have, ...l] : l); l.length === 20 ? S.postsMore.add(id) : S.postsMore.delete(id); S.loadFail = false;
  } catch { S.loadFail = !S.posts.has(id); }
  if (S.chan !== id) return; feed();
  const c = chanOf(id); if (c?.unread > 0 && !document.hidden && !S.loadFail) { c.unread = 0; rail(); crows(); run(sb.rpc('read_channel', { p_channel: id })).catch(() => {}); }
}

/* ---------- Photo de profil ---------- */
// Ce dont on change la photo : moi, le groupe ouvert ou le canal ouvert.
let aim = null; const aims = {
  me: () => ({ dir: S.me.id, old: S.me.avatar_url, again: profileAgain, set: async url => { S.me = await run(sb.from('profiles').update({ avatar_url: url }).eq('id', S.me.id).select().single()); } }),
  group: () => { const c = conv(S.chat); return { dir: c.id, old: c.avatar_url, again: () => sheets.editgroup(true), set: async url => { await run(sb.from('conversations').update({ avatar_url: url }).eq('id', c.id).select('id').single()); await refresh(); } }; },
  chan: () => { const c = chanOf(S.chan); return { dir: c.id, old: c.avatar_url, again: () => sheets.editchan(true), set: async url => { await run(sb.from('channels').update({ avatar_url: url }).eq('id', c.id).select('id').single()); await loadChans(); } }; },
};
const bigAv = (name, url, id) => /^https:/.test(url || '') ? `<button data-a="bigpic" data-v="${esc(url)}" aria-label="Agrandir la photo">${av(name, url, id, 'av xxl')}</button>` : av(name, url, id, 'av xxl');
const BOX = 260; let crop = null; // { img, s, x, y } : échelle de base et décalage du centre
const profileAgain = () => { rail(); if (!$('#auth').hidden) { $('#sheet').close(); return auth(); } if (S.tab === 'settings') list(); sheet('Modifier mon profil', profileForm('Enregistrer')); };
async function cropPhoto(f) {
  const img = new Image(); img.src = URL.createObjectURL(f);
  try { await img.decode(); if (!img.naturalWidth) throw 0; } catch { URL.revokeObjectURL(img.src); return toast('Cette image ne peut pas être ouverte'); }
  crop = { img, s: BOX / Math.min(img.naturalWidth, img.naturalHeight), x: 0, y: 0 }; img.alt = ''; img.draggable = false;
  sheet('Cadrer la photo', `<div class="crop" id="crop" tabindex="0" role="group" aria-label="Déplacez la photo avec le doigt, la souris ou les flèches"></div><label>Agrandir<input type="range" id="zoom" min="1" max="4" step="0.01" value="1"></label><button class="b" data-a="savephoto">Utiliser cette photo</button><button class="b alt" data-a="cropback">Annuler</button>`);
  const o = $('#crop'), pts = new Map(); o.append(img); placeCrop();
  o.onpointerdown = e => { o.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); };
  o.onpointermove = e => { const p = pts.get(e.pointerId); if (!p) return; const far = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }, d = pts.size === 2 && far(); pts.set(e.pointerId, [e.clientX, e.clientY]); if (d) $('#zoom').value = $('#zoom').value * far() / d; else if (pts.size === 1) { crop.x += e.clientX - p[0]; crop.y += e.clientY - p[1]; } placeCrop(); };
  o.onpointerup = o.onpointercancel = e => pts.delete(e.pointerId); o.onwheel = e => { e.preventDefault(); $('#zoom').value -= e.deltaY / 500; placeCrop(); };
  o.onkeydown = e => { const m = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key]; if (m) { e.preventDefault(); crop.x += m[0]; crop.y += m[1]; placeCrop(); } }; $('#zoom').oninput = placeCrop;
}
// La photo couvre toujours tout le cadre.
function placeCrop() {
  const c = crop, z = c.s * $('#zoom').value, w = c.img.naturalWidth * z, h = c.img.naturalHeight * z, lim = (v, m) => Math.max(-m, Math.min(m, v)); c.x = lim(c.x, (w - BOX) / 2); c.y = lim(c.y, (h - BOX) / 2);
  Object.assign(c.img.style, { width: w + 'px', height: h + 'px', left: (BOX - w) / 2 + c.x + 'px', top: (BOX - h) / 2 + c.y + 'px' }); c.z = z; c.sx = ((w - BOX) / 2 - c.x) / z; c.sy = ((h - BOX) / 2 - c.y) / z;
}
async function savePhoto() {
  const c = document.createElement('canvas'), k = crop; c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512); g.drawImage(k.img, k.sx, k.sy, BOX / k.z, BOX / k.z, 0, 0, 512, 512);
  const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .88)), path = `${aim.dir}/${crypto.randomUUID()}.jpg`, a = sb.storage.from('avatars');
  await run(a.upload(path, b, { contentType: 'image/jpeg', cacheControl: '31536000' })); await setPhoto(a.getPublicUrl(path).data.publicUrl); toast('Photo enregistrée');
}
async function setPhoto(url) {
  const t = aim, old = t.old?.split('/avatars/')[1]; await t.set(url);
  if (old?.startsWith(t.dir)) sb.storage.from('avatars').remove([old]).then(() => {}); crop = null; t.again();
}

/* ---------- Notifications ---------- */
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const canPush = () => 'Notification' in window && 'PushManager' in window && !!navigator.serviceWorker;
const pushed = () => canPush() && Notification.permission === 'granted' && mem.get('notif') === 'oui';
const unnote = tag => navigator.serviceWorker?.ready?.then(r => r.getNotifications({ tag })).then(l => l.forEach(n => n.close())).catch(() => {});
// Break est ouvert : les notifications d'appels finis n'ont plus d'utilité.
const unnoteCalls = () => navigator.serviceWorker?.ready?.then(r => r.getNotifications()).then(l => l.forEach(n => { if (/^a:/.test(n.tag) && S.calls?.some(c => 'a:' + c.id === n.tag && c.ended_at)) n.close(); })).catch(() => {});
async function subscribePush() {
  const { data, error } = await sb.functions.invoke('notifier', { body: { action: 'key' } }); if (error) throw { message: 'fetch' };
  const key = Uint8Array.from(atob(data.key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription(); const old = sub?.options?.applicationServerKey;
  if (old && String(new Uint8Array(old)) !== String(key)) { await sub.unsubscribe(); sub = null; }
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const j = sub.toJSON(); await run(sb.rpc('save_push', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_text: mem.get('notif-texte') === 'oui', p_device: (await E2E.init().catch(() => null))?.dev || null }));
}
async function pushOn() {
  if (!canPush()) return apple && !installed() ? sheet('Installez d’abord Break', '<p>Sur iPhone, les notifications marchent seulement quand Break est sur l’écran d’accueil.</p><p>Dans <b>Safari</b>, touchez Partager puis <b>Sur l’écran d’accueil</b>. Ouvrez ensuite Break avec sa nouvelle icône et revenez ici.</p><button class="b" data-a="close">D’accord</button>') : toast('Ce navigateur ne propose pas les notifications');
  // La demande doit suivre directement le toucher, sinon l'iPhone la refuse.
  if (await Notification.requestPermission() !== 'granted') { nudge(); return sheet('Notifications bloquées', '<p>Autorisez Break dans les réglages de notifications du téléphone ou du navigateur, puis réessayez.</p><button class="b" data-a="close">D’accord</button>'); }
  await subscribePush(); mem.set('notif', 'oui'); toast('Notifications activées'); if (S.tab === 'settings') list(); nudge();
}
// À chaque ouverture : l'adresse de l'appareil peut changer, ou le compte.
const syncPush = () => { if (pushed()) subscribePush().catch(() => {}); };
async function forgetPush() { navigator.serviceWorker?.ready?.then(r => r.getNotifications()).then(l => l.forEach(n => n.close())).catch(() => {}); try { const s = canPush() && await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(); if (s) { await run(sb.rpc('drop_push', { p_endpoint: s.endpoint })); await s.unsubscribe(); } } catch {} }
function nudge() {
  const o = $('#nudge'); if (!o) return; const show = S.convs.length && !mem.get('notif') && (canPush() ? Notification.permission !== 'denied' : apple && !installed());
  o.innerHTML = show ? `<div class="nudge">${I('bell')}<span class="grow">Soyez prévenu des messages et des appels, même quand Break est fermé.</span><button class="follow" data-a="pushon">Activer</button>${ib('x', 'pushlater', 'Plus tard')}</div>` : '';
}
navigator.serviceWorker?.addEventListener('message', e => { if (/[?&]o=1/.test(e.data?.open || '')) return void (S.me && S.ready ? A.tab('myshop') : store.set('ecran', JSON.stringify({ tab: 'myshop' }))); if (/[?&]p=1/.test(e.data?.open || '')) { unnote('pause'); return void (S.me && S.ready ? loadPause().then(() => S.pause && sheets.pz()) : store.set('pause', '1')); } const url = e.data?.open || '', id = /[?&]m=([0-9a-f-]{36})/.exec(url)?.[1], a = /[?&]ok=1/.test(url) && /[?&]a=([0-9a-f-]{36})/.exec(url)?.[1]; if (!id) return;
  if (a) { if (call?.id === a && call.state === 'in') return void joinCall(a); store.set('repondre', a); if (S.ready) return void loadCalls(); } if (S.me && S.ready) { if (!call && conv(id) && S.chat !== id) { document.querySelectorAll('dialog[open]:not(#lock)').forEach(d => d.close()); openChat(id); } } else store.set('ouvrir', id); });

/* ---------- Économie de données : « auto » suit le téléphone (économiseur de données, réseau lent ou mobile) ---------- */
const ECO = { auto: 'Automatique', on: 'Toujours', off: 'Jamais' }, ecoMode = () => ECO[mem.get('eco')] ? mem.get('eco') : 'auto';
function eco() { const m = ecoMode(), c = navigator.connection; return m === 'on' || (m === 'auto' && !!c && (c.saveData || /2g|3g/.test(c.effectiveType || '') || c.type === 'cellular')); }
/* ---------- Moi : réglages, blocages ---------- */
async function loadMe() {
  const who = S.me?.id; if (!who) return;
  try { const [set, blocks] = await Promise.all([run(sb.rpc('my_settings')), run(sb.rpc('my_blocks')), loadMine()]); if (S.me?.id !== who) return; S.set = set[0] || {}; S.blocks = blocks; foot(); if (S.tab === 'settings') list(); } catch {}
}
async function modSheet() {
  const [l, ofl, shl] = await Promise.all([run(sb.rpc('mod_reports')), run(sb.rpc('mod_officials')), run(sb.rpc('mod_shops'))]), kind = { user: 'Compte', message: 'Message', channel: 'Canal', post: 'Publication', status: 'Statut', pause: 'Réponse à la pause', event: 'Événement', moment: 'Moment', comment: 'Commentaire' };
  sheet('Modération', shopMod(shl) + ofcMod(ofl) + (l.map(r => `<div class="card" style="background:var(--soft)"><div><b>${kind[r.kind]} de ${esc(r.accused || 'compte supprimé')}</b> <span class="mut">${r.accused_handle ? '@' + esc(r.accused_handle) : ''}</span></div><p>${esc(REASONS.find(x => x[0] === r.reason)?.[1])}${r.details ? ' : ' + esc(r.details) : ''}</p>${r.excerpt ? `<div class="q" style="margin:0;background:var(--bg)">${esc(r.excerpt)}</div>` : ''}<p class="s mut">Signalé par ${esc(r.reporter || 'un ancien membre')}, ${ago(r.created_at).toLowerCase()}.${r.others > 0 ? ` ${r.others} autre${r.others > 1 ? 's' : ''} signalement${r.others > 1 ? 's' : ''} contre cette personne.` : ''}</p>
    <div class="row" style="flex-wrap:wrap">${r.kind !== 'user' ? `<button class="follow" data-a="mod" data-v="${r.id}|supprimer">Supprimer</button>` : ''}${r.accused_id ? `<button class="follow on" style="background:var(--bg)" data-a="mod" data-v="${r.id}|${r.suspended ? 'retablir' : 'suspendre'}">${r.suspended ? 'Rétablir le compte' : 'Suspendre le compte'}</button>` : ''}<button class="follow on" style="background:var(--bg)" data-a="mod" data-v="${r.id}|classer">Classer sans suite</button></div></div>`).join('') || '<p class="mut">Aucun signalement à examiner.</p>'));
}

/* ---------- Messages vocaux ---------- */
let rec = null; // { r, stream, ac, levels, t0, tick, to, reply, send }
const VMAX = 15 * 60e3, mmss = ms => Math.floor(ms / 6e4) + ':' + String(Math.floor(ms / 1e3) % 60).padStart(2, '0');
// AAC se lit partout. À défaut (vieux Android), on enregistre comme on peut puis on convertit en WAV.
const recType = () => { const ok = t => window.MediaRecorder?.isTypeSupported?.(t); return ok('audio/mp4;codecs=mp4a.40.2') ? 'audio/mp4;codecs=mp4a.40.2' : apple && ok('audio/mp4') ? 'audio/mp4' : ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find(ok); };
async function startRec() {
  if (rec) return; if (call) return toast('Terminez d’abord votre appel'); const type = recType(), to = here(); if (!type || !navigator.mediaDevices) return toast('Ce navigateur ne sait pas enregistrer'); if (!to) return;
  stopVoice(); const me = rec = { to, levels: [], reply: S.reply?.id || null };
  try { me.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch { rec = null; return sheet('Micro bloqué', '<p>Autorisez le micro pour Break dans les réglages du téléphone ou du navigateur, puis réessayez.</p><button class="b" data-a="close">D’accord</button>'); }
  if (rec !== me) return me.stream.getTracks().forEach(t => t.stop());
  const chunks = []; me.r = new MediaRecorder(me.stream, { mimeType: type, audioBitsPerSecond: 48000 }); me.r.ondataavailable = e => e.data.size && chunks.push(e.data);
  me.r.onstop = () => { const ms = me.ms || Date.now() - me.t0; closeRec(me); if (me.send) sendVoice(me, new Blob(chunks, { type: type.split(';')[0] }), ms); };
  me.ac = new AudioContext(); me.ac.resume?.(); const an = me.ac.createAnalyser(); an.fftSize = 512; me.ac.createMediaStreamSource(me.stream).connect(an); const buf = new Uint8Array(an.fftSize);
  me.r.start(1000); me.t0 = Date.now(); const o = $('#foot'); o.dataset.k = 'rec';
  o.innerHTML = `<div id="comp">${ib('trash-2', 'recdrop', 'Supprimer l’enregistrement')}<div class="rec" role="status" aria-label="Enregistrement en cours"><span class="dot"></span><b id="rt0">0:00</b><span class="lv" id="lv" aria-hidden="true"></span></div><button type="button" class="ib go" data-a="recsend" aria-label="Envoyer le message vocal">${I('send')}</button></div>`;
  me.tick = setInterval(() => {
    an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); me.levels.push(Math.min(1, m / 90)); const t = Date.now() - me.t0;
    if ($('#rt0')) $('#rt0').textContent = mmss(t); const lv = $('#lv'); if (lv) { const i = document.createElement('i'); i.style.height = 4 + me.levels.at(-1) * 28 + 'px'; lv.append(i); if (lv.childNodes.length > 70) lv.firstChild.remove(); }
    if (t >= VMAX) { toast('Quinze minutes au maximum'); stopRec(true); }
  }, 100); awake();
}
function closeRec(me) { clearInterval(me.tick); me.stream?.getTracks().forEach(t => t.stop()); me.ac?.close().catch(() => {}); if (rec === me) rec = null; const o = $('#foot'); if (o) { o.dataset.k = ''; foot(); } awake(); }
function stopRec(send) { const me = rec; if (!me) return; if (!me.r) { rec = null; return; } me.ms = Date.now() - me.t0; me.send = send && me.ms > 700; if (send && !me.send) toast('Message trop court'); me.r.state !== 'inactive' ? me.r.stop() : closeRec(me); }
// Quarante-huit niveaux de 0 à z : la petite vague affichée dans la discussion.
const waveOf = l => { const n = 48, a = Array.from({ length: n }, (_, i) => { const p = l.slice(Math.floor(i * l.length / n), Math.max(Math.floor(i * l.length / n) + 1, Math.floor((i + 1) * l.length / n))); return p.length ? Math.max(...p) : 0; }), top = Math.max(.12, ...a); return a.map(v => Math.round(v / top * 35).toString(36)).join(''); };
async function toWav(blob) {
  const ac = new AudioContext(), a = await ac.decodeAudioData(await blob.arrayBuffer()); ac.close(); const n = Math.ceil(a.duration * 16000), off = new OfflineAudioContext(1, n, 16000), src = off.createBufferSource(); src.buffer = a; src.connect(off.destination); src.start();
  const d = (await off.startRendering()).getChannelData(0), v = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true); return new Blob([v], { type: 'audio/wav' });
}
async function sendVoice(me, blob, ms) {
  if (!blob.size) return toast('Rien n’a été enregistré'); let name = 'Message vocal.m4a'; if (blob.type !== 'audio/mp4') try { blob = await toWav(blob); name = 'Message vocal.wav'; } catch { return toast('Enregistrement illisible, réessayez'); }
  const safe = me.to.k === 'chat' && await E2E.can(me.to.id).catch(() => !!conv(me.to.id)?.ek); chosen = { to: me.to, list: [] }; const m = prepare({ name, type: blob.type, blob, fk: safe ? CLE.fkey() : undefined, ms: Math.max(1, Math.round(ms)), wave: waveOf(me.levels) }, null, me.reply); chosen = null; if (S.reply?.id === me.reply) { S.reply = null; replyBar(); } upload(m); if (S.chat === m.conversation_id) log();
}
// Un seul lecteur pour toute l'application : la lecture continue quand la discussion se redessine.
const vox = { a: new Audio(), id: null, rate: 1 }; vox.a.preload = 'auto';
const voiceHTML = m => `<div class="voice" data-voice="${m.id}" data-ms="${m.file_ms || 0}"><button class="play" data-a="vplay" data-v="${m.id}" aria-label="Écouter le message vocal">${I('play')}</button><span class="wv">${[...m.file_wave].map(c => `<i style="height:${12 + parseInt(c, 36) / 35 * 88}%"></i>`).join('')}<input type="range" min="0" max="1000" value="0" data-seek="${m.id}" aria-label="Position"></span><button class="rate" data-a="vrate" aria-label="Vitesse de lecture">${String(vox.rate).replace('.', ',')}×</button><span class="vt">${mmss(m.file_ms || 0)}</span></div>`;
function paintVoice() {
  document.querySelectorAll('[data-voice]').forEach(o => {
    const on = o.dataset.voice === vox.id, ms = +o.dataset.ms || 1, at = on ? vox.a.currentTime * 1000 : 0, k = Math.min(1, at / ms), b = o.querySelector('.wv').children, play = on && !vox.a.paused;
    if (o.dataset.on !== String(play)) { o.dataset.on = play; o.querySelector('.play').innerHTML = I(play ? 'pause' : 'play'); o.querySelector('.play').setAttribute('aria-label', play ? 'Mettre en pause' : 'Écouter le message vocal'); }
    for (let i = 0; i < b.length - 1; i++) b[i].className = on && i / (b.length - 1) < k ? 'on' : ''; o.querySelector('.vt').textContent = mmss(on && at ? at : ms); if (document.activeElement !== b[b.length - 1]) b[b.length - 1].value = k * 1000; o.querySelector('.rate').textContent = String(vox.rate).replace('.', ',') + '×';
  });
}
function playVoice(id, at) {
  const m = msgOf(id), u = m && urls.get(m.file_path)?.url; if (!m) return; if (!u) { sign([[m.file_path, m.file_r2, m]]); return toast('Un instant, puis réessayez'); }
  if (vox.id === id && at == null) return vox.a.paused ? vox.a.play().catch(voiceErr) : vox.a.pause();
  if (vox.id !== id) { vox.a.src = u; vox.id = id; } if (at != null) { const go = () => { try { vox.a.currentTime = at; } catch {} }; vox.a.readyState ? go() : vox.a.addEventListener('loadedmetadata', go, { once: true }); } vox.a.playbackRate = vox.rate; vox.a.play().then(() => { vox.a.playbackRate = vox.rate; }).catch(voiceErr);
}
const voiceErr = e => { if (e?.name !== 'AbortError') toast('Ce message vocal ne se lit pas ici, téléchargez-le'); };
const rateVoice = () => { vox.rate = { 1: 1.5, 1.5: 2, 2: 1 }[vox.rate]; vox.a.playbackRate = vox.rate; paintVoice(); };
const stopVoice = () => { vox.a.pause(); vox.id = null; paintVoice(); };
let voxT = null; ['play', 'pause', 'seeked'].forEach(x => vox.a.addEventListener(x, () => { clearInterval(voxT); if (!vox.a.paused) voxT = setInterval(paintVoice, 100); paintVoice(); }));
vox.a.addEventListener('ended', () => { clearInterval(voxT); vox.id = null; paintVoice(); });
document.addEventListener('input', e => { const id = e.target.dataset?.seek, m = id && msgOf(id); if (m) playVoice(id, e.target.value / 1000 * (m.file_ms || 0) / 1000); });

/* ---------- Émojis ---------- */
const TONES = ['', '🏻', '🏼', '🏽', '🏾', '🏿'], EICON = ['😀', '👋', '🌿', '🍔', '✈️', '⚽', '💡', '❤️', '🏁']; let emojiData = null, emojiJob = null;
const plain = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae');
// Écarte les émojis trop récents pour ce téléphone : ils s'afficheraient comme un carré vide.
function drawable() {
  const c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d', { willReadFrequently: true }); g.font = '18px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.textBaseline = 'top';
  // Un vrai émoji est en couleurs ; le carré de remplacement est d'une seule teinte.
  const w = g.measureText('😀').width; return t => { if (g.measureText(t).width >= w * 1.5) return false; g.clearRect(0, 0, 24, 24); g.fillText(t, 0, 2); const d = g.getImageData(0, 0, 24, 24).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 60 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 24) return true; return false; };
}
const loadEmojis = () => emojiData ? Promise.resolve(emojiData) : (emojiJob ||= fetch('/emoji.json').then(r => { if (!r.ok) throw { message: 'fetch' }; return r.json(); }).then(d => { const ok = drawable(); return emojiData = d.map(([n, l]) => [n, l.filter(x => x[2] < 14 || ok(x[0]))]); }).catch(() => { emojiJob = null; throw { message: 'fetch' }; }));
async function emojiPanel(host, pick) {
  host.innerHTML = '<div class="emos"><p class="mut" role="status" style="padding:20px">Chargement…</p></div>'; const data = await loadEmojis(); if (!host.isConnected) return;
  let tone = +mem.get('teinte') || 0; const recent = () => { try { return JSON.parse(mem.get('emojis') || '[]').slice(0, 32); } catch { return []; } };
  const e = x => { const t = tone && x[3] ? x[3][tone - 1] : x[0]; return `<button type="button" data-e="${t}" title="${esc(x[1].split(' ').slice(0, 4).join(' '))}">${t}</button>`; };
  const grid = q => { if (q) { const w = plain(q).split(/\s+/).filter(Boolean), l = data.flatMap(g => g[1]).filter(x => w.every(k => x[1].includes(k))).sort((a, b) => b[1].startsWith(w[0]) - a[1].startsWith(w[0])); return l.length ? `<div>${l.slice(0, 240).map(e).join('')}</div>` : '<p class="mut" style="padding:16px">Aucun émoji trouvé.</p>'; } const r = recent(); return (r.length ? `<section style="content-visibility:visible"><h3>Récents</h3><div>${r.map(t => `<button type="button" data-e="${esc(t)}">${esc(t)}</button>`).join('')}</div></section>` : '') + data.map(([n, l], i) => `<section data-g="${i}"><h3>${n}</h3><div>${l.map(e).join('')}</div></section>`).join(''); };
  host.innerHTML = `<div class="emos"><div class="find">${I('search')}<input type="search" placeholder="Chercher un émoji" aria-label="Chercher un émoji"><button type="button" class="ib" data-tone aria-label="Couleur de peau">${'👋' + TONES[tone]}</button></div><div class="etabs">${EICON.map((x, i) => `<button type="button" data-tab="${i}" aria-label="${data[i][0]}">${x}</button>`).join('')}</div><div class="egrid">${grid('')}</div></div>`;
  const g = host.querySelector('.egrid'), f = host.querySelector('input'); f.oninput = () => { g.innerHTML = grid(f.value); g.scrollTop = 0; }; f.onkeydown = k => { if (k.key === 'Enter') k.preventDefault(); };
  host.onclick = k => { const b = k.target.closest('button'); if (!b) return; if (b.dataset.e) { const t = b.dataset.e; mem.set('emojis', JSON.stringify([t, ...recent().filter(x => x !== t)].slice(0, 32))); pick(t); } else if (b.dataset.tab) { f.value = ''; g.innerHTML = grid(''); const o = g.querySelector(`[data-g="${b.dataset.tab}"]`); g.scrollTop = o.offsetTop - g.offsetTop; host.querySelectorAll('.etabs button').forEach(x => x.setAttribute('aria-current', x === b)); } else if ('tone' in b.dataset) { tone = (tone + 1) % 6; mem.set('teinte', tone); b.textContent = '👋' + TONES[tone]; g.innerHTML = grid(f.value); } };
}
function toggleEmojis(id) {
  const t = document.getElementById(id), host = $(id === 'sx' ? '#emosx' : '#emos'); if (!t || !host) return; if (host.innerHTML) { host.innerHTML = ''; if (!apple) t.focus(); return; } t.blur();
  return emojiPanel(host, e => { const a = t.selectionStart ?? t.value.length, b = t.selectionEnd ?? a; if (t.maxLength > 0 && t.value.length + e.length > t.maxLength) return; t.value = t.value.slice(0, a) + e + t.value.slice(b); t.selectionStart = t.selectionEnd = a + e.length; if (id === 'txt') grow(); });
}
document.addEventListener('focusin', e => { if (e.target.id === 'txt' && matchMedia('(hover:none)').matches && $('#emos')) $('#emos').innerHTML = ''; });

/* ---------- La Pause du jour ---------- */
let pzPic = null, pzTxt = '', pzBusy = false;
async function loadPause() { const who = S.me?.id; if (!who) return; try { const p = await run(sb.rpc('pause_now')); if (S.me?.id !== who) return; if (p?.day !== S.pause?.day) dropPz(); S.pause = p; pauseCard(); if ($('#sheet .pz') && $('#sheet').open) sheets.pz(); } catch {} }
const dropPz = () => { if (pzPic) URL.revokeObjectURL(pzPic.url); pzPic = null; pzTxt = ''; };
const faces = l => `<span class="faces">${l.slice(0, 4).map(p => av(p.name, p.avatar_url, p.id, 'av mini')).join('')}</span>`;
function pauseCard() {
  const o = $('#pz'), p = S.pause; if (!o) return; if (!p) return void (o.innerHTML = '');
  const n = p.friends.length, who = n ? (n === 1 ? p.friends[0].name.split(' ')[0] + ' a répondu' : n + ' proches ont répondu') : 'Répondez en premier';
  o.innerHTML = `<button class="pzc ${p.answered ? 'done' : ''}" data-a="pz"><span class="grow"><span class="s">Pause du jour${p.streak > 1 ? `, ${p.streak} jours de suite` : ''}</span><b>${esc(p.question)}</b><span class="s">${p.answered ? (n ? (n === 1 ? 'Voir la réponse de ' + esc(p.friends[0].name.split(' ')[0]) : `Voir les ${n} réponses`) : 'Vous avez répondu') : esc(who)}</span></span>${n ? faces(p.friends) : I(p.answered ? 'check' : 'chevron-right')}</button>`;
}
async function answerPause() {
  const p = S.pause, body = pzTxt.trim(); if (!p || pzBusy) return; if (!body && !pzPic) return toast('Ajoutez une photo ou quelques mots');
  pzBusy = true; const id = crypto.randomUUID(), row = { id, day: p.day, user_id: S.me.id, body: body || null };
  try {
    if (pzPic) { const path = `${S.me.id}/${S.me.id}/${id}.jpg`, d = await r2('start', { path, size: pzPic.b.size, type: 'image/jpeg' }), x = await fetch(d.url, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: pzPic.b }); if (!x.ok) throw { message: 'fetch' }; Object.assign(row, { file_path: path, file_type: 'image/jpeg', file_w: pzPic.w, file_h: pzPic.h }); }
    const { error } = await sb.from('pause_answers').insert(row); if (error && error.code !== '23505') { if (row.file_path) r2('remove', { path: row.file_path }).catch(() => {}); throw error.code === '42501' ? { code: '22023', message: 'Cette pause est terminée' } : error; }
    dropPz(); toast('C’est envoyé');
  } finally { pzBusy = false; }
  await loadPause();
}

/* ---------- Autour de moi ---------- */
const KINDS = { musique: 'Musique', sport: 'Sport', culture: 'Culture', fete: 'Fête', repas: 'Repas', famille: 'Famille', autre: 'Autre' };
const AR = { pos: null, km: +mem.get('rayon') || 20, when: 'tout', evs: null, friends: null, fail: false, busy: false, map: null, pins: null, beat: 0 };
const sharing = () => mem.get('partage') === 'oui' && !AR.pos?.city;
const locate = () => new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lon: p.coords.longitude }), e => no({ code: '22023', message: e.code === 1 ? 'Position refusée. Autorisez-la dans les réglages, ou choisissez une ville.' : 'Position introuvable, choisissez une ville' }), { timeout: 12e3, maximumAge: 3e5 }) : no({ code: '22023', message: 'Choisissez une ville' }));
const kmTo = (a, b) => { const t = Math.PI / 180, x = Math.sin((b.lat - a.lat) * t / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin((b.lon - a.lon) * t / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
const kmText = k => k < 1 ? 'à moins de 1 km' : `à ${Math.round(k)} km`;
const near2 = x => Math.round(x * 100) / 100; // les services extérieurs ne reçoivent qu'une position arrondie
async function openAround() { if (AR.pos) return loadAround(); if (mem.get('position') !== 'oui') return; try { AR.pos = await locate(); } catch (e) { mem.set('position', null); aroundList(); return toast(explain(e)); } loadAround(); }
// Événements publics : base OpenAgenda, publiée en données ouvertes par Opendatasoft.
async function publicEvents(p, km) {
  const here = `within_distance(location_coordinates, geom'POINT(${near2(p.lon)} ${near2(p.lat)})', ${km}km) and lastdate_end >= now()`;
  const ask = async (where, order, n) => { const u = new URL('https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/evenements-publics-openagenda/records'); Object.entries({ select: 'uid,title_fr,description_fr,longdescription_fr,conditions_fr,location_name,location_city,location_address,location_coordinates,timings,firstdate_begin,firstdate_end,lastdate_end,thumbnail,image,canonicalurl', where: here + ' and ' + where, order_by: order, limit: n }).forEach(([k, v]) => u.searchParams.set(k, v)); const a = await soon(fetch(u, { referrerPolicy: 'no-referrer' }), 15e3); if (!a.ok) throw { message: 'fetch' }; return (await a.json()).results || []; };
  const l = (await Promise.all([ask('firstdate_begin >= now(days=-1) and firstdate_begin <= now(days=+21)', 'firstdate_begin', 100), ask('firstdate_begin < now(days=-1)', 'lastdate_end', 60)])).flat(), now = Date.now(), web = x => /^https:\/\//.test(x || '') ? x : null;
  return l.map(x => {
    let t; try { t = JSON.parse(x.timings); } catch {} const c = (Array.isArray(t) ? t : []).filter(y => new Date(y.end) > now).sort((a, b) => new Date(a.begin) - new Date(b.begin))[0]; if (!x.title_fr || !x.location_coordinates) return null;
    return { id: 'oa-' + x.uid, title: x.title_fr, details: String(x.longdescription_fr || x.description_fr || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1200), price: x.conditions_fr, place: [x.location_name, x.location_city].filter(Boolean).join(', '), address: x.location_address, lat: x.location_coordinates.lat, lon: x.location_coordinates.lon, starts_at: c?.begin || x.firstdate_begin, ends_at: c?.end || x.firstdate_end, img: web(x.image), thumb: web(x.thumbnail) || web(x.image), link: web(x.canonicalurl) };
  }).filter(Boolean);
}
async function loadAround() {
  const p = AR.pos, who = S.me?.id; if (!p || !who) return; AR.busy = true; aroundList();
  if (sharing()) try { await run(sb.rpc('share_position', { p_lat: near2(p.lat), p_lon: near2(p.lon) })); AR.beat = Date.now(); } catch {}
  const [a, b, f] = await Promise.allSettled([publicEvents(p, AR.km), run(sb.rpc('events_near', { p_lat: near2(p.lat), p_lon: near2(p.lon), p_km: AR.km })), sharing() ? run(sb.rpc('friends_near', { p_km: AR.km })) : []]); if (S.me?.id !== who || AR.pos !== p) return;
  AR.busy = false; AR.fail = a.status === 'rejected' && b.status === 'rejected'; AR.friends = f.status === 'fulfilled' ? f.value : [];
  const l = [...(b.value || []).map(x => ({ ...x, ours: true })), ...(a.value || [])].map(x => ({ ...x, km: kmTo(p, x) })).filter(x => x.km <= AR.km + 1); const w = e => new Date(e.starts_at) < Date.now() ? 1 : evDay(e.starts_at) === 'Aujourd’hui' ? 0 : 2; AR.evs = [...new Map(l.map(x => [x.id, x])).values()].sort((x, y) => w(x) - w(y) || (w(x) === 1 ? x.km - y.km : new Date(x.starts_at) - new Date(y.starts_at))); aroundList(); pins();
}
// Tant que Break est ouvert, la position partagée est rafraîchie toutes les cinq minutes ; sinon elle s'efface seule.
setInterval(async () => { if (!S.me || document.hidden || !sharing() || !AR.pos || Date.now() - AR.beat < 29e4) return; try { AR.pos = { ...await locate() }; await run(sb.rpc('share_position', { p_lat: near2(AR.pos.lat), p_lon: near2(AR.pos.lon) })); AR.beat = Date.now(); AR.friends = await run(sb.rpc('friends_near', { p_km: AR.km })); aroundList(); } catch {} }, 6e4);
const evDay = d => { const x = new Date(d), n = new Date(), k = v => new Date(v.getFullYear(), v.getMonth(), v.getDate()), g = Math.round((k(x) - k(n)) / 864e5); if (g <= 0) return 'Aujourd’hui'; if (g === 1) return 'Demain'; const t = x.toLocaleDateString('fr-FR', g < 7 ? { weekday: 'long' } : { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); };
const evTime = e => new Date(e.starts_at) < new Date() ? 'En ce moment' : hm(e.starts_at);
const evShown = () => (AR.evs || []).filter(e => { if (AR.when === 'tout') return true; const d = evDay(e.starts_at); if (AR.when === 'jour') return d === 'Aujourd’hui'; const x = new Date(e.starts_at), n = new Date(), sat = new Date(n.getFullYear(), n.getMonth(), n.getDate() + ((6 - n.getDay() + 7) % 7) - (n.getDay() === 0 ? 7 : 0)); return x >= sat && x < new Date(sat.getFullYear(), sat.getMonth(), sat.getDate() + 2); });
function aroundList() {
  const o = $('#arw'); if (!o || S.tab !== 'around') return;
  if (!AR.pos) return void (o.innerHTML = AR.busy || mem.get('position') === 'oui' ? '<p class="mut" role="status" style="padding:20px;text-align:center">Recherche de votre position…</p>' : `<div class="empty"><span class="big-i">${I('map-pin')}</span><h3>Que se passe-t-il près de vous ?</h3><p class="mut">Concerts, marchés, sorties, et vos proches connectés dans le coin, de 10 à 30 km.</p><button class="b" data-a="arpos">Utiliser ma position</button><button class="b alt" data-a="arcity">Choisir une ville</button><p class="s mut">Votre position reste sur cet appareil. Vos proches ne la voient que si vous l’activez ensuite.</p></div>`);
  const l = evShown(), f = AR.friends || []; let day = '';
  o.innerHTML = `<div class="chips">${[10, 20, 30].map(k => `<button data-a="arkm" data-v="${k}" aria-pressed="${k === AR.km}">${k} km</button>`).join('')}<button data-a="arcity">${I('map-pin')}<span class="cut">${esc(AR.pos.city || 'Ma position')}</span></button></div>
    <h3 class="sec">Proches connectés à côté</h3>${AR.pos.city ? '<p class="mut s arn">Revenez à votre position pour voir vos proches.</p>' : !sharing() ? `<div class="nudge">${I('users')}<span class="grow">Voyez qui est dans le coin. Vos proches verront votre distance, jamais l’endroit exact.</span><button class="follow" data-a="arshare">Activer</button></div>` : (f.length ? `<div class="near">${f.map(p => `<button data-a="direct" data-v="${p.id}">${av(p.name, p.avatar_url, p.id)}${Date.now() - new Date(p.updated_at) < 6e5 ? '<i class="on" title="Connecté"></i>' : ''}<b class="cut">${esc(p.name.split(' ')[0])}</b><span class="s mut">${p.km} km</span></button>`).join('')}</div>` : '<p class="mut s arn">Aucun proche connecté à côté pour l’instant.</p>') + '<button class="s arn lnk" data-a="arstop">Arrêter de partager ma position</button>'}
    <h3 class="sec">Événements</h3><div class="chips">${[['tout', 'Tout'], ['jour', 'Aujourd’hui'], ['we', 'Ce week-end']].map(([k, n]) => `<button data-a="arwhen" data-v="${k}" aria-pressed="${k === AR.when}">${n}</button>`).join('')}</div>
    ${!AR.evs ? '<div class="skel"></div><div class="skel"></div><div class="skel"></div>' : AR.fail ? '<div class="empty"><p>Événements indisponibles.</p><button class="b sm" data-a="arload">Réessayer</button></div>' : l.length ? l.slice(0, 120).map(e => { const d = evTime(e) === 'En ce moment' ? 'En ce moment' : evDay(e.starts_at), h = d !== day ? `<h4 class="evd">${d}</h4>` : ''; day = d; return h + `<button class="it ev" data-a="ev" data-v="${esc(e.id)}">${e.thumb ? `<img src="${esc(e.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="ph">${I('calendar-days')}</span>`}<span class="grow"><b class="two">${esc(e.title)}</b><span class="sub"><span class="cut">${d === 'En ce moment' ? (e.ends_at ? 'Jusqu’à ' + (evDay(e.ends_at) === 'Aujourd’hui' ? hm(e.ends_at) : evDay(e.ends_at).toLowerCase()) + ', ' : '') : hm(e.starts_at) + ', '}${esc(e.place)}</span></span><span class="s mut">${kmText(e.km)}${e.ours ? `, proposé par ${esc(e.host.split(' ')[0])}${e.going > 0 ? `, ${e.going} ${e.going > 1 ? 'participants' : 'participant'}` : ''}` : ''}</span></span></button>`; }).join('') : `<div class="empty"><p class="mut">Rien de prévu ici pour l’instant.</p><button class="b sm" data-a="evnew">Proposer un événement</button></div>`}
    ${AR.evs?.some(e => !e.ours) ? '<p class="s mut arn">Événements publics : OpenAgenda, données ouvertes. Vérifiez l’horaire avant de partir.</p>' : ''}`;
}
let leafJob = null;
const leaflet = () => window.L ? Promise.resolve(L) : (leafJob ||= new Promise((ok, no) => { const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = '/vendor/leaflet-1.9.4.css'; const e = document.createElement('script'); e.src = '/vendor/leaflet-1.9.4.js'; e.onload = () => ok(L); e.onerror = () => { leafJob = null; no({ message: 'fetch' }); }; document.head.append(c, e); }));
async function mapPane() {
  if (!$('#map')) { AR.map?.remove(); AR.map = null; $('#pane').innerHTML = `<header class="bar only-m">${ib('arrow-left', 'back', 'Retour').replace('"ib"', '"ib back"')}<b class="grow">Carte</b></header><div id="map" role="region" aria-label="Carte des événements"></div>`; }
  if (!AR.pos) return void ($('#map').innerHTML = `<div class="empty"><span class="big-i">${I('map-pin')}</span><h2>La carte autour de vous</h2><p class="mut">Activez votre position ou choisissez une ville pour voir les événements.</p></div>`);
  if (!$('#map').offsetWidth) return; // carte masquée : on la prépare seulement quand on l'ouvre
  if (!AR.map) { try { await leaflet(); } catch { return toast('Carte indisponible, vérifiez votre réseau'); } if (AR.map || !$('#map') || !AR.pos) return; $('#map').innerHTML = ''; AR.map = L.map($('#map'), { attributionControl: true }); AR.map.setView([AR.pos.lat, AR.pos.lon], 11); AR.map.attributionControl.setPrefix(false); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>', referrerPolicy: 'strict-origin-when-cross-origin' }).addTo(AR.map); AR.at = null; }
  setTimeout(() => AR.map?.invalidateSize(), 260); pins();
}
function pins() {
  const m = AR.map; if (!m || !AR.pos) return; AR.pins?.remove(); const g = AR.pins = L.layerGroup().addTo(m), p = [AR.pos.lat, AR.pos.lon], seat = AR.km + '|' + p;
  const ring = L.circle(p, { radius: AR.km * 1000, weight: 1.5, color: '#5B62E8', fillOpacity: .05, interactive: false }).addTo(g); if (AR.at !== seat) { AR.at = seat; m.fitBounds(ring.getBounds(), { padding: [6, 6] }); }
  L.marker(p, { icon: L.divIcon({ className: 'pin me', iconSize: [18, 18] }), interactive: false }).addTo(g);
  // Plusieurs événements au même endroit : un seul repère, avec leur nombre.
  const at = new Map(); evShown().forEach(e => { const k = e.lat.toString().slice(0, 7) + '|' + e.lon.toString().slice(0, 6); at.has(k) ? at.get(k).push(e) : at.set(k, [e]); });
  at.forEach(l => L.marker([l[0].lat, l[0].lon], { title: l[0].title, icon: L.divIcon({ className: 'pin' + (l.some(e => e.ours) ? ' ours' : ''), html: l.length > 1 ? String(l.length) : '', iconSize: l.length > 1 ? [28, 28] : [20, 20] }) }).on('click', () => l.length === 1 ? sheets.ev(l[0].id) : sheet(esc(l[0].place), l.map(e => `<button class="opt" data-a="ev" data-v="${esc(e.id)}"><span class="grow"><b>${esc(e.title)}</b><span class="s mut" style="display:block">${evDay(e.starts_at)}, ${evTime(e)}</span></span></button>`).join(''))).addTo(g));
}
const wayTo = e => apple ? `https://maps.apple.com/?daddr=${e.lat},${e.lon}` : `https://www.google.com/maps/dir/?api=1&destination=${e.lat},${e.lon}`;
async function places(q) { for (let k = 0; ; k++) try { const a = await soon(fetch('https://photon.komoot.io/api/?lang=fr&limit=5&q=' + encodeURIComponent(q), { referrerPolicy: 'no-referrer' }), 8e3); if (!a.ok) throw 0; return (await a.json()).features.map(f => { const p = f.properties; return { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], name: p.name || p.street || q, line: [p.housenumber && p.street ? p.housenumber + ' ' + p.street : p.name !== p.street && p.street, p.postcode, p.city, p.country].filter(Boolean).join(', ') }; }); } catch { if (k > 1) throw { code: '22023', message: 'Recherche d’adresse indisponible, réessayez' }; await nap(700); } }
let spot = null, found2 = [];
document.addEventListener('error', e => { const i = e.target; if (i.matches?.('.ev img')) { const o = document.createElement('span'); o.className = 'ph'; o.innerHTML = I('calendar-days'); i.replaceWith(o); } else if (i.matches?.('.evi')) i.remove(); }, true);

/* ---------- Contacts ---------- */
let found = null; // empreinte -> personne inscrite
const book = () => { try { return JSON.parse(mem.get('contacts') || '[]'); } catch { return []; } };
const digits = t => { const d = String(t).replace(/[^\d+]/g, ''); return d.startsWith('+') ? d.slice(1) : d.startsWith('00') ? d.slice(2) : ''; };
const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
async function addContacts(l) {
  const m = new Map(book().map(c => [plain(c.n) + '|' + (c.e[0] || c.t[0] || ''), c])); l.forEach(c => { const n = String(c.n || c.e[0] || c.t[0] || '').trim().slice(0, 80), e = [...new Set(c.e.map(x => String(x).trim().toLowerCase()).filter(x => /^\S+@\S+\.\S+$/.test(x)))].slice(0, 5), t = [...new Set(c.t.map(x => String(x).trim()).filter(x => x.replace(/\D/g, '').length >= 5))].slice(0, 5); if (n && (e.length || t.length)) m.set(plain(n) + '|' + (e[0] || t[0]), { n, e, t }); });
  const all = [...m.values()].sort((a, b) => a.n.localeCompare(b.n, 'fr')).slice(0, 5000); mem.set('contacts', JSON.stringify(all)); found = null; await contactSheet(); toast(l.length ? l.length + (l.length > 1 ? ' contacts ajoutés' : ' contact ajouté') : 'Aucun contact choisi');
}
async function matchBook(l) {
  if (found) return found; const keys = new Map(); for (const c of l) { for (const e of c.e) keys.set(await sha('mail:' + e), c); for (const t of c.t) { const d = digits(t); if (d) keys.set(await sha('tel:' + d), c); } }
  const k = [...keys.keys()], out = new Map(); for (let i = 0; i < k.length; i += 3000) (await run(sb.rpc('match_contacts', { p_keys: k.slice(i, i + 3000) }))).forEach(p => out.set(keys.get(p.key).n + '|' + (keys.get(p.key).e[0] || keys.get(p.key).t[0]), p)); return found = out;
}
async function contactSheet(q = '') {
  const l = book(), pick = 'contacts' in navigator && 'ContactsManager' in window, src = `<div class="box" style="margin:0">${pick ? `<button class="it" data-a="phonebook"><span class="ib">${I('smartphone')}</span><span class="grow"><b>Contacts du téléphone</b><span class="sub">Vous choisissez lesquels</span></span></button>` : ''}<button class="it" data-a="gcontacts"><span class="ib">${I('mail')}</span><span class="grow"><b>Contacts Google</b><span class="sub">Avec votre compte Google</span></span></button><button class="it" data-a="vcard"><span class="ib">${I('upload')}</span><span class="grow"><b>Fichier de contacts</b><span class="sub">Format .vcf</span></span></button></div>`;
  const find = `<label class="opt" style="display:flex"><span class="grow">Mes contacts peuvent me retrouver<span class="s mut" style="display:block;font-weight:400">Avec l’adresse e-mail de mon compte</span></span><input type="checkbox" id="findme" ${S.set.findable === false ? '' : 'checked'}></label>`;
  if (!l.length) return sheet('Mes contacts', `<div class="center"><div class="empty" style="padding:0"><span class="big-i">${I('users')}</span></div><p>Voyez lesquels de vos proches sont déjà sur Break, et invitez les autres.</p></div>${src}${!pick && apple ? '<p class="s mut">Sur iPhone, Apple ne laisse pas une application web lire le carnet d’adresses. Dans Contacts, ouvrez une liste, choisissez Exporter, puis ouvrez ici le fichier .vcf.</p>' : ''}${find}<p class="s mut">Vos contacts restent sur cet appareil. Break n’envoie que des empreintes de leurs adresses et numéros, comparées puis oubliées.</p>`);
  sheet('Mes contacts', '<p class="mut" role="status">Recherche de vos proches…</p>'); let m; try { m = await matchBook(l); } catch (e) { m = new Map(); toast(explain(e)); } if (!$('#sheet').open) return;
  const on = l.map((c, i) => [c, i, m.get(c.n + '|' + (c.e[0] || c.t[0]))]), yes = on.filter(x => x[2]), no = on.filter(x => !x[2]);
  sheet('Mes contacts', `<input id="cf" type="search" placeholder="Chercher un nom" aria-label="Chercher un nom">${yes.length ? `<h3>Sur Break</h3><div>${yes.map(([c, , p]) => `<button class="opt" data-n="${esc(plain(c.n + ' ' + p.name))}" data-a="direct" data-v="${p.id}">${av(p.name, p.avatar_url, p.id)}<span class="grow"><b class="cut" style="display:block">${esc(c.n)}</b><span class="s mut">@${esc(p.handle)}</span></span><span class="follow" style="display:grid;place-items:center">Écrire</span></button>`).join('')}</div>` : '<p class="mut">Aucun de vos contacts n’est encore sur Break. Invitez-les.</p>'}
    ${no.length ? `<h3>À inviter</h3><div style="max-height:38dvh;overflow:auto">${no.slice(0, 1500).map(([c, i]) => `<div class="opt" data-n="${esc(plain(c.n))}">${av(c.n, null, c.n)}<span class="grow"><b class="cut" style="display:block">${esc(c.n)}</b><span class="s mut cut" style="display:block">${esc(c.t[0] || c.e[0])}</span></span><button class="follow on" data-a="invit" data-v="${i}">Inviter</button></div>`).join('')}</div>` : ''}<h3>Ajouter d’autres contacts</h3>${src}${find}<button class="b alt" data-a="forgetcontacts">Oublier ces contacts</button>`);
  $('#cf').oninput = e => { const k = plain(e.target.value.trim()); document.querySelectorAll('#sheet [data-n]').forEach(o => { o.style.display = o.dataset.n.includes(k) ? '' : 'none'; }); };
}
async function fromPhone() { const has = await navigator.contacts.getProperties(), l = await navigator.contacts.select(['name', 'email', 'tel'].filter(x => has.includes(x)), { multiple: true }); if (l.length) await addContacts(l.map(c => ({ n: c.name?.[0], e: c.email || [], t: c.tel || [] }))); }
function fromFile() {
  input.accept = '.vcf,text/vcard,text/x-vcard'; input.multiple = false; input.value = ''; input.onchange = async () => { const f = input.files[0]; if (!f) return; if (f.size > 20e6) return toast('Ce fichier est trop lourd'); const l = parseCards(await f.text()); l.length ? await addContacts(l) : toast('Aucun contact dans ce fichier'); }; input.click();
}
function parseCards(t) {
  const qp = (v, on) => { if (!on) return v; try { return decodeURIComponent(v.replace(/=\n/g, '').replace(/=([0-9A-F]{2})/gi, '%$1')); } catch { return v; } }, un = v => v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
  return t.replace(/\r\n?/g, '\n').replace(/=\n(?=[^\n]*(?:=|\n))/g, '').replace(/\n[ \t]/g, '').split(/BEGIN:VCARD/i).slice(1).map(c => { const o = { n: '', e: [], t: [] }; c.split('\n').forEach(l => { const m = /^(?:[\w-]+\.)?([A-Z]+)((?:;[^:]*)?):(.*)$/i.exec(l); if (!m) return; const k = m[1].toUpperCase(), v = un(qp(m[3], /QUOTED-PRINTABLE/i.test(m[2]))); if (!v) return; if (k === 'FN') o.n = v; else if (k === 'N' && !o.n) o.n = v.split(';').slice(0, 2).reverse().join(' ').trim(); else if (k === 'EMAIL') o.e.push(v); else if (k === 'TEL') o.t.push(v.replace(/^tel:/i, '')); }); return o; }).filter(o => o.e.length || o.t.length);
}
// Google demande son accord à la personne, puis la ramène ici avec un accès de courte durée, jamais enregistré par Break.
async function fromGoogle() {
  const { data } = await sb.auth.getSession(), mail = data.session?.user?.email; mem.set('google-contacts', String(Date.now()));
  await run(sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/', scopes: 'https://www.googleapis.com/auth/contacts.readonly', queryParams: { prompt: 'consent', include_granted_scopes: 'true', ...(mail ? { login_hint: mail } : {}) } } }));
}
async function googleBack() {
  const t = +mem.get('google-contacts'); if (!t) return; mem.set('google-contacts', null); if (Date.now() - t > 10 * 6e4) return;
  if (!gtoken) return toast('Google n’a pas donné accès aux contacts'); sheet('Mes contacts', '<p class="mut" role="status">Lecture de vos contacts Google…</p>'); const l = []; let page = '';
  try { do { const r = await fetch('https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers&pageSize=1000' + (page ? '&pageToken=' + encodeURIComponent(page) : ''), { headers: { Authorization: 'Bearer ' + gtoken } }); if (!r.ok) throw { status: r.status }; const d = await r.json(); (d.connections || []).forEach(p => l.push({ n: p.names?.[0]?.displayName, e: (p.emailAddresses || []).map(x => x.value), t: (p.phoneNumbers || []).map(x => x.canonicalForm || x.value) })); page = d.nextPageToken; } while (page && l.length < 5000); }
  catch (e) { gtoken = ''; return sheet('Contacts Google indisponibles', `<p>${e.status === 403 || e.status === 401 ? 'Google n’a pas autorisé la lecture de vos contacts. Réessayez en cochant la case « Voir vos contacts ».' : 'Google ne répond pas. Vérifiez votre réseau et réessayez.'}</p><button class="b" data-a="gcontacts">Réessayer</button>`); }
  gtoken = ''; await addContacts(l);
}
let gtoken = '';
async function inviteOne(i) {
  const c = book()[i]; if (!c) return; const text = `Rejoins-moi sur Break pour discuter et s’appeler : ${location.origin}/?u=${S.me.handle}`, a = document.createElement('a');
  if (c.t[0] && matchMedia('(hover:none)').matches) a.href = `sms:${c.t[0].replace(/[^\d+]/g, '')}${apple ? '&' : '?'}body=${encodeURIComponent(text)}`; else if (c.e[0]) a.href = `mailto:${encodeURIComponent(c.e[0])}?subject=${encodeURIComponent('Rejoins-moi sur Break')}&body=${encodeURIComponent(text)}`; else return copy(text, 'Invitation copiée'); a.click();
}

/* ---------- Verrou : code, mot de passe, empreinte ou visage ---------- */
const LOCK = {
  on: false, buf: '', away: 0, busy: false,
  cfg() { try { return JSON.parse(mem.get('verrou') || 'null'); } catch { return null; } }, save(x) { mem.set('verrou', JSON.stringify({ ...this.cfg(), ...x })); this.sheet(); if (S.tab === 'settings') list(); },
  async derive(secret, salt) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveBits']); return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(atob(salt), c => c.charCodeAt(0)), iterations: 210000 }, k, 256)))); },
  rnd: n => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))),
  start() {
    const c = this.cfg(); if (c) { this.show(); openApp(true); } else openApp(!!store.get('ecran'));
    document.addEventListener('visibilitychange', () => { const c = this.cfg(); if (!c || !S.me) return; if (document.hidden) { this.away = Date.now(); if (!c.delay && !call && !this.busy) this.show(); } else { if (!this.on && !call && this.away && Date.now() - this.away >= c.delay * 1000) this.show(); if (this.on) this.auto(); } });
    document.addEventListener('keydown', e => { if (!this.on || this.cfg()?.kind !== 'code' || $('#call').open) return; if (/^\d$/.test(e.key)) this.key(e.key); else if (e.key === 'Backspace') this.key('x'); });
  },
  show() { if (this.on) return; this.on = true; this.buf = ''; stopVoice(); this.draw(); $('#lock').showModal(); this.auto(); },
  auto() { if (this.cfg()?.bio && !document.hidden) this.bio(true); },
  draw(bad) {
    const c = this.cfg(); if (!c) return; const n = c.len || 4;
    $('#lock').innerHTML = `<div><img src="/icons/icon.svg" alt=""><h2 id="lkt">${c.kind === 'code' ? 'Entrez votre code' : 'Entrez votre mot de passe'}</h2><p id="lkm" role="alert">${bad || ''}</p>${c.kind === 'code' ? `<div class="dots ${bad ? 'bad' : ''}" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="${i < this.buf.length ? 'on' : ''}"></i>`).join('')}</div><div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<button data-a="vkey" data-v="${k}">${k}</button>`).join('')}${c.bio ? `<button class="none" data-a="vbiogo" aria-label="Empreinte ou visage">${I('fingerprint')}</button>` : '<span></span>'}<button data-a="vkey" data-v="0">0</button><button class="none" data-a="vkey" data-v="x" aria-label="Effacer">${I('delete')}</button></div>` : `<form data-f="verroumdp" class="${bad ? 'bad' : ''}"><input id="lkp" type="password" autocomplete="current-password" placeholder="Mot de passe" aria-label="Mot de passe"><button class="b">Déverrouiller</button></form>${c.bio ? `<button class="pill" data-a="vbiogo">${I('fingerprint')} Empreinte ou visage</button>` : ''}`}<button class="s" style="min-height:44px;text-decoration:underline" data-a="vforgot">Code ou mot de passe oublié</button></div>`;
  },
  wait() { const f = JSON.parse(mem.get('verrou-essais') || '{"n":0,"t":0}'); return Math.ceil((f.t - Date.now()) / 1000); },
  async check(v) {
    const w = this.wait(); if (w > 0) { this.buf = ''; return this.draw(`Trop d’essais. Réessayez dans ${dur(w)}.`); } const c = this.cfg();
    if (await this.derive(v, c.salt) === c.hash) return this.open(); const f = JSON.parse(mem.get('verrou-essais') || '{"n":0,"t":0}'); f.n++; f.t = f.n >= 5 ? Date.now() + Math.min(3600, 30 * 2 ** (f.n - 5)) * 1000 : 0; mem.set('verrou-essais', JSON.stringify(f)); try { navigator.vibrate?.(200); } catch {} this.buf = ''; this.draw(f.t ? `Trop d’essais. Réessayez dans ${dur(this.wait())}.` : 'Ce n’est pas le bon. Réessayez.');
  },
  open() { mem.set('verrou-essais', null); this.on = false; this.buf = ''; this.away = 0; $('#lock').close(); $('#lock').innerHTML = ''; if (S.me) catchUp(); },
  async key(k) { if (this.checking) return; const n = this.cfg().len || 4; if (k === 'x') this.buf = this.buf.slice(0, -1); else if (this.buf.length < n) this.buf += k; document.querySelectorAll('.dots i').forEach((o, i) => { o.className = i < this.buf.length ? 'on' : ''; }); if (this.buf.length === n) { this.checking = true; try { await this.check(this.buf); } finally { this.checking = false; } } },
  tryPass() { return this.check($('#lkp').value); },
  // L'appareil vérifie lui-même l'empreinte ou le visage ; Break ne reçoit que « c'est bien vous ».
  async bio(quiet) {
    if (this.busy) return; this.busy = true;
    try { const a = await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: Uint8Array.from(atob(this.cfg().bio), c => c.charCodeAt(0)), transports: ['internal'] }], userVerification: 'required', timeout: 60000 } }); if (new Uint8Array(a.response.authenticatorData)[32] & 4 && this.on) this.open(); }
    catch { if (!quiet) toast('Non reconnu, utilisez votre code'); } finally { this.busy = false; }
  },
  async toggleBio() {
    if (this.cfg().bio) return this.save({ bio: null }); if (!await window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.()) return toast('Cet appareil n’a pas d’empreinte ou de visage enregistré'); this.busy = true;
    try { const k = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'Break' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'Verrou de Break', displayName: 'Verrou de Break' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } }); this.save({ bio: btoa(String.fromCharCode(...new Uint8Array(k.rawId))) }); toast('Empreinte ou visage activé'); }
    catch { toast('L’activation a été annulée'); } finally { this.busy = false; }
  },
  sheet() {
    const c = this.cfg(); if (!c) return sheet('Verrouiller Break', `<p>Break demandera votre code à l’ouverture. Vous pourrez ensuite ajouter l’empreinte ou le visage.</p><div class="box" style="margin:0"><button class="it" data-a="vkind" data-v="code"><span class="ib">${I('hash')}</span><span class="grow"><b>Code à chiffres</b><span class="sub">4 à 6 chiffres</span></span></button><button class="it" data-a="vkind" data-v="mdp"><span class="ib">${I('key-round')}</span><span class="grow"><b>Mot de passe</b><span class="sub">Lettres, chiffres et signes</span></span></button></div>`);
    sheet('Verrouiller Break', `<button class="opt" data-a="vbio" aria-pressed="${!!c.bio}">${I('fingerprint')}<span class="grow"><b style="display:block">Empreinte ou visage</b><span class="s mut">${c.bio ? 'Activé sur cet appareil' : 'Déverrouiller plus vite'}</span></span><span class="follow ${c.bio ? 'on' : ''}" style="display:grid;place-items:center">${c.bio ? 'Désactiver' : 'Activer'}</span></button><h3>Verrouiller après</h3><div class="seg">${[[0, 'Aussitôt'], [60, '1 min'], [300, '5 min'], [3600, '1 h']].map(([d, n]) => `<button data-a="vdelay" data-v="${d}" aria-pressed="${c.delay === d}">${n}</button>`).join('')}</div><button class="b alt" data-a="vkind" data-v="${c.kind}">Changer ${c.kind === 'code' ? 'le code' : 'le mot de passe'}</button><button class="b alt" data-a="voff">Ne plus verrouiller</button><p class="s mut">Le verrou protège Break sur cet appareil seulement. Les appels peuvent être pris sans déverrouiller.</p>`);
  },
  ask: k => k === 'code' ? 'type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off"' : 'type="password" maxlength="100" autocomplete="new-password"',
  form(k) { const c = this.cfg(); sheet(k === 'code' ? 'Choisir un code' : 'Choisir un mot de passe', `<form data-f="verrou"><input type="hidden" id="vk" value="${k}">${c ? `<label>Actuel<input id="v0" ${this.ask(c.kind)}></label>` : ''}<label>${k === 'code' ? 'Nouveau code, 4 à 6 chiffres' : 'Nouveau mot de passe, 6 caractères au moins'}<input id="v1" ${this.ask(k)}></label><label>Encore une fois<input id="v2" ${this.ask(k)}></label><button class="b">Activer le verrou</button></form><p class="s mut">Si vous l’oubliez, il faudra vous reconnecter à votre compte.</p>`); $('#sheet input:not([type=hidden])')?.focus(); },
  async good() { const c = this.cfg(); return !c || await this.derive($('#v0').value, c.salt) === c.hash; },
  async create() { const k = $('#vk').value, v = $('#v1').value; if (!await this.good()) return toast('Le code ou mot de passe actuel est faux'); if (k === 'code' ? !/^\d{4,6}$/.test(v) : v.length < 6) return toast(k === 'code' ? 'Choisissez 4 à 6 chiffres' : 'Choisissez au moins 6 caractères'); if (v !== $('#v2').value) return toast('Les deux saisies sont différentes'); const salt = this.rnd(16); this.save({ kind: k, len: v.length, salt, hash: await this.derive(v, salt), delay: this.cfg()?.delay ?? 60 }); toast('Verrou activé'); },
  offForm() { const c = this.cfg(); sheet('Ne plus verrouiller ?', `<form data-f="verrouoff"><label>${c.kind === 'code' ? 'Votre code' : 'Votre mot de passe'}<input id="v0" ${this.ask(c.kind)}></label><button class="b">Retirer le verrou</button></form>`); $('#v0').focus(); },
  async off() { if (!await this.good()) return toast('Ce n’est pas le bon'); mem.set('verrou', null); $('#sheet').close(); if (S.tab === 'settings') list(); toast('Verrou retiré'); },
  forgot() { $('#lock').innerHTML = '<div><h2>Se reconnecter ?</h2><p style="max-width:320px">Pour retirer le verrou, Break va vous déconnecter de cet appareil. Vos messages restent sur votre compte : vous les retrouverez en vous reconnectant.</p><button class="b" style="max-width:300px" data-a="vforgotok">Me déconnecter</button><button class="pill" data-a="vback">Revenir au verrou</button></div>'; },
  async wipe() { mem.set('contacts', null); await A.logout(); mem.set('verrou', null); this.open(); },
};

/* ---------- Appels ---------- */
const CAM = { resolution: { width: 1280, height: 720, frameRate: 30 } }, RING = 45;
let call = null; // { id, conv, video, state: 'in' | 'out' | 'live', room, t0 }
let bearer = ''; // pour prévenir le serveur si la page se ferme pendant un appel
const dur = s => s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min` : s >= 60 ? `${Math.floor(s / 60)} min ${s % 60 ? s % 60 + ' s' : ''}`.trim() : s + ' s';
const clock = s => (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + String(Math.floor(s % 3600 / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
let callTurn = 0;
async function loadCalls() {
  const who = S.me?.id, me = ++callTurn; if (!who) return;
  try { const l = await run(sb.rpc('my_calls')); if (S.me?.id !== who || me !== callTurn) return; S.calls = l; S.callsFail = false; } catch { S.callsFail = !S.calls; }
  if (S.calls && !S.callsFail) watchCalls(); if (!document.hidden) unnoteCalls(); if (S.tab === 'calls') callRows(); onCallBar();
}
// Fait sonner un appel entrant, ou ferme l'écran si l'appel a pris fin ou été décroché ailleurs.
function watchCalls() {
  const c = call?.id && S.calls.find(x => x.id === call.id);
  if (c && call.state === 'in' && (c.ended_at || c.joined || c.declined)) { endCall(); if (c.ended_at && !c.joined && !c.declined) toast('Appel manqué'); }
  else if (c && call.state !== 'in' && c.ended_at) { const was = call.state; endCall(); toast(was === 'out' ? 'Pas de réponse' : 'Appel terminé'); }
  const n = S.calls.find(x => !x.ended_at && x.started_by !== S.me.id && !x.joined && !x.declined && x.age < RING && conv(x.conversation_id) && !conv(x.conversation_id).muted);
  if (!n || n.id === call?.id) return;
  if (call) { if (call.told !== n.id) { call.told = n.id; toast(`${title(conv(n.conversation_id))} vous appelle aussi`); } return; }
  if (store.get('repondre') === n.id) { store.set('repondre', null); return void joinCall(n.id); }
  call = { id: n.id, conv: n.conversation_id, video: n.video, state: 'in' }; drawCall(); ring(true); livekit().catch(() => {});
  call.timer = setTimeout(() => { if (call?.id === n.id && call.state === 'in') { endCall(); toast('Appel manqué'); } }, (RING - n.age) * 1000);
}
function callRows() {
  const o = $('#clog'); if (!o) return;
  if (!S.calls) return void (o.innerHTML = S.callsFail ? '<div class="empty"><p>Appels indisponibles.</p><button class="b sm" data-a="tab" data-v="calls">Réessayer</button></div>' : '<p class="mut" role="status" style="padding:12px 20px">Chargement…</p>');
  o.innerHTML = S.calls.filter(c => conv(c.conversation_id)).map(c => {
    const v = conv(c.conversation_id), out = c.started_by === S.me.id, miss = !out && !c.joined && !c.declined && c.ended_at, d = dayName(c.created_at);
    const what = !c.ended_at ? 'En cours' : c.declined && !c.joined ? 'Refusé' : miss ? 'Manqué' : !c.answered_at ? 'Sans réponse' : dur(Math.max(1, Math.round((new Date(c.ended_at) - new Date(c.answered_at)) / 1000)));
    return `<div class="it"><button class="row grow" data-a="chat" data-v="${v.id}">${pic(v)}<span class="grow"><b class="cut ${miss ? 'miss' : ''}" style="display:block">${esc(title(v))}</b><span class="sub">${I(miss ? 'phone-missed' : out ? 'phone-outgoing' : 'phone-incoming')}<span class="cut">${d === 'Aujourd’hui' ? hm(c.created_at) : d}, ${what.toLowerCase()}</span></span></span></button>${c.ended_at ? ib('x', 'callhide', 'Retirer de l’historique', c.id) : ''}${c.ended_at ? ib(c.video ? 'video' : 'phone', c.video ? 'vcall' : 'call', 'Rappeler', v.id) : `<button class="follow" data-a="join" data-v="${c.id}">Rejoindre</button>`}</div>`;
  }).join('') || '<div class="empty"><span class="big-i">' + I('phone') + '</span><h3>Aucun appel pour le moment</h3><p class="mut">Appelez une personne ou tout un groupe.</p><button class="b sm" data-a="newcall">Démarrer un appel</button></div>';
}
function onCallBar() {
  const o = $('#oncall'); if (!o) return; const c = (S.calls || []).find(x => x.conversation_id === S.chat && !x.ended_at && x.live > 0);
  o.innerHTML = c && call?.id !== c.id ? `<div class="row onc">${I(c.video ? 'video' : 'phone')}<b class="grow">Appel en cours</b><button class="follow" data-a="join" data-v="${c.id}">Rejoindre</button></div>` : '';
}
// Sonnerie jouée par le navigateur, sans fichier audio.
let ac = null, ringer = null;
function ring(on, soft) {
  clearInterval(ringer); ringer = null; try { navigator.vibrate?.(0); } catch {} if (!on) return;
  const beep = () => { try { ac ||= new AudioContext(); ac.resume(); (soft ? [[440, 0, 1]] : [[660, 0, .22], [880, .26, .22], [660, .52, .22]]).forEach(([f, at, len]) => { const g = ac.createGain(), w = ac.createOscillator(), t = ac.currentTime + at; w.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(soft ? (call?.spk ? .3 : .12) : .2, t + .03); g.gain.setValueAtTime(soft ? (call?.spk ? .3 : .12) : .2, t + len - .05); g.gain.linearRampToValueAtTime(0, t + len); w.connect(g).connect(ac.destination); w.start(t); w.stop(t + len); }); if (!soft) navigator.vibrate?.([300, 150, 300]); } catch {} };
  beep(); ringer = setInterval(beep, soft ? 3500 : 2200);
}
/* Haut-parleur. Android : la sortie suit le « micro » choisi (haut-parleur, écouteur ou casque). iPhone : le web ne peut pas choisir la sortie, on amplifie la voix reçue. */
const SPK = {
  async find() {
    const l = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput'), by = r => l.find(d => r.test(d.label))?.deviceId;
    const ear = by(/earpiece|écouteur interne/i), loud = by(/speaker ?phone|haut-parleur/i), head = l.find(d => /bluetooth|wired|usb|casque/i.test(d.label))?.deviceId; return loud && (ear || head) ? { loud, ear, head } : null;
  },
  async set(on, quiet) {
    const me = call; if (!me?.room) return; const r = await this.find().catch(() => null); if (call !== me) return;
    if (r) { try { await me.room.switchActiveDevice('audioinput', on ? r.loud : r.head || r.ear, true); } catch { if (!quiet) toast('Impossible de changer la sortie du son'); return; } me.head = r.head; }
    else if (on) { ac ||= new AudioContext(); try { await Promise.race([ac.resume(), nap(1500)]); } catch {} ac.onstatechange = () => this.apply(); }
    if (call !== me) return; me.spk = on; me.boost = on && !r; this.apply(); controls(); if (!quiet) toast(on ? (r ? 'Haut-parleur activé' : 'Son amplifié') : r ? 'Haut-parleur désactivé' : 'Son normal');
  },
  // Si l'amplification s'arrête (appel reçu, veille), le son normal reprend : jamais de silence.
  apply() {
    const on = !!call?.boost && ac?.state === 'running';
    document.querySelectorAll('audio[data-call]').forEach(el => {
      if (on && !el.amp && el.srcObject) try { const s = ac.createMediaStreamSource(el.srcObject), g = ac.createGain(), c = ac.createDynamicsCompressor(); g.gain.value = 3; c.threshold.value = -6; c.ratio.value = 12; c.knee.value = 4; s.connect(g).connect(c).connect(ac.destination); el.amp = () => { s.disconnect(); c.disconnect(); el.amp = null; }; } catch {}
      if (!on) el.amp?.(); el.muted = !!el.amp;
    });
  },
};
navigator.mediaDevices?.addEventListener?.('devicechange', async () => { const me = call; if (!me?.room || me.spk === undefined || me.boost) return; const r = await SPK.find().catch(() => null); if (r && call === me && r.head !== me.head) SPK.set(r.head ? false : me.video, true); });
let lkJob = null;
const livekit = () => window.LivekitClient ? Promise.resolve(LivekitClient) : (lkJob ||= new Promise((ok, no) => { const e = document.createElement('script'); e.src = '/vendor/livekit-2.26.3.js'; e.onload = () => ok(LivekitClient); e.onerror = () => { lkJob = null; e.remove(); no({ message: 'fetch' }); }; document.head.append(e); }));
async function access(body) {
  const { data, error } = await sb.functions.invoke('appels', { body }); if (!error) return data;
  let msg; try { msg = (await error.context.json()).message; } catch {} throw error.context?.status === 400 && msg ? { code: '22023', message: msg } : { message: error.context?.status ? 'serveur' : 'fetch' };
}
function startCall(id, video) {
  if (call) return toast('Vous êtes déjà en appel'); $('#sheet').close();
  call = { conv: id, video, state: 'out' }; return enterCall({ conversation: id, video });
}
function joinCall(id, video) {
  const c = S.calls?.find(x => x.id === id); if (!c) return; if (call && call.id !== id) return toast('Vous êtes déjà en appel');
  clearTimeout(call?.timer); ring(false); call = { id, conv: c.conversation_id, video: video ?? c.video, state: 'live', mine: true }; return enterCall({ call: id });
}
async function enterCall(body) {
  const me = call; drawCall();
  // Si l'appel avait déjà commencé à sonner, il faut aussi le terminer côté serveur.
  const refused = async () => { const had = mem.get('micro') === 'oui'; mem.set('micro', null); if (had && !me.id) try { me.id = (await access(body)).call; } catch {} return close('Break a besoin du micro. Autorisez-le dans les réglages du navigateur.'); };
  const dead = () => call !== me, close = async t => { tracks.forEach(x => x.stop()); if (me.id) sb.rpc('leave_call', { p_call: me.id }).then(() => {}); if (!dead()) endCall(); if (t) toast(t); }; let tracks = [];
  try {
    const LK = await livekit(); if (dead()) return;
    // Micro déjà autorisé : on fait sonner tout de suite, pendant que la caméra démarre. Sinon, l'autorisation d'abord.
    const early = mem.get('micro') === 'oui' ? access(body) : null; early?.catch(() => {});
    try { tracks = await LK.createLocalTracks({ audio: true, video: me.video ? CAM : false }); }
    catch (e) { if (!me.video) return refused(); try { tracks = await LK.createLocalTracks({ audio: true, video: false }); toast('Caméra indisponible, appel en audio'); me.video = false; } catch { return refused(); } }
    if (dead()) return tracks.forEach(x => x.stop());
    mem.set('micro', 'oui'); const a = await (early || access(body)); me.id = a.call; if (dead()) return close();
    const room = me.room = new LK.Room({ adaptiveStream: true, dynacast: true }), E = LK.RoomEvent;
    const live = () => { if (dead()) return; if (room.remoteParticipants.size && me.state === 'out') { me.state = 'live'; wakeCall(); $('#call').classList.remove('rg'); ring(false); clearTimeout(me.timer); } if (room.remoteParticipants.size && !me.t0) me.t0 = Date.now(); tiles(); };
    [E.ParticipantConnected, E.TrackUnsubscribed, E.TrackMuted, E.TrackUnmuted, E.LocalTrackPublished, E.LocalTrackUnpublished, E.ActiveSpeakersChanged].forEach(x => room.on(x, live));
    room.on(E.TrackSubscribed, t => { if (t.kind === 'audio') { const el = t.attach(); el.dataset.call = 1; document.body.append(el); SPK.apply(); } live(); });
    room.on(E.TrackUnsubscribed, t => { if (t.kind === 'audio') t.detach().forEach(el => { el.amp?.(); el.remove(); }); });
    room.on(E.LocalTrackUnpublished, () => { if (!dead()) controls(); });
    room.on(E.ParticipantDisconnected, () => { if (dead()) return; if (conv(me.conv)?.kind !== 'group' && !room.remoteParticipants.size) { hangUp(); toast('Appel terminé'); } else live(); });
    room.on(E.Reconnecting, () => { if (!dead()) { me.weak = true; tiles(); } }); room.on(E.Reconnected, () => { if (!dead()) { me.weak = false; tiles(); } });
    room.on(E.AudioPlaybackStatusChanged, () => { if (!room.canPlaybackAudio && !dead()) toast('Touchez l’écran pour activer le son'); });
    room.on(E.Disconnected, why => { if (dead()) return; if (why === LK.DisconnectReason.DUPLICATE_IDENTITY) { endCall(); return toast('Appel repris sur un autre appareil'); } hangUp(); toast('Appel interrompu'); });
    await room.connect(a.url, a.token); if (dead()) { room.disconnect(); return close(); }
    for (const t of tracks) await room.localParticipant.publishTrack(t); if (dead()) return;
    if (me.state === 'out' && !room.remoteParticipants.size) { ring(true, true); me.timer = setTimeout(() => { if (!dead() && me.state === 'out') { hangUp(); toast('Pas de réponse'); } }, RING * 1000); }
    me.ping = setInterval(async () => { try { if (await run(sb.rpc('ping_call', { p_call: me.id })) === false && !dead()) { endCall(); toast('Appel terminé'); } } catch {} }, 20e3);
    controls(); live(); awake();
    // Comme au téléphone : haut-parleur en vidéo, écouteur en audio, casque s'il y en a un.
    if (matchMedia('(hover:none)').matches && me.spk === undefined) { const r = await SPK.find().catch(() => null); if (r && !dead()) await SPK.set(me.video && !r.head, true); }
  } catch (e) { const mine = !dead(); await close(); if (mine) toast(explain(e)); }
}
function hangUp() { const id = call?.id; endCall(); if (id) return run(sb.rpc('leave_call', { p_call: id })).then(loadCalls); }
function endCall() {
  const c = call; call = null; ring(false); if (!c) return; if (c.id && c.state !== 'in') unnote('a:' + c.id); clearTimeout(c.timer); clearInterval(c.ping); clearInterval(c.tick);
  c.room?.disconnect(); document.querySelectorAll('audio[data-call]').forEach(e => { e.amp?.(); e.remove(); }); $('#call').close(); $('#call').innerHTML = ''; awake(); onCallBar();
}
function drawCall() {
  const c = conv(call.conv), inc = call.state === 'in', g = c?.kind === 'group';
  $('#call').innerHTML = `<div id="tiles"></div><div class="hd"><span class="grow"><b class="cut" style="display:block;font-size:20px">${esc(c ? title(c) : 'Appel')}</b><span id="cs" role="status">${inc ? (call.video ? 'Appel vidéo entrant' : 'Appel audio entrant') + (g ? ' du groupe' : '') : 'Connexion…'}</span></span></div>
    <div class="mid" id="cmid">${c ? pic(c, 'av xxl') : ''}</div><div class="ctl" id="cctl">${inc ? `<button class="end" data-a="refuse" aria-label="Refuser">${I('phone-off')}</button>${call.video ? `<button data-a="acceptaudio" aria-label="Répondre sans caméra" title="Répondre sans caméra">${I('phone')}</button>` : ''}<button class="yes" data-a="${call.video ? 'accept' : 'acceptaudio'}" aria-label="Répondre">${I(call.video ? 'video' : 'phone')}</button>` : `<button class="end" data-a="hang" aria-label="Raccrocher">${I('phone-off')}</button>`}</div>`;
  $('#call').classList.toggle('rg', inc || call.state === 'out');
  if (!$('#call').open) $('#call').showModal();
  wakeCall(); if (!inc) { clearInterval(call.tick); call.tick = setInterval(callState, 1000); }
}
function controls() {
  const p = call?.room?.localParticipant; if (!p || !$('#cctl')) return; const touch = matchMedia('(hover:none)').matches;
  const b = (i, a, l, on) => `<button data-a="${a}" aria-label="${l}" title="${l}" aria-pressed="${!!on}">${I(i)}</button>`;
  $('#cctl').innerHTML = b(p.isMicrophoneEnabled ? 'mic' : 'mic-off', 'cmic', p.isMicrophoneEnabled ? 'Couper le micro' : 'Activer le micro', !p.isMicrophoneEnabled) + b(p.isCameraEnabled ? 'video' : 'video-off', 'ccam', p.isCameraEnabled ? 'Couper la caméra' : 'Activer la caméra', !p.isCameraEnabled)
    + (touch ? b('volume-2', 'cspk', call.spk ? 'Couper le haut-parleur' : 'Activer le haut-parleur', call.spk) : '') + (touch && p.isCameraEnabled ? b('camera', 'cflip', 'Changer de caméra') : '') + (!touch && navigator.mediaDevices?.getDisplayMedia ? b('screen-share', 'cshare', p.isScreenShareEnabled ? 'Arrêter le partage' : 'Partager l’écran', p.isScreenShareEnabled) : '') + `<button class="end" data-a="hang" aria-label="Raccrocher">${I('phone-off')}</button>`;
}
function callState() {
  const o = $('#cs'); if (!o || !call || call.state === 'in') return; const n = call.room?.remoteParticipants.size || 0;
  const t = call.weak ? 'Reconnexion…' : n ? clock(Math.floor((Date.now() - call.t0) / 1000)) : call.room?.state !== 'connected' ? 'Connexion…' : call.state === 'out' ? 'Ça sonne…' : 'En attente des autres';
  if (o.textContent !== t) o.textContent = t; o.setAttribute('aria-live', n ? 'off' : 'polite');
}
// Une vignette par personne (et par écran partagé). Les vidéos ne sont jamais déplacées, sinon elles se figent.
function tiles() {
  const box = $('#tiles'), room = call?.room; if (!box || !room) return;
  const all = [...room.remoteParticipants.values(), room.localParticipant], want = [];
  all.forEach(p => { const me = p === room.localParticipant, scr = p.getTrackPublication('screen_share'); want.push({ k: p.identity, p, me, pub: p.getTrackPublication('camera') }); if (scr?.track && !me) want.push({ k: p.identity + ':ecran', p, pub: scr, scr: true }); });
  const remote = room.remoteParticipants.size, one = want.filter(w => !w.me).length <= 1; box.className = one ? 'one' : 'many'; $('#cmid').hidden = remote > 0 && !!$('#cmid');
  const keep = new Set(want.map(w => w.k)); [...box.children].forEach(f => { if (!keep.has(f.dataset.k)) f.remove(); });
  want.forEach(w => {
    let f = [...box.children].find(x => x.dataset.k === w.k); const u = people(call.conv).find(x => x.id === w.p.identity) || { name: w.p.name || 'Membre' };
    if (!f) { f = document.createElement('figure'); f.dataset.k = w.k; f.innerHTML = `<div class="face">${av(u.name, u.avatar_url, w.p.identity, 'av xxl')}</div><figcaption></figcaption>`; box.append(f); }
    const t = w.pub && !w.pub.isMuted ? w.pub.track : null; let v = f.querySelector('video');
    if (v && (!t || v.dataset.sid !== t.sid)) { v.remove(); v = null; } if (t && !v) { v = t.attach(); v.dataset.sid = t.sid; v.muted = true; f.prepend(v); }
    f.className = [w.me ? 'me' : '', w.scr ? 'scr' : '', w.me && !call.back ? 'mirror' : '', w.p.isSpeaking && !w.scr ? 'talk' : ''].join(' ');
    const cap = `${esc(w.me ? 'Vous' : u.name)}${w.scr ? ', écran' : ''}${!w.scr && !w.p.isMicrophoneEnabled ? I('mic-off') : ''}`; const c = f.querySelector('figcaption'); if (c.dataset.h !== cap) { c.dataset.h = cap; c.innerHTML = cap; }
  });
  callState();
}
// Le geste « retour » du téléphone ne doit fermer ni un appel, ni le verrou.
['#call', '#lock'].forEach(k => { $(k).addEventListener('cancel', e => e.preventDefault()); $(k).addEventListener('close', () => { if ((k === '#call' && call) || (k === '#lock' && LOCK.on)) setTimeout(() => { if (!$(k).open) $(k).showModal(); }, 0); }); });
let calmT; const wakeCall = () => { const o = $('#call'); o.classList.remove('calm'); clearTimeout(calmT); calmT = setTimeout(() => { if (call && call.state === 'live' && o.querySelector('#tiles figure:not(.me) video')) o.classList.add('calm'); }, 4500); };
$('#call').addEventListener('pointerdown', wakeCall); $('#call').addEventListener('pointermove', e => { if (e.pointerType === 'mouse') wakeCall(); });
$('#call').addEventListener('click', () => call?.room?.startAudio?.().catch(() => {}).then(() => SPK.apply()));
addEventListener('pagehide', () => { if (call?.room && call.id) fetch(CONFIG.url + '/rest/v1/rpc/leave_call', { method: 'POST', keepalive: true, headers: { apikey: CONFIG.key, Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_call: call.id }) }); });

/* ---------- Fenêtres ---------- */
const sheet = (t, h) => { $('#sheet').innerHTML = `<div><div class="row"><h2 class="grow">${t}</h2>${ib('x', 'close', 'Fermer')}</div>${h}</div>`; if (!$('#sheet').open) $('#sheet').showModal(); };
let picked = new Map();
const pickList = () => { const m = new Map(contacts().map(p => [p.id, p])); picked.forEach((p, k) => m.set(k, p)); return [...m.values()].map(p => `<label class="opt" style="display:flex">${av(p.name, p.avatar_url, p.id)}<span class="grow cut">${esc(p.name)}</span><input type="checkbox" value="${p.id}" ${picked.has(p.id) ? 'checked' : ''}></label>`).join('') || '<p class="mut">Ajoutez des personnes avec leur identifiant.</p>'; };
const finder = (f, l) => `<form data-f="${f}" class="row"><input id="fh" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="Identifiant, par exemple @awa_kone" aria-label="Identifiant"><button class="b sm">${l}</button></form>`;
const COLORS = [['#2B2FC2', 'Majorelle'], ['#E0315B', 'Hibiscus'], ['#17695A', 'Forêt'], ['#A14600', 'Terre'], ['#0B5566', 'Lagune'], ['#76298A', 'Orchidée'], ['#C73A26', 'Corail'], ['#43133B', 'Aubergine'], ['#1F5FA8', 'Océan'], ['#4B2E20', 'Café'], ['#7A5B00', 'Ocre'], ['#22262F', 'Encre']];
const FONTS = [['unbounded', 'Ronde'], ['figtree', 'Simple'], ['caveat', 'Écrite'], ['playfair-display', 'Élégante'], ['bebas-neue', 'Affiche'], ['pacifico', 'Vacances'], ['permanent-marker', 'Feutre'], ['abril-fatface', 'Magazine'], ['dancing-script', 'Romance'], ['comfortaa', 'Douce'], ['space-mono', 'Machine']];
const face = f => FONTS.some(x => x[0] === f) ? `font-family:${f === 'unbounded' ? 'Unbounded' : f === 'figtree' ? 'Figtree' : f},Figtree,sans-serif;${['caveat', 'dancing-script'].includes(f) ? 'font-size:1.45em;' : f === 'bebas-neue' ? 'font-size:1.35em;' : ''}` : '';
const chanForm = (f, b, c = {}) => `<form data-f="${f}">${c.id ? photoBlock('chan', c.name, c.avatar_url, c.id) : ''}<label>Nom du canal<input id="kn" maxlength="50" placeholder="Actualités du quartier" value="${esc(draft?.kn ?? c.name)}"></label><label>Description<input id="kd" maxlength="300" placeholder="De quoi parlez-vous ?" value="${esc(draft?.kd ?? c.description)}"></label><button class="b">${b}</button></form>`;
const sheets = {
  newstory: () => { sheet('Nouveau statut', `<form data-f="story"><div style="font-size:24px;display:grid"><textarea id="sx" class="prev" maxlength="180" aria-label="Texte du statut" placeholder="Quoi de neuf ?" style="background:${color};${face(police)}"></textarea></div><div class="fonts" role="group" aria-label="Police">${FONTS.map(([f, n]) => `<button type="button" data-a="police" data-v="${f}" aria-pressed="${f === police}" style="${face(f).replace(/font-size:[^;]+;/, '')}">${n}</button>`).join('')}</div><div class="sw" role="group" aria-label="Couleur">${COLORS.map(([c, n]) => `<button type="button" data-a="color" data-v="${c}" style="background:${c}" aria-label="${n}" aria-pressed="${c === color}"></button>`).join('')}</div><div class="row"><button type="button" class="b alt sm" data-a="emoji" data-v="sx">${I('smile')} Émojis</button><button type="button" class="b alt sm" data-a="storyfile">${I('image')} Photo ou vidéo</button></div><div id="emosx"></div><button class="b">Publier pour 24 heures</button></form><p class="s mut">Visible par les personnes à qui vous avez écrit ou dont vous avez ouvert la discussion.</p>`); },
  newcall: () => sheet('Nouvel appel', S.convs.length ? `<div>${S.convs.map(c => `<div class="opt">${pic(c)}<b class="grow cut">${esc(title(c))}</b>${ib('phone', 'call', 'Appel audio', c.id)}${ib('video', 'vcall', 'Appel vidéo', c.id)}</div>`).join('')}</div>` : '<p class="mut">Ouvrez d’abord une discussion avec la personne à appeler.</p><button class="b" data-a="new">Nouvelle discussion</button>'),
  newchan: () => { draft = null; sheet('Nouveau canal', `${chanForm('channel', 'Créer le canal')}<p class="s mut">Vous seul publiez. Un canal est public : toute personne inscrite sur Break peut le trouver et le lire. Vous pourrez ajouter une photo juste après.</p>`); },
  chaninfo: () => { const c = chanOf(S.chan); sheet('Canal', `<div class="center">${bigAv(c.name, c.avatar_url, c.id)}<h2>${esc(c.name)} ${ofc(c)}</h2><p class="mut">${subs(c)}</p></div><div>${chanExtra(c)}<button class="opt" data-a="chanlink">${I('user-plus')}<b>Copier le lien du canal</b></button>${c.mine ? `<button class="opt" data-a="editchan">${I('settings')}<b>Modifier le canal</b></button><button class="opt miss" data-a="delchan">${I('x')}<b>Supprimer le canal</b></button>` : `<button class="opt miss" data-a="signaler" data-v="channel|${c.id}">${I('flag')}<b>Signaler ce canal</b></button>`}</div>`); },
  editchan: again => { if (again !== true) draft = null; sheet('Modifier le canal', chanForm('savechan', 'Enregistrer', chanOf(S.chan)) + (chanOf(S.chan)?.official === 'yes' ? '<p class="s mut">Tout changement de nom, de photo ou de description retire le badge officiel jusqu’à un nouvel examen.</p>' : '')); },
  editgroup: again => { if (again !== true) draft = null; const c = conv(S.chat); sheet('Modifier le groupe', `<form data-f="savegroup">${photoBlock('group', c.name, c.avatar_url, c.id)}<label>Nom du groupe<input id="gn2" maxlength="50" value="${esc(draft?.gn2 ?? c.name)}"></label><button class="b">Enregistrer</button></form>`); },
  delchan: () => sheet('Supprimer ce canal ?', '<p>Toutes ses publications seront effacées pour tout le monde. C’est définitif.</p><button class="b" data-a="delchanok">Supprimer le canal</button><button class="b alt" data-a="close">Garder le canal</button>'),
  delpost: id => sheet('Supprimer cette publication ?', `<p>Elle disparaîtra pour tous vos abonnés.</p><button class="b" data-a="delpostok" data-v="${esc(id)}">Supprimer</button><button class="b alt" data-a="close">Garder</button>`),
  new: () => sheet('Nouvelle discussion', `${finder('find', 'Chercher')}<div id="found"></div><button class="opt" data-a="contacts">${I('book-user')}<b>Chercher dans mes contacts</b></button><button class="opt" data-a="newgroup">${I('users')}<b>Nouveau groupe</b></button><button class="opt" data-a="copy">${I('user-plus')}<b>Copier mon lien d’invitation</b></button>${contacts().length ? `<h3>Vos contacts</h3><div>${contacts().map(p => `<button class="opt" data-a="direct" data-v="${p.id}">${av(p.name, p.avatar_url, p.id)}<b class="cut">${esc(p.name)}</b></button>`).join('')}</div>` : ''}`),
  newgroup: () => { picked = new Map(); sheet('Nouveau groupe', `<label>Nom du groupe<input id="gn" maxlength="50" placeholder="Voyage de juillet"></label><h3>Qui en fait partie ?</h3>${finder('pick', 'Ajouter')}<div id="pk" style="max-height:32dvh;overflow:auto">${pickList()}</div><button class="b" data-a="creategroup">Créer le groupe</button>`); },
  info: () => {
    const c = conv(S.chat), l = people(c.id), adm = l.find(p => p.id === S.me.id)?.role === 'admin', g = c.kind === 'group';
    sheet(g ? 'Infos du groupe' : 'Infos du contact', `<div class="center">${bigAv(title(c), g ? c.avatar_url : other(c.id)?.avatar_url, g ? c.id : other(c.id)?.id || c.id)}<h2>${esc(title(c))}</h2><p class="mut">${g ? l.length + (l.length > 1 ? ' membres' : ' membre') : other(c.id) ? '@' + esc(other(c.id).handle) : ''}</p>${!g && other(c.id)?.about ? `<p>${esc(other(c.id).about)}</p>` : ''}</div>
      ${g && adm ? finder('addmember', 'Ajouter') : ''}${g ? `<div>${l.map(p => `<div class="opt">${av(p.name, p.avatar_url, p.id)}<span class="grow"><b class="cut" style="display:block">${esc(p.name)}${p.id === S.me.id ? ' (vous)' : ''}</b>${p.role === 'admin' ? '<span class="s mut">Administrateur</span>' : ''}</span>${p.id !== S.me.id ? ib('message-circle', 'direct', 'Écrire', p.id) + ib('flag', 'signaler', 'Signaler', 'user|' + p.id) + (adm ? ib('shield', 'grole', p.role === 'admin' ? 'Retirer des administrateurs' : 'Nommer administrateur', p.id) + ib('x', 'kick', 'Retirer du groupe', p.id) : '') : ''}</div>`).join('')}</div>` : ''}
      ${g && adm ? `<button class="opt" data-a="editgroup">${I('settings')}<b>Modifier le nom et la photo</b></button><button class="opt" data-a="ginv">${I('link')}<b>Lien et code QR d’invitation</b></button>` : ''}<button class="opt" data-a="fond" data-v="${c.id}">${I('image')}<b>Fond et couleur des bulles</b></button><button class="opt" data-a="crypt">${I('lock')}<b>Chiffrement</b></button>${!g || adm ? `<button class="opt" data-a="ttl">${I('timer')}<span class="grow"><b style="display:block">Messages éphémères</b><span class="s mut">${ttlName(GX.ttl.get(c.id))}</span></span></button>` : GX.ttl.get(c.id) ? `<p class="s mut" style="padding:6px 10px">Messages éphémères : ${ttlName(GX.ttl.get(c.id))}</p>` : ''}<button class="opt" data-a="mute">${I(c.muted ? 'bell' : 'bell-off')}<b>${c.muted ? 'Réactiver les notifications' : 'Mettre en sourdine'}</b></button><button class="opt miss" data-a="clearconv">${I('trash-2')}<b>Effacer la discussion de mon côté</b></button>${g ? `<button class="opt miss" data-a="leave">${I('log-out')}<b>Quitter le groupe</b></button>` : other(c.id) ? `${S.blocks.some(x => x.id === other(c.id).id) ? `<button class="opt" data-a="unblock" data-v="${other(c.id).id}">${I('ban')}<b>Débloquer</b></button>` : `<button class="opt miss" data-a="block" data-v="${other(c.id).id}">${I('ban')}<b>Bloquer</b></button>`}<button class="opt miss" data-a="signaler" data-v="user|${other(c.id).id}">${I('flag')}<b>Signaler</b></button>` : ''}`);
  },
  act: id => { const m = S.msgs.get(S.chat)?.find(x => x.id === id); if (!m) return; const mine = m.reactions?.find(r => r.user_id === S.me.id)?.emoji;
    sheet('Message', `<div class="emo">${['👍', '❤️', '😂', '😮', '😢', '🙏'].concat(mine && !['👍', '❤️', '😂', '😮', '😢', '🙏'].includes(mine) ? [mine] : []).slice(-6).map(e => `<button data-a="react" data-v="${id}|${e}" aria-pressed="${e === mine}">${e}</button>`).join('')}<button data-a="morereact" data-v="${id}" aria-label="Plus d’émojis">${I('plus')}</button></div><div><button class="opt" data-a="reply" data-v="${id}">${I('reply')}<b>Répondre</b></button>${m.file_path ? `<button class="opt" data-a="download" data-v="${id}">${I('download')}<b>${apple ? 'Enregistrer' : 'Télécharger'}</b></button>` : ''}${m.body ? `<button class="opt" data-a="copymsg" data-v="${id}">${I('type')}<b>Copier le texte</b></button>` : ''}${!m.deleted_at && (conv(S.chat)?.kind !== 'group' || people(S.chat).find(p => p.id === S.me.id)?.role === 'admin') ? `<button class="opt" data-a="pin" data-v="${id}">${I('pin')}<b>${GX.pin.get(S.chat) === id ? 'Retirer l’épingle' : 'Épingler en haut de la discussion'}</b></button>` : ''}<button class="opt miss" data-a="hidemsg" data-v="${id}">${I('x')}<b>Supprimer pour moi</b></button>${m.sender_id === S.me.id ? `<button class="opt miss" data-a="del" data-v="${id}">${I('x')}<b>Supprimer pour tout le monde</b></button>` : `<button class="opt miss" data-a="signaler" data-v="message|${id}">${I('flag')}<b>Signaler</b></button>`}</div>`); },
  edit: () => { draft = null; sheet('Modifier mon profil', profileForm('Enregistrer')); },
  async crypt() {
    const c = conv(S.chat); if (!c) return; sheet('Chiffrement', '<p class="mut" role="status">Chargement…</p>'); const x = await E2E.state(c.id, true).catch(() => null), on = () => $('#sheet').open && $('#sheet h2')?.textContent === 'Chiffrement'; if (!on()) return;
    const wait = x && !x.ek && !x.ready ? people(c.id).filter(p => !x.devices.some(d => d.user_id === p.id)).map(p => p.name.split(' ')[0]) : [], code = x && (x.ek || x.ready) ? await CLE.digits(x.devices) : null; if (!on()) return;
    sheet('Chiffrement', !x ? '<p>Vérifiez votre réseau, puis réessayez.</p>' : !code ? `<p>Cette discussion n’est pas encore chiffrée. Elle le sera quand ${wait.length > 3 ? wait.length + ' personnes auront' : esc(wait.join(', ')) + (wait.length > 1 ? ' auront' : ' aura')} ouvert la nouvelle version de Break.</p>` : `<p>Les <b>messages, photos, vidéos, vocaux et fichiers</b> sont chiffrés sur votre appareil. Seules les personnes de la discussion peuvent les ouvrir, pas même Break.</p><p class="mut">Les appels, les statuts et ce qui a été envoyé avant cette protection ne sont pas chiffrés de cette façon.</p><h3>Code de sécurité</h3><p class="code">${code.join(' ')}</p><p class="s mut">Comparez-le de vive voix. S’il est identique des deux côtés, personne ne s’est glissé entre vous. Il change quand quelqu’un ajoute un appareil.</p><h3>Appareils</h3>${people(c.id).map(p => { const n = x.devices.filter(d => d.user_id === p.id).length; return `<div class="row">${av(p.name, p.avatar_url, p.id)}<b class="grow cut">${p.id === S.me.id ? 'Vous' : esc(p.name)}</b><span class="mut">${n ? n + (n > 1 ? ' appareils' : ' appareil') : 'Aucun'}</span></div>`; }).join('')}`);
  },
  async devices() {
    sheet('Mes appareils', '<p class="mut" role="status">Chargement…</p>'); const d = await E2E.init(), l = await run(sb.rpc('my_devices')); if (!$('#sheet').open || $('#sheet h2')?.textContent !== 'Mes appareils') return;
    sheet('Mes appareils', `<p>Chaque appareil garde sa propre clé, sans copie de secours. Un nouvel appareil ne peut pas lire les messages chiffrés avant son arrivée.</p>${l.map(x => `<div class="row"><span class="ib">${I('smartphone')}</span><span class="grow"><b>${esc(x.label)}</b><span class="s mut" style="display:block">${x.id === d.dev ? 'Cet appareil' : 'Vu ' + ago(x.seen_at).toLowerCase()}</span></span></div>`).join('')}${l.length > 1 ? '<button class="b alt" data-a="cutothers">Déconnecter les autres appareils</button><p class="s mut">À faire si vous avez perdu un téléphone. Cela peut prendre jusqu’à une heure.</p>' : ''}`);
  },
  arcity: () => { sheet('Choisir une ville', `<form data-f="arcity" class="row"><input id="acq" placeholder="Ville ou adresse" aria-label="Ville ou adresse" autocomplete="off"><button class="b sm">Chercher</button></form><div id="acr"></div>${AR.pos?.city || !AR.pos ? `<button class="opt" data-a="arpos">${I('locate-fixed')}<b>Utiliser ma position</b></button>` : ''}`); $('#acq').focus(); },
  ev(id) {
    const e = AR.evs?.find(x => x.id === id); if (!e) return; const own = e.user_id === S.me.id;
    sheet(esc(e.title), `${e.img ? `<img class="evi" src="${esc(e.img)}" alt="" referrerpolicy="no-referrer">` : ''}<div class="evl"><div>${I('calendar-days')}<span><b>${evDay(e.starts_at)}</b>${new Date(e.starts_at) < new Date() ? `, en ce moment${e.ends_at ? `, jusqu’à ${evDay(e.ends_at) === 'Aujourd’hui' ? hm(e.ends_at) : evDay(e.ends_at).toLowerCase()}` : ''}` : `, ${hm(e.starts_at)}`}</span></div><div>${I('map-pin')}<span><b>${esc(e.place)}</b>${e.address ? `<span class="mut" style="display:block">${esc(e.address)}</span>` : ''}<span class="mut" style="display:block">${kmText(e.km)}</span></span></div>${e.price ? `<div>${I('ticket')}<span>${esc(e.price)}</span></div>` : ''}${e.ours ? `<div>${I('users')}<span>${e.going > 0 ? `${e.going} ${e.going > 1 ? 'personnes y vont' : 'personne y va'}` : 'Personne pour l’instant'}${e.friends?.length ? `, dont ${esc(e.friends.map(n => n.split(' ')[0]).join(', '))}` : ''}</span></div>` : ''}</div>
      <a class="b" href="${wayTo(e)}" target="_blank" rel="noopener">${I('navigation')}Itinéraire</a><div class="two-b">${e.ours && !own ? `<button class="b ${e.mine ? '' : 'alt'}" data-a="evgo" data-v="${e.id}" aria-pressed="${e.mine}">${I(e.mine ? 'check' : 'plus')}${e.mine ? 'J’y vais' : 'Je participe'}</button>` : ''}<button class="b alt" data-a="evsend" data-v="${esc(e.id)}">${I('send')}Proposer à un proche</button></div>${e.details ? `<p class="tx">${linkify(e.details)}</p>` : ''}${e.link ? `<a class="opt" href="${esc(e.link)}" target="_blank" rel="noopener">${I('info')}<b>Voir la page de l’événement</b></a>` : ''}${e.ours ? own ? `<button class="opt miss" data-a="evdel" data-v="${e.id}">${I('trash-2')}<b>Supprimer mon événement</b></button>` : `<button class="opt miss" data-a="signaler" data-v="event|${e.id}">${I('flag')}<b>Signaler</b></button>` : ''}`);
  },
  evsend: id => { const l = S.convs.filter(c => c.kind === 'group' || other(c.id)); sheet('Proposer à un proche', l.length ? l.map(c => `<button class="opt" data-a="evto" data-v="${c.id}|${esc(id)}">${pic(c)}<b class="cut">${esc(title(c))}</b></button>`).join('') : '<p class="mut">Commencez d’abord une discussion.</p>'); },
  evnew: () => { spot = null; const d = new Date(Date.now() + 864e5); d.setHours(19, 0, 0, 0); const loc = x => new Date(x - x.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); sheet('Proposer un événement', `<form data-f="event"><label>Titre<input id="evt" maxlength="80" placeholder="Match de foot au parc"></label><div class="two-f"><label>Quand<input id="evq" type="datetime-local" value="${loc(d)}" min="${loc(new Date())}"></label><label>Type<select id="evk">${Object.entries(KINDS).map(([k, n]) => `<option value="${k}" ${k === 'autre' ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div><label>Lieu<span class="row"><input id="evp" maxlength="160" placeholder="Adresse ou nom du lieu" autocomplete="off"><button type="button" class="b sm alt" data-a="evfind">Trouver</button></span></label><div id="evr"></div>${AR.pos && !AR.pos.city ? `<button type="button" class="opt" data-a="evhere">${I('locate-fixed')}<b>C’est là où je suis</b></button>` : ''}<label>Détails<textarea id="evx" rows="3" maxlength="1000" placeholder="Facultatif"></textarea></label><button class="b">Publier</button><p class="s mut">Visible par les membres de Break à moins de 30 km. Donnez un lieu public, pas votre domicile.</p></form>`); },
  pz() {
    const p = S.pause; if (!p) return toast('La première pause arrive bientôt'); const n = p.friends.length;
    const head = `<div class="pz"><p class="pzq">${esc(p.question)}</p>${p.streak > 1 ? `<p class="s mut">${p.streak} pauses de suite. Continuez demain !</p>` : ''}`;
    if (!p.answered) { sheet('Pause du jour', head + `${pzPic ? `<div class="pzp"><img src="${pzPic.url}" alt="Votre photo">${ib('x', 'pznopic', 'Retirer la photo')}</div>` : ''}<textarea id="pzt" maxlength="500" rows="2" placeholder="${p.photo ? 'Ajoutez quelques mots, si vous voulez' : 'Votre réponse'}" aria-label="Votre réponse">${esc(pzTxt)}</textarea><button class="b ${p.photo && !pzPic ? '' : 'alt'}" data-a="pzpic">${I('camera')} ${pzPic ? 'Changer la photo' : 'Ajouter une photo'}</button><button class="b" data-a="pzsend">Répondre</button>
      <p class="s mut">${n ? `${faces(p.friends)} ${n === 1 ? esc(p.friends[0].name.split(' ')[0]) + ' a déjà répondu' : n + ' proches ont déjà répondu'}. ` : ''}Vous verrez les réponses de vos proches après la vôtre.</p></div>`); $('#pzt').oninput = e => { pzTxt = e.target.value; }; return; }
    sheet('Pause du jour', head + [...p.answers].sort((a, b) => (a.user_id === S.me.id) - (b.user_id === S.me.id)).map(a => { const me = a.user_id === S.me.id, u = urls.get(a.file_path)?.url; return `<article class="pza"><div class="row">${av(a.name, a.avatar_url, a.user_id)}<span class="grow"><b class="cut" style="display:block">${me ? 'Vous' : esc(a.name)}</b><span class="s mut">${ago(a.created_at)}</span></span>${me ? ib('trash-2', 'pzdel', 'Supprimer ma réponse', a.id) : ib('flag', 'signaler', 'Signaler', 'pause|' + a.id)}</div>${a.file_path ? (u ? `<img src="${esc(u)}" alt="Photo de ${esc(a.name)}" style="aspect-ratio:${Math.min(1.6, Math.max(.7, a.file_w / a.file_h)).toFixed(3)}">` : '<span class="ph"></span>') : ''}${a.body ? `<p class="tx">${linkify(a.body)}</p>` : ''}<div class="row">${me ? (a.likes ? `<span class="like" aria-label="${a.likes} j’aime">${I('heart')}${a.likes}</span>` : '') : `<button class="like" data-a="pzlike" data-v="${a.id}" aria-pressed="${a.liked}" aria-label="J’aime">${I('heart')}${a.likes || ''}</button><button class="like" data-a="direct" data-v="${a.user_id}">${I('message-circle')}Écrire</button>`}</div></article>`; }).join('') + (n ? '' : `<p class="mut">Vos proches n’ont pas encore répondu. Invitez-les à faire une pause avec vous.</p><button class="b alt" data-a="copy">Copier mon lien d’invitation</button>`) + '</div>');
    const need = p.answers.filter(a => a.file_path && !urls.get(a.file_path)?.url).map(a => [a.file_path, true]); if (need.length) sign(need).then(() => { if ($('#sheet .pz') && need.some(([x]) => urls.get(x)?.url)) sheets.pz(); });
  },
  notifs: () => sheet('Notifications', `<label class="opt" style="display:flex"><span class="grow">Pause du jour<span class="s mut" style="display:block;font-weight:400">Une question par jour, à une heure surprise.</span></span><input type="checkbox" id="ppause" ${S.set.pause === false ? '' : 'checked'}></label><label class="opt" style="display:flex"><span class="grow">Afficher le texte des messages<span class="s mut" style="display:block;font-weight:400">Sinon, seul le nom de la personne apparaît.</span></span><input type="checkbox" id="ptext" ${mem.get('notif-texte') === 'oui' ? 'checked' : ''}></label>${apple ? '<p class="s mut">L’iPhone ajoute toujours « from Break » sous le nom. Break ne peut pas le retirer.</p>' : ''}<button class="b alt" data-a="pushoff">Désactiver sur cet appareil</button>`),
  fond(k) { const f = fonds(), one = k !== 'all', now = f[k] || (one ? '' : 'motif'), [gv, gk] = fondOf(); const tile = (v, n, fd = v, src = k) => `<button data-a="setfond" data-v="${k}|${v}" aria-pressed="${v === now}"><span class="fp" data-fd="${fd}" data-k="${src}"><i></i><i></i></span>${n}</button>`;
    const chips = (w, t) => { const c = f[w + '|' + k] || (one ? '' : 'theme'), b = (v, n, cls = '') => `<button class="${cls}" data-a="setbulle" data-v="${w}|${k}|${v}" aria-pressed="${v === c}" ${cls ? '' : `data-bme="${v}" aria-label="${n}" title="${n}"`}>${cls ? n : ''}</button>`; return `<h3>${t}</h3><div class="bulles" role="group" aria-label="${t}">${one ? b('', 'Comme partout', 'txt') : ''}${b('theme', 'Thème', 'txt')}${BULLES.map(([v, n]) => b(v, n)).join('')}</div>`; };
    sheet('Fond et bulles', `<p class="mut">${one ? 'Pour cette discussion seulement.' : 'Pour toutes vos discussions, sauf celles que vous avez réglées à part.'} Vous seul le voyez, sur cet appareil.</p><div class="apercu" aria-hidden="true"><div class="m first">Coucou, ça va ?<div class="h">10:24</div></div><div class="m me first">Très bien, et toi ?<div class="h">10:25 <span class="read">${I('check-check')}</span></div></div></div>
      ${chips('me', 'Vos messages')}${chips('ot', 'Messages reçus')}<h3>Fond d’écran</h3><button class="b" data-a="fondphoto" data-v="${k}">${now === 'perso' ? 'Changer de photo' : 'Choisir une de vos photos'}</button><div class="fonds">${one ? tile('', 'Comme partout', gv, gk) : ''}${now === 'perso' ? tile('perso', 'Votre photo') : ''}${FONDS.map(([v, n]) => tile(v, n)).join('')}</div>`);
    const id = one ? k : null, a = $('#sheet .apercu'); dress(a, ...fondOf(id)); [a, ...document.querySelectorAll('.fp')].forEach(o => bubbles(o, id)); document.querySelectorAll('.fp[data-fd=perso]').forEach(o => dress(o, 'perso', o.dataset.k)); },
  look: () => { const t = mem.get('theme') || 'majorelle', m = mem.get('mode') || 'auto'; sheet('Apparence', `<div class="seg" role="group" aria-label="Luminosité">${[['auto', 'Auto'], ['clair', 'Clair'], ['sombre', 'Sombre']].map(([k, n]) => `<button data-a="mode" data-v="${k}" aria-pressed="${k === m}">${n}</button>`).join('')}</div><div class="themes">${THEMES.map(([k, n, au, act]) => `<button data-a="theme" data-v="${k}" aria-pressed="${k === t}"><span style="background:${au === '#000000' ? '#1D1A2B' : au}"><i style="background:${act}"></i></span>${n}</button>`).join('')}</div><button class="opt" data-a="fond" data-v="all">${I('image')}<b>Fond et couleur des bulles</b></button>`); },
  about: () => sheet('À propos de Break', `<div class="center"><img src="/icons/icon.svg" alt="" width="84" height="84"><h2>Break</h2></div><p>Les photos de Break sont de vraies photos, fournies par Freepik. Les icônes viennent de Lucide et les émojis de votre appareil.</p><p>Carte : © les contributeurs d’OpenStreetMap, affichée avec Leaflet. Événements publics : OpenAgenda, données ouvertes publiées par Opendatasoft. Recherche d’adresses : Photon.</p><a class="b alt" href="/confidentialite/">Lire la page de confidentialité</a>`),
  blocked: () => sheet('Personnes bloquées', S.blocks.map(p => `<div class="opt">${av(p.name, p.avatar_url, p.id)}<b class="grow cut">${esc(p.name)}</b><button class="follow" data-a="unblock" data-v="${p.id}">Débloquer</button></div>`).join('') || '<p class="mut">Vous n’avez bloqué personne. Pour bloquer quelqu’un, ouvrez sa discussion et touchez son nom.</p>'),
  install: () => sheet('Installer Break', `<div class="row"><img src="/icons/icon.svg" alt="" width="72" height="72"><p class="grow">L’icône s’ajoute à votre écran d’accueil et Break s’ouvre en plein écran.</p></div>${installer ? '<button class="b" data-a="doinstall">Installer maintenant</button>' : ''}<p><b>Android et ordinateur.</b> Dans Chrome ou Edge, ouvrez le menu du navigateur et choisissez Installer.</p><p><b>iPhone.</b> Dans Safari, touchez Partager puis Sur l’écran d’accueil.</p>`),
};

/* ---------- Actions ---------- */
const msgOf = id => (S.tab === 'channels' ? S.posts.get(S.chan) : S.msgs.get(S.chat))?.find(x => x.id === id);
const drop = async m => { if (m.file_path) await (m.file_r2 ? r2('remove', { path: m.file_path }).catch(e => { if (e.status !== 404) throw e; }) : run(box.remove([m.file_path, m.file_path + '.jpg']))); };
const lookup = async () => { const v = $('#fh').value.trim(); if (!v) { $('#fh').focus(); return null; } const [p] = await run(sb.rpc('find_profile', { p_handle: v })); if (!p) throw { code: 'P0002', message: 'Personne ne porte cet identifiant' }; if (p.id === S.me.id) throw { code: 'P0002', message: 'C’est votre propre identifiant' }; return p; };
const copy = async (t, ok) => { try { await navigator.clipboard.writeText(t); toast(ok); } catch { sheet('À copier', `<input readonly value="${esc(t)}" aria-label="Texte à copier">`); $('#sheet input').select(); } };
const A = {
  ...sheets, close: () => $('#sheet').close(),
  step(v) { step = v; auth(); $('#auth input')?.focus(); },
  retry() { providers = null; auth(); loadProviders(); sb.auth.getSession().then(({ data }) => data.session && signedIn(data.session.user.id)); },
  async google() { await run(sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/' } })); },
  armap() { S.map = true; draw(); }, arkm(v) { AR.km = +v; mem.set('rayon', v); AR.evs = null; loadAround(); }, arwhen(v) { AR.when = v; aroundList(); pins(); }, arload: () => loadAround(),
  async arpos() { const p = await locate(); mem.set('position', 'oui'); AR.pos = p; AR.evs = null; $('#sheet').close(); loadAround(); pane(); },
  arpick(i) { const x = found2[i]; AR.pos = { lat: x.lat, lon: x.lon, city: x.name }; AR.evs = null; $('#sheet').close(); loadAround(); pane(); },
  async arshare() { mem.set('partage', 'oui'); toast('Vos proches peuvent voir votre distance'); await loadAround(); }, async arstop() { mem.set('partage', null); await run(sb.rpc('stop_position')); AR.friends = null; aroundList(); toast('Position plus partagée'); },
  async evfind() { const q = $('#evp').value.trim(); if (q.length < 3) return toast('Écrivez une adresse ou un lieu'); found2 = await places(q); $('#evr').innerHTML = found2.length ? found2.map((x, i) => `<button type="button" class="opt" data-a="evspot" data-v="${i}">${I('map-pin')}<span class="grow"><b>${esc(x.name)}</b><span class="s mut" style="display:block">${esc(x.line)}</span></span></button>`).join('') : '<p class="mut s">Lieu introuvable, précisez la ville.</p>'; },
  evspot(i) { spot = found2[i]; $('#evp').value = [spot.name, spot.line].filter(Boolean).join(', ').slice(0, 160); $('#evr').innerHTML = `<p class="s ok2">${I('check')}Lieu trouvé</p>`; }, evhere() { spot = AR.pos; if (!$('#evp').value.trim()) $('#evp').focus(); $('#evr').innerHTML = `<p class="s ok2">${I('check')}Votre position actuelle. Donnez un nom au lieu.</p>`; },
  async evgo(id) { const e = AR.evs.find(x => x.id === id), t = sb.from('event_going'); await run(e.mine ? t.delete().eq('event_id', id).eq('user_id', S.me.id) : t.insert({ event_id: id, user_id: S.me.id })); e.mine = !e.mine; e.going = Number(e.going) + (e.mine ? 1 : -1); navigator.vibrate?.(10); sheets.ev(id); aroundList(); },
  async evdel(id) { await run(sb.from('events').delete().eq('id', id)); AR.evs = AR.evs.filter(x => x.id !== id); $('#sheet').close(); aroundList(); pins(); toast('Événement supprimé'); },
  async evto(x) { const [c, id] = x.split('|'), e = AR.evs.find(y => y.id === id); $('#sheet').close(); S.map = false; openChat(c); $('#txt').value = `${e.title}\n${evDay(e.starts_at)}, ${hm(e.starts_at)}\n${e.place}\nItinéraire : https://www.google.com/maps/dir/?api=1&destination=${e.lat},${e.lon}`; $('#txt').dispatchEvent(new Event('input', { bubbles: true })); },
  tab(v) { S.map = false; if (v === 'around') setTimeout(openAround, 0); S.tab = v; S.chan = null; if (S.chat) { S.chat = null; stopRoom(); } if (v === 'status') { S.stsFail = false; loadSts(); } if (v === 'moments') loadMoms(); if (v === 'officials') loadOfc(); if (!SHOP_TABS.includes(v)) SH.only = null; if (v !== 'moments') MO.one = null; if (v === 'channels') { S.chansFail = false; loadChans(); } if (v === 'calls') { S.callsFail = false; loadCalls(); } if (SHOP_TABS.includes(v)) loadShop(); draw(); }, back() { S.map = false; S.chat = S.chan = null; stopRoom(); draw(); },
  setfond(x) { const [k, v] = x.split('|'), f = fonds(); if (v) f[k] = v; else delete f[k]; if (v !== 'perso') { DB.del('files', 'fond-' + k).catch(() => {}); URL.revokeObjectURL(fondUrls.get(k)); fondUrls.delete(k); } mem.set('fonds', JSON.stringify(f)); A.refond(k); },
  setbulle(x) { const [w, k, v] = x.split('|'), f = fonds(); if (v) f[w + '|' + k] = v; else delete f[w + '|' + k]; mem.set('fonds', JSON.stringify(f)); A.refond(k); },
  refond(k) { hang(); const y = ['#sheet', '#sheet>div'].map(q => $(q)?.scrollTop || 0); sheets.fond(k); ['#sheet', '#sheet>div'].forEach((q, i) => { $(q).scrollTop = y[i]; }); },
  fondphoto(k) { fondInput.value = ''; fondInput.onchange = async () => {
    const f = fondInput.files[0]; if (!f) return; const u = URL.createObjectURL(f), i = new Image(); i.src = u;
    try { await i.decode(); const { b } = await toBlob(i, i.naturalWidth, i.naturalHeight, 2048); await DB.put('files', { id: 'fond-' + k, blob: b }); URL.revokeObjectURL(fondUrls.get(k)); fondUrls.delete(k); A.setfond(k + '|perso'); toast('Fond d’écran changé'); }
    catch (e) { toast(e?.name === 'QuotaExceededError' ? 'Plus assez de place sur cet appareil' : 'Cette photo ne peut pas être lue'); } finally { URL.revokeObjectURL(u); }
  }; fondInput.click(); },
  theme(v) { mem.set('theme', v); paint(); sheets.look(); list(); }, mode(v) { mem.set('mode', v); paint(); sheets.look(); },
  emoji(v) { return toggleEmojis(v || 'txt'); }, async morereact(id) { sheet('Réagir', '<div id="emosr"></div>'); await emojiPanel($('#emosr'), e => { A.react(id + '|' + e); }); },
  voice: () => startRec(), recsend: () => stopRec(true), recdrop: () => stopRec(false), vplay: id => playVoice(id), vrate: () => rateVoice(),
  block: id => { const p = [...S.mem.values()].flat().find(x => x.id === id); sheet(`Bloquer ${esc(p?.name || 'cette personne')} ?`, `<p>Elle ne pourra plus vous écrire en privé, vous appeler ni voir vos statuts. Elle ne sera pas prévenue. Dans vos groupes communs, vous verrez toujours ses messages, mais ses appels ne sonneront pas.</p><button class="b" data-a="blockok" data-v="${id}">Bloquer</button><button class="b alt" data-a="close">Annuler</button>`); },
  async blockok(id) { await run(sb.from('blocks').insert({ blocker_id: S.me.id, blocked_id: id })); await loadMe(); $('#sheet').close(); toast('Personne bloquée'); loadSts(); },
  async unblock(id) { await run(sb.from('blocks').delete().eq('blocker_id', S.me.id).eq('blocked_id', id)); await loadMe(); if ($('#sheet').open) sheets.blocked(); toast('Personne débloquée'); if (S.chat) openRoom(S.chat); loadSts(); },
  signaler: v => { if (story) holdStory(true); sheet('Signaler', `<form data-f="report"><input type="hidden" id="rt" value="${esc(v)}">${REASONS.map(([k, n], i) => `<label class="opt" style="display:flex"><input type="radio" name="why" value="${k}" ${i ? '' : 'checked'}><span class="grow">${n}</span></label>`).join('')}<label>Précisions<input id="rd" maxlength="500" placeholder="Facultatif"></label><button class="b">Envoyer le signalement</button></form><p class="s mut">Une copie du contenu est transmise à la modération de Break. La personne ne saura pas que cela vient de vous.</p>`); },
  moderation: () => modSheet(), async mod(v) { const [id, a] = v.split('|'); await run(sb.rpc('mod_act', { p_report: id, p_action: a })); toast({ classer: 'Signalement classé', supprimer: 'Contenu supprimé', suspendre: 'Compte suspendu', retablir: 'Compte rétabli' }[a]); await loadMe(); return modSheet(); },
  contacts: () => contactSheet(), phonebook: () => fromPhone(), vcard: () => fromFile(), gcontacts: () => fromGoogle(), forgetcontacts() { mem.set('contacts', null); found = null; return contactSheet(); }, invit: v => inviteOne(+v),
  verrou: () => LOCK.sheet(), vkind: k => LOCK.form(k), vdelay: v => LOCK.save({ delay: +v }), vbio: () => LOCK.toggleBio(), voff: () => LOCK.offForm(), vkey: k => LOCK.key(k), vbiogo: () => LOCK.bio(), vforgot: () => LOCK.forgot(), vforgotok: () => LOCK.wipe(), vback: () => LOCK.draw(),
  call: id => startCall(id, false), vcall: id => startCall(id, true), join: id => joinCall(id), accept: () => joinCall(call.id, true), acceptaudio: () => joinCall(call.id, false),
  refuse() { const id = call.id; endCall(); return run(sb.rpc('leave_call', { p_call: id })); }, hang: () => hangUp(),
  async cmic() { const p = call.room.localParticipant; await p.setMicrophoneEnabled(!p.isMicrophoneEnabled); controls(); tiles(); },
  async ccam() { const p = call.room.localParticipant; try { await p.setCameraEnabled(!p.isCameraEnabled, CAM); } catch { toast('Caméra indisponible, vérifiez l’autorisation'); } controls(); tiles(); },
  cspk: () => SPK.set(!call.spk), async cflip() { const t = call.room.localParticipant.getTrackPublication('camera')?.track; if (!t) return; call.back = !call.back; try { await t.restartTrack({ ...CAM, facingMode: call.back ? 'environment' : 'user' }); } catch { call.back = !call.back; toast('Pas d’autre caméra'); } tiles(); },
  async cshare() { const p = call.room.localParticipant; try { await p.setScreenShareEnabled(!p.isScreenShareEnabled); } catch (e) { if (e?.name !== 'NotAllowedError') throw e; } controls(); tiles(); },
  notif: () => pushed() ? sheets.notifs() : pushOn(), async pushoff() { await forgetPush(); mem.set('notif', 'non'); $('#sheet').close(); if (S.tab === 'settings') list(); toast('Notifications désactivées'); },
  photo(k) { keepDraft(); aim = aims[k](); input.accept = 'image/*'; input.multiple = false; input.value = ''; input.onchange = () => input.files[0] && cropPhoto(input.files[0]); input.click(); },
  async nophoto(k) { keepDraft(); aim = aims[k](); await setPhoto(null); toast('Photo retirée'); }, cropback: () => { crop = null; aim.again(); }, savephoto: () => savePhoto(),
  bigpic(url) { const n = $('#sheet .center h2')?.textContent || ''; $('#view').innerHTML = `<div class="vb"><span class="grow cut">${esc(n)}</span>${ib('x', 'unview', 'Fermer')}</div><img src="${esc(url.replace(/=s\d+-c$/, '=s800-c'))}" alt="Photo de ${esc(n)}" referrerpolicy="no-referrer">`; $('#view').showModal(); },
  pushlater() { mem.set('notif', 'plus-tard'); nudge(); }, pushon: () => pushOn(),
  story: openStory, sprev: () => stepStory(-1), snext: () => stepStory(1), sclose: () => $('#story').close(), ssound() { const v = $('#story video'); if (v) { v.muted = !v.muted; toast(v.muted ? 'Son coupé' : 'Son activé'); } },
  police(v) { police = v; $('#sx').style.cssText = `background:${color};${face(v)}`; document.querySelectorAll('.fonts button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); },
  color(v) { color = v; $('#sx').style.background = v; document.querySelectorAll('.sw button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); },
  async cutothers() { const d = await E2E.init(), l = await run(sb.rpc('my_devices')); const { error } = await sb.auth.signOut({ scope: 'others' }); if (error) throw error; for (const x of l) if (x.id !== d.dev) await run(sb.rpc('remove_device', { p_id: x.id })); E2E.st.clear(); toast('Autres appareils déconnectés'); sheets.devices(); },
  pzsend: () => answerPause(), pznopic() { if (pzPic) URL.revokeObjectURL(pzPic.url); pzPic = null; sheets.pz(); },
  pzpic() { fondInput.value = ''; fondInput.onchange = async () => { const f = fondInput.files[0]; if (!f) return; const u = URL.createObjectURL(f), i = new Image(); i.src = u; try { await i.decode(); const x = await toBlob(i, i.naturalWidth, i.naturalHeight, 1600); if (pzPic) URL.revokeObjectURL(pzPic.url); pzPic = { ...x, url: URL.createObjectURL(x.b) }; if ($('#sheet .pz')) sheets.pz(); } catch { toast('Cette photo ne peut pas être lue'); } finally { URL.revokeObjectURL(u); } }; fondInput.click(); },
  async pzlike(id) { const a = S.pause.answers.find(x => x.id === id), t = sb.from('pause_likes'), on = !a.liked; a.liked = on; a.likes += on ? 1 : -1; const b = $(`[data-a=pzlike][data-v="${id}"]`); if (b) { b.setAttribute('aria-pressed', on); b.lastChild.nodeType === 3 ? b.lastChild.data = a.likes || '' : b.append(a.likes || ''); } try { await run(on ? t.insert({ answer_id: id, user_id: S.me.id }) : t.delete().eq('answer_id', id).eq('user_id', S.me.id)); } catch (e) { if (e.code !== '23505') { loadPause(); throw e; } } },
  async pzdel(id) { const a = S.pause.answers.find(x => x.id === id); await run(sb.from('pause_answers').delete().eq('id', id)); if (a.file_path) r2('remove', { path: a.file_path }).catch(() => {}); toast('Réponse supprimée'); await loadPause(); },
  storyfile: () => pick('image/*,video/*', false, { k: 'status', id: S.me.id }),
  storymenu(id) {
    const x = S.sts?.find(s => s.id === id); if (!x) return; holdStory(true); const mine = x.user_id === S.me.id;
    sheet(mine ? 'Mon statut' : 'Statut', `<div>${mine ? `<button class="opt" data-a="viewers" data-v="${id}">${I('eye')}<b>Voir qui l’a regardé</b></button>` : ''}${x.body ? `<button class="opt" data-a="copystory" data-v="${id}">${I('type')}<b>Copier le texte</b></button>` : ''}${mine ? `<button class="opt miss" data-a="delstory" data-v="${id}">${I('trash-2')}<b>Supprimer ce statut</b></button>` : `<button class="opt miss" data-a="signaler" data-v="status|${id}">${I('flag')}<b>Signaler ce statut</b></button>`}</div>`);
  },
  copystory(id) { const t = S.sts.find(s => s.id === id)?.body; $('#sheet').close(); return copy(t, 'Texte copié'); },
  async viewers(id) {
    holdStory(true); sheet('Vu par', '<p class="mut" role="status" id="vw">Chargement…</p>');
    const l = await run(sb.from('status_views').select('user_id,viewed_at,profiles(name,avatar_url)').eq('status_id', id).order('viewed_at', { ascending: false })); if (!$('#vw') || !$('#sheet').open) return; sheet('Vu par', l.map(v => `<div class="opt">${av(v.profiles?.name || 'Ancien contact', v.profiles?.avatar_url, v.user_id)}<span class="grow"><b class="cut" style="display:block">${esc(v.profiles?.name || 'Ancien contact')}</b><span class="s mut">${ago(v.viewed_at)}</span></span></div>`).join('') || '<p class="mut">Personne pour le moment.</p>'); },
  async delstory(id) { holdStory(true); const x = S.sts.find(s => s.id === id); try { await drop(x); await run(sb.from('statuses').delete().eq('id', id)); } catch (e) { holdStory(false); throw e; } S.sts = S.sts.filter(s => s !== x); $('#sheet').close(); toast('Statut supprimé'); if (story) { story.n = Math.min(story.n, mySts().length - 1); mySts().length ? drawStory() : $('#story').close(); } },
  async chan(id) { S.tab = 'channels'; if (S.chat) { S.chat = null; stopRoom(); } S.chan = id; S.loadFail = false; if (!chanOf(id)) { await loadChans(); if (!chanOf(id)) { S.chan = null; draw(); return toast('Ce canal n’existe plus'); } } draw(); await loadPosts(id); },
  async follow(id) { const c = chanOf(id), on = !c.following; await run(on ? sb.from('channel_follows').insert({ channel_id: id, user_id: S.me.id }) : sb.from('channel_follows').delete().eq('channel_id', id).eq('user_id', S.me.id)); toast(on ? 'Canal suivi' : 'Vous ne suivez plus ce canal'); await loadChans(); },
  async like(id) { const p = msgOf(id), on = !p.liked, set = v => { p.liked = v; p.likes += v ? 1 : -1; feed(); }; set(on); try { await run(on ? sb.from('post_likes').insert({ post_id: id, user_id: S.me.id }) : sb.from('post_likes').delete().eq('post_id', id).eq('user_id', S.me.id)); } catch (e) { if (e.code !== '23505') { set(!on); throw e; } } },
  moreposts: () => loadPosts(S.chan, true), chanlink() { const id = S.chan; $('#sheet').close(); return copy(`${location.origin}/?c=${id}`, 'Lien du canal copié'); },
  async delchanok() { const id = S.chan, ph = chanOf(id)?.avatar_url?.split('/avatars/')[1]; if (ph) await sb.storage.from('avatars').remove([ph]); await run(sb.from('channels').delete().eq('id', id)); $('#sheet').close(); S.chan = null; S.posts.delete(id); S.chans = S.chans.filter(c => c.id !== id); draw(); toast('Canal supprimé'); },
  async delpostok(id) { const p = msgOf(id); await drop(p); await run(sb.from('posts').delete().eq('id', id)); S.posts.set(S.chan, S.posts.get(S.chan).filter(x => x !== p)); $('#sheet').close(); feed(); toast('Publication supprimée'); loadChans(); },
  filter(v) { S.filter = v; list(); }, reload() { S.failed = false; rows(); refresh(); }, chat: openChat,
  async older() { const o = $('#log'), h = o.scrollHeight - o.scrollTop, id = S.chat; await load(id, true); if (S.chat === id) { log(true); o.scrollTop = o.scrollHeight - h; } },
  async direct(id) { const c = await run(sb.rpc('start_direct', { p_other: id })); await refresh(); $('#sheet').close(); openChat(c); },
  async creategroup() { const n = $('#gn').value.trim(); if (!n) { toast('Donnez un nom au groupe'); return $('#gn').focus(); } if (!picked.size) return toast('Choisissez au moins une personne'); const c = await run(sb.rpc('create_group', { p_name: n, p_members: [...picked.keys()] })); await refresh(); $('#sheet').close(); openChat(c); },
  async kick(id) { await run(sb.rpc('remove_member', { p_conversation: S.chat, p_user: id })); toast('Personne retirée. S’il y avait un lien d’invitation, il a changé'); await refresh(); sheets.info(); },
  leave: () => sheet('Quitter le groupe ?', '<p>Vous ne verrez plus ses messages. Un administrateur pourra vous ajouter à nouveau.</p><button class="b" data-a="leaveok">Quitter le groupe</button>'),
  async leaveok() { const c = S.chat; await run(sb.rpc('remove_member', { p_conversation: c, p_user: S.me.id })); $('#sheet').close(); S.chat = null; S.msgs.delete(c); stopRoom(); await refresh(); draw(); toast('Vous avez quitté le groupe'); },
  async mute() { const c = conv(S.chat); await run(sb.from('members').update({ muted: !c.muted }).eq('conversation_id', c.id).eq('user_id', S.me.id)); $('#sheet').close(); toast(c.muted ? 'Notifications réactivées' : 'Discussion en sourdine'); refresh(); },
  async react(v) { const [id, e] = v.split('|'), m = msgOf(id), same = m.reactions?.some(r => r.user_id === S.me.id && r.emoji === e); $('#sheet').close();
    await run(same ? sb.from('reactions').delete().eq('message_id', id).eq('user_id', S.me.id) : m.reactions?.some(r => r.user_id === S.me.id) ? sb.from('reactions').update({ emoji: e }).eq('message_id', id).eq('user_id', S.me.id) : sb.from('reactions').insert({ message_id: id, user_id: S.me.id, emoji: e })); },
  reply(id) { S.reply = msgOf(id); $('#sheet').close(); replyBar(); $('#txt').focus(); }, unreply() { S.reply = null; replyBar(); },
  async jump(id) {
    const chat = S.chat, at = () => $(`#log [data-m="${id}"]`); for (let i = 0; i < 6 && !at() && S.more.get(chat); i++) { await load(chat, true); if (S.chat !== chat) return; log(true); }
    const o = at(); if (!o) return toast('Ce message est trop ancien'); o.scrollIntoView({ block: 'center', behavior: 'smooth' }); o.classList.add('hit'); setTimeout(() => o.classList.remove('hit'), 1600);
  },
  copymsg(id) { const t = msgOf(id).body; $('#sheet').close(); copy(t, 'Texte copié'); },
  async del(id) { $('#sheet').close(); const m = msgOf(id); await drop(m); await run(sb.rpc('delete_message', { p_message: id })); },
  unsend(id) { const m = msgOf(id); if (!m?.queued) return; m.gone = true; m.queued = false; dropBox(id); S.msgs.set(m.conversation_id, S.msgs.get(m.conversation_id).filter(x => x !== m)); log(); soonRefresh(); },
  resend(id) { const w = wait.get(id), m = w || msgOf(id); return m.job && !m.sent ? upload(m) : w ? publish(m) : deliver(m); },
  attach: () => sheet('Envoyer', `<div><button class="opt" data-a="prog">${I('clock')}<span><b style="display:block">Programmer un message</b><span class="s mut">Il part à l’heure choisie, même Break fermé</span></span></button><button class="opt" data-a="poll">${I('check-check')}<span><b style="display:block">Sondage</b><span class="s mut">Une question, jusqu’à 12 choix</span></span></button><button class="opt" data-a="photos">${I('image')}<span><b style="display:block">Photos et vidéos</b><span class="s mut">Photos allégées pour partir vite</span></span></button><button class="opt" data-a="files">${I('file')}<span><b style="display:block">Fichier</b><span class="s mut">Document, ou photo en qualité d’origine</span></span></button></div><p class="s mut">Jusqu’à ${size(MAX)} par fichier. ${canBg() ? 'L’envoi continue si vous quittez Break.' : apple ? 'Si vous quittez Break, l’envoi reprend à votre retour.' : 'Si Break se ferme, l’envoi reprend à la réouverture.'}</p>`),
  photos: () => pick('image/*,video/*', false), files: () => pick('', true),
  unpick(i) { chosen.list.splice(i, 1); chosen.list.length ? preview() : $('#sheet').close(); },
  pause(id) { const m = ups.get(id); if (!m || m.bg) return; m.paused ? upload(m) : (m.paused = true, m.pending = false, m.job.stop()); bar(m); },
  cancel(id) { const m = ups.get(id) || wait.get(id); if (!m) return; ups.delete(id); dropJob(id); m.fetch?.abort().catch(() => {}); if (m.job) { m.job.stop(); m.job.drop(); } if (wait.delete(id)) return repaint(m); S.msgs.set(m.conversation_id, S.msgs.get(m.conversation_id).filter(x => x !== m)); log(true); },
  async view(id) {
    const m = msgOf(id), v = /^video\//.test(m.file_type); $('#view').dataset.id = id;
    if (m.fk && v && !urls.get(m.file_path)?.url) return watch(m);
    await sign([[m.file_path, m.file_r2, m]]); const u = urls.get(m.file_path)?.url; if (!u) return toast('Fichier indisponible, vérifiez votre réseau');
    $('#view').innerHTML = `${viewBar(m)}${v ? `<video src="${esc(u)}" controls autoplay playsinline></video>` : `<img src="${esc(u)}" alt="${esc(m.body || 'Photo')}">`}`;
    const x = $('#view video, #view img'); x.onerror = () => toast(v ? 'Cette vidéo ne se lit pas ici, téléchargez-la' : 'Photo indisponible');
    if (!$('#view').open) $('#view').showModal();
  },
  unview: () => $('#view').close(),
  async download(id) {
    const m = msgOf(id); if (m.fk || (apple && navigator.canShare && m.file_size <= 300 * 1024 * 1024)) return keepFile(m); const a = document.createElement('a'); $('#sheet').close();
    a.href = m.file_r2 ? (await r2('get', { paths: [m.file_path], name: m.file_name })).urls[m.file_path] : (await run(box.createSignedUrl(m.file_path, 300, { download: m.file_name }))).signedUrl; a.rel = 'noopener'; a.click(); toast(apple ? 'Ouverture du fichier…' : 'Enregistrement dans Téléchargements');
  },
  async keepfile() { try { await navigator.share({ files: [kept] }); $('#sheet').close(); } catch (e) { if (e?.name !== 'AbortError') toast('Enregistrement impossible, réessayez'); } },
 copy: () => copy(`${location.origin}/?u=${S.me.handle}`, 'Lien d’invitation copié'),
  async doinstall() { const i = installer; installer = null; $('#sheet').close(); if (i) await i.prompt(); },
  async logout() { if (queued().length && !confirm('Des messages attendent encore le réseau. Si vous vous déconnectez, ils seront perdus. Continuer ?')) return; [...ups.keys()].forEach(id => A.cancel(id)); await Promise.race([Promise.all([DB.clear('jobs'), DB.do('files', 'readwrite', o => { const q = o.openCursor(); q.onsuccess = () => { const c = q.result; if (!c) return; if (!String(c.key).startsWith('cle-')) c.delete(); c.continue(); }; return q; })]).catch(() => {}), nap(2000)]); await Promise.race([Promise.all([forgetPush(), sharing() && sb.rpc('stop_position').then(() => {})]), nap(3000)]); await sb.auth.signOut({ scope: 'local' }); },
};
const REASONS = [['spam', 'Publicité ou spam'], ['harcelement', 'Harcèlement ou insultes'], ['violence', 'Violence ou menaces'], ['sexuel', 'Contenu sexuel non voulu'], ['mineur', 'Danger pour un mineur'], ['arnaque', 'Arnaque ou faux compte'], ['autre', 'Autre chose']];
const F = {
  async arcity() { const q = $('#acq').value.trim(); if (q.length < 2) return; found2 = await places(q); if ($('#acr')) $('#acr').innerHTML = found2.length ? found2.map((x, i) => `<button type="button" class="opt" data-a="arpick" data-v="${i}">${I('map-pin')}<span class="grow"><b>${esc(x.name)}</b><span class="s mut" style="display:block">${esc(x.line)}</span></span></button>`).join('') : '<p class="mut">Aucun lieu trouvé.</p>'; },
  async event() {
    const t = $('#evt').value.trim(), p = $('#evp').value.trim(), q = new Date($('#evq').value); if (t.length < 3) { toast('Donnez un titre'); return $('#evt').focus(); } if (p.length < 2) { toast('Indiquez le lieu'); return $('#evp').focus(); } if (!(q > Date.now())) return toast('Choisissez une date à venir'); if (!spot) return toast('Touchez « Trouver » pour placer le lieu');
    await run(sb.from('events').insert({ id: crypto.randomUUID(), user_id: S.me.id, title: t, place: p, details: $('#evx').value.trim() || null, kind: $('#evk').value, lat: +spot.lat.toFixed(5), lon: +spot.lon.toFixed(5), starts_at: q.toISOString() })); $('#sheet').close(); toast('Événement publié'); AR.pos ? loadAround() : aroundList();
  },
  async report() { const [k, id] = $('#rt').value.split('|'); await run(sb.rpc('report', { p_kind: k, p_target: id, p_reason: document.querySelector('[name=why]:checked').value, p_details: $('#rd').value, p_excerpt: (k === 'message' && brief(msgOf(id) || {})) || null })); $('#sheet').close(); toast('Signalement envoyé, merci'); },
  verrou: () => LOCK.create(), verrouoff: () => LOCK.off(), verroumdp: () => LOCK.tryPass(),
  async sendfiles() { const lot = chosen, safe = lot?.to.k === 'chat' && await E2E.can(lot.to.id); if (!lot || chosen !== lot) return; if (safe) lot.list.forEach(x => { x.fk = CLE.fkey(); }); if (!still(chosen.to)) return $('#sheet').close(); if (chosen.to.k !== 'chat') { const cap = $('#cap').value.trim(), l = chosen.list.map((x, i) => prepare(x, i ? null : cap || null)); chosen = null; $('#sheet').close(); if (l[0].to.k === 'status' && S.tab !== 'status') A.tab('status'); return l.forEach(upload); } const cap = $('#cap').value.trim(), re = S.reply?.id || null, l = chosen.list.map((x, i) => prepare(x, i ? null : cap || null, i ? null : re)); chosen = null; S.reply = null; replyBar(); $('#sheet').close(); l.forEach(upload); log(); },
  story() { const v = $('#sx').value.trim(); if (!v) { toast('Écrivez quelques mots'); return $('#sx').focus(); } const id = crypto.randomUUID(), m = { id, to: { k: 'status', id: S.me.id }, body: v, bg: color, font: police }; wait.set(id, m); $('#sheet').close(); if (S.tab !== 'status') A.tab('status'); return publish(m); },
  async sreply() {
    const v = $('#sr').value.trim(), x = storyItems()[story.n]; if (!v || !x) return; const about = x.body ? `« ${x.body.length > 60 ? x.body.slice(0, 60) + '…' : x.body} »` : isVideo(x) ? '(vidéo)' : '(photo)';
    const c = await run(sb.rpc('start_direct', { p_other: x.user_id })); await refresh(); const re = { id: crypto.randomUUID(), conversation_id: c, sender_id: S.me.id, reply_to: null, created_at: new Date().toISOString(), reactions: [], body: `Réponse à votre statut ${about}\n${v}` }; if (S.msgs.has(c)) merge(c, [re]); await deliver(re); if (re.failed) throw { code: '22023', message: 'Réponse non envoyée' };
    if ($('#sr')) { $('#sr').value = ''; $('#sr').blur(); } holdStory(false); toast('Réponse envoyée'); soonRefresh();
  },
  async savegroup() { const n = $('#gn2').value.trim(); if (!n) { toast('Donnez un nom au groupe'); return $('#gn2').focus(); } await run(sb.from('conversations').update({ name: n }).eq('id', S.chat).select('id').single()); draft = null; await refresh(); sheets.info(); toast('Groupe enregistré'); },
  async channel() { const n = $('#kn').value.trim(); if (!n) { toast('Donnez un nom au canal'); return $('#kn').focus(); } const id = await run(sb.rpc('create_channel', { p_name: n, p_description: $('#kd').value })); $('#sheet').close(); S.cq = ''; await A.chan(id); toast('Canal créé'); },
  async savechan() { const n = $('#kn').value.trim(); if (!n) { toast('Donnez un nom au canal'); return $('#kn').focus(); } await run(sb.from('channels').update({ name: n, description: $('#kd').value.trim() || null }).eq('id', S.chan)); draft = null; $('#sheet').close(); await loadChans(); feed(); toast('Canal enregistré'); },
  post() { const v = $('#txt').value.trim(); if (!v) return; const id = crypto.randomUUID(), m = { id, to: { k: 'chan', id: S.chan }, body: v }; wait.set(id, m); $('#txt').value = ''; grow(); $('#feed').scrollTop = 0; return publish(m); },
  async phone() { phone = $('#tel').value.trim(); const p = phone.replace(/[^\d+]/g, '').replace(/^00/, '+'); if (!/^\+\d{8,15}$/.test(p)) return toast('Commencez par l’indicatif, par exemple +33'); await run(sb.auth.signInWithOtp({ phone: p })); A.step('code'); },
  async code() { const token = $('#otp').value; if (token.length < 6) return toast('Le code contient six chiffres'); await run(sb.auth.verifyOtp({ phone: phone.replace(/[^\d+]/g, '').replace(/^00/, '+'), token, type: 'sms' })); },
  async profile() {
    const name = $('#nom').value.trim(), about = $('#abo').value.trim() || null, handle = $('#han').value.trim().replace(/^@/, '').toLowerCase(), first = !$('#auth').hidden;
    if (!name) { toast('Indiquez votre nom'); return $('#nom').focus(); }
    if (!/^[a-z0-9_]{3,24}$/.test(handle) || autoHandle(handle)) { toast('Identifiant : 3 à 24 lettres sans accent, chiffres ou _'); return $('#han').focus(); }
    S.me = await run(sb.from('profiles').update({ name, handle, about }).eq('id', S.me.id).select().single()); draft = null;
    if (first) enter(); else { $('#sheet').close(); draw(); toast('Profil enregistré'); }
  },
  async find() { const p = await lookup(); if (p) $('#found').innerHTML = `<button class="opt" data-a="direct" data-v="${p.id}">${av(p.name, p.avatar_url, p.id)}<span class="grow"><b class="cut" style="display:block">${esc(p.name)}</b><span class="s mut">@${esc(p.handle)}</span></span><span class="follow" style="display:grid;place-items:center">Écrire</span></button>`; },
  async pick() { const p = await lookup(); if (p) { picked.set(p.id, p); $('#fh').value = ''; $('#pk').innerHTML = pickList(); } },
  async addmember() { const p = await lookup(); if (p) { await run(sb.rpc('add_member', { p_conversation: S.chat, p_user: p.id })); await refresh(); sheets.info(); toast(p.name + ' a rejoint le groupe'); } },
  send() { const v = $('#txt').value.trim(); if (!v) return; const m = { id: crypto.randomUUID(), conversation_id: S.chat, sender_id: S.me.id, body: v, reply_to: S.reply?.id || null, created_at: new Date().toISOString(), reactions: [] };
    $('#txt').value = ''; grow(); S.reply = null; replyBar(); lastTyped = 0; if (!S.msgs.has(S.chat)) S.msgs.set(S.chat, []); merge(S.chat, [m]); deliver(m); $('#txt').focus(); },
};
/* ---------- Boutique : fil d'articles et Mes commandes pour tous ; espace commerçant à part. Pas de paiement en ligne ; le prix vient toujours de la base. ---------- */
const SH = { sec: 'inbox', q: null, rate: new Map(), myrev: new Map(), feed: null, more: false, orders: null, mine: undefined, prods: null, inbox: null, fail: false, pics: [], gone: [], edit: null }, SHOP_TABS = ['shop', 'orders', 'myshop'];
const fcfa = n => Number(n).toLocaleString('fr-FR') + ' FCFA', OST = { pending: 'En attente', accepted: 'Acceptée', refused: 'Refusée', delivered: 'Livrée', cancelled: 'Annulée' };
const FEED = 'id, title, details, price, photos, category, created_at, shop_id, shops(name, owner_id)', PAGE = 40;
const picIn = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true, hidden: true }); document.body.append(picIn);
async function loadShop() {
  const t = S.tab; SH.fail = false;
  try {
    if (t === 'shop') { SH.feed = await run(feedQ()); SH.more = SH.feed.length === PAGE; await shopRates(SH.feed); }
    if (t === 'orders') { const [o, r] = await Promise.all([run(sb.from('orders').select('*, shops(name, owner_id)').eq('buyer_id', S.me.id).order('created_at', { ascending: false }).limit(100)), run(sb.from('reviews').select('order_id, stars, body').eq('buyer_id', S.me.id))]); SH.orders = o; SH.myrev = new Map(r.map(x => [x.order_id, x])); }
    if (t === 'myshop') {
      SH.mine = (await run(sb.from('shops').select('*').eq('owner_id', S.me.id).limit(1)))[0] || null;
      if (trader()) [SH.prods, SH.inbox] = await Promise.all([run(sb.from('products').select('*').eq('shop_id', SH.mine.id).order('created_at', { ascending: false })), run(sb.from('orders').select('*').eq('shop_id', SH.mine.id).order('created_at', { ascending: false }).limit(100))]);
    }
  } catch { SH.fail = true; }
  if (S.tab === t) { list(); pane(); }
}
const pcard = p => `<button class="pc" data-a="prod" data-v="${p.id}"><img src="${esc(p.photos[0])}" alt="" loading="lazy"><b class="cut">${esc(p.title)}</b><span>${fcfa(p.price)}</span></button>`;
// Mêmes conditions que review_order.
const reviewable = x => x.status === 'delivered' || (!!x.accepted_at && (x.status === 'refused' || (x.status === 'accepted' && Date.now() - new Date(x.accepted_at) > 7 * 864e5)));
function orow(x, seller) {
  const go = (st, l, alt = ' alt') => `<button class="b sm${alt}" data-a="ost" data-v="${x.id}|${st}">${l}</button>`, who = seller ? x.buyer_id : x.shops?.owner_id;
  const done = ['delivered', 'refused', 'cancelled'].includes(x.status), btn = (done ? `<button class="b sm alt" data-a="ohide" data-v="${x.id}">Retirer de ma liste</button>` : '') + (seller ? (x.status === 'pending' ? go('accepted', 'Accepter', '') + go('refused', 'Refuser') : x.status === 'accepted' ? (x.shipped_at ? '' : `<button class="b sm alt" data-a="oship" data-v="${x.id}">En route</button>`) + go('delivered', 'Marquer livrée', '') + go('refused', 'Refuser') : '') : (x.status === 'pending' ? go('cancelled', 'Annuler') : x.status === 'accepted' ? go('delivered', 'J’ai reçu ma commande', '') : '') + (reviewable(x) ? `<button class="b sm${SH.myrev.has(x.id) ? ' alt' : ''}" data-a="orev" data-v="${x.id}">${SH.myrev.has(x.id) ? 'Votre avis : ' + stars(SH.myrev.get(x.id).stars) : 'Donner un avis'}</button>` : ''));
  return `<div class="ord"><div class="row"><b class="grow cut">${x.qty} × ${esc(x.title)}</b><span class="st ${x.status}">${x.status === 'accepted' && x.shipped_at ? 'En route' : OST[x.status]}</span></div>
    <p class="s mut">${fcfa(x.total)} · ${dayName(x.created_at)}${seller ? '' : ' · ' + esc(x.shops?.name || 'Boutique')}</p>${seller ? `<p class="s">${esc(x.place)} · <a href="tel:${esc(x.phone)}">${esc(x.phone)}</a></p>${x.note ? `<p class="s mut">${esc(x.note)}</p>` : ''}` : ''}${oSteps(x)}
    <div class="row">${btn}${who ? `<button class="b sm alt" data-a="direct" data-v="${who}">${seller ? 'Écrire au client' : 'Écrire au vendeur'}</button>` : ''}</div></div>`;
}
function shopHTML() {
  const sk = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>', none = (i, t, d, b = '') => `<div class="empty"><span class="big-i">${I(i)}</span><h3>${t}</h3><p class="mut">${d}</p>${b}</div>`;
  if (SH.fail) return '<div class="empty"><p>Boutique indisponible.</p><button class="b sm" data-a="shload">Réessayer</button></div>';
  if (S.tab === 'shop') return !SH.feed ? sk : SH.feed.length ? `<div class="pgrid">${SH.feed.map(pcard).join('')}</div>${SH.more ? '<button class="b sm alt more" data-a="shmore">Voir plus</button>' : ''}` : none('shopping-bag', 'Rien à vendre pour l’instant', 'Les articles publiés par les commerçants de Break apparaîtront ici.', '');
  if (S.tab === 'orders') return !SH.orders ? sk : SH.orders.length ? SH.orders.map(x => orow(x, false)).join('') : none('package', 'Aucune commande', 'Touchez un article du fil pour le commander.');
}
/* Espace commerçant : une interface à part, ouverte seulement après accord de la modération. */
const trader = () => SH.mine?.status === 'yes';
async function loadMine() { const who = S.me?.id; try { const m = (await run(sb.from('shops').select('*').eq('owner_id', who).limit(1)))[0] || null; if (S.me?.id === who) SH.mine = m; } catch {} }
function tradeHTML() {
  const sk = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>', none = (i, t, d, b = '') => `<div class="empty"><span class="big-i">${I(i)}</span><h3>${t}</h3><p class="mut">${d}</p>${b}</div>`;
  if (SH.fail) return '<div class="empty"><p>Espace commerçant indisponible.</p><button class="b sm" data-a="shload">Réessayer</button></div>';
  if (SH.mine === undefined) return sk;
  if (!SH.mine || SH.mine.status === 'closed') return none('package', 'Réservé aux commerçants', 'Pour ceux qui vendent régulièrement et ont un vrai stock. Présentez votre activité : la modération de Break examine chaque demande.', '<button class="b sm" data-a="askshop">Faire une demande</button>');
  if (SH.mine.status === 'pending') return none('package', 'Demande en cours d’examen', `La modération examine la demande de « ${esc(SH.mine.name)} ». Votre espace s’ouvrira ici dès qu’elle sera acceptée.`, '<button class="b sm alt" data-a="shopclose">Retirer ma demande</button>');
  if (!trader()) return none('package', 'Demande refusée', 'La modération n’a pas accepté votre demande. Vous pouvez en refaire une en décrivant mieux votre activité.', '<button class="b sm" data-a="askshop">Refaire une demande</button>');
  if (!SH.prods || !SH.inbox) return sk;
  if (SH.sec === 'inbox') { const w = SH.inbox.filter(x => x.status === 'pending' || x.status === 'accepted'), d = SH.inbox.filter(x => !w.includes(x)); return !SH.inbox.length ? none('package', 'Aucune commande', 'Les commandes de vos clients arriveront ici.') : (w.length ? `<h3 class="shsub">${w.length} à traiter</h3>` + w.map(x => orow(x, true)).join('') : '') + (d.length ? '<h3 class="shsub">Terminées</h3>' + d.map(x => orow(x, true)).join('') : ''); }
  if (SH.sec === 'items') return SH.prods.length ? SH.prods.map(p => `<button class="it" data-a="pedit" data-v="${p.id}"><img class="pt" src="${esc(p.photos[0])}" alt=""><span class="grow"><b class="cut" style="display:block">${esc(p.title)}</b><span class="s mut">${fcfa(p.price)}${p.active ? '' : ' · Retiré de la vente'}</span></span>${I('pencil')}</button>`).join('') + '<button class="b sm more" data-a="pnew">Ajouter un article</button>' : none('shopping-bag', 'Aucun article', 'Publiez vos articles avec photo et prix.', '<button class="b sm" data-a="pnew">Ajouter un article</button>');
  const it = (i, act, t, d, v = '') => `<button class="it" data-a="${act}" data-v="${v}"><span class="ib">${I(i)}</span><span class="grow"><b class="cut" style="display:block">${t}</b><span class="s mut">${d}</span></span></button>`;
  return it('pencil', 'shopedit', esc(SH.mine.name), 'Modifier le nom et la présentation') + it('shopping-bag', 'goshop', 'Voir ma vitrine', 'Comme la voient vos clients', SH.mine.id) + it('qr-code', 'shopqr', 'Code QR de la boutique', 'À afficher au comptoir ou sur vos affiches', SH.mine.id);
}
// Formulaire d'article : jusqu'à 5 photos, déposées tout de suite dans avatars/<boutique>/.
function prodForm(p) {
  sheet(p ? 'Modifier l’article' : 'Nouvel article', `<form data-f="product"><div class="pth" id="pth"></div><label>Nom<input id="pti" maxlength="80" value="${esc(p?.title || '')}" placeholder="Pagne wax 6 yards"></label>
    <label>Prix en FCFA<input id="ppr" type="number" inputmode="numeric" min="1" max="100000000" step="1" value="${p?.price || ''}" placeholder="7500"></label>
    <label>Catégorie<select id="pca">${CATS.map(([k, n]) => `<option value="${k}" ${(p?.category || 'autre') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label>Description<textarea id="pde" rows="3" maxlength="2000" placeholder="Facultatif">${esc(p?.details || '')}</textarea></label>
    ${p ? `<label class="row"><input id="pac" type="checkbox" ${p.active ? 'checked' : ''}><span class="grow">En vente</span></label>` : ''}<button class="b">${p ? 'Enregistrer' : 'Publier'}</button>
    ${p ? `<button type="button" class="opt miss" data-a="pdel" data-v="${p.id}">${I('delete')}<b>Supprimer l’article</b></button>` : ''}</form>`); pthumbs();
}
function pthumbs() { const o = $('#pth'); if (o) o.innerHTML = SH.pics.map((u, i) => `<span><img src="${esc(u)}" alt="">${ib('x', 'pdrop', 'Retirer cette photo', i)}</span>`).join('') + (SH.pics.length < 5 ? `<button type="button" class="add" data-a="ppic" aria-label="Ajouter des photos">${I('camera')}<span class="s">${SH.pics.length ? 'Ajouter' : 'Photos'}</span></button>` : ''); }
picIn.onchange = () => guard(picIn, async () => {
  const fs = [...picIn.files].slice(0, 5 - SH.pics.length), box = sb.storage.from('avatars');
  for (const f of fs) {
    const u = URL.createObjectURL(f), i = new Image(); i.src = u;
    try { await i.decode(); const { b } = await toBlob(i, i.naturalWidth, i.naturalHeight, 1080), path = `${SH.mine.id}/${crypto.randomUUID()}.jpg`;
      await run(box.upload(path, b, { contentType: 'image/jpeg', cacheControl: '31536000' })); SH.pics.push(box.getPublicUrl(path).data.publicUrl); pthumbs();
    } catch (e) { toast(e?.message === 'image' ? 'Image illisible' : explain(e)); } finally { URL.revokeObjectURL(u); }
  }
});
const photoPath = u => u.split('/avatars/')[1];
Object.assign(A, {
  shload: loadShop,
  async shmore() { const l = SH.feed.at(-1); const m = await run(feedQ().lt('created_at', l.created_at)); await shopRates(m); SH.feed.push(...m); SH.more = m.length === PAGE; list(); },
  prod(id) {
    const p = SH.feed?.find(x => x.id === id); if (!p) return; const mine = p.shops?.owner_id === S.me.id;
    sheet(esc(p.title), `<div class="pph">${p.photos.map(u => `<img src="${esc(u)}" alt="">`).join('')}</div><p class="price">${fcfa(p.price)}</p><p class="s mut">${esc(p.shops?.name || '')}</p><button class="lnk" data-a="revs" data-v="${p.shop_id}">${SH.rate.get(p.shop_id) ? rateTxt(SH.rate.get(p.shop_id)) : 'Aucun avis pour l’instant'}</button>${p.details ? `<p class="pde">${esc(p.details)}</p>` : ''}
      ${mine ? '<p class="s mut">C’est votre article.</p>' : `<form data-f="order"><input type="hidden" id="opid" value="${p.id}"><div class="two-f"><label>Téléphone<input id="otel" type="tel" autocomplete="tel" placeholder="+225 01 02 03 04"></label><label>Quantité<input id="oq" type="number" inputmode="numeric" min="1" max="99" value="1"></label></div>
      <label>Lieu de livraison<input id="opl" maxlength="200" placeholder="Quartier, rue, point de repère"></label><label>Message au vendeur<textarea id="ono" rows="2" maxlength="500" placeholder="Facultatif"></textarea></label>
      <button class="b">Commander</button><p class="s mut">Le paiement se règle directement avec le vendeur : Break ne prend aucun paiement.</p></form><button class="opt" data-a="direct" data-v="${p.shops.owner_id}">${I('message-circle')}<b>Écrire au vendeur</b></button>`}`);
  },
  trade() { A.tab('myshop'); }, tradeout() { A.tab('shop'); }, shsec(k) { SH.sec = k; list(); },
  askshop() { const s = SH.mine; sheet('Demande de commerçant', `<form data-f="askshop"><label>Nom de la boutique<input id="sna" maxlength="60" value="${esc(s?.name || '')}" placeholder="Chez Awa"></label><label>Présentation pour vos clients<textarea id="sab" rows="2" maxlength="500" placeholder="Facultatif">${esc(s?.about || '')}</textarea></label><label>Que vendez-vous, et depuis quand ?<textarea id="sgo" rows="3" maxlength="500" placeholder="Pagnes et tissus, au marché depuis 3 ans"></textarea></label><label>Combien d’articles avez-vous à vendre ?<input id="sit" type="number" inputmode="numeric" min="1" max="100000"></label><label>Ville et quartier<input id="sci" maxlength="80"></label><label>Téléphone<input id="ste" type="tel" autocomplete="tel" maxlength="20"></label><button class="b">Envoyer la demande</button><p class="s mut">La ville, le téléphone et la description de votre activité ne sont lus que par la modération, puis effacés après sa décision.</p></form>`); },
  shopedit() { const s = SH.mine; if (!trader()) return A.trade(); sheet('Ma boutique', `<form data-f="shop"><label>Nom de la boutique<input id="sna" maxlength="60" value="${esc(s.name)}"></label><label>Présentation<textarea id="sab" rows="3" maxlength="500" placeholder="Facultatif">${esc(s.about || '')}</textarea></label><button class="b">Enregistrer</button></form><button class="opt miss" data-a="shopclose">${I('trash-2')}<b>Fermer ma boutique</b></button>`); },
  pnew() { if (!trader()) return A.trade(); SH.edit = null; SH.pics = []; SH.gone = []; prodForm(); },
  pedit(id) { const p = SH.prods?.find(x => x.id === id); if (!p) return; SH.edit = p; SH.pics = [...p.photos]; SH.gone = []; prodForm(p); },
  ppic() { picIn.value = ''; picIn.click(); },
  pdrop(i) { const [u] = SH.pics.splice(+i, 1); if (u) SH.gone.push(u); pthumbs(); },
  pdel(id) { sheet('Supprimer l’article ?', `<p class="mut">Il disparaît du fil. Les commandes déjà passées restent visibles.</p><button class="b miss" data-a="pdelok" data-v="${id}">Supprimer</button>`); },
  async pdelok(id) { const p = SH.prods?.find(x => x.id === id); await run(sb.from('products').delete().eq('id', id)); if (p) sb.storage.from('avatars').remove(p.photos.map(photoPath)).then(() => {}); $('#sheet').close(); toast('Article supprimé'); loadShop(); },
  async ost(v) { const [id, st] = v.split('|'); await run(sb.rpc('set_order_status', { p_order: id, p_status: st })); toast({ accepted: 'Commande acceptée', refused: 'Commande refusée', delivered: 'Commande livrée', cancelled: 'Commande annulée' }[st]); loadShop(); },
});
Object.assign(F, {
  async shop() {
    const name = $('#sna').value.trim(), about = $('#sab').value.trim() || null; if (name.length < 2) { toast('Donnez un nom à la boutique'); return $('#sna').focus(); }
    SH.mine = await run(sb.from('shops').update({ name, about }).eq('id', SH.mine.id).select().single());
    $('#sheet').close(); toast('Boutique enregistrée'); loadShop();
  },
  async askshop() {
    const v = i => $('#' + i).value.trim(), no = (m, i) => { toast(m); $('#' + i).focus(); }, items = +v('sit'), tel = v('ste').replace(/[^\d+]/g, '').replace(/^00/, '+');
    if (v('sna').length < 2) return no('Donnez un nom à la boutique', 'sna'); if (v('sgo').length < 10) return no('Décrivez ce que vous vendez', 'sgo');
    if (!Number.isInteger(items) || items < 1 || items > 1e5) return no('Indiquez le nombre d’articles', 'sit'); if (v('sci').length < 2) return no('Indiquez votre ville', 'sci');
    if (!/^\+?\d{8,15}$/.test(tel)) return no('Indiquez un numéro de téléphone valide', 'ste');
    await run(sb.rpc('ask_shop', { p_name: v('sna'), p_about: v('sab') || null, p_goods: v('sgo'), p_items: items, p_city: v('sci'), p_phone: tel }));
    $('#sheet').close(); toast('Demande envoyée à la modération'); loadShop();
  },
  async product() {
    const title = $('#pti').value.trim(), price = +$('#ppr').value, details = $('#pde').value.trim() || null, p = SH.edit;
    if (!SH.pics.length) return toast('Ajoutez au moins une photo'); if (title.length < 2) { toast('Donnez un nom à l’article'); return $('#pti').focus(); }
    if (!Number.isInteger(price) || price < 1 || price > 1e8) { toast('Indiquez un prix en FCFA, sans virgule'); return $('#ppr').focus(); }
    const row = { title, price, details, category: $('#pca').value, photos: SH.pics, ...(p ? { active: $('#pac').checked } : {}) };
    await run(p ? sb.from('products').update(row).eq('id', p.id) : sb.from('products').insert({ ...row, shop_id: SH.mine.id }));
    if (SH.gone.length) sb.storage.from('avatars').remove(SH.gone.filter(u => !SH.pics.includes(u)).map(photoPath)).then(() => {});
    $('#sheet').close(); toast(p ? 'Article enregistré' : 'Article publié'); loadShop();
  },
  async order() {
    const q = +$('#oq').value, tel = $('#otel').value.replace(/[^\d+]/g, '').replace(/^00/, '+'), place = $('#opl').value.trim();
    if (!/^\+?\d{8,15}$/.test(tel)) { toast('Indiquez un numéro de téléphone valide'); return $('#otel').focus(); }
    if (!Number.isInteger(q) || q < 1 || q > 99) { toast('Choisissez une quantité entre 1 et 99'); return $('#oq').focus(); }
    if (place.length < 3) { toast('Indiquez le lieu de livraison'); return $('#opl').focus(); }
    await run(sb.rpc('place_order', { p_product: $('#opid').value, p_qty: q, p_phone: tel, p_place: place, p_note: $('#ono').value.trim() || null }));
    $('#sheet').close(); toast('Commande envoyée au vendeur'); SH.orders = null; A.tab('orders');
  },
});
/* ---------- Moments : fil public plein écran de photos et de vidéos courtes (60 s, 50 Mo), visible de tous les membres sauf en cas de blocage.
   Fichiers dans l'espace privé « moments », ouverts par des liens temporaires. ---------- */
const MO = { scope: 'all', list: null, more: false, fail: false, busy: false, urls: new Map(), at: 0, who: new Map(), pics: [], vid: null, sound: false, io: null }, MPAGE = 12;
const MSEL = 'id, user_id, body, photos, video, poster, audio, subtitle, created_at, moment_likes(user_id), moment_comments(id, user_id, body, created_at)';
const VEXT = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
const momIn = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*,video/mp4,video/webm,video/quicktime', multiple: true, hidden: true }); document.body.append(momIn);
async function momFetch(older, one) {
  if (Date.now() - MO.at > 5 * 3600e3) { MO.urls.clear(); MO.at = Date.now(); }  // les liens des fichiers durent 6 heures
  let q = sb.from('moments').select(MSEL).order('created_at', { ascending: false }).limit(MPAGE); if (older) q = q.lt('created_at', older); if (one) q = q.eq('id', one); else if (MO.scope === 'subs') { const f = await myFollows(); if (!f.length) return []; q = q.in('user_id', f); }
  const l = await run(q), ids = [...new Set(l.flatMap(m => [m.user_id, ...m.moment_likes.map(x => x.user_id), ...m.moment_comments.map(x => x.user_id)]))].filter(i => i !== S.me.id && !MO.who.has(i));
  if (ids.length) (await run(sb.rpc('public_names', { p_ids: ids }))).forEach(p => MO.who.set(p.id, p));
  const ps = l.flatMap(m => [...m.photos, m.video, m.poster, m.audio]).filter(p => p && !MO.urls.has(p));
  if (ps.length) (await run(sb.storage.from('moments').createSignedUrls(ps, 6 * 3600))).forEach(x => x.signedUrl && MO.urls.set(x.path, x.signedUrl));
  return l;
}
async function loadMoms(older) {
  if (older && (MO.busy || !MO.more)) return; MO.busy = true;
  try {
    const l = await momFetch(older, MO.one), o = $('#tok');
    if (older) { MO.list.push(...l); MO.more = l.length === MPAGE; if (o) { o.insertAdjacentHTML('beforeend', l.map(momCard).join('')); momWatch(); } return; }
    // Déjà affiché : on met seulement les compteurs à jour, sans couper la vidéo ni perdre sa place.
    if (MO.list && o && S.tab === 'moments') { l.forEach(n => { const m = momOf(n.id); if (m) Object.assign(m, { moment_likes: n.moment_likes, moment_comments: n.moment_comments }); }); return momPatch(); }
    MO.list = l; MO.more = !MO.one && l.length === MPAGE; MO.fail = false;
  } catch { if (!older) MO.fail = true; } finally { MO.busy = false; }
  if (S.tab === 'moments') list();
}
const momOf = id => MO.list?.find(m => m.id === id), momWho = id => id === S.me.id ? S.me : MO.who.get(id) || { name: 'Membre de Break' }, murl = p => esc(MO.urls.get(p) || '');
function momCard(m) {
  const p = momWho(m.user_id), mine = m.user_id === S.me.id, L = m.moment_likes, n = m.moment_comments.length, txt = !m.video && !m.photos.length;
  const media = m.video ? `<video src="${murl(m.video)}" poster="${murl(m.poster)}" loop playsinline muted preload="${eco() ? 'none' : 'metadata'}" data-a="mplay" data-v="${m.id}"></video>`
    : m.photos.length ? `<div class="tkp">${m.photos.map(u => `<img src="${murl(u)}" alt="" loading="lazy">`).join('')}</div>${m.photos.length > 1 ? `<span class="tkn">${m.photos.length} photos</span>` : ''}` : `<div class="tkt">${linkify(m.body)}</div>`;
  return `<article class="tk" data-id="${m.id}"><div class="tkm">${media}</div>${m.audio ? `<audio src="${murl(m.audio)}" loop preload="${eco() ? 'none' : 'metadata'}"></audio>` : ''}${m.subtitle ? `<p class="tksub">${esc(m.subtitle)}</p>` : ''}
    <div class="tki"><div class="row"><button class="row tkw" data-a="prof" data-v="${m.user_id}">${av(p.name, p.avatar_url, m.user_id, 'mini')}<b class="cut">${esc(p.name)}</b></button><span class="s">${ago(m.created_at)}</span></div>${m.body && !txt ? `<p>${linkify(m.body)}</p>` : ''}</div>
    <div class="tkb"><button class="tkl" data-a="mlike" data-v="${m.id}" aria-pressed="${L.some(x => x.user_id === S.me.id)}" aria-label="J’aime">${I('heart')}<span>${L.length ? nf(L.length) : ''}</span></button>
    <button class="tkc" data-a="mcom" data-v="${m.id}" aria-label="Commentaires">${I('message-circle')}<span>${n ? nf(n) : ''}</span></button>
    ${m.video || m.audio ? `<button class="tks" data-a="msound" aria-label="Activer ou couper le son">${I(MO.sound ? 'volume-2' : 'volume-x')}</button>` : ''}
    ${mine ? `<button data-a="mdel" data-v="${m.id}" aria-label="Supprimer le moment">${I('trash-2')}</button>` : `<button data-a="signaler" data-v="moment|${m.id}" aria-label="Signaler">${I('flag')}</button>`}</div></article>`;
}
function momHTML() {
  if (MO.fail) return '<div class="body"><div class="empty"><p>Moments indisponibles.</p><button class="b sm" data-a="mload">Réessayer</button></div></div>';
  if (!MO.list) return '<div class="body"><div class="skel"></div><div class="skel"></div></div>';
  if (!MO.list.length && MO.scope === 'subs') return `<div class="body"><div class="empty"><span class="big-i">${I('users')}</span><h3>Aucun moment de vos abonnements</h3><p class="mut">Touchez le nom d’un auteur dans « Pour vous » pour voir son profil et le suivre.</p></div></div>`;
  if (!MO.list.length) return `<div class="body"><div class="empty"><span class="big-i">${I('heart')}</span><h3>Partagez vos moments</h3><p class="mut">Photos et vidéos de 60 secondes, visibles de tous les membres de Break.</p><button class="b sm" data-a="mnew">Publier un moment</button></div></div>`;
  return (MO.one ? '<div class="ord"><div class="row"><span class="grow s">Un moment trouvé par la recherche</span><button class="b sm" data-a="mall">Tout le fil</button></div></div>' : '') + `<div class="body tok" id="tok">${MO.list.map(momCard).join('')}</div>`;
}
// Lance la vidéo visible, arrête les autres, et charge la suite avant d'arriver au bout.
function momWatch() {
  const o = $('#tok'); if (!o) return; if (MO.io?.root !== o) { MO.io?.disconnect(); MO.io = new IntersectionObserver(es => es.forEach(e => {
    const v = e.target.querySelector('video'), au = e.target.querySelector('audio'); if (e.isIntersecting && !eco()) { if (v) { v.muted = !!au || !MO.sound; v.play().catch(() => {}); } if (au) { au.muted = !MO.sound; au.play().catch(() => {}); } } else if (!e.isIntersecting) { v?.pause(); au?.pause(); }
    if (e.isIntersecting) { const k = [...o.children].indexOf(e.target); if (k >= o.children.length - 3) loadMoms(MO.list.at(-1)?.created_at); }
  }), { root: o, threshold: .6 }); }
  o.querySelectorAll('.tk:not([data-w])').forEach(a => { a.dataset.w = 1; MO.io.observe(a); });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) document.querySelectorAll('#tok video, #tok audio').forEach(v => v.pause()); });
function momPatch() {
  document.querySelectorAll('#tok .tk').forEach(a => { const m = momOf(a.dataset.id); if (!m) return; const l = a.querySelector('.tkl');
    l.setAttribute('aria-pressed', m.moment_likes.some(x => x.user_id === S.me.id)); l.querySelector('span').textContent = m.moment_likes.length ? nf(m.moment_likes.length) : '';
    a.querySelector('.tkc span').textContent = m.moment_comments.length ? nf(m.moment_comments.length) : ''; });
}
function mthumbs() {
  const o = $('#mth'), lt = $('#mlo'); if (lt) lt.hidden = !MO.vid; if (lt && MO.vid && !lt.dataset.set) { lt.dataset.set = 1; $('#mlt').checked = eco() || MO.vid.f.size > 15 * 1024 ** 2; } if (!o) return;
  o.innerHTML = (MO.vid ? `<span><img src="${MO.vid.u}" alt=""><i class="tkv">${I('play')}</i>${ib('x', 'mdrop', 'Retirer la vidéo', 'v')}</span>` : MO.pics.map((x, i) => `<span><img src="${x.u}" alt="">${ib('x', 'mdrop', 'Retirer cette photo', i)}</span>`).join(''))
    + (MO.vid || MO.pics.length ? `<span class="au"><button type="button" class="add" data-a="maud" aria-label="Choisir un son">${I('volume-2')}<span class="s cut">${MO.aud ? esc(MO.aud.f.name.slice(0, 16)) : 'Son'}</span></button>${MO.aud ? ib('x', 'mdrop', 'Retirer le son, garder le son d’origine', 'a') : ''}</span>` : '')
    + (!MO.vid && MO.pics.length < 9 ? `<button type="button" class="add" data-a="mpic" aria-label="Ajouter des photos ou une vidéo">${I('camera')}<span class="s">${MO.pics.length ? 'Photos' : 'Photo ou vidéo'}</span></button>` : '');
}
const vlen = f => new Promise(ok => { const v = document.createElement('video'), u = URL.createObjectURL(f); v.preload = 'metadata'; v.onloadedmetadata = () => { ok(v.duration); URL.revokeObjectURL(u); }; v.onerror = () => { ok(NaN); URL.revokeObjectURL(u); }; v.src = u; });
momIn.onchange = () => guard(momIn, async () => {
  const fs = [...momIn.files], vf = fs.find(f => f.type.startsWith('video/'));
  if (vf) {
    if (!VEXT[vf.type]) return toast('Format de vidéo non pris en charge : MP4, WebM ou MOV'); if (vf.size > 50 * 1024 ** 2) return toast('Vidéo trop lourde : 50 Mo au plus');
    const d = await vlen(vf); if (!(d <= 60.5)) return toast(isNaN(d) ? 'Vidéo illisible' : 'Vidéo trop longue : 60 secondes au plus');
    const p = await poster(vf); if (!p) return toast('Vidéo illisible'); momFree(); MO.vid = { f: vf, b: p.b, u: URL.createObjectURL(p.b) }; return mthumbs();
  }
  if (MO.vid) momFree();
  for (const f of fs.slice(0, 9 - MO.pics.length)) {
    const u = URL.createObjectURL(f), i = new Image(); i.src = u;
    try { await i.decode(); const { b } = await toBlob(i, i.naturalWidth, i.naturalHeight, 1280); MO.pics.push({ b, u: URL.createObjectURL(b) }); mthumbs(); } catch { toast('Image illisible'); } finally { URL.revokeObjectURL(u); }
  }
});
const momFree = () => { MO.pics.forEach(x => URL.revokeObjectURL(x.u)); MO.pics = []; if (MO.vid) URL.revokeObjectURL(MO.vid.u); MO.vid = null; MO.aud = null; };
function momComments(id) {
  const m = momOf(id); if (!m) return; const C = [...m.moment_comments].sort((a, b) => a.created_at < b.created_at ? -1 : 1), mine = m.user_id === S.me.id;
  sheet(`Commentaires${C.length ? ' · ' + C.length : ''}`, `${C.length ? `<div class="mcs">${C.map(c => `<p class="s"><b>${esc(momWho(c.user_id).name)}</b> ${esc(c.body)} ${c.user_id === S.me.id || mine ? `<button class="lnk" data-a="mcdel" data-v="${c.id}|${id}">Retirer</button>` : `<button class="lnk" data-a="signaler" data-v="comment|${c.id}">Signaler</button>`}</p>`).join('')}</div>` : '<p class="mut">Aucun commentaire pour l’instant.</p>'}
    <form data-f="mcomment"><input type="hidden" id="mci" value="${esc(id)}"><label>Votre commentaire<textarea id="mct" rows="2" maxlength="500"></textarea></label><button class="b">Envoyer</button></form>`);
}
/* ---------- Moments : son choisi, brouillon, vidéo allégée ---------- */
const AEXT = { 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/webm': 'weba' }, AFROM = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', wav: 'audio/wav' };
const audIn = Object.assign(document.createElement('input'), { type: 'file', accept: Object.keys(AEXT).join(',') + ',.mp3,.m4a,.aac,.ogg,.wav', hidden: true }); document.body.append(audIn);
audIn.onchange = () => { const f = audIn.files[0]; if (!f) return; const t = AEXT[f.type] ? f.type : AFROM[f.name.split('.').pop().toLowerCase()];
  if (!t) return toast('Format de son non pris en charge : MP3, M4A, AAC, OGG ou WAV'); if (f.size > 10 * 1024 ** 2) return toast('Son trop lourd : 10 Mo au plus'); MO.aud = { f, t }; mthumbs(); };
const draftKey = () => 'brouillon-' + S.me.id;
// À la fermeture du formulaire sans publier : le brouillon (texte, photos, vidéo, son) reste sur cet appareil.
function momDraft() {
  if (MO.sent || !$('#mtx')) return; const body = $('#mtx').value, sub = $('#mst')?.value || '';
  if (!body.trim() && !sub.trim() && !MO.pics.length && !MO.vid) return void DB.del('files', draftKey()).catch(() => {});
  DB.put('files', { id: draftKey(), body, sub, pics: MO.pics.map(x => x.b), vid: MO.vid?.f || null, vb: MO.vid?.b || null, aud: MO.aud || null }).then(() => toast('Brouillon gardé sur cet appareil')).catch(() => {});
}
// Allège une vidéo (720 pixels sur le petit côté, environ 1,5 Mbit/s) en la rejouant ici ; en cas d'échec, l'originale part.
async function shrink(f, onp) {
  const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported?.(t)), cv = document.createElement('canvas');
  if (!type || !cv.captureStream || !window.AudioContext) return null;
  const v = document.createElement('video'), u = URL.createObjectURL(f); let ac;
  v.playsInline = true; v.style.cssText = 'position:fixed;width:2px;height:2px;opacity:0;pointer-events:none'; v.src = u; document.body.append(v);
  try {
    await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = no; });
    const k = Math.min(1, 720 / Math.min(v.videoWidth, v.videoHeight)); if (k === 1 && f.size < 8 * 1024 ** 2) return null;
    cv.width = Math.round(v.videoWidth * k / 2) * 2; cv.height = Math.round(v.videoHeight * k / 2) * 2;
    const g = cv.getContext('2d'), st = cv.captureStream(30); ac = new AudioContext(); const dst = ac.createMediaStreamDestination(); ac.createMediaElementSource(v).connect(dst); dst.stream.getAudioTracks().forEach(t => st.addTrack(t));
    const r = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 1.5e6, audioBitsPerSecond: 96e3 }), parts = [], stop = new Promise(ok => { r.onstop = ok; }); r.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    let on = true; const draw = () => { if (!on) return; g.drawImage(v, 0, 0, cv.width, cv.height); onp?.(v.currentTime / v.duration); v.requestVideoFrameCallback ? v.requestVideoFrameCallback(draw) : requestAnimationFrame(draw); };
    const end = new Promise(ok => { v.onended = ok; }); r.start(1000); await v.play(); draw(); await end; on = false; r.stop(); await stop;
    const b = new Blob(parts, { type: type.split(';')[0] }); return b.size > 1000 && b.size < f.size * .9 ? b : null;
  } catch { return null; } finally { ac?.close().catch(() => {}); v.remove(); URL.revokeObjectURL(u); }
}
Object.assign(A, {
  mload: () => { MO.fail = false; MO.list = null; list(); return loadMoms(); },
  async mnew() { momFree(); MO.sent = false; const d = await DB.get('files', draftKey()).catch(() => null);
    if (d) { MO.pics = (d.pics || []).map(b => ({ b, u: URL.createObjectURL(b) })); if (d.vid && d.vb) MO.vid = { f: d.vid, b: d.vb, u: URL.createObjectURL(d.vb) }; MO.aud = d.aud || null; }
    sheet('Nouveau moment', `<form data-f="moment">${d ? '<p class="s mut">Brouillon repris. <button type="button" class="lnk" data-a="mdraftdel">Effacer le brouillon</button></p>' : ''}<div class="pth" id="mth"></div><label>Texte<textarea id="mtx" rows="3" maxlength="2000" placeholder="Une légende, ou quelques mots">${esc(d?.body || '')}</textarea></label><label>Sous-titre sur l’image<input id="mst" maxlength="150" placeholder="Facultatif, affiché sur la photo ou la vidéo" value="${esc(d?.sub || '')}"></label><label class="row" id="mlo" hidden><input id="mlt" type="checkbox"><span class="grow">Alléger la vidéo avant l’envoi<span class="s mut" style="display:block">Moins de données, en 720p. Cela prend la durée de la vidéo.</span></span></label><button class="b">Publier</button><p class="s mut">Visible de tous les membres de Break, sauf des personnes que vous avez bloquées. Vidéo : 60 secondes et 50 Mo au plus. Son : le vôtre, ou celui de la vidéo.</p></form>`); mthumbs(); $('#sheet').addEventListener('close', momDraft, { once: true }); },
  async mdraftdel() { await DB.del('files', draftKey()).catch(() => {}); momFree(); MO.sent = true; $('#sheet').close(); toast('Brouillon effacé'); },
  mpic() { momIn.value = ''; momIn.click(); },
  maud() { audIn.value = ''; audIn.click(); },
  mdrop(i) { if (i === 'a') { MO.aud = null; return mthumbs(); } if (i === 'v') { URL.revokeObjectURL(MO.vid.u); MO.vid = null; } else { const [x] = MO.pics.splice(+i, 1); if (x) URL.revokeObjectURL(x.u); } mthumbs(); },
  mplay(id) { const a = $(`#tok [data-id="${id}"]`), v = a?.querySelector('video'), au = a?.querySelector('audio'); if (!v) return; const go = v.paused; v.muted = !!au || !MO.sound; go ? v.play().catch(() => {}) : v.pause(); if (au) { au.muted = !MO.sound; go ? au.play().catch(() => {}) : au.pause(); } },
  eco() { const r = ([k, n], d) => `<button class="it" data-a="ecoset" data-v="${k}" aria-pressed="${k === ecoMode()}"><div class="grow"><b>${n}</b><div class="s mut">${d}</div></div>${k === ecoMode() ? I('check') : ''}</button>`;
    sheet('Économie de données', `<p class="mut">Les vidéos ne se lancent plus seules et ne se chargent qu’au toucher ; Break ne prépare plus les discussions ni les appels à l’avance.</p>${r(['auto', ECO.auto], 'Quand le téléphone économise ses données, ou sur réseau mobile ou lent')}${r(['on', ECO.on], 'Sur tous les réseaux')}${r(['off', ECO.off], 'Jamais, même sur réseau mobile')}`); },
  ecoset(k) { mem.set('eco', k === 'auto' ? null : k); A.eco(); if (S.tab === 'settings') list(); },
  msound() { MO.sound = !MO.sound; document.querySelectorAll('#tok video').forEach(v => { v.muted = !!v.closest('.tk').querySelector('audio') || !MO.sound; }); document.querySelectorAll('#tok audio').forEach(a => { a.muted = !MO.sound; const t = a.closest('.tk').getBoundingClientRect().top; if (MO.sound && t > -50 && t < innerHeight / 2) a.play().catch(() => {}); }); document.querySelectorAll('#tok .tks').forEach(b => { b.innerHTML = I(MO.sound ? 'volume-2' : 'volume-x'); }); },
  async mlike(id) {
    const m = momOf(id); if (!m) return; const on = m.moment_likes.some(x => x.user_id === S.me.id);
    await run(on ? sb.from('moment_likes').delete().eq('moment_id', id).eq('user_id', S.me.id) : sb.from('moment_likes').insert({ moment_id: id, user_id: S.me.id }));
    m.moment_likes = on ? m.moment_likes.filter(x => x.user_id !== S.me.id) : [...m.moment_likes, { user_id: S.me.id }]; momPatch();
  },
  mcom: momComments,
  async mcdel(v) { const [c, id] = v.split('|'); await run(sb.from('moment_comments').delete().eq('id', c)); const m = momOf(id); if (m) m.moment_comments = m.moment_comments.filter(x => x.id !== c); momPatch(); momComments(id); },
  mdel(id) { sheet('Supprimer le moment ?', `<p class="mut">Il disparaît pour tout le monde, avec ses photos ou sa vidéo, ses J’aime et ses commentaires.</p><button class="b miss" data-a="mdelok" data-v="${esc(id)}">Supprimer</button>`); },
  async mdelok(id) {
    const m = momOf(id), f = m ? [...m.photos, m.video, m.poster, m.audio].filter(Boolean) : []; if (f.length) await run(sb.storage.from('moments').remove(f));
    await run(sb.from('moments').delete().eq('id', id)); $('#sheet').close(); toast('Moment supprimé'); MO.list = MO.list?.filter(x => x.id !== id); $(`#tok [data-id="${id}"]`)?.remove();
  },
});
Object.assign(F, {
  async moment() {
    const body = $('#mtx').value.trim() || null, subtitle = $('#mst').value.trim() || null, light = MO.vid && $('#mlt').checked, btn = $('[data-f=moment] .b'), id = crypto.randomUUID(), box = sb.storage.from('moments'), sent = [], up = async (b, ext, type) => { const p = `${S.me.id}/${id}/${crypto.randomUUID()}.${ext}`; await run(box.upload(p, b, { contentType: type })); sent.push(p); return p; };
    if (!body && !MO.pics.length && !MO.vid) { toast('Ajoutez une photo, une vidéo ou quelques mots'); return $('#mtx').focus(); }
    let vf = MO.vid?.f; if (light) { const s = await shrink(vf, x => { btn.textContent = `Allègement de la vidéo… ${Math.round(x * 100)} %`; }); btn.textContent = 'Publier'; if (s) vf = s; }
    if (MO.vid || MO.pics.length) await run(sb.rpc('storage_check'));
    try {
      let row = { id, user_id: S.me.id, body, subtitle, photos: [] };
      if (MO.vid) { toast('Envoi de la vidéo…'); const poster = await up(MO.vid.b, 'jpg', 'image/jpeg'), vt = vf.type.split(';')[0], video = await up(vf, VEXT[vt], vt); row = { ...row, video, poster }; }
      else for (const x of MO.pics) row.photos.push(await up(x.b, 'jpg', 'image/jpeg'));
      if (MO.aud) row.audio = await up(MO.aud.f, AEXT[MO.aud.t], MO.aud.t);
      await run(sb.from('moments').insert(row));
    } catch (e) { if (sent.length) box.remove(sent).then(() => {}); throw e; }
    MO.sent = true; DB.del('files', draftKey()).catch(() => {}); momFree(); $('#sheet').close(); toast('Moment publié'); MO.list = null; list(); loadMoms();
  },
  async mcomment() {
    const body = $('#mct').value.trim(), id = $('#mci').value; if (!body) return $('#mct').focus();
    const c = await run(sb.from('moment_comments').insert({ moment_id: id, user_id: S.me.id, body }).select('id, user_id, body, created_at').single());
    const m = momOf(id); if (m) m.moment_comments = [...m.moment_comments, c]; momPatch(); momComments(id);
  },
});
/* ---------- Comptes officiels : canaux vérifiés par la modération, avec des articles et un lien vers la boutique du propriétaire. ---------- */
const OF = { feed: null, list: null, more: false, fail: false, cover: null };
const ofc = c => c?.official === 'yes' ? `<span class="ofc" title="Compte officiel" aria-label="Compte officiel">${I('badge-check')}</span>` : '';
const artText = (t, n) => { const x = String(t || '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n).replace(/\s\S*$/, '') + '…' : x; };
async function loadOfc(older) {
  try {
    const [f, l] = await Promise.all([run(sb.rpc('official_feed', { p_before: older || null })), older ? OF.list : run(sb.rpc('official_list'))]);
    OF.feed = older ? [...OF.feed, ...f] : f; OF.list = l; OF.more = f.length === 30; OF.fail = false;
  } catch { OF.fail = true; }
  if (S.tab === 'officials') list();
}
const artCard = (p, c) => `<button class="card art" data-a="article" data-v="${p.id}">${p.cover_url ? `<img src="${esc(p.cover_url)}" alt="" loading="lazy">` : ''}<b>${esc(p.title)}</b><span class="s mut">${esc(artText(p.body, 160))}</span><span class="s mut">${c ? esc(c) + ' · ' : ''}${ago(p.created_at)} · Lire l’article</span></button>`;
function ofcHTML() {
  if (OF.fail) return '<div class="empty"><p>Comptes officiels indisponibles.</p><button class="b sm" data-a="ofload">Réessayer</button></div>';
  if (!OF.feed) return '<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
  const feed = OF.feed.map(p => p.title ? artCard(p, p.channel_name) : `<button class="card" data-a="chan" data-v="${p.channel_id}"><span class="row">${av(p.channel_name, p.channel_avatar, p.channel_id, 'mini')}<b class="grow cut">${esc(p.channel_name)}</b><span class="s mut">${ago(p.created_at)}</span></span><span class="tx">${esc(artText(p.body || brief({ file_type: p.file_type }), 220))}</span></button>`).join('');
  const rows = OF.list.map(c => `<div class="it"><button class="row grow" data-a="chan" data-v="${c.id}">${av(c.name, c.avatar_url, c.id)}<span class="grow"><b class="cut" style="display:block">${esc(c.name)} ${ofc({ official: 'yes' })}</b><span class="s mut cut" style="display:block">${c.description ? esc(c.description) : subs(c)}</span></span></button>${c.mine || c.following ? '' : `<button class="follow" data-a="ofollow" data-v="${c.id}">Suivre</button>`}</div>`).join('');
  return (feed || `<div class="empty"><span class="big-i">${I('badge-check')}</span><h3>Les comptes officiels</h3><p class="mut">Suivez des commerces, associations ou institutions vérifiés pour lire leurs articles ici.</p></div>`)
    + (OF.more ? '<button class="b sm alt more" data-a="ofmore">Voir plus</button>' : '') + (rows ? `<h3 class="sec">Comptes officiels</h3>${rows}` : '');
}
const covIn = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true }); document.body.append(covIn);
covIn.onchange = () => guard(covIn, async () => {
  const f = covIn.files[0]; if (!f) return; const u = URL.createObjectURL(f), i = new Image(); i.src = u;
  try { await i.decode(); const { b } = await toBlob(i, i.naturalWidth, i.naturalHeight, 1280), path = `${S.chan}/${crypto.randomUUID()}.jpg`, box = sb.storage.from('avatars');
    await run(box.upload(path, b, { contentType: 'image/jpeg', cacheControl: '31536000' })); OF.cover = box.getPublicUrl(path).data.publicUrl; athumb();
  } catch (e) { toast(e?.message === 'image' ? 'Image illisible' : explain(e)); } finally { URL.revokeObjectURL(u); }
});
const postAny = id => OF.feed?.find(p => p.id === id) || [...S.posts.values()].flat().find(p => p.id === id);
Object.assign(A, {
  ofload: () => { OF.fail = false; OF.feed = null; list(); return loadOfc(); },
  ofmore: () => loadOfc(OF.feed.at(-1).created_at),
  async ofollow(id) { await run(sb.from('channel_follows').insert({ channel_id: id, user_id: S.me.id })); toast('Compte suivi'); S.chans = null; loadOfc(); },
  article(id) {
    const p = postAny(id); if (!p) return; const c = chanOf(p.channel_id || S.chan), name = p.channel_name || c?.name || '';
    sheet(esc(p.title), `<div class="artv">${p.cover_url ? `<img src="${esc(p.cover_url)}" alt="">` : ''}<p class="s mut">${esc(name)} ${ofc(c || { official: 'yes' })} · ${ago(p.created_at)}</p><div class="pde">${linkify(p.body)}</div>
      ${p.channel_id && S.tab === 'officials' ? `<button class="opt" data-a="chan" data-v="${p.channel_id}">${I('radio')}<b>Ouvrir le compte</b></button>` : ''}</div>`);
  },
  artnew() { OF.cover = null; sheet('Nouvel article', `<form data-f="article"><div class="pth" id="ath"></div><label>Titre<input id="ati" maxlength="120" placeholder="Horaires d’ouverture pour les fêtes"></label><label>Texte<textarea id="atx" rows="10" maxlength="20000"></textarea></label><button class="b">Publier l’article</button><p class="s mut">Vos abonnés le retrouvent dans le canal et dans Actus, Officiels.</p></form>`); athumb(); },
  apic() { covIn.value = ''; covIn.click(); },
  adrop() { OF.cover = null; athumb(); },
  async askofc() { await run(sb.rpc('ask_official', { p_channel: S.chan })); $('#sheet').close(); toast('Demande envoyée à la modération'); await loadChans(); },
  async chanshop() {
    const c = chanOf(S.chan); if (c.shop_id) { await run(sb.from('channels').update({ shop_id: null }).eq('id', c.id)); toast('Boutique déliée'); } else {
      const s = (await run(sb.from('shops').select('id').eq('owner_id', S.me.id).eq('status', 'yes').limit(1)))[0]; if (!s) return toast('Devenez d’abord commerçant, depuis votre profil');
      await run(sb.from('channels').update({ shop_id: s.id }).eq('id', c.id)); toast('Boutique liée au canal'); }
    $('#sheet').close(); await loadChans();
  },
  shopof(id) { $('#sheet').close(); SH.only = id; SH.feed = null; A.tab('shop'); },
  shopall() { SH.only = null; SH.feed = null; loadShop(); list(); },
  async shopmod(v) { const [id, ok] = v.split('|'); await run(sb.rpc('mod_shop', { p_shop: id, p_ok: ok === '1' })); toast(ok === '1' ? 'Commerçant accepté' : 'Demande refusée'); modSheet(); },
  async ofcmod(v) { const [id, ok] = v.split('|'); await run(sb.rpc('mod_official', { p_channel: id, p_ok: ok === '1' })); toast(ok === '1' ? 'Compte officiel accordé' : 'Demande refusée'); modSheet(); },
});
function athumb() { const o = $('#ath'); if (o) o.innerHTML = OF.cover ? `<span><img src="${esc(OF.cover)}" alt="">${ib('x', 'adrop', 'Retirer la couverture')}</span>` : `<button type="button" class="add" data-a="apic" aria-label="Ajouter une couverture">${I('camera')}<span class="s">Couverture</span></button>`; }
const shopMod = l => l.length ? `<h3 class="sec">Demandes de commerçant</h3>` + l.map(s => `<div class="card" style="background:var(--soft)"><b>${esc(s.name)}</b><p class="s">${esc(s.goods)}</p><p class="s">${nf(s.items)} article(s) · ${esc(s.city)} · <a href="tel:${esc(s.phone)}">${esc(s.phone)}</a></p>${s.about ? `<p class="s mut">${esc(s.about)}</p>` : ''}<p class="s mut">Par ${esc(s.owner)} @${esc(s.owner_handle)}, membre depuis le ${new Date(s.member_since).toLocaleDateString('fr-FR')}</p><div class="row"><button class="follow" data-a="shopmod" data-v="${s.id}|1">Accepter</button><button class="follow on" style="background:var(--bg)" data-a="shopmod" data-v="${s.id}|0">Refuser</button></div></div>`).join('') + '<h3 class="sec">Autres demandes et signalements</h3>' : '';
const ofcMod = l => l.length ? `<h3 class="sec">Demandes de compte officiel</h3>` + l.map(c => `<div class="card" style="background:var(--soft)"><div class="row">${av(c.name, c.avatar_url, c.id, 'mini')}<b class="grow">${esc(c.name)}</b></div><p class="s">${c.description ? esc(c.description) + '<br>' : ''}Par ${esc(c.owner)} @${esc(c.owner_handle)} · ${nf(c.followers)} abonné(s)</p><p class="s mut">Vérifiez qu’il s’agit bien de l’organisation nommée avant d’accorder le badge.</p><div class="row"><button class="follow" data-a="ofcmod" data-v="${c.id}|1">Accorder</button><button class="follow on" style="background:var(--bg)" data-a="ofcmod" data-v="${c.id}|0">Refuser</button></div></div>`).join('') + '<h3 class="sec">Signalements</h3>' : '';
Object.assign(F, {
  async article() {
    const title = $('#ati').value.trim(), body = $('#atx').value.trim(); if (title.length < 2) { toast('Donnez un titre à l’article'); return $('#ati').focus(); } if (!body) { toast('Écrivez le texte de l’article'); return $('#atx').focus(); }
    await run(sb.from('posts').insert({ id: crypto.randomUUID(), channel_id: S.chan, title, body, cover_url: OF.cover }));
    OF.cover = null; $('#sheet').close(); toast('Article publié'); loadPosts(S.chan);
  },
});
const artTop = p => `${p.cover_url ? `<img class="shot" src="${esc(p.cover_url)}" alt="" loading="lazy">` : ''}<button class="art2" data-a="article" data-v="${p.id}"><b>${esc(p.title)}</b><span class="s mut">${esc(artText(p.body, 200))}</span><span class="s lire">Lire l’article</span></button>`;
function chanExtra(c) {
  const o = (i, a, t, v = '') => `<button class="opt" data-a="${a}" data-v="${esc(v)}">${I(i)}<b>${t}</b></button>`;
  return o('qr-code', 'chanqr', 'Code QR du canal', c.id) + (c.shop_id ? o('shopping-bag', 'shopof', 'Voir la boutique', c.shop_id) : '') + (!c.mine ? '' : o('newspaper', 'artnew', 'Écrire un article') + o('shopping-bag', 'chanshop', c.shop_id ? 'Délier ma boutique' : 'Lier ma boutique')
    + ((c.official || 'none') === 'none' ? o('badge-check', 'askofc', 'Demander le statut officiel') : `<p class="s mut" style="padding:6px 10px">${c.official === 'yes' ? 'Compte officiel vérifié. Changer son nom, sa photo ou sa description le fait repasser en examen.' : 'Statut officiel : demande en cours d’examen par la modération.'}</p>`));
}
/* ---------- Mini-programmes : petites applications du dépôt (public/mp/), ouvertes dans une fenêtre isolée (sandbox sans allow-same-origin, sans réseau).
   Elles ne parlent à Break que par un pont de messages : méthodes en liste fermée, permissions déclarées ici et accordées par la personne. ---------- */
const MPS = [
  { id: 'convertisseur', name: 'Convertisseur de devises', about: 'FCFA, euro, naira, dollar… plus de 160 devises', icon: 'repeat', perms: [] },
  { id: 'courses', name: 'Liste de courses', about: 'Une liste gardée sur cet appareil, à envoyer à vos proches', icon: 'check-check', perms: ['profil', 'partager'] },
  { id: 'agenda', name: 'Agenda', about: 'Vos rendez-vous, à envoyer dans une discussion', icon: 'calendar-days', perms: ['partager'] },
  { id: 'cagnotte', name: 'Cagnotte', about: 'Qui a donné combien, suivi à la main, sans paiement', icon: 'users', perms: ['partager'] },
  { id: 'annonces', name: 'Petites annonces', about: 'Rédigez une annonce et envoyez-la à vos proches', icon: 'megaphone', perms: ['profil', 'partager'] },
  { id: 'priere', name: 'Horaires de prière', about: 'Les cinq prières du jour, calculées sur l’appareil', icon: 'clock', perms: ['position'] },
  { id: 'meteo', name: 'Météo', about: 'Le temps du jour et des cinq jours à venir', icon: 'sun', perms: ['position'] },
];
const PERMS = { profil: 'connaître votre nom et votre photo de profil', partager: 'préparer un message à envoyer dans la discussion de votre choix', position: 'connaître votre position, arrondie à un kilomètre environ' };
// pont:debut — règles du pont, sans effet de bord (testées par tools/test-pont.js)
const MP_METHODS = { 'ui.toast': null, 'ui.close': null, 'stockage.lire': null, 'stockage.ecrire': null, 'profil.nom': 'profil', 'partager.discussion': 'partager', 'ouvrir.boutique': null, 'ouvrir.canal': null, 'taux.devises': null, 'lieu.position': 'position', 'meteo.prevision': null };
function mpCheck(p, d, hits, now) {
  if (!d || typeof d !== 'object' || d.pont !== 1 || !Number.isInteger(d.id)) return 'Message ignoré';
  if (!Object.hasOwn(MP_METHODS, d.method)) return 'Méthode inconnue';
  let size; try { size = JSON.stringify(d.params ?? null).length; } catch { return 'Paramètres illisibles'; }
  if (size > 65536) return 'Demande trop volumineuse';
  while (hits.length && now - hits[0] > 10000) hits.shift();
  if (hits.length >= 20) return 'Trop de demandes, patientez'; hits.push(now);
  const need = MP_METHODS[d.method]; if (need && !p.perms.includes(need)) return 'Permission non déclarée par ce programme';
  return null;
}
const MP_UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, MP_KEY = /^(?!__)[\w-]{1,40}$/, MP_GEO = x => Number.isFinite(x?.lat) && Number.isFinite(x?.lon) && Math.abs(x.lat) <= 90 && Math.abs(x.lon) <= 180;
// pont:fin
const MP = { cur: null, hits: [] }, mpOk = id => { try { return JSON.parse(mem.get('mp-ok-' + id)) || {}; } catch { return {}; } };
const mpData = id => { try { return JSON.parse(mem.get('mp-data-' + id)) || {}; } catch { return {}; } };
function mpClose() { const d = $('#mp'); if (d.open) d.close(); d.innerHTML = ''; MP.cur = null; MP.hits = []; }
$('#mp').addEventListener('close', () => { $('#mp').innerHTML = ''; MP.cur = null; });
// Demande la permission une fois par programme ; le choix est gardé sur cet appareil.
function mpAsk(p, k) {
  const g = mpOk(p.id); if (k in g) return Promise.resolve(g[k]);
  return new Promise(ok => {
    MP.answer = v => { const x = mpOk(p.id); x[k] = v; mem.set('mp-ok-' + p.id, JSON.stringify(x)); MP.answer = null; $('#sheet').close(); ok(v); };
    sheet('Autorisation', `<p><b>${esc(p.name)}</b> veut ${PERMS[k]}.</p><div class="row"><button class="b grow" data-a="mpyes">Autoriser</button><button class="b alt grow" data-a="mpno">Refuser</button></div><p class="s mut">Vous pourrez retirer cette autorisation dans la liste des mini-programmes.</p>`);
    $('#sheet').addEventListener('close', () => MP.answer && MP.answer(false), { once: true });
  });
}
// Taux de change publics (ExchangeRate-API), demandés par Break et gardés 12 heures : le mini-programme, lui, n'a pas de réseau. Le FCFA garde sa parité fixe.
const FCFA = { EUR: 1, XOF: 655.957, XAF: 655.957 }, oldRates = () => { try { return JSON.parse(mem.get('taux')); } catch { return null; } };
async function mpRates() {
  const c = oldRates(); if (c && Date.now() - c.at < 12 * 3600e3) return c.v;
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/EUR').then(x => x.json()); if (r?.result !== 'success') throw Error('taux');
    const t = Object.fromEntries(Object.entries(r.rates || {}).filter(([k, n]) => /^[A-Z]{3}$/.test(k) && Number.isFinite(n) && n > 0));
    const v = { base: 'EUR', maj: r.time_last_update_unix * 1000, taux: { ...t, ...FCFA } }; mem.set('taux', JSON.stringify({ at: Date.now(), v })); return v;
  } catch { return c ? { ...c.v, ancien: true } : { base: 'EUR', maj: null, taux: FCFA, horsLigne: true }; }
}
// Météo (Open-Meteo, sans clé), demandée par Break pour le mini-programme, avec une position arrondie à 10 km environ. Gardée une heure.
async function mpWeather(lat, lon) {
  const a = Math.round(lat * 10) / 10, o = Math.round(lon * 10) / 10; try { const c = JSON.parse(mem.get('meteo')); if (c.k === a + ',' + o && Date.now() - c.at < 3600e3) return c.v; } catch {}
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${a}&longitude=${o}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=6`, { referrerPolicy: 'no-referrer' }).then(x => x.ok ? x.json() : Promise.reject(Error('Météo indisponible'))).catch(() => { throw Error('Météo indisponible pour l’instant'); });
  const v = { maintenant: r.current, jours: r.daily, fuseau: r.timezone }; mem.set('meteo', JSON.stringify({ k: a + ',' + o, at: Date.now(), v })); return v;
}
async function mpRun(p, m, x) {
  if (m === 'ui.toast') return void toast(String(x?.text ?? '').slice(0, 200));
  if (m === 'ui.close') return void mpClose();
  if (m === 'taux.devises') return mpRates();
  if (m === 'meteo.prevision') { if (!MP_GEO(x)) throw Error('Lieu inconnu'); return mpWeather(x.lat, x.lon); }
  if (m === 'stockage.lire') { if (!MP_KEY.test(x?.key || '')) throw Error('Clé invalide'); return mpData(p.id)[x.key] ?? null; }
  if (m === 'stockage.ecrire') {
    if (!MP_KEY.test(x?.key || '')) throw Error('Clé invalide'); const o = mpData(p.id); if (x.value == null) delete o[x.key]; else o[x.key] = x.value;
    const s = JSON.stringify(o); if (s.length > 102400) throw Error('Stockage plein (100 Ko)'); mem.set('mp-data-' + p.id, s); return true;
  }
  if (m === 'ouvrir.boutique') { if (!MP_UUID.test(x?.id || '')) throw Error('Boutique inconnue'); mpClose(); SH.only = x.id; SH.feed = null; return void A.tab('shop'); }
  if (m === 'ouvrir.canal') { if (!MP_UUID.test(x?.id || '')) throw Error('Canal inconnu'); mpClose(); return void A.chan(x.id); }
  const k = MP_METHODS[m]; if (!await mpAsk(p, k)) throw Error('Autorisation refusée');
  if (m === 'profil.nom') return { nom: S.me.name, photo: S.me.avatar_url || null };
  if (m === 'lieu.position') { try { const g = await locate(); return { lat: Math.round(g.lat * 100) / 100, lon: Math.round(g.lon * 100) / 100 }; } catch { throw Error('Position indisponible : autorisez-la pour Break, ou choisissez une ville'); } }
  if (m === 'partager.discussion') {
    const t = String(x?.text ?? '').trim().slice(0, 2000); if (!t) throw Error('Rien à partager');
    return new Promise((ok, no) => {
      MP.share = { t, ok }; sheet('Envoyer dans…', `<div class="q" style="margin:0;white-space:pre-wrap">${esc(t)}</div>${S.convs.slice(0, 50).map(c => `<button class="opt" data-a="mpto" data-v="${c.id}">${pic(c)}<b class="grow cut">${esc(title(c))}</b></button>`).join('') || '<p class="mut">Aucune discussion.</p>'}<p class="s mut">Le message s’affiche dans la discussion : c’est vous qui l’envoyez.</p>`);
      $('#sheet').addEventListener('close', () => { if (MP.share) { MP.share = null; no(Error('Partage annulé')); } }, { once: true });
    });
  }
}
addEventListener('message', e => {
  const f = $('#mp iframe'), p = MP.cur; if (!p || !f || e.source !== f.contentWindow) return;  // l'origine d'une fenêtre isolée est « null » : on vérifie la fenêtre elle-même
  const d = e.data, no = mpCheck(p, d, MP.hits, Date.now()); if (no === 'Message ignoré') return;
  const reply = (ok, r) => f.contentWindow?.postMessage({ pont: 1, id: d.id, ok, ...(ok ? { result: r ?? null } : { error: String(r) }) }, '*');
  if (no) return reply(false, no);
  mpRun(p, d.method, d.params).then(r => reply(true, r), err => reply(false, err?.message || 'Refusé'));
});
Object.assign(A, {
  mps() {
    sheet('Mini-programmes', MPS.map(p => { const g = Object.entries(mpOk(p.id)).filter(([, v]) => v); return `<div class="it"><button class="row grow" data-a="mpopen" data-v="${p.id}"><span class="ib">${I(p.icon)}</span><span class="grow"><b class="cut" style="display:block">${esc(p.name)}</b><span class="s mut">${esc(p.about)}</span></span></button>${g.length ? `<button class="lnk" data-a="mpforget" data-v="${p.id}">Retirer ses autorisations</button>` : ''}</div>`; }).join('')
      + '<p class="s mut">Ils s’ouvrent dans une fenêtre isolée : ils ne voient ni vos messages ni vos contacts, et ne peuvent rien envoyer sur Internet. Ils ne demandent votre nom ou un partage qu’avec votre accord.</p>');
  },
  mpopen(id) {
    const p = MPS.find(x => x.id === id); if (!p) return; $('#sheet').close(); MP.cur = p; MP.hits = [];
    $('#mp').innerHTML = `<header class="bar">${ib('x', 'mpclose', 'Fermer')}<b class="grow cut">${esc(p.name)}</b></header><iframe src="/mp/${p.id}/" sandbox="allow-scripts" referrerpolicy="no-referrer" allow="" title="${esc(p.name)}"></iframe>`;
    $('#mp').showModal();
  },
  mpclose: mpClose,
  mpforget(id) { mem.set('mp-ok-' + id, null); toast('Autorisations retirées'); A.mps(); },
  mpyes() { MP.answer?.(true); }, mpno() { MP.answer?.(false); },
  mpto(id) { const s = MP.share; if (!s) return; MP.share = null; $('#sheet').close(); mpClose(); openChat(id); setTimeout(() => { const t = $('#txt'); if (t) { t.value = s.t; grow(); t.focus(); } }, 50); s.ok(true); },
});
/* ---------- Suppressions de son côté : message ou discussion pour moi, appels, commandes terminées, boutique, compte. ---------- */
const sure = (t, d, a, l, v = '') => sheet(t, `<p class="mut">${d}</p><button class="b miss" data-a="${a}" data-v="${esc(v)}">${l}</button>`);
Object.assign(A, {
  async hidemsg(id) { $('#sheet').close(); await run(sb.rpc('hide_message', { p_message: id })); const l = S.msgs.get(S.chat); if (l) S.msgs.set(S.chat, l.filter(m => m.id !== id)); log(true); toast('Message supprimé pour vous'); },
  clearconv() { sure('Effacer la discussion ?', 'Tous les messages et appels de cette discussion disparaissent de votre côté. L’autre personne garde les siens. La discussion revient si on vous écrit à nouveau.', 'clearok', 'Effacer de mon côté'); },
  async clearok() { const c = S.chat; await run(sb.rpc('clear_conversation', { p_conversation: c })); $('#sheet').close(); S.chat = null; S.msgs.delete(c); stopRoom(); await refresh(); draw(); toast('Discussion effacée de votre côté'); },
  async callhide(id) { await run(sb.rpc('hide_calls', { p_calls: [id] })); S.calls = (S.calls || []).filter(c => c.id !== id); callRows(); },
  callsclear() { sure('Effacer l’historique des appels ?', 'Les appels disparaissent de votre historique seulement.', 'callsok', 'Tout effacer'); },
  async callsok() { await run(sb.rpc('hide_calls', { p_calls: (S.calls || []).filter(c => c.ended_at).map(c => c.id) })); $('#sheet').close(); toast('Historique effacé'); loadCalls(); },
  async ohide(id) { await run(sb.rpc('hide_order', { p_order: id })); toast('Commande retirée de votre liste'); loadShop(); },
  shopclose() { if (!trader()) return sure('Retirer la demande ?', 'Votre demande de commerçant est supprimée. Vous pourrez en refaire une plus tard.', 'shopcloseok', 'Retirer ma demande'); sure('Fermer la boutique ?', 'Vos articles et leurs photos sont supprimés, et vous n’avez plus accès aux commandes passées. Vos clients gardent les leurs, et les avis reviennent si vous rouvrez une boutique. Les commandes en cours doivent d’abord être livrées ou refusées.', 'shopcloseok', 'Fermer la boutique'); },
  async shopcloseok() {
    const ph = (SH.prods || []).flatMap(p => p.photos).map(photoPath).filter(Boolean);
    await run(sb.rpc('close_shop')); if (ph.length) sb.storage.from('avatars').remove(ph).then(() => {});
    $('#sheet').close(); toast(trader() ? 'Boutique fermée' : 'Demande retirée'); SH.mine = null; SH.prods = SH.inbox = null; loadShop();
  },
  delacct() { sheet('Supprimer mon compte ?', `<form data-f="delacct"><p>Votre profil, vos statuts, moments, canaux et votre boutique sont supprimés définitivement. <b>On ne peut pas revenir en arrière.</b></p><p class="s mut">Les messages et fichiers déjà envoyés restent chez vos correspondants, sous le nom « Ancien membre ». Pour les effacer, supprimez-les avant.</p><label>Écrivez SUPPRIMER pour confirmer<input id="dac" autocomplete="off" autocapitalize="characters"></label><button class="b miss">Supprimer mon compte</button></form>`); },
});
// Fichiers rangés dans un dossier à mon nom (ou à celui de ma boutique, de mes canaux) : retirés avant le compte.
async function myFiles(bucket, dir, deep) {
  const l = (await sb.storage.from(bucket).list(dir, { limit: 1000 })).data || [];
  return (await Promise.all(l.map(x => x.id ? [`${dir}/${x.name}`] : deep ? myFiles(bucket, `${dir}/${x.name}`, false) : []))).flat();
}
Object.assign(F, {
  async delacct() {
    if ($('#dac').value.trim().toUpperCase() !== 'SUPPRIMER') { toast('Écrivez SUPPRIMER pour confirmer'); return $('#dac').focus(); }
    const me = S.me.id, dirs = [me, ...(S.chans || []).filter(c => c.mine).map(c => c.id)];
    try { const sh = (await run(sb.from('shops').select('id').eq('owner_id', me)))[0]; if (sh) dirs.push(sh.id);
      const av = (await Promise.all(dirs.map(d => myFiles('avatars', d, false)))).flat(), mo = await myFiles('moments', me, true);
      if (av.length) await sb.storage.from('avatars').remove(av); if (mo.length) await sb.storage.from('moments').remove(mo);
    } catch {}  // un fichier oublié ici ne doit pas empêcher la suppression du compte
    await run(sb.rpc('delete_account', { p_confirm: 'SUPPRIMER' })); $('#sheet').close(); toast('Compte supprimé');
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});  // le compte n'existe plus : on oublie seulement la session de cet appareil
  },
});
/* ---------- Recherche globale. Les messages, chiffrés de bout en bout, sont cherchés sur cet appareil parmi ceux déjà chargés ;
   une personne se trouve par son identifiant exact, comme ailleurs dans Break : il n'y a pas d'annuaire à parcourir. ---------- */
let findSeq = 0, findT = 0;
const likeOf = q => '%' + q.replace(/[\\%_]/g, m => '\\' + m) + '%', hit = (t, q) => { const i = t.toLowerCase().indexOf(q); if (i < 0) return esc(t.slice(0, 90)); const a = Math.max(0, i - 30); return (a ? '…' : '') + esc(t.slice(a, i)) + '<mark>' + esc(t.slice(i, i + q.length)) + '</mark>' + esc(t.slice(i + q.length, i + q.length + 60)); };
async function findAll(raw) {
  const o = $('#gfr'), k = ++findSeq, q = raw.trim(), lq = q.toLowerCase(); if (!o) return;
  if (q.length < 2) return void (o.innerHTML = '<p class="s mut">Tapez deux lettres au moins : discussions, messages, personnes (identifiant exact), canaux, articles, produits et moments.</p>');
  const convs = S.convs.filter(c => title(c).toLowerCase().includes(lq)).slice(0, 8), msgs = [];
  for (const c of S.convs) for (const m of S.msgs.get(c.id) || []) if (typeof m.body === 'string' && m.body.toLowerCase().includes(lq)) msgs.push([c, m]);
  msgs.sort((a, b) => a[1].created_at < b[1].created_at ? 1 : -1);
  const L = likeOf(q), safe = p => run(p).catch(() => []);
  const [who, ch, art, pr, mo] = await Promise.all([/^@?[\w.]{3,}$/.test(q) ? safe(sb.rpc('find_profile', { p_handle: q })) : [],
    safe(sb.from('channels').select('id, name, avatar_url').ilike('name', L).limit(6)),
    safe(sb.from('posts').select('id, channel_id, title, created_at').not('title', 'is', null).ilike('title', L).order('created_at', { ascending: false }).limit(6)),
    safe(sb.from('products').select('id, shop_id, title, price').eq('active', true).ilike('title', L).limit(6)),
    safe(sb.from('moments').select('id, body, created_at').ilike('body', L).order('created_at', { ascending: false }).limit(6))]);
  if (k !== findSeq || !$('#gfr')) return;
  const sec = (t, l, f) => l.length ? `<h3 class="sec">${t}</h3>` + l.map(f).join('') : '', row = (a, v, ic, t, d) => `<button class="it" data-a="${a}" data-v="${esc(v)}"><span class="ib">${I(ic)}</span><span class="grow"><b class="cut">${t}</b>${d ? `<span class="sub">${d}</span>` : ''}</span></button>`;
  const html = sec('Discussions', convs, c => row('gochat', c.id, 'message-circle', esc(title(c)), ''))
    + sec('Personnes', who.filter(p => p.id !== S.me.id), p => row('prof', p.id, 'user-plus', esc(p.name), '@' + esc(p.handle)))
    + sec('Messages', msgs.slice(0, 20), ([c, m]) => row('gomsg', c.id + '|' + m.id, 'message-circle', esc(title(c)), hit(m.body, lq) + ' · ' + ago(m.created_at)))
    + sec('Canaux', ch, c => row('gochan', c.id, 'radio', esc(c.name), ''))
    + sec('Articles', art, p => row('gochan', p.channel_id, 'newspaper', hit(p.title, lq), ago(p.created_at)))
    + sec('Produits', pr, p => row('goshop', p.shop_id, 'shopping-bag', hit(p.title, lq), fcfa(p.price)))
    + sec('Moments', mo, m => row('gomom', m.id, 'heart', hit(m.body, lq), ago(m.created_at)));
  o.innerHTML = html || `<p class="s mut">Rien pour « ${esc(q)} ». Les messages sont cherchés parmi ceux déjà chargés sur cet appareil.</p>`;
}
Object.assign(A, {
  gfind() { sheet('Rechercher', `<div class="find">${I('search')}<input id="gfq" type="search" placeholder="Rechercher dans Break" aria-label="Rechercher dans Break" autocomplete="off"></div><div id="gfr" class="gfr"></div>`);
    const i = $('#gfq'); i.oninput = () => { clearTimeout(findT); findT = setTimeout(() => findAll(i.value), 300); }; findAll(''); i.focus(); },
  gochat(id) { $('#sheet').close(); A.tab('chats'); openChat(id); },
  gomsg(v) { const [c, m] = v.split('|'); A.gochat(c); setTimeout(() => { const e = $(`#log [data-m="${m}"]`); if (e) { e.scrollIntoView({ block: 'center' }); e.classList.add('flash'); setTimeout(() => e.classList.remove('flash'), 1600); } }, 400); },
  gochan(id) { $('#sheet').close(); A.chan(id); },
  goshop(id) { $('#sheet').close(); SH.only = id; SH.feed = null; A.tab('shop'); },
  gomom(id) { $('#sheet').close(); MO.list = null; MO.one = id; A.tab('moments'); },
  mall() { MO.one = null; A.mload(); },
});
/* ---------- Profils publics et abonnements ---------- */
const FOL = { ids: null };  // les membres que je suis, pour le fil « Abonnements »
async function myFollows() { if (!FOL.ids) FOL.ids = (await run(sb.from('follows').select('followee_id').eq('follower_id', S.me.id).limit(1000))).map(x => x.followee_id); return FOL.ids; }
async function profSheet(id) {
  const [p] = await run(sb.rpc('public_profile', { p_user: id })); if (!p) return toast('Profil indisponible'); const mine = id === S.me.id;
  const l = await run(sb.from('moments').select('id, body, photos, poster').eq('user_id', id).order('created_at', { ascending: false }).limit(12)).catch(() => []);
  const ps = l.map(m => m.poster || m.photos[0]).filter(x => x && !MO.urls.has(x));
  if (ps.length) (await run(sb.storage.from('moments').createSignedUrls(ps, 6 * 3600)).catch(() => [])).forEach(x => x.signedUrl && MO.urls.set(x.path, x.signedUrl));
  const n = (k, v, t) => `<button data-a="pflist" data-v="${id}|${k}"><b>${nf(v)}</b><span class="s mut">${t}</span></button>`, th = m => { const u = m.poster || m.photos[0]; return `<button data-a="gomom" data-v="${m.id}" aria-label="Voir le moment">${u ? `<img src="${murl(u)}" alt="" loading="lazy">` : `<span>${esc((m.body || '').slice(0, 60))}</span>`}${m.poster ? `<i>${I('play')}</i>` : ''}</button>`; };
  sheet(esc(p.name), `<div class="pfh">${av(p.name, p.avatar_url, p.id)}<div class="grow"><b>${esc(p.name)}</b><div class="s mut">@${esc(p.handle)}${p.follows_me && !mine ? ' · vous suit' : ''}</div>${p.about ? `<p class="s">${esc(p.about)}</p>` : ''}</div></div>
    <div class="pfn">${n('followers', p.followers, p.followers > 1 ? 'abonnés' : 'abonné')}${n('following', p.following, p.following > 1 ? 'abonnements' : 'abonnement')}<span><b>${nf(p.moments)}</b><span class="s mut">moments</span></span></div>
    ${mine ? '<p class="s mut">Votre profil public : nom, photo, présentation et moments sont visibles de tous les membres, sauf des personnes bloquées.</p>' : `<div class="row"><button class="b grow" data-a="pfollow" data-v="${id}|${p.i_follow ? 0 : 1}">${p.i_follow ? 'Ne plus suivre' : p.follows_me ? 'Suivre en retour' : 'Suivre'}</button><button class="follow" data-a="direct" data-v="${id}">${I('message-circle')} Message</button></div>`}
    ${p.shop_id && (p.id !== S.me.id || trader()) ? `<button class="it" data-a="goshop" data-v="${p.shop_id}"><span class="ib">${I('shopping-bag')}</span><span class="grow"><b class="cut">${esc(p.shop_name)}</b><span class="sub">Voir la boutique</span></span></button>` : ''}
    ${l.length ? `<div class="pfg">${l.map(th).join('')}</div>` : '<p class="s mut">Aucun moment pour l’instant.</p>'}`);
}
Object.assign(A, {
  prof: profSheet,
  async pfollow(v) { const [id, on] = v.split('|'); await run(on === '1' ? sb.from('follows').insert({ follower_id: S.me.id, followee_id: id }) : sb.from('follows').delete().eq('follower_id', S.me.id).eq('followee_id', id));
    FOL.ids = null; if (MO.scope === 'subs') { MO.list = null; loadMoms(); } toast(on === '1' ? 'Abonnement ajouté' : 'Abonnement retiré'); profSheet(id); },
  async pflist(v) {
    const [id, k] = v.split('|'), fw = k === 'followers', mine = id === S.me.id;
    const rows = await run(sb.from('follows').select('follower_id, followee_id').eq(fw ? 'followee_id' : 'follower_id', id).order('created_at', { ascending: false }).limit(200));
    const ids = rows.map(r => fw ? r.follower_id : r.followee_id), who = ids.length ? await run(sb.rpc('public_names', { p_ids: ids })) : [], by = new Map(who.map(p => [p.id, p]));
    sheet(fw ? 'Abonnés' : 'Abonnements', ids.filter(x => by.has(x)).map(x => { const p = by.get(x); return `<div class="it"><button class="row grow" data-a="prof" data-v="${p.id}">${av(p.name, p.avatar_url, p.id)}<span class="grow"><b class="cut">${esc(p.name)}</b><span class="sub">@${esc(p.handle)}</span></span></button>${mine ? `<button class="follow" data-a="pfdrop" data-v="${p.id}|${k}">Retirer</button>` : ''}</div>`; }).join('') || '<p class="mut">Personne pour l’instant.</p>');
  },
  async pfdrop(v) { const [id, k] = v.split('|'); await run(k === 'followers' ? sb.from('follows').delete().eq('follower_id', id).eq('followee_id', S.me.id) : sb.from('follows').delete().eq('follower_id', S.me.id).eq('followee_id', id)); FOL.ids = null; A.pflist(S.me.id + '|' + k); },
  myprof: () => profSheet(S.me.id),
  mscope(k) { if (MO.scope === k) return; MO.scope = k; MO.one = null; MO.list = null; list(); loadMoms(); },
});
// qr:debut
/* Code QR (ISO 18004), mode octets, correction M, versions 1 à 10 : assez pour un lien Break. Rendu en SVG. */
const QR = (() => {
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11D; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0, bit = (x, i) => (x >>> i & 1) === 1;
  const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26], NB = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
  const raw = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; };
  const dataCw = v => Math.floor(raw(v) / 8) - ECC[v] * NB[v];
  function div(d) { const r = new Array(d).fill(0); r[d - 1] = 1; let root = 1; for (let i = 0; i < d; i++) { for (let j = 0; j < d; j++) { r[j] = mul(r[j], root); if (j + 1 < d) r[j] ^= r[j + 1]; } root = mul(root, 2); } return r; }
  function rem(data, dv) { const r = new Array(dv.length).fill(0); for (const b of data) { const f = b ^ r.shift(); r.push(0); dv.forEach((c, i) => { r[i] ^= mul(c, f); }); } return r; }
  const MASK = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => x * y % 2 + x * y % 3 === 0, (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
  function make(text, force) {
    const bytes = [...new TextEncoder().encode(text)]; let v = 1;
    while (v <= 10 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > dataCw(v) * 8) v++;
    if (v > 10) throw Error('Texte trop long pour un code QR');
    const bits = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push(x >>> i & 1); }, cap = dataCw(v) * 8;
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8)); put(0, Math.min(4, cap - bits.length)); put(0, (8 - bits.length % 8) % 8);
    for (let p = 0xEC; bits.length < cap; p ^= 0xEC ^ 0x11) put(p, 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => a << 1 | b, 0));
    const nb = NB[v], be = ECC[v], rc = Math.floor(raw(v) / 8), ns = nb - rc % nb, sl = Math.floor(rc / nb), dv = div(be), blocks = [];
    for (let i = 0, k = 0; i < nb; i++) { const d = data.slice(k, k + sl - be + (i < ns ? 0 : 1)); k += d.length; const e = rem(d, dv); if (i < ns) d.push(0); blocks.push(d.concat(e)); }
    const cw = []; for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== sl - be || j >= ns) cw.push(b[i]); });
    const n = v * 4 + 17, M = [...Array(n)].map(() => Array(n).fill(false)), F = [...Array(n)].map(() => Array(n).fill(false)), set = (x, y, d) => { M[y][x] = d; F[y][x] = true; };
    for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy)); if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, d !== 2 && d !== 4); }
    if (v > 1) { const na = Math.floor(v / 7) + 2, st = Math.ceil((v * 4 + 4) / (na * 2 - 2)) * 2, al = [6]; for (let p = n - 7; al.length < na; p -= st) al.splice(1, 0, p);
      al.forEach((x, i) => al.forEach((y, j) => { if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); })); }
    const fmt = m => { const d = m; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = (d << 10 | r) ^ 0x5412;  // correction M = 00
      for (let i = 0; i <= 5; i++) set(8, i, bit(b, i)); set(8, 7, bit(b, 6)); set(8, 8, bit(b, 7)); set(7, 8, bit(b, 8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(b, i));
      for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(b, i)); for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(b, i)); set(8, n - 8, true); };
    fmt(0);
    if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25); const b = v << 12 | r; for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, c = Math.floor(i / 3); set(a, c, bit(b, i)); set(c, a, bit(b, i)); } }
    let i = 0; for (let right = n - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) { const x = right - j, up = ((right + 1) & 2) === 0, y = up ? n - 1 - vert : vert; if (!F[y][x] && i < cw.length * 8) { M[y][x] = bit(cw[i >>> 3], 7 - (i & 7)); i++; } } }
    const apply = m => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!F[y][x] && MASK[m](x, y)) M[y][x] = !M[y][x]; };
    const score = () => { let s = 0, dark = 0; const line = g => { for (let a = 0; a < n; a++) { let run = 1; const row = []; for (let b = 0; b < n; b++) row.push(g(a, b)); for (let b = 1; b <= n; b++) { if (b < n && row[b] === row[b - 1]) run++; else { if (run >= 5) s += run - 2; run = 1; } }
        const t = row.map(Number).join(''); for (const p of ['10111010000', '00001011101']) for (let k = t.indexOf(p); k >= 0; k = t.indexOf(p, k + 1)) s += 40; } };
      line((a, b) => M[a][b]); line((a, b) => M[b][a]);
      for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = M[y][x]; if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) s += 3; }
      M.forEach(r => r.forEach(c => { dark += c; })); return s + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10; };
    let best = force ?? 0;
    if (force == null) { let low = Infinity; for (let m = 0; m < 8; m++) { apply(m); fmt(m); const s = score(); if (s < low) { low = s; best = m; } apply(m); } }
    apply(best); fmt(best); return M;
  }
  const svg = text => { const M = make(text), n = M.length, q = 4; let d = ''; M.forEach((r, y) => r.forEach((c, x) => { if (c) d += `M${x + q} ${y + q}h1v1h-1z`; }));
    return `<svg viewBox="0 0 ${n + q * 2} ${n + q * 2}" shape-rendering="crispEdges" role="img" aria-label="Code QR"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`; };
  return { make, svg };
})();
// qr:fin
/* ---------- Codes QR : profil, canal, boutique, groupe. Ils portent un lien Break ; l'appareil photo du téléphone suffit à les lire. ---------- */
let scanOn = null;
function qrSheet(t, url, d, extra = '') {
  sheet(t, `<div class="qrc">${QR.svg(url)}</div><p class="s mut" style="text-align:center">${d}</p><div class="row"><button class="b grow" data-a="qrcopy" data-v="${esc(url)}">Copier le lien</button>${navigator.share ? `<button class="follow" data-a="qrshare" data-v="${esc(url)}">${I('share-2')} Partager</button>` : ''}</div>
    ${'BarcodeDetector' in window ? `<button class="it" data-a="scan"><span class="ib">${I('scan-line')}</span><span class="grow"><b>Scanner un code</b><span class="sub">Profil, groupe, canal ou boutique</span></span></button>` : '<p class="s mut">Pour lire un code, visez-le avec l’appareil photo du téléphone.</p>'}${extra}`);
}
function qrOpen(raw) {
  let u; try { u = new URL(raw); } catch { return toast('Ce code n’est pas un lien Break'); } if (u.origin !== location.origin) return toast('Ce code n’est pas un lien Break');
  const q = u.searchParams, id = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/; $('#sheet').close();
  if (/^[a-z0-9_]{3,24}$/.test(q.get('u') || '')) { if (q.get('u') === S.me.handle) return toast('C’est votre propre code'); sheets.new(); $('#fh').value = q.get('u'); return F.find(); }
  if (id.test(q.get('c') || '')) return A.chan(q.get('c'));
  if (id.test(q.get('s') || '')) return A.goshop(q.get('s'));
  if (/^[0-9a-f]{32}$/.test(q.get('g') || '') && A.gjoin) return A.gjoin(q.get('g'));
  toast('Ce code n’est pas un lien Break');
}
Object.assign(A, {
  myqr: () => qrSheet('Mon code QR', `${location.origin}/?u=${S.me.handle}`, `Faites-le scanner pour qu’on vous écrive sur Break : @${esc(S.me.handle)}`),
  chanqr: id => qrSheet('Code QR du canal', `${location.origin}/?c=${id}`, 'Ouvre le canal et propose de s’y abonner.'),
  shopqr: id => qrSheet('Code QR de la boutique', `${location.origin}/?s=${id}`, 'Ouvre directement vos articles.'),
  qrcopy: u => copy(u, 'Lien copié'),
  qrshare: u => navigator.share({ url: u }).catch(() => {}),
  async scan() {
    sheet('Scanner un code', '<video id="scv" class="scv" playsinline muted></video><p class="s mut">Visez un code QR Break.</p>');
    let st; try { st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); } catch { return sheet('Appareil photo bloqué', '<p>Autorisez l’appareil photo pour Break dans les réglages du téléphone ou du navigateur, puis réessayez.</p><button class="b" data-a="close">D’accord</button>'); }
    const v = $('#scv'), stop = () => { clearInterval(scanOn); scanOn = null; st.getTracks().forEach(t => t.stop()); }; if (!v) return stop();
    v.srcObject = st; await v.play().catch(() => {}); $('#sheet').addEventListener('close', stop, { once: true });
    const bd = new BarcodeDetector({ formats: ['qr_code'] }); clearInterval(scanOn);
    scanOn = setInterval(async () => { const [c] = await bd.detect(v).catch(() => []); if (c?.rawValue) { stop(); qrOpen(c.rawValue); } }, 350);
  },
});
/* ---------- Groupes : épingle, sondages, @mentions, rôles, lien d'invitation. Un sondage est un message chiffré comme les autres ;
   la base ne garde que le numéro du choix de chacun. ---------- */
const GX = { pin: new Map(), votes: new Map(), ttl: new Map() }, POLL = /^📊 (.{1,200})\n((?:• .{1,100}(?:\n|$)){2,12})$/u;
const pollOf = b => { const x = POLL.exec(b || ''); return x && { q: x[1], o: x[2].split('\n').filter(Boolean).map(s => s.slice(2)) }; };
async function grpExtras(c) {
  try { const [[x], v] = await Promise.all([run(sb.from('conversations').select('pinned_id, ttl').eq('id', c)), run(sb.from('poll_votes').select('message_id, user_id, choice').eq('conversation_id', c))]);
    const m = new Map(); v.forEach(r => { if (!m.has(r.message_id)) m.set(r.message_id, []); m.get(r.message_id).push(r); }); GX.pin.set(c, x?.pinned_id || null); GX.ttl.set(c, x?.ttl || null); GX.votes.set(c, m);
    if (S.chat === c) log(true); } catch {}
}
function pinBar() {
  const o = $('#log'), id = S.chat && GX.pin.get(S.chat); let b = $('#pinb'); if (!o) return; if (!id) return void b?.remove();
  if (!b) { b = document.createElement('button'); b.id = 'pinb'; b.className = 'pinb'; b.dataset.a = 'jump'; o.before(b); }
  const m = S.msgs.get(S.chat)?.find(x => x.id === id); b.dataset.v = id; b.innerHTML = `${I('pin')}<span class="grow cut"><b>Message épinglé</b> ${m ? esc(pollOf(m.body) ? '📊 ' + pollOf(m.body).q : brief(m)) : ''}</span>`;
}
function bodyHTML(m, c) {
  const p = pollOf(m.body);
  if (p) { const v = GX.votes.get(c.id)?.get(m.id) || [], mine = v.find(x => x.user_id === S.me.id)?.choice, t = v.length;
    return `<span class="poll"><b>${esc(p.q)}</b>${p.o.map((o, i) => { const n = v.filter(x => x.choice === i).length; return `<button data-a="vote" data-v="${m.id}|${i}" aria-pressed="${mine === i}"><i style="width:${t ? Math.round(n * 100 / t) : 0}%"></i><span class="grow">${esc(o)}</span><b>${n}</b></button>`; }).join('')}<span class="s mut">Sondage · ${t} vote${t > 1 ? 's' : ''}${mine != null ? ' · touchez votre choix pour le retirer' : ''}</span></span>`; }
  const h = linkify(m.body); if (c.kind !== 'group') return h; const hs = new Set(people(c.id).map(x => x.handle));
  return h.replace(/(^|[\s(>])@([a-z0-9_]{3,24})\b/g, (a, s, k) => hs.has(k) ? `${s}<b class="mn${k === S.me.handle ? ' me' : ''}">@${k}</b>` : a);
}
function mentionHint() {
  const t = $('#txt'), c = conv(S.chat); let b = $('#mnt'); if (!t) return;
  const x = c?.kind === 'group' && /(^|\s)@([a-z0-9_]{0,24})$/i.exec(t.value.slice(0, t.selectionStart)), k = x ? x[2].toLowerCase() : '';
  const l = x ? people(c.id).filter(p => p.id !== S.me.id && p.handle && (p.handle.startsWith(k) || p.name.toLowerCase().startsWith(k))).slice(0, 5) : [];
  if (!l.length) return void b?.remove();
  if (!b) { b = document.createElement('div'); b.id = 'mnt'; b.className = 'mnt'; $('#comp').before(b); }
  b.innerHTML = l.map(p => `<button type="button" data-a="mention" data-v="${esc(p.handle)}">${av(p.name, p.avatar_url, p.id, 'mini')}<b class="cut">${esc(p.name)}</b><span class="s mut">@${esc(p.handle)}</span></button>`).join('');
}
document.addEventListener('input', e => { if (e.target.id === 'txt') mentionHint(); });
function sendBody(v) { const m = { id: crypto.randomUUID(), conversation_id: S.chat, sender_id: S.me.id, body: v, reply_to: null, created_at: new Date().toISOString(), reactions: [] }; if (!S.msgs.has(S.chat)) S.msgs.set(S.chat, []); merge(S.chat, [m]); deliver(m); }
const pollRow = () => '<input class="pop" maxlength="100" placeholder="Choix">';
Object.assign(A, {
  mention(h) { const t = $('#txt'), i = t.selectionStart, a = t.value.slice(0, i).replace(/@[a-z0-9_]*$/i, '@' + h + ' '); t.value = a + t.value.slice(i); t.focus(); t.selectionStart = t.selectionEnd = a.length; grow(); $('#mnt')?.remove(); },
  poll() { sheet('Nouveau sondage', `<form data-f="poll"><label>Question<input id="poq" maxlength="200" placeholder="On se retrouve quand ?"></label><div id="pol" class="pol">${pollRow()}${pollRow()}</div><button type="button" class="follow" data-a="pollmore">${I('plus')} Ajouter un choix</button><button class="b">Envoyer le sondage</button><p class="s mut">Une réponse par personne. Chacun voit le nombre de voix de chaque choix.</p></form>`); $('#poq').focus(); },
  pollmore() { const l = $('#pol'); if (l.children.length >= 12) return toast('12 choix au plus'); l.insertAdjacentHTML('beforeend', pollRow()); l.lastElementChild.focus(); },
  async vote(v) {
    const [mid, n] = v.split('|'), i = +n, c = S.chat, had = GX.votes.get(c)?.get(mid)?.find(x => x.user_id === S.me.id), t = sb.from('poll_votes');
    await run(had ? (had.choice === i ? t.delete().eq('message_id', mid).eq('user_id', S.me.id) : t.update({ choice: i }).eq('message_id', mid).eq('user_id', S.me.id)) : t.insert({ message_id: mid, conversation_id: c, user_id: S.me.id, choice: i }));
    await grpExtras(c);
  },
  async pin(id) { const c = S.chat, off = GX.pin.get(c) === id; await run(sb.rpc('pin_message', { p_conversation: c, p_message: off ? null : id })); GX.pin.set(c, off ? null : id); $('#sheet').close(); pinBar(); toast(off ? 'Épingle retirée' : 'Message épinglé'); },
  async grole(id) { const c = S.chat, p = people(c).find(x => x.id === id); await run(sb.rpc('set_role', { p_conversation: c, p_user: id, p_role: p?.role === 'admin' ? 'member' : 'admin' })); await refresh(); A.info(); toast(p?.role === 'admin' ? 'N’est plus administrateur' : 'Nommé administrateur'); },
  async ginv(mode) { const c = S.chat, code = await run(sb.rpc('group_invite', { p_conversation: c, p_mode: mode === 'new' ? 'new' : 'get' }));
    qrSheet('Inviter dans le groupe', `${location.origin}/?g=${code}`, 'Toute personne qui a ce lien ou ce code peut rejoindre le groupe.', `<button class="opt" data-a="ginv" data-v="new">${I('repeat')}<b>Changer le lien</b></button><button class="opt miss" data-a="ginvoff">${I('x')}<b>Désactiver le lien</b></button>`); if (mode === 'new') toast('Nouveau lien : l’ancien ne marche plus'); },
  async ginvoff() { await run(sb.rpc('group_invite', { p_conversation: S.chat, p_mode: 'off' })); $('#sheet').close(); toast('Lien d’invitation désactivé'); },
  async gjoin(code) {
    const [p] = await run(sb.rpc('invite_preview', { p_code: code })); if (!p) return sheet('Lien expiré', '<p>Ce lien d’invitation n’est plus valable. Demandez-en un nouveau à un administrateur du groupe.</p><button class="b" data-a="close">D’accord</button>');
    if (p.joined) { await refresh(); return openChat(p.id); }
    sheet('Rejoindre le groupe', `<div class="center">${bigAv(p.name, p.avatar_url, p.id)}<h2>${esc(p.name)}</h2><p class="mut">${p.members} membre${p.members > 1 ? 's' : ''}</p></div><button class="b" data-a="gjoinok" data-v="${esc(code)}">Rejoindre</button><p class="s mut">Les messages envoyés avant votre arrivée restent illisibles pour vous : ils sont chiffrés de bout en bout.</p>`);
  },
  async gjoinok(code) { const id = await run(sb.rpc('join_group', { p_code: code })); await refresh(); $('#sheet').close(); openChat(id); toast('Bienvenue dans le groupe'); },
});
Object.assign(F, {
  poll() { const q = $('#poq').value.trim().replace(/\s+/g, ' '), o = [...document.querySelectorAll('#pol .pop')].map(x => x.value.trim().replace(/\s+/g, ' ')).filter(Boolean);
    if (!q) return $('#poq').focus(); if (o.length < 2) return toast('Deux choix au moins'); if (new Set(o).size !== o.length) return toast('Deux choix sont identiques');
    sendBody(`📊 ${q}\n${o.map(x => '• ' + x).join('\n')}`); $('#sheet').close(); },
});
/* ---------- Messages éphémères et programmés. Un message programmé est chiffré ici, tout de suite ; la base le publie à l'heure dite. ---------- */
const EPH = [[null, 'Désactivés'], [3600, '1 heure'], [86400, '24 heures'], [604800, '7 jours'], [7776000, '90 jours']], ttlName = t => EPH.find(x => x[0] === (t || null))?.[1];
const unexp = m => !m.expires_at || new Date(m.expires_at) > Date.now();
setInterval(() => { const l = S.chat && S.msgs.get(S.chat); if (l?.some(m => !unexp(m))) { S.msgs.set(S.chat, l.filter(unexp)); log(true); } }, 30e3);
const localAt = d => { const z = new Date(d - d.getTimezoneOffset() * 6e4); return z.toISOString().slice(0, 16); };
// Messages programmés refusés à l'heure dite (discussion quittée, blocage, clé changée) : montrés une fois par ouverture de Break.
const progSeen = new Set();
async function progFails() {
  const l = (await run(sb.from('scheduled_messages').select('id, conversation_id, sender_id, body, enc, ek, send_at').not('failed_at', 'is', null).order('send_at').limit(50)).catch(() => [])).filter(m => !progSeen.has(m.id));
  if (!l.length || document.querySelector('dialog[open]')) return; await E2E.open(l); if (document.querySelector('dialog[open]')) return; l.forEach(m => progSeen.add(m.id)); PROG = l; progBox();
}
let PROG = [];
function progBox() {
  if (!PROG.length) return $('#sheet').close();
  sheet(PROG.length > 1 ? 'Messages programmés non envoyés' : 'Message programmé non envoyé', PROG.map(m => { const c = conv(m.conversation_id);
    return `<div class="ord"><b class="cut">${c ? esc(title(c)) : 'Discussion quittée'}</b><p class="s mut">Prévu le ${esc(new Date(m.send_at).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }))}</p><p class="s">${m.locked ? 'Message chiffré, illisible sur cet appareil' : esc(m.body || '')}</p><div class="row">${c && !m.locked ? `<button class="b sm" data-a="progagain" data-v="${m.id}">Envoyer maintenant</button>` : ''}<button class="b sm alt" data-a="progdrop" data-v="${m.id}">Supprimer</button></div></div>`; }).join(''));
}
async function progList(c) {
  const l = await run(sb.from('scheduled_messages').select('id, conversation_id, sender_id, body, enc, ek, send_at').eq('conversation_id', c).is('failed_at', null).order('send_at')).catch(() => []); await E2E.open(l);
  return l.length ? `<h3 class="sec">Déjà programmés</h3>${l.map(r => `<div class="opt">${I('clock')}<span class="grow"><b>${esc(new Date(r.send_at).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</b><span class="s mut cut" style="display:block">${r.locked ? 'Message chiffré' : esc(r.body || '')}</span></span><button class="follow" data-a="progdel" data-v="${r.id}">Annuler</button></div>`).join('')}` : '';
}
Object.assign(A, {
  async prog() {
    const c = S.chat, d = new Date(Date.now() + 3600e3); d.setMinutes(0, 0, 0);
    sheet('Programmer un message', `<form data-f="prog"><label>Message<textarea id="pgt" rows="3" maxlength="4000"></textarea></label><label>Envoyer le<input id="pga" type="datetime-local" value="${localAt(d)}" min="${localAt(new Date(Date.now() + 120e3))}" max="${localAt(new Date(Date.now() + 30 * 864e5))}"></label><button class="b">Programmer</button><p class="s mut">Chiffré dès maintenant sur cet appareil, il part à l’heure dite même si Break est fermé. Jusqu’à un mois à l’avance.</p></form><div id="pgl"></div>`);
    $('#pgt').focus(); const h = await progList(c); if ($('#pgl') && S.chat === c) $('#pgl').innerHTML = h;
  },
  async progagain(id) {
    const x = PROG.find(m => m.id === id); if (!x) return; const m = { id: crypto.randomUUID(), conversation_id: x.conversation_id, sender_id: S.me.id, reply_to: null, created_at: new Date().toISOString(), reactions: [], body: x.body }; if (S.msgs.has(m.conversation_id)) merge(m.conversation_id, [m]);
    await deliver(m); if (m.failed) return; await run(sb.from('scheduled_messages').delete().eq('id', id)); PROG = PROG.filter(y => y.id !== id); toast(m.queued ? 'Le message partira au retour du réseau' : 'Message envoyé'); progBox();
  },
  async progdrop(id) { await run(sb.from('scheduled_messages').delete().eq('id', id)); PROG = PROG.filter(y => y.id !== id); progBox(); },
  async progdel(id) { await run(sb.from('scheduled_messages').delete().eq('id', id)); toast('Message programmé annulé'); const h = await progList(S.chat); if ($('#pgl')) $('#pgl').innerHTML = h; },
  ttl() { const c = conv(S.chat), now = GX.ttl.get(S.chat) || null;
    sheet('Messages éphémères', `<p class="mut">Les nouveaux messages disparaissent pour tout le monde après la durée choisie. Les messages déjà envoyés ne changent pas.${c.kind === 'group' ? ' Seuls les administrateurs règlent la durée.' : ''}</p>${EPH.map(([t, n]) => `<button class="it" data-a="ttlset" data-v="${t ?? ''}" aria-pressed="${t === now}"><span class="grow"><b>${n}</b></span>${t === now ? I('check') : ''}</button>`).join('')}`); },
  async ttlset(v) { const t = v ? +v : null; await run(sb.rpc('set_ttl', { p_conversation: S.chat, p_ttl: t })); GX.ttl.set(S.chat, t); $('#sheet').close(); toast(t ? `Messages éphémères : ${ttlName(t)}` : 'Messages éphémères désactivés'); },
});
Object.assign(F, {
  async prog() {
    const body = $('#pgt').value.trim(), at = new Date($('#pga').value), c = S.chat; if (!body) return $('#pgt').focus();
    if (!(at > Date.now() + 90e3)) return toast('Choisissez une heure dans deux minutes au moins'); if (at > Date.now() + 30 * 864e5) return toast('Un mois à l’avance au plus');
    const m = { id: crypto.randomUUID(), conversation_id: c, sender_id: S.me.id, body, reply_to: null, created_at: new Date().toISOString() }, sealed = await E2E.seal(m);
    await run(sb.from('scheduled_messages').insert({ id: m.id, conversation_id: c, sender_id: S.me.id, body: sealed ? null : body, enc: sealed?.enc || null, ek: sealed?.ek || null, send_at: at.toISOString() }));
    toast('Message programmé pour le ' + at.toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })); A.prog();
  },
});
/* ---------- Boutique : recherche, notes, suivi de livraison, avis ---------- */
const CATS = [['mode', 'Mode'], ['beaute', 'Beauté'], ['alimentation', 'Alimentation'], ['maison', 'Maison'], ['electronique', 'Électronique'], ['services', 'Services'], ['autre', 'Autre']];
const feedQ = () => { let q = sb.from('products').select(FEED).eq('active', true); if (SH.only) q = q.eq('shop_id', SH.only); if (SH.q) q = q.ilike('title', likeOf(SH.q)); return q.order('created_at', { ascending: false }).limit(PAGE); };
async function shopRates(l) { const ids = [...new Set(l.map(p => p.shop_id))].filter(i => !SH.rate.has(i)); if (!ids.length) return; (await run(sb.rpc('shop_ratings', { p_shops: ids })).catch(() => [])).forEach(r => SH.rate.set(r.shop_id, r)); ids.forEach(i => SH.rate.has(i) || SH.rate.set(i, null)); }
const stars = n => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n)), rateTxt = r => r ? `${stars(r.stars)} ${String(r.stars).replace('.', ',')} · ${r.reviews} avis` : '';
const shopTools = () => `<form class="find" data-f="shfind">${I('search')}<input id="shq" type="search" placeholder="Chercher un article" aria-label="Chercher un article" value="${esc(SH.q || '')}"></form>`;
function oSteps(x) {
  const t = d => d ? new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '', l = [['Commandée', x.created_at], ['Acceptée', x.accepted_at], ['En route', x.shipped_at], [x.status === 'delivered' ? 'Livrée' : x.status === 'refused' ? 'Refusée' : x.status === 'cancelled' ? 'Annulée' : '', x.done_at]].filter(([n, d]) => n && d);
  return `<ol class="osteps">${l.map(([n, d]) => `<li><b>${n}</b> <span class="mut">${t(d)}</span></li>`).join('')}</ol>${x.seller_note ? `<p class="s">« ${esc(x.seller_note)} »</p>` : ''}`;
}
Object.assign(A, {
  oship(id) { sheet('Commande en route', `<form data-f="oship"><input type="hidden" id="osi" value="${esc(id)}"><label>Un mot pour le client<input id="osn" maxlength="200" placeholder="Le livreur arrive vers 15 h"></label><button class="b">Prévenir le client</button><p class="s mut">Le client reçoit une notification. Vous pourrez ensuite marquer la commande livrée.</p></form>`); },
  orev(id) { const r = SH.myrev.get(id);
    sheet('Votre avis', `<form data-f="orev"><input type="hidden" id="ori" value="${esc(id)}"><div class="rstars" role="radiogroup" aria-label="Note">${[1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="rs" value="${n}" ${r?.stars === n ? 'checked' : ''}><span aria-hidden="true">★</span><span class="vh">${n} sur 5</span></label>`).join('')}</div><label>Votre avis<textarea id="orb" rows="3" maxlength="500" placeholder="Facultatif">${esc(r?.body || '')}</textarea></label><button class="b">Publier l’avis</button><p class="s mut">Visible des autres membres, avec votre nom.</p>${r ? `<button type="button" class="opt miss" data-a="orevdel" data-v="${esc(id)}">${I('trash-2')}<b>Retirer mon avis</b></button>` : ''}</form>`); },
  async orevdel(id) { await run(sb.from('reviews').delete().eq('order_id', id)); SH.myrev.delete(id); $('#sheet').close(); toast('Avis retiré'); list(); },
  async revs(id) {
    const l = await run(sb.from('reviews').select('stars, body, created_at, buyer_id').eq('shop_id', id).order('created_at', { ascending: false }).limit(50));
    const who = l.length ? new Map((await run(sb.rpc('public_names', { p_ids: [...new Set(l.map(r => r.buyer_id))] }))).map(p => [p.id, p])) : new Map();
    sheet('Avis des clients', l.map(r => `<div class="ord"><div class="row"><b class="grow cut">${esc(who.get(r.buyer_id)?.name || (r.buyer_id === S.me.id ? S.me.name : 'Membre de Break'))}</b><span class="rst">${stars(r.stars)}</span></div>${r.body ? `<p class="s">${esc(r.body)}</p>` : ''}<p class="s mut">${dayName(r.created_at)}</p></div>`).join('') || '<p class="mut">Aucun avis pour l’instant.</p>');
  },
});
Object.assign(F, {
  shfind() { SH.q = $('#shq').value.trim() || null; SH.feed = null; list(); loadShop(); },
  async oship() { await run(sb.rpc('ship_order', { p_order: $('#osi').value, p_note: $('#osn').value.trim() || null })); $('#sheet').close(); toast('Client prévenu'); loadShop(); },
  async orev() { const s = +(document.querySelector('[name=rs]:checked')?.value || 0); if (!s) return toast('Choisissez une note de 1 à 5');
    const id = $('#ori').value, body = $('#orb').value.trim() || null; await run(sb.rpc('review_order', { p_order: id, p_stars: s, p_body: body })); SH.myrev.set(id, { stars: s, body }); $('#sheet').close(); toast('Merci pour votre avis'); list(); },
});
const busy = new WeakSet();
async function guard(el, fn) { if (busy.has(el)) return; busy.add(el); try { await fn(); } catch (e) { toast(explain(e)); } finally { busy.delete(el); } }
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) guard(b, () => A[b.dataset.a](b.dataset.v)); else if (e.target.id === 'sheet') e.target.close(); });
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target.dataset.f; if (f === 'send') F.send(); else guard(e.target, F[f]); });
/* Bouton ou geste « retour » du téléphone : ferme ce qui est ouvert au-dessus, au lieu de quitter Break. Une étape d'historique par écran ouvert. */
const noEmos = () => { const o = $('#emos'); return !!o?.innerHTML && !(o.innerHTML = ''); };
const TRAIL = {
  n: history.state?.n || 0, busy: 0,
  layers: () => [$('#app').classList.contains('open') && !$('#app').hidden && 'pane', ...['story', 'view', 'mp', 'sheet', 'call'].map(k => $('#' + k).open && k)].filter(Boolean),
  sync() {
    if (this.busy) return; const want = this.layers().length;
    while (this.n < want) history.pushState({ n: ++this.n }, '');
    if (this.n > want) { this.busy = setTimeout(() => { this.busy = 0; this.n = history.state?.n || 0; }, 700); history.go(want - this.n); }
  },
  pop(e) {
    this.n = e.state?.n || 0; if (this.busy) { clearTimeout(this.busy); this.busy = 0; return this.sync(); }
    const l = this.layers(); while (l.length > this.n) { const k = l.pop(); if (k === 'call' || (k === 'pane' && noEmos())) break; k === 'pane' ? A.back() : $('#' + k).close(); }
    this.sync();
  },
};
addEventListener('popstate', e => TRAIL.pop(e));
{ const o = new MutationObserver(() => TRAIL.sync()); o.observe($('#app'), { attributes: true, attributeFilter: ['class', 'hidden'] }); ['story', 'view', 'mp', 'sheet', 'call'].forEach(k => o.observe($('#' + k), { attributes: true, attributeFilter: ['open'] })); }
// Ordinateur : Échap referme la discussion.
document.addEventListener('keydown', e => { if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || rec || document.querySelector('dialog[open]') || !$('#app').classList.contains('open')) return; noEmos() || (S.reply ? A.unreply() : A.back()); });
document.addEventListener('keydown', e => { if (story && e.target.id !== 'sr' && !$('#sheet').open && /^Arrow(Left|Right)$/.test(e.key)) return stepStory(e.key === 'ArrowRight' ? 1 : -1); if (e.target.id === 'txt' && e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover:hover)').matches) { e.preventDefault(); e.target.form.requestSubmit(); } });
document.addEventListener('change', e => { if (e.target.id === 'ppause') return void guard(e.target, async () => { const on = e.target.checked, up = await run(sb.from('settings').update({ pause: on }).eq('user_id', S.me.id).select()); if (!up.length) await run(sb.from('settings').insert({ user_id: S.me.id, pause: on })); S.set.pause = on; }); if (e.target.id === 'findme') return void guard(e.target, async () => { const on = e.target.checked, up = await run(sb.from('settings').update({ findable: on }).eq('user_id', S.me.id).select('user_id')); if (!up.length) await run(sb.from('settings').insert({ user_id: S.me.id, findable: on })); S.set.findable = e.target.checked; toast(e.target.checked ? 'Vos contacts peuvent vous retrouver' : 'Vous n’apparaissez plus chez vos contacts'); }); if (e.target.id === 'ptext') { const on = e.target.checked, set = v => mem.set('notif-texte', v ? 'oui' : 'non'); set(on); guard(e.target, () => subscribePush().then(() => toast(on ? 'Texte affiché' : 'Nom seul affiché'), x => { set(!on); e.target.checked = !on; throw x; })); } if (e.target.closest('#pk')) { const p = [...contacts(), ...picked.values()].find(x => x.id === e.target.value); e.target.checked ? picked.set(p.id, p) : picked.delete(p.id); } });
let cqT; document.addEventListener('input', e => { if (e.target.id === 'cq') { S.cq = e.target.value; crows(); clearTimeout(cqT); cqT = setTimeout(loadChans, 300); } if (e.target.id === 'q') { S.q = e.target.value; rows(); } if (e.target.id === 'txt') { grow(); if (e.target.value.trim()) typed(); } if (e.target.id === 'otp') e.target.value = e.target.value.replace(/\D/g, ''); });

/* ---------- Démarrage ---------- */
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; });
addEventListener('appinstalled', () => { installer = null; toast('Break est installé'); });
// Nouvelle version installée : on recharge dès que rien n'est en cours et que l'application n'est plus à l'écran.
if (navigator.serviceWorker) {
  let had = !!navigator.serviceWorker.controller, stale = false;
  // Nouvelle version : installée en arrière-plan, puis appliquée seule dès qu'un instant de calme le permet, sans perdre l'écran en cours.
  let last = Date.now(); ['pointerdown', 'keydown', 'touchmove', 'wheel'].forEach(k => addEventListener(k, () => { last = Date.now(); }, { passive: true, capture: true }));
  const busy = () => call || rec || flushing || vox.id || [...ups.values()].some(m => m.pending) || $('#txt')?.value || document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) && document.activeElement.value;
  const renew = () => { if (!stale || busy()) return; if (!document.hidden && (Date.now() - last < 4000 || LOCK.cfg())) return; if (S.me) store.set('ecran', JSON.stringify({ tab: S.tab, chat: S.chat, chan: S.chan })); location.reload(); };
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(r => { const look = () => { if (!document.hidden && navigator.onLine) r?.update().catch(() => {}); }; document.addEventListener('visibilitychange', look); setInterval(look, 30e3); }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) return void (had = true); if (!stale) setInterval(renew, 2000); stale = true; renew(); });
  document.addEventListener('visibilitychange', renew);
}
const q = new URLSearchParams(location.search);
if (/^[a-z0-9_]{3,24}$/.test(q.get('u') || '')) { store.set('invite', q.get('u')); history.replaceState(null, '', '/'); }
if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(q.get('c') || '')) { store.set('canal', q.get('c')); history.replaceState(null, '', '/'); }
if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(q.get('m') || '')) { store.set('ouvrir', q.get('m')); if (q.get('ok') && /^[0-9a-f-]{36}$/.test(q.get('a') || '')) store.set('repondre', q.get('a')); history.replaceState(null, '', '/'); }
if (q.get('p') === '1') { store.set('pause', '1'); history.replaceState(null, '', '/'); }
if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(q.get('s') || '')) { store.set('ecran', JSON.stringify({ tab: 'shop', shop: q.get('s') })); history.replaceState(null, '', '/'); }
if (/^[0-9a-f]{32}$/.test(q.get('g') || '')) { store.set('groupe', q.get('g')); history.replaceState(null, '', '/'); }
if (q.get('o') === '2') { store.set('ecran', JSON.stringify({ tab: 'orders' })); history.replaceState(null, '', '/'); }
if (q.get('o') === '1') { store.set('ecran', JSON.stringify({ tab: 'myshop' })); history.replaceState(null, '', '/'); }
if (q.get('error')) { history.replaceState(null, '', '/'); setTimeout(() => toast('La connexion n’a pas abouti, réessayez'), 300); }
auth(); LOCK.start();
if (q.get('r')) history.replaceState(null, '', '/');
// Pas d'appel à Supabase dans le rappel lui-même : la bibliothèque y tient un verrou.
sb.auth.onAuthStateChange((ev, s) => setTimeout(() => { bearer = s?.access_token || ''; if (s?.provider_token) gtoken = s.provider_token; if (s) signedIn(s.user.id); else if (ev === 'SIGNED_OUT') signedOut(); else if (ev === 'INITIAL_SESSION') loadProviders(); }, 0));
})();
