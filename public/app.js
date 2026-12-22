{
/* ---------- Outils ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const I = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const ib = (n, a, l, v = '') => `<button type="button" class="ib" data-a="${a}" data-v="${esc(v)}" aria-label="${l}" title="${l}">${I(n)}</button>`;
const logo = () => '<img src="/icons/icon.svg" alt="">';
const G = `<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.500c3.500 0 6.700 1.200 9.200 3.600l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M47 24.600c0-1.600-.2-3.100-.4-4.600H24v9h12.900c-.6 3-2.200 5.500-4.800 7.200l7.700 6C44.400 38 47 31.800 47 24.600z"/><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600l8-6.200z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.400-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>`;
let tt; const toast = t => { const o = $('#toast'); o.textContent = t; if (o.showPopover) { o.popover = 'manual'; if (o.matches(':popover-open')) o.hidePopover(); o.showPopover(); } o.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => o.classList.remove('on'), 3200); };
const HUES = ['#B3264C', '#5B2151', '#17695A', '#2B4C9B', '#A14600', '#6A4C93'];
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
  if (/fetch|network/i.test(m) || !navigator.onLine) return 'Pas de connexion, vérifiez votre réseau';
  return 'L’action n’a pas abouti, réessayez';
}
const run = async p => { const { data, error } = await p; if (error) throw error; return data; };

const sb = supabase.createClient(CONFIG.url, CONFIG.key, { auth: { flowType: 'pkce' } });
const fresh = () => ({ me: null, tab: 'chats', chat: null, filter: 'all', q: '', convs: [], mem: new Map(), msgs: new Map(), more: new Map(), reply: null, typing: new Map(), online: new Set() });
let S = fresh(), step = 'hello', phone = '', providers = null, installer = null, live = null, room = null;

/* ---------- Connexion ---------- */
function auth() {
  $('#auth').hidden = false; $('#app').hidden = true;
  const brand = `<div class="brand">${logo()}<span>Break</span></div>`, back = v => `<button class="row mut" data-a="step" data-v="${v}">${I('arrow-left')} Retour</button>`;
  const p = providers, V = {
    hello: () => `${brand}<h1>Faites une pause avec ceux que vous aimez</h1><p class="mut">Discutez à deux ou en groupe, sur mobile et sur ordinateur.</p>
      ${!p ? '<p class="mut" role="status">Connexion au serveur…</p>' : `${p.google ? `<button class="b" data-a="google">${G} Continuer avec Google</button>` : ''}${p.phone ? `${p.google ? '<div class="or">ou</div>' : ''}<button class="b ${p.google ? 'alt' : ''}" data-a="step" data-v="phone">${I('phone')} Continuer avec mon numéro</button>` : ''}
      ${p.error ? '<p>Le serveur ne répond pas. Vérifiez votre réseau.</p><button class="b" data-a="retry">Réessayer</button>' : !p.google && !p.phone ? '<p>L’inscription ouvre très bientôt. En attendant, vous pouvez parcourir l’application avec des exemples.</p>' : '<p class="mut s">Nouveau ici ? Votre compte est créé à la première connexion.</p>'}`}
      <a class="b ${p && !p.google && !p.phone && !p.error ? '' : 'alt'}" href="/demo/">Voir la démonstration</a><p class="s"><a class="mut" href="/confidentialite/">Confidentialité</a></p>`,
    phone: () => `${back('hello')}<h1>Votre numéro</h1><p class="mut">Vous recevrez un code par SMS pour vérifier que c’est bien vous.</p>
      <form data-f="phone"><label>Numéro avec l’indicatif du pays<input id="tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="+33 6 12 34 56 78" value="${esc(phone)}"></label><button class="b">Recevoir le code</button></form>`,
    code: () => `${back('phone')}<h1>Entrez le code</h1><p class="mut">Envoyé au ${esc(phone)}.</p><form data-f="code"><label>Code à six chiffres<input id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="······"></label><button class="b">Vérifier</button></form>`,
    profile: () => `${brand}<h1>À quoi vous reconnaît-on ?</h1><p class="mut">Vos contacts voient votre nom. Votre identifiant leur sert à vous trouver.</p>${profileForm('Commencer à discuter', true)}`,
  };
  $('#auth').innerHTML = `<div class="art" role="img" aria-label="Des amis discutent sous un grand arbre en forme de bulle"></div><div class="form">${V[step]()}</div>`;
}
const profileForm = (label, first) => `<form data-f="profile"><label>Nom affiché<input id="nom" autocomplete="name" maxlength="40" value="${esc(first && S.me.name === 'Nouveau membre' ? '' : S.me.name)}"></label>
  <label>Identifiant<input id="han" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="24" placeholder="awa_kone" value="${esc(first ? '' : S.me.handle)}"><span class="s mut" style="font-weight:400">3 à 24 caractères : lettres sans accent, chiffres et _</span></label><button class="b">${label}</button></form>`;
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
  try { me = await run(sb.from('profiles').select('*').eq('id', uid).single()); }
  catch (e) { toast(explain(e)); if (e?.code === 'PGRST116') sb.auth.signOut(); else { providers = { error: true }; step = 'hello'; auth(); } return; }
  finally { if (opening === uid) opening = null; else me = null; }
  if (!me) return;
  S = fresh(); S.me = me;
  if (autoHandle(S.me.handle)) { step = 'profile'; return auth(); }
  enter();
}
async function enter() {
  $('#auth').hidden = true; $('#app').hidden = false; draw();
  await refresh(); listen(); invite();
}
function signedOut() { opening = null; ups.forEach(m => m.job.stop()); ups.clear(); urls.clear(); $('#view').close(); stopRoom(); if (live) sb.removeChannel(live); live = null; S = fresh(); step = 'hello'; $('#sheet').close(); auth(); if (!providers) loadProviders(); }
// Lien d'invitation : https://…/?u=identifiant, gardé pendant la connexion.
const store = { get: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch {} } };
function invite() { const h = store.get('invite'); if (!h) return; store.set('invite', null); if (h !== S.me.handle) { sheets.new(); $('#fh').value = h; F.find(); } }

