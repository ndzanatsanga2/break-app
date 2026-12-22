#!/usr/bin/env bash
# Inscrit dans sw.js l'empreinte des fichiers publics, pour que les téléphones prennent la nouvelle version.
set -euo pipefail; cd "$(dirname "$0")/../public"
v=$(find . -type f ! -name sw.js -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum | cut -c1-12)
sed -i "s/^const VERSION = '.*';/const VERSION = '$v';/" sw.js; echo "version $v"
