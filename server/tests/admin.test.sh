#!/bin/bash
# Admin seller management, pagination, listing/transaction filters, and analytics accuracy tests.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP=/private/var/folders/d6/r6dcd4bd01jgpfs8wpzppcp80000gn/T/opencode/admin-tests
pkill -f "port 27036" 2>/dev/null
rm -rf "$TMP/db"
mkdir -p "$TMP/db" "$TMP/log"
mongod --dbpath "$TMP/db" --port 27036 --bind_ip 127.0.0.1 --logpath "$TMP/log/mongod.log" --fork >/dev/null
MONGOPID=$(pgrep -f "port 27036" | head -1)

export MONGODB_URI=mongodb://127.0.0.1:27036
export MONGODB_DB_NAME=bechedaw_admin_test
export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
export BETTER_AUTH_URL=http://localhost:4000
export CLIENT_URL=http://localhost:3000
export TRUSTED_ORIGINS=http://localhost:3000
export BOOTSTRAP_ADMIN_EMAILS=admin16@example.com
export STRIPE_WEBHOOK_SECRET="whsec_admin_test_1234567890"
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

# 1. Registration role semantics
signup '{"name":"Admin Sixteen","email":"admin16@example.com","password":"TestPass123!"}' "$TMP/su_admin" >/dev/null
signup '{"name":"Seller Alpha","email":"sellera16@example.com","password":"TestPass123!","intendedRole":"SELLER"}' "$TMP/su_sa" >/dev/null
signup '{"name":"Seller Beta","email":"sellerb16@example.com","password":"TestPass123!","intendedRole":"SELLER"}' "$TMP/su_sb" >/dev/null
signup '{"name":"Buyer Sixteen","email":"buyer16@example.com","password":"TestPass123!","intendedRole":"BUYER"}' "$TMP/su_buyer" >/dev/null

check "1a seller signup role SELLER" SELLER "$(jq -r '.user.role' "$TMP/su_sa")"
check "1b seller signup sellerStatus PENDING" PENDING "$(jq -r '.user.sellerStatus' "$TMP/su_sa")"
check "1c buyer signup role USER" USER "$(jq -r '.user.role' "$TMP/su_buyer")"

ADMIN_TOKEN=$(token_for "$TMP/jar_admin" admin16@example.com)
SELLER_TOKEN=$(token_for "$TMP/jar_sa" sellera16@example.com)
SELLER2_TOKEN=$(token_for "$TMP/jar_sb" sellerb16@example.com)
BUYER_TOKEN=$(token_for "$TMP/jar_buyer" buyer16@example.com)
SELLER_ID=$(uid "$TMP/jar_sa")
SELLER2_ID=$(uid "$TMP/jar_sb")
BUYER_ID=$(uid "$TMP/jar_buyer")

# 2. Application list search + pagination
check "2a applications search" 200 "$(req "$TMP/apps_search" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/sellers/applications?search=sellera16@example.com')"
check "2b applications search total 1" 1 "$(jq -r '.data.pagination.total' "$TMP/apps_search")"
check "2c applications pending filter" 200 "$(req "$TMP/apps_pending" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/sellers/applications?status=pending')"
check "2d pending applications total 2" 2 "$(jq -r '.data.pagination.total' "$TMP/apps_pending")"
APP_ID=$(jq -r '.data.applications[0].id' "$TMP/apps_search")
check "2e approve application" 200 "$(req "$TMP/app_approve" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/applications/$APP_ID/approve")"

# 3. Admin seller list with search/status/pagination
check "3a admin sellers list" 200 "$(req "$TMP/sellers" -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/sellers)"
check "3b sellers list total 2 (excludes buyer/admin)" 2 "$(jq -r '.data.pagination.total' "$TMP/sellers")"
req "$TMP/sellers_p1" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/sellers?page=1&limit=1' >/dev/null
check "3c sellers pagination shape" "1 2 true" "$(jq -r '[(.data.sellers | length), .data.pagination.total, .data.pagination.hasNextPage] | join(" ")' "$TMP/sellers_p1")"
req "$TMP/sellers_search" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/sellers?search=sellera16@example.com' >/dev/null
check "3d sellers search match" "1 APPROVED" "$(jq -r '[.data.pagination.total, .data.sellers[0].sellerStatus] | join(" ")' "$TMP/sellers_search")"
req "$TMP/sellers_pending" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/sellers?status=PENDING' >/dev/null
check "3e sellers status filter" "$SELLER2_ID" "$(jq -r '.data.sellers[0].id' "$TMP/sellers_pending")"

