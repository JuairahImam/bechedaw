#!/bin/bash
# Phase 09 wishlist API tests against a dedicated local MongoDB.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP=/private/var/folders/d6/r6dcd4bd01jgpfs8wpzppcp80000gn/T/opencode/phase09-wishlist
pkill -f "port 27028" 2>/dev/null
rm -rf "$TMP/db"
mkdir -p "$TMP/db" "$TMP/log"
mongod --dbpath "$TMP/db" --port 27028 --bind_ip 127.0.0.1 --logpath "$TMP/log/mongod.log" --fork >/dev/null
MONGOPID=$(pgrep -f "port 27028" | head -1)

export MONGODB_URI=mongodb://127.0.0.1:27028
export MONGODB_DB_NAME=bechedaw_wishlist_test
export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
export BETTER_AUTH_URL=http://localhost:4000
export CLIENT_URL=http://localhost:3000
export TRUSTED_ORIGINS=http://localhost:3000
export BOOTSTRAP_ADMIN_EMAILS=admin09@example.com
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
get() { curl -sS -o "$1" -w '%{http_code}' "${@:2}"; }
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

signup '{"name":"Admin Nine","email":"admin09@example.com","password":"TestPass123!"}' "$TMP/su_admin" >/dev/null
signup '{"name":"User A","email":"userA09@example.com","password":"TestPass123!"}' "$TMP/su_a" >/dev/null
signup '{"name":"User B","email":"userB09@example.com","password":"TestPass123!"}' "$TMP/su_b" >/dev/null
signup '{"name":"Seller Nine","email":"seller09@example.com","password":"TestPass123!","intendedRole":"SELLER"}' "$TMP/su_seller" >/dev/null
ADMIN_TOKEN=$(token_for "$TMP/jar_admin" admin09@example.com)
A_TOKEN=$(token_for "$TMP/jar_a" userA09@example.com)
B_TOKEN=$(token_for "$TMP/jar_b" userB09@example.com)
B_ID=$(uid "$TMP/jar_b")
SELLER_TOKEN=$(token_for "$TMP/jar_seller" seller09@example.com)
SELLER_ID=$(uid "$TMP/jar_seller")
APP_ID=$(curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/sellers/applications | jq -r --arg uid "$SELLER_ID" '.data.applications[] | select(.userId==$uid) | .id' | head -1)
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/applications/$APP_ID/approve"
SELLER_TOKEN=$(token_for "$TMP/jar_seller" seller09@example.com)

create_listing() {
  curl -sS -o "$2" -X POST -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' \
    -d "{\"title\":\"$1\",\"description\":\"A clean pre-owned item in good condition\",\"category\":\"$CATEGORY_ID\",\"price\":15000,\"condition\":\"GOOD\",\"location\":{\"division\":\"Dhaka\",\"district\":\"Dhaka\",\"area\":\"Banani\"},\"isAvailable\":$3}" \
    http://localhost:4000/api/v1/listings
  jq -r '.data.listing.id // ""' "$2"
}
L1=$(create_listing "Approved Camera Bag" "$TMP/l1" true)
L2=$(create_listing "Approved Desk Lamp" "$TMP/l2" true)
LPENDING=$(create_listing "Pending Wooden Chair" "$TMP/lp" true)
LREJECT=$(create_listing "Rejected Glass Vase" "$TMP/lr" true)
LARCHIVE=$(create_listing "Archived Study Table" "$TMP/la" true)
LUNAVAIL=$(create_listing "Unavailable Bicycle" "$TMP/lu" false)
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$L1/approve"
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$L2/approve"
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reason":"Photos were unclear"}' "http://localhost:4000/api/v1/admin/listings/$LREJECT/reject"
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$LARCHIVE/approve"
curl -sS -o /dev/null -X DELETE -H "Authorization: Bearer $SELLER_TOKEN" "http://localhost:4000/api/v1/listings/$LARCHIVE"

# 0. Database index verification
check "0a unique compound index" UNIQUE_COMPOUND_OK "$(node tests/wishlist-index.mjs | tail -1)"

# 1. Authentication
check "1a unauth GET" 401 "$(get "$TMP/u1" http://localhost:4000/api/v1/wishlist)"
check "1b unauth POST" 401 "$(get "$TMP/u2" -X POST "http://localhost:4000/api/v1/wishlist/$L1")"
check "1c unauth DELETE item" 401 "$(get "$TMP/u3" -X DELETE "http://localhost:4000/api/v1/wishlist/$L1")"
check "1d unauth clear" 401 "$(get "$TMP/u4" -X DELETE http://localhost:4000/api/v1/wishlist)"

