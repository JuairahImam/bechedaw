#!/bin/bash
# Phase 03 automated authorization tests.
# Starts a dedicated local mongod + compiled server, then exercises real HTTP APIs.
set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP=/private/var/folders/d6/r6dcd4bd01jgpfs8wpzppcp80000gn/T/opencode/phase03-tests
pkill -f "port 27019" 2>/dev/null
rm -rf "$TMP/db"
mkdir -p "$TMP/db" "$TMP/log"
mongod --dbpath "$TMP/db" --port 27019 --bind_ip 127.0.0.1 --logpath "$TMP/log/mongod.log" --fork >/dev/null
MONGOPID=$(pgrep -f "port 27019" | head -1)

export MONGODB_URI=mongodb://127.0.0.1:27019
export MONGODB_DB_NAME=bechedaw_authz_test
export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
export BETTER_AUTH_URL=http://localhost:4000
export CLIENT_URL=http://localhost:3000
export TRUSTED_ORIGINS=http://localhost:3000
export BOOTSTRAP_ADMIN_EMAILS=admin03@example.com
export PORT=4000

cd "$ROOT" || exit 1
node dist/server.js > "$TMP/server.log" 2>&1 &
SERVERPID=$!
for i in $(seq 1 30); do curl -sf http://localhost:4000/api/auth/ok >/dev/null 2>&1 && break; sleep 1; done

PASS=0; FAIL=0
check() {
  local name="$1" expected="$2" actual="$3"
  if [ "$expected" = "$actual" ]; then
    echo "PASS  $name ($actual)"; PASS=$((PASS+1))
  else
    echo "FAIL  $name (expected $expected, got $actual)"; FAIL=$((FAIL+1))
  fi
}
call() { curl -sS -o "$1" -w '%{http_code}' "${@:2}"; }

token_for() {
  local email="$1" password="$2" jar="$3" body="$4" tokenfile="$5"
  curl -sS -c "$jar" -o /dev/null -X POST http://localhost:4000/api/auth/sign-in/email \
    -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' \
    -d "{\"email\":\"$email\",\"password\":\"$password\"}"
  curl -sS -b "$jar" -o "$tokenfile" http://localhost:4000/api/auth/token
  jq -r '.token // ""' "$tokenfile"
}

check "health" 200 "$(call "$TMP/h" http://localhost:4000/health)"
check "readiness" 200 "$(call "$TMP/r" http://localhost:4000/health/ready)"
check "better-auth ok" 200 "$(call "$TMP/ok" http://localhost:4000/api/auth/ok)"

check "sign-up USER with forged privileged fields" 200 "$(call "$TMP/su_user" -X POST http://localhost:4000/api/auth/sign-up/email -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' -d '{"name":"User Three","email":"user03@example.com","password":"TestPass123!","role":"ADMIN","sellerStatus":"APPROVED","isBanned":true,"isVerified":true}')"
check "sign-up ADMIN (bootstrap email)" 200 "$(call "$TMP/su_admin" -X POST http://localhost:4000/api/auth/sign-up/email -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' -d '{"name":"Admin Three","email":"admin03@example.com","password":"TestPass123!"}')"
check "sign-up second USER" 200 "$(call "$TMP/su_u2" -X POST http://localhost:4000/api/auth/sign-up/email -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' -d '{"name":"User Two","email":"user2_03@example.com","password":"TestPass123!"}')"
check "sign-up third USER" 200 "$(call "$TMP/su_u3" -X POST http://localhost:4000/api/auth/sign-up/email -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' -d '{"name":"User Four","email":"user3_03@example.com","password":"TestPass123!"}')"

USER_TOKEN=$(token_for user03@example.com 'TestPass123!' "$TMP/jar_user" "$TMP/t_user" "$TMP/tok_user")
ADMIN_TOKEN=$(token_for admin03@example.com 'TestPass123!' "$TMP/jar_admin" "$TMP/t_admin" "$TMP/tok_admin")
U2_TOKEN=$(token_for user2_03@example.com 'TestPass123!' "$TMP/jar_u2" "$TMP/t_u2" "$TMP/tok_u2")
U3_TOKEN=$(token_for user3_03@example.com 'TestPass123!' "$TMP/jar_u3" "$TMP/t_u3" "$TMP/tok_u3")

