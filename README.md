# Bechedaw

A community-based buy-and-sell marketplace for pre-owned products.

Bechedaw is a full-stack, production-oriented monorepo. The frontend and
backend are independent projects that can be developed, tested, built and
deployed separately.

> **Status:** Phase 02 — Better Auth with MongoDB adapter, email/password and
> JWT verification. Marketplace roles, listings, payments and AI are still
> intentionally not implemented.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend (`client/`) | Next.js (App Router), TypeScript, Tailwind CSS, ESLint, Better Auth client |
| Backend (`server/`) | Node.js (ESM), Express, TypeScript, Mongoose, Better Auth, jose, zod, cors |
| Database | MongoDB Atlas |
| Auth | Better Auth (MongoDB adapter) + JWT plugin, verified with jose/JWKS |
| Integrations | Stripe or SSLCommerz, Google Gemini, Cloudinary or ImgBB *(planned)* |
| Infrastructure | GitHub Actions, Vercel (frontend), Render (backend) |

## Repository structure

```text
bechedaw/
├── client/                     # Next.js frontend (Vercel target)
│   └── src/
│       ├── app/                # App Router pages and layouts
│       └── lib/auth-client.ts  # Better Auth browser client
├── server/                     # Express API (Render target, ESM)
│   └── src/
│       ├── config/
│       │   ├── env.ts          # Typed, validated environment configuration
│       │   ├── database.ts     # Single Mongoose connection + redacted logging
│       │   └── runtime.ts      # Shutdown state flag
│       ├── controllers/        # HTTP request/response adapters
│       ├── lib/
│       │   ├── auth.ts         # Lazy Better Auth factory (reuses Mongoose client)
│       │   └── jwt.ts          # jose JWKS verifier
│       ├── middlewares/        # authenticate, error, 404
│       ├── models/             # Mongoose schemas (shared conventions only)
│       ├── routes/             # auth, health + central router
│       ├── services/           # Business logic
│       ├── types/              # Shared TypeScript types and Express augmentation
│       ├── app.ts              # Express app factory
│       └── server.ts           # Async startup / graceful shutdown
├── .github/workflows/          # CI/CD (added in a later phase)
└── README.md
```

There is intentionally **no root `package.json`**. The backend is **ESM**
(`"type": "module"`); all relative TypeScript imports use explicit `.js`
extensions so the compiled output runs directly under Node.js.

## Prerequisites

- Node.js **20.19+** (Node 24 recommended)
- npm **10+**
- Git
- `openssl` (to generate the auth secret)
- MongoDB Atlas account, **or** a local `mongod` for development testing

## MongoDB Atlas setup (manual — one time)

1. Create a free Atlas account at <https://www.mongodb.com/atlas>.
2. Create a project and a cluster (the free shared tier is enough to start).
3. Under **Database Access**, add a database user with `readWrite` on your
   database and a strong password.
4. Under **Network Access**, add your IP. For Render, allow `0.0.0.0/0` or use
   private endpoints.
5. Under **Database → Connect → Drivers → Node.js**, copy the connection string
   (`mongodb+srv://…`). URL-encode special characters in the password.
6. Put it in `server/.env` as `MONGODB_URI`; choose a `MONGODB_DB_NAME`.
7. In production, set database and auth variables in the **Render dashboard**,
   never in a committed file.

> The backend refuses to start if any required variable is missing or invalid.
> Credentials are never written to logs.

## Getting started

### 1. Generate an auth secret

```bash
openssl rand -base64 32
```

### 2. Backend

```bash
cd server
npm install
cp .env.example .env       # then fill in MONGODB_URI and BETTER_AUTH_SECRET
npm run dev                # http://localhost:4000
```

Startup order is **validate config → connect to MongoDB → create Better Auth
instance → listen**. The auth adapter receives the already-connected native
MongoClient, so only one connection pool exists.

### 3. Frontend

