// Liste de courses : gardée par Break (stockage), envoyée dans une discussion choisie par la personne (permission « partager »).
const $ = id => document.getElementById(id); let L = [];
const save = () => Break.ecrire('liste', L).catch(e => Break.toast(e.message));
function draw() {
  $('l').replaceChildren(...L.map((x, i) => { const li = document.createElement('li'), c = document.createElement('input'), s = document.createElement('span');
    c.type = 'checkbox'; c.checked = x.fait; c.style.width = 'auto'; c.onchange = () => { x.fait = c.checked; save(); draw(); }; s.textContent = x.nom; s.className = 'grow'; li.className = x.fait ? 'fait' : ''; li.append(c, s); return li; }));
  $('vide').hidden = L.length > 0;
}
const add = () => { const v = $('q').value.trim(); if (!v) return; L.push({ nom: v, fait: false }); $('q').value = ''; save(); draw(); };
$('add').onclick = add; $('q').onkeydown = e => { if (e.key === 'Enter') add(); };
$('vider').onclick = () => { L = []; save(); draw(); };
$('env').onclick = async () => { const r = L.filter(x => !x.fait); if (!r.length) return Break.toast('Rien à acheter'); try { await Break.partager($('titre').textContent + ' :\n' + r.map(x => '• ' + x.nom).join('\n')); } catch (e) { Break.toast(e.message); } };
Break.lire('liste').then(v => { L = Array.isArray(v) ? v : []; draw(); }).catch(() => draw());
Break.nom().then(p => { if (p?.nom) $('titre').textContent = 'Liste de ' + p.nom.split(' ')[0]; }).catch(() => {});
