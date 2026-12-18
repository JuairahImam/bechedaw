# Phase 04 — Database Models & Core Marketplace Foundation Report

## 1. Phase overview

This phase adds the complete marketplace data layer inside `server/` only: shared domain enums, six Mongoose models, a reusable image metadata schema, centralized idempotent index initialization, and an opt-in development-only category seeder. No CRUD, search, order processing, payment integration, AI, dashboards or frontend changes were made.

## 2. Initial architecture inspection

Before coding, the following were inspected and preserved:

- Git state: clean at `efeec3da`; branch `main`, remote `JuairahImam/bechedaw.git`.
- Single Mongoose connection in `config/database.ts` with cached promise, event handlers, redacted logging and graceful disconnect.
- Startup order in `server.ts`: `validateEnv → connectDatabase → ensureIndexes → createAuth → listen`.
- Better Auth `user` collection with server-owned `role`, `sellerStatus`, `isBanned`, `isVerified` fields and `BOOTSTRAP_ADMIN_EMAILS` hook.
- Existing models: `user` (`AuthUser`), `sellerapplications`, `auditlogs`.
- Strict TypeScript (TS 7.1.2), ESM (`"type": "module"`, `NodeNext`, explicit `.js` imports).
- Existing tests: `tests/authorization.test.sh` (Phase 03), `tests/make-expired-token.mjs`.

No existing model, collection, auth field or connection was renamed, duplicated or removed.

## 3–4. Models, collections, fields and validation

### Shared enums (`src/types/domain.ts`)

`LISTING_STATUSES` (PENDING/APPROVED/REJECTED/ARCHIVED), `LISTING_CONDITIONS` (NEW/LIKE_NEW/GOOD/FAIR), `ORDER_STATUSES` (PENDING/CONFIRMED/PROCESSING/SHIPPED/DELIVERED/CANCELLED/REJECTED), `PAYMENT_STATUSES` (PENDING/PAID/FAILED/REFUNDED/CANCELLED), `PAYMENT_PROVIDERS` (STRIPE/SSLCOMMERZ), `REVIEW_STATUSES` (PUBLISHED/HIDDEN), plus `ImageMetadata`, `ListingLocation`, `CURRENCY`, and money types.

### Category — collection `categories`

`name` (2–100, required, unique), `slug` (lowercase kebab-case, required, unique), `description` (≤500), `image` (≤2048), `parentCategory` (ObjectId → Category, nullable), `isActive` (default true), `sortOrder` (≥0), timestamps. Pre-validate hook rejects self-parenting and verifies the parent exists.

### Listing — collection `listings`

`seller` (ObjectId → AuthUser, required), `title` (5–150), `slug` (kebab-case), `description` (10–5000), `category` (ObjectId → Category, required), `price` (integer >0), `originalPrice` (optional integer ≥ price), `condition` (enum), `images` (image metadata array), `location` (division/district/area required, address optional), `status` (default PENDING), `rejectionReason`, server-owned `moderatedBy`/`moderatedAt`/`moderationNote`, `isAvailable` (default true), `viewCount` (≥0, default 0), timestamps. Pre-validate enforces `originalPrice ≥ price`.

### Review — collection `reviews`

`listing` (→ Listing), `reviewer` (→ AuthUser), `seller` (→ AuthUser), `rating` (integer 1–5), `comment` (2–2000), `status` (default PUBLISHED), timestamps. Unique `(listing, reviewer)`.

### Wishlist — collection `wishlists`

`user` (→ AuthUser), `listing` (→ Listing), timestamps. Unique `(user, listing)`.

### Order — collection `orders`

`orderNumber` (required, unique), `buyer`/`seller` (→ AuthUser), `items[]` snapshot (`listing`, `title`, `image`, `unitPrice`, `quantity`, `lineTotal`), `subtotal`, `deliveryFee`, `totalAmount`, `currency` (BDT), `deliveryAddress` subdocument, `buyerMessage`, `status` (default PENDING), `statusHistory[]`, timestamps. Pre-validate enforces `lineTotal = unitPrice × quantity`, `subtotal = Σ lineTotal`, `totalAmount = subtotal + deliveryFee`.