```bash
cd client
npm install
cp .env.example .env.local
npm run dev                # http://localhost:3000
```

## Environment variables

### Server (`server/.env`)

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | `development`, `test`, `staging`, `production` |
| `PORT` | No | `4000` | HTTP listen port (validated) |
| `APP_NAME` | No | `Bechedaw API` | Display name in the root response |
| `MONGODB_URI` | **Yes** | — | `mongodb://` or `mongodb+srv://` connection string |
| `MONGODB_DB_NAME` | **Yes** | — | Explicit database name |
| `BETTER_AUTH_SECRET` | **Yes** | — | At least 32 characters; never committed |
| `BETTER_AUTH_URL` | **Yes** | — | Public backend base URL, e.g. `http://localhost:4000` |
| `CLIENT_URL` | No | `http://localhost:3000` | Frontend origin |
| `TRUSTED_ORIGINS` | No | `CLIENT_URL` | Comma-separated CORS/trusted origins |

Cookie attributes are production-safe: `httpOnly` always, `secure` and
`SameSite=None` in production (cross-site Vercel → Render), `Lax` locally.
Transactions are enabled in staging/production (Atlas replica sets) and
disabled locally so a standalone `mongod` works.

### Client (`client/.env.local`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | Backend base URL for Better Auth |

No backend secret is ever exposed to the browser.

## Available scripts

### Backend (`server/`)

| Command | Description |
| --- | --- |
| `npm run dev` | Auto-reload via `tsx watch` |
| `npm run build` | Compile TypeScript to `dist/` as ESM |
| `npm start` | Run compiled `dist/server.js` |
| `npm run typecheck` | Type-check without emitting |

### Frontend (`client/`)

| Command | Description |
| --- | --- |
| `npm run dev` / `npm run build` / `npm start` | Next.js lifecycle |
| `npm run lint` | ESLint |

## API endpoints

### Health

| Endpoint | Purpose |
| --- | --- |
| `GET /health` | Liveness — independent of MongoDB |
| `GET /health/ready` | Readiness — live MongoDB ping, `200` / `503` |

### Better Auth (native endpoints)

| Endpoint | Method |
| --- | --- |
| `/api/auth/ok` | GET |
| `/api/auth/sign-up/email` | POST |
| `/api/auth/sign-in/email` | POST |
| `/api/auth/sign-out` | POST |
| `/api/auth/get-session` | GET |
| `/api/auth/token` | GET |
| `/api/auth/jwks` | GET |

### Protected

`GET /api/v1/auth/me` requires `Authorization: Bearer <JWT>`. The token is
verified against the remote JWKS using `jose` (signature, `iss`, `aud`, `exp`).
Missing/invalid/expired tokens return `401`. The response contains only `id`,
`email` and `name` — never password hashes or secrets.

## Security notes

- CORS uses an explicit origin allow-list with `credentials: true`; no wildcard
  origin is ever combined with credentials.
- The Better Auth catch-all is mounted **before** `express.json()` so the raw
  request stream is preserved.
- Authorization headers, passwords, tokens and secrets are never logged.
- Tokens are never trusted based on decoded payload alone; verification always
  happens before identity is attached to the request.

## Development workflow

Backend: `Service → Controller → Route → Central Route Integration → Build → API Testing → Commit`.

Frontend: `Component/Page → API Integration → Loading/Error/Empty States → Responsive Testing → Build → Commit`.

One significant feature at a time. Conventional Commits only. Never
force-push, never commit secrets.

## Roadmap

- [x] Phase 00 — project initialization, health check, builds
- [x] Phase 01 — MongoDB connection infrastructure, readiness check
- [x] Phase 02 — Better Auth, MongoDB adapter, JWT + JWKS verification
- [ ] Phase 03 — planned next phase (awaiting approval)
- [ ] Roles and seller approval
- [ ] Marketplace listings APIs
- [ ] Payments, image hosting and AI assistant
- [ ] CI/CD and production deployment
