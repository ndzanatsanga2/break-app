# Break

Messagerie instantanée installable (PWA) : discussions, groupes, statuts, canaux, appels vidéo, gros fichiers.

**État : étape 2.** Comptes, discussions à deux, groupes et messages en temps réel fonctionnent avec Supabase. La connexion attend l'activation de Google (puis des SMS) dans le projet Supabase. Statuts, canaux, appels et fichiers sont visibles dans la démonstration, à l'adresse `/demo/`, où tout est simulé.

## Lancer en local

```bash
python3 -m http.server 8000 --directory public
```

Puis ouvrir http://localhost:8000.

## Fichiers

- `public/app.js` : l'application
- `public/config.js` : adresse et clé publique Supabase (jamais de clé secrète)
- `public/demo/` : démonstration avec des personnes fictives et des images générées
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
