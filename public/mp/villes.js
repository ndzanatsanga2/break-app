// Villes proposées aux mini-programmes Prière et Météo, quand on ne partage pas sa position.
const VILLES = [['Abidjan', 5.36, -4.01, 'Africa/Abidjan'], ['Bamako', 12.64, -8.0, 'Africa/Bamako'], ['Bouaké', 7.69, -5.03, 'Africa/Abidjan'], ['Casablanca', 33.57, -7.59, 'Africa/Casablanca'], ['Conakry', 9.64, -13.58, 'Africa/Conakry'],
  ['Cotonou', 6.37, 2.39, 'Africa/Porto-Novo'], ['Dakar', 14.72, -17.47, 'Africa/Dakar'], ['Douala', 4.05, 9.77, 'Africa/Douala'], ['Kinshasa', -4.32, 15.31, 'Africa/Kinshasa'], ['Libreville', 0.39, 9.45, 'Africa/Libreville'],
  ['Lomé', 6.13, 1.22, 'Africa/Lome'], ['Niamey', 13.51, 2.11, 'Africa/Niamey'], ['Nouakchott', 18.08, -15.98, 'Africa/Nouakchott'], ['Ouagadougou', 12.37, -1.52, 'Africa/Ouagadougou'], ['Paris', 48.86, 2.35, 'Europe/Paris'], ['Yaoundé', 3.87, 11.52, 'Africa/Douala']];
// Remplit la liste : « Ma position » d'abord, puis les villes ; le choix est gardé par Break.
async function lieux(sel, go) {
  sel.innerHTML = '<option value="ici">Ma position</option>' + VILLES.map((v, i) => `<option value="${i}">${v[0]}</option>`).join('');
  const pick = async v => { await Break.ecrire('lieu', v).catch(() => {}); if (v === 'ici') { try { const p = await Break.position(); return go({ nom: 'Ma position', lat: p.lat, lon: p.lon, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }); } catch (e) { Break.toast(e.message); sel.value = '0'; return pick('0'); } }
    const c = VILLES[+v] || VILLES[0]; go({ nom: c[0], lat: c[1], lon: c[2], tz: c[3] }); };
  sel.onchange = () => pick(sel.value); const v = await Break.lire('lieu').catch(() => null); sel.value = v ?? '0'; if (sel.value === '') sel.value = '0'; pick(sel.value);
}
