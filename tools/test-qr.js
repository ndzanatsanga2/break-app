// Vérifie le générateur de codes QR de public/app.js (bloc qr:debut … qr:fin) : empreintes relevées sur la bibliothèque qrcode 1.5.4.
const fs = require('fs'), crypto = require('crypto'), s = fs.readFileSync(__dirname + '/../public/app.js', 'utf8');
const QR = new Function(s.slice(s.indexOf('// qr:debut'), s.indexOf('// qr:fin')) + '; return QR;')();
const ok = (b, t) => { if (!b) { console.error('ECHEC : ' + t); process.exit(1); } console.log('ok : ' + t); };
for (const [t, m, h] of [['https://break-app-vert.vercel.app/?u=awa_k', 0, 'dce0a2eefd5ed3b2'], ['Été à Abidjan ✓', 5, 'cd52670455341a58'], ['z'.repeat(200), 3, '0c91bbafda716fdc']]) {
  const M = QR.make(t, m); ok(crypto.createHash('sha256').update(M.flat().map(Number).join('')).digest('hex').slice(0, 16) === h, `code QR de référence, ${t.length} caractères, masque ${m}`);
}
ok(QR.make('https://break-app-vert.vercel.app/?g=' + 'a'.repeat(32)).length <= 37, 'un lien de groupe tient en version 5 au plus');
let trop = false; try { QR.make('x'.repeat(300)); } catch { trop = true; } ok(trop, 'texte trop long refusé');
ok(/^<svg[^>]+viewBox="0 0 37 37"/.test(QR.svg('https://break-app-vert.vercel.app/?u=awa')), 'rendu SVG avec marge');
console.log('Tests du code QR terminés');
