#!/bin/bash
# Phase 07 profile/registration API tests against a dedicated local MongoDB.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP=/private/var/folders/d6/r6dcd4bd01jgpfs8wpzppcp80000gn/T/opencode/phase07-profile
pkill -f "port 27025" 2>/dev/null
rm -rf "$TMP/db"
mkdir -p "$TMP/db" "$TMP/log"
mongod --dbpath "$TMP/db" --port 27025 --bind_ip 127.0.0.1 --logpath "$TMP/log/mongod.log" --fork >/dev/null
MONGOPID=$(pgrep -f "port 27025" | head -1)

export MONGODB_URI=mongodb://127.0.0.1:27025
export MONGODB_DB_NAME=bechedaw_profile_test
export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
export BETTER_AUTH_URL=http://localhost:4000
export CLIENT_URL=http://localhost:3000
export TRUSTED_ORIGINS=http://localhost:3000
export BOOTSTRAP_ADMIN_EMAILS=admin07@example.com
export PORT=4000

cd "$ROOT" || exit 1
node dist/server.js > "$TMP/server.log" 2>&1 &
SERVERPID=$!
for i in $(seq 1 30); do curl -sf http://localhost:4000/api/auth/ok >/dev/null 2>&1 && break; sleep 1; done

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
app_id() {
  curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/sellers/applications \
    | jq -r --arg uid "$1" '.data.applications[] | select(.userId==$uid) | .id' | head -1
}

# 1. Registration role selection
CODE=$(signup '{"name":"Buyer Seven","email":"buyer07@example.com","password":"TestPass123!","intendedRole":"BUYER"}' "$TMP/su_buyer")
check "1a buyer signup" 200 "$CODE"
check "1b buyer role" USER "$(jq -r '.user.role' "$TMP/su_buyer")"
check "1c buyer sellerStatus" NOT_APPLIED "$(jq -r '.user.sellerStatus' "$TMP/su_buyer")"
check "1d buyer isBanned" false "$(jq -r '.user.isBanned' "$TMP/su_buyer")"
check "1e intendedRole not returned" false "$(jq -r '.user | has("intendedRole")' "$TMP/su_buyer")"

CODE=$(signup '{"name":"Seller Seven","email":"seller07@example.com","password":"TestPass123!","intendedRole":"SELLER"}' "$TMP/su_seller")
check "2a seller signup" 200 "$CODE"
check "2b seller starts as SELLER" SELLER "$(jq -r '.user.role' "$TMP/su_seller")"
check "2c seller starts PENDING" PENDING "$(jq -r '.user.sellerStatus' "$TMP/su_seller")"

CODE=$(signup '{"name":"Admin Seven","email":"admin07@example.com","password":"TestPass123!","intendedRole":"BUYER"}' "$TMP/su_admin")
check "3a bootstrap admin signup" 200 "$CODE"
check "3b bootstrap admin role" ADMIN "$(jq -r '.user.role' "$TMP/su_admin")"

CODE=$(signup '{"name":"Forged Seven","email":"forged07@example.com","password":"TestPass123!","role":"ADMIN","sellerStatus":"APPROVED","isBanned":true,"isVerified":true}' "$TMP/su_forged")
check "4a forged privileged signup accepted but sanitized" 200 "$CODE"
check "4b role escalation prevented" USER "$(jq -r '.user.role' "$TMP/su_forged")"
check "4c sellerStatus escalation prevented" NOT_APPLIED "$(jq -r '.user.sellerStatus' "$TMP/su_forged")"
check "4d isBanned spoof prevented" false "$(jq -r '.user.isBanned' "$TMP/su_forged")"
check "4e isVerified spoof prevented" false "$(jq -r '.user.isVerified' "$TMP/su_forged")"

