// Kit des mini-programmes Break. Le programme tourne dans une fenêtre isolée, sans réseau : ce pont de messages est sa seule porte vers Break.
(() => {
  const wait = new Map(); let n = 0;
  addEventListener('message', e => {
    const d = e.data; if (e.source !== parent || !d || d.pont !== 1 || !wait.has(d.id)) return;
    const [ok, no] = wait.get(d.id); wait.delete(d.id); d.ok ? ok(d.result) : no(new Error(d.error || 'Refusé'));
  });
  const call = (method, params) => new Promise((ok, no) => {
    const id = ++n; wait.set(id, [ok, no]); parent.postMessage({ pont: 1, id, method, params: params ?? null }, '*');
    setTimeout(() => { if (wait.delete(id)) no(new Error('Pas de réponse de Break')); }, 120000);
  });
  window.Break = {
    toast: text => call('ui.toast', { text }), fermer: () => call('ui.close'),
    lire: key => call('stockage.lire', { key }), ecrire: (key, value) => call('stockage.ecrire', { key, value }),
    nom: () => call('profil.nom'), partager: text => call('partager.discussion', { text }),
    boutique: id => call('ouvrir.boutique', { id }), canal: id => call('ouvrir.canal', { id }),
    taux: () => call('taux.devises'),
    position: () => call('lieu.position'), meteo: (lat, lon) => call('meteo.prevision', { lat, lon }),
  };
})();
