(function () { // fonction et non bloc : voir public/app.js
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const I = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const ib = (n, a, l, v = '') => `<button class="ib" data-a="${a}" data-v="${v}" aria-label="${l}" title="${l}">${I(n)}</button>`;
// Logo : une bulle de discussion qui porte le signe pause.
const logo = () => `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="17" fill="#5B2151"/><path fill="#FFB21A" d="M32 9C17.600 9 7 17 7 27.500c0 6.800 4.500 12.400 11.500 15.600.5 4.600-1.200 8.600-4.700 12 6.900-.6 12.700-3.600 16.700-9.100h1.500c14.400 0 25-8 25-18.500S46.400 9 32 9Z"/><g fill="#43133B"><rect x="23" y="18" width="6.500" height="19" rx="3.250"/><rect x="34.500" y="18" width="6.500" height="19" rx="3.250"/></g></svg>`;
const G = `<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.500c3.500 0 6.700 1.200 9.200 3.600l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M47 24.600c0-1.600-.2-3.100-.4-4.600H24v9h12.900c-.6 3-2.200 5.500-4.800 7.200l7.700 6C44.400 38 47 31.800 47 24.600z"/><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600l8-6.200z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.400-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>`;
const S = { step: 'hello', tab: 'chats', chat: null, chan: null, filter: 'all', q: '', picked: [], phone: '' };
const now = () => new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const size = n => n >= 1e9 ? (n / 1e9).toFixed(2).replace('.', ',') + ' Go' : n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(n / 1e3)) + ' Ko';
const cn = c => c.name || P[c.who][0], ci = c => c.img || P[c.who][1], chatOf = id => chats.find(c => c.id === id);
let tt; const toast = t => { $('#toast').textContent = t; $('#toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('#toast').classList.remove('on'), 2600); };
const soon = t => toast(t + ' : prévu dans la version finale');

/* ---------- Connexion ---------- */
function auth() {
  const brand = `<div class="brand">${logo()}<span>${APP}</span></div>`, back = v => `<button class="row mut" data-a="step" data-v="${v}">${I('arrow-left')} Retour</button>`;
  const V = {
    hello: `${brand}<h1>Faites une pause avec ceux que vous aimez</h1><p class="mut">Messages, appels vidéo, groupes et vidéos en qualité d’origine, sur mobile et sur ordinateur.</p>
      <button class="b" data-a="step" data-v="phone">${I('phone')} Continuer avec mon numéro</button><div class="or">ou</div>
      <button class="b alt" data-a="google">${G} Continuer avec Google</button><p class="mut s">Nouveau ici ? Votre compte est créé automatiquement à la première connexion.</p>`,
    phone: `${back('hello')}<h1>Votre numéro</h1><p class="mut">Nous vous envoyons un code par SMS pour vérifier que c’est bien vous.</p>
      <form data-f="phone" style="display:grid;gap:18px"><div class="tel"><label>Pays<select id="cc">${['+33 FR', '+237 CM', '+225 CI', '+221 SN', '+243 CD', '+242 CG', '+241 GA', '+32 BE', '+41 CH', '+1 CA'].map(x => `<option>${x}</option>`).join('')}</select></label><label>Numéro<input id="tel" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="6 55 50 01 42" value="${esc(S.phone)}"></label></div><button class="b">Recevoir le code</button></form>`,
    code: `${back('phone')}<h1>Entrez le code</h1><p class="mut">Envoyé au ${esc(me.phone)}. Démonstration : aucun SMS n’est envoyé, tapez six chiffres au choix.</p>
      <form data-f="code" style="display:grid;gap:18px"><label>Code à six chiffres<input id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="······"></label><button class="b">Vérifier</button></form><button class="s mut" data-a="toast" data-v="Nouveau code envoyé">Je n’ai rien reçu, renvoyer le code</button>`,
    profile: `${brand}<h1>À quoi vous reconnaît-on ?</h1><p class="mut">Votre nom et votre photo sont visibles par vos contacts.</p>
      <form data-f="profile" style="display:grid;gap:18px"><button type="button" class="photo" data-a="photo" aria-label="Changer la photo"><img src="${me.img}" alt=""><span>${I('camera')}</span></button><label>Nom affiché<input id="nom" autocomplete="name" maxlength="40" value="${esc(me.name)}"></label><button class="b">Commencer à discuter</button></form>` };
  $('#auth').innerHTML = `<div class="art" role="img" aria-label="Des amis discutent sous un grand arbre en forme de bulle"></div><div class="form">${V[S.step]}</div>`;
}
function enter() { $('#auth').hidden = true; $('#app').hidden = false; if (innerWidth > 760 && !S.chat && S.tab === 'chats') S.chat = 'awa'; draw(); }

/* ---------- Colonnes ---------- */
const TABS = [['chats', 'message-circle', 'Discussions'], ['status', 'circle-dashed', 'Statuts'], ['channels', 'radio', 'Canaux'], ['calls', 'phone', 'Appels']];
function draw() { rail(); list(); pane(); }
function rail() {
  const u = chats.filter(c => c.unread).length;
  $('#rail').innerHTML = `<div class="logo">${logo()}</div>` + TABS.map(([k, i, l]) => `<button data-a="tab" data-v="${k}" ${S.tab === k ? 'aria-current="page"' : ''}>${I(i)}<span>${l}</span>${k === 'chats' && u ? `<span class="n" aria-label="${u} non lues">${u}</span>` : ''}</button>`).join('') +
    `<button class="me" data-a="tab" data-v="settings" ${S.tab === 'settings' ? 'aria-current="page"' : ''}><img src="${me.img}" alt=""><span>Profil</span></button>`;
}
const tick = s => s ? `<span class="${s === 3 ? 'read' : ''}" role="img" aria-label="${['', 'Envoyé', 'Reçu', 'Lu'][s]}">${I(s === 1 ? 'check' : 'check-check')}</span>` : '';
function preview(c) {
  const m = c.m[c.m.length - 1]; if (!m || m.day) return '<span class="cut">Groupe créé, dites bonjour</span>';
  const pre = c.group && m.f ? P[m.f][0].split(' ')[0] + ' : ' : '';
  const t = { text: m.t, img: 'Photo', video: 'Vidéo', voice: 'Message vocal ' + m.d, file: m.name, up: 'Envoi de ' + m.name }[m.k];
  return `${m.f ? '' : tick(m.s)}${{ img: I('image'), voice: I('mic'), video: I('video'), file: I('file') }[m.k] || ''}<span class="cut">${esc(pre + t)}</span>`;
}
function storyRow() {
  return `<div class="st"><button data-a="${myStory.length ? 'mystory' : 'newstory'}"><span class="ring ${myStory.length ? '' : 'seen'}"><img src="${me.img}" alt="">${myStory.length ? '' : `<i>${I('plus')}</i>`}</span>Mon statut</button>` +
    stories.map((s, i) => `<button data-a="story" data-v="${i}"><span class="ring ${s.seen ? 'seen' : ''}"><img src="${P[s.who][1]}" alt=""></span><span class="cut" style="display:block">${P[s.who][0].split(' ')[0]}</span></button>`).join('') + '</div>';
}
function rows() {
  const f = chats.filter(c => (S.filter === 'all' || (S.filter === 'new' ? c.unread : c.group)) && cn(c).toLowerCase().includes(S.q.toLowerCase()));
  return f.map(c => { const m = c.m[c.m.length - 1], d = [...c.m].reverse().find(x => x.day);
    return `<button class="it" data-a="chat" data-v="${c.id}" ${S.chat === c.id ? 'aria-current="true"' : ''}><span class="pic ${c.on ? 'on' : ''}"><img class="av" src="${ci(c)}" alt=""></span><span class="grow"><span class="top"><b class="cut">${esc(cn(c))}</b><time>${d && d.day !== 'Aujourd’hui' ? d.day : m.h || ''}</time></span><span class="sub">${preview(c)}${c.unread ? `<span class="n">${c.unread}</span>` : ''}</span></span></button>`; }).join('') || `<div class="empty"><p class="mut">Aucune discussion ne correspond. Essayez un autre nom ou filtre.</p></div>`;
}
function list() {
  const h = (t, b) => `<div class="head"><h2>${t}</h2>${b}</div>`;
  const V = {
    chats: () => h('Discussions', ib('camera', 'soon', 'Appareil photo', 'Appareil photo') + ib('plus', 'new', 'Nouvelle discussion')) +
      `<div class="find">${I('search')}<input id="q" type="search" placeholder="Rechercher" aria-label="Rechercher" value="${esc(S.q)}"></div><div class="body">${storyRow()}<div class="chips">${[['all', 'Toutes'], ['new', 'Non lues'], ['grp', 'Groupes']].map(([k, l]) => `<button data-a="filter" data-v="${k}" aria-pressed="${S.filter === k}">${l}</button>`).join('')}</div><div id="rows">${rows()}</div></div>`,
    status: () => h('Statuts', ib('type', 'newstory', 'Statut texte') + ib('camera', 'storyfile', 'Photo ou vidéo')) + `<div class="body">
      <button class="it" data-a="${myStory.length ? 'mystory' : 'newstory'}"><span class="ring ${myStory.length ? '' : 'seen'}" style="margin:0"><img src="${me.img}" alt="">${myStory.length ? '' : `<i>${I('plus')}</i>`}</span><span><b>Mon statut</b><span class="sub">${myStory.length ? 'Visible pendant 24 heures' : 'Partagez un moment, il disparaît après 24 h'}</span></span></button>
      ${[['Récents', 0], ['Déjà vus', 1]].map(([t, z]) => { const l = stories.map((s, i) => [s, i]).filter(([s]) => !!s.seen == z); return l.length ? `<h3 class="sec">${t}</h3>` + l.map(([s, i]) => `<button class="it" data-a="story" data-v="${i}"><span class="ring ${s.seen ? 'seen' : ''}" style="margin:0"><img src="${P[s.who][1]}" alt=""></span><span><b>${P[s.who][0]}</b><span class="sub">${s.h}</span></span></button>`).join('') : ''; }).join('')}</div>`,
    channels: () => h('Canaux', ib('plus', 'newchan', 'Créer un canal')) + `<div class="body">${[['Suivis', 1], ['À découvrir', 0]].map(([t, z]) => { const l = channels.filter(c => !!c.on == z); return l.length ? `<h3 class="sec">${t}</h3>` + l.map(c => `<div class="it" ${S.chan === c.id ? 'aria-current="true"' : ''}><button class="row grow" data-a="chan" data-v="${c.id}"><img class="av" src="${c.img}" alt=""><span class="grow"><b class="cut" style="display:block">${esc(c.name)}</b><span class="sub"><span class="cut">${c.sub.toLocaleString('fr-FR')} abonnés</span></span></span></button>${c.on ? '' : `<button class="follow" data-a="follow" data-v="${c.id}">Suivre</button>`}</div>`).join('') : ''; }).join('')}</div>`,
    calls: () => h('Appels', ib('plus', 'newcall', 'Nouvel appel')) + `<div class="body">${calls.map(c => { const g = c.g && chatOf(c.g); return `<div class="it"><img class="av" src="${g ? g.img : P[c.who][1]}" alt=""><span class="grow"><b class="cut ${c.dir === 'miss' ? 'miss' : ''}" style="display:block">${g ? g.name : P[c.who][0]}</b><span class="sub">${I({ in: 'phone-incoming', out: 'phone-outgoing', miss: 'phone-missed' }[c.dir])}<span class="cut">${c.h}${c.d ? ', ' + c.d : ', manqué'}</span></span></span>${ib(c.v ? 'video' : 'phone', c.v ? 'video' : 'audio', c.v ? 'Rappeler en vidéo' : 'Rappeler', c.g || c.who)}</div>`; }).join('')}</div>`,
    settings: () => h('Profil', '') + `<div class="body"><div class="it"><img class="av" style="width:72px;height:72px" src="${me.img}" alt=""><span><b style="font-size:20px">${esc(me.name)}</b><span class="sub">${esc(me.phone)}</span></span></div>
      ${[['lock', 'Confidentialité', 'Photo, dernière connexion, statuts'], ['bell', 'Notifications', 'Sons, groupes et appels'], ['image', 'Stockage et médias', 'Qualité d’origine activée'], ['palette', 'Apparence', 'Suit le thème de l’appareil']].map(([i, t, d]) => `<button class="it" data-a="soon" data-v="${t}"><span class="ib" style="background:var(--soft)">${I(i)}</span><span class="grow"><b>${t}</b><span class="sub">${d}</span></span></button>`).join('')}
      <button class="it" data-a="install"><span class="ib" style="background:var(--mango);color:var(--au)">${I('monitor-smartphone')}</span><span class="grow"><b>Installer l’application</b><span class="sub">Sur téléphone, tablette et ordinateur</span></span></button>
      <button class="it miss" data-a="logout"><span class="ib">${I('log-out')}</span><b>Se déconnecter</b></button></div>` };
  $('#list').innerHTML = V[S.tab]();
}
const BARS = [40, 70, 55, 90, 35, 60, 100, 75, 45, 80, 30, 65, 95, 50, 70, 40, 85, 60, 35, 75, 50, 90, 45, 60, 30, 55];
function msg(m, i, c) {
  if (m.day) return `<div class="day">${m.day}</div>`;
  const prev = c.m[i - 1], first = !prev || prev.day || prev.f !== m.f, foot = `<div class="h">${m.h}${m.f ? '' : tick(m.s)}</div>`;
  const cls = `m ${m.f ? '' : 'me'} ${first ? 'first' : ''} ${m.r ? 'r' : ''}`, name = c.group && m.f && first ? `<div class="name">${P[m.f][0]}</div>` : '', re = m.r ? `<span class="re">${m.r}</span>` : '';
  if (m.k === 'img') return `<div class="${cls} pic2">${name ? `<div class="cap">${name}</div>` : ''}<button data-a="zoom" data-v="${m.src}" aria-label="Agrandir la photo"><img class="big" src="${m.src}" alt="${esc(m.t || 'Photo')}"></button>${m.t ? `<div class="cap">${esc(m.t)}</div>` : ''}${foot}${re}</div>`;
  if (m.k === 'video') return `<div class="${cls} pic2"><video class="big" src="${m.src}" controls playsinline></video>${foot}</div>`;
  if (m.k === 'voice') return `<div class="${cls}">${name}<div class="row"><button class="play" data-a="voice" aria-label="Écouter">${I('play')}</button><div class="wave">${BARS.map((b, j) => `<i class="${j < 0 ? 'on' : ''}" style="height:${b}%"></i>`).join('')}</div><span class="s">${m.d}</span></div>${foot}</div>`;
  if (m.k === 'file') return `<div class="${cls}">${name}<div class="row"><span class="play">${I('file')}</span><span class="grow"><b class="s" style="display:block">${esc(m.name)}</b><span class="s mut">${size(m.size)}</span></span></div>${foot}</div>`;
  if (m.k === 'up') return `<div class="${cls}"><div class="up" id="up${i}">${upload(m, i)}</div>${foot}</div>`;
  return `<div class="${cls}">${name}${m.q ? `<div class="q">${esc(m.q)}</div>` : ''}${esc(m.t)}${foot}${re}</div>`;
}
const upload = (m, i) => `<div class="row"><button class="play" data-a="pause" data-v="${i}" aria-label="${m.paused ? 'Reprendre' : 'Mettre en pause'}">${I(m.paused ? 'play' : 'pause')}</button><span class="grow"><b class="s" style="display:block">${esc(m.name)}</b></span></div><div class="track"><i style="width:${m.p}%"></i></div><div class="row s"><span class="grow">${size(m.size * m.p / 100)} sur ${size(m.size)}</span><b>${m.paused ? 'En pause' : Math.floor(m.p) + ' %'}</b></div>`;
function pane() {
  $('#app').classList.toggle('open', !!(S.tab === 'chats' ? S.chat : S.tab === 'channels' && S.chan));
  const back = ib('arrow-left', 'back', 'Retour').replace('"ib"', '"ib back"'), E = (i, t, d, b = '') => `<div class="empty"><img src="img/i-${i}.jpg" alt=""><h2>${t}</h2><p class="mut">${d}</p>${b}</div>`;
  let h;
  if (S.tab === 'chats' && S.chat) {
    const c = chatOf(S.chat);
    h = `<header class="bar">${back}<button class="who" data-a="info"><img class="av" src="${ci(c)}" alt=""><span><b class="cut" style="display:block">${esc(cn(c))}</b><span class="s mut cut" style="display:block">${c.group ? c.mem.map(x => P[x][0].split(' ')[0]).join(', ') + ' et vous' : c.on ? 'En ligne' : c.seen || ''}</span></span></button>${ib('video', 'video', 'Appel vidéo', c.id)}${ib('phone', 'audio', 'Appel vocal', c.id)}${ib('ellipsis-vertical', 'info', 'Infos')}</header><div id="log" tabindex="0" aria-label="Messages"></div><form id="comp" data-f="send"></form>`;
  } else if (S.tab === 'channels' && S.chan) {
    const c = channels.find(x => x.id === S.chan);
    h = `<header class="bar">${back}<div class="who"><img class="av" src="${c.img}" alt=""><span><b class="cut" style="display:block">${esc(c.name)}</b><span class="s mut">${c.sub.toLocaleString('fr-FR')} abonnés</span></span></div>${c.mine ? '' : `<button class="follow ${c.on ? 'on' : ''}" data-a="follow" data-v="${c.id}">${c.on ? 'Suivi' : 'Suivre'}</button>`}</header><div class="feed"><img class="cover" src="${c.img}" alt=""><div class="in"><p style="padding-top:18px">${esc(c.d)}</p>${c.mine ? `<form data-f="post" class="row"><input id="post" placeholder="Écrire à vos abonnés" aria-label="Publication"><button class="b sm">Publier</button></form>` : ''}${c.posts.map((p, i) => `<article class="post">${p.img ? `<img src="${p.img}" alt="">` : ''}<div><p>${esc(p.t)}</p><p class="s mut">${p.h}</p><button class="like" data-a="like" data-v="${i}" aria-pressed="${!!p.on}">${I('heart')}${p.r.toLocaleString('fr-FR')}</button></div></article>`).join('')}</div></div>`;
  } else h = { chats: () => E('groupe', 'Choisissez une discussion', 'Ou créez un groupe pour réunir tout le monde.', '<button class="b sm" data-a="newgroup">Créer un groupe</button>'), status: () => E('groupe', 'Un moment, pendant 24 heures', 'Partagez une photo, une vidéo ou quelques mots avec vos contacts.', '<button class="b sm" data-a="newstory">Ajouter un statut</button>'), channels: () => E('canal', 'Faites passer le message', 'Un canal diffuse vos publications à un nombre illimité d’abonnés.', '<button class="b sm" data-a="newchan">Créer un canal</button>'), calls: () => E('appel', 'Se voir, même de loin', 'Appelez une personne ou tout un groupe, en audio ou en vidéo.', '<button class="b sm" data-a="newcall">Démarrer un appel</button>'), settings: () => E('fichier', 'Vos vidéos, sans compression', 'Envoyez des fichiers de plus de 1 Go. Si le réseau coupe, l’envoi reprend là où il s’est arrêté.', '<button class="b sm" data-a="chat" data-v="awa">Voir un envoi en cours</button>') }[S.tab]();
  $('#pane').innerHTML = h; if ($('#log')) { log(); comp(); }
}
let typing = null, recT = 0;
function log() { const c = chatOf(S.chat), l = $('#log'); if (!l || !c) return; l.innerHTML = c.m.map((m, i) => msg(m, i, c)).join('') + (typing === c.id ? '<div class="m typing" aria-label="En train d’écrire"><i></i><i></i><i></i></div>' : ''); const end = () => { l.scrollTop = l.scrollHeight; }; end(); document.fonts?.ready.then(end); l.querySelectorAll('img').forEach(x => { if (!x.complete) x.onload = end; }); }
function comp() {
  $('#comp').innerHTML = recT ? `${ib('x', 'reccancel', 'Annuler')}<span class="rec">Enregistrement <span id="rt">0:00</span></span><button type="button" class="ib go" data-a="recsend" aria-label="Envoyer le message vocal">${I('send')}</button>`
    : `${ib('smile', 'emoji', 'Émojis')}${ib('paperclip', 'attach', 'Joindre un fichier')}<input id="txt" placeholder="Votre message" aria-label="Votre message" autocomplete="off"><button class="ib go" id="go" type="button" data-a="rec" aria-label="Message vocal">${I('mic')}</button>`.replace(/<button class="ib" /g, '<button type="button" class="ib" ');
}
function goBtn() { const v = $('#txt').value.trim(), g = $('#go'); g.innerHTML = I(v ? 'send' : 'mic'); g.type = v ? 'submit' : 'button'; g.dataset.a = v ? 'none' : 'rec'; g.setAttribute('aria-label', v ? 'Envoyer' : 'Message vocal'); }
function push(c, m) {
  const d = [...c.m].reverse().find(x => x.day); if (!d || d.day !== 'Aujourd’hui') c.m.push({ day: 'Aujourd’hui' });
  c.m.push({ h: now(), s: m.f ? 0 : 1, ...m }); chats = [c, ...chats.filter(x => x !== c)];
  if (S.chat === c.id) log(); if (S.tab === 'chats') list(); rail();
}
function answer(c) {
  const last = c.m[c.m.length - 1], who = c.who || c.mem[Math.floor(Math.random() * c.mem.length)];
  const up = () => { if (S.chat === c.id && S.tab === 'chats') log(); };
  setTimeout(() => { last.s = 2; up(); }, 500);
  setTimeout(() => { last.s = 3; typing = c.id; up(); }, 1300);
  setTimeout(() => { typing = null; if (S.chat !== c.id || S.tab !== 'chats') c.unread++; push(c, { f: who, k: 'text', t: REPLIES[Math.floor(Math.random() * REPLIES.length)] }); }, 3200);
}
/* Envoi de fichiers simulé : la progression avance, se met en pause et reprend. */
setInterval(() => chats.forEach(c => c.m.forEach((m, i) => {
  if (m.k !== 'up' || m.paused) return;
  m.p = Math.min(100, m.p + (m.demo ? .25 : 7));
  const el = S.chat === c.id && S.tab === 'chats' && $('#up' + i);
  if (m.p >= 100) { m.k = m.url ? (m.type.startsWith('image') ? 'img' : 'video') : 'file'; m.src = m.url; m.t = ''; m.s = 2; if (el) log(); }
  else if (el) { el.querySelector('.track i').style.width = m.p + '%'; el.lastElementChild.innerHTML = `<span class="grow">${size(m.size * m.p / 100)} sur ${size(m.size)}</span><b>${Math.floor(m.p)} %</b>`; }
})), 400);
let onPick; const pick = (accept, fn) => { const p = $('#pick'); p.accept = accept; p.value = ''; onPick = fn; p.click(); };
$('#pick').onchange = e => { const f = [...e.target.files]; if (f.length) onPick(f); };
const sendFiles = fs => fs.forEach(f => push(chatOf(S.chat), { k: 'up', name: f.name, size: f.size, type: f.type, p: 0, s: 0, url: /^(image|video)/.test(f.type) ? URL.createObjectURL(f) : '' }));

/* ---------- Fenêtres ---------- */
const sheet = (t, h) => { $('#sheet').innerHTML = `<div><div class="row"><h2 class="grow">${t}</h2>${ib('x', 'close', 'Fermer')}</div>${h}</div>`; if (!$('#sheet').open) $('#sheet').showModal(); };
const people = f => Object.entries(P).map(([k, [n, i]]) => f(k, n, i)).join('');
let color = '#E0315B', installer = null;
const sheets = {
  review: () => sheet('Version de démonstration', `<p>Break est en construction. Vous pouvez tout essayer, mais rien n’est envoyé ni enregistré : comptes, messages et appels sont simulés.</p><h3>Aller à un écran</h3><div class="jump">${[['connexion', 'Connexion'], ['discussions', 'Discussions'], ['statut', 'Un statut'], ['canaux', 'Canaux'], ['appel', 'Appel vidéo'], ['appel-groupe', 'Appel de groupe'], ['nouveau-groupe', 'Créer un groupe'], ['profil', 'Profil']].map(([k, l]) => `<button class="b alt sm" data-a="jump" data-v="${k}">${l}</button>`).join('')}</div><p class="s mut">Les personnes, messages et chiffres sont des exemples.</p>`),
  new: () => sheet('Nouvelle discussion', `<div><button class="opt" data-a="newgroup">${I('users')}<b>Nouveau groupe</b></button><button class="opt" data-a="newchan">${I('radio')}<b>Nouveau canal</b></button><button class="opt" data-a="soon" data-v="Ajout de contact">${I('user-plus')}<b>Nouveau contact</b></button></div><h3>Vos contacts</h3><div>${people((k, n, i) => `<button class="opt" data-a="contact" data-v="${k}"><img class="av" src="${i}" alt=""><b>${n}</b></button>`)}</div>`),
  newgroup: () => sheet('Nouveau groupe', `<form data-f="group" style="display:grid;gap:16px"><div class="row"><img class="av" style="width:72px;height:72px;border-radius:22px" src="img/i-groupe.jpg" alt=""><label class="grow">Nom du groupe<input id="gn" maxlength="50" placeholder="Voyage de juillet"></label></div><h3>Qui en fait partie ?</h3><div style="max-height:34dvh;overflow:auto">${people((k, n, i) => `<label class="opt" style="display:flex"><img class="av" src="${i}" alt=""><span class="grow">${n}</span><input type="checkbox" name="mem" value="${k}"></label>`)}</div><button class="b">Créer le groupe</button></form>`),
  newchan: () => sheet('Nouveau canal', `<form data-f="channel" style="display:grid;gap:16px"><img src="img/i-canal.jpg" alt="" style="height:150px;width:100%;border-radius:18px"><label>Nom du canal<input id="kn" maxlength="50" placeholder="Actualités du quartier"></label><label>Description<input id="kd" maxlength="120" placeholder="De quoi parlez-vous ?"></label><p class="s mut">Vous seul publiez. Vos abonnés lisent et réagissent.</p><button class="b">Créer le canal</button></form>`),
  newcall: () => sheet('Appeler', `<div>${chats.filter(c => c.group).map(c => `<div class="opt"><img class="av" src="${c.img}" alt=""><b class="grow cut">${esc(c.name)}</b>${ib('phone', 'audio', 'Appel vocal', c.id)}${ib('video', 'video', 'Appel vidéo', c.id)}</div>`).join('')}${people((k, n, i) => `<div class="opt"><img class="av" src="${i}" alt=""><b class="grow">${n}</b>${ib('phone', 'audio', 'Appel vocal', k)}${ib('video', 'video', 'Appel vidéo', k)}</div>`)}</div>`),
  newstory: () => sheet('Nouveau statut', `<form data-f="story" style="display:grid;gap:16px"><textarea id="sx" class="prev" maxlength="180" aria-label="Texte du statut" placeholder="Quoi de neuf ?" style="background:${color}"></textarea><div class="sw">${['#E0315B', '#43133B', '#17695A', '#B24A00', '#2B4C9B'].map(c => `<button type="button" data-a="color" data-v="${c}" style="background:${c}" aria-label="Couleur ${c}" aria-pressed="${c === color}"></button>`).join('')}</div><button class="b">Publier pour 24 heures</button><button type="button" class="b alt" data-a="storyfile">${I('image')} Choisir une photo ou une vidéo</button></form>`),
  info: () => { const c = chatOf(S.chat); sheet(c.group ? 'Infos du groupe' : 'Infos du contact', `<div style="display:grid;justify-items:center;gap:10px;text-align:center"><img class="av" style="width:128px;height:128px" src="${ci(c)}" alt=""><h2>${esc(cn(c))}</h2><p class="mut">${c.group ? c.mem.length + 1 + ' membres' : c.on ? 'En ligne' : c.seen || ''}</p><div class="row"><button class="b alt sm" data-a="audio" data-v="${c.id}">${I('phone')} Appeler</button><button class="b sm" data-a="video" data-v="${c.id}">${I('video')} Vidéo</button></div></div>${(x => x.length ? `<h3>Médias partagés</h3><div class="row">${x.slice(-3).map(m => `<img src="${m.src}" alt="" style="width:31%;aspect-ratio:1;border-radius:14px">`).join('')}</div>` : '')(c.m.filter(m => m.k === 'img'))}${c.group ? `<h3>Membres</h3><div>${c.mem.map(k => `<button class="opt" data-a="contact" data-v="${k}"><img class="av" src="${P[k][1]}" alt=""><b>${P[k][0]}</b></button>`).join('')}</div>` : ''}<button class="opt" data-a="mute">${I(c.mute ? 'bell' : 'bell-off')}<b>${c.mute ? 'Réactiver les notifications' : 'Mettre en sourdine'}</b></button>`); },
  install: () => sheet('Installer ' + APP, `<div class="row">${logo().replace('<svg', '<svg width="72" height="72"')}<p class="grow">L’icône s’ajoute à votre écran d’accueil et l’application s’ouvre en plein écran, sans passer par un store.</p></div><p><b>Android et ordinateur.</b> Dans Chrome ou Edge, un bouton d’installation apparaît ici. Sinon, ouvrez le menu du navigateur et choisissez Installer.</p><p><b>iPhone.</b> Dans Safari, touchez Partager puis Sur l’écran d’accueil.</p>${installer ? '<button class="b" data-a="doinstall">Installer maintenant</button>' : ''}`),
};

/* ---------- Appels ---------- */
let call = null, callT, ringT;
function startCall(id, video) {
  $('#sheet').close(); const c = chatOf(id); call = { id, video, g: c && c.group ? c : null, name: c ? cn(c) : P[id][0], img: c ? ci(c) : P[id][1], t: -1, mic: 1, cam: video };
  if (!$('#call').open) $('#call').showModal(); drawCall(); clearTimeout(ringT); clearInterval(callT);
  ringT = setTimeout(() => { if (!call) return; call.t = 0; drawCall(); callT = setInterval(() => { call.t++; const e = $('#ct'); if (e) e.textContent = clock(call.t); }, 1000); }, 2200);
}
const clock = t => Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
function drawCall() {
  const c = call, live = c.t >= 0, st = live ? `<span id="ct">${clock(c.t)}</span>` : 'Ça sonne…', awa = c.id === 'awa';
  const big = !(live && c.video && (awa || c.g));
  $('#call').innerHTML = (c.g && live && c.video ? `<div class="grid">${c.g.mem.slice(0, 5).map(k => `<figure><img src="${k === 'awa' ? 'img/awa.jpg' : P[k][1]}" alt=""><figcaption>${P[k][0].split(' ')[0]}</figcaption></figure>`).join('')}<figure>${c.cam ? '<img src="img/moi.jpg" alt="" style="object-position:78% 40%">' : `<img src="${me.img}" alt="" style="filter:brightness(.4)">`}<figcaption>Vous</figcaption></figure></div>` : `<img class="bg ${big ? 'blur' : ''}" src="${awa ? 'img/awa.jpg' : c.img}" alt="">`) +
    (big ? `<div class="mid"><img src="${c.img}" alt=""><h2>${esc(c.name)}</h2><p>${st}</p>${live && c.video ? '<p class="s">Caméra désactivée</p>' : ''}</div>` : `<div class="hd"><div class="grow"><h3>${esc(c.name)}</h3>${st}</div></div>`) +
    (c.video && !(c.g && live) ? `<div class="self">${c.cam ? '<img src="img/moi.jpg" alt="Votre caméra">' : `<img class="av" src="${me.img}" alt="Caméra coupée">`}</div>` : '') +
    `<div class="ctl"><button data-a="mic" aria-pressed="${!c.mic}" aria-label="Couper le micro">${I(c.mic ? 'mic' : 'mic-off')}</button><button data-a="cam" aria-pressed="${!!c.video && !c.cam}" aria-label="Caméra">${I(c.cam ? 'video' : 'video-off')}</button><button data-a="soon" data-v="Partage d’écran" aria-label="Partager l’écran">${I('screen-share')}</button><button class="end" data-a="hang" aria-label="Raccrocher">${I('phone-off')}</button></div>`;
}
$('#call').onclose = () => { clearTimeout(ringT); clearInterval(callT); if (call) { const m = Math.floor(call.t / 60); calls.unshift({ ...(call.g ? { g: call.id } : { who: call.id }), v: call.video, dir: 'out', h: 'Aujourd’hui, ' + now(), d: call.t < 0 ? 'sans réponse' : m ? m + ' min' : call.t + ' s' }); } call = null; if (S.tab === 'calls') list(); };

/* ---------- Statuts ---------- */
let sv = null;
function openStory(i, mine) { sv = { i, n: 0, mine }; if (!$('#story').open) $('#story').showModal(); drawStory(); }
function drawStory() {
  const s = sv.mine ? { it: myStory, h: 'Visible pendant 24 heures' } : stories[sv.i], x = s.it[sv.n]; if (!sv.mine) s.seen = 1;
  $('#story').innerHTML = `<div class="stage" style="background:${x.bg || '#22091F'}">${x.img ? `<img src="${x.img}" alt="${esc(x.t || '')}">` : x.vid ? `<video src="${x.vid}" autoplay muted playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain"></video>` : `<div class="txt">${esc(x.txt)}</div>`}
    <div class="nav"><button data-a="sprev" aria-label="Précédent"></button><button data-a="snext" aria-label="Suivant"></button></div>
    <div class="ov"><div class="bars">${s.it.map((_, j) => `<span class="${j < sv.n ? 'done' : j === sv.n ? 'now' : ''}"><i></i></span>`).join('')}</div><div class="row"><img class="av" style="width:42px;height:42px" src="${sv.mine ? me.img : P[s.who][1]}" alt=""><span class="grow"><b style="display:block">${sv.mine ? 'Mon statut' : P[s.who][0]}</b><span class="s">${s.h}</span></span>${ib('x', 'sclose', 'Fermer')}</div></div>
    <div class="ft">${x.t ? `<span>${esc(x.t)}</span>` : ''}${sv.mine ? `<span class="row" style="justify-content:center">${I('eye')} Aucune vue pour le moment</span>` : `<form data-f="sreply"><input id="sr" placeholder="Répondre à ${P[s.who][0].split(' ')[0]}" aria-label="Répondre" autocomplete="off"><button class="ib" aria-label="Envoyer">${I('send')}</button></form>`}</div></div>`;
  $('#story .now i').onanimationend = () => { if (document.activeElement !== $('#sr')) step(1); };
}
function step(d) { const L = sv.mine ? myStory : stories[sv.i].it; sv.n += d;
  if (sv.n < 0) { if (sv.mine || !sv.i) sv.n = 0; else { sv.i--; sv.n = 0; } }
  else if (sv.n >= L.length) { if (sv.mine || sv.i >= stories.length - 1) return $('#story').close(); sv.i++; sv.n = 0; } drawStory(); }
$('#story').onclose = () => { $('#story').innerHTML = ''; sv = null; if (!$('#app').hidden) list(); };
function publish(x) { myStory.push(x); $('#sheet').close(); S.tab = 'status'; draw(); toast('Statut publié'); }

/* ---------- Actions ---------- */
function direct(k) { let c = chats.find(c => c.who === k); if (!c) { c = { id: k, who: k, unread: 0, m: [{ day: 'Aujourd’hui' }] }; chats.unshift(c); } return c; }
function openChat(id) { chatOf(id).unread = 0; S.tab = 'chats'; S.chat = id; recT = 0; draw(); }
function go(k) {
  ['#sheet', '#call', '#story'].forEach(s => $(s).close());
  if (k === 'connexion') { S.step = 'hello'; $('#auth').hidden = false; $('#app').hidden = true; return auth(); }
  S.tab = { statut: 'status', canaux: 'channels', appel: 'calls', 'appel-groupe': 'calls', profil: 'settings' }[k] || 'chats'; if (innerWidth <= 760) S.chat = S.chan = null; enter();
  if (k === 'discussion') openChat('awa'); if (k === 'statut') openStory(0); if (k === 'appel') startCall('awa', 1); if (k === 'appel-groupe') startCall('fam', 1); if (k === 'nouveau-groupe') sheets.newgroup();
}
const menu = h => { const o = $('.menu'); if (o) { o.remove(); if (o.dataset.h === h.slice(0, 20)) return; } $('#comp').insertAdjacentHTML('beforeend', `<div class="menu">${h}</div>`); $('.menu').dataset.h = h.slice(0, 20); };
let recI; const recStop = () => { clearInterval(recI); const t = recT - 1; recT = 0; comp(); return t; };
const A = {
  ...sheets, none() {}, close: () => $('#sheet').close(), toast, soon,
  step(v) { S.step = v; auth(); const i = $('#auth input'); if (i) i.focus(); },
  google() { me.phone = 'Connecté avec Google'; S.step = 'profile'; auth(); toast('Compte Google relié (simulation)'); },
  photo: () => pick('image/*', f => { me.img = URL.createObjectURL(f[0]); me.name = $('#nom').value || me.name; auth(); }),
  tab(v) { S.tab = v; if (innerWidth <= 760) S.chat = S.chan = null; draw(); }, back() { S.chat = S.chan = null; draw(); },
  filter(v) { S.filter = v; list(); }, chat: openChat, contact(k) { $('#sheet').close(); openChat(direct(k).id); },
  chan(v) { S.chan = v; list(); pane(); }, follow(v) { const c = channels.find(x => x.id === v); c.on = !c.on; c.sub += c.on ? 1 : -1; list(); pane(); toast(c.on ? 'Canal suivi' : 'Canal retiré'); },
  like(i) { const p = channels.find(x => x.id === S.chan).posts[i]; p.on = !p.on; p.r += p.on ? 1 : -1; const t = $('.feed').scrollTop; pane(); $('.feed').scrollTop = t; },
  video: v => startCall(v, 1), audio: v => startCall(v, 0), hang: () => $('#call').close(), mic() { call.mic = !call.mic; drawCall(); }, cam() { call.video = 1; call.cam = !call.cam; drawCall(); },
  story: i => openStory(+i), mystory: () => openStory(0, 1), sprev: () => step(-1), snext: () => step(1), sclose: () => $('#story').close(),
  color(v) { color = v; $('#sx').style.background = v; document.querySelectorAll('.sw button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); },
  storyfile: () => pick('image/*,video/*', f => { const u = URL.createObjectURL(f[0]); publish(f[0].type.startsWith('video') ? { vid: u } : { img: u }); }),
  attach: () => menu([['image', 'Photos et vidéos', 'image/*,video/*'], ['file', 'Document, jusqu’à plusieurs Go', '']].map(([i, l, v]) => `<button type="button" data-a="files" data-v="${v}">${I(i)}<b>${l}</b></button>`).join('') + `<button type="button" data-a="soon" data-v="Appareil photo">${I('camera')}<b>Prendre une photo</b></button>`),
  files(v) { $('.menu').remove(); pick(v, sendFiles); },
  emoji: () => menu(`<div class="emo">${['😀', '😂', '😍', '😎', '🥳', '😢', '👍', '👏', '🙏', '🔥', '🎉', '💛'].map(e => `<button type="button" data-a="emo" data-v="${e}">${e}</button>`).join('')}</div>`),
  emo(v) { $('#txt').value += v; $('.menu').remove(); $('#txt').focus(); goBtn(); },
  pause(i) { const m = chatOf(S.chat).m[i]; m.paused = !m.paused; $('#up' + i).innerHTML = upload(m, i); },
  rec() { recT = 1; comp(); recI = setInterval(() => { recT++; const e = $('#rt'); if (e) e.textContent = clock(recT - 1); else { clearInterval(recI); recT = 0; } }, 1000); },
  reccancel: recStop, recsend() { const t = recStop(), c = chatOf(S.chat); push(c, { k: 'voice', d: clock(Math.max(1, t)) }); answer(c); },
  voice(v, el) { const w = [...el.parentNode.querySelectorAll('.wave i')]; let j = 0; el.innerHTML = I('pause'); const t = setInterval(() => { if (j >= w.length) { clearInterval(t); w.forEach(x => x.classList.remove('on')); el.innerHTML = I('play'); } else w[j++].classList.add('on'); }, 160); },
  zoom: v => sheet('Photo', `<img src="${v}" alt="" style="width:100%;border-radius:16px">`), mute() { const c = chatOf(S.chat); c.mute = !c.mute; $('#sheet').close(); toast(c.mute ? 'Discussion en sourdine' : 'Notifications réactivées'); },
  async doinstall() { const i = installer; installer = null; $('#sheet').close(); if (i) await i.prompt(); },
  logout: () => go('connexion'), jump: go,
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a](b.dataset.v, b); else if (e.target.tagName === 'DIALOG' && e.target.id === 'sheet') e.target.close(); });
document.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; $('#rows').innerHTML = rows(); } if (e.target.id === 'txt') goBtn(); if (e.target.id === 'otp') { e.target.value = e.target.value.replace(/\D/g, ''); } });
const need = (id, t) => { const v = $(id).value.trim(); if (!v) { toast(t); $(id).focus(); } return v; };
const F = {
  phone() { const v = $('#tel').value.replace(/[^\d ]/g, '').trim(); if (v.replace(/ /g, '').length < 8) { toast('Entrez un numéro complet, sans l’indicatif'); return $('#tel').focus(); } S.phone = v; me.phone = $('#cc').value.split(' ')[0] + ' ' + v; A.step('code'); },
  code() { if ($('#otp').value.length < 6) return toast('Le code contient six chiffres'); A.step('profile'); },
  profile() { const v = need('#nom', 'Indiquez votre nom'); if (v) { me.name = v; S.tab = 'chats'; enter(); toast('Bienvenue, ' + v.split(' ')[0]); } },
  send() { const v = $('#txt').value.trim(); if (!v) return; const c = chatOf(S.chat); $('#txt').value = ''; goBtn(); push(c, { k: 'text', t: v }); $('#txt').focus(); answer(c); },
  group(f) { const mem = [...f.querySelectorAll(':checked')].map(x => x.value), n = need('#gn', 'Donnez un nom au groupe'); if (!n) return; if (!mem.length) return toast('Choisissez au moins une personne'); const c = { id: 'g' + Date.now(), group: 1, name: n, img: 'img/i-groupe.jpg', mem, unread: 0, m: [{ day: 'Aujourd’hui' }] }; chats.unshift(c); $('#sheet').close(); openChat(c.id); toast('Groupe créé'); },
  channel() { const n = need('#kn', 'Donnez un nom au canal'); if (!n) return; const c = { id: 'k' + Date.now(), name: n, img: 'img/i-canal.jpg', sub: 0, on: 1, mine: 1, d: $('#kd').value.trim() || 'Nouveau canal', posts: [] }; channels.unshift(c); $('#sheet').close(); S.tab = 'channels'; S.chan = c.id; draw(); toast('Canal créé'); },
  post() { const v = need('#post', 'Écrivez votre publication'); if (v) { channels.find(x => x.id === S.chan).posts.unshift({ t: v, h: 'Aujourd’hui, ' + now(), r: 0 }); pane(); } },
  story() { const v = need('#sx', 'Écrivez quelques mots'); if (v) publish({ txt: v, bg: color }); },
  sreply() { const v = $('#sr').value.trim(); if (!v) return; const s = stories[sv.i], x = s.it[sv.n]; push(direct(s.who), { k: 'text', t: v, q: 'Statut : ' + (x.t || x.txt) }); $('#story').close(); toast('Réponse envoyée'); },
};
document.addEventListener('submit', e => { e.preventDefault(); F[e.target.dataset.f](e.target); });
const hash = () => { const k = location.hash.slice(1); if (['connexion', 'discussions', 'discussion', 'statut', 'canaux', 'appel', 'appel-groupe', 'nouveau-groupe', 'profil'].includes(k)) go(k); };
addEventListener('hashchange', hash);
/* ---------- Installation (PWA) ---------- */
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; });
addEventListener('appinstalled', () => { installer = null; toast('Break est installé'); });
navigator.serviceWorker?.register('/sw.js').catch(() => {});
auth(); hash();
})();
