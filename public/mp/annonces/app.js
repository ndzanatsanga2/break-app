// Petites annonces : rédigées ici, envoyées dans une discussion au choix, gardées par Break pour les renvoyer.
const $ = id => document.getElementById(id); let L = [], moi = '';
const texte = a => `📢 ${a.t}${a.p ? '\n💵 ' + (+a.p).toLocaleString('fr-FR') + ' FCFA' : ''}${a.lieu ? '\n📍 ' + a.lieu : ''}${a.d ? '\n' + a.d : ''}\n☎️ ${a.c || moi || 'Écrivez-moi sur Break'}`;
const lire = () => ({ t: $('t').value.trim(), p: $('p').value, lieu: $('lieu').value.trim(), d: $('d').value.trim(), c: $('c').value.trim() });
const save = () => Break.ecrire('annonces', L).catch(e => Break.toast(e.message));
function draw() {
  $('l').replaceChildren(...L.map((a, i) => { const li = document.createElement('li'), s = document.createElement('span'), b = document.createElement('button'), e = document.createElement('button');
    s.className = 'grow'; s.textContent = a.t; b.textContent = 'Renvoyer'; e.textContent = '×'; b.className = e.className = 'alt'; e.setAttribute('aria-label', 'Retirer');
    b.onclick = () => Break.partager(texte(a)).catch(err => Break.toast(err.message)); e.onclick = () => { L.splice(i, 1); save(); draw(); }; li.append(s, b, e); return li; }));
  $('vide').hidden = L.length > 0;
}
const ok = a => { if (a.t.length < 3) { Break.toast('Donnez un titre à l’annonce'); $('t').focus(); return false; } return true; };
$('env').onclick = () => { const a = lire(); if (!ok(a)) return; Break.partager(texte(a)).then(() => { if (!L.some(x => x.t === a.t)) { L.unshift(a); save(); draw(); } }).catch(e => Break.toast(e.message)); };
$('garder').onclick = () => { const a = lire(); if (!ok(a)) return; L.unshift(a); L = L.slice(0, 30); save(); draw(); Break.toast('Annonce gardée'); };
$('fin').onclick = () => Break.fermer();
Break.lire('annonces').then(v => { L = Array.isArray(v) ? v : []; draw(); }).catch(() => draw());
Break.nom().then(p => { moi = p?.nom ? 'Écrivez à ' + p.nom + ' sur Break' : ''; }).catch(() => {});