# 5. Password policy
check "5a too short" 400 "$(signup '{"name":"Short","email":"short07@example.com","password":"Aa123"}' "$TMP/p1")"
check "5b no uppercase" 400 "$(signup '{"name":"Lower","email":"lower07@example.com","password":"lowercase123"}' "$TMP/p2")"
check "5c no lowercase" 400 "$(signup '{"name":"Upper","email":"upper07@example.com","password":"UPPERCASE123"}' "$TMP/p3")"
CODE=$(signup '{"name":"Min","email":"min07@example.com","password":"Ab1234"}' "$TMP/p4")
check "5d minimum 6 mixed-case accepted" 200 "$CODE"
check "5e short password code" PASSWORD_TOO_SHORT "$(jq -r '.code' "$TMP/p1")"
check "5f complexity policy code" PASSWORD_POLICY "$(jq -r '.code' "$TMP/p2")"

ADMIN_TOKEN=$(token_for "$TMP/jar_admin" admin07@example.com)
BUYER_TOKEN=$(token_for "$TMP/jar_buyer" buyer07@example.com)
BUYER_ID=$(uid "$TMP/jar_buyer")
SELLER_TOKEN=$(token_for "$TMP/jar_seller" seller07@example.com)
SELLER_ID=$(uid "$TMP/jar_seller")

# 6. Pending seller from registration is blocked and has an approvable application
check "6a pending seller blocked from seller status" 403 "$(get "$TMP/6a" -H "Authorization: Bearer $SELLER_TOKEN" http://localhost:4000/api/v1/seller/status)"
check "6b pending seller blocked from create listing" 403 "$(get "$TMP/6b" -X POST -H "Authorization: Bearer $SELLER_TOKEN" -H 'Content-Type: application/json' -d '{}' http://localhost:4000/api/v1/listings)"
APP_SELLER=$(app_id "$SELLER_ID")
check "6c seller registration created application" true "$(test -n "$APP_SELLER" && echo true || echo false)"
check "6d admin approves registration application" 200 "$(get "$TMP/6d" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/applications/$APP_SELLER/approve")"
SELLER_TOKEN=$(token_for "$TMP/jar_seller" seller07@example.com)
check "6e approved seller accesses seller status" 200 "$(get "$TMP/6e" -H "Authorization: Bearer $SELLER_TOKEN" http://localhost:4000/api/v1/seller/status)"

# 7. Profile retrieval & updates
check "7a unauthenticated profile GET" 401 "$(get "$TMP/7a" http://localhost:4000/api/v1/me/profile)"
check "7b unauthenticated profile PATCH" 401 "$(get "$TMP/7b" -X PATCH -H 'Content-Type: application/json' -d '{"name":"Nobody"}' http://localhost:4000/api/v1/me/profile)"
check "7c buyer profile GET" 200 "$(get "$TMP/7c" -H "Authorization: Bearer $BUYER_TOKEN" http://localhost:4000/api/v1/me/profile)"
check "7d default profileImage null" null "$(jq -r '.data.profile.profileImage' "$TMP/7c")"
check "7e buyer business fields omitted" false "$(jq -r '(.data.profile | has("businessName")) or (.data.profile | has("businessDescription"))' "$TMP/7c")"
check "7f no sensitive fields in profile" false "$(jq -r '(.data.profile | has("passwordHash")) or (.data.profile | has("nidOrDocument"))' "$TMP/7c")"