# 2. Empty wishlist
check "2a authenticated empty GET" 200 "$(get "$TMP/e1" -H "Authorization: Bearer $A_TOKEN" http://localhost:4000/api/v1/wishlist)"
check "2b empty items" 0 "$(jq -r '.data.items | length' "$TMP/e1")"
check "2c empty unavailableCount" 0 "$(jq -r '.data.unavailableCount' "$TMP/e1")"
check "2d empty pagination" "1 20 0 0 false false" "$(jq -r '[.data.pagination.page, .data.pagination.limit, .data.pagination.total, .data.pagination.totalPages, .data.pagination.hasNextPage, .data.pagination.hasPreviousPage] | join(" ")' "$TMP/e1")"

# 3. Add valid listing + safe projection
CODE=$(get "$TMP/a1" -X POST -H "Authorization: Bearer $A_TOKEN" "http://localhost:4000/api/v1/wishlist/$L1")
check "3a add valid listing" 201 "$CODE"
check "3b item id matches" "$L1" "$(jq -r '.data.item.id' "$TMP/a1")"
check "3c wishlistedAt present" true "$(jq -r '(.data.item.wishlistedAt != null)' "$TMP/a1")"
check "3d safe seller projection" "id name" "$(jq -r '.data.item.seller | keys_unsorted | join(" ")' "$TMP/a1")"
check "3e safe category projection" "id name slug" "$(jq -r '.data.item.category | keys_unsorted | join(" ")' "$TMP/a1")"
check "3f no private listing fields" false "$(jq -r '(.data.item | has("moderatedBy")) or (.data.item | has("moderationNote")) or (.data.item | has("rejectionReason"))' "$TMP/a1")"
check "3g duplicate add" 409 "$(get "$TMP/a2" -X POST -H "Authorization: Bearer $A_TOKEN" "http://localhost:4000/api/v1/wishlist/$L1")"
check "3h duplicate code" ALREADY_WISHLISTED "$(jq -r '.error.code' "$TMP/a2")"

# 4. Invalid / ineligible targets
check "4a invalid listing ID" 400 "$(get "$TMP/i1" -X POST -H "Authorization: Bearer $A_TOKEN" http://localhost:4000/api/v1/wishlist/not-an-id)"
check "4b nonexistent listing ID" 404 "$(get "$TMP/i2" -X POST -H "Authorization: Bearer $A_TOKEN" http://localhost:4000/api/v1/wishlist/000000000000000000000000)"
check "4c nonexistent code" LISTING_NOT_ELIGIBLE "$(jq -r '.error.code' "$TMP/i2")"
check "4d pending listing" 404 "$(get "$TMP/i3" -X POST -H "Authorization: Bearer $A_TOKEN" "http://localhost:4000/api/v1/wishlist/$LPENDING")"
check "4e rejected listing" 404 "$(get "$TMP/i4" -X POST -H "Authorization: Bearer $A_TOKEN" "http://localhost:4000/api/v1/wishlist/$LREJECT")"
check "4f archived listing" 404 "$(get "$TMP/i5" -X POST -H "Authorization: Bearer $A_TOKEN" "http://localhost:4000/api/v1/wishlist/$LARCHIVE")"
check "4g unavailable listing" 404 "$(get "$TMP/i6" -X POST -H "Authorization: Bearer $A_TOKEN" "http://localhost:4000/api/v1/wishlist/$LUNAVAIL")"
check "4h client-supplied userId rejected" 400 "$(get "$TMP/i7" -X POST -H "Authorization: Bearer $A_TOKEN" -H 'Content-Type: application/json' -d '{"userId":"'"$B_ID"'"}' "http://localhost:4000/api/v1/wishlist/$L1")"

