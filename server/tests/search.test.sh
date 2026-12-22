#!/bin/bash
# Phase 06 search/statistics API tests against a dedicated local MongoDB.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP=/private/var/folders/d6/r6dcd4bd01jgpfs8wpzppcp80000gn/T/opencode/phase06-search
pkill -f "port 27023" 2>/dev/null
rm -rf "$TMP/db"
mkdir -p "$TMP/db" "$TMP/log"
mongod --dbpath "$TMP/db" --port 27023 --bind_ip 127.0.0.1 --logpath "$TMP/log/mongod.log" --fork >/dev/null
MONGOPID=$(pgrep -f "port 27023" | head -1)

export MONGODB_URI=mongodb://127.0.0.1:27023
export MONGODB_DB_NAME=bechedaw_search_test
export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
export BETTER_AUTH_URL=http://localhost:4000
export CLIENT_URL=http://localhost:3000
export TRUSTED_ORIGINS=http://localhost:3000
export BOOTSTRAP_ADMIN_EMAILS=admin06@example.com
export PORT=4000

cd "$ROOT" || exit 1
node dist/server.js > "$TMP/server.log" 2>&1 &
SERVERPID=$!
for i in $(seq 1 30); do curl -sf http://localhost:4000/api/auth/ok >/dev/null 2>&1 && break; sleep 1; done
node dist/scripts/seed-categories.js --confirm > "$TMP/seed.log" 2>&1
CATS=$(node tests/get-categories.mjs | tail -1)
C1=$(echo "$CATS" | jq -r '.[0].id'); C2=$(echo "$CATS" | jq -r '.[1].id'); C2SLUG=$(echo "$CATS" | jq -r '.[1].slug')

