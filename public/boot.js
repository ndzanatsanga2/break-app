// Chargé en premier, volontairement en JavaScript ancien : si Break ne démarre pas, on le dit et on propose de réparer.
(function () {
  var said = 0, base = 'https://ocqsblbvbaaxxorghhtp.supabase.co/auth/v1/health';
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
