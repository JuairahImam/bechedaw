#!/bin/bash
# Phase 14 AI shopping assistant & security headers integration tests.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP=/private/var/folders/d6/r6dcd4bd01jgpfs8wpzppcp80000gn/T/opencode/phase14-assistant
pkill -f "port 27034" 2>/dev/null
rm -rf "$TMP/db"
mkdir -p "$TMP/db" "$TMP/log"
mongod --dbpath "$TMP/db" --port 27034 --bind_ip 127.0.0.1 --logpath "$TMP/log/mongod.log" --fork >/dev/null
MONGOPID=$(pgrep -f "port 27034" | head -1)

export MONGODB_URI=mongodb://127.0.0.1:27034
export MONGODB_DB_NAME=bechedaw_assistant_test
export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
export BETTER_AUTH_URL=http://localhost:4000
export CLIENT_URL=http://localhost:3000
export TRUSTED_ORIGINS=http://localhost:3000
export BOOTSTRAP_ADMIN_EMAILS=admin14@example.com
export GEMINI_API_KEY=""
export PORT=4000

cd "$ROOT" || exit 1
node dist/server.js > "$TMP/server.log" 2>&1 &
SERVERPID=$!
for i in $(seq 1 30); do curl -sf http://localhost:4000/api/auth/ok >/dev/null 2>&1 && break; sleep 1; done
node dist/scripts/seed-categories.js --confirm > "$TMP/seed.log" 2>&1
CATEGORY_ID=$(node tests/get-active-category.mjs | tail -1)

