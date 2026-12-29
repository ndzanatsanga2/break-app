// Cagnotte suivie à la main : aucun paiement, seulement une liste de dons gardée par Break et envoyée dans une discussion.
const $ = id => document.getElementById(id), nf = n => n.toLocaleString('fr-FR') + ' FCFA'; let C = { titre: '', obj: 0, dons: [] };
const save = () => Break.ecrire('cagnotte', C).catch(e => Break.toast(e.message)), tot = () => C.dons.reduce((a, d) => a + d.m, 0);
function draw() {
  const t = tot(); $('tot').textContent = nf(t); $('bar').style.width = C.obj ? Math.min(100, t * 100 / C.obj) + '%' : '0';
  $('reste').textContent = C.obj ? (t >= C.obj ? 'Objectif atteint 🎉' : `Il manque ${nf(C.obj - t)} sur ${nf(C.obj)}`) : `${C.dons.length} don${C.dons.length > 1 ? 's' : ''}`;
  $('l').replaceChildren(...C.dons.map((d, i) => { const li = document.createElement('li'), s = document.createElement('span'), e = document.createElement('button');
    s.className = 'grow'; s.textContent = `${d.q} · ${nf(d.m)}`; e.textContent = '×'; e.className = 'alt'; e.setAttribute('aria-label', 'Retirer'); e.onclick = () => { C.dons.splice(i, 1); save(); draw(); }; li.append(s, e); return li; }));
}
$('titre').oninput = () => { C.titre = $('titre').value.trim(); save(); }; $('obj').oninput = () => { C.obj = Math.max(0, Math.round(+$('obj').value || 0)); save(); draw(); };
$('add').onclick = () => { const q = $('qui').value.trim(), m = Math.round(+$('mt').value); if (!q || !(m > 0)) return Break.toast('Indiquez qui et combien'); C.dons.push({ q, m }); $('qui').value = $('mt').value = ''; save(); draw(); $('qui').focus(); };
$('env').onclick = () => { if (!C.dons.length) return Break.toast('Aucun don noté'); Break.partager(`💰 ${C.titre || 'Cagnotte'} : ${nf(tot())}${C.obj ? ' sur ' + nf(C.obj) : ''}\n${C.dons.map(d => '• ' + d.q + ' : ' + nf(d.m)).join('\n')}`).catch(e => Break.toast(e.message)); };
$('raz').onclick = () => { C = { titre: '', obj: 0, dons: [] }; $('titre').value = $('obj').value = ''; save(); draw(); };
$('fin').onclick = () => Break.fermer();
Break.lire('cagnotte').then(v => { if (v && Array.isArray(v.dons)) C = v; $('titre').value = C.titre || ''; $('obj').value = C.obj || ''; draw(); }).catch(() => draw());