# 5. Retrieval and pagination
check "5a add second listing" 201 "$(get "$TMP/a3" -X POST -H "Authorization: Bearer $A_TOKEN" "http://localhost:4000/api/v1/wishlist/$L2")"
check "5b GET returns 2 items" 2 "$(get "$TMP/g1" -H "Authorization: Bearer $A_TOKEN" http://localhost:4000/api/v1/wishlist >/dev/null; jq -r '.data.items | length' "$TMP/g1")"
check "5c page1 limit1" "1 1 2 2 true false" "$(get "$TMP/g2" -H "Authorization: Bearer $A_TOKEN" 'http://localhost:4000/api/v1/wishlist?page=1&limit=1' >/dev/null; jq -r '[.data.pagination.page, .data.pagination.limit, .data.pagination.total, .data.pagination.totalPages, .data.pagination.hasNextPage, .data.pagination.hasPreviousPage] | join(" ")' "$TMP/g2")"
check "5d page2 limit1" "2 1 2 2 false true" "$(get "$TMP/g3" -H "Authorization: Bearer $A_TOKEN" 'http://localhost:4000/api/v1/wishlist?page=2&limit=1' >/dev/null; jq -r '[.data.pagination.page, .data.pagination.limit, .data.pagination.total, .data.pagination.totalPages, .data.pagination.hasNextPage, .data.pagination.hasPreviousPage] | join(" ")' "$TMP/g3")"
ID_P1=$(jq -r '.data.items[0].id' "$TMP/g2")
ID_P2=$(jq -r '.data.items[0].id' "$TMP/g3")
check "5e page1 and page2 disjoint" false "$(test "$ID_P1" = "$ID_P2" && echo true || echo false)"
check "5f invalid page" 400 "$(get "$TMP/g4" -H "Authorization: Bearer $A_TOKEN" 'http://localhost:4000/api/v1/wishlist?page=0')"
check "5g unknown query key" 400 "$(get "$TMP/g5" -H "Authorization: Bearer $A_TOKEN" 'http://localhost:4000/api/v1/wishlist?userId=000000000000000000000000')"

# 6. Ownership isolation (User A vs User B)
curl -sS -o /dev/null -X DELETE -H "Authorization: Bearer $A_TOKEN" http://localhost:4000/api/v1/wishlist
check "6a userB empty wishlist" 0 "$(get "$TMP/b1" -H "Authorization: Bearer $B_TOKEN" http://localhost:4000/api/v1/wishlist >/dev/null; jq -r '.data.items | length' "$TMP/b1")"
check "6b userB adds L1" 201 "$(get "$TMP/b2" -X POST -H "Authorization: Bearer $B_TOKEN" "http://localhost:4000/api/v1/wishlist/$L1")"
check "6b2 userA adds L2" 201 "$(get "$TMP/b2a" -X POST -H "Authorization: Bearer $A_TOKEN" "http://localhost:4000/api/v1/wishlist/$L2")"
check "6c userA cannot remove userB entry" 404 "$(get "$TMP/b3" -X DELETE -H "Authorization: Bearer $A_TOKEN" "http://localhost:4000/api/v1/wishlist/$L1")"
check "6d userB entry intact" 1 "$(get "$TMP/b4" -H "Authorization: Bearer $B_TOKEN" http://localhost:4000/api/v1/wishlist >/dev/null; jq -r '.data.items | length' "$TMP/b4")"
check "6e userA clear affects only own" 1 "$(get "$TMP/b5" -X DELETE -H "Authorization: Bearer $A_TOKEN" http://localhost:4000/api/v1/wishlist >/dev/null; jq -r '.data.deletedCount' "$TMP/b5")"
check "6f userB wishlist still present" 1 "$(get "$TMP/b6" -H "Authorization: Bearer $B_TOKEN" http://localhost:4000/api/v1/wishlist >/dev/null; jq -r '.data.items | length' "$TMP/b6")"

# 7. Remove + clear
check "7a remove valid entry" 200 "$(get "$TMP/r1" -X DELETE -H "Authorization: Bearer $B_TOKEN" "http://localhost:4000/api/v1/wishlist/$L1")"
check "7b removed flag" true "$(jq -r '.data.removed' "$TMP/r1")"
check "7c remove missing entry" 404 "$(get "$TMP/r2" -X DELETE -H "Authorization: Bearer $B_TOKEN" "http://localhost:4000/api/v1/wishlist/$L1")"
check "7d missing entry code" WISHLIST_ENTRY_NOT_FOUND "$(jq -r '.error.code' "$TMP/r2")"
check "7e invalid remove ID" 400 "$(get "$TMP/r3" -X DELETE -H "Authorization: Bearer $B_TOKEN" http://localhost:4000/api/v1/wishlist/bad-id)"
check "7f clear empty wishlist" 200 "$(get "$TMP/r4" -X DELETE -H "Authorization: Bearer $B_TOKEN" http://localhost:4000/api/v1/wishlist)"
check "7g clear empty deletedCount" 0 "$(jq -r '.data.deletedCount' "$TMP/r4")"

