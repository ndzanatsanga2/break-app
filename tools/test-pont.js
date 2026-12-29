// Teste les règles du pont des mini-programmes (bloc « pont:debut … pont:fin » de public/app.js). Lancer : node tools/test-pont.js
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8'), m = /\/\/ pont:debut[^\n]*\n([\s\S]*?)\/\/ pont:fin/.exec(src);
if (!m) { console.log('ECHEC : bloc du pont introuvable'); process.exit(1); }
const { mpCheck, MP_METHODS, MP_UUID, MP_KEY } = new Function(m[1] + '; return { mpCheck, MP_METHODS, MP_UUID, MP_KEY };')();
let bad = 0; const ok = (b, t) => { if (b) console.log('ok : ' + t); else { bad++; console.log('ECHEC : ' + t); } };
const sans = { perms: [] }, avec = { perms: ['profil', 'partager'] }, msg = (method, params, id = 1) => ({ pont: 1, id, method, params });
ok(mpCheck(sans, msg('ui.toast', { text: 'x' }), [], 0) === null, 'méthode libre acceptée');
ok(mpCheck(sans, msg('eval', {}), [], 0) === 'Méthode inconnue', 'méthode inconnue refusée');
ok(mpCheck(sans, msg('__proto__', {}), [], 0) === 'Méthode inconnue', 'nom piégé refusé');
ok(mpCheck(sans, msg('toString', {}), [], 0) === 'Méthode inconnue', 'méthode héritée refusée');
ok(mpCheck(sans, msg('profil.nom'), [], 0) === 'Permission non déclarée par ce programme', 'profil sans permission déclarée');
ok(mpCheck(avec, msg('profil.nom'), [], 0) === null, 'profil avec permission déclarée');
ok(mpCheck(sans, msg('taux.devises'), [], 0) === null, 'taux de change sans permission');
ok(mpCheck(sans, msg('partager.discussion', { text: 'x' }), [], 0) !== null, 'partage sans permission déclarée');
ok(mpCheck(sans, { pont: 1, id: 'x', method: 'ui.toast' }, [], 0) === 'Message ignoré', 'identifiant invalide ignoré');
ok(mpCheck(sans, null, [], 0) === 'Message ignoré' && mpCheck(sans, 'texte', [], 0) === 'Message ignoré', 'message quelconque ignoré');
ok(mpCheck(sans, msg('stockage.ecrire', { key: 'k', value: 'x'.repeat(70000) }), [], 0) === 'Demande trop volumineuse', 'demande trop grosse refusée');
const cyc = {}; cyc.a = cyc; ok(mpCheck(sans, msg('ui.toast', cyc), [], 0) === 'Paramètres illisibles', 'paramètres circulaires refusés');
const h = []; for (let i = 0; i < 20; i++) mpCheck(sans, msg('ui.toast', {}, i + 1), h, 1000);
ok(mpCheck(sans, msg('ui.toast', {}), h, 1000) === 'Trop de demandes, patientez', '21e demande en 10 secondes refusée');
ok(mpCheck(sans, msg('ui.toast', {}), h, 12000) === null, 'à nouveau permis après 10 secondes');
ok(!MP_KEY.test('../x') && !MP_KEY.test('') && MP_KEY.test('liste'), 'clés de stockage contrôlées');
ok(!MP_KEY.test('__proto__') && !MP_KEY.test('__x'), 'clé __proto__ refusée');
ok(!MP_UUID.test('1 or 1=1') && MP_UUID.test('90000000-0000-4000-8000-000000000001'), 'identifiants contrôlés');
ok(Object.values(MP_METHODS).every(v => v === null || ['profil', 'partager'].includes(v)), 'chaque permission est décrite');
console.log(bad ? bad + ' ECHEC(S)' : 'Tests du pont terminés'); process.exit(bad ? 1 : 0);
