#!/bin/bash
# Phase 13 MongoDB aggregation analytics tests (user, seller, admin + RBAC).
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP=/private/var/folders/d6/r6dcd4bd01jgpfs8wpzppcp80000gn/T/opencode/phase13-analytics
pkill -f "port 27033" 2>/dev/null
rm -rf "$TMP/db"
mkdir -p "$TMP/db" "$TMP/log"
mongod --dbpath "$TMP/db" --port 27033 --bind_ip 127.0.0.1 --logpath "$TMP/log/mongod.log" --fork >/dev/null
MONGOPID=$(pgrep -f "port 27033" | head -1)

export MONGODB_URI=mongodb://127.0.0.1:27033
export MONGODB_DB_NAME=bechedaw_analytics_test
export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
export BETTER_AUTH_URL=http://localhost:4000
export CLIENT_URL=http://localhost:3000
export TRUSTED_ORIGINS=http://localhost:3000
export BOOTSTRAP_ADMIN_EMAILS=admin13@example.com
export STRIPE_WEBHOOK_SECRET="whsec_analytics_test_1234567890"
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

signup '{"name":"Admin Thirteen","email":"admin13@example.com","password":"TestPass123!"}' "$TMP/su_admin" >/dev/null
signup '{"name":"Buyer Thirteen","email":"buyer13@example.com","password":"TestPass123!"}' "$TMP/su_b" >/dev/null
signup '{"name":"Seller Thirteen","email":"seller13@example.com","password":"TestPass123!","intendedRole":"SELLER"}' "$TMP/su_s" >/dev/null
signup '{"name":"Pending Seller","email":"pending13@example.com","password":"TestPass123!","intendedRole":"SELLER"}' "$TMP/su_p" >/dev/null

ADMIN_TOKEN=$(token_for "$TMP/jar_admin" admin13@example.com)
BUYER_TOKEN=$(token_for "$TMP/jar_buyer" buyer13@example.com)
BUYER_ID=$(uid "$TMP/jar_buyer")
SELLER_TOKEN=$(token_for "$TMP/jar_seller" seller13@example.com)
SELLER_ID=$(uid "$TMP/jar_seller")
PENDING_TOKEN=$(token_for "$TMP/jar_pending" pending13@example.com)

APP_ID=$(curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/sellers/applications | jq -r --arg uid "$SELLER_ID" '.data.applications[] | select(.userId==$uid) | .id' | head -1)
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/applications/$APP_ID/approve"
SELLER_TOKEN=$(token_for "$TMP/jar_seller" seller13@example.com)

# Create 2 listings: L1 approved, L2 pending
curl -sS -o "$TMP/l1" -X POST -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' \
  -d "{\"title\":\"Gaming Monitor 144Hz\",\"description\":\"27 inch IPS monitor in mint condition\",\"category\":\"$CATEGORY_ID\",\"price\":120000,\"condition\":\"LIKE_NEW\",\"location\":{\"division\":\"Dhaka\",\"district\":\"Dhaka\",\"area\":\"Banani\"},\"stockQuantity\":2}" \
  http://localhost:4000/api/v1/listings
L1=$(jq -r '.data.listing.id' "$TMP/l1")
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$L1/approve"

curl -sS -o /dev/null -X POST -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' \
  -d "{\"title\":\"Pending Tablet\",\"description\":\"Waiting for admin approval\",\"category\":\"$CATEGORY_ID\",\"price\":50000,\"condition\":\"GOOD\",\"location\":{\"division\":\"Dhaka\",\"district\":\"Dhaka\",\"area\":\"Banani\"}}" \
  http://localhost:4000/api/v1/listings

# Wishlist + Order + Paid Payment
curl -sS -o /dev/null -X POST -H "Authorization: Bearer $BUYER_TOKEN" "http://localhost:4000/api/v1/wishlist/$L1"
P_O1=$(jq -nc --arg id "$L1" '{items:[{listingId:$id,quantity:1}],deliveryAddress:{recipient:"Buyer 13",phone:"01700000000",address:"Banani",division:"Dhaka"}}')
curl -sS -o "$TMP/o1" -X POST -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' -d "$P_O1" http://localhost:4000/api/v1/orders
O1=$(jq -r '.data.order.id' "$TMP/o1")
AMT=$(jq -r '.data.order.totalAmount' "$TMP/o1")