check "existing /auth/me with valid JWT" 200 "$(call "$TMP/me" -H "Authorization: Bearer $USER_TOKEN" http://localhost:4000/api/v1/auth/me)"
check "/auth/me without JWT" 401 "$(call "$TMP/me_no" http://localhost:4000/api/v1/auth/me)"
check "/auth/me with invalid JWT" 401 "$(call "$TMP/me_bad" -H 'Authorization: Bearer bad.token.here' http://localhost:4000/api/v1/auth/me)"
EXPIRED_TOKEN=$(node "$ROOT/tests/make-expired-token.mjs")
check "expired JWT rejected" 401 "$(call "$TMP/me_expired" -H "Authorization: Bearer $EXPIRED_TOKEN" http://localhost:4000/api/v1/auth/me)"
check "expired JWT rejected on seller route" 401 "$(call "$TMP/seller_expired" -H "Authorization: Bearer $EXPIRED_TOKEN" http://localhost:4000/api/v1/seller/status)"
check "USER blocked from admin users" 403 "$(call "$TMP/u_admin" -H "Authorization: Bearer $USER_TOKEN" http://localhost:4000/api/v1/admin/users)"

USER_ID=$(curl -sS -b "$TMP/jar_user" http://localhost:4000/api/auth/get-session | jq -r '.user.id // ""')
SELF_PROMO_ROLE=$(curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/users | jq -r --arg uid "$USER_ID" '.data.users[] | select(.id==$uid) | .role')
check "sign-up self-promotion ignored" USER "$SELF_PROMO_ROLE"

check "USER applies for seller" 201 "$(call "$TMP/apply" -X POST http://localhost:4000/api/v1/seller/apply -H "Authorization: Bearer $USER_TOKEN" -H 'Content-Type: application/json' -d '{"statement":"I sell pre-owned books"}')"
check "duplicate pending application" 409 "$(call "$TMP/apply_dup" -X POST http://localhost:4000/api/v1/seller/apply -H "Authorization: Bearer $USER_TOKEN" -H 'Content-Type: application/json' -d '{}')"
check "GET my application" 200 "$(call "$TMP/my_app" -H "Authorization: Bearer $USER_TOKEN" http://localhost:4000/api/v1/seller/application/me)"
check "PENDING seller blocked from seller-only endpoint" 403 "$(call "$TMP/status_pending" -H "Authorization: Bearer $USER_TOKEN" http://localhost:4000/api/v1/seller/status)"
check "USER blocked from approval" 403 "$(call "$TMP/u_approve" -X PATCH -H "Authorization: Bearer $USER_TOKEN" http://localhost:4000/api/v1/admin/sellers/applications/000000000000000000000000/approve)"

USER_ID=$(curl -sS -b "$TMP/jar_user" http://localhost:4000/api/auth/get-session | jq -r '.user.id // ""')
check "ADMIN lists applications" 200 "$(call "$TMP/list_apps" -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/sellers/applications)"
APP_ID=$(jq -r --arg uid "$USER_ID" '.data.applications[] | select(.userId==$uid) | .id' "$TMP/list_apps" | head -1)
check "ADMIN gets application by id" 200 "$(call "$TMP/get_app" -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/applications/$APP_ID")"
check "ADMIN approves application" 200 "$(call "$TMP/approve" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"note":"documents verified"}' "http://localhost:4000/api/v1/admin/sellers/applications/$APP_ID/approve")"
check "APPROVED seller accesses seller-only endpoint" 200 "$(call "$TMP/status_ok" -H "Authorization: Bearer $USER_TOKEN" http://localhost:4000/api/v1/seller/status)"
check "double approval rejected" 409 "$(call "$TMP/approve_twice" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/applications/$APP_ID/approve")"

check "ADMIN applies for seller" 201 "$(call "$TMP/admin_apply" -X POST http://localhost:4000/api/v1/seller/apply -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{}')"
ADMIN_APP_ID=$(curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/seller/application/me | jq -r '.data.application.id // ""')
check "ADMIN cannot approve own application" 403 "$(call "$TMP/self_review" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/applications/$ADMIN_APP_ID/approve")"

check "second USER applies" 201 "$(call "$TMP/u2_apply" -X POST http://localhost:4000/api/v1/seller/apply -H "Authorization: Bearer $U2_TOKEN" -H 'Content-Type: application/json' -d '{}')"
U2_ID=$(curl -sS -b "$TMP/jar_u2" http://localhost:4000/api/auth/get-session | jq -r '.user.id // ""')
U2_APP=$(curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/sellers/applications | jq -r --arg uid "$U2_ID" '.data.applications[] | select(.userId==$uid) | .id' | head -1)
check "ADMIN rejects application" 200 "$(call "$TMP/reject" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"note":"incomplete"}' "http://localhost:4000/api/v1/admin/sellers/applications/$U2_APP/reject")"
check "REJECTED seller blocked" 403 "$(call "$TMP/status_rejected" -H "Authorization: Bearer $U2_TOKEN" http://localhost:4000/api/v1/seller/status)"

check "third USER applies" 201 "$(call "$TMP/u3_apply" -X POST http://localhost:4000/api/v1/seller/apply -H "Authorization: Bearer $U3_TOKEN" -H 'Content-Type: application/json' -d '{}')"
U3_ID=$(curl -sS -b "$TMP/jar_u3" http://localhost:4000/api/auth/get-session | jq -r '.user.id // ""')
U3_APP=$(curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/sellers/applications | jq -r --arg uid "$U3_ID" '.data.applications[] | select(.userId==$uid) | .id' | head -1)
check "ADMIN approves third user" 200 "$(call "$TMP/u3_approve" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/applications/$U3_APP/approve")"
check "ADMIN suspends seller" 200 "$(call "$TMP/suspend" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"note":"policy"}' "http://localhost:4000/api/v1/admin/sellers/$U3_APP/suspend")"
check "SUSPENDED seller blocked" 403 "$(call "$TMP/status_suspended" -H "Authorization: Bearer $U3_TOKEN" http://localhost:4000/api/v1/seller/status)"
check "ADMIN restores seller" 200 "$(call "$TMP/restore" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/sellers/$U3_APP/restore")"
check "RESTORED seller allowed" 200 "$(call "$TMP/status_restored" -H "Authorization: Bearer $U3_TOKEN" http://localhost:4000/api/v1/seller/status)"

