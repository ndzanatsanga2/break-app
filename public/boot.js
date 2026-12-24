// Chargé en premier, en JavaScript ancien : couleurs, animation d'ouverture, et secours si Break ne démarre pas.
(function () {
  var said = 0, t0 = new Date().getTime(), root = document.documentElement, base = 'https://ocqsblbvbaaxxorghhtp.supabase.co/auth/v1/health';
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  var night = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : { matches: false };
  // Applique le thème avant le premier affichage, pour éviter un éclair de couleur.
  window.paint = function () {
    var t = get('theme') || 'majorelle', m = get('mode') || 'auto'; if (!/^[a-z]+$/.test(t)) t = 'majorelle';
    root.setAttribute('data-theme', t); root.setAttribute('data-mode', t === 'minuit' || m === 'sombre' || (m === 'auto' && night.matches) ? 'dark' : 'light');
    var c = document.querySelector('meta[name=theme-color]'), au = getComputedStyle(root).getPropertyValue('--bg').trim(); if (c && au) c.setAttribute('content', au);
  };
  window.paint(); if (night.addEventListener) night.addEventListener('change', window.paint); document.addEventListener('DOMContentLoaded', window.paint);
  // L'animation dure au moins le temps d'être vue, puis la bulle s'ouvre sur l'application.
  window.openApp = function (fast) {
    var o = document.getElementById('splash'); window.breakReady = true; if (!o) return; var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(function () { if (fast || calm) return o.parentNode && o.parentNode.removeChild(o); o.className = 'out'; setTimeout(function () { if (o.parentNode) o.parentNode.removeChild(o); }, 460); }, calm ? 0 : Math.max(0, 1050 - (new Date().getTime() - t0)));
  };
  // Trace technique de la panne dans le journal du serveur, sans aucune donnée personnelle.
  function report(what) { if (said++ > 2) return; try { fetch(base + '?panne=' + encodeURIComponent(String(what).slice(0, 180)), { mode: 'no-cors', keepalive: true })['catch'](function () {}); } catch (e) {} }
  function repair() {
    var go = function () { location.replace('/?r=' + new Date().getTime()); }, jobs = [];
    try { if (navigator.serviceWorker) jobs.push(navigator.serviceWorker.getRegistrations().then(function (l) { return Promise.all(l.map(function (r) { return r.unregister(); })); })); } catch (e) {}
    try { if (window.caches) jobs.push(caches.keys().then(function (l) { return Promise.all(l.map(function (k) { return caches['delete'](k); })); })); } catch (e) {}
    setTimeout(go, 4000); Promise.all(jobs).then(go, go);
  }
  function help(why) {
    if (window.breakReady) return; report(why); var o = document.getElementById('splash'); if (!o || document.getElementById('fix')) return;
    var p = document.createElement('p'), b = document.createElement('button'); p.textContent = 'Break met du temps à s’ouvrir.'; b.id = 'fix'; b.type = 'button'; b.textContent = 'Réparer et rouvrir'; b.onclick = function () { b.disabled = true; b.textContent = 'Un instant…'; repair(); }; o.appendChild(p); o.appendChild(b);
  }
  window.addEventListener('error', function (e) { if (e.message) { report(e.message + ' @' + String(e.filename).split('/').pop() + ':' + e.lineno); if (!window.breakReady) setTimeout(function () { help('erreur'); }, 800); } else if (e.target && e.target.src && e.target.tagName === 'SCRIPT') setTimeout(function () { help('script absent'); }, 800); }, true);
  setTimeout(function () { help('lent'); }, 12000);
})();
