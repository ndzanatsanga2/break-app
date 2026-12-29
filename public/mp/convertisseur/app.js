// Convertisseur FCFA ⇄ euro, taux fixe. N'utilise aucune permission.
const T = 655.957, $ = id => document.getElementById(id), f = (n, d) => n.toLocaleString('fr-FR', { maximumFractionDigits: d });
$('xof').oninput = () => { const v = +$('xof').value; $('eur').value = v ? (v / T).toFixed(2) : ''; $('res').textContent = v ? `${f(v, 0)} FCFA = ${f(v / T, 2)} €` : ''; };
$('eur').oninput = () => { const v = +$('eur').value; $('xof').value = v ? Math.round(v * T) : ''; $('res').textContent = v ? `${f(v, 2)} € = ${f(Math.round(v * T), 0)} FCFA` : ''; };
$('fin').onclick = () => Break.fermer();