PASS=0; FAIL=0
check() {
  if [ "$2" = "$3" ]; then echo "PASS  $1 ($3)"; PASS=$((PASS+1));
  else echo "FAIL  $1 (expected $2, got $3)"; FAIL=$((FAIL+1)); fi
}
get() { curl -sS -o "$1" -w '%{http_code}' "${@:2}"; }
signup() { curl -sS -o /dev/null -X POST http://localhost:4000/api/auth/sign-up/email -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' -d "{\"name\":\"$2\",\"email\":\"$1\",\"password\":\"TestPass123!\"}"; }
token_for() { curl -sS -c "$2" -o /dev/null -X POST http://localhost:4000/api/auth/sign-in/email -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' -d "{\"email\":\"$1\",\"password\":\"TestPass123!\"}"; curl -sS -b "$2" -o "$TMP/t" http://localhost:4000/api/auth/token; jq -r '.token // ""' "$TMP/t"; }
uid() { curl -sS -b "$1" http://localhost:4000/api/auth/get-session | jq -r '.user.id // ""'; }
approve_app() { curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/applications/$1/approve"; }
app_id() { curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/sellers/applications | jq -r --arg uid "$1" '.data.applications[] | select(.userId==$uid) | .id' | head -1; }
listing() {
  local title="$1" desc="$2" cat="$3" price="$4" cond="$5" div="$6" dist="$7" area="$8" status="$9"
  local id
  get "$TMP/create" -X POST -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' \
    -d "{\"title\":\"$title\",\"description\":\"$desc\",\"category\":\"$cat\",\"price\":$price,\"condition\":\"$cond\",\"location\":{\"division\":\"$div\",\"district\":\"$dist\",\"area\":\"$area\"}}" \
    http://localhost:4000/api/v1/listings >/dev/null
  id=$(jq -r '.data.listing.id // ""' "$TMP/create")
  if [ "$status" = "APPROVED" ]; then
    curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$id/approve"
  elif [ "$status" = "REJECTED" ]; then
    curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$id/approve"
    curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reason":"Not suitable"}' "http://localhost:4000/api/v1/admin/listings/$id/reject"
  elif [ "$status" = "ARCHIVED" ]; then
    curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$id/approve"
    curl -sS -o /dev/null -X DELETE -H "Authorization: Bearer $SELLER_TOKEN" "http://localhost:4000/api/v1/listings/$id"
  elif [ "$status" = "UNAVAILABLE" ]; then
    curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/listings/$id/approve"
    curl -sS -o /dev/null -X PATCH -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' -d '{"isAvailable":false}' "http://localhost:4000/api/v1/listings/$id"
  fi
  echo "$id"
}

signup admin06@example.com Admin
ADMIN_TOKEN=$(token_for admin06@example.com "$TMP/jar_admin")
signup seller06@example.com Seller
SELLER_TOKEN=$(token_for seller06@example.com "$TMP/jar_seller")
SELLER_ID=$(uid "$TMP/jar_seller")
curl -sS -o /dev/null -X POST -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' -d '{}' http://localhost:4000/api/v1/seller/apply
approve_app "$(app_id "$SELLER_ID")"
SELLER_TOKEN=$(token_for seller06@example.com "$TMP/jar_seller")

L1=$(listing "Vintage Leather Jacket" "A warm winter coat in excellent shape" "$C1" 100000 GOOD Dhaka Dhaka Banani APPROVED)
L2=$(listing "Mountain Bicycle" "A great city ride for weekends" "$C1" 150000 FAIR Dhaka Dhaka Gulshan APPROVED)
L3=$(listing "Wooden Study Table" "Solid oak furniture for students" "$C2" 250000 LIKE_NEW Chittagong Chittagong Agrabad APPROVED)
L4=$(listing "Smart Phone" "Fast processor and clean screen" "$C2" 300000 NEW Dhaka Dhaka Banani APPROVED)
HP=$(listing "Hidden Pending Item" "secret pending text" "$C1" 100000 GOOD Dhaka Dhaka Banani PENDING)
HR=$(listing "Hidden Rejected Item" "secret rejected text" "$C1" 100000 GOOD Dhaka Dhaka Banani REJECTED)
HA=$(listing "Hidden Archived Item" "secret archived text" "$C1" 100000 GOOD Dhaka Dhaka Banani ARCHIVED)
HU=$(listing "Hidden Unavailable Item" "secret unavailable text" "$C1" 100000 GOOD Dhaka Dhaka Banani UNAVAILABLE)

ids() { jq -r '.data.items[].id' "$1" | sort | tr '\n' ' '; }

S1CODE=$(get "$TMP/s1" 'http://localhost:4000/api/v1/listings?search=jacket'); check "1 title search" 200 "$S1CODE"
check "1b title match" "$L1" "$(ids "$TMP/s1" | xargs)"
get "$TMP/s2" 'http://localhost:4000/api/v1/listings?search=winter' >/dev/null; check "2 description search" "$L1" "$(ids "$TMP/s2" | xargs)"
get "$TMP/s3" 'http://localhost:4000/api/v1/listings?search=BICYCLE' >/dev/null; check "3 case-insensitive" "$L2" "$(ids "$TMP/s3" | xargs)"
get "$TMP/s4" "http://localhost:4000/api/v1/listings?category=$C1" >/dev/null; check "4 category id" "$L1 $L2" "$(ids "$TMP/s4" | xargs)"
get "$TMP/s5" "http://localhost:4000/api/v1/listings?category=$C2SLUG" >/dev/null; check "5 category slug" "$L3 $L4" "$(ids "$TMP/s5" | xargs)"
get "$TMP/s6" 'http://localhost:4000/api/v1/listings?condition=NEW' >/dev/null; check "6 condition" "$L4" "$(ids "$TMP/s6" | xargs)"
get "$TMP/s7" 'http://localhost:4000/api/v1/listings?minPrice=200000' >/dev/null; check "7 minPrice" "$L3 $L4" "$(ids "$TMP/s7" | xargs)"
get "$TMP/s8" 'http://localhost:4000/api/v1/listings?maxPrice=150000' >/dev/null; check "8 maxPrice" "$L1 $L2" "$(ids "$TMP/s8" | xargs)"
get "$TMP/s9" "http://localhost:4000/api/v1/listings?category=$C1&condition=FAIR&minPrice=100000&maxPrice=200000" >/dev/null; check "9 combined filters" "$L2" "$(ids "$TMP/s9" | xargs)"
get "$TMP/s10a" 'http://localhost:4000/api/v1/listings?division=Chittagong' >/dev/null; check "10a division" "$L3" "$(ids "$TMP/s10a" | xargs)"
get "$TMP/s10b" 'http://localhost:4000/api/v1/listings?district=Dhaka&area=Banani' >/dev/null; check "10b district+area" "$L1 $L4" "$(ids "$TMP/s10b" | xargs)"

# Bump L2 viewCount via public detail so popular sorting has a clear winner.
for i in 1 2 3; do curl -sS -o /dev/null "http://localhost:4000/api/v1/listings/$L2"; done

get "$TMP/s11a" 'http://localhost:4000/api/v1/listings?sort=price_asc' >/dev/null; check "11a price_asc first" "$L1" "$(jq -r '.data.items[0].id' "$TMP/s11a")"
get "$TMP/s11b" 'http://localhost:4000/api/v1/listings?sort=price_desc' >/dev/null; check "11b price_desc first" "$L4" "$(jq -r '.data.items[0].id' "$TMP/s11b")"
get "$TMP/s11c" 'http://localhost:4000/api/v1/listings?sort=oldest' >/dev/null; check "11c oldest first" "$L1" "$(jq -r '.data.items[0].id' "$TMP/s11c")"
get "$TMP/s11d" 'http://localhost:4000/api/v1/listings?sort=newest' >/dev/null; check "11d newest first" "$L4" "$(jq -r '.data.items[0].id' "$TMP/s11d")"
get "$TMP/s11e" 'http://localhost:4000/api/v1/listings?sort=popular' >/dev/null; check "11e popular first (viewCount desc)" "$L2" "$(jq -r '.data.items[0].id' "$TMP/s11e")"
get "$TMP/s12" 'http://localhost:4000/api/v1/listings?page=1&limit=2' >/dev/null
check "12a items count" 2 "$(jq -r '.data.items | length' "$TMP/s12")"
check "12b total" 4 "$(jq -r '.data.pagination.total' "$TMP/s12")"
check "12c totalPages" 2 "$(jq -r '.data.pagination.totalPages' "$TMP/s12")"
check "12d hasNextPage" true "$(jq -r '.data.pagination.hasNextPage' "$TMP/s12")"
check "12e hasPreviousPage" false "$(jq -r '.data.pagination.hasPreviousPage' "$TMP/s12")"
get "$TMP/s12b" 'http://localhost:4000/api/v1/listings?page=2&limit=2' >/dev/null
check "12f page2 hasPrevious" true "$(jq -r '.data.pagination.hasPreviousPage' "$TMP/s12b")"
check "13a invalid page" 400 "$(get "$TMP/e1" 'http://localhost:4000/api/v1/listings?page=0')"
check "13b invalid limit" 400 "$(get "$TMP/e2" 'http://localhost:4000/api/v1/listings?limit=51')"
check "14 invalid category" 400 "$(get "$TMP/e3" 'http://localhost:4000/api/v1/listings?category=nope!')"
check "15 invalid condition" 400 "$(get "$TMP/e4" 'http://localhost:4000/api/v1/listings?condition=BROKEN')"
check "16 invalid price" 400 "$(get "$TMP/e5" 'http://localhost:4000/api/v1/listings?minPrice=abc')"
check "17 min>max" 400 "$(get "$TMP/e6" 'http://localhost:4000/api/v1/listings?minPrice=500&maxPrice=100')"
check "17b invalid sort" 400 "$(get "$TMP/e7" 'http://localhost:4000/api/v1/listings?sort=random')"
get "$TMP/s18" 'http://localhost:4000/api/v1/listings?search=zzzznotfound' >/dev/null
check "18 no results status" 200 "$(curl -sS -o "$TMP/s18" -w '%{http_code}' 'http://localhost:4000/api/v1/listings?search=zzzznotfound')"
check "18b empty array" 0 "$(jq -r '.data.items | length' "$TMP/s18")"
get "$TMP/s1" 'http://localhost:4000/api/v1/listings?search=jacket' >/dev/null
check "18c safe seller/category projection" false "$(jq -r '(.data.items[0] | has("moderatedBy")) or (.data.items[0] | has("moderatedAt")) or (.data.items[0] | has("moderationNote")) or (.data.items[0] | has("rejectionReason")) or (.data.items[0].seller | has("email")) or (.data.items[0].seller | has("role")) or (.data.items[0].category | has("isActive"))' "$TMP/s1")"
check "19 hidden search terms" "" "$(get "$TMP/s19" 'http://localhost:4000/api/v1/listings?search=secret' >/dev/null; ids "$TMP/s19" | xargs)"
for pair in "pending:$HP" "rejected:$HR" "archived:$HA" "unavailable:$HU"; do
  name=${pair%%:*}; id=${pair#*:}
  check "20 detail hidden $name" 404 "$(get "$TMP/h_$name" "http://localhost:4000/api/v1/listings/$id")"
done
get "$TMP/stats" http://localhost:4000/api/v1/listings/stats >/dev/null
check "21a stats total" 4 "$(jq -r '.data.stats.totalApprovedListings' "$TMP/stats")"
check "21b stats min" 100000 "$(jq -r '.data.stats.minPrice' "$TMP/stats")"
check "21c stats max" 300000 "$(jq -r '.data.stats.maxPrice' "$TMP/stats")"
check "21d stats condition sum" 4 "$(jq -r '[.data.stats.byCondition[].count] | add' "$TMP/stats")"
check "21e stats category sum" 4 "$(jq -r '[.data.stats.byCategory[].count] | add' "$TMP/stats")"
check "21f no private fields" false "$(jq -r '(.data.stats | has("seller")) or (.data.stats|has("moderationNote"))' "$TMP/stats")"
check "22a existing public feed" 200 "$(get "$TMP/reg1" http://localhost:4000/api/v1/listings)"
check "22b seller own listings" 200 "$(get "$TMP/reg2" -H "Authorization: Bearer $SELLER_TOKEN" http://localhost:4000/api/v1/listings/my)"
check "22c admin queue" 200 "$(get "$TMP/reg3" -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/listings)"
check "22d auth ok" 200 "$(get "$TMP/reg4" http://localhost:4000/api/auth/ok)"

echo "--- SUMMARY: PASS=$PASS FAIL=$FAIL ---"
kill -TERM "$SERVERPID" 2>/dev/null; wait "$SERVERPID" 2>/dev/null; echo "server exit: $?"
echo "--- server log tail ---"; tail -10 "$TMP/server.log"
kill -TERM "$MONGOPID" 2>/dev/null
[ "$FAIL" -eq 0 ]
