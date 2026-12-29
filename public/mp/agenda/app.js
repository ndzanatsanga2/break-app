// Agenda : rendez-vous gardés par Break (stockage), envoyés dans une discussion au choix (permission « partager »).
const $ = id => document.getElementById(id); let L = [];
const quand = x => new Date(x.d + 'T' + (x.h || '00:00')), fmt = x => quand(x).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + (x.h ? ' à ' + x.h.replace(':', ' h ') : '');
const save = () => Break.ecrire('rdv', L).catch(e => Break.toast(e.message));
function draw() {
  const now = Date.now() - 864e5; L = L.filter(x => quand(x) > now).sort((a, b) => quand(a) - quand(b));
  $('l').replaceChildren(...L.map((x, i) => { const li = document.createElement('li'), s = document.createElement('span'), b = document.createElement('button'), e = document.createElement('button');
    s.className = 'grow'; s.textContent = `${x.t} · ${fmt(x)}${x.o ? ' · ' + x.o : ''}`; b.textContent = 'Envoyer'; e.textContent = '×'; b.className = e.className = 'alt'; e.setAttribute('aria-label', 'Retirer');
    b.onclick = () => Break.partager(`📅 ${x.t}\n${fmt(x)}${x.o ? '\n📍 ' + x.o : ''}`).catch(err => Break.toast(err.message)); e.onclick = () => { L.splice(i, 1); save(); draw(); }; li.append(s, b, e); return li; }));
  $('vide').hidden = L.length > 0;
}
$('d').valueAsDate = new Date();
$('add').onclick = () => { const t = $('t').value.trim(), d = $('d').value; if (!t || !d) return Break.toast('Indiquez quoi et quel jour'); L.push({ t, d, h: $('h').value, o: $('o').value.trim() }); $('t').value = $('o').value = ''; save(); draw(); };
$('fin').onclick = () => Break.fermer();
Break.lire('rdv').then(v => { L = Array.isArray(v) ? v : []; draw(); }).catch(() => draw());
