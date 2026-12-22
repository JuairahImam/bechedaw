#!/bin/bash
# Phase 10 orders, featured listings, and notifications API tests.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP=/private/var/folders/d6/r6dcd4bd01jgpfs8wpzppcp80000gn/T/opencode/phase10-orders
pkill -f "port 27030" 2>/dev/null
rm -rf "$TMP/db"
mkdir -p "$TMP/db" "$TMP/log"
mongod --dbpath "$TMP/db" --port 27030 --bind_ip 127.0.0.1 --logpath "$TMP/log/mongod.log" --fork >/dev/null
MONGOPID=$(pgrep -f "port 27030" | head -1)

export MONGODB_URI=mongodb://127.0.0.1:27030
export MONGODB_DB_NAME=bechedaw_orders_test
export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
export BETTER_AUTH_URL=http://localhost:4000
export CLIENT_URL=http://localhost:3000
export TRUSTED_ORIGINS=http://localhost:3000
export BOOTSTRAP_ADMIN_EMAILS=admin10@example.com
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

signup '{"name":"Admin Ten","email":"admin10@example.com","password":"TestPass123!"}' "$TMP/su_admin" >/dev/null
signup '{"name":"Buyer A","email":"buyerA10@example.com","password":"TestPass123!"}' "$TMP/su_a" >/dev/null
signup '{"name":"Buyer B","email":"buyerB10@example.com","password":"TestPass123!"}' "$TMP/su_b" >/dev/null
signup '{"name":"Seller Ten","email":"seller10@example.com","password":"TestPass123!","intendedRole":"SELLER"}' "$TMP/su_seller" >/dev/null

ADMIN_TOKEN=$(token_for "$TMP/jar_admin" admin10@example.com)
A_TOKEN=$(token_for "$TMP/jar_a" buyerA10@example.com)
B_TOKEN=$(token_for "$TMP/jar_b" buyerB10@example.com)
SELLER_TOKEN=$(token_for "$TMP/jar_seller" seller10@example.com)
SELLER_ID=$(uid "$TMP/jar_seller")

APP_ID=$(curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/sellers/applications | jq -r --arg uid "$SELLER_ID" '.data.applications[] | select(.userId==$uid) | .id' | head -1)
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/applications/$APP_ID/approve"
SELLER_TOKEN=$(token_for "$TMP/jar_seller" seller10@example.com)

# Create listings (L1 stock 2, L2 stock 1, LPENDING)
curl -sS -o "$TMP/l1" -X POST -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' \
  -d "{\"title\":\"Mechanical Keyboard Pro\",\"description\":\"Tactile switches in great condition\",\"category\":\"$CATEGORY_ID\",\"price\":50000,\"condition\":\"LIKE_NEW\",\"location\":{\"division\":\"Dhaka\",\"district\":\"Dhaka\",\"area\":\"Banani\"},\"stockQuantity\":2}" \
  http://localhost:4000/api/v1/listings
L1=$(jq -r '.data.listing.id' "$TMP/l1")

curl -sS -o "$TMP/l2" -X POST -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' \
  -d "{\"title\":\"Vintage Wooden Chair\",\"description\":\"Solid teak chair in good condition\",\"category\":\"$CATEGORY_ID\",\"price\":30000,\"condition\":\"GOOD\",\"location\":{\"division\":\"Dhaka\",\"district\":\"Dhaka\",\"area\":\"Dhanmondi\"},\"stockQuantity\":1}" \
  http://localhost:4000/api/v1/listings
L2=$(jq -r '.data.listing.id' "$TMP/l2")

curl -sS -o "$TMP/lp" -X POST -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' \
  -d "{\"title\":\"Pending Camera Lens\",\"description\":\"50mm prime lens waiting approval\",\"category\":\"$CATEGORY_ID\",\"price\":20000,\"condition\":\"GOOD\",\"location\":{\"division\":\"Dhaka\",\"district\":\"Dhaka\",\"area\":\"Mirpur\"}}" \
  http://localhost:4000/api/v1/listings
LPENDING=$(jq -r '.data.listing.id' "$TMP/lp")

curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$L1/approve"
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$L2/approve"

place_order() {
  local out="$1" token="$2" payload="$3"
  curl -sS -o "$out" -w '%{http_code}' -X POST \
    -H "Authorization: Bearer $token" \
    -H 'Content-Type: application/json' \
    -d "$payload" \
    http://localhost:4000/api/v1/orders
}

# 1. Unauthenticated guards
check "1a unauth create order" 401 "$(req "$TMP/u1" -X POST http://localhost:4000/api/v1/orders)"
check "1b unauth my orders" 401 "$(req "$TMP/u2" http://localhost:4000/api/v1/orders/my)"
check "1c unauth notifications" 401 "$(req "$TMP/u3" http://localhost:4000/api/v1/notifications)"

# 2. Validation & business rules on order creation
P_TOTAL=$(jq -nc --arg id "$L1" '{items:[{listingId:$id,quantity:1}],deliveryAddress:{recipient:"Buyer A",phone:"01700000000",address:"Banani, Dhaka",division:"Dhaka"},totalAmount:1}')
P_PEND=$(jq -nc --arg id "$LPENDING" '{items:[{listingId:$id,quantity:1}],deliveryAddress:{recipient:"Buyer A",phone:"01700000000",address:"Banani, Dhaka",division:"Dhaka"}}')
P_SELF=$(jq -nc --arg id "$L1" '{items:[{listingId:$id,quantity:1}],deliveryAddress:{recipient:"Seller",phone:"01700000000",address:"Banani, Dhaka",division:"Dhaka"}}')

check "2a reject client totalAmount" 400 "$(place_order "$TMP/v1" "$A_TOKEN" "$P_TOTAL")"
check "2b reject pending listing" 409 "$(place_order "$TMP/v2" "$A_TOKEN" "$P_PEND")"
check "2c reject self purchase" 403 "$(place_order "$TMP/v3" "$SELLER_TOKEN" "$P_SELF")"

# 3. Create valid order (Dhaka fee = 6000)
P_O1=$(jq -nc --arg id "$L1" '{items:[{listingId:$id,quantity:2}],deliveryAddress:{recipient:"Buyer A",phone:"01700000000",address:"House 10, Banani",division:"Dhaka"}}')
check "3a create valid order" 201 "$(place_order "$TMP/o1" "$A_TOKEN" "$P_O1")"
O1=$(jq -r '.data.order.id' "$TMP/o1")
check "3b server subtotal" 100000 "$(jq -r '.data.order.subtotal' "$TMP/o1")"
check "3c server deliveryFee Dhaka" 6000 "$(jq -r '.data.order.deliveryFee' "$TMP/o1")"
check "3d server totalAmount" 106000 "$(jq -r '.data.order.totalAmount' "$TMP/o1")"
check "3e initial status PENDING" PENDING "$(jq -r '.data.order.status' "$TMP/o1")"

# Stock should now be 0 for L1
P_OOS=$(jq -nc --arg id "$L1" '{items:[{listingId:$id,quantity:1}],deliveryAddress:{recipient:"Buyer B",phone:"01711111111",address:"Sylhet Sadar",division:"Sylhet"}}')
check "3f out-of-stock rejected" 409 "$(place_order "$TMP/oos" "$B_TOKEN" "$P_OOS")"

# 4. Ownership & listing views
check "4a buyer A my orders" 200 "$(req "$TMP/my_a" -H "Authorization: Bearer $A_TOKEN" http://localhost:4000/api/v1/orders/my)"
check "4b buyer A count" 1 "$(jq -r '.data.items | length' "$TMP/my_a")"
check "4c buyer B cannot view A's order" 403 "$(req "$TMP/b_get" -H "Authorization: Bearer $B_TOKEN" "http://localhost:4000/api/v1/orders/$O1")"
check "4d seller sees sales" 200 "$(req "$TMP/sales" -H "Authorization: Bearer $SELLER_TOKEN" http://localhost:4000/api/v1/orders/sales)"
check "4e seller sales count" 1 "$(jq -r '.data.items | length' "$TMP/sales")"
check "4f buyer cannot access sales" 403 "$(req "$TMP/b_sales" -H "Authorization: Bearer $A_TOKEN" http://localhost:4000/api/v1/orders/sales)"

