#!/bin/bash
# Phase 08 category management API tests against a dedicated local MongoDB.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP=/private/var/folders/d6/r6dcd4bd01jgpfs8wpzppcp80000gn/T/opencode/phase08-categories
pkill -f "port 27026" 2>/dev/null
rm -rf "$TMP/db"
mkdir -p "$TMP/db" "$TMP/log"
mongod --dbpath "$TMP/db" --port 27026 --bind_ip 127.0.0.1 --logpath "$TMP/log/mongod.log" --fork >/dev/null
MONGOPID=$(pgrep -f "port 27026" | head -1)

export MONGODB_URI=mongodb://127.0.0.1:27026
export MONGODB_DB_NAME=bechedaw_categories_test
export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
export BETTER_AUTH_URL=http://localhost:4000
export CLIENT_URL=http://localhost:3000
export TRUSTED_ORIGINS=http://localhost:3000
export BOOTSTRAP_ADMIN_EMAILS=admin08@example.com
export PORT=4000

cd "$ROOT" || exit 1
node dist/server.js > "$TMP/server.log" 2>&1 &
SERVERPID=$!
for i in $(seq 1 30); do curl -sf http://localhost:4000/api/auth/ok >/dev/null 2>&1 && break; sleep 1; done
node dist/scripts/seed-categories.js --confirm > "$TMP/seed.log" 2>&1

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

signup '{"name":"Admin Eight","email":"admin08@example.com","password":"TestPass123!"}' "$TMP/su_admin" >/dev/null
signup '{"name":"Buyer Eight","email":"buyer08@example.com","password":"TestPass123!"}' "$TMP/su_buyer" >/dev/null
signup '{"name":"Seller Eight","email":"seller08@example.com","password":"TestPass123!","intendedRole":"SELLER"}' "$TMP/su_seller" >/dev/null
ADMIN_TOKEN=$(token_for "$TMP/jar_admin" admin08@example.com)
BUYER_TOKEN=$(token_for "$TMP/jar_buyer" buyer08@example.com)
SELLER_TOKEN=$(token_for "$TMP/jar_seller" seller08@example.com)
SELLER_ID=$(uid "$TMP/jar_seller")
SELLER_APP=$(curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/sellers/applications | jq -r --arg uid "$SELLER_ID" '.data.applications[] | select(.userId==$uid) | .id' | head -1)
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/applications/$SELLER_APP/approve"
SELLER_TOKEN=$(token_for "$TMP/jar_seller" seller08@example.com)