# 4. Suspend / restore use seller userId (application id fallback remains supported)
check "4a suspend by userId" 200 "$(req "$TMP/susp" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"note":"policy review"}' "http://localhost:4000/api/v1/admin/sellers/$SELLER_ID/suspend")"
check "4b suspended application status" SUSPENDED "$(jq -r '.data.application.status' "$TMP/susp")"
check "4c seller blocked while suspended" 403 "$(req "$TMP/sell_status_s" -H "Authorization: Bearer $SELLER_TOKEN" http://localhost:4000/api/v1/seller/status)"
check "4d restore by userId" 200 "$(req "$TMP/rest" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/$SELLER_ID/restore")"
check "4e restored application status" APPROVED "$(jq -r '.data.application.status' "$TMP/rest")"
check "4f seller allowed after restore" 200 "$(req "$TMP/sell_status_r" -H "Authorization: Bearer $SELLER_TOKEN" http://localhost:4000/api/v1/seller/status)"

# 5. Admin users search/filter/pagination
check "5a admin users paginated" 200 "$(req "$TMP/users_p" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/users?page=1&limit=2')"
check "5b users pagination shape" "2 4 2" "$(jq -r '[(.data.users | length), .data.pagination.total, .data.pagination.totalPages] | join(" ")' "$TMP/users_p")"
req "$TMP/users_s" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/users?search=buyer16@example.com' >/dev/null
check "5c users search total 1" 1 "$(jq -r '.data.pagination.total' "$TMP/users_s")"
req "$TMP/users_role" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/users?role=seller' >/dev/null
check "5d users role filter total 2" 2 "$(jq -r '.data.pagination.total' "$TMP/users_role")"
req "$TMP/users_status" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/users?sellerStatus=PENDING' >/dev/null
check "5e users sellerStatus filter" "$SELLER2_ID" "$(jq -r '.data.users[0].id' "$TMP/users_status")"

# 6. Listings + admin moderation filters
mk_listing() {
  local out="$1" title="$2" price="$3" condition="$4"
  jq -nc --arg title "$title" --arg cat "$CATEGORY_ID" --arg cond "$condition" --argjson price "$price" \
    '{title:$title,description:("Detailed description for " + $title),category:$cat,price:$price,condition:$cond,location:{division:"Dhaka",district:"Dhaka",area:"Banani"}}' > "$out.body"
  req "$out" -X POST -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' -d "@$out.body" http://localhost:4000/api/v1/listings
}
check "6a create L1" 201 "$(mk_listing "$TMP/l1" "Vintage Camera Alpha" 500000 GOOD)"
L1=$(jq -r '.data.listing.id' "$TMP/l1")
check "6b create L2" 201 "$(mk_listing "$TMP/l2" "Gaming Laptop Beta" 9000000 LIKE_NEW)"
L2=$(jq -r '.data.listing.id' "$TMP/l2")
check "6c create L3" 201 "$(mk_listing "$TMP/l3" "Office Chair Gamma" 200000 NEW)"
L3=$(jq -r '.data.listing.id' "$TMP/l3")
check "6d approve L1" 200 "$(req "$TMP/l1a" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$L1/approve")"
check "6e approve L2" 200 "$(req "$TMP/l2a" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$L2/approve")"
check "6f create L4" 201 "$(mk_listing "$TMP/l4" "Manual Paused Speaker" 300000 GOOD)"
L4=$(jq -r '.data.listing.id' "$TMP/l4")
check "6g approve L4" 200 "$(req "$TMP/l4a" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$L4/approve")"

req "$TMP/ml_search" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/listings?search=Vintage%20Camera' >/dev/null
check "7a moderation search" 1 "$(jq -r '.data.pagination.total' "$TMP/ml_search")"
req "$TMP/ml_cond" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/listings?condition=NEW' >/dev/null
check "7b moderation condition filter" "$L3" "$(jq -r '.data.items[0].id' "$TMP/ml_cond")"
req "$TMP/ml_cat" -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings?category=$CATEGORY_ID" >/dev/null
check "7c moderation category filter total 4" 4 "$(jq -r '.data.pagination.total' "$TMP/ml_cat")"
req "$TMP/ml_desc" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/listings?status=APPROVED&sort=price_desc' >/dev/null
check "7d moderation sort price_desc" "$L2" "$(jq -r '.data.items[0].id' "$TMP/ml_desc")"
req "$TMP/ml_asc" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/listings?sort=price_asc' >/dev/null
check "7e moderation sort price_asc" "$L3" "$(jq -r '.data.items[0].id' "$TMP/ml_asc")"
req "$TMP/ml_pending" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/listings?status=PENDING' >/dev/null
check "7f moderation status filter" "$L3" "$(jq -r '.data.items[0].id' "$TMP/ml_pending")"

