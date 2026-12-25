# Bechedaw

A community-based buy-and-sell marketplace for pre-owned products in Bangladesh.

Bechedaw is a full-stack monorepo. The `server/` workspace implements the complete
marketplace REST API (auth, listings, search, orders, payments, reviews, analytics,
notifications, AI assistant and admin moderation). The `client/` workspace is a
Next.js App Router frontend whose Better Auth client and shared API helper are
wired to the backend. It includes the marketplace, authentication, buyer and
seller workflows, admin dashboards, checkout and the shopping assistant.

## Live deployment

| Service | URL |
| --- | --- |
| Frontend (Next.js on Vercel) | https://bechedaw-client-puce.vercel.app |
| Backend API (Express serverless on Vercel) | https://server-one-weld-92.vercel.app |
| Health check | https://server-one-weld-92.vercel.app/health |
| Readiness check | https://server-one-weld-92.vercel.app/health/ready |

Both workspaces are deployed on Vercel. Configure the backend's `CLIENT_URL`
and `TRUSTED_ORIGINS` for the deployed frontend. Production listings are
created by approved sellers and reviewed by an administrator.

## Account setup

Do not commit passwords, API keys, or database credentials. Create accounts
through the application and configure administrator invitations in the
server environment. Use the provider dashboards to manage secrets.

How accounts are created:

- **Admin:** configure an invitation with a SHA-256 token hash before sign-up.
  The server requires the matching invitation code and email. Client-supplied
  roles and the legacy bootstrap email setting cannot grant administrator access.
- **Seller:** sign up with `"intendedRole": "SELLER"`, or apply from a regular
  account with `POST /api/v1/seller/apply`. The account starts with
  `role: "SELLER"` and `sellerStatus: "PENDING"` until an admin approves the
  application.
- **Buyer:** standard sign-up (`intendedRole: "BUYER"` or omitted) creates a
  `role: "USER"` account.

## Features

- **Authentication & RBAC** — Better Auth email/password auth backed by MongoDB,
  short-lived JWTs verified with `jose` against the JWKS endpoint, role guards
  (`USER`, `SELLER`, `ADMIN`), banned-user rejection, rate limiting and
  server-owned role/sellerStatus fields.
- **Profiles & seller onboarding** — editable profile (name, phone, address,
  profile image, business info), seller application workflow
  (`NOT_APPLIED → PENDING → APPROVED/REJECTED → SUSPENDED`), admin approval,
  suspension and restoration with audit logs and notifications.
- **Listings & moderation** — seller listing create/edit/archive, image
  metadata, stock and availability; every new or edited listing is queued as
  `PENDING` for admin moderation (approve, reject, feature, remove).
- **Advanced search & discovery** — keyword search, category id/slug filter,
  condition, price range (`minPrice`/`maxPrice` in paisa), division/district/area,
  featured flag, sorting (`newest`, `oldest`, `price_asc`, `price_desc`,
  `popular`) and pagination.
- **Categories** — 12 seeded categories with id/slug lookup; admin CRUD.
- **Wishlist** — add, remove, clear and list saved listings.
- **Orders** — multi-item checkout from approved listings with stock
  decrement, delivery fee calculation (BDT 60 / 6000 paisa inside Dhaka,
  BDT 120 / 12000 paisa elsewhere), status lifecycle
  (`PENDING → CONFIRMED → PROCESSING → SHIPPED → DELIVERED`, plus `CANCELLED`
  and `REJECTED`), seller shipment updates and admin order management.
- **Payments** — Stripe Checkout session + signed webhook verification, and
  SSLCommerz session initialization + validator API verification for GET
  redirect callbacks and POST IPN callbacks; idempotent payment completion,
  receipt numbers, buyer/seller payment history and admin refunds.
- **Reviews & trust score** — one verified review per delivered order (1–5
  stars + comment), seller trust score aggregation, admin review moderation
  (`PUBLISHED`/`HIDDEN`).
- **Analytics** — MongoDB aggregation pipelines for user, seller and admin
  dashboards: listing/order/payment totals, monthly trends, category and status
  breakdowns, seller approval trends, top listings/sellers and top spending
  buyers. `sold` counts distinct listings purchased in `PAID` orders.
- **AI shopping assistant** — Google Gemini (optional) grounded with catalog
  search results, with a deterministic catalog fallback and FAQ answers when
  Gemini is unavailable. Endpoint is rate-limited.
- **Notifications** — in-app notifications for seller/order/moderation events
  with unread filter, mark-read, mark-all-read and delete.
