# Break

Messagerie instantanée installable (PWA) : discussions, groupes, statuts, canaux, appels vidéo, gros fichiers.

**État : démonstration.** L'interface est complète, mais comptes, messages, envois et appels sont simulés dans le navigateur. Rien n'est envoyé ni enregistré.

## Lancer en local

```bash
python3 -m http.server 8000 --directory public
```

Puis ouvrir http://localhost:8000.

## Fichiers

- `public/app.js` : écrans et interactions
- `public/data.js` : données d'exemple (personnes fictives, images générées)
- `public/sw.js`, `public/manifest.webmanifest` : installation et mode hors ligne
- `vercel.json` : déploiement statique du dossier `public`

## Base de données

`supabase/migrations` contient les comptes, discussions, groupes et messages (étape 2, pas encore branchés à l'interface). Les règles d'accès se testent sur un PostgreSQL local :

```bash
supabase/tests/run.sh
```

## Étapes

1. Site en ligne et installable (fait)
2. Comptes Google et téléphone, messages en temps réel, groupes (Supabase)
3. Photos, vidéos et fichiers de plus de 1 Go, envoi en plusieurs parties avec reprise (Cloudflare R2)
4. Statuts et canaux
5. Appels vocaux et vidéo (LiveKit)

Icônes : Lucide (ISC). Polices : Figtree et Gabarito (OFL, voir `public/fonts`).
