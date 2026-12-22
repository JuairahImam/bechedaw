#!/bin/bash
# Phase 12 reviews, seller trust score, testimonials, and moderation tests.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP=/private/var/folders/d6/r6dcd4bd01jgpfs8wpzppcp80000gn/T/opencode/phase12-reviews
pkill -f "port 27032" 2>/dev/null
rm -rf "$TMP/db"
mkdir -p "$TMP/db" "$TMP/log"
mongod --dbpath "$TMP/db" --port 27032 --bind_ip 127.0.0.1 --logpath "$TMP/log/mongod.log" --fork >/dev/null
MONGOPID=$(pgrep -f "port 27032" | head -1)

export MONGODB_URI=mongodb://127.0.0.1:27032
export MONGODB_DB_NAME=bechedaw_reviews_test
export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
export BETTER_AUTH_URL=http://localhost:4000
export CLIENT_URL=http://localhost:3000
export TRUSTED_ORIGINS=http://localhost:3000
export BOOTSTRAP_ADMIN_EMAILS=admin12@example.com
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

signup '{"name":"Admin Twelve","email":"admin12@example.com","password":"TestPass123!"}' "$TMP/su_admin" >/dev/null
signup '{"name":"Buyer A","email":"buyerA12@example.com","password":"TestPass123!"}' "$TMP/su_a" >/dev/null
signup '{"name":"Buyer B","email":"buyerB12@example.com","password":"TestPass123!"}' "$TMP/su_b" >/dev/null
signup '{"name":"Seller Twelve","email":"seller12@example.com","password":"TestPass123!","intendedRole":"SELLER"}' "$TMP/su_seller" >/dev/null

ADMIN_TOKEN=$(token_for "$TMP/jar_admin" admin12@example.com)
A_TOKEN=$(token_for "$TMP/jar_a" buyerA12@example.com)
B_TOKEN=$(token_for "$TMP/jar_b" buyerB12@example.com)
SELLER_TOKEN=$(token_for "$TMP/jar_seller" seller12@example.com)
SELLER_ID=$(uid "$TMP/jar_seller")

APP_ID=$(curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/sellers/applications | jq -r --arg uid "$SELLER_ID" '.data.applications[] | select(.userId==$uid) | .id' | head -1)
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/applications/$APP_ID/approve"
SELLER_TOKEN=$(token_for "$TMP/jar_seller" seller12@example.com)

# Create & approve listing
curl -sS -o "$TMP/l1" -X POST -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' \
  -d "{\"title\":\"Ergonomic Office Chair\",\"description\":\"Mesh back ergonomic chair in great shape\",\"category\":\"$CATEGORY_ID\",\"price\":45000,\"condition\":\"LIKE_NEW\",\"location\":{\"division\":\"Dhaka\",\"district\":\"Dhaka\",\"area\":\"Gulshan\"},\"stockQuantity\":5}" \
  http://localhost:4000/api/v1/listings
L1=$(jq -r '.data.listing.id' "$TMP/l1")
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$L1/approve"

# Buyer A places O1 (delivered), Buyer B places O2 (pending)
P_O1=$(jq -nc --arg id "$L1" '{items:[{listingId:$id,quantity:1}],deliveryAddress:{recipient:"Buyer A",phone:"01700000000",address:"Gulshan 1",division:"Dhaka"}}')
curl -sS -o "$TMP/o1" -X POST -H "Authorization: Bearer $A_TOKEN" -H 'Content-Type: application/json' -d "$P_O1" http://localhost:4000/api/v1/orders
O1=$(jq -r '.data.order.id' "$TMP/o1")

P_O2=$(jq -nc --arg id "$L1" '{items:[{listingId:$id,quantity:1}],deliveryAddress:{recipient:"Buyer B",phone:"01711111111",address:"Banani",division:"Dhaka"}}')
curl -sS -o "$TMP/o2" -X POST -H "Authorization: Bearer $B_TOKEN" -H 'Content-Type: application/json' -d "$P_O2" http://localhost:4000/api/v1/orders
O2=$(jq -r '.data.order.id' "$TMP/o2")

# Deliver O1
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"status":"CONFIRMED"}' "http://localhost:4000/api/v1/admin/orders/$O1/status"
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $SELLER_TOKEN" "http://localhost:4000/api/v1/orders/$O1/ship"
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $A_TOKEN" "http://localhost:4000/api/v1/orders/$O1/deliver"