PASS=0; FAIL=0
check() {
  if [ "$2" = "$3" ]; then echo "PASS  $1 ($3)"; PASS=$((PASS+1));
  else echo "FAIL  $1 (expected $2, got $3)"; FAIL=$((FAIL+1)); fi
}
req() { curl -sS -o "$1" -w '%{http_code}' "${@:2}"; }
signup() {
  curl -sS -o "$2" -w '%{http_code}' -X POST http://localhost:4000/api/auth/sign-up/email \
    -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' -d "$1"
}
token_for() {
  curl -sS -c "$1" -o /dev/null -X POST http://localhost:4000/api/auth/sign-in/email \
    -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' \
    -d "{\"email\":\"$2\",\"password\":\"${3:-TestPass123!}\"}"
  curl -sS -b "$1" -o "$TMP/t" http://localhost:4000/api/auth/token
  jq -r '.token // ""' "$TMP/t"
}
uid() { curl -sS -b "$1" http://localhost:4000/api/auth/get-session | jq -r '.user.id // ""'; }

signup '{"name":"Admin Fourteen","email":"admin14@example.com","password":"TestPass123!"}' "$TMP/su_admin" >/dev/null
signup '{"name":"Seller Fourteen","email":"seller14@example.com","password":"TestPass123!","intendedRole":"SELLER"}' "$TMP/su_s" >/dev/null

ADMIN_TOKEN=$(token_for "$TMP/jar_admin" admin14@example.com)
SELLER_TOKEN=$(token_for "$TMP/jar_seller" seller14@example.com)
SELLER_ID=$(uid "$TMP/jar_seller")

APP_ID=$(curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/sellers/applications | jq -r --arg uid "$SELLER_ID" '.data.applications[] | select(.userId==$uid) | .id' | head -1)
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/applications/$APP_ID/approve"
SELLER_TOKEN=$(token_for "$TMP/jar_seller" seller14@example.com)

# L1: Used iPhone under 30,000 BDT (2500000 paisa) in Dhaka -> APPROVED
curl -sS -o "$TMP/l1" -X POST -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' \
  -d "{\"title\":\"Used iPhone 12 Mini\",\"description\":\"Clean iPhone 12 Mini 128GB in great working order\",\"category\":\"$CATEGORY_ID\",\"price\":2500000,\"condition\":\"GOOD\",\"location\":{\"division\":\"Dhaka\",\"district\":\"Dhaka\",\"area\":\"Banani\"}}" \
  http://localhost:4000/api/v1/listings
L1=$(jq -r '.data.listing.id' "$TMP/l1")
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$L1/approve"

# L2: Expensive iPhone 60,000 BDT -> APPROVED
curl -sS -o "$TMP/l2" -X POST -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' \
  -d "{\"title\":\"iPhone 15 Pro Max\",\"description\":\"Flagship phone in mint condition\",\"category\":\"$CATEGORY_ID\",\"price\":6000000,\"condition\":\"LIKE_NEW\",\"location\":{\"division\":\"Dhaka\",\"district\":\"Dhaka\",\"area\":\"Gulshan\"}}" \
  http://localhost:4000/api/v1/listings
L2=$(jq -r '.data.listing.id' "$TMP/l2")
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$L2/approve"

# L3: Pending iPhone -> NOT approved (must never be leaked by assistant)
curl -sS -o /dev/null -X POST -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' \
  -d "{\"title\":\"Pending Secret iPhone\",\"description\":\"Not approved yet\",\"category\":\"$CATEGORY_ID\",\"price\":1000000,\"condition\":\"GOOD\",\"location\":{\"division\":\"Dhaka\",\"district\":\"Dhaka\",\"area\":\"Mirpur\"}}" \
  http://localhost:4000/api/v1/listings

# 1. Validation & security headers
check "1a reject empty message" 400 "$(req "$TMP/v1" -X POST -H 'Content-Type: application/json' -d '{"message":""}' http://localhost:4000/api/v1/assistant/chat)"
check "1b reject extra fields" 400 "$(req "$TMP/v2" -X POST -H 'Content-Type: application/json' -d '{"message":"hi","userId":"fake"}' http://localhost:4000/api/v1/assistant/chat)"
HAS_NOSNIFF=$(curl -sSI http://localhost:4000/health | grep -i "x-content-type-options: nosniff" | wc -l | tr -d ' ')
check "1c security header nosniff" 1 "$HAS_NOSNIFF"

# 2. Grounded product discovery
check "2a chat query under 30000 BDT in Dhaka" 200 "$(req "$TMP/c1" -X POST -H 'Content-Type: application/json' -d '{"message":"I need a used iPhone under 30,000 BDT in Dhaka"}' http://localhost:4000/api/v1/assistant/chat)"
check "2b exactMatch true" true "$(jq -r '.data.exactMatch' "$TMP/c1")"
check "2c recommended count 1" 1 "$(jq -r '.data.recommendedListings | length' "$TMP/c1")"
check "2d recommended id matches L1" "$L1" "$(jq -r '.data.recommendedListings[0].id' "$TMP/c1")"
check "2e no moderation fields leaked" null "$(jq -r '.data.recommendedListings[0].moderatedBy // null' "$TMP/c1")"

# 3. Deterministic FAQ fallback (GEMINI_API_KEY is unset)
check "3a seller FAQ answered" 200 "$(req "$TMP/c2" -X POST -H 'Content-Type: application/json' -d '{"message":"How do I become a seller on Bechedaw?"}' http://localhost:4000/api/v1/assistant/chat)"
check "3b seller FAQ mentions admin approval" true "$(jq -r '(.data.reply | test("admin";"i")) and (.data.mode == "catalog_fallback")' "$TMP/c2")"
check "3c seller FAQ has no listing recommendations" 0 "$(jq -r '.data.recommendedListings | length' "$TMP/c2")"
check "3d payment FAQ mentions both gateways" true "$(req "$TMP/c3" -X POST -H 'Content-Type: application/json' -d '{"message":"What payment methods are supported?"}' http://localhost:4000/api/v1/assistant/chat >/dev/null; jq -r '((.data.reply | test("Stripe";"i")) and (.data.reply | test("SSLCommerz";"i")))' "$TMP/c3")"
check "3e delivery FAQ mentions BDT fees" true "$(req "$TMP/c4" -X POST -H 'Content-Type: application/json' -d '{"message":"What is the delivery fee?"}' http://localhost:4000/api/v1/assistant/chat >/dev/null; jq -r '((.data.reply | test("60")) and (.data.reply | test("120")))' "$TMP/c4")"

kill "$SERVERPID" 2>/dev/null; wait "$SERVERPID" 2>/dev/null
kill "$MONGOPID" 2>/dev/null
echo "======================================"
echo "PHASE 14 TOTAL: $PASS PASS / $FAIL FAIL"
[ "$FAIL" -eq 0 ]
