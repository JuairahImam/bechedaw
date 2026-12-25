#!/bin/bash
# Phase 11 payment integration tests (Stripe webhook verification, receipts, refunds, RBAC).
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP=/private/var/folders/d6/r6dcd4bd01jgpfs8wpzppcp80000gn/T/opencode/phase11-payments
pkill -f "port 27031" 2>/dev/null
rm -rf "$TMP/db"
mkdir -p "$TMP/db" "$TMP/log"
mongod --dbpath "$TMP/db" --port 27031 --bind_ip 127.0.0.1 --logpath "$TMP/log/mongod.log" --fork >/dev/null
MONGOPID=$(pgrep -f "port 27031" | head -1)

export MONGODB_URI=mongodb://127.0.0.1:27031
export MONGODB_DB_NAME=bechedaw_payments_test
export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
export BETTER_AUTH_URL=http://localhost:4000
export CLIENT_URL=http://localhost:3000
export TRUSTED_ORIGINS=http://localhost:3000
export BOOTSTRAP_ADMIN_EMAILS=admin11@example.com
export STRIPE_WEBHOOK_SECRET="whsec_test_secret_1234567890"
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

signup '{"name":"Admin Eleven","email":"admin11@example.com","password":"TestPass123!"}' "$TMP/su_admin" >/dev/null
signup '{"name":"Buyer Eleven","email":"buyer11@example.com","password":"TestPass123!"}' "$TMP/su_a" >/dev/null
signup '{"name":"Other Buyer","email":"other11@example.com","password":"TestPass123!"}' "$TMP/su_b" >/dev/null
signup '{"name":"Seller Eleven","email":"seller11@example.com","password":"TestPass123!","intendedRole":"SELLER"}' "$TMP/su_seller" >/dev/null

ADMIN_TOKEN=$(token_for "$TMP/jar_admin" admin11@example.com)
A_TOKEN=$(token_for "$TMP/jar_a" buyer11@example.com)
B_TOKEN=$(token_for "$TMP/jar_b" other11@example.com)
A_ID=$(uid "$TMP/jar_a")
SELLER_TOKEN=$(token_for "$TMP/jar_seller" seller11@example.com)
SELLER_ID=$(uid "$TMP/jar_seller")

APP_ID=$(curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/sellers/applications | jq -r --arg uid "$SELLER_ID" '.data.applications[] | select(.userId==$uid) | .id' | head -1)
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/applications/$APP_ID/approve"
SELLER_TOKEN=$(token_for "$TMP/jar_seller" seller11@example.com)

# Create & approve listing
curl -sS -o "$TMP/l1" -X POST -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' \
  -d "{\"title\":\"Studio Monitor Speakers\",\"description\":\"Pair of studio monitors in great shape\",\"category\":\"$CATEGORY_ID\",\"price\":80000,\"condition\":\"LIKE_NEW\",\"location\":{\"division\":\"Dhaka\",\"district\":\"Dhaka\",\"area\":\"Uttara\"},\"stockQuantity\":2}" \
  http://localhost:4000/api/v1/listings
L1=$(jq -r '.data.listing.id' "$TMP/l1")
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$L1/approve"

# Place order O1
P_O1=$(jq -nc --arg id "$L1" '{items:[{listingId:$id,quantity:1}],deliveryAddress:{recipient:"Buyer Eleven",phone:"01700000000",address:"Uttara Sector 7",division:"Dhaka"}}')
curl -sS -o "$TMP/o1" -X POST -H "Authorization: Bearer $A_TOKEN" -H 'Content-Type: application/json' -d "$P_O1" http://localhost:4000/api/v1/orders
O1=$(jq -r '.data.order.id' "$TMP/o1")
AMOUNT=$(jq -r '.data.order.totalAmount' "$TMP/o1")