node -e "
import('file://$ROOT/dist/config/database.js').then(async (db) => {
  await db.connectDatabase();
  const { PaymentModel } = await import('file://$ROOT/dist/models/payment.model.js');
  await PaymentModel.create({
    order: '$O1',
    buyer: '$BUYER_ID',
    seller: '$SELLER_ID',
    provider: 'STRIPE',
    transactionId: 'BD-TXN-ANA-001',
    amount: $AMT,
    currency: 'BDT',
    status: 'PENDING',
  });
  await db.disconnectDatabase();
});
" >/dev/null

EVENT_JSON=$(jq -nc --arg txn "BD-TXN-ANA-001" --arg oid "$O1" --argjson amt "$AMT" '{type:"checkout.session.completed",data:{object:{id:"cs_ana_1",payment_status:"paid",amount_total:$amt,currency:"bdt",metadata:{transactionId:$txn,orderId:$oid}}}}')
SIG_HEADER=$(node -e "
const crypto = require('crypto');
const ts = Math.floor(Date.now() / 1000);
const payload = process.argv[1];
const sig = crypto.createHmac('sha256', '$STRIPE_WEBHOOK_SECRET').update(ts + '.' + payload).digest('hex');
console.log('t=' + ts + ',v1=' + sig);
" "$EVENT_JSON")
curl -sS -o /dev/null -X POST -H 'Content-Type: application/json' -H "stripe-signature: $SIG_HEADER" -d "$EVENT_JSON" http://localhost:4000/api/v1/payments/stripe/webhook

# 1. RBAC checks
check "1a unauth user analytics" 401 "$(req "$TMP/u1" http://localhost:4000/api/v1/analytics/user)"
check "1b buyer denied seller analytics" 403 "$(req "$TMP/b_sel" -H "Authorization: Bearer $BUYER_TOKEN" http://localhost:4000/api/v1/analytics/seller)"
check "1c pending seller denied seller analytics" 403 "$(req "$TMP/p_sel" -H "Authorization: Bearer $PENDING_TOKEN" http://localhost:4000/api/v1/analytics/seller)"
check "1d seller denied admin analytics" 403 "$(req "$TMP/s_adm" -H "Authorization: Bearer $SELLER_TOKEN" http://localhost:4000/api/v1/analytics/admin)"

# 2. User analytics
check "2a user analytics 200" 200 "$(req "$TMP/a_user" -H "Authorization: Bearer $BUYER_TOKEN" http://localhost:4000/api/v1/analytics/user)"
check "2b user totalOrders 1" 1 "$(jq -r '.data.totalOrders' "$TMP/a_user")"
check "2c user totalSpent $AMT" "$AMT" "$(jq -r '.data.totalSpent' "$TMP/a_user")"
check "2d user wishlistCount 1" 1 "$(jq -r '.data.wishlistCount' "$TMP/a_user")"

# 3. Seller analytics
check "3a seller analytics 200" 200 "$(req "$TMP/a_seller" -H "Authorization: Bearer $SELLER_TOKEN" http://localhost:4000/api/v1/analytics/seller)"
check "3b seller total listings 2" 2 "$(jq -r '.data.listings.total' "$TMP/a_seller")"
check "3c seller active listings 1" 1 "$(jq -r '.data.listings.active' "$TMP/a_seller")"
check "3d seller pending listings 1" 1 "$(jq -r '.data.listings.pending' "$TMP/a_seller")"
check "3e seller revenue $AMT" "$AMT" "$(jq -r '.data.revenue.totalRevenue' "$TMP/a_seller")"
check "3f seller pendingShipments 1" 1 "$(jq -r '.data.orders.pendingShipments' "$TMP/a_seller")"

# 4. Admin analytics
check "4a admin analytics 200" 200 "$(req "$TMP/a_admin" -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/analytics/admin)"
check "4b admin total users 4" 4 "$(jq -r '.data.users.total' "$TMP/a_admin")"
check "4c admin pending applications 1" 1 "$(jq -r '.data.sellerApplications.pending' "$TMP/a_admin")"
check "4d admin total revenue $AMT" "$AMT" "$(jq -r '.data.revenue.totalRevenue' "$TMP/a_admin")"
check "4e admin popularCategories populated" true "$([ "$(jq -r '.data.listings.popularCategories | length' "$TMP/a_admin")" -ge 1 ] && echo true || echo false)"
check "4f admin alias /api/v1/admin/analytics 200" 200 "$(req "$TMP/a_alias" -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/analytics)"

kill "$SERVERPID" 2>/dev/null; wait "$SERVERPID" 2>/dev/null
kill "$MONGOPID" 2>/dev/null
echo "======================================"
echo "PHASE 13 TOTAL: $PASS PASS / $FAIL FAIL"
[ "$FAIL" -eq 0 ]
