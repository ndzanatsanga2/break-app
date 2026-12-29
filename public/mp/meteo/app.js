// Météo : les prévisions viennent de Break (meteo.prevision) ; ce programme n'a pas de réseau.
const $ = id => document.getElementById(id);
const CIEL = { 0: ['☀️', 'Ciel dégagé'], 1: ['🌤️', 'Plutôt dégagé'], 2: ['⛅', 'Partiellement nuageux'], 3: ['☁️', 'Couvert'], 45: ['🌫️', 'Brouillard'], 48: ['🌫️', 'Brouillard givrant'], 51: ['🌦️', 'Bruine légère'], 53: ['🌦️', 'Bruine'], 55: ['🌧️', 'Bruine forte'],
  61: ['🌦️', 'Pluie faible'], 63: ['🌧️', 'Pluie'], 65: ['🌧️', 'Forte pluie'], 80: ['🌦️', 'Averses'], 81: ['🌧️', 'Averses'], 82: ['⛈️', 'Violentes averses'], 95: ['⛈️', 'Orage'], 96: ['⛈️', 'Orage et grêle'], 99: ['⛈️', 'Orage et grêle'],
  71: ['🌨️', 'Neige faible'], 73: ['🌨️', 'Neige'], 75: ['❄️', 'Forte neige'], 56: ['🌧️', 'Bruine verglaçante'], 57: ['🌧️', 'Bruine verglaçante'], 66: ['🌧️', 'Pluie verglaçante'], 67: ['🌧️', 'Pluie verglaçante'], 77: ['🌨️', 'Grains de neige'], 85: ['🌨️', 'Averses de neige'], 86: ['🌨️', 'Averses de neige'] };
const ciel = c => CIEL[c] || ['🌡️', 'Temps variable'], deg = n => Math.round(n) + ' °C';
async function go(l) {
  $('now').textContent = '…'; $('det').textContent = l.nom; $('l').replaceChildren();
  try {
    const m = await Break.meteo(l.lat, l.lon), n = m.maintenant, j = m.jours, [e, t] = ciel(n.weather_code);
    $('now').textContent = `${e} ${deg(n.temperature_2m)}`; $('det').textContent = `${l.nom} · ${t} · humidité ${n.relative_humidity_2m} % · vent ${Math.round(n.wind_speed_10m)} km/h`;
    $('l').replaceChildren(...j.time.map((d, i) => { const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('b'), [ee, tt] = ciel(j.weather_code[i]);
      a.className = 'grow'; a.textContent = `${i === 0 ? 'Aujourd’hui' : new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' })} · ${ee} ${tt}${j.precipitation_probability_max?.[i] != null ? ' · pluie ' + j.precipitation_probability_max[i] + ' %' : ''}`;
      b.textContent = `${deg(j.temperature_2m_min[i])} / ${deg(j.temperature_2m_max[i])}`; li.append(a, b); return li; }));
  } catch (err) { $('now').textContent = '—'; $('det').textContent = err.message; }
}
$('fin').onclick = () => Break.fermer();
lieux($('ville'), go);
