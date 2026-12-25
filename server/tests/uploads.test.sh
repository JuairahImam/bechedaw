#!/bin/bash
# Upload endpoint auth, validation, and unconfigured-provider tests.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP=/private/var/folders/d6/r6dcd4bd01jgpfs8wpzppcp80000gn/T/opencode/uploads-tests
pkill -f "port 27037" 2>/dev/null
rm -rf "$TMP/db"
mkdir -p "$TMP/db" "$TMP/log"
mongod --dbpath "$TMP/db" --port 27037 --bind_ip 127.0.0.1 --logpath "$TMP/log/mongod.log" --fork >/dev/null
MONGOPID=$(pgrep -f "port 27037" | head -1)

export MONGODB_URI=mongodb://127.0.0.1:27037
export MONGODB_DB_NAME=bechedaw_uploads_test
export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
export BETTER_AUTH_URL=http://localhost:4000
export CLIENT_URL=http://localhost:3000
export TRUSTED_ORIGINS=http://localhost:3000
export BOOTSTRAP_ADMIN_EMAILS=admin17@example.com
export UPLOAD_PROVIDER=auto
export CLOUDINARY_CLOUD_NAME=""
export CLOUDINARY_API_KEY=""
export CLOUDINARY_API_SECRET=""
export IMGBB_API_KEY=""
export PORT=4000

cd "$ROOT" || exit 1
node dist/server.js > "$TMP/server.log" 2>&1 &
SERVERPID=$!
for i in $(seq 1 30); do curl -sf http://localhost:4000/api/auth/ok >/dev/null 2>&1 && break; sleep 1; done

PASS=0; FAIL=0
check() {
  if [ "$2" = "$3" ]; then echo "PASS  $1 ($3)"; PASS=$((PASS+1));
  else echo "FAIL  $1 (expected $2, got $3)"; FAIL=$((FAIL+1)); fi
}
req() { curl -sS -o "$1" -w '%{http_code}' "${@:2}"; }
token_for() {
  curl -sS -c "$1" -o /dev/null -X POST http://localhost:4000/api/auth/sign-in/email \
    -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' \
    -d "{\"email\":\"$2\",\"password\":\"TestPass123!\"}"
  curl -sS -b "$1" -o "$TMP/t" http://localhost:4000/api/auth/token
  jq -r '.token // ""' "$TMP/t"
}

node -e "require('fs').writeFileSync('$TMP/tiny.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=','base64'))"
printf 'not a supported upload' > "$TMP/notes.txt"
printf '%%PDF-1.4 minimal' > "$TMP/doc.pdf"

curl -sS -o "$TMP/su" -w '' -X POST http://localhost:4000/api/auth/sign-up/email \
  -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' \
  -d '{"name":"Uploader Seventeen","email":"uploader17@example.com","password":"TestPass123!"}'
TOKEN=$(token_for "$TMP/jar" uploader17@example.com)

# 1. Auth & method validation
check "1a unauth upload rejected" 401 "$(req "$TMP/u1" -X POST -F "file=@$TMP/tiny.png;type=image/png" http://localhost:4000/api/v1/uploads/image)"
check "1b missing file rejected" 400 "$(req "$TMP/u2" -X POST -H "Authorization: Bearer $TOKEN" -F "note=hi" http://localhost:4000/api/v1/uploads/image)"
check "1c missing file error code" FILE_REQUIRED "$(jq -r '.error.code' "$TMP/u2")"
check "1d unexpected field rejected" 400 "$(req "$TMP/u3" -X POST -H "Authorization: Bearer $TOKEN" -F "image=@$TMP/tiny.png;type=image/png" http://localhost:4000/api/v1/uploads/image)"
check "1e unexpected field error code" INVALID_UPLOAD "$(jq -r '.error.code' "$TMP/u3")"

# 2. File type validation
check "2a unsupported image type rejected" 400 "$(req "$TMP/u4" -X POST -H "Authorization: Bearer $TOKEN" -F "file=@$TMP/notes.txt;type=text/plain" http://localhost:4000/api/v1/uploads/image)"
check "2b unsupported type error code" UNSUPPORTED_FILE_TYPE "$(jq -r '.error.code' "$TMP/u4")"
check "2c unsupported document type rejected" 400 "$(req "$TMP/u5" -X POST -H "Authorization: Bearer $TOKEN" -F "file=@$TMP/notes.txt;type=text/plain" http://localhost:4000/api/v1/uploads/document)"

# 3. Valid files with no provider configured
check "3a image upload without provider" 503 "$(req "$TMP/u6" -X POST -H "Authorization: Bearer $TOKEN" -F "file=@$TMP/tiny.png;type=image/png" http://localhost:4000/api/v1/uploads/image)"
check "3b image unconfigured error code" UPLOAD_NOT_CONFIGURED "$(jq -r '.error.code' "$TMP/u6")"
check "3c document upload without provider" 503 "$(req "$TMP/u7" -X POST -H "Authorization: Bearer $TOKEN" -F "file=@$TMP/doc.pdf;type=application/pdf" http://localhost:4000/api/v1/uploads/document)"
check "3d document unconfigured error code" UPLOAD_NOT_CONFIGURED "$(jq -r '.error.code' "$TMP/u7")"

kill "$SERVERPID" 2>/dev/null; wait "$SERVERPID" 2>/dev/null
kill "$MONGOPID" 2>/dev/null
echo "======================================"
echo "UPLOADS TOTAL: $PASS PASS / $FAIL FAIL"
[ "$FAIL" -eq 0 ]
