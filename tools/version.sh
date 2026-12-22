#!/usr/bin/env bash
# Inscrit dans sw.js l'empreinte des fichiers publics, pour que les téléphones prennent la nouvelle version.
set -euo pipefail; cd "$(dirname "$0")/../public"
v=$(find . -type f ! -name sw.js -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum | cut -c1-12)
python3 - <<'PY'
import hashlib, json, re
shell = '''/ /boot.js /style.css /icons.js /config.js /app.js /vendor/supabase-2.121.0.js /manifest.webmanifest /icons/icon.svg /icons/icon-192.png /icons/badge-96.png
/fonts/figtree-latin-wght-normal.woff2 /fonts/gabarito-latin-wght-normal.woff2 /img/hero.jpg /img/i-appel.jpg /img/i-canal.jpg /img/i-groupe.jpg'''.split()
h = {u: hashlib.sha256(open('.' + (u if u != '/' else '/index.html'), 'rb').read()).hexdigest()[:16] for u in shell}
s = open('sw.js').read(); s, n = re.subn(r'^const FILES = \{.*?\};', lambda m: 'const FILES = ' + json.dumps(h) + ';', s, flags=re.M); assert n == 1
open('sw.js', 'w').write(s)
PY
sed -i "s/^const VERSION = '.*';/const VERSION = '$v';/" sw.js; echo "version $v"
# Garde-fous pour les anciens iPhone (iOS 16)
! grep -l 'light-dark(' style.css || { echo "style.css : light-dark() est interdit"; exit 1; }
! head -c 2 app.js demo/app.js | grep -q '^{' || { echo "app.js : pas de bloc { } autour du programme"; exit 1; }
