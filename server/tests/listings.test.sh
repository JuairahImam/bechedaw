#!/bin/bash
# Phase 05 listing/moderation API tests against a dedicated local MongoDB.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP=/private/var/folders/d6/r6dcd4bd01jgpfs8wpzppcp80000gn/T/opencode/phase05-listings
pkill -f "port 27022" 2>/dev/null
rm -rf "$TMP/db"
mkdir -p "$TMP/db" "$TMP/log"
mongod --dbpath "$TMP/db" --port 27022 --bind_ip 127.0.0.1 --logpath "$TMP/log/mongod.log" --fork >/dev/null
MONGOPID=$(pgrep -f "port 27022" | head -1)

export MONGODB_URI=mongodb://127.0.0.1:27022
export MONGODB_DB_NAME=bechedaw_listings_test
export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
export BETTER_AUTH_URL=http://localhost:4000
export CLIENT_URL=http://localhost:3000
export TRUSTED_ORIGINS=http://localhost:3000
export BOOTSTRAP_ADMIN_EMAILS=admin05@example.com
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
call() { curl -sS -o "$1" -w '%{http_code}' "${@:2}"; }
signup() { curl -sS -o /dev/null -X POST http://localhost:4000/api/auth/sign-up/email -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' -d "{\"name\":\"$2\",\"email\":\"$1\",\"password\":\"TestPass123!\"}"; }
token_for() { curl -sS -c "$2" -o /dev/null -X POST http://localhost:4000/api/auth/sign-in/email -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' -d "{\"email\":\"$1\",\"password\":\"TestPass123!\"}"; curl -sS -b "$2" -o "$TMP/t" http://localhost:4000/api/auth/token; jq -r '.token // ""' "$TMP/t"; }
apply_seller() { curl -sS -o /dev/null -X POST http://localhost:4000/api/v1/seller/apply -H "Authorization: Bearer $1" -H 'Content-Type: application/json' -d '{}'; }
user_id() { curl -sS -b "$1" http://localhost:4000/api/auth/get-session | jq -r '.user.id // ""'; }
app_id() { curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/sellers/applications | jq -r --arg uid "$1" '.data.applications[] | select(.userId==$uid) | .id' | head -1; }
approve_app() { curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/applications/$1/approve"; }
reject_app() { curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"note":"not now"}' "http://localhost:4000/api/v1/admin/sellers/applications/$1/reject"; }

signup admin05@example.com Admin
ADMIN_TOKEN=$(token_for admin05@example.com "$TMP/jar_admin"); ADMIN_ID=$(user_id "$TMP/jar_admin")

signup seller05@example.com Seller
SELLER_TOKEN=$(token_for seller05@example.com "$TMP/jar_seller"); SELLER_ID=$(user_id "$TMP/jar_seller")
apply_seller "$SELLER_TOKEN"; approve_app "$(app_id "$SELLER_ID")"
SELLER_TOKEN=$(token_for seller05@example.com "$TMP/jar_seller")

signup seller2_05@example.com SellerTwo
SELLER2_TOKEN=$(token_for seller2_05@example.com "$TMP/jar_seller2"); SELLER2_ID=$(user_id "$TMP/jar_seller2")
apply_seller "$SELLER2_TOKEN"; approve_app "$(app_id "$SELLER2_ID")"
SELLER2_TOKEN=$(token_for seller2_05@example.com "$TMP/jar_seller2")

signup buyer05@example.com Buyer
BUYER_TOKEN=$(token_for buyer05@example.com "$TMP/jar_buyer"); BUYER_ID=$(user_id "$TMP/jar_buyer")

signup pending05@example.com Pending
PENDING_TOKEN=$(token_for pending05@example.com "$TMP/jar_pending"); apply_seller "$PENDING_TOKEN"

signup rejected05@example.com Rejected
REJECTED_TOKEN=$(token_for rejected05@example.com "$TMP/jar_rejected"); REJECTED_ID=$(user_id "$TMP/jar_rejected")
apply_seller "$REJECTED_TOKEN"; reject_app "$(app_id "$REJECTED_ID")"
REJECTED_TOKEN=$(token_for rejected05@example.com "$TMP/jar_rejected")

signup suspended05@example.com Suspended
SUSPENDED_TOKEN=$(token_for suspended05@example.com "$TMP/jar_suspended"); SUSPENDED_ID=$(user_id "$TMP/jar_suspended")
apply_seller "$SUSPENDED_TOKEN"; SUSP_APP=$(app_id "$SUSPENDED_ID"); approve_app "$SUSP_APP"
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"note":"policy"}' "http://localhost:4000/api/v1/admin/sellers/$SUSP_APP/suspend"
SUSPENDED_TOKEN=$(token_for suspended05@example.com "$TMP/jar_suspended")

BODY="{\"title\":\"Pre-owned bicycle\",\"description\":\"A well maintained bicycle in good condition.\",\"category\":\"$CATEGORY_ID\",\"price\":150000,\"originalPrice\":200000,\"condition\":\"GOOD\",\"images\":[{\"url\":\"https://example.com/a.jpg\",\"sortOrder\":0}],\"location\":{\"division\":\"Dhaka\",\"district\":\"Dhaka\",\"area\":\"Banani\"}}"

check "1 unauthenticated create" 401 "$(call "$TMP/t1" -X POST http://localhost:4000/api/v1/listings -H 'Content-Type: application/json' -d "$BODY")"
check "2 buyer create" 403 "$(call "$TMP/t2" -X POST http://localhost:4000/api/v1/listings -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' -d "$BODY")"
check "3 pending seller create" 403 "$(call "$TMP/t3" -X POST http://localhost:4000/api/v1/listings -H "Authorization: Bearer $PENDING_TOKEN" -H 'Content-Type: application/json' -d "$BODY")"
check "4a rejected seller create" 403 "$(call "$TMP/t4a" -X POST http://localhost:4000/api/v1/listings -H "Authorization: Bearer $REJECTED_TOKEN" -H 'Content-Type: application/json' -d "$BODY")"
check "4b suspended seller create" 403 "$(call "$TMP/t4b" -X POST http://localhost:4000/api/v1/listings -H "Authorization: Bearer $SUSPENDED_TOKEN" -H 'Content-Type: application/json' -d "$BODY")"
check "5 approved seller create" 201 "$(call "$TMP/created" -X POST http://localhost:4000/api/v1/listings -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' -d "$BODY")"
LISTING_ID=$(jq -r '.data.listing.id' "$TMP/created")
check "6 new listing is PENDING" PENDING "$(jq -r '.data.listing.status' "$TMP/created")"
check "7 mass assignment rejected" 400 "$(call "$TMP/t7" -X POST http://localhost:4000/api/v1/listings -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' -d "{\"title\":\"Another bicycle\",\"description\":\"Another nice bicycle for sale.\",\"category\":\"$CATEGORY_ID\",\"price\":100,\"condition\":\"GOOD\",\"location\":{\"division\":\"Dhaka\",\"district\":\"Dhaka\",\"area\":\"Banani\"},\"status\":\"APPROVED\",\"seller\":\"$BUYER_ID\",\"viewCount\":99}")"
check "8 invalid category id" 400 "$(call "$TMP/t8" -X POST http://localhost:4000/api/v1/listings -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' -d "${BODY/$CATEGORY_ID/not-an-id}")"
check "9 nonexistent category" 400 "$(call "$TMP/t9" -X POST http://localhost:4000/api/v1/listings -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' -d "${BODY/$CATEGORY_ID/000000000000000000000000}")"
check "10a invalid price" 400 "$(call "$TMP/t10a" -X POST http://localhost:4000/api/v1/listings -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' -d "${BODY/150000/0}")"
check "10b invalid originalPrice" 400 "$(call "$TMP/t10b" -X POST http://localhost:4000/api/v1/listings -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' -d "${BODY/200000/10}")"

check "11a other seller cannot read" 404 "$(call "$TMP/t11a" -H "Authorization: Bearer $SELLER2_TOKEN" "http://localhost:4000/api/v1/listings/my/$LISTING_ID")"
check "11b other seller cannot update" 404 "$(call "$TMP/t11b" -X PATCH -H "Authorization: Bearer $SELLER2_TOKEN" -H 'Content-Type: application/json' -d '{"title":"Stolen title"}' "http://localhost:4000/api/v1/listings/$LISTING_ID")"
check "11c other seller cannot archive" 404 "$(call "$TMP/t11c" -X DELETE -H "Authorization: Bearer $SELLER2_TOKEN" "http://localhost:4000/api/v1/listings/$LISTING_ID")"

check "15 admin approves listing" 200 "$(call "$TMP/approved" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$LISTING_ID/approve")"
check "12 approved content update -> PENDING" PENDING "$(curl -sS -X PATCH -o "$TMP/updated" -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' -d '{"title":"Updated bicycle title"}' "http://localhost:4000/api/v1/listings/$LISTING_ID"; jq -r '.data.listing.status' "$TMP/updated")"
check "12b moderation metadata cleared" false "$(jq -r '.data.listing | has("moderatedAt")' "$TMP/updated")"
check "18 public feed excludes pending" false "$(curl -sS http://localhost:4000/api/v1/listings | jq --arg id "$LISTING_ID" '[.data.items[] | select(.id==$id)] | length > 0')"
check "19 public detail unpublished" 404 "$(call "$TMP/t19" "http://localhost:4000/api/v1/listings/$LISTING_ID")"

check "15b admin re-approves listing" 200 "$(call "$TMP/approved2" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$LISTING_ID/approve")"
check "20 public detail approved" 200 "$(call "$TMP/publicdetail" "http://localhost:4000/api/v1/listings/$LISTING_ID")"
check "20b no private fields in public detail" false "$(jq -r '(.data.listing | has("moderationNote")) or (.data.listing | has("rejectionReason")) or (.data.listing.seller | type=="object" and (.seller|has("email")))' "$TMP/publicdetail" 2>/dev/null || echo false)"
check "18b public feed includes approved" true "$(curl -sS http://localhost:4000/api/v1/listings | jq --arg id "$LISTING_ID" '[.data.items[] | select(.id==$id)] | length > 0')"

check "14 non-admin moderation denied" 403 "$(call "$TMP/t14" -H "Authorization: Bearer $SELLER_TOKEN" http://localhost:4000/api/v1/admin/listings)"
check "16 admin rejects with reason" 200 "$(call "$TMP/rejectedlisting" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reason":"Photos were unclear"}' "http://localhost:4000/api/v1/admin/listings/$LISTING_ID/reject")"
check "16b rejection reason stored" "Photos were unclear" "$(jq -r '.data.listing.rejectionReason' "$TMP/rejectedlisting")"
check "17 rejected listing can be re-approved" 200 "$(call "$TMP/t17" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$LISTING_ID/approve")"