### Payment — collection `payments`

`order` (→ Order), `buyer`/`seller` (→ AuthUser), `provider` (STRIPE/SSLCOMMERZ), `transactionId` (required, unique), `providerTransactionId` (optional), `amount` (integer ≥0), `currency` (BDT), `status` (default PENDING), `verifiedAt`, `failureReason`, `providerResponse` with an explicit allow-list of safe fields only (`providerReference`, `status`, `amount`, `currency`, `failureCode`, `failureMessage`). Partial unique index on `order` where `status = PAID`.

### Reusable image metadata — `src/models/image.schema.ts`

`url` (required), `publicId` (optional, reserved for a future ImgBB integration), `alt`, `sortOrder` (≥0). No uploads or provider calls exist.

## 5. Relationships

```
AuthUser ──< Listings (seller)
Category ──< Listings ──< Reviews / Wishlists / OrderItem snapshots
AuthUser ──< Reviews (reviewer, seller) / Wishlists / Orders / Payments
Order ──< Payment   (one PAID payment per order)
```

## 6. Money and currency convention

All monetary values are **non-negative integers in BDT paisa** (100 paisa = 1 BDT). Currency code is always `BDT` (ISO 4217). No floats are used for money. Order item snapshots preserve historical prices so later listing edits cannot alter old orders. Client-supplied totals are never trusted; totals are recomputed and validated server-side.

## 7. Indexes and purposes

| Collection | Index | Purpose |
| --- | --- | --- |
| `user` | `role`, `sellerStatus`, `isBanned` | Authorization lookups (existing) |
| `sellerapplications` | `(userId,status)`, `(status,createdAt)`, unique partial `(userId)` where PENDING | Seller review queues; one pending application |
| `auditlogs` | `(targetId,createdAt)`, `(actorId,createdAt)` | Admin action history (existing) |
| `categories` | unique `slug`, unique `name`, `(parentCategory,sortOrder)`, `(isActive,sortOrder)` | Slug lookup, duplicate prevention, tree/menu ordering |
| `listings` | `slug`, `(status,isAvailable,createdAt)`, `(category,status,isAvailable)`, `(seller,status)`, `(price,status)`, `createdAt` | Public feed, category filters, seller dashboard, price browse |
| `reviews` | unique `(listing,reviewer)`, `(listing,status)`, `(seller,status)`, `(reviewer,createdAt)` | Duplicate prevention, moderation, seller reputation |
| `wishlists` | unique `(user,listing)`, `(user,createdAt)` | Duplicate prevention, user wishlist feed |
| `orders` | unique `orderNumber`, `(buyer,createdAt)`, `(seller,createdAt)`, `(status,createdAt)`, `(buyer,status)` | Order lookup and history |
| `payments` | unique `transactionId`, partial unique `(order)` where PAID, `(buyer,createdAt)`, `(seller,createdAt)`, `(status,createdAt)`, `(provider,status)`, `providerTransactionId` | Idempotent payments and reporting |

No text index was added: there is no search requirement yet, and avoiding it preserves the per-collection index budget for the compound indexes above.

`ensureIndexes()` calls `Model.init()` for all nine managed models once after connection. It is safe to rerun. Duplicate/conflicting legacy index definitions (codes 85/86) are logged clearly and preserved; other failures abort startup.

## 8. Seed instructions and safety

```bash
# Refuses without explicit opt-in (exit 1)
npm run seed:categories

# Development-only seed
npm run seed:categories -- --confirm
```

