# Phase 03 — Authorization, RBAC & Seller Approval Report

**Scope:** `server/` only. No frontend, listings, orders, payments, AI, analytics or dashboards were touched.

## 1. Architecture and role model

Three roles: `USER`, `SELLER`, `ADMIN`.

- `USER` can apply once for seller, read its own application, and use authenticated endpoints.
- `SELLER` (only with `sellerStatus = APPROVED`) can use seller-only endpoints.
- `ADMIN` can review applications, manage users, suspend/restore sellers, and promote users to seller.
- ADMIN is **never** assignable through an API; bootstrap is server-side only via `BOOTSTRAP_ADMIN_EMAILS`.

Authorization is always read from MongoDB on each request. JWT claims are used only for identity (`sub`), never for role or seller status.

Request flow:

```
JWT → verify signature/iss/aud/exp (jose + Better Auth JWKS)
    → load live user document from MongoDB
    → rejectBannedUser
    → authorize(...roles) | requireApprovedSeller
    → controller → Zod validation → service → Mongoose
    → { success: true, data } | centralized error { success: false, error }
```

## 2. User schema changes

Better Auth `user.additionalFields` was extended with **server-owned** fields:

| Field | Type | Default | `input` | Purpose |
| --- | --- | --- | --- | --- |
| `role` | `USER \| SELLER \| ADMIN` | `USER` | `false` | Authorization role |
| `sellerStatus` | `NOT_APPLIED \| PENDING \| APPROVED \| REJECTED \| SUSPENDED` | `NOT_APPLIED` | `false` | Seller lifecycle |
| `isBanned` | boolean | `false` | `false` | Ban state |
| `isVerified` | boolean | `false` | `false` | Verification flag |

`input: false` means sign-up/profile payloads cannot write these fields — verified by a test that sends `role: ADMIN`, `sellerStatus: APPROVED`, `isBanned: true` and still gets `USER`/`NOT_APPLIED`/`false`.

A server-side `databaseHooks.user.create.after` hook promotes only e-mail addresses listed in `BOOTSTRAP_ADMIN_EMAILS`. Better Auth remains the sole writer of credential fields; no duplicate user records are created.

JWT payload was narrowed with `definePayload` to `id`, `email`, `name` (plus standard `sub`/`iss`/`aud`/`exp`).

## 3. Seller application lifecycle

`NOT_APPLIED → PENDING → APPROVED → SUSPENDED → APPROVED` (restore), or `PENDING → REJECTED`.

- Applying creates one `sellerapplications` document and sets `sellerStatus = PENDING`.
- A partial unique index permits only one `PENDING` application per user; historical applications stay readable.
- Approve sets `role = SELLER`, `sellerStatus = APPROVED`, `decidedAt`, `decidedBy`, `decisionNote`.
- Reject keeps `role = USER` and sets `sellerStatus = REJECTED`.
- Suspend keeps `role = SELLER` but sets `sellerStatus = SUSPENDED` (blocks seller-only endpoints).
- Restore sets `APPROVED` and records `restoredAt`/`restoredBy`.
- Only `PENDING → APPROVED|REJECTED`, `APPROVED → SUSPENDED`, `SUSPENDED → APPROVED` are valid; others return `409 INVALID_TRANSITION`.
- Every privileged action writes an append-only `auditlogs` record.

## 4. API endpoints and access policy