CODE=$(get "$TMP/7g" -X PATCH -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Buyer Updated","phone":"+8801712345678","address":"Banani, Dhaka","profileImage":"https://example.com/avatar.png"}' \
  http://localhost:4000/api/v1/me/profile)
check "7g valid profile update" 200 "$CODE"
check "7h updated name" "Buyer Updated" "$(jq -r '.data.profile.name' "$TMP/7g")"
check "7i updated phone" "+8801712345678" "$(jq -r '.data.profile.phone' "$TMP/7g")"
check "7j updated image" "https://example.com/avatar.png" "$(jq -r '.data.profile.profileImage' "$TMP/7g")"
SESSION=$(curl -sS -b "$TMP/jar_buyer" http://localhost:4000/api/auth/get-session)
check "7k get-session reflects profile" "Buyer Updated" "$(echo "$SESSION" | jq -r '.user.name')"
check "7l get-session reflects phone" "+8801712345678" "$(echo "$SESSION" | jq -r '.user.phone')"

check "8a invalid phone" 400 "$(get "$TMP/8a" -X PATCH -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' -d '{"phone":"abc"}' http://localhost:4000/api/v1/me/profile)"
check "8b invalid image URL" 400 "$(get "$TMP/8b" -X PATCH -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' -d '{"profileImage":"ftp://example.com/a.png"}' http://localhost:4000/api/v1/me/profile)"
check "8c too-long address" 400 "$(get "$TMP/8c" -X PATCH -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' -d "{\"address\":\"$(printf 'a%.0s' {1..301})\"}" http://localhost:4000/api/v1/me/profile)"
check "8d empty update" 400 "$(get "$TMP/8d" -X PATCH -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' -d '{}' http://localhost:4000/api/v1/me/profile)"
check "8e unknown field" 400 "$(get "$TMP/8e" -X PATCH -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' -d '{"nickname":"x"}' http://localhost:4000/api/v1/me/profile)"
check "9a mass assignment role" 400 "$(get "$TMP/9a" -X PATCH -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' -d '{"role":"ADMIN"}' http://localhost:4000/api/v1/me/profile)"
check "9b mass assignment sellerStatus" 400 "$(get "$TMP/9b" -X PATCH -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' -d '{"sellerStatus":"APPROVED"}' http://localhost:4000/api/v1/me/profile)"
check "9c mass assignment isBanned" 400 "$(get "$TMP/9c" -X PATCH -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' -d '{"isBanned":false}' http://localhost:4000/api/v1/me/profile)"
check "9d mass assignment isVerified" 400 "$(get "$TMP/9d" -X PATCH -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' -d '{"isVerified":true}' http://localhost:4000/api/v1/me/profile)"
check "9e mass assignment email" 400 "$(get "$TMP/9e" -X PATCH -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' -d '{"email":"evil@example.com"}' http://localhost:4000/api/v1/me/profile)"
check "9f role still USER after mass assignment" USER "$(curl -sS -b "$TMP/jar_buyer" http://localhost:4000/api/auth/get-session | jq -r '.user.role')"
check "10a buyer cannot set businessName" 403 "$(get "$TMP/10a" -X PATCH -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' -d '{"businessName":"My Shop"}' http://localhost:4000/api/v1/me/profile)"
check "10b clear optional profile fields with null" 200 "$(get "$TMP/10b" -X PATCH -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' -d '{"phone":null,"profileImage":null,"address":null}' http://localhost:4000/api/v1/me/profile)"
check "10c phone cleared" null "$(jq -r '.data.profile.phone' "$TMP/10b")"

# 11. Seller application business fields + sensitive document privacy
signup '{"name":"Applicant Seven","email":"applicant07@example.com","password":"TestPass123!","intendedRole":"BUYER"}' "$TMP/su_app" >/dev/null
APP_TOKEN=$(token_for "$TMP/jar_app" applicant07@example.com)
APP_UID=$(uid "$TMP/jar_app")
CODE=$(get "$TMP/11a" -X POST -H "Authorization: Bearer $APP_TOKEN" -H 'Content-Type: application/json' \
  -d '{"businessName":"Community Books","businessDescription":"Pre-owned books and comics","nidOrDocument":"NID-1234567890123"}' \
  http://localhost:4000/api/v1/seller/apply)
check "11a seller application with business fields" 201 "$CODE"
check "11b businessName in own application" "Community Books" "$(jq -r '.data.application.businessName' "$TMP/11a")"
check "11c nidOrDocument hidden from applicant response" false "$(jq -r '.data.application | has("nidOrDocument")' "$TMP/11a")"
check "11d decision metadata hidden from applicant" false "$(jq -r '(.data.application | has("decidedBy")) or (.data.application | has("decisionNote"))' "$TMP/11a")"
check "11e GET own application hides document" false "$(get "$TMP/11e" -H "Authorization: Bearer $APP_TOKEN" http://localhost:4000/api/v1/seller/application/me >/dev/null; jq -r '.data.application | has("nidOrDocument")' "$TMP/11e")"
check "11f profile hides document" false "$(get "$TMP/11f" -H "Authorization: Bearer $APP_TOKEN" http://localhost:4000/api/v1/me/profile >/dev/null; jq -r '.data.profile | has("nidOrDocument")' "$TMP/11f")"
check "11g invalid nidOrDocument rejected" 400 "$(get "$TMP/11g" -X POST -H "Authorization: Bearer $BUYER_TOKEN" -H 'Content-Type: application/json' -d '{"businessName":"X","nidOrDocument":"!!bad!!"}' http://localhost:4000/api/v1/seller/apply)"
check "12a buyer blocked from admin applications" 403 "$(get "$TMP/12a" -H "Authorization: Bearer $BUYER_TOKEN" http://localhost:4000/api/v1/admin/sellers/applications)"

APP_ID=$(app_id "$APP_UID")
check "12b admin application list includes document" "NID-1234567890123" "$(curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/sellers/applications | jq -r --arg id "$APP_ID" '.data.applications[] | select(.id==$id) | .nidOrDocument')"
check "12c admin application detail includes document" "NID-1234567890123" "$(curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/applications/$APP_ID" | jq -r '.data.application.nidOrDocument')"
check "12d admin approves documented application" 200 "$(get "$TMP/12d" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/applications/$APP_ID/approve")"

APP_TOKEN=$(token_for "$TMP/jar_app" applicant07@example.com)
check "13a approved seller profile has businessName" "Community Books" "$(get "$TMP/13a" -H "Authorization: Bearer $APP_TOKEN" http://localhost:4000/api/v1/me/profile >/dev/null; jq -r '.data.profile.businessName' "$TMP/13a")"
check "13b approved seller profile has businessDescription" "Pre-owned books and comics" "$(jq -r '.data.profile.businessDescription' "$TMP/13a")"
check "13c approved seller profile still hides document" false "$(jq -r '.data.profile | has("nidOrDocument")' "$TMP/13a")"
check "13d approved seller can update business fields" 200 "$(get "$TMP/13d" -X PATCH -H "Authorization: Bearer $APP_TOKEN" -H 'Content-Type: application/json' -d '{"businessName":"Community Books & Toys"}' http://localhost:4000/api/v1/me/profile)"
check "14a admin user detail has no document or hash" false "$(get "$TMP/14a" -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/users/$APP_UID" >/dev/null; jq -r '(.data.user | has("nidOrDocument")) or (.data.user | has("passwordHash"))' "$TMP/14a")"
check "14b sign-in still works" 200 "$(get "$TMP/14b" -X POST -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' -d '{"email":"buyer07@example.com","password":"TestPass123!"}' http://localhost:4000/api/auth/sign-in/email)"
check "14c invalid sign-in rejected" 401 "$(get "$TMP/14c" -X POST -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' -d '{"email":"buyer07@example.com","password":"WrongPass123!"}' http://localhost:4000/api/auth/sign-in/email)"
check "14d admin bans buyer" 200 "$(get "$TMP/14d" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reason":"spam"}' "http://localhost:4000/api/v1/admin/users/$BUYER_ID/ban")"
check "14e banned user blocked from profile" 403 "$(get "$TMP/14e" -H "Authorization: Bearer $BUYER_TOKEN" http://localhost:4000/api/v1/me/profile)"

echo "--- SUMMARY: PASS=$PASS FAIL=$FAIL ---"
kill -TERM "$SERVERPID" 2>/dev/null; wait "$SERVERPID" 2>/dev/null; echo "server exit: $?"
echo "--- server log tail ---"; tail -10 "$TMP/server.log"
kill -TERM "$MONGOPID" 2>/dev/null
[ "$FAIL" -eq 0 ]