# 1. Public active list
CODE=$(get "$TMP/p1" http://localhost:4000/api/v1/categories)
check "1a public categories" 200 "$CODE"
check "1b seeded total" 12 "$(jq -r '.data.total' "$TMP/p1")"
check "1c tree contains roots" 12 "$(jq -r '.data.tree | length' "$TMP/p1")"
check "1d no internal fields" false "$(jq -r '(.data.categories[0] | has("createdAt")) or (.data.categories[0] | has("updatedAt")) or (.data.categories[0] | has("__v"))' "$TMP/p1")"
check "1e all active" 12 "$(jq -r '[.data.categories[] | select(.isActive==true)] | length' "$TMP/p1")"
check "1f safe fields only" false "$(jq -r '[.data.categories[] | keys_unsorted[]] | unique | map(select(. != "id" and . != "name" and . != "slug" and . != "description" and . != "image" and . != "parentCategory" and . != "isActive" and . != "sortOrder" and . != "listingCount")) | length > 0' "$TMP/p1")"
C1=$(jq -r '.data.categories[0].id' "$TMP/p1")
C1SLUG=$(jq -r '.data.categories[0].slug' "$TMP/p1")
C2=$(jq -r '.data.categories[1].id' "$TMP/p1")

# 2. Public details by ID and slug
check "2a get by id" 200 "$(get "$TMP/p2" "http://localhost:4000/api/v1/categories/$C1")"
check "2b id matches slug" "$C1SLUG" "$(jq -r '.data.category.slug' "$TMP/p2")"
check "2c id children array" 0 "$(jq -r '.data.category.children | length' "$TMP/p2")"
check "2d get by slug" 200 "$(get "$TMP/p3" "http://localhost:4000/api/v1/categories/slug/$C1SLUG")"
check "2e slug matches id" "$C1" "$(jq -r '.data.category.id' "$TMP/p3")"
check "2f invalid id" 400 "$(get "$TMP/p4" http://localhost:4000/api/v1/categories/not-an-id)"
check "2g unknown id" 404 "$(get "$TMP/p5" http://localhost:4000/api/v1/categories/000000000000000000000000)"
check "2h unknown slug" 404 "$(get "$TMP/p6" http://localhost:4000/api/v1/categories/slug/no-such-slug)"
check "2i invalid slug" 400 "$(get "$TMP/p7" 'http://localhost:4000/api/v1/categories/slug/BAD_SLUG!')"

# 3. Access control
check "3a unauth POST" 401 "$(get "$TMP/a1" -X POST -H 'Content-Type: application/json' -d '{"name":"Unauth Cat"}' http://localhost:4000/api/v1/admin/categories)"
check "3b unauth PATCH" 401 "$(get "$TMP/a2" -X PATCH -H 'Content-Type: application/json' -d '{"name":"X"}' "http://localhost:4000/api/v1/admin/categories/$C1")"
check "3c unauth DELETE" 401 "$(get "$TMP/a3" -X DELETE "http://localhost:4000/api/v1/admin/categories/$C1")"
check "3d buyer POST" 403 "$(get "$TMP/a4" -X POST -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' -d '{"name":"Buyer Cat"}' http://localhost:4000/api/v1/admin/categories)"
check "3e seller PATCH" 403 "$(get "$TMP/a5" -X PATCH -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' -d '{"isActive":false}' "http://localhost:4000/api/v1/admin/categories/$C1")"
check "3f buyer DELETE" 403 "$(get "$TMP/a6" -X DELETE -H "Authorization: Bearer $BUYER_TOKEN" "http://localhost:4000/api/v1/admin/categories/$C1")"

# 4. Admin create, update, deactivation
CODE=$(get "$TMP/a7" -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Phones & Tablets","description":"Mobile devices","sortOrder":5}' http://localhost:4000/api/v1/admin/categories)
check "4a admin create with derived slug" 201 "$CODE"
NEW_ID=$(jq -r '.data.category.id' "$TMP/a7")
check "4b derived slug" "phones-tablets" "$(jq -r '.data.category.slug' "$TMP/a7")"
check "4c default active" true "$(jq -r '.data.category.isActive' "$TMP/a7")"
check "4d admin list includes new" 13 "$(curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/categories | jq -r '.data.categories | length')"

CODE=$(get "$TMP/a8" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Phones & Accessories","parentCategory":"'"$C1"'","isActive":false}' "http://localhost:4000/api/v1/admin/categories/$NEW_ID")
check "4e admin update" 200 "$CODE"
check "4f parentCategory set" "$C1" "$(jq -r '.data.category.parentCategory' "$TMP/a8")"
check "4g inactive category excluded from public" false "$(curl -sS http://localhost:4000/api/v1/categories | jq -r --arg id "$NEW_ID" '[.data.categories[] | select(.id==$id)] | length > 0')"
check "4h inactive by id hidden" 404 "$(get "$TMP/a9" "http://localhost:4000/api/v1/categories/$NEW_ID")"
check "4i inactive by slug hidden" 404 "$(get "$TMP/a10" http://localhost:4000/api/v1/categories/slug/phones-tablets)"
check "4j admin still sees inactive" false "$(curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/categories | jq -r --arg id "$NEW_ID" '[.data.categories[] | select(.id==$id and .isActive==false)] | length == 0')"

CODE=$(get "$TMP/a11" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' \
  -d '{"isActive":true}' "http://localhost:4000/api/v1/admin/categories/$NEW_ID")
check "4k reactivate category" 200 "$CODE"
check "4l public parent has child" "$NEW_ID" "$(curl -sS http://localhost:4000/api/v1/categories | jq -r --arg pid "$C1" --arg cid "$NEW_ID" '.data.tree[] | select(.id==$pid) | .children[0].id // empty | select(. == $cid)')"
check "4m public child parentCategory" "$C1" "$(curl -sS "http://localhost:4000/api/v1/categories/$NEW_ID" | jq -r '.data.category.parentCategory')"
check "4n public detail includes children" 1 "$(curl -sS "http://localhost:4000/api/v1/categories/$C1" | jq -r '.data.category.children | length')"

# 5. Duplicate key + invalid parent + circular hierarchy
check "5a duplicate name" 409 "$(get "$TMP/d1" -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"name":"Mobile Phones","slug":"unique-mobile-slug"}' http://localhost:4000/api/v1/admin/categories)"
check "5b duplicate name code" DUPLICATE_NAME "$(jq -r '.error.code' "$TMP/d1")"
check "5c duplicate slug" 409 "$(get "$TMP/d2" -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"name":"Another Name","slug":"mobile-phones"}' http://localhost:4000/api/v1/admin/categories)"
check "5d duplicate slug code" DUPLICATE_SLUG "$(jq -r '.error.code' "$TMP/d2")"
check "5e duplicate slug safe message" "A category with this slug already exists" "$(jq -r '.error.message' "$TMP/d2")"
check "5f invalid parent ObjectId" 400 "$(get "$TMP/d3" -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"name":"Orphan Category","parentCategory":"000000000000000000000000"}' http://localhost:4000/api/v1/admin/categories)"
check "5g invalid parent code" INVALID_PARENT_CATEGORY "$(jq -r '.error.code' "$TMP/d3")"
check "5h malformed parent" 400 "$(get "$TMP/d4" -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"name":"Bad Parent","parentCategory":"nope"}' http://localhost:4000/api/v1/admin/categories)"
check "5i self parent" 400 "$(get "$TMP/d5" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"parentCategory":"'"$NEW_ID"'"}' "http://localhost:4000/api/v1/admin/categories/$NEW_ID")"
check "5j circular code" CIRCULAR_CATEGORY_HIERARCHY "$(jq -r '.error.code' "$TMP/d5")"
check "5k indirect cycle" 400 "$(get "$TMP/d6" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"parentCategory":"'"$NEW_ID"'"}' "http://localhost:4000/api/v1/admin/categories/$C1")"
check "5l indirect cycle code" CIRCULAR_CATEGORY_HIERARCHY "$(jq -r '.error.code' "$TMP/d6")"
check "6a protected fields rejected" 400 "$(get "$TMP/d7" -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"name":"Internal Fields","createdAt":"2020-01-01T00:00:00Z","__v":99}' http://localhost:4000/api/v1/admin/categories)"
check "6b invalid image URL" 400 "$(get "$TMP/d8" -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"name":"Bad Image","image":"ftp://example.com/a.png"}' http://localhost:4000/api/v1/admin/categories)"
check "6c empty update rejected" 400 "$(get "$TMP/d9" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{}' "http://localhost:4000/api/v1/admin/categories/$NEW_ID")"

# 7. Delete guards
check "7a cannot delete parent with children" 409 "$(get "$TMP/g1" -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/categories/$C1")"
check "7b children guard code" CATEGORY_HAS_CHILDREN "$(jq -r '.error.code' "$TMP/g1")"

CODE=$(get "$TMP/g2" -X POST -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Used Camera Lens","description":"Clean glass with no scratches","category":"'"$C2"'","price":12000,"condition":"GOOD","location":{"division":"Dhaka","district":"Dhaka","area":"Banani"}}' \
  http://localhost:4000/api/v1/listings)
check "7c seller creates listing" 201 "$CODE"
LISTING_ID=$(jq -r '.data.listing.id' "$TMP/g2")
check "7d cannot delete category with pending listing" 409 "$(get "$TMP/g3" -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/categories/$C2")"
check "7e listing guard code" CATEGORY_HAS_LISTINGS "$(jq -r '.error.code' "$TMP/g3")"
curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$LISTING_ID/approve"
check "7f public category listingCount" 1 "$(curl -sS "http://localhost:4000/api/v1/categories/$C2" | jq -r '.data.category.listingCount')"

CODE=$(get "$TMP/g4" -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Empty Leaf Category","slug":"empty-leaf-category"}' http://localhost:4000/api/v1/admin/categories)
LEAF_ID=$(jq -r '.data.category.id' "$TMP/g4")
check "7g delete empty leaf" 200 "$(get "$TMP/g5" -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/categories/$LEAF_ID")"
check "7h deleted leaf hidden publicly" 404 "$(get "$TMP/g6" "http://localhost:4000/api/v1/categories/$LEAF_ID")"
check "7i delete nonexistent" 404 "$(get "$TMP/g7" -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/categories/$LEAF_ID")"
check "7j other categories preserved" 13 "$(curl -sS http://localhost:4000/api/v1/categories | jq -r '.data.total')"

# 8. Regression checks on existing APIs
check "8a public listing feed" 200 "$(get "$TMP/r1" http://localhost:4000/api/v1/listings)"
check "8b approved listing visible" 1 "$(jq -r '.data.pagination.total' "$TMP/r1")"
check "8c category filter by slug" 200 "$(get "$TMP/r2" 'http://localhost:4000/api/v1/listings?category=computers-laptops')"
check "8d listing stats" 200 "$(get "$TMP/r3" http://localhost:4000/api/v1/listings/stats)"
check "8e profile endpoint" 200 "$(get "$TMP/r4" -H "Authorization: Bearer $BUYER_TOKEN" http://localhost:4000/api/v1/me/profile)"

echo "--- SUMMARY: PASS=$PASS FAIL=$FAIL ---"
kill -TERM "$SERVERPID" 2>/dev/null; wait "$SERVERPID" 2>/dev/null; echo "server exit: $?"
echo "--- server log tail ---"; tail -10 "$TMP/server.log"
kill -TERM "$MONGOPID" 2>/dev/null
[ "$FAIL" -eq 0 ]