check "13a create listing for archive" 201 "$(call "$TMP/created2" -X POST http://localhost:4000/api/v1/listings -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' -d "$BODY")"
L2=$(jq -r '.data.listing.id' "$TMP/created2")
check "13b archive is soft" 200 "$(call "$TMP/archived" -X DELETE -H "Authorization: Bearer $SELLER_TOKEN" "http://localhost:4000/api/v1/listings/$L2")"
check "13c archived status" ARCHIVED "$(jq -r '.data.listing.status' "$TMP/archived")"
check "13d archived not public" 404 "$(call "$TMP/t13d" "http://localhost:4000/api/v1/listings/$L2")"
check "17b approve archived rejected" 409 "$(call "$TMP/t17b" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$L2/approve")"
check "17c reject archived rejected" 409 "$(call "$TMP/t17c" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reason":"too bad"}' "http://localhost:4000/api/v1/admin/listings/$L2/reject")"

check "seller own listings" 200 "$(call "$TMP/mine" -H "Authorization: Bearer $SELLER_TOKEN" http://localhost:4000/api/v1/listings/my)"
check "admin moderation queue" 200 "$(call "$TMP/queue" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/listings?status=REJECTED&page=1&limit=5')"
check "invalid pagination" 400 "$(call "$TMP/tpage" 'http://localhost:4000/api/v1/listings?page=0')"

echo "--- SUMMARY: PASS=$PASS FAIL=$FAIL ---"
kill -TERM "$SERVERPID" 2>/dev/null; wait "$SERVERPID" 2>/dev/null; echo "server exit: $?"
echo "--- server log tail ---"; tail -20 "$TMP/server.log"
kill -TERM "$MONGOPID" 2>/dev/null
[ "$FAIL" -eq 0 ]
