#!/usr/bin/env bash
# Teste les règles d'accès sur un PostgreSQL local temporaire (binaire dans PGBIN).
set -euo pipefail
cd "$(dirname "$0")"; BIN=${PGBIN:-/usr/lib/postgresql/16/bin}; D=$(mktemp -d); chmod 777 "$D"
as() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }
trap 'as "$BIN/pg_ctl" -D "$D/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$D"' EXIT
as "$BIN/initdb" -D "$D/db" -U postgres -A trust --locale=C.UTF-8 -E UTF8 >/dev/null
as "$BIN/pg_ctl" -D "$D/db" -o "-k $D -c listen_addresses=''" -l "$D/log" -w start >/dev/null
P=(psql -h "$D" -U postgres -qAt -v ON_ERROR_STOP=1)
"${P[@]}" -f stub.sql
for f in ../migrations/*.sql; do "${P[@]}" -1 -f "$f"; done
"${P[@]}" -f acces.sql 2>&1 | grep -E 'ok :|ECHEC|ERROR|FATAL'
echo "Tests terminés"