| Endpoint | Access | Result |
| --- | --- | --- |
| `POST /api/v1/seller/apply` | authenticated, unbanned USER | `201`, new PENDING application |
| `GET /api/v1/seller/application/me` | authenticated, unbanned caller | `200`, own application (never another user's) |
| `GET /api/v1/seller/status` | `requireApprovedSeller` | `200`, caller's authorization state |
| `GET /api/v1/admin/sellers/applications` | ADMIN | `200`, all applications |
| `GET /api/v1/admin/sellers/applications/:id` | ADMIN | `200` / `400` / `404` |
| `PATCH /api/v1/admin/sellers/applications/:id/approve` | ADMIN, not self | `200` / `403` / `409` |
| `PATCH /api/v1/admin/sellers/applications/:id/reject` | ADMIN, not self | `200` / `403` / `409` |
| `PATCH /api/v1/admin/sellers/:id/suspend` | ADMIN, not self | `200` / `403` / `409` |
| `PATCH /api/v1/admin/sellers/:id/restore` | ADMIN | `200` / `409` |
| `GET /api/v1/admin/users` | ADMIN | `200`, safe user projections |
| `GET /api/v1/admin/users/:id` | ADMIN | `200` / `400` / `404` |
| `PATCH /api/v1/admin/users/:id/ban` | ADMIN, not self | `200` / `403` / `409` |
| `PATCH /api/v1/admin/users/:id/unban` | ADMIN | `200` / `409` |
| `PATCH /api/v1/admin/users/:id/promote-to-seller` | ADMIN | `200`, role SELLER/APPROVED |

Existing `GET /health`, `GET /health/ready`, `GET /api/v1/auth/me` and all Better Auth endpoints are unchanged.

## 5. Middleware behavior

| Middleware | Behavior |
| --- | --- |
| `authenticateJWT` | Verifies Bearer JWT with `jose`, maps identity, loads fresh DB user; `401` on missing/invalid/expired token or missing user. |
| `rejectBannedUser` | `403 USER_BANNED` when DB says banned. |
| `authorize(...roles)` | `403 FORBIDDEN` unless DB role is in the allow-list. |
| `requireApprovedSeller` | `403 SELLER_NOT_APPROVED` unless role `SELLER` **and** status `APPROVED`. |

Errors use `{ success: false, error: { message, code } }`; success uses `{ success: true, data }`.

## 6. Files created / modified

**Created:** `types/domain.ts`, `lib/http-error.ts`, `lib/transaction.ts`, `lib/async-handler.ts`, `lib/ensure-indexes.ts`, `lib/current-user.ts`, `models/{user,seller-application,audit-log}.model.ts`, `services/{user,seller,admin,audit}.service.ts`, `controllers/{seller,admin}.controller.ts`, `middlewares/authorize.ts`, `routes/{seller,admin}.routes.ts`, `validation/schemas.ts`, `tests/authorization.test.sh`, `tests/make-expired-token.mjs`, `reports/PHASE_03_AUTHORIZATION_REPORT.md`.

**Modified:** `lib/auth.ts`, `config/env.ts`, `middlewares/error.middleware.ts`, `middlewares/authenticate.ts`, `lib/jwt.ts`, `lib/ensure-indexes.ts`, `models/schema-options.ts`, `types/express.d.ts`, `routes/index.ts`, `server.ts`, `.env.example`, `package.json`.

## 7. Database indexes

- `user`: `role`, `sellerStatus`, `isBanned`.
- `sellerapplications`: `{userId, status}`, `{status, createdAt: -1}`, unique partial `{userId}` where `status = PENDING`.
- `auditlogs`: `{targetId, createdAt: -1}`, `{actorId, createdAt: -1}`.

Created at startup with `Model.init()`; no manual migration required.

## 8. Security decisions

- Server-owned fields use `input: false`; strict Zod schemas (`.strict()`) prevent mass assignment.
- Role/admin status never read from JWT or request body.
- Self-ban, self-review, self-suspend and admin-role assignment are blocked.
- All target IDs validated (24-hex) before database access; malformed IDs give `400`, not `500`.
- Transactions are used in staging/production; standalone development MongoDB runs without a session.
- No password hashes, tokens, headers or secrets are logged or returned.
- CORS keeps an explicit origin allow-list with credentials.

## 9. Exact curl examples

```bash
TOKEN="< bearer token from GET /api/auth/token >"
ADMIN="< admin bearer token >"

curl -X POST http://localhost:4000/api/v1/seller/apply \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"statement":"I sell pre-owned books"}'

curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:4000/api/v1/seller/application/me

curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:4000/api/v1/seller/status

curl -H "Authorization: Bearer $ADMIN" \
  http://localhost:4000/api/v1/admin/sellers/applications

curl -X PATCH -H "Authorization: Bearer $ADMIN" -H 'Content-Type: application/json' \
  -d '{"note":"documents verified"}' \
  http://localhost:4000/api/v1/admin/sellers/applications/<APPLICATION_ID>/approve

curl -X PATCH -H "Authorization: Bearer $ADMIN" \
  http://localhost:4000/api/v1/admin/sellers/<APPLICATION_ID>/suspend

curl -X PATCH -H "Authorization: Bearer $ADMIN" -H 'Content-Type: application/json' \
  -d '{"reason":"fraud"}' \
  http://localhost:4000/api/v1/admin/users/<USER_ID>/ban

curl -H "Authorization: Bearer $ADMIN" \
  http://localhost:4000/api/v1/admin/users
```

## 10. Test results

Automated suite: `npm run test:auth` (starts a dedicated local `mongod`, compiles server already built, real HTTP via curl). **49 PASS / 0 FAIL / 0 NOT TESTED.**

| Area | Result |
| --- | --- |
| Health + readiness + Better Auth `/ok` | PASS |
| Sign-up: USER, ADMIN bootstrap, other users | PASS |
| Self-promotion payload ignored (role stayed USER) | PASS |
| `/auth/me`: valid / missing / invalid / expired JWT | PASS |
| Expired JWT on seller route | PASS |
| USER blocked from admin endpoints | PASS |
| Apply, duplicate apply, read own application | PASS |
| PENDING / REJECTED / SUSPENDED blocked from seller route | PASS |
| APPROVED / RESTORED / promoted allowed | PASS |
| USER cannot approve; ADMIN cannot approve own application | PASS |
| Double approval, invalid transitions | PASS |
| Self-ban blocked; ban/unban and banned-user rejection | PASS |
| Invalid user id / ObjectId / mass-assignment payload | PASS |
| Admin user listing/get; no password hash exposed | PASS |
| Existing Better Auth sign-in still works | PASS |
| CORS: untrusted origin blocked, trusted origin allowed | PASS |
| Graceful SIGTERM shutdown (exit 0) | PASS |

**Manual checks:** inspected server logs for secrets/tokens (none), verified `git ls-files` has no `.env`, `node_modules`, `dist` or build artifacts, and confirmed no frontend files changed.

## 11. Build / typecheck

`npm run typecheck` — PASS. `npm run build` — PASS. `npm run test:auth` — 49/49 PASS.

## 12. Commit hash

This report is committed together with the Phase 03 implementation. The exact hash is reported in the delivery message (`git log -1 --format=%H`).

## 13. Remaining risks and blockers

1. All tests used **local standalone MongoDB**; Atlas/replica-set transaction behavior was not exercised (transactions are enabled by code for staging/production).
2. `BOOTSTRAP_ADMIN_EMAILS` is an email-based trust root: whoever controls that env value controls admin bootstrap.
3. No automated email verification (`isVerified` exists but defaults false and has no workflow yet).
4. JWTs remain valid until expiry after a ban or role change; DB authorization checks still block banned users on these endpoints, but other services must also check DB state.
5. No pagination/rate limiting on admin listing endpoints yet.
6. No Atlas connection was available, so SRV topology and transaction retries remain unverified.

## 14. Overall project completion

**Approximately 50%.** Phases 00–03 now deliver a working monorepo, MongoDB lifecycle, health/readiness, ESM Express, Better Auth + JWT/JWKS, RBAC, seller approval and user moderation with automated coverage. Remaining: marketplace listings, orders, payments, image hosting, Gemini AI, full frontend UI, CI/CD and production deployment — roughly half of the intended product surface.
