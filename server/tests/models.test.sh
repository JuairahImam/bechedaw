#!/bin/bash
# Phase 04 model test runner: dedicated local mongod + compiled models.
set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP=/private/var/folders/d6/r6dcd4bd01jgpfs8wpzppcp80000gn/T/opencode/phase04-models
pkill -f "port 27020" 2>/dev/null
rm -rf "$TMP/db"
mkdir -p "$TMP/db" "$TMP/log"
mongod --dbpath "$TMP/db" --port 27020 --bind_ip 127.0.0.1 --logpath "$TMP/log/mongod.log" --fork >/dev/null
MONGOPID=$(pgrep -f "port 27020" | head -1)

export MONGODB_URI=mongodb://127.0.0.1:27020
export MONGODB_DB_NAME=bechedaw_models_test
export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
export BETTER_AUTH_URL=http://localhost:4000
export CLIENT_URL=http://localhost:3000
export TRUSTED_ORIGINS=http://localhost:3000
export PORT=4000

cd "$ROOT" || exit 1
node --test tests/models.test.mjs
RESULT=$?
kill -TERM "$MONGOPID" 2>/dev/null
exit "$RESULT"
