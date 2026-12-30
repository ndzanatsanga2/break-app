# Break

Messagerie instantanée installable (PWA) : discussions et groupes chiffrés de bout en bout, statuts, moments, canaux et comptes officiels, boutique, événements autour de soi, appels vidéo, gros fichiers, mini-programmes.

Comptes, discussions à deux, groupes et messages en temps réel fonctionnent avec Supabase, ainsi que l'envoi de photos, vidéos et fichiers jusqu'à 5 Go sur Cloudflare R2 (compartiment privé `break-fichiers`, fonction `supabase/functions/fichiers`, secrets `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` ; plafonds de 20 Go par personne et par jour et 100 Go en tout dans `start_upload`). La connexion se fait avec Google ; les SMS restent à activer. Statuts de 24 heures et canaux publics fonctionnent aussi ; toutes les heures, une tâche de la base (`break-menage`) efface les fichiers expirés ou orphelins. Les appels audio et vidéo passent par LiveKit (fonction `supabase/functions/appels`, secrets `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`). Les photos de profil, de groupe, de canal et d'articles sont dans l'espace public `avatars` de Supabase, celles des moments dans l'espace privé `moments`. Ces deux espaces partagent un plafond de 900 Mo (forfait gratuit) et 200 Mo par personne et par jour, réglés dans `private.storage_state`. Les notifications passent par la fonction `supabase/functions/notifier`, qui crée elle-même ses clés ; sur Android et ordinateur, on peut y répondre directement.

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

Les signalements, les demandes de commerçant et de compte officiel s'examinent dans Profil, Modération, pour les comptes de `private.moderators`.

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

`supabase/migrations` contient tout le schéma, à appliquer dans l'ordre. Les migrations à partir du 31 décembre 2026 portent un autre numéro dans l'historique de Supabase : les aligner avec `supabase migration repair` avant tout `supabase db push`. Les règles d'accès se testent sur un PostgreSQL local :

```bash
supabase/tests/run.sh
```

GitHub lance ces tests, ceux de `tools/` et la vérification de `sw.js` à chaque envoi (`.github/workflows/tests.yml`).

Les fonctions de `supabase/functions` se déploient à part, sans vérification de jeton par la plateforme (`--no-verify-jwt`) : chacune contrôle elle-même l'appelant.

Icônes : Lucide (ISC). Polices : Figtree et Gabarito (OFL, voir `public/fonts`).