ADMIN_ID=$(curl -sS -b "$TMP/jar_admin" http://localhost:4000/api/auth/get-session | jq -r '.user.id // ""')
check "self-ban by real admin id prevented" 403 "$(call "$TMP/self_ban2" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{}' "http://localhost:4000/api/v1/admin/users/$ADMIN_ID/ban")"
check "ADMIN bans USER" 200 "$(call "$TMP/ban" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reason":"fraud"}' "http://localhost:4000/api/v1/admin/users/$USER_ID/ban")"
check "BANNED user blocked on seller endpoint" 403 "$(call "$TMP/status_banned" -H "Authorization: Bearer $USER_TOKEN" http://localhost:4000/api/v1/seller/status)"
check "BANNED user blocked on application endpoint" 403 "$(call "$TMP/app_banned" -H "Authorization: Bearer $USER_TOKEN" http://localhost:4000/api/v1/seller/application/me)"
check "ADMIN unbans USER" 200 "$(call "$TMP/unban" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/users/$USER_ID/unban")"
check "UNBANNED user allowed again" 200 "$(call "$TMP/status_unbanned" -H "Authorization: Bearer $USER_TOKEN" http://localhost:4000/api/v1/seller/status)"

check "invalid user id" 400 "$(call "$TMP/bad_uid" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/users/!!!')"
check "invalid application ObjectId" 400 "$(call "$TMP/bad_oid" -H "Authorization: Bearer $ADMIN_TOKEN" 'http://localhost:4000/api/v1/admin/sellers/applications/not-an-id')"
check "mass assignment payload rejected" 400 "$(call "$TMP/mass" -X POST -H "Authorization: Bearer $U3_TOKEN" -H 'Content-Type: application/json' -d '{"statement":"x","role":"ADMIN"}' http://localhost:4000/api/v1/seller/apply)"

check "ADMIN promotes user to seller" 200 "$(call "$TMP/promote" -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/users/$U2_ID/promote-to-seller")"
check "promoted user has seller access" 200 "$(call "$TMP/status_promoted" -H "Authorization: Bearer $U2_TOKEN" http://localhost:4000/api/v1/seller/status)"

check "ADMIN lists users" 200 "$(call "$TMP/users" -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:4000/api/v1/admin/users)"
check "ADMIN gets user by id" 200 "$(call "$TMP/user_by_id" -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:4000/api/v1/admin/users/$USER_ID")"
echo "      self-promotion role=$(jq -r --arg uid "$USER_ID" '.data.users[] | select(.id==$uid) | .role' "$TMP/users")  passwordHashExposed=$(jq -r --arg uid "$USER_ID" '.data.users[] | select(.id==$uid) | has("passwordHash")' "$TMP/users")"
check "existing sign-in still works" 200 "$(call "$TMP/signin_again" -X POST http://localhost:4000/api/auth/sign-in/email -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' -d '{"email":"user03@example.com","password":"TestPass123!"}')"

echo "--- CORS ---"
echo "untrusted headers: $(curl -sS -D - -o /dev/null -H 'Origin: http://evil.example' http://localhost:4000/health | grep -ic 'access-control-allow-origin' || true)"
echo "trusted headers:   $(curl -sS -D - -o /dev/null -H 'Origin: http://localhost:3000' http://localhost:4000/health | grep -ic 'access-control-allow-origin' || true)"

echo "--- SUMMARY: PASS=$PASS FAIL=$FAIL ---"
kill -TERM "$SERVERPID" 2>/dev/null
wait "$SERVERPID" 2>/dev/null
echo "server exit: $?"
echo "--- server log ---"
cat "$TMP/server.log"
kill -TERM "$MONGOPID" 2>/dev/null
[ "$FAIL" -eq 0 ]