# 5. Transitions & stock restoration on cancel
check "5a invalid PENDING->SHIPPED" 409 "$(req "$TMP/inv_tr" -X PATCH -H "Authorization: Bearer $SELLER_TOKEN" "http://localhost:4000/api/v1/orders/$O1/ship")"
check "5b buyer cancels PENDING order" 200 "$(req "$TMP/cancel" -X PATCH -H "Authorization: Bearer $A_TOKEN" -H 'Content-Type: application/json' -d '{"note":"Changed mind"}' "http://localhost:4000/api/v1/orders/$O1/cancel")"
check "5c cancelled status" CANCELLED "$(jq -r '.data.order.status' "$TMP/cancel")"

# Stock restored -> Buyer B can now buy L1 (outside Dhaka fee = 12000)
check "5d stock restored order" 201 "$(place_order "$TMP/o2" "$B_TOKEN" "$P_OOS")"
O2=$(jq -r '.data.order.id' "$TMP/o2")
check "5e outside Dhaka fee" 12000 "$(jq -r '.data.order.deliveryFee' "$TMP/o2")"

# Admin confirms -> Seller ships -> Buyer delivers
check "5f admin confirms O2" 200 "$(req "$TMP/conf" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"status":"CONFIRMED"}' "http://localhost:4000/api/v1/admin/orders/$O2/status")"
check "5g seller ships O2" 200 "$(req "$TMP/ship" -X PATCH -H "Authorization: Bearer $SELLER_TOKEN" "http://localhost:4000/api/v1/orders/$O2/ship")"
check "5h buyer delivers O2" 200 "$(req "$TMP/deliv" -X PATCH -H "Authorization: Bearer $B_TOKEN" "http://localhost:4000/api/v1/orders/$O2/deliver")"
check "5i delivered status" DELIVERED "$(jq -r '.data.order.status' "$TMP/deliv")"

# 6. Featured listings & admin removal
check "6a feature L2" 200 "$(req "$TMP/feat" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"isFeatured":true}' "http://localhost:4000/api/v1/admin/listings/$L2/feature")"
check "6b featured flag true" true "$(jq -r '.data.listing.isFeatured' "$TMP/feat")"
check "6c search featured=true" 200 "$(req "$TMP/sfeat" "http://localhost:4000/api/v1/listings?featured=true")"
check "6d featured count" 1 "$(jq -r '.data.items | length' "$TMP/sfeat")"
check "6e admin remove listing" 200 "$(req "$TMP/rem" -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$L2")"
check "6f removed is ARCHIVED" ARCHIVED "$(jq -r '.data.listing.status' "$TMP/rem")"

# 7. Notifications
check "7a seller notifications" 200 "$(req "$TMP/notif_s" -H "Authorization: Bearer $SELLER_TOKEN" http://localhost:4000/api/v1/notifications)"
UNREAD=$(jq -r '.data.unreadCount' "$TMP/notif_s")
check "7b seller has unread notifications" true "$([ "$UNREAD" -ge 3 ] && echo true || echo false)"
FIRST_NOTIF=$(jq -r '.data.items[0].id' "$TMP/notif_s")
check "7c mark single read" 200 "$(req "$TMP/n_read" -X PATCH -H "Authorization: Bearer $SELLER_TOKEN" "http://localhost:4000/api/v1/notifications/$FIRST_NOTIF/read")"
check "7d mark all read" 200 "$(req "$TMP/n_all" -X PATCH -H "Authorization: Bearer $SELLER_TOKEN" http://localhost:4000/api/v1/notifications/read-all)"

kill "$SERVERPID" 2>/dev/null; wait "$SERVERPID" 2>/dev/null
kill "$MONGOPID" 2>/dev/null
echo "======================================"
echo "PHASE 10 TOTAL: $PASS PASS / $FAIL FAIL"
[ "$FAIL" -eq 0 ]