# 8. Unavailable listings already in a wishlist
curl -sS -o /dev/null -X POST -H "Authorization: Bearer $A_TOKEN" "http://localhost:4000/api/v1/wishlist/$L1"
curl -sS -o /dev/null -X POST -H "Authorization: Bearer $A_TOKEN" "http://localhost:4000/api/v1/wishlist/$L2"
curl -sS -o /dev/null -X DELETE -H "Authorization: Bearer $SELLER_TOKEN" "http://localhost:4000/api/v1/listings/$L2"
check "8a archived wishlisted item hidden" "1 1" "$(get "$TMP/h1" -H "Authorization: Bearer $A_TOKEN" http://localhost:4000/api/v1/wishlist >/dev/null; jq -r '[(.data.items | length), .data.unavailableCount] | join(" ")' "$TMP/h1")"
check "8b hidden item is still eligible L1" "$L1" "$(jq -r '.data.items[0].id' "$TMP/h1")"
check "8c stale entry can be removed" 200 "$(get "$TMP/h2" -X DELETE -H "Authorization: Bearer $A_TOKEN" "http://localhost:4000/api/v1/wishlist/$L2")"

# 9. Banned user restrictions
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reason":"abuse"}' "http://localhost:4000/api/v1/admin/users/$B_ID/ban"
check "9a banned GET" 403 "$(get "$TMP/bn1" -H "Authorization: Bearer $B_TOKEN" http://localhost:4000/api/v1/wishlist)"
check "9b banned POST" 403 "$(get "$TMP/bn2" -X POST -H "Authorization: Bearer $B_TOKEN" "http://localhost:4000/api/v1/wishlist/$L1")"
check "9c banned DELETE item" 403 "$(get "$TMP/bn3" -X DELETE -H "Authorization: Bearer $B_TOKEN" "http://localhost:4000/api/v1/wishlist/$L1")"
check "9d banned clear" 403 "$(get "$TMP/bn4" -X DELETE -H "Authorization: Bearer $B_TOKEN" http://localhost:4000/api/v1/wishlist)"
check "9e banned error code" USER_BANNED "$(jq -r '.error.code' "$TMP/bn1")"
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/users/$B_ID/unban"
check "9f unbanned access restored" 200 "$(get "$TMP/bn5" -H "Authorization: Bearer $B_TOKEN" http://localhost:4000/api/v1/wishlist)"

# 10. Concurrent duplicate add race (unique index enforcement)
curl -sS -o /dev/null -X DELETE -H "Authorization: Bearer $A_TOKEN" http://localhost:4000/api/v1/wishlist
RACE_PIDS=""
for i in 1 2 3 4 5; do
  (curl -sS -o "$TMP/race$i" -w '%{http_code}' -X POST -H "Authorization: Bearer $A_TOKEN" "http://localhost:4000/api/v1/wishlist/$L1" > "$TMP/race$i.code") &
  RACE_PIDS="$RACE_PIDS $!"
done
for pid in $RACE_PIDS; do wait "$pid"; done
CREATED=0; CONFLICTS=0
for i in 1 2 3 4 5; do
  CODE=$(cat "$TMP/race$i.code")
  if [ "$CODE" = "201" ]; then CREATED=$((CREATED+1));
  elif [ "$CODE" = "409" ] && [ "$(jq -r '.error.code' "$TMP/race$i")" = "ALREADY_WISHLISTED" ]; then CONFLICTS=$((CONFLICTS+1)); fi
done
check "10a exactly one concurrent add succeeds" 1 "$CREATED"
check "10b other concurrent adds conflict" 4 "$CONFLICTS"
check "10c one entry after race" 1 "$(get "$TMP/race_final" -H "Authorization: Bearer $A_TOKEN" http://localhost:4000/api/v1/wishlist >/dev/null; jq -r '.data.items | length' "$TMP/race_final")"

# 11. Regression against existing public APIs
check "11a public listing feed" 200 "$(get "$TMP/reg1" http://localhost:4000/api/v1/listings)"
check "11b public listing search" 200 "$(get "$TMP/reg2" 'http://localhost:4000/api/v1/listings?search=Camera')"
check "11c listing stats" 200 "$(get "$TMP/reg3" http://localhost:4000/api/v1/listings/stats)"
check "11d public categories" 200 "$(get "$TMP/reg4" http://localhost:4000/api/v1/categories)"
check "11e profile" 200 "$(get "$TMP/reg5" -H "Authorization: Bearer $A_TOKEN" http://localhost:4000/api/v1/me/profile)"
check "11f auth me" 200 "$(get "$TMP/reg6" -H "Authorization: Bearer $A_TOKEN" http://localhost:4000/api/v1/auth/me)"

echo "--- SUMMARY: PASS=$PASS FAIL=$FAIL ---"
kill -TERM "$SERVERPID" 2>/dev/null; wait "$SERVERPID" 2>/dev/null; echo "server exit: $?"
echo "--- server log tail ---"; tail -10 "$TMP/server.log"
kill -TERM "$MONGOPID" 2>/dev/null
[ "$FAIL" -eq 0 ]
