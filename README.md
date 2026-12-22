# Break

Messagerie instantanée installable (PWA) : discussions, groupes, statuts, canaux, appels vidéo, gros fichiers.

**État : étapes 1 à 5 faites.** Comptes, discussions à deux, groupes et messages en temps réel fonctionnent avec Supabase, ainsi que l'envoi de photos, vidéos et fichiers jusqu'à 5 Go sur Cloudflare R2 (compartiment privé `break-fichiers`, fonction `supabase/functions/fichiers`, secrets `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` ; plafonds de 20 Go par personne et par jour et 100 Go en tout dans `start_upload`). La connexion se fait avec Google ; les SMS restent à activer. Statuts de 24 heures et canaux publics fonctionnent aussi ; toutes les heures, une tâche de la base (`break-menage`) efface les fichiers expirés ou orphelins. Les appels audio et vidéo passent par LiveKit (fonction `supabase/functions/appels`, secrets `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`). Les photos de profil, de groupe et de canal sont dans l'espace public `avatars` de Supabase. Les notifications passent par la fonction `supabase/functions/notifier`, qui crée elle-même ses clés ; sur Android et ordinateur, on peut y répondre directement.

## Lancer en local

```bash
python3 -m http.server 8000 --directory public
```

Puis ouvrir http://localhost:8000.

## Mettre en ligne

```bash
tools/version.sh
```

À lancer avant chaque envoi sur `main` : les téléphones ouvrent la version gardée en mémoire et ne changent que si cette empreinte change.

## Modération

Les signalements s'examinent dans Profil, Modération, pour les comptes de `private.moderators`.

## Contacts Google

Il faut activer l'API People dans le projet Google Cloud et déclarer l'accès `contacts.readonly` ; Google demande une vérification au-delà de 100 personnes.

## Fichiers

- `public/app.js` : l'application
- `public/config.js` : adresse et clé publique Supabase (jamais de clé secrète)
- `public/themes.css`, `public/themes.js` : écrits par `tools/themes.py`, qui vérifie aussi la lisibilité
- `public/emoji.json` : émojis et mots-clés en français (Emojibase)
- `public/img/` : vraies photos, Freepik (licence gratuite avec mention)
- `public/boot.js` : écran de secours si l'application ne démarre pas
- `public/sw.js`, `public/manifest.webmanifest` : installation et mode hors ligne
- `vercel.json` : déploiement statique du dossier `public`

## Base de données

`supabase/migrations` contient les comptes, discussions, groupes et messages. Les règles d'accès se testent sur un PostgreSQL local :

```bash
supabase/tests/run.sh
```

## Étapes

1. Site en ligne et installable (fait)
2. Comptes, messages en temps réel, groupes (fait) ; connexion Google puis téléphone à activer
3. Photos, vidéos et fichiers de plus de 1 Go, envoi en plusieurs parties avec reprise (Cloudflare R2)
4. Statuts et canaux
5. Appels vocaux et vidéo (LiveKit)

Icônes : Lucide (ISC). Polices : Figtree et Gabarito (OFL, voir `public/fonts`).