Safety: blocked in `production` and `staging`; requires `--confirm`; upserts by slug only; never deletes; never seeds users, passwords or admin credentials; idempotent (second run creates 0). Categories: Mobile Phones, Computers & Laptops, Home & Furniture, Fashion & Clothing, Electronics & Appliances, Vehicles, Books & Hobbies, Baby & Kids, Beauty & Personal Care, Sports & Outdoor, Tools & Garden, Others.

## 9. Files created and modified

**Created:** `types/domain.ts` (extended), `models/image.schema.ts`, `models/{category,listing,review,wishlist,order,payment}.model.ts`, `scripts/seed-categories.ts`, `tests/models.test.mjs`, `tests/models.test.sh`, `reports/PHASE_04_DATABASE_MODELS_REPORT.md`.

**Modified:** `lib/ensure-indexes.ts`, `package.json`.

No frontend or root README files changed.

## 10. Exact test commands and actual results

```bash
npm run typecheck
npm run build
npm run test:models
npm run test:auth
npm run seed:categories                      # expect refusal
npm run seed:categories -- --confirm         # development only
```

| Command | Result |
| --- | --- |
| `npm run typecheck` | PASS (no errors) |
| `npm run build` | PASS (ESM output in `dist/`) |
| `npm run test:models` | **15 tests, 15 pass, 0 fail** |
| `npm run test:auth` | **49 PASS, 0 FAIL** |
| Seed without `--confirm` | exit 1: “Refusing to seed without explicit --confirm flag.” |
| Seed with `--confirm` (development) | exit 0: 12 created, 0 updated |
| Seed rerun | exit 0: 0 created, 12 updated (idempotent) |
| Seed with `NODE_ENV=production` | exit 1: “Category seeding is disabled in production and staging.” |

Model tests covered: creation of all six models, required-field validation, invalid ObjectId refs, invalid prices, invalid originalPrice, invalid rating, duplicate category slug, duplicate wishlist, duplicate review, duplicate order number, duplicate transaction ID, order total consistency, default listing status, moderation fields, repeatable index initialization, and seed idempotency. All ran against a dedicated local MongoDB — **not Atlas**.

## 11. Authentication / authorization regression

`npm run test:auth` passed all 49 checks: Better Auth sign-up/sign-in/session/token/JWKS, JWT verification (valid/missing/invalid/expired), RBAC access, seller lifecycle, bans, invalid IDs, CORS, and graceful shutdown. The expanded `ensureIndexes()` ran at startup without errors.

## 12. Build results

TypeScript strict typecheck and production ESM build both passed. No TypeScript settings were weakened.

## 13. Git commit hash and message

This report is committed with the Phase 04 implementation. The exact hash is given in the delivery message (`git log -1 --format=%H`).

## 14. Remaining issues and risks

1. All tests used local standalone MongoDB; Atlas/replica-set behavior (transactions, index builds at scale) remains unverified.
2. No domain CRUD/search APIs exist yet — models are only validated at the data layer.
3. `originalPrice` is validated but not yet used in any pricing display or discount calculation.
4. Payment `providerResponse` uses an allow-list, but no provider integration exists to populate it.
5. Moderation fields are server-owned in the schema but no moderation API exists yet.
6. No automated data-migration/versioning strategy for changing indexes beyond `Model.init()`.

## 15. What Phase 05 should implement next

Listing creation and moderation APIs: authenticated seller-only `POST /api/v1/listings` with Zod validation, image metadata handling, slug generation, PENDING default status, and admin moderation endpoints (approve/reject with `rejectionReason`) — followed by public approved-listing browsing. This builds directly on the models and indexes added here.

## 16. Updated overall project completion

**Approximately 60%.** Phases 00–04 now cover the monorepo, MongoDB lifecycle, auth, JWT/JWKS, RBAC, seller approval, and the full marketplace data layer with indexes, validation, seed infrastructure and automated tests. Remaining: listing/moderation APIs, browsing/search, orders, payments, image hosting, Gemini AI, frontend UI, CI/CD and production deployment.