/* ---------- Données ---------- */
async function all(make) { const out = []; for (let i = 0; ; i += 1000) { const r = await run(make().range(i, i + 999)); out.push(...r); if (r.length < 1000) return out; } }
let rt; const soonRefresh = () => { clearTimeout(rt); rt = setTimeout(refresh, 250); };
async function refresh() {
  const who = S.me?.id; if (!who) return;
  try {
    const [convs, mem] = await Promise.all([run(sb.rpc('my_conversations')), all(() => sb.from('members').select('conversation_id,user_id,role,last_read_at,profiles(name,handle,avatar_url)').order('conversation_id').order('user_id'))]);
    if (S.me?.id !== who) return;
    S.convs = convs; S.mem = new Map(); mem.forEach(m => { if (!S.mem.has(m.conversation_id)) S.mem.set(m.conversation_id, []); S.mem.get(m.conversation_id).push({ ...m.profiles, id: m.user_id, role: m.role, read: m.last_read_at }); });
    S.ready = true;
    if (S.chat && !conv(S.chat)) { S.chat = null; stopRoom(); toast('Vous ne faites plus partie de cette discussion'); draw(); }
    else { rail(); if (S.tab === 'chats') rows(); head(); log(true); }
  } catch (e) { if (!S.ready) { S.failed = true; if ($('#rows')) rows(); } }
}
const conv = id => S.convs.find(c => c.id === id), people = id => S.mem.get(id) || [], other = id => people(id).find(p => p.id !== S.me.id);
const title = c => c.kind === 'group' ? c.name : other(c.id)?.name || 'Compte supprimé';
const pic = (c, cls) => c.kind === 'group' ? av(c.name, c.avatar_url, c.id, cls) : av(title(c), other(c.id)?.avatar_url, other(c.id)?.id || c.id, cls);
const contacts = () => { const m = new Map(); S.mem.forEach(l => l.forEach(p => p.id !== S.me.id && m.set(p.id, p))); return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr')); };
const FILE = ['file_path', 'file_name', 'file_type', 'file_size', 'file_w', 'file_h', 'file_r2'];
const MSG = 'id,conversation_id,sender_id,body,' + FILE.join() + ',reply_to,created_at,deleted_at,reactions(user_id,emoji)';
function merge(cid, list) {
  const m = new Map((S.msgs.get(cid) || []).map(x => [x.id, x])); list.forEach(x => m.set(x.id, x));
  S.msgs.set(cid, [...m.values()].sort((a, b) => new Date(a.created_at) - new Date(b.created_at)));
}
async function load(cid, older) {
  const have = S.msgs.get(cid) || [];
  let q = sb.from('messages').select(MSG).eq('conversation_id', cid).order('created_at', { ascending: false }).limit(50);
  if (older && have.length) q = q.lt('created_at', have[0].created_at);
  const l = await run(q), known = new Set([...have, ...l].map(m => m.id));
  if (older || !S.more.has(cid)) S.more.set(cid, l.length === 50);
  // Une longue coupure a pu laisser un trou : on repart alors des derniers messages.
  if (!older && have.length && l.length === 50 && !l.some(m => have.some(h => h.id === m.id))) { S.msgs.set(cid, have.filter(m => m.pending || m.failed)); S.more.set(cid, true); }
  merge(cid, l);
  const miss = [...new Set(l.map(m => m.reply_to).filter(r => r && !known.has(r)))];
  if (miss.length) (await run(sb.from('messages').select('id,sender_id,body,file_type,file_name').in('id', miss))).forEach(m => quotes.set(m.id, m));
}
const quotes = new Map();
async function readNow() {
  const c = conv(S.chat); if (!c || S.tab !== 'chats' || document.hidden) return;
  if (c.unread > 0) { c.unread = 0; rail(); rows(); try { await run(sb.rpc('mark_read', { p_conversation: c.id })); } catch { soonRefresh(); } }
}

/* ---------- Temps réel ---------- */
async function listen() {
  if (live) sb.removeChannel(live);
  await sb.realtime.setAuth();
  live = sb.channel('user:' + S.me.id, { config: { private: true } })
    .on('broadcast', { event: 'message' }, ({ payload }) => onMessage(payload))
    .on('broadcast', { event: 'members' }, soonRefresh)
    .subscribe(s => { if (s === 'SUBSCRIBED') catchUp(); });
}
async function onMessage({ conversation_id: c, message_id: id }) {
  if (S.msgs.has(c)) try { const l = await run(sb.from('messages').select(MSG).eq('id', id)); merge(c, l); const w = l[0]?.sender_id; if (S.chat === c && S.typing.has(w)) { clearTimeout(S.typing.get(w)); S.typing.delete(w); head(); } if (S.chat === c) log(); } catch {}
  await refresh(); if (S.chat === c) readNow();
}
// Rattrape ce qui a été manqué (veille du téléphone, coupure).
async function catchUp() { if (!S.me) return; await refresh(); if (S.chat) try { await load(S.chat); log(); readNow(); } catch {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.me && !$('#app').hidden) catchUp(); });
addEventListener('online', () => S.me && !$('#app').hidden && catchUp());
function stopRoom() { if (room) sb.removeChannel(room); room = null; S.typing.clear(); S.online.clear(); }
function openRoom(id) {
  stopRoom(); const r = room = sb.channel('conv:' + id, { config: { private: true, presence: { key: S.me.id } } });
  r.on('broadcast', { event: 'typing' }, ({ payload }) => { const p = people(id).find(x => x.id === payload?.id); if (!p || p.id === S.me.id || room !== r) return; clearTimeout(S.typing.get(p.id)); S.typing.set(p.id, setTimeout(() => { S.typing.delete(p.id); head(); }, 3500)); head(); })
    .on('presence', { event: 'sync' }, () => { if (room !== r) return; S.online = new Set(Object.keys(r.presenceState())); head(); })
    .subscribe(s => { if (s === 'SUBSCRIBED') r.track({ at: Date.now() }); });
}
let lastTyped = 0; const typed = () => { if (room && Date.now() - lastTyped > 2000) { lastTyped = Date.now(); room.send({ type: 'broadcast', event: 'typing', payload: { id: S.me.id } }); } };