# 1. Auth & validation checks
P_BAD_AMT=$(jq -nc --arg oid "$O1" '{orderId:$oid,amount:1}')
P_STRIPE=$(jq -nc --arg oid "$O1" '{orderId:$oid,provider:"STRIPE"}')
check "1a unauth initiate" 401 "$(req "$TMP/u1" -X POST http://localhost:4000/api/v1/payments/initiate)"
check "1b reject client amount" 400 "$(req "$TMP/v1" -X POST -H "Authorization: Bearer $A_TOKEN" -H 'Content-Type: application/json' -d "$P_BAD_AMT" http://localhost:4000/api/v1/payments/initiate)"
check "1c other buyer cannot pay" 403 "$(req "$TMP/v2" -X POST -H "Authorization: Bearer $B_TOKEN" -H 'Content-Type: application/json' -d "$P_STRIPE" http://localhost:4000/api/v1/payments/initiate)"
check "1d unconfigured stripe returns 503" 503 "$(req "$TMP/v3" -X POST -H "Authorization: Bearer $A_TOKEN" -H 'Content-Type: application/json' -d "$P_STRIPE" http://localhost:4000/api/v1/payments/initiate)"

# 2. Seed a PENDING payment directly via Mongoose to test signed Stripe webhook & completion flow
TXN_ID=$(node -e "
import('file://$ROOT/dist/config/database.js').then(async (db) => {
  await db.connectDatabase();
  const { PaymentModel } = await import('file://$ROOT/dist/models/payment.model.js');
  const p = await PaymentModel.create({
    order: '$O1',
    buyer: '$A_ID',
    seller: '$SELLER_ID',
    provider: 'STRIPE',
    transactionId: 'BD-TXN-TEST-001',
    amount: $AMOUNT,
    currency: 'BDT',
    status: 'PENDING',
  });
  console.log(p._id.toString());
  await db.disconnectDatabase();
});
" | tail -1)

# 3. Stripe webhook signature verification
EVENT_JSON=$(jq -nc --arg txn "BD-TXN-TEST-001" --arg oid "$O1" --argjson amt "$AMOUNT" '{type:"checkout.session.completed",data:{object:{id:"cs_test_123",payment_status:"paid",amount_total:$amt,currency:"bdt",metadata:{transactionId:$txn,orderId:$oid}}}}')

check "3a reject invalid webhook signature" 400 "$(req "$TMP/wh_bad" -X POST -H 'Content-Type: application/json' -H 'stripe-signature: t=1700000000,v1=deadbeef' -d "$EVENT_JSON" http://localhost:4000/api/v1/payments/stripe/webhook)"

SIG_HEADER=$(node -e "
const crypto = require('crypto');
const ts = Math.floor(Date.now() / 1000);
const payload = process.argv[1];
const sig = crypto.createHmac('sha256', '$STRIPE_WEBHOOK_SECRET').update(ts + '.' + payload).digest('hex');
console.log('t=' + ts + ',v1=' + sig);
" "$EVENT_JSON")

check "3b accept valid webhook signature" 200 "$(req "$TMP/wh_ok" -X POST -H 'Content-Type: application/json' -H "stripe-signature: $SIG_HEADER" -d "$EVENT_JSON" http://localhost:4000/api/v1/payments/stripe/webhook)"
check "3c payment status PAID" PAID "$(jq -r '.data.payment.status' "$TMP/wh_ok")"

# Check order updated to CONFIRMED & PAID
check "3d order updated" 200 "$(req "$TMP/ord_after" -H "Authorization: Bearer $A_TOKEN" "http://localhost:4000/api/v1/orders/$O1")"
check "3e order status CONFIRMED" CONFIRMED "$(jq -r '.data.order.status' "$TMP/ord_after")"
check "3f order paymentStatus PAID" PAID "$(jq -r '.data.order.paymentStatus' "$TMP/ord_after")"

# Idempotent replay + duplicate payment prevention
check "3g idempotent webhook replay" 200 "$(req "$TMP/wh_rep" -X POST -H 'Content-Type: application/json' -H "stripe-signature: $SIG_HEADER" -d "$EVENT_JSON" http://localhost:4000/api/v1/payments/stripe/webhook)"
check "3h prevent initiating second payment on paid order" 409 "$(req "$TMP/dup_init" -X POST -H "Authorization: Bearer $A_TOKEN" -H 'Content-Type: application/json' -d "$P_STRIPE" http://localhost:4000/api/v1/payments/initiate)"

# 4. Payment history & receipt
check "4a buyer payment history" 200 "$(req "$TMP/my_pay" -H "Authorization: Bearer $A_TOKEN" http://localhost:4000/api/v1/payments/my)"
check "4b buyer payment count (1 failed + 1 paid)" 2 "$(jq -r '.data.items | length' "$TMP/my_pay")"
check "4c seller payment history" 200 "$(req "$TMP/sel_pay" -H "Authorization: Bearer $SELLER_TOKEN" "http://localhost:4000/api/v1/payments/seller?status=PAID")"
check "4d seller paid payment count" 1 "$(jq -r '.data.items | length' "$TMP/sel_pay")"
check "4e receipt for paid txn" 200 "$(req "$TMP/rcpt" -H "Authorization: Bearer $A_TOKEN" "http://localhost:4000/api/v1/payments/$TXN_ID/receipt")"
check "4f receipt number" "RCPT-BD-TXN-TEST-001" "$(jq -r '.data.receipt.receiptNumber' "$TMP/rcpt")"
check "4g other buyer denied receipt" 403 "$(req "$TMP/rcpt_b" -H "Authorization: Bearer $B_TOKEN" "http://localhost:4000/api/v1/payments/$TXN_ID/receipt")"

# 4h-4j. SSLCommerz browser redirect sends tran_id/val_id in the query string
node -e "
import('file://$ROOT/dist/config/database.js').then(async (db) => {
  await db.connectDatabase();
  const { PaymentModel } = await import('file://$ROOT/dist/models/payment.model.js');
  await PaymentModel.create({
    order: '$O1',
    buyer: '$A_ID',
    seller: '$SELLER_ID',
    provider: 'SSLCOMMERZ',
    transactionId: 'BD-TXN-SSL-001',
    amount: $AMOUNT,
    currency: 'BDT',
    status: 'PENDING',
  });
  await db.disconnectDatabase();
});
" >/dev/null
check "4h sslcommerz query-only cancel callback" 200 "$(req "$TMP/ssl_cancel" 'http://localhost:4000/api/v1/payments/sslcommerz/callback?outcome=cancel&tran_id=BD-TXN-SSL-001')"
check "4i sslcommerz query cancel status" CANCELLED "$(jq -r '.data.status' "$TMP/ssl_cancel")"
check "4j sslcommerz missing tran_id rejected" 400 "$(req "$TMP/ssl_bad" 'http://localhost:4000/api/v1/payments/sslcommerz/callback?outcome=cancel')"

# 5. Admin transactions & refund
check "5a admin list transactions" 200 "$(req "$TMP/adm_tx" -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/transactions)"
check "5b buyer denied admin transactions" 403 "$(req "$TMP/buy_tx" -H "Authorization: Bearer $A_TOKEN" http://localhost:4000/api/v1/admin/transactions)"
check "5c admin refund transaction" 200 "$(req "$TMP/adm_ref" -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"note":"Buyer requested refund"}' "http://localhost:4000/api/v1/admin/transactions/$TXN_ID/refund")"
check "5d refunded payment status" REFUNDED "$(jq -r '.data.transaction.status' "$TMP/adm_ref")"

kill "$SERVERPID" 2>/dev/null; wait "$SERVERPID" 2>/dev/null
kill "$MONGOPID" 2>/dev/null
echo "======================================"
echo "PHASE 11 TOTAL: $PASS PASS / $FAIL FAIL"
[ "$FAIL" -eq 0 ]
