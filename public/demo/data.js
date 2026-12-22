// Données d'exemple : personnes et conversations fictives.
const APP = 'Break';
const P = { // personnes
  awa: ['Awa Koné', 'img/awa-a.jpg'], clem: ['Clémence Roy', 'img/f2.jpg'], rose: ['Mamie Rose', 'img/f3.jpg'],
  kenji: ['Kenji Mori', 'img/f4.jpg'], nad: ['Nadège Essomba', 'img/f5.jpg'], marc: ['Marc Vidal', 'img/f6.jpg'],
  sam: ['Samira Haddad', 'img/f7.jpg'], yan: ['Yannick Obiang', 'img/f8.jpg'], priya: ['Priya Nair', 'img/f9.jpg'],
  henri: ['Henri Lambert', 'img/f10.jpg'], ines: ['Inès Moreau', 'img/f11.jpg'],
};
const me = { name: 'Moussa Diallo', img: 'img/moi-a.jpg', phone: '+33 6 55 50 01 42' };
// k : text, img, video, voice, file, up (envoi en cours) — s : 1 envoyé, 2 reçu, 3 lu
let chats = [
  { id: 'awa', who: 'awa', on: 1, unread: 0, m: [
    { day: 'Aujourd’hui' },
    { f: 'awa', k: 'text', t: 'Coucou ! On est bien arrivés hier soir', h: '09:12' },
    { f: 'awa', k: 'img', src: 'img/plage.jpg', t: 'La vue depuis la maison', h: '09:13', r: '😍' },
    { k: 'text', t: 'Waouh, c’est magnifique. Vous restez jusqu’à quand ?', h: '09:20', s: 3 },
    { f: 'awa', k: 'text', t: 'Jusqu’à dimanche. Tu peux m’envoyer la vidéo du mariage ? La version complète, pas la compressée', h: '09:21' },
    { f: 'awa', k: 'voice', d: '0:24', h: '09:22' },
    { k: 'up', name: 'Mariage-version-complete.mp4', size: 1.84e9, p: 62, h: '09:31', demo: 1 },
    { k: 'text', t: 'Ça part en qualité d’origine. On s’appelle ce soir ?', h: '09:31', s: 3 },
    { f: 'awa', k: 'text', t: 'Oui ! En vidéo, les enfants veulent te voir', h: '09:32', q: 'On s’appelle ce soir ?' },
  ] },
  { id: 'fam', group: 1, name: 'Famille du dimanche', img: 'img/i-groupe.jpg', mem: ['rose', 'nad', 'yan', 'ines'], unread: 4, m: [
    { day: 'Aujourd’hui' },
    { f: 'rose', k: 'text', t: 'Qui apporte le dessert dimanche ?', h: '08:40' },
    { f: 'yan', k: 'text', t: 'Moi ! Et je ramène les boissons', h: '08:52', r: '👏' },
    { k: 'text', t: 'Je m’occupe du poisson', h: '08:55', s: 3 },
    { f: 'nad', k: 'img', src: 'img/repas.jpg', t: 'Pour rappel, le niveau de la dernière fois', h: '09:02', r: '🔥' },
    { f: 'rose', k: 'text', t: 'Alors tout le monde à table à 13 h, sans retard', h: '09:05' },
  ] },
  { id: 'yan', who: 'yan', on: 1, unread: 2, m: [
    { day: 'Aujourd’hui' },
    { f: 'yan', k: 'img', src: 'img/concert.jpg', t: '', h: '00:48' },
    { f: 'yan', k: 'text', t: 'Tu as raté le concert de l’année', h: '00:49' },
  ] },
  { id: 'proj', group: 1, name: 'Atelier photo', img: 'img/i-fichier.jpg', mem: ['kenji', 'clem', 'priya'], unread: 0, m: [
    { day: 'Hier' },
    { f: 'kenji', k: 'file', name: 'Planning-atelier.pdf', size: 2.4e6, h: '17:20' },
    { f: 'clem', k: 'text', t: 'Reçu, merci Kenji. Je dépose les fichiers bruts ce soir', h: '17:31' },
    { k: 'text', t: 'Parfait, je les récupère demain matin', h: '17:40', s: 2 },
  ] },
  { id: 'sam', who: 'sam', unread: 0, seen: 'Vue à 08:15', m: [
    { day: 'Hier' }, { k: 'text', t: 'Le dossier est validé, bravo à toi', h: '15:02', s: 3 },
    { f: 'sam', k: 'text', t: 'Merci beaucoup, bonne soirée !', h: '15:10' },
  ] },
  { id: 'marc', who: 'marc', unread: 0, seen: 'Vu hier à 21:40', m: [
    { day: 'Hier' }, { f: 'marc', k: 'voice', d: '1:07', h: '12:30' }, { k: 'text', t: 'Bien noté, je te réponds demain', h: '12:44', s: 2 },
  ] },
  { id: 'ines', who: 'ines', unread: 0, seen: 'Vue dimanche', m: [
    { day: 'Dimanche' }, { f: 'ines', k: 'text', t: 'On se retrouve à la gare à 10 h ?', h: '18:20' }, { k: 'text', t: 'Oui, quai 4', h: '18:22', s: 3 },
  ] },
];
let stories = [
  { who: 'awa', h: 'Il y a 40 min', it: [{ img: 'img/plage.jpg', t: 'Premier soir au bord de l’eau' }, { txt: 'Trois jours sans ordinateur. Je recommande.', bg: '#E0315B' }] },
  { who: 'yan', h: 'Il y a 9 h', it: [{ img: 'img/concert.jpg', t: 'Quelle ambiance' }] },
  { who: 'nad', h: 'Il y a 11 h', it: [{ img: 'img/repas.jpg', t: 'Dimanche, on remet ça' }] },
  { who: 'kenji', h: 'Hier', seen: 1, it: [{ txt: 'Atelier photo samedi, il reste deux places', bg: '#17695A' }] },
];
let myStory = [];
let channels = [
  { id: 'cui', name: 'Cuisine de chez nous', img: 'img/repas.jpg', sub: 12840, on: 1, d: 'Une recette simple chaque semaine.', posts: [
    { t: 'Poisson braisé, plantain et sauce tomate : la recette complète est en ligne. Comptez 45 minutes.', img: 'img/repas.jpg', h: 'Aujourd’hui, 11:00', r: 418 }, { t: 'Quelle recette pour la semaine prochaine ? Répondez avec une réaction.', h: 'Lundi, 18:30', r: 203 }] },
  { id: 'con', name: 'Scènes ouvertes', img: 'img/concert.jpg', sub: 5320, on: 1, d: 'Les concerts à ne pas manquer.', posts: [{ t: 'Merci à tous ceux qui étaient là hier soir. Les photos arrivent demain.', img: 'img/concert.jpg', h: 'Aujourd’hui, 01:10', r: 760 }] },
  { id: 'voy', name: 'Carnets de côte', img: 'img/plage.jpg', sub: 31200, d: 'Plages, villages et adresses testées.', posts: [{ t: 'Où voir le coucher de soleil sans la foule ? Notre sélection.', img: 'img/plage.jpg', h: 'Hier, 19:00', r: 1204 }] },
  { id: 'tam', name: 'Les nouveautés', img: 'img/i-canal.jpg', sub: 88400, d: 'Les nouvelles fonctions de l’application.', posts: [{ t: 'Envoyez désormais vos vidéos en qualité d’origine, même au-delà de 1 Go.', img: 'img/i-fichier.jpg', h: 'Mardi, 10:00', r: 2310 }] },
];
let calls = [
  { who: 'awa', v: 1, dir: 'in', h: 'Hier, 20:14', d: '32 min' }, { g: 'fam', v: 1, dir: 'out', h: 'Dimanche, 19:02', d: '51 min' },
  { who: 'marc', dir: 'miss', h: 'Dimanche, 12:28' }, { who: 'sam', dir: 'out', h: 'Vendredi, 16:40', d: '6 min' }, { who: 'rose', v: 1, dir: 'in', h: 'Jeudi, 18:05', d: '1 h 12' },
];
const REPLIES = ['Super, merci !', 'Ça marche pour moi', 'Haha, trop bien', 'Je regarde ça et je te dis'];
