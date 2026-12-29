// Horaires de prière calculés sur l'appareil (méthode de la Ligue islamique mondiale), sans réseau.
const $ = id => document.getElementById(id), R = Math.PI / 180, sin = d => Math.sin(d * R), cos = d => Math.cos(d * R), tan = d => Math.tan(d * R);
const asin = x => Math.asin(x) / R, acos = x => Math.acos(x) / R, atan2 = (y, x) => Math.atan2(y, x) / R, fix = (a, b) => { a -= b * Math.floor(a / b); return a < 0 ? a + b : a; };
function sun(jd) {
  const D = jd - 2451545, g = fix(357.529 + .98560028 * D, 360), q = fix(280.459 + .98564736 * D, 360), L = fix(q + 1.915 * sin(g) + .02 * sin(2 * g), 360), e = 23.439 - .00000036 * D;
  const ra = fix(atan2(cos(e) * sin(L), cos(L)) / 15, 24); return { decl: asin(sin(e) * sin(L)), eqt: q / 15 - ra };
}
// Heures (en heures locales décimales) pour un jour, une position et un décalage horaire.
function horaires(y, m, d, lat, lon, tz, asr) {
  if (m <= 2) { y--; m += 12; } const A = Math.floor(y / 100), jd0 = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + 2 - A + Math.floor(A / 4) - 1524.5, jd = jd0 - lon / 360;
  const noon = t => fix(12 - sun(jd + t).eqt, 24), at = (a, t, ccw) => { const s = sun(jd + t), x = (-sin(a) - sin(s.decl) * sin(lat)) / (cos(s.decl) * cos(lat)); if (Math.abs(x) > 1) return NaN; const v = acos(x) / 15; return noon(t) + (ccw ? -v : v); };
  const asrAt = t => { const s = sun(jd + t); return at(-atan2(1, asr + tan(Math.abs(lat - s.decl))), t); };
  let T = { fajr: 5, lever: 6, dhuhr: 12, asr: 13, maghrib: 18, isha: 18 };
  for (let i = 0; i < 2; i++) { const t = Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v / 24]));
    T = { fajr: at(18, t.fajr, true), lever: at(.833, t.lever, true), dhuhr: noon(t.dhuhr), asr: asrAt(t.asr), maghrib: at(.833, t.maghrib), isha: at(17, t.isha) }; }
  return Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v + tz - lon / 15]));
}
const tzOf = (tz, date) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(date).map(x => [x.type, x.value]));
  return (Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(date / 6e4) * 6e4) / 3600e3; };
const hm = h => { if (!Number.isFinite(h)) return '—'; const m = Math.ceil(fix(h, 24) * 60) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ' h ' + String(m % 60).padStart(2, '0'); };
const NOMS = [['fajr', 'Fajr (aube)'], ['lever', 'Lever du soleil'], ['dhuhr', 'Dhuhr (midi)'], ['asr', 'Asr (après-midi)'], ['maghrib', 'Maghrib (coucher)'], ['isha', 'Isha (nuit)']];
let lieu = null;
function draw() {
  if (!lieu) return; const now = new Date(), tz = tzOf(lieu.tz, now), loc = new Date(now.getTime() + tz * 3600e3);
  const T = horaires(loc.getUTCFullYear(), loc.getUTCMonth() + 1, loc.getUTCDate(), lieu.lat, lieu.lon, tz, +$('asr').value), h = loc.getUTCHours() + loc.getUTCMinutes() / 60, next = NOMS.find(([k]) => k !== 'lever' && T[k] > h)?.[0];
  $('date').textContent = `${lieu.nom}, ${now.toLocaleDateString('fr-FR', { timeZone: lieu.tz, weekday: 'long', day: 'numeric', month: 'long' })}`;
  $('l').replaceChildren(...NOMS.map(([k, n]) => { const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('b'); a.className = 'grow'; a.textContent = n + (k === next ? ' · la prochaine' : ''); b.textContent = hm(T[k]); if (k === next) li.className = 'pro'; li.append(a, b); return li; }));
}
$('asr').onchange = () => { Break.ecrire('asr', $('asr').value).catch(() => {}); draw(); };
$('fin').onclick = () => Break.fermer();
lieux($('ville'), l => { lieu = l; draw(); });
Break.lire('asr').then(v => { if (v === '2') { $('asr').value = '2'; draw(); } }).catch(() => {});
setInterval(draw, 60e3);