# 8. Order + seeded payment + admin transaction search / date filter
P_ORDER=$(jq -nc --arg id "$L1" '{items:[{listingId:$id,quantity:1}],deliveryAddress:{recipient:"Buyer Sixteen",phone:"01700000000",address:"Road 1, Banani",division:"Dhaka"}}')
check "8a place order" 201 "$(req "$TMP/o1" -X POST -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' -d "$P_ORDER" http://localhost:4000/api/v1/orders)"
O1=$(jq -r '.data.order.id' "$TMP/o1")
ORDER_NO=$(jq -r '.data.order.orderNumber' "$TMP/o1")
AMOUNT=$(jq -r '.data.order.totalAmount' "$TMP/o1")

node -e "
import('file://$ROOT/dist/config/database.js').then(async (db) => {
  await db.connectDatabase();
  const { PaymentModel } = await import('file://$ROOT/dist/models/payment.model.js');
  const { OrderModel } = await import('file://$ROOT/dist/models/order.model.js');
  const { ListingModel } = await import('file://$ROOT/dist/models/listing.model.js');
  await PaymentModel.create({
    order: '$O1', buyer: '$BUYER_ID', seller: '$SELLER_ID', provider: 'STRIPE',
    transactionId: 'BD-TXN-ADMIN16-001', amount: $AMOUNT, currency: 'BDT', status: 'PAID', verifiedAt: new Date()
  });
  await OrderModel.updateOne({ _id: '$O1' }, { \$set: { paymentStatus: 'PAID' } });
  await ListingModel.updateOne({ _id: '$L4' }, { \$set: { isAvailable: false, stockQuantity: 5 } });
  await db.disconnectDatabase();
});
" >/dev/null

req "$TMP/tx_order" -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/transactions?search=$ORDER_NO" >/dev/null
check "8b transaction search by order number" 1 "$(jq -r '.data.pagination.total' "$TMP/tx_order")"
req "$TMP/tx_buyer" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/transactions?search=buyer16@example.com' >/dev/null
check "8c transaction search by buyer email" 1 "$(jq -r '.data.pagination.total' "$TMP/tx_buyer")"
req "$TMP/tx_seller" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/transactions?search=sellera16@example.com' >/dev/null
check "8d transaction search by seller email" 1 "$(jq -r '.data.pagination.total' "$TMP/tx_seller")"
req "$TMP/tx_range" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/transactions?from=2020-01-01T00:00:00.000Z&to=2099-01-01T00:00:00.000Z' >/dev/null
check "8e transaction date range" 1 "$(jq -r '.data.pagination.total' "$TMP/tx_range")"
req "$TMP/tx_future" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/transactions?from=2099-01-01T00:00:00.000Z' >/dev/null
check "8f transaction future range empty" 0 "$(jq -r '.data.pagination.total' "$TMP/tx_future")"
check "8g transaction invalid range rejected" 400 "$(req "$TMP/tx_bad" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/transactions?from=2099-01-01T00:00:00.000Z&to=2020-01-01T00:00:00.000Z')"

# 9. Analytics sold counts paid order items only (manually paused listing excluded)
check "9a seller analytics" 200 "$(req "$TMP/an_seller" -H "Authorization: Bearer $SELLER_TOKEN" http://localhost:4000/api/v1/analytics/seller)"
check "9b seller sold excludes unavailable listing" 1 "$(jq -r '.data.listings.sold' "$TMP/an_seller")"
check "9c admin analytics" 200 "$(req "$TMP/an_admin" -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/analytics/admin)"
check "9d admin sold excludes unavailable listing" 1 "$(jq -r '.data.listings.sold' "$TMP/an_admin")"

kill "$SERVERPID" 2>/dev/null; wait "$SERVERPID" 2>/dev/null
kill "$MONGOPID" 2>/dev/null
echo "======================================"
echo "ADMIN TOTAL: $PASS PASS / $FAIL FAIL"
[ "$FAIL" -eq 0 ]