/* ---------- Écrans ---------- */
const TABS = [['chats', 'message-circle', 'Discussions'], ['status', 'circle-dashed', 'Statuts'], ['channels', 'radio', 'Canaux'], ['calls', 'phone', 'Appels']];
const LATER = { status: ['groupe', 'Statuts', 'Partagez un moment qui disparaît après 24 heures.'], channels: ['canal', 'Canaux', 'Diffusez vos publications à tous vos abonnés.'], calls: ['appel', 'Appels', 'Appelez une personne ou un groupe, en audio ou en vidéo.'] };
function draw() { rail(); list(); pane(); }
function rail() {
  const u = S.convs.filter(c => c.unread > 0 && !c.muted).length; document.title = u ? `(${u}) Break` : 'Break';
  $('#rail').innerHTML = `<div class="logo">${logo()}</div>` + TABS.map(([k, i, l]) => `<button data-a="tab" data-v="${k}" ${S.tab === k ? 'aria-current="page"' : ''}>${I(i)}<span>${l}</span>${k === 'chats' && u ? `<span class="n" aria-label="${u} non lues">${u}</span>` : ''}</button>`).join('') +
    `<button class="me" data-a="tab" data-v="settings" ${S.tab === 'settings' ? 'aria-current="page"' : ''}>${av(S.me.name, S.me.avatar_url, S.me.id, 'mini')}<span>Profil</span></button>`;
}
function list() {
  const h = (t, b = '') => `<div class="head"><h2>${t}</h2>${b}</div>`;
  if (S.tab === 'chats') { $('#list').innerHTML = h('Discussions', ib('plus', 'new', 'Nouvelle discussion')) + `<div class="find">${I('search')}<input id="q" type="search" placeholder="Rechercher" aria-label="Rechercher" value="${esc(S.q)}"></div><div class="chips">${[['all', 'Toutes'], ['new', 'Non lues'], ['grp', 'Groupes']].map(([k, l]) => `<button data-a="filter" data-v="${k}" aria-pressed="${S.filter === k}">${l}</button>`).join('')}</div><div class="body" id="rows"></div>`; return rows(); }
  if (S.tab === 'settings') return void ($('#list').innerHTML = h('Profil') + `<div class="body"><div class="it">${av(S.me.name, S.me.avatar_url, S.me.id, 'av xl')}<span><b style="font-size:20px">${esc(S.me.name)}</b><span class="sub">@${esc(S.me.handle)}</span></span></div>
    ${[['user-plus', 'copy', 'Copier mon lien d’invitation', 'À envoyer à vos proches'], ['settings', 'edit', 'Modifier mon profil', 'Nom et identifiant'], ['monitor-smartphone', 'install', 'Installer Break', 'Sur téléphone, tablette et ordinateur'], ['eye', 'demo', 'Voir la démonstration', 'Statuts, canaux et appels à venir']].map(([i, a, t, d]) => `<button class="it" data-a="${a}"><span class="ib" style="background:var(--soft)">${I(i)}</span><span class="grow"><b>${t}</b><span class="sub">${d}</span></span></button>`).join('')}
    <button class="it miss" data-a="logout"><span class="ib">${I('log-out')}</span><b>Se déconnecter</b></button></div>`);
  $('#list').innerHTML = h(LATER[S.tab][1]) + `<div class="body"><div class="empty only-m"><img src="/img/i-${LATER[S.tab][0]}.jpg" alt=""><h3>Bientôt disponible</h3><p class="mut">${LATER[S.tab][2]}</p><a class="b sm" href="/demo/">Voir la démonstration</a></div><p class="mut only-d" style="padding:0 20px">Bientôt disponible.</p></div>`;
}
const deleted = 'Message supprimé';
function rows() {
  const o = $('#rows'); if (!o) return;
  if (!S.ready) return void (o.innerHTML = S.failed ? '<div class="empty"><p>Impossible de charger vos discussions.</p><button class="b sm" data-a="reload">Réessayer</button></div>' : '<div class="empty"><p class="mut" role="status">Chargement…</p></div>');
  if (!S.convs.length) return void (o.innerHTML = '<div class="empty"><img src="/img/i-groupe.jpg" alt=""><h3>Invitez une première personne</h3><p class="mut">Envoyez-lui votre lien, ou cherchez son identifiant.</p><button class="b sm" data-a="copy">Copier mon lien</button><button class="b sm alt" data-a="new">Chercher quelqu’un</button></div>');
  const q = S.q.trim().toLowerCase();
  o.innerHTML = S.convs.filter(c => (S.filter === 'all' || (S.filter === 'new' ? c.unread > 0 : c.kind === 'group')) && title(c).toLowerCase().includes(q)).map(c => {
    const p = c.last_sender === S.me.id ? 'Vous : ' : c.kind === 'group' && c.last_sender ? (people(c.id).find(x => x.id === c.last_sender)?.name.split(' ')[0] || 'Ancien membre') + ' : ' : '';
    const d = dayName(c.last_message_at), t = c.last_deleted ? deleted : c.last_body || c.last_file_type ? p + brief({ body: c.last_body, file_type: c.last_file_type, file_name: c.last_file_name }) : c.kind === 'group' ? 'Groupe créé, dites bonjour' : 'Dites bonjour';
    return `<button class="it" data-a="chat" data-v="${c.id}" ${S.chat === c.id ? 'aria-current="true"' : ''}>${pic(c)}<span class="grow"><span class="top"><b class="cut">${esc(title(c))}</b><time>${d === 'Aujourd’hui' ? hm(c.last_message_at) : d}</time></span><span class="sub"><span class="cut">${esc(t)}</span>${c.muted ? I('bell-off') : ''}${c.unread > 0 ? `<span class="n">${c.unread > 99 ? '99+' : c.unread}</span>` : ''}</span></span></button>`;
  }).join('') || '<div class="empty"><p class="mut">Aucune discussion ne correspond.</p></div>';
}
function pane() {
  const c = S.tab === 'chats' && conv(S.chat); $('#app').classList.toggle('open', !!c);
  if (!c) {
    const [i, t, d] = LATER[S.tab] ? [LATER[S.tab][0], 'Bientôt disponible', LATER[S.tab][2]] : S.tab === 'settings' ? ['appel', 'Break, partout avec vous', 'Installez l’application pour la retrouver sur votre écran d’accueil.'] : ['groupe', 'Choisissez une discussion', 'Ou réunissez tout le monde dans un groupe.'];
    return void ($('#pane').innerHTML = `<div class="empty"><img src="/img/i-${i}.jpg" alt=""><h2>${t}</h2><p class="mut">${d}</p>${LATER[S.tab] ? '<a class="b sm" href="/demo/">Voir la démonstration</a>' : S.tab === 'settings' ? '<button class="b sm" data-a="install">Installer</button>' : '<button class="b sm" data-a="newgroup">Créer un groupe</button>'}</div>`);
  }
  $('#pane').innerHTML = `<header class="bar">${ib('arrow-left', 'back', 'Retour').replace('"ib"', '"ib back"')}<button class="who" data-a="info" id="hd"></button>${ib('ellipsis-vertical', 'info', 'Infos')}</header><div id="log" tabindex="0" aria-label="Messages"></div><div id="rep"></div><form id="comp" data-f="send">${ib('paperclip', 'attach', 'Joindre une photo, une vidéo ou un fichier')}<textarea id="txt" rows="1" maxlength="8000" placeholder="Votre message" aria-label="Votre message"></textarea><button class="ib go" aria-label="Envoyer">${I('send')}</button></form>`;
  head(); log();
}
function head() {
  const c = conv(S.chat), o = $('#hd'); if (!c || !o) return;
  const ty = people(c.id).filter(p => S.typing.has(p.id)).map(p => p.name.split(' ')[0]), n = people(c.id);
  const sub = ty.length ? (c.kind === 'group' ? ty.join(', ') + (ty.length > 1 ? ' écrivent…' : ' écrit…') : 'Écrit…') : c.kind === 'group' ? n.length + (n.length > 1 ? ' membres' : ' membre') : S.online.has(other(c.id)?.id) ? 'En ligne' : other(c.id) ? '@' + other(c.id).handle : '';
  o.innerHTML = `${pic(c)}<span><b class="cut" style="display:block">${esc(title(c))}</b><span class="s mut cut" style="display:block" aria-live="polite">${esc(sub)}</span></span>`;
}
function linkify(t) { return esc(t).replace(/https?:\/\/(?:(?!&lt;|&gt;|&quot;|&#39;)[^\s])+/g, u => { const e = u.match(/[.,!?;:)]+$/)?.[0] || '', x = e ? u.slice(0, -e.length) : u; return `<a href="${x}" target="_blank" rel="noopener noreferrer nofollow">${x}</a>${e}`; }); }
function log(keep) {
  const o = $('#log'), c = conv(S.chat); if (!o || !c) return;
  const l = S.msgs.get(c.id), atEnd = o.scrollHeight - o.scrollTop - o.clientHeight < 80, top = o.scrollTop;
  if (!l) return void (o.innerHTML = `<div class="empty"><p class="mut" role="status">${S.loadFail ? '' : 'Chargement…'}</p>${S.loadFail ? '<p>Messages indisponibles.</p><button class="b sm" data-a="chat" data-v="' + c.id + '">Réessayer</button>' : ''}</div>`);
  const who = new Map(people(c.id).map(p => [p.id, p])), reads = people(c.id).filter(p => p.id !== S.me.id).map(p => new Date(p.read));
  const nameOf = id => id === S.me.id ? 'Vous' : who.get(id)?.name || 'Ancien membre';
  let day = '', prev = null;
  const kept = new Map([...o.querySelectorAll('img.big')].map(i => [i.src, i]));
  o.innerHTML = (S.more.get(c.id) ? '<button class="b alt sm" style="align-self:center" data-a="older">Messages précédents</button>' : '') + (l.length ? '' : '<div class="day">Aucun message pour le moment</div>') + l.map(m => {
    const mine = m.sender_id === S.me.id, d = dayName(m.created_at), nd = d !== day, first = nd || prev !== m.sender_id; day = d; prev = m.sender_id;
    const q = m.reply_to && (l.find(x => x.id === m.reply_to) || quotes.get(m.reply_to)), rs = Object.entries((m.reactions || []).reduce((a, r) => (a[r.emoji] = (a[r.emoji] || 0) + 1, a), {}));
    const seen = reads.length && reads.every(r => r >= new Date(m.created_at)), st = !mine || m.deleted_at ? '' : m.failed ? '' : m.pending ? (m.job && !m.sent ? '' : 'Envoi…') : `<span class="${seen ? 'read' : ''}" role="img" aria-label="${seen ? 'Lu' : 'Envoyé'}">${I(seen ? 'check-check' : 'check')}</span>`;
    return (nd ? `<div class="day">${d}</div>` : '') + `<div class="m ${mine ? 'me' : ''} ${first ? 'first' : ''} ${rs.length ? 'r' : ''} ${pictured(m) ? 'pic2' : ''}" data-m="${m.id}">${c.kind === 'group' && !mine && first ? `<div class="name">${esc(nameOf(m.sender_id))}</div>` : ''}
      ${m.deleted_at ? `<i class="mut">${deleted}</i>` : `${m.reply_to ? `<div class="q"><b>${esc(q ? nameOf(q.sender_id) : '')}</b><span class="cut" style="display:block">${esc(q ? brief(q) : 'Message')}</span></div>` : ''}${m.file_path ? media(m) : ''}${m.body ? `<span class="tx">${linkify(m.body)}</span>` : ''}`}
      <div class="h">${m.failed ? `<button class="miss" data-a="resend" data-v="${m.id}">Non envoyé, réessayer</button>` : hm(m.created_at) + ' ' + st}${m.deleted_at || m.pending || m.failed ? '' : `<button class="act" data-a="act" data-v="${m.id}" aria-label="Actions sur le message">${I('smile')}</button>`}</div>${rs.length ? `<span class="re">${rs.map(([e, n]) => esc(e) + (n > 1 ? ' ' + n : '')).join(' ')}</span>` : ''}</div>`;
  }).join('');
  o.querySelectorAll('img.big').forEach(i => { const k = kept.get(i.src); if (k && k !== i) { k.style.cssText = i.style.cssText; i.replaceWith(k); } });
  sign(l.flatMap(m => m.file_path && pictured(m) && shown(m) ? [[shown(m), m.file_r2]] : []));
  o.scrollTop = keep && !atEnd ? top : atEnd || !keep ? o.scrollHeight : top;
}
function replyBar() { const m = S.reply; $('#rep').innerHTML = m ? `<div class="row" style="padding:8px 12px 0;background:var(--bg)"><div class="q grow" style="margin:0"><b>Réponse à ${m.sender_id === S.me.id ? 'vous-même' : esc(people(S.chat).find(p => p.id === m.sender_id)?.name || 'un ancien membre')}</b><span class="cut" style="display:block">${esc(brief(m))}</span></div>${ib('x', 'unreply', 'Annuler la réponse')}</div>` : ''; }
const grow = () => { const t = $('#txt'); t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 2, 140) + 'px'; };

async function openChat(id) {
  S.tab = 'chats'; S.chat = id; S.reply = null; S.loadFail = false; draw(); openRoom(id);
  try { await load(id); if (S.chat === id) { log(); readNow(); } } catch { if (S.chat === id) { S.loadFail = true; log(); } }
}
async function deliver(m) {
  m.pending = true; m.failed = false; if (S.chat === m.conversation_id) log();
  const { error } = await sb.from('messages').insert({ id: m.id, conversation_id: m.conversation_id, sender_id: m.sender_id, body: m.body, reply_to: m.reply_to, ...(m.file_path ? Object.fromEntries(FILE.map(k => [k, m[k]])) : {}) });
  if (error && error.code !== '23505') { m.pending = false; m.failed = true; if (S.chat === m.conversation_id) log(); return; }
  try { merge(m.conversation_id, await run(sb.from('messages').select(MSG).eq('id', m.id))); } catch { m.pending = false; }
  if (S.chat === m.conversation_id) log(); soonRefresh();
}

/* ---------- Photos, vidéos, fichiers ---------- */
const MAX = 5 * 1024 ** 3, TTL = 4 * 3600, box = sb.storage.from('fichiers');
const size = n => n < 1e3 ? n + ' o' : n < 1048576 ? Math.ceil(n / 1024) + ' Ko' : n < 1073741824 ? (n / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: n < 10485760 ? 1 : 0 }) + ' Mo' : (n / 1073741824).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Go';
const isPhoto = m => /^image\//.test(m.file_type || '') && !!m.file_w, isVideo = m => /^video\//.test(m.file_type || '');
const pictured = m => !m.deleted_at && (isPhoto(m) || isVideo(m)), shown = m => !isVideo(m) ? m.file_path : m.file_w ? m.file_path + '.jpg' : null;
const brief = m => m.body || (!m.file_type ? deleted : isVideo(m) ? 'Vidéo' : /^image\//.test(m.file_type) ? 'Photo' : m.file_name || 'Fichier');
// Adresses temporaires : le stockage est privé.
const urls = new Map(), ups = new Map();
async function sign(items) {
  const now = Date.now(), need = items.filter(([p]) => !(urls.get(p)?.exp > now)); if (!need.length) return;
  need.forEach(([p]) => urls.set(p, { exp: now + 15e3 }));
  const put = (p, url) => urls.set(p, { url, exp: now + (url ? TTL - 600 : 60) * 1e3 }), a = [...new Set(need.filter(x => x[1]).map(x => x[0]))], b = [...new Set(need.filter(x => !x[1]).map(x => x[0]))];
  try { await Promise.all([a.length && r2('get', { paths: a }).then(d => a.forEach(p => put(p, d.urls[p]))), b.length && run(box.createSignedUrls(b, TTL)).then(l => l.forEach(x => put(x.path, x.signedUrl)))]); }
  catch { need.forEach(([p]) => urls.get(p)?.url || urls.delete(p)); return; }
  log(true);
}
const local = (path, blob) => urls.set(path, { url: URL.createObjectURL(blob), exp: Infinity });
function media(m) {
  const up = m.job && !m.sent ? `<div class="up" id="up-${m.id}">${barHTML(m)}</div>` : '', u = urls.get(shown(m))?.url;
  if (pictured(m)) {
    const st = `aspect-ratio:${Math.min(1.8, Math.max(.75, (m.file_w || 4) / (m.file_h || 3))).toFixed(3)}`, v = isVideo(m);
    return `<button class="shot" data-a="view" data-v="${m.id}" aria-label="${v ? 'Lire la vidéo' : 'Agrandir la photo'}">${u ? `<img class="big" src="${esc(u)}" alt="" style="${st}">` : `<span class="big" style="${st}"></span>`}${v ? `<span class="play">${I('play')}</span><span class="len">${size(m.file_size)}</span>` : ''}</button>${up}`;
  }
  return `<button class="doc" data-a="download" data-v="${m.id}" ${up ? 'disabled' : ''}><span class="play">${I('file')}</span><span class="grow"><b class="cut" style="display:block">${esc(m.file_name)}</b><span class="s">${size(m.file_size)}</span></span></button>${up}`;
}
const barHTML = m => `<div class="track"><i style="width:${m.p || 0}%"></i></div><div class="row s"><span class="grow" role="status">${m.failed ? 'Envoi interrompu' : m.paused ? 'En pause' : Math.floor(m.p || 0) + ' %'}</span>${m.failed ? '' : ib(m.paused ? 'play' : 'pause', 'pause', m.paused ? 'Reprendre' : 'Mettre en pause', m.id)}${ib('x', 'cancel', 'Annuler l’envoi', m.id)}</div>`;
const bar = m => { const o = document.getElementById('up-' + m.id); if (o) o.innerHTML = barHTML(m); };
// Gros fichiers : la fonction « fichiers » délivre des adresses temporaires, le navigateur envoie droit vers R2.
async function r2(action, body) {
  const { data, error } = await sb.functions.invoke('fichiers', { body: { action, ...body } }); if (!error) return data;
  const st = error.context?.status; let msg; try { msg = (await error.context.json()).message; } catch {}
  throw st >= 400 && st < 500 && msg ? { code: '22023', message: msg, status: st } : { message: st ? 'serveur' : 'fetch', status: st };
}
const nap = ms => new Promise(ok => setTimeout(ok, ms));
// Envoi par morceaux de 8 Mo : une coupure ne fait perdre que les morceaux en cours, la pause garde le reste.
function sender(m, x, on) {
  const path = m.file_path, total = x.blob.size; let turn = 0, live = new Map(), up = null, tags = [], urls2 = {}, thumbed = !x.thumb, opened = false;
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
  const start = () => r2('start', { path, size: total, type: m.file_type, thumb: thumbed ? undefined : x.thumb.size, uploadId: up?.uploadId });
  async function go(me) {
    const first = await retry(me, async () => { const d = await start(); opened = true; return d; }); if (me !== turn) { if (first.uploadId && !up) up = first; throw { stop: true }; }
    if (!up && first.uploadId) up = first;
    if (!thumbed) await retry(me, async () => { await put((await start()).thumb, x.thumb, 'image/jpeg', false); thumbed = true; });
    if (!up) { let url = first.url; return retry(me, async () => { const u = url || (await start()).url; url = null; await put(u, x.blob, m.file_type); }); }
    const n = Math.ceil(total / up.part), busy = new Set();
    let ask = null; // une seule demande d'adresses à la fois
    const url = async i => { while (!urls2[i]) { ask ||= r2('parts', { path, uploadId: up.uploadId, from: i }).then(d => d.urls.forEach((u, k) => { urls2[i + k] = u; })).finally(() => { ask = null; }); await ask; } return urls2[i]; };
    const work = async () => { for (let i = 0; i < n; i++) { if (tags[i] || busy.has(i)) continue; busy.add(i);
      const t = await retry(me, async () => { const u = await url(i); try { return await put(u, x.blob.slice(i * up.part, Math.min(total, (i + 1) * up.part))); } catch (e) { if (e.status) delete urls2[i]; throw e; } });
      if (!t) throw { code: '22023', message: 'Le stockage refuse l’envoi, prévenez l’administrateur' }; tags[i] = t; sent(); } };
    await Promise.all([work(), work(), work()]);
    await retry(me, () => r2('complete', { path, uploadId: up.uploadId, etags: tags }));
  }
  const halt = () => { turn++; [...live.keys()].forEach(q => q.abort()); };
  return { stop: halt, start() { halt(); const me = turn; go(me).then(() => me === turn && on.done(), e => { if (e.stop || me !== turn) return; halt(); on.fail(e); }); },
    drop() { if (opened) nap(300).then(() => r2('remove', { path, uploadId: up?.uploadId })).catch(() => {}); } };
}
// Garde l'écran allumé pendant un envoi, sinon le téléphone le suspend.
let lock = null;
async function awake() { const busy = [...ups.values()].some(m => m.pending); try { if (busy && !lock && !document.hidden) { lock = await navigator.wakeLock.request('screen'); lock.onrelease = () => { lock = null; }; } else if (!busy && lock) await lock.release(); } catch {} }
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
function pick(accept, raw) { input.accept = accept; input.value = ''; input.onchange = () => choose([...input.files], raw); input.click(); }
let chosen = null;
async function choose(files, raw) {
  if (!files.length || !S.chat) return;
  if (files.length > 10) toast('Dix fichiers à la fois au maximum');
  const chat = S.chat, list = []; sheet('Préparation…', '<p class="mut" role="status">Un instant.</p>');
  for (const f of files.slice(0, 10)) {
    const type = /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(f.type) ? f.type : 'application/octet-stream', x = { name: f.name || 'fichier', type, blob: f };
    if (!raw && /^image\//.test(type) && type !== 'image/svg+xml') try { const p = await photo(f); x.blob = p.b; x.w = p.w; x.h = p.h; x.type = p.b.type; if (p.b !== f) x.name = x.name.replace(/\.[^.]*$/, '') + '.jpg'; } catch {}
    if (/^video\//.test(type)) { const p = await poster(f); if (p) { x.thumb = p.b; x.w = p.vw; x.h = p.vh; } }
    if (x.blob.size) list.push(x);
  }
  if (S.chat !== chat || !$('#sheet').open) return;
  const big = list.filter(x => x.blob.size > MAX), ok = list.filter(x => x.blob.size <= MAX);
  if (!ok.length) { return sheet('Fichier trop lourd', `<p>${big.length ? `${esc(big[0].name)} pèse ${size(big[0].blob.size)}. La limite est de ${size(MAX)}.` : 'Ce fichier est vide.'}</p><button class="b" data-a="close">D’accord</button>`); }
  chosen = { chat, list: ok, big: big.length }; preview();
}
function preview() {
  const cap = $('#cap')?.value || '', n = chosen.list.length;
  sheet(n > 1 ? `Envoyer ${n} fichiers` : 'Envoyer', `<div class="thumbs">${chosen.list.map((x, i) => { const b = x.thumb || (x.w && /^image\//.test(x.type) ? x.blob : null); if (b && !x.url) x.url = URL.createObjectURL(b); return `<figure>${x.url ? `<img src="${x.url}" alt="">` : `<span>${I(/^video\//.test(x.type) ? 'video' : 'file')}</span>`}<figcaption class="cut">${esc(x.name)}<br>${size(x.blob.size)}</figcaption>${n > 1 ? ib('x', 'unpick', 'Retirer', i) : ''}</figure>`; }).join('')}</div>${chosen.big ? `<p class="miss">${chosen.big > 1 ? chosen.big + ' fichiers dépassent' : 'Un fichier dépasse'} ${size(MAX)} et ne ${chosen.big > 1 ? 'partiront' : 'partira'} pas.</p>` : ''}<form data-f="sendfiles"><label>Légende<input id="cap" maxlength="1000" value="${esc(cap)}" placeholder="Facultative"></label><button class="b">Envoyer</button></form>`);
}
const shortName = n => { if (n.length <= 200) return n; const e = n.match(/\.[^.]{1,8}$/)?.[0] || ''; return n.slice(0, 200 - e.length) + e; };
function upload(m) {
  m.pending = true; m.failed = m.paused = false; ups.set(m.id, m); if (S.chat === m.conversation_id) log(true); m.job.start(); awake();
}
function prepare(x, body, reply) {
  const id = crypto.randomUUID(), ext = x.name.match(/\.([a-z0-9]{1,8})$/i)?.[1].toLowerCase(), path = `${chosen.chat}/${S.me.id}/${id}${ext ? '.' + ext : ''}`;
  const m = { id, conversation_id: chosen.chat, sender_id: S.me.id, body, reply_to: reply, created_at: new Date().toISOString(), reactions: [], file_path: path, file_name: shortName(x.name), file_type: x.type, file_size: x.blob.size, file_w: x.w || null, file_h: x.h || null, file_r2: true, p: 0 };
  local(path, x.blob); if (x.thumb) local(path + '.jpg', x.thumb);
  m.job = sender(m, x, {
    progress: p => { m.p = p; bar(m); },
    fail: e => { if (!ups.has(id)) return; m.pending = false; m.failed = true; if (e.code) toast(e.message); if (S.chat === m.conversation_id) log(true); awake(); },
    done: () => { if (!ups.delete(id)) return; m.sent = true; awake(); deliver(m); } });
  if (!S.msgs.has(m.conversation_id)) S.msgs.set(m.conversation_id, []);
  merge(m.conversation_id, [m]); return m;
}
addEventListener('beforeunload', e => { if ([...ups.values()].some(m => m.pending)) e.preventDefault(); });
addEventListener('paste', e => { const f = [...e.clipboardData?.files || []]; if (f.length && S.chat && !document.querySelector('dialog[open]')) { e.preventDefault(); choose(f, false); } });
addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
addEventListener('drop', e => { const f = [...e.dataTransfer?.files || []]; if (f.length) { e.preventDefault(); if (S.chat && !document.querySelector('dialog[open]')) choose(f, false); } });
$('#view').addEventListener('close', e => { e.target.innerHTML = ''; });

/* ---------- Fenêtres ---------- */
const sheet = (t, h) => { $('#sheet').innerHTML = `<div><div class="row"><h2 class="grow">${t}</h2>${ib('x', 'close', 'Fermer')}</div>${h}</div>`; if (!$('#sheet').open) $('#sheet').showModal(); };
let picked = new Map();
const pickList = () => { const m = new Map(contacts().map(p => [p.id, p])); picked.forEach((p, k) => m.set(k, p)); return [...m.values()].map(p => `<label class="opt" style="display:flex">${av(p.name, p.avatar_url, p.id)}<span class="grow cut">${esc(p.name)}</span><input type="checkbox" value="${p.id}" ${picked.has(p.id) ? 'checked' : ''}></label>`).join('') || '<p class="mut">Ajoutez des personnes avec leur identifiant.</p>'; };
const finder = (f, l) => `<form data-f="${f}" class="row"><input id="fh" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="Identifiant, par exemple @awa_kone" aria-label="Identifiant"><button class="b sm">${l}</button></form>`;
const sheets = {
  new: () => sheet('Nouvelle discussion', `${finder('find', 'Chercher')}<div id="found"></div><button class="opt" data-a="newgroup">${I('users')}<b>Nouveau groupe</b></button><button class="opt" data-a="copy">${I('user-plus')}<b>Copier mon lien d’invitation</b></button>${contacts().length ? `<h3>Vos contacts</h3><div>${contacts().map(p => `<button class="opt" data-a="direct" data-v="${p.id}">${av(p.name, p.avatar_url, p.id)}<b class="cut">${esc(p.name)}</b></button>`).join('')}</div>` : ''}`),
  newgroup: () => { picked = new Map(); sheet('Nouveau groupe', `<label>Nom du groupe<input id="gn" maxlength="50" placeholder="Voyage de juillet"></label><h3>Qui en fait partie ?</h3>${finder('pick', 'Ajouter')}<div id="pk" style="max-height:32dvh;overflow:auto">${pickList()}</div><button class="b" data-a="creategroup">Créer le groupe</button>`); },
  info: () => {
    const c = conv(S.chat), l = people(c.id), adm = l.find(p => p.id === S.me.id)?.role === 'admin', g = c.kind === 'group';
    sheet(g ? 'Infos du groupe' : 'Infos du contact', `<div class="center">${pic(c, 'av xxl')}<h2>${esc(title(c))}</h2><p class="mut">${g ? l.length + (l.length > 1 ? ' membres' : ' membre') : other(c.id) ? '@' + esc(other(c.id).handle) : ''}</p></div>
      ${g && adm ? finder('addmember', 'Ajouter') : ''}${g ? `<div>${l.map(p => `<div class="opt">${av(p.name, p.avatar_url, p.id)}<span class="grow"><b class="cut" style="display:block">${esc(p.name)}${p.id === S.me.id ? ' (vous)' : ''}</b>${p.role === 'admin' ? '<span class="s mut">Administrateur</span>' : ''}</span>${p.id !== S.me.id ? ib('message-circle', 'direct', 'Écrire', p.id) + (adm ? ib('x', 'kick', 'Retirer du groupe', p.id) : '') : ''}</div>`).join('')}</div>` : ''}
      <button class="opt" data-a="mute">${I(c.muted ? 'bell' : 'bell-off')}<b>${c.muted ? 'Réactiver les notifications' : 'Mettre en sourdine'}</b></button>${g ? `<button class="opt miss" data-a="leave">${I('log-out')}<b>Quitter le groupe</b></button>` : ''}`);
  },
  act: id => { const m = S.msgs.get(S.chat)?.find(x => x.id === id); if (!m) return; const mine = m.reactions?.find(r => r.user_id === S.me.id)?.emoji;
    sheet('Message', `<div class="emo">${['👍', '❤️', '😂', '😮', '😢', '🙏'].map(e => `<button data-a="react" data-v="${id}|${e}" aria-pressed="${e === mine}">${e}</button>`).join('')}</div><div><button class="opt" data-a="reply" data-v="${id}">${I('reply')}<b>Répondre</b></button>${m.file_path ? `<button class="opt" data-a="download" data-v="${id}">${I('download')}<b>Télécharger</b></button>` : ''}${m.body ? `<button class="opt" data-a="copymsg" data-v="${id}">${I('type')}<b>Copier le texte</b></button>` : ''}${m.sender_id === S.me.id ? `<button class="opt miss" data-a="del" data-v="${id}">${I('x')}<b>Supprimer pour tout le monde</b></button>` : ''}</div>`); },
  edit: () => sheet('Modifier mon profil', profileForm('Enregistrer')),
  install: () => sheet('Installer Break', `<div class="row"><img src="/icons/icon.svg" alt="" width="72" height="72"><p class="grow">L’icône s’ajoute à votre écran d’accueil et Break s’ouvre en plein écran.</p></div>${installer ? '<button class="b" data-a="doinstall">Installer maintenant</button>' : ''}<p><b>Android et ordinateur.</b> Dans Chrome ou Edge, ouvrez le menu du navigateur et choisissez Installer.</p><p><b>iPhone.</b> Dans Safari, touchez Partager puis Sur l’écran d’accueil.</p>`),
};

/* ---------- Actions ---------- */
const msgOf = id => S.msgs.get(S.chat)?.find(x => x.id === id);
const lookup = async () => { const v = $('#fh').value.trim(); if (!v) { $('#fh').focus(); return null; } const [p] = await run(sb.rpc('find_profile', { p_handle: v })); if (!p) throw { code: 'P0002', message: 'Personne ne porte cet identifiant' }; if (p.id === S.me.id) throw { code: 'P0002', message: 'C’est votre propre identifiant' }; return p; };
const copy = async (t, ok) => { try { await navigator.clipboard.writeText(t); toast(ok); } catch { sheet('À copier', `<input readonly value="${esc(t)}" aria-label="Texte à copier">`); $('#sheet input').select(); } };
const A = {
  ...sheets, close: () => $('#sheet').close(),
  step(v) { step = v; auth(); $('#auth input')?.focus(); },
  retry() { providers = null; auth(); loadProviders(); sb.auth.getSession().then(({ data }) => data.session && signedIn(data.session.user.id)); },
  async google() { await run(sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/' } })); },
  tab(v) { S.tab = v; if (S.chat) { S.chat = null; stopRoom(); } draw(); }, back() { S.chat = null; stopRoom(); draw(); },
  filter(v) { S.filter = v; list(); }, reload() { S.failed = false; rows(); refresh(); }, chat: openChat,
  async older() { const o = $('#log'), h = o.scrollHeight - o.scrollTop, id = S.chat; await load(id, true); if (S.chat === id) { log(true); o.scrollTop = o.scrollHeight - h; } },
  async direct(id) { const c = await run(sb.rpc('start_direct', { p_other: id })); await refresh(); $('#sheet').close(); openChat(c); },
  async creategroup() { const n = $('#gn').value.trim(); if (!n) { toast('Donnez un nom au groupe'); return $('#gn').focus(); } if (!picked.size) return toast('Choisissez au moins une personne'); const c = await run(sb.rpc('create_group', { p_name: n, p_members: [...picked.keys()] })); await refresh(); $('#sheet').close(); openChat(c); },
  async kick(id) { await run(sb.rpc('remove_member', { p_conversation: S.chat, p_user: id })); await refresh(); sheets.info(); },
  leave: () => sheet('Quitter le groupe ?', '<p>Vous ne verrez plus ses messages. Un administrateur pourra vous ajouter à nouveau.</p><button class="b" data-a="leaveok">Quitter le groupe</button>'),
  async leaveok() { const c = S.chat; await run(sb.rpc('remove_member', { p_conversation: c, p_user: S.me.id })); $('#sheet').close(); S.chat = null; S.msgs.delete(c); stopRoom(); await refresh(); draw(); toast('Vous avez quitté le groupe'); },
  async mute() { const c = conv(S.chat); await run(sb.from('members').update({ muted: !c.muted }).eq('conversation_id', c.id).eq('user_id', S.me.id)); $('#sheet').close(); toast(c.muted ? 'Notifications réactivées' : 'Discussion en sourdine'); refresh(); },
  async react(v) { const [id, e] = v.split('|'), m = msgOf(id), same = m.reactions?.some(r => r.user_id === S.me.id && r.emoji === e); $('#sheet').close();
    await run(same ? sb.from('reactions').delete().eq('message_id', id).eq('user_id', S.me.id) : m.reactions?.some(r => r.user_id === S.me.id) ? sb.from('reactions').update({ emoji: e }).eq('message_id', id).eq('user_id', S.me.id) : sb.from('reactions').insert({ message_id: id, user_id: S.me.id, emoji: e })); },
  reply(id) { S.reply = msgOf(id); $('#sheet').close(); replyBar(); $('#txt').focus(); }, unreply() { S.reply = null; replyBar(); },
  copymsg(id) { const t = msgOf(id).body; $('#sheet').close(); copy(t, 'Texte copié'); },
  async del(id) { $('#sheet').close(); const m = msgOf(id); if (m.file_path) await (m.file_r2 ? r2('remove', { path: m.file_path }).catch(e => { if (e.status !== 404) throw e; }) : run(box.remove([m.file_path, m.file_path + '.jpg']))); await run(sb.rpc('delete_message', { p_message: id })); },
  resend(id) { const m = msgOf(id); m.job && !m.sent ? upload(m) : deliver(m); },
  attach: () => sheet('Envoyer', `<div><button class="opt" data-a="photos">${I('image')}<span><b style="display:block">Photos et vidéos</b><span class="s mut">Photos allégées pour partir vite</span></span></button><button class="opt" data-a="files">${I('file')}<span><b style="display:block">Fichier</b><span class="s mut">Document, ou photo en qualité d’origine</span></span></button></div><p class="s mut">Jusqu’à ${size(MAX)} par fichier. Gardez Break ouvert pendant l’envoi.</p>`),
  photos: () => pick('image/*,video/*', false), files: () => pick('', true),
  unpick(i) { chosen.list.splice(i, 1); chosen.list.length ? preview() : $('#sheet').close(); },
  pause(id) { const m = ups.get(id); if (!m) return; m.paused ? upload(m) : (m.paused = true, m.pending = false, m.job.stop()); bar(m); },
  cancel(id) { const m = ups.get(id); if (!m) return; ups.delete(id); m.job.stop(); m.job.drop(); S.msgs.set(m.conversation_id, S.msgs.get(m.conversation_id).filter(x => x !== m)); log(true); },
  async view(id) {
    const m = msgOf(id), v = /^video\//.test(m.file_type); $('#view').dataset.id = id;
    await sign([[m.file_path, m.file_r2]]); const u = urls.get(m.file_path)?.url; if (!u) return toast('Fichier indisponible, vérifiez votre réseau');
    $('#view').innerHTML = `<div class="vb"><span class="grow cut">${esc(m.sender_id === S.me.id ? 'Vous' : people(S.chat).find(p => p.id === m.sender_id)?.name || 'Ancien membre')}</span>${ib('download', 'download', 'Télécharger', id)}${ib('x', 'unview', 'Fermer')}</div>${v ? `<video src="${esc(u)}" controls autoplay playsinline></video>` : `<img src="${esc(u)}" alt="${esc(m.body || 'Photo')}">`}`;
    const x = $('#view video, #view img'); x.onerror = () => toast(v ? 'Cette vidéo ne se lit pas ici, téléchargez-la' : 'Photo indisponible');
    if (!$('#view').open) $('#view').showModal();
  },
  unview: () => $('#view').close(),
  async download(id) { const m = msgOf(id), a = document.createElement('a'); $('#sheet').close(); a.href = m.file_r2 ? (await r2('get', { paths: [m.file_path], name: m.file_name })).urls[m.file_path] : (await run(box.createSignedUrl(m.file_path, 300, { download: m.file_name }))).signedUrl; a.rel = 'noopener'; a.click(); },
 copy: () => copy(`${location.origin}/?u=${S.me.handle}`, 'Lien d’invitation copié'),
  demo() { location.href = '/demo/'; }, async doinstall() { const i = installer; installer = null; $('#sheet').close(); if (i) await i.prompt(); },
  async logout() { await sb.auth.signOut({ scope: 'local' }); },
};
const F = {
  sendfiles() { if (!chosen || S.chat !== chosen.chat) return $('#sheet').close(); const cap = $('#cap').value.trim(), re = S.reply?.id || null, l = chosen.list.map((x, i) => prepare(x, i ? null : cap || null, i ? null : re)); chosen = null; S.reply = null; replyBar(); $('#sheet').close(); l.forEach(upload); log(); },
  async phone() { phone = $('#tel').value.trim(); const p = phone.replace(/[^\d+]/g, '').replace(/^00/, '+'); if (!/^\+\d{8,15}$/.test(p)) return toast('Commencez par l’indicatif, par exemple +33'); await run(sb.auth.signInWithOtp({ phone: p })); A.step('code'); },
  async code() { const token = $('#otp').value; if (token.length < 6) return toast('Le code contient six chiffres'); await run(sb.auth.verifyOtp({ phone: phone.replace(/[^\d+]/g, '').replace(/^00/, '+'), token, type: 'sms' })); },
  async profile() {
    const name = $('#nom').value.trim(), handle = $('#han').value.trim().replace(/^@/, '').toLowerCase(), first = !$('#auth').hidden;
    if (!name) { toast('Indiquez votre nom'); return $('#nom').focus(); }
    if (!/^[a-z0-9_]{3,24}$/.test(handle) || autoHandle(handle)) { toast('Identifiant : 3 à 24 lettres sans accent, chiffres ou _'); return $('#han').focus(); }
    S.me = await run(sb.from('profiles').update({ name, handle }).eq('id', S.me.id).select().single());
    if (first) enter(); else { $('#sheet').close(); draw(); toast('Profil enregistré'); }
  },
  async find() { const p = await lookup(); if (p) $('#found').innerHTML = `<button class="opt" data-a="direct" data-v="${p.id}">${av(p.name, p.avatar_url, p.id)}<span class="grow"><b class="cut" style="display:block">${esc(p.name)}</b><span class="s mut">@${esc(p.handle)}</span></span><span class="follow" style="display:grid;place-items:center">Écrire</span></button>`; },
  async pick() { const p = await lookup(); if (p) { picked.set(p.id, p); $('#fh').value = ''; $('#pk').innerHTML = pickList(); } },
  async addmember() { const p = await lookup(); if (p) { await run(sb.rpc('add_member', { p_conversation: S.chat, p_user: p.id })); await refresh(); sheets.info(); toast(p.name + ' a rejoint le groupe'); } },
  send() { const v = $('#txt').value.trim(); if (!v) return; const m = { id: crypto.randomUUID(), conversation_id: S.chat, sender_id: S.me.id, body: v, reply_to: S.reply?.id || null, created_at: new Date().toISOString(), reactions: [] };
    $('#txt').value = ''; grow(); S.reply = null; replyBar(); lastTyped = 0; if (!S.msgs.has(S.chat)) S.msgs.set(S.chat, []); merge(S.chat, [m]); deliver(m); $('#txt').focus(); },
};
const busy = new WeakSet();
async function guard(el, fn) { if (busy.has(el)) return; busy.add(el); try { await fn(); } catch (e) { toast(explain(e)); } finally { busy.delete(el); } }
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) guard(b, () => A[b.dataset.a](b.dataset.v)); else if (e.target.id === 'sheet') e.target.close(); });
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target.dataset.f; if (f === 'send') F.send(); else guard(e.target, F[f]); });
document.addEventListener('keydown', e => { if (e.target.id === 'txt' && e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover:hover)').matches) { e.preventDefault(); F.send(); } });
document.addEventListener('change', e => { if (e.target.closest('#pk')) { const p = [...contacts(), ...picked.values()].find(x => x.id === e.target.value); e.target.checked ? picked.set(p.id, p) : picked.delete(p.id); } });
document.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; rows(); } if (e.target.id === 'txt') { grow(); if (e.target.value.trim()) typed(); } if (e.target.id === 'otp') e.target.value = e.target.value.replace(/\D/g, ''); });

/* ---------- Démarrage ---------- */
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; });
addEventListener('appinstalled', () => { installer = null; toast('Break est installé'); });
navigator.serviceWorker?.register('/sw.js').catch(() => {});
const q = new URLSearchParams(location.search);
if (/^[a-z0-9_]{3,24}$/.test(q.get('u') || '')) { store.set('invite', q.get('u')); history.replaceState(null, '', '/'); }
if (q.get('error')) { history.replaceState(null, '', '/'); setTimeout(() => toast('La connexion n’a pas abouti, réessayez'), 300); }
auth();
// Pas d'appel à Supabase dans le rappel lui-même : la bibliothèque y tient un verrou.
sb.auth.onAuthStateChange((ev, s) => setTimeout(() => { if (s) signedIn(s.user.id); else if (ev === 'SIGNED_OUT') signedOut(); else if (ev === 'INITIAL_SESSION') loadProviders(); }, 0));
}