# 1. Auth & validation
P_REV1=$(jq -nc --arg oid "$O1" '{orderId:$oid,rating:5,comment:"Super comfortable and exactly as described!"}')
P_REV_PEND=$(jq -nc --arg oid "$O2" '{orderId:$oid,rating:5,comment:"Not delivered yet"}')

check "1a unauth create review" 401 "$(req "$TMP/u1" -X POST http://localhost:4000/api/v1/reviews)"
check "1b cannot review undelivered order" 409 "$(req "$TMP/r_pend" -X POST -H "Authorization: Bearer $B_TOKEN" -H 'Content-Type: application/json' -d "$P_REV_PEND" http://localhost:4000/api/v1/reviews)"
check "1c other buyer cannot review A's order" 403 "$(req "$TMP/r_other" -X POST -H "Authorization: Bearer $B_TOKEN" -H 'Content-Type: application/json' -d "$P_REV1" http://localhost:4000/api/v1/reviews)"

# 2. Submit & duplicate guard
check "2a buyer A submits review" 201 "$(req "$TMP/r1" -X POST -H "Authorization: Bearer $A_TOKEN" -H 'Content-Type: application/json' -d "$P_REV1" http://localhost:4000/api/v1/reviews)"
R1=$(jq -r '.data.review.id' "$TMP/r1")
check "2b duplicate review on same order rejected" 409 "$(req "$TMP/r_dup" -X POST -H "Authorization: Bearer $A_TOKEN" -H 'Content-Type: application/json' -d "$P_REV1" http://localhost:4000/api/v1/reviews)"

# 3. Public listing reviews, seller trust score, testimonials
check "3a public listing reviews" 200 "$(req "$TMP/l_rev" "http://localhost:4000/api/v1/reviews/listing/$L1")"
check "3b listing averageRating 5" 5 "$(jq -r '.data.summary.averageRating' "$TMP/l_rev")"
check "3c public seller trust score" 200 "$(req "$TMP/s_rev" "http://localhost:4000/api/v1/reviews/seller/$SELLER_ID")"
check "3d seller positivePercentage 100" 100 "$(jq -r '.data.trustScore.positivePercentage' "$TMP/s_rev")"
check "3e public testimonials" 200 "$(req "$TMP/testi" http://localhost:4000/api/v1/reviews/testimonials)"
check "3f testimonials count 1" 1 "$(jq -r '.data.items | length' "$TMP/testi")"

# 4. My reviews & update
check "4a buyer A my reviews" 200 "$(req "$TMP/my_rev" -H "Authorization: Bearer $A_TOKEN" http://localhost:4000/api/v1/reviews/my)"
check "4b buyer B cannot update A's review" 403 "$(req "$TMP/b_upd" -X PATCH -H "Authorization: Bearer $B_TOKEN" -H 'Content-Type: application/json' -d '{"rating":1}' "http://localhost:4000/api/v1/reviews/$R1")"
check "4c buyer A updates review" 200 "$(req "$TMP/a_upd" -X PATCH -H "Authorization: Bearer $A_TOKEN" -H 'Content-Type: application/json' -d '{"rating":4,"comment":"Still great after a week"}' "http://localhost:4000/api/v1/reviews/$R1")"

# 5. Admin moderation
check "5a admin list reviews" 200 "$(req "$TMP/adm_r" -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/reviews)"
check "5b admin hide review" 200 "$(req "$TMP/adm_hide" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"status":"HIDDEN","note":"Testing hide"}' "http://localhost:4000/api/v1/admin/reviews/$R1/status")"
check "5c hidden review excluded from public" 0 "$(curl -sS "http://localhost:4000/api/v1/reviews/listing/$L1" | jq -r '.data.items | length')"
check "5d admin delete review" 200 "$(req "$TMP/adm_del" -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/reviews/$R1")"

kill "$SERVERPID" 2>/dev/null; wait "$SERVERPID" 2>/dev/null
kill "$MONGOPID" 2>/dev/null
echo "======================================"
echo "PHASE 12 TOTAL: $PASS PASS / $FAIL FAIL"
[ "$FAIL" -eq 0 ]
