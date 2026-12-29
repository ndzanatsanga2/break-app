// Convertisseur de devises. Les taux viennent de Break (taux.devises) : ce programme n'a pas accès au réseau.
const $ = id => document.getElementById(id), noms = new Intl.DisplayNames(['fr'], { type: 'currency' });
const FAV = ['XOF', 'XAF', 'EUR', 'USD', 'NGN', 'GHS', 'MAD', 'GBP', 'CAD', 'CHF', 'CNY'];
let T = {};
const nom = c => { try { return noms.of(c); } catch { return c; } }, opt = c => `<option value="${c}">${c} · ${nom(c)}</option>`;
const fmt = (n, c) => { try { return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: c, maximumFractionDigits: n < 1 ? 4 : 2 }).format(n); } catch { return n.toFixed(2) + ' ' + c; } };
function calc() {
  const a = +$('mt').value, de = $('de').value, vers = $('vers').value; if (!T[de] || !T[vers]) return;
  const r = T[vers] / T[de]; $('res').textContent = a > 0 ? `${fmt(a, de)} = ${fmt(a * r, vers)}` : '';
  $('taux').textContent = `1 ${de} = ${r.toLocaleString('fr-FR', { maximumSignificantDigits: 6 })} ${vers}`;
}
function fill(v) {
  T = v.taux; const all = Object.keys(T).sort((a, b) => nom(a).localeCompare(nom(b), 'fr')), fav = FAV.filter(c => T[c]);
  const html = `<optgroup label="Courantes">${fav.map(opt).join('')}</optgroup><optgroup label="Toutes les devises">${all.filter(c => !fav.includes(c)).map(opt).join('')}</optgroup>`;
  $('de').innerHTML = $('vers').innerHTML = html; $('de').value = 'XOF'; $('vers').value = T.EUR ? 'EUR' : fav[0];
  $('src').textContent = v.horsLigne ? 'Hors connexion : seuls FCFA et euro, à leur parité fixe.' : `Taux ExchangeRate-API${v.maj ? ' du ' + new Date(v.maj).toLocaleDateString('fr-FR') : ''}${v.ancien ? ' (derniers taux connus)' : ''}. FCFA à parité fixe : 1 € = 655,957 FCFA. À titre indicatif.`;
  calc();
}
$('mt').oninput = $('de').onchange = $('vers').onchange = calc;
$('inv').onclick = () => { const d = $('de').value; $('de').value = $('vers').value; $('vers').value = d; calc(); };
$('fin').onclick = () => Break.fermer();
Break.taux().then(fill).catch(() => fill({ taux: { EUR: 1, XOF: 655.957, XAF: 655.957 }, horsLigne: true }));