- **Uploads** — authenticated multipart image and document uploads (Cloudinary
  preferred, ImgBB fallback). Images: JPEG/PNG/WebP/GIF up to 5 MB; documents:
  PDF + images up to 10 MB. Returns `503 UPLOAD_NOT_CONFIGURED` until a provider
  key is configured.
- **Admin management** — paginated/searchable users, sellers, seller
  applications, listings, orders, transactions and reviews; user ban/unban and
  promote-to-seller; category CRUD; seller overview.

## Technology stack

| Layer | Technologies / npm packages |
| --- | --- |
| Client (`client/`) | Next.js `16.5.3` (App Router), React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3`, Better Auth `^1.7.30` browser client, ESLint `10` |
| Server (`server/`) | Node.js 20.9+ (ESM), Express `^4.22.3`, TypeScript `^7.1.2`, Mongoose `^9.13.6`, MongoDB driver `^7.9.1`, Better Auth `^1.7.30`, `@better-auth/mongo-adapter`, `jose`, `zod`, `multer`, `cors`, `dotenv` |
| Server dev tooling | `tsx`, `typescript`, `@types/node`, `@types/express`, `@types/cors`, `@types/multer` |
| Database | MongoDB Atlas (or local `mongod` for development/tests) |
| Integrations | Stripe (optional), SSLCommerz (optional), Google Gemini (optional), Cloudinary or ImgBB (optional) |
| Infrastructure | Vercel (serverless API with `api/index.mjs` + `vercel.json`), GitHub Actions CI/CD, GitHub repository |

Run `cat server/package.json` and `cat client/package.json` for the exact
dependency versions.

## Repository structure

```text
bechedaw/
├── client/                          # Next.js App Router frontend (Vercel)
│   ├── src/
│   │   ├── app/                     # Marketplace routes, layouts and global styles
│   │   └── lib/auth-client.ts       # Better Auth browser client + JWT plugin
│   ├── .env.example
│   └── package.json
├── server/                          # Express API (Vercel serverless)
│   ├── api/index.mjs                # Vercel function entrypoint
│   ├── src/
│   │   ├── config/                  # env validation, DB connection, runtime state
│   │   ├── controllers/             # HTTP request/response adapters
│   │   ├── lib/                     # Better Auth, JWT/JWKS, errors, pagination, transactions
│   │   ├── middlewares/             # JWT auth, RBAC, bans, rate limits, errors, 404
│   │   ├── models/                  # Mongoose schemas and indexes
│   │   ├── routes/                  # Feature routers + central API router
│   │   ├── scripts/                 # Category seeding
│   │   ├── services/                # Business logic (listings, orders, payments, AI, uploads…)
│   │   ├── types/                   # Shared domain types + Express augmentation
│   │   ├── validation/              # Zod request schemas
│   │   ├── app.ts                   # Express app factory (CORS, headers, routes)
│   │   ├── server.ts                # Local async startup / graceful shutdown
│   │   └── vercel.ts                # Cached serverless app handler
│   ├── tests/                       # End-to-end shell tests + model tests
│   ├── .env.example
│   ├── vercel.json
│   └── package.json
├── .github/workflows/deploy-server.yml  # Typecheck, build and deploy API to Vercel
├── .gitignore                       # Ignores env files, build outputs, .vercel
└── README.md
```

There is no root `package.json`; `client/` and `server/` are independent
projects. The server is ESM (`"type": "module"`) and relative TypeScript imports
use `.js` extensions so compiled output runs directly on Node.js.

## Database collections

Ten domain collections plus Better Auth's own auth collections in the same
database:

| Collection | Purpose |
| --- | --- |
| `user` | Better Auth user records extended with marketplace fields (`role`, `sellerStatus`, `isBanned`, `isVerified`, profile/business fields) |
| `categories` | Listing categories with unique slugs, sort order and active flag |
| `listings` | Seller listings with price in paisa, images, location, condition, stock, availability, moderation and feature flags |
| `wishlists` | One saved-listings list per user |
| `orders` | Buyer orders with item snapshots, delivery address, delivery fee and totals |
| `payments` | Payment attempts/transactions for Stripe and SSLCommerz with provider references and safe response snapshots |
| `reviews` | Verified order reviews with rating, moderation status and seller trust inputs |
| `sellerapplications` | Seller onboarding applications and moderation/audit metadata |
| `notifications` | In-app user notifications (order, seller, moderation) |
| `auditlogs` | Admin and moderation audit trail |

Better Auth also manages its own collections (e.g. sessions/accounts) using the
shared Mongoose connection.

### Domain conventions

- **Money:** all amounts are stored and returned as integer **BDT paisa**
  (`100 paisa = 1 BDT`). Never send decimal taka values.
- **Delivery fee:** `6000` paisa for `division: "Dhaka"`, `12000` paisa
  elsewhere.
- **Listing conditions:** `NEW`, `LIKE_NEW`, `GOOD`, `FAIR`.
- **Listing statuses:** `PENDING`, `APPROVED`, `REJECTED`, `ARCHIVED`.
- **Order statuses:** `PENDING`, `CONFIRMED`, `PROCESSING`, `SHIPPED`,
  `DELIVERED`, `CANCELLED`, `REJECTED`.
- **Payment providers:** `STRIPE`, `SSLCOMMERZ`.
- **Payment statuses:** `PENDING`, `PAID`, `FAILED`, `REFUNDED`, `CANCELLED`.
- **Review statuses:** `PUBLISHED`, `HIDDEN`.

## API reference

Base paths: `/health`, `/api/auth/*`, `/api/v1/*`. Responses use the shape
`{ "success": true, "data": ... }`; errors use
`{ "success": false, "error": { "code": "...", "message": "..." } }`.

Protected routes expect `Authorization: Bearer <JWT>` where the JWT is obtained
from `GET /api/auth/token` after sign-in. Missing/invalid/expired tokens return
`401`; insufficient role or unapproved seller returns `403`.

### Health

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/health` | Public | Liveness check (independent of MongoDB) |
| GET | `/health/ready` | Public | Readiness check with live MongoDB ping (`200`/`503`) |

### Authentication

Better Auth native endpoints (mounted before `express.json()` so the raw stream
is preserved):

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/auth/ok` | Auth service health |
| POST | `/api/auth/sign-up/email` | Register with name/email/password; optional `intendedRole: "BUYER" \| "SELLER"` |
| POST | `/api/auth/sign-in/email` | Sign in |
| POST | `/api/auth/sign-out` | Sign out |
| GET | `/api/auth/get-session` | Current Better Auth session |
| GET | `/api/auth/token` | Short-lived JWT for API authorization |
| GET | `/api/auth/jwks` | Public JWKS used to verify JWTs |

Marketplace auth endpoint:

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/auth/me` | Authenticated | Safe identity (`id`, `email`, `name`, `role`, `sellerStatus`, flags) |

### Profile (`/api/v1/me`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/me/profile` | Authenticated | Get own safe profile |
| PATCH | `/api/v1/me/profile` | Authenticated | Update `name`, `profileImage`, `phone`, `address`, `businessName`, `businessDescription` |

### Seller onboarding (`/api/v1/seller`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| POST | `/api/v1/seller/apply` | Authenticated | Apply as seller (`statement`, `businessName`, `businessDescription`, `nidOrDocument` optional); promotes `USER` to `SELLER` with `PENDING` |
| GET | `/api/v1/seller/application/me` | Authenticated | Get own latest application |
| GET | `/api/v1/seller/status` | Approved seller | Seller status and summary |

### Categories (`/api/v1/categories`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/categories` | Public | List active categories |
| GET | `/api/v1/categories/slug/:slug` | Public | Get category by slug |
| GET | `/api/v1/categories/:id` | Public | Get category by id |

Admin CRUD: `GET|POST /api/v1/admin/categories`,
`PATCH|DELETE /api/v1/admin/categories/:id`.

### Listings

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/listings` | Public | Search/filter/sort approved listings (see query params below) |
| GET | `/api/v1/listings/stats` | Public | Public listing statistics |
| GET | `/api/v1/listings/:id` | Public | Get an approved listing (increments view count) |
| GET | `/api/v1/listings/my` | Approved seller | List own listings (any status) |
| GET | `/api/v1/listings/my/:id` | Approved seller | Get own listing |
| POST | `/api/v1/listings` | Approved seller | Create listing (starts `PENDING`) |
| PATCH | `/api/v1/listings/:id` | Approved seller | Edit own listing (returns to `PENDING`) |
| DELETE | `/api/v1/listings/:id` | Approved seller | Archive own listing |

`GET /api/v1/listings` query parameters:

- `search`, `category` (id or slug), `condition`
- `minPrice`, `maxPrice` (integer paisa)
- `division`, `district`, `area`, `featured` (`true`/`false`)
- `sort`: `newest` (default), `oldest`, `price_asc`, `price_desc`, `popular`
- `page`, `limit` (max 50)

Create/update body fields (strict whitelist): `title`, `description`, `category`,
`price`, `originalPrice`, `condition`, `images` (array of
`{ url, publicId?, alt?, sortOrder }`, max 20), `location`
(`{ division, district, area, address? }`), `isAvailable`, `stockQuantity`.

### Wishlist (`/api/v1/wishlist`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/wishlist` | Authenticated | List saved listings |
| POST | `/api/v1/wishlist/:listingId` | Authenticated | Save a listing |
| DELETE | `/api/v1/wishlist/:listingId` | Authenticated | Remove a saved listing |
| DELETE | `/api/v1/wishlist` | Authenticated | Clear wishlist |

### Orders (`/api/v1/orders`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| POST | `/api/v1/orders` | Authenticated | Create order from `items: [{ listingId, quantity }]` + `deliveryAddress` |
| GET | `/api/v1/orders/my` | Authenticated | Buyer's orders (filter `status`, `paymentStatus`, pagination) |
| GET | `/api/v1/orders/sales` | Approved seller | Seller's incoming orders |
| GET | `/api/v1/orders/:id` | Order participant / admin | Order detail |
| PATCH | `/api/v1/orders/:id/cancel` | Buyer/seller rules | Cancel an eligible order |
| PATCH | `/api/v1/orders/:id/ship` | Approved seller | Mark order `SHIPPED` |
| PATCH | `/api/v1/orders/:id/deliver` | Buyer/seller rules | Mark order `DELIVERED` |
| PATCH | `/api/v1/orders/:id/status` | Role-based | Update order status with optional `note` |

### Payments (`/api/v1/payments`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| POST | `/api/v1/payments/stripe/webhook` | Stripe signature | Raw-body Stripe webhook; verifies signature and completes payment |
| GET/POST | `/api/v1/payments/sslcommerz/callback` | Provider callback | Handles redirect query params (`?outcome=success\|fail\|cancel`) and POST IPN; validates successful payments via SSLCommerz validator API |
| POST | `/api/v1/payments/initiate` | Authenticated buyer | Create Stripe Checkout session or SSLCommerz session for an order (`{ orderId, provider }`) |
| POST | `/api/v1/payments/stripe/verify` | Authenticated buyer | Verify a Stripe Checkout session by `sessionId` |
| GET | `/api/v1/payments/my` | Authenticated | Buyer's payment history |
| GET | `/api/v1/payments/seller` | Approved seller | Seller's payment history |
| GET | `/api/v1/payments/order/:orderId` | Order participant | Payments for an order |
| GET | `/api/v1/payments/:id/receipt` | Owner/admin | Receipt for a payment |

### Reviews (`/api/v1/reviews`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/reviews/testimonials` | Public | Published testimonials |
| GET | `/api/v1/reviews/listing/:listingId` | Public | Published reviews for a listing |
| GET | `/api/v1/reviews/seller/:sellerId` | Public | Published reviews for a seller |
| GET | `/api/v1/reviews/my` | Authenticated | Own reviews |
| POST | `/api/v1/reviews` | Authenticated | Create verified review (`orderId`, optional `listingId`, `rating` 1–5, `comment`) |
| PATCH | `/api/v1/reviews/:id` | Review author | Edit own review |
| DELETE | `/api/v1/reviews/:id` | Review author | Delete own review |

### Analytics (`/api/v1/analytics`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/analytics/user` | Authenticated | Buyer dashboard aggregates (orders, spending, wishlist, activity) |
| GET | `/api/v1/analytics/seller` | Approved seller | Seller aggregates (listings, views, paid sold count, revenue, recent orders, trends) |
| GET | `/api/v1/analytics/admin` | Admin | Platform aggregates (users, sellers, listings, orders, revenue, monthly trends, top listings/sellers/buyers) |

`GET /api/v1/admin/analytics` is an admin alias of the admin analytics endpoint.

### AI assistant (`/api/v1/assistant`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| POST | `/api/v1/assistant/chat` | Public (rate-limited: 20 req/min) | Body `{ "message": "..." }`; returns `reply`, `mode` (`gemini` or `catalog_fallback`), `exactMatch`, `recommendedListings`, `suggestedCategories` |

Uses `GEMINI_API_KEY` when set to answer with catalog context. When Gemini is
not configured or fails, the server returns grounded catalog matches and
deterministic FAQ answers (selling/approval, payments, delivery fees, refunds,
reviews, wishlist, listing moderation, account registration).

### Notifications (`/api/v1/notifications`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/notifications` | Authenticated | List own notifications (`page`, `limit`, `unreadOnly=true\|false`) |
| PATCH | `/api/v1/notifications/read-all` | Authenticated | Mark all as read |
| PATCH | `/api/v1/notifications/:id/read` | Authenticated | Mark one as read |
| DELETE | `/api/v1/notifications/:id` | Authenticated | Delete one |

### Uploads (`/api/v1/uploads`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| POST | `/api/v1/uploads/image` | Authenticated (not banned) | Multipart field `file`; JPEG/PNG/WebP/GIF up to 5 MB |
| POST | `/api/v1/uploads/document` | Authenticated (not banned) | Multipart field `file`; PDF or image up to 10 MB |

Returns `201` with `{ upload: { url, publicId?, provider, kind, originalName, mimeType, size } }`.
Provider selection: `UPLOAD_PROVIDER=auto` uses Cloudinary when all Cloudinary
variables are set, otherwise ImgBB; `cloudinary` or `imgbb` forces one. ImgBB
supports images only, so Cloudinary is required for PDF uploads. If no provider
is configured the endpoint returns `503` with code `UPLOAD_NOT_CONFIGURED`.
Files are processed in memory (`multer.memoryStorage()`) and sent directly to
the provider; nothing is written to local disk.

### Admin (`/api/v1/admin`) — all require `ADMIN` JWT

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/v1/admin/sellers` | List sellers (`page`, `limit`, `search`, `status`) |
| GET | `/api/v1/admin/sellers/applications` | List applications (`page`, `limit`, `search`, `status`); response includes `applications` and `pagination` |
| GET | `/api/v1/admin/sellers/applications/:id` | Get application |
| PATCH | `/api/v1/admin/sellers/applications/:id/approve` | Approve pending application (`note` optional) |
| PATCH | `/api/v1/admin/sellers/applications/:id/reject` | Reject pending application (`note` optional) |
| PATCH | `/api/v1/admin/sellers/:id/suspend` | Suspend an approved seller (`:id` is seller `userId`; legacy application `_id` also resolved) |
| PATCH | `/api/v1/admin/sellers/:id/restore` | Restore a suspended seller (`:id` is seller `userId`; legacy application `_id` also resolved) |
| GET | `/api/v1/admin/sellers/:id/overview` | Seller overview (`:id` is seller `userId`) |
| GET | `/api/v1/admin/users` | List users (`page`, `limit`, `search`, `role`, `sellerStatus`); response includes `users` and `pagination` |
| GET | `/api/v1/admin/users/:id` | Get user |
| PATCH | `/api/v1/admin/users/:id/ban` | Ban user (`reason` optional) |
| PATCH | `/api/v1/admin/users/:id/unban` | Unban user |
| PATCH | `/api/v1/admin/users/:id/promote-to-seller` | Promote user to seller |
| GET | `/api/v1/admin/listings` | Moderation list (`page`, `limit`, `status`, `search`, `category`, `condition`, `seller`, `sort`) |
| GET | `/api/v1/admin/listings/:id` | Listing detail |
| PATCH | `/api/v1/admin/listings/:id/approve` | Approve pending listing (`note` optional) |
| PATCH | `/api/v1/admin/listings/:id/reject` | Reject listing (`{ reason }`, 5–500 chars, required) |
| PATCH | `/api/v1/admin/listings/:id/feature` | Set featured flag (`{ isFeatured: boolean }`) |
| DELETE | `/api/v1/admin/listings/:id` | Remove listing (`note` optional) |
| GET | `/api/v1/admin/orders` | List orders (`page`, `limit`, `status`, `paymentStatus`, `search`, `from`, `to`) |
| GET | `/api/v1/admin/orders/:id` | Order detail |
| PATCH | `/api/v1/admin/orders/:id/status` | Update order status |
| PATCH | `/api/v1/admin/orders/:id/refund` | Refund order and restore listing stock |
| GET | `/api/v1/admin/transactions` | List payments (`page`, `limit`, `status`, `provider`, `search` by transaction id/order/buyer/seller, `from`, `to`) |
| GET | `/api/v1/admin/transactions/:id` | Payment detail |
| POST | `/api/v1/admin/transactions/:id/refund` | Refund payment (`note` optional) |
| GET | `/api/v1/admin/reviews` | List reviews (`page`, `limit`, `status`, `rating`, `search`) |
| PATCH | `/api/v1/admin/reviews/:id/status` | Moderate review (`PUBLISHED`/`HIDDEN`, `note` optional) |
| DELETE | `/api/v1/admin/reviews/:id` | Delete review |
| GET | `/api/v1/admin/categories` | List all categories |
| POST | `/api/v1/admin/categories` | Create category |
| PATCH | `/api/v1/admin/categories/:id` | Update category |
| DELETE | `/api/v1/admin/categories/:id` | Delete/disable category |
| GET | `/api/v1/admin/analytics` | Admin analytics (alias) |

## Environment variables

### Server (`server/.env` locally; Vercel Project Settings in production)

Never commit real env files. `server/.env.example` is the safe template.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | `development`, `test`, `staging` or `production` |
| `PORT` | No | `4000` | Local HTTP port (validated 1–65535) |
| `APP_NAME` | No | `Bechedaw API` | Name returned by root endpoint |
| `MONGODB_URI` | **Yes** | — | `mongodb://` or `mongodb+srv://` connection string |
| `MONGODB_DB_NAME` | **Yes** | — | Explicit database name (`[A-Za-z0-9_-]+`) |
| `BETTER_AUTH_SECRET` | **Yes** | — | At least 32 characters; generate with `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | **Yes** | — | Public API base URL (no trailing slash), e.g. `http://localhost:4000` or deployed API URL |
| `CLIENT_URL` | No | `http://localhost:3000` | Frontend URL used for redirects/trusted origins |
| `TRUSTED_ORIGINS` | No | `CLIENT_URL` | Comma-separated allowed CORS/trusted origins |
| `ADMIN_ENROLLMENT_EMAIL` | No | empty | Email permitted to enroll with the matching code |
| `ADMIN_ENROLLMENT_TOKEN_HASH` | No | empty | SHA-256 hex digest of the invitation code |
| `ADMIN_ENROLLMENT_INVITATIONS` | No | empty | JSON map of email addresses to SHA-256 hex digests |
| `STRIPE_SECRET_KEY` | No | empty | Stripe secret key (`503` on initiate when unset) |
| `STRIPE_WEBHOOK_SECRET` | No | empty | Stripe webhook signing secret |
| `SSLCOMMERZ_STORE_ID` | No | empty | SSLCommerz store id (`503` on initiate when unset) |
| `SSLCOMMERZ_STORE_PASSWORD` | No | empty | SSLCommerz store password |
| `SSLCOMMERZ_IS_LIVE` | No | `false` | `true` for production gateway; sandbox when false |
| `GEMINI_API_KEY` | No | empty | Google Gemini API key; deterministic fallback when unset |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Gemini model identifier |
| `UPLOAD_PROVIDER` | No | `auto` | `auto`, `cloudinary` or `imgbb` |
| `CLOUDINARY_CLOUD_NAME` | No | empty | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | No | empty | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | No | empty | Cloudinary API secret (server-only) |
| `IMGBB_API_KEY` | No | empty | ImgBB API key (images only) |

Validation fails fast at startup if required values are missing/invalid.
Transactions are enabled in staging/production (Atlas replica set) and disabled
locally so standalone `mongod` works.

### Client (`client/.env.local`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | Public backend base URL for Better Auth and REST calls |

No backend secret is exposed to the browser.

## Local setup

### Prerequisites

- Node.js **20.9+** (Node 22/24 recommended)
- npm **10+**
- Git
- `openssl`
- MongoDB Atlas account, or local `mongod` for development/tests

### 1. Clone and configure

```bash
git clone <repository-url> bechedaw
cd bechedaw

# Server env
cd server
cp .env.example .env
# Fill MONGODB_URI, MONGODB_DB_NAME, BETTER_AUTH_SECRET,
# BETTER_AUTH_URL=http://localhost:4000, CLIENT_URL=http://localhost:3000
# Optional: Stripe, SSLCommerz, Gemini, Cloudinary/ImgBB keys

# Client env (from repo root)
cd ../client
cp .env.example .env.local
# NEXT_PUBLIC_API_URL=http://localhost:4000
```

### 2. Install and run the server

```bash
cd server
npm install
npm run dev          # http://localhost:4000
```

Startup order: **validate config → connect to MongoDB → ensure indexes →
create Better Auth instance → listen**.

### 3. Seed categories (development)

Requires a local/dev database, `NODE_ENV` not `production`/`staging`, and the
explicit `--confirm` flag:

```bash
cd server
npm run seed:categories -- --confirm
```

The seed is idempotent (upsert by slug) and never creates users or credentials.

### 4. Install and run the client

```bash
cd client
npm install
npm run dev          # http://localhost:3000
```

### Creating an administrator

Generate a random invitation code privately with `CODE=$(openssl rand -hex 32)`.
Compute its SHA-256 hex digest with `printf %s "$CODE" | shasum -a 256`.
Set `ADMIN_ENROLLMENT_EMAIL` and `ADMIN_ENROLLMENT_TOKEN_HASH` on the server.
Sign up with that email and the code in the administrator invitation field.
Invitation codes must contain at least 32 characters.
Remove the invitation environment variables and redeploy after enrollment.
For multiple invitations, use `ADMIN_ENROLLMENT_INVITATIONS` with a JSON
email-to-hash map. Treat invitation codes as secrets.

The legacy `BOOTSTRAP_ADMIN_EMAILS` variable is ignored. Existing accounts
retain their roles. Rotate any credentials previously committed or shared.


## Build & scripts

### Server (`server/`)

| Command | Description |
| --- | --- |
| `npm run dev` | Auto-reload via `tsx watch src/server.ts` |
| `npm run build` | Compile TypeScript to `dist/` (ESM) |
| `npm start` | Run compiled `dist/server.js` locally |
| `npm run typecheck` | Type-check without emitting |
| `npm run seed:categories -- --confirm` | Upsert the 12 starter categories in non-production |

### Client (`client/`)

| Command | Description |
| --- | --- |
| `npm run dev` | Next.js development server |
| `npm run build` | Production build |
| `npm start` | Start production server |
| `npm run lint` | ESLint |

## Testing

The server has 14 end-to-end/domain test suites covering authorization, models,
listings, search, profile/seller onboarding, categories, wishlist, orders,
payments, reviews, analytics, assistant, admin operations and uploads. The
shell suites start isolated local `mongod` instances on dedicated ports, run the
compiled server on port 4000, exercise the HTTP API with `curl`/`jq`, and clean
up. They require `mongod`, `jq`, `curl`, `openssl` and a completed
`npm run build`; run them sequentially because they share port 4000.

```bash
cd server
npm run build
npm run test:auth
npm run test:models
npm run test:listings
npm run test:search
npm run test:profile
npm run test:categories
npm run test:wishlist
npm run test:orders
npm run test:payments
npm run test:reviews
npm run test:analytics
npm run test:assistant
npm run test:admin
npm run test:uploads
```

What the newer suites verify:

- **admin** — seller signup role/status, application search/pagination,
  admin seller list, suspend/restore by `userId`, user search/filter/pagination,
  moderation filters/sorting, transaction search/date ranges, analytics `sold`
  accuracy.
- **uploads** — auth enforcement, multipart field validation, unsupported file
  types, and `UPLOAD_NOT_CONFIGURED` behavior when no provider is configured.
- **assistant** — input validation, grounded catalog search/fallback, response
  privacy, and deterministic FAQ answers.
- **payments** — Stripe webhook signature verification and idempotency, payment
  history/receipts, SSLCommerz GET query callbacks, admin refunds.

## Deployment

### Backend (Vercel serverless)

The repository includes `server/vercel.json`, `server/api/index.mjs` and
`server/src/vercel.ts` (cached app bootstrap per warm instance). The GitHub
Actions workflow `.github/workflows/deploy-server.yml` runs on pushes to `main`
that touch `server/`:

1. `npm ci`, `npm run typecheck`, `npm run build` (Node 22)
2. `vercel pull --yes --environment=production`
3. `vercel build --prod`
4. `vercel deploy --prebuilt --prod`

Required GitHub Actions secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID`,
`VERCEL_PROJECT_ID`. Required Vercel production env vars: `MONGODB_URI`,
`MONGODB_DB_NAME`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (deployed API URL),
`CLIENT_URL` and `TRUSTED_ORIGINS` (deployed frontend URL, comma-separated),
plus optional administrator invitation and payment/Gemini/Cloudinary keys.

For Stripe, configure the webhook endpoint at
`https://<API-DOMAIN>/api/v1/payments/stripe/webhook` and set
`STRIPE_WEBHOOK_SECRET`. For SSLCommerz, set the store credentials and use
`BETTER_AUTH_URL=https://<API-DOMAIN>` so callback URLs resolve to
`https://<API-DOMAIN>/api/v1/payments/sslcommerz/callback`.

### Frontend (Vercel)

The Next.js client is deployed at
https://bechedaw-client-puce.vercel.app (Vercel project `bechedaw-client`, Root
Directory `client`, production branch `main`). Its build-time environment
variable is:

- `NEXT_PUBLIC_API_URL=https://server-one-weld-92.vercel.app`

`client/src/lib/api.ts` builds REST requests against this URL (sending
credentials and surfacing `{ error: { code, message } }`), and
`client/src/lib/auth-client.ts` points the Better Auth browser client at the
same URL. The API allows the frontend origin through `CLIENT_URL` /
`TRUSTED_ORIGINS` (no wildcard with credentials) and both use HTTPS so the
`SameSite=None; Secure` auth cookies work cross-site.

For local development copy `client/.env.example` to `client/.env.local` and use
`NEXT_PUBLIC_API_URL=http://localhost:4000` with the local server (already in
the API's default trusted origins), or the live API URL. Pushes to `main` deploy
the client through the connected Vercel project; when deploying manually with
the Vercel CLI, run from the repository root with the `bechedaw-client` project
linked so the configured Root Directory (`client`) resolves correctly.

### Production checklist

- Frontend: keep `NEXT_PUBLIC_API_URL` pointed
  at the live API.
- Keep `BETTER_AUTH_URL` set to the live API URL and `CLIENT_URL` /
  `TRUSTED_ORIGINS` set to the deployed frontend origin(s) plus
  `http://localhost:3000` for local dev; redeploy the server after any origin
  change.
- Keep the Vercel server project's Framework Preset as **Other** (not Express)
  so Vercel builds only the custom `api/index.mjs` function; the empty
  `server/public/` placeholder satisfies Vercel's static output check. The
  Express preset auto-generates a broken extra root function for `src/app.ts`.
- Use a strong `BETTER_AUTH_SECRET` (≥32 chars) and keep all secrets in Vercel
  env vars (never committed; `.env*` is gitignored except `.env.example`).
- Provide Cloudinary keys (recommended for images + PDFs) or ImgBB key for
  uploads; until then upload endpoints return `503 UPLOAD_NOT_CONFIGURED`.
- Provide payment provider keys/webhook secrets for live checkout flows; until
  then `initiate` returns `503 PAYMENT_GATEWAY_NOT_CONFIGURED`.
- Remove administrator invitation settings after enrollment.
- MongoDB Atlas: allow Vercel egress (or `0.0.0.0/0` as appropriate) and use a
  dedicated least-privilege database user.

## Security notes

- CORS uses an explicit allow-list with `credentials: true`; never a wildcard.
- The Better Auth catch-all is mounted before `express.json()`; the Stripe
  webhook uses a raw body for HMAC verification before JSON parsing.
- JWTs are verified against remote JWKS with `jose` (signature, issuer,
  audience, expiry) before identity is attached to requests.
- Zod schemas are strict on request bodies/query params; server-owned fields
  (`role`, `sellerStatus`, `isBanned`, `isVerified`, moderation fields) cannot
  be mass-assigned by clients.
- Banned users are rejected from protected routes by middleware.
- Rate limits protect assistant chat, payment initiation, uploads and auth-
  adjacent flows; `trust proxy` is set for Vercel/proxy deployments.
- Security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: no-referrer`) are set on all responses.
- Passwords, secrets, tokens, authorization headers and raw provider responses
  are never logged or returned; payment responses are stored only as safe
  snapshots.

## Development workflow

Server: `Service → Controller → Route → Central Route Integration → Build → API Testing → Commit`.

Conventional Commits only. Never force-push or commit secrets. Existing
uncommitted `.gitignore` additions (`.vercel`, `.env*.local`) keep local Vercel
link metadata out of git.

### Verification and private documents

Run `npm --prefix server run test:workflow` with `mongod` on PATH or set
`MONGOD_BIN` to its executable. The test starts a temporary replica set and
uses a test-only Stripe mock. It does not contact payment providers.

New seller document uploads are encrypted in MongoDB and downloaded through
an admin-only endpoint. The encryption key is derived from
`BETTER_AUTH_SECRET`. Plan re-encryption before rotating that secret, and
define a retention policy for identity documents. Legacy external document
links retain their original access settings.

Configure sandbox provider credentials and webhook secrets before testing
real checkout and refunds. A gateway timeout or uncertain refund can require
manual provider reconciliation. Check the provider record before attempting
another payment or refund. Gemini and image upload providers also require
their respective server environment variables.
