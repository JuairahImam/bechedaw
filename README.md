# Bechedaw

A community-based buy-and-sell marketplace for pre-owned products.

Bechedaw is a full-stack, production-oriented monorepo. The frontend and
backend are independent projects that can be developed, tested, built and
deployed separately.

> **Status:** Phase 01 — MongoDB Atlas data layer. Authentication, marketplace
> APIs, payments and AI features are intentionally not implemented yet.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend (`client/`) | Next.js (App Router), TypeScript, Tailwind CSS, ESLint |
| Backend (`server/`) | Node.js, Express, TypeScript, Mongoose |
| Database | MongoDB Atlas |
| Auth | Better Auth with MongoDB adapter + JWT *(planned)* |
| Validation | Zod *(planned)* |
| Integrations | Stripe or SSLCommerz, Google Gemini, Cloudinary or ImgBB *(planned)* |
| Infrastructure | GitHub Actions, Vercel (frontend), Render (backend) |

## Repository structure

```text
bechedaw/
├── client/                     # Next.js frontend (deployed on Vercel)
│   └── src/app/                # App Router pages and layouts
├── server/                     # Express API (deployed on Render)
│   └── src/
│       ├── config/
│       │   ├── env.ts          # Typed, validated environment configuration
│       │   ├── database.ts     # Single Mongoose connection + redacted logging
│       │   └── runtime.ts      # Shutdown state flag
│       ├── controllers/        # HTTP request/response adapters
│       ├── middlewares/        # Centralized error and 404 handlers
│       ├── models/             # Mongoose schemas (shared conventions only)
│       ├── routes/             # Route definitions + central router
│       ├── services/           # Business logic
│       ├── types/              # Shared TypeScript types
│       ├── app.ts              # Express app factory
│       └── server.ts           # Async startup / graceful shutdown
├── .github/workflows/          # CI/CD (added in a later phase)
├── .gitignore
└── README.md
```

There is intentionally **no root `package.json`**: workspace tooling is not
justified yet, and each application manages its own dependencies.

## Prerequisites

- Node.js **20.19+** (Node 24 recommended — Mongoose 9 requirement)
- npm **10+**
- Git
- A MongoDB Atlas account, **or** a local `mongod` for development testing

## MongoDB Atlas setup (manual — one time)

1. Create a free Atlas account at <https://www.mongodb.com/atlas>.
2. Create a project and a cluster (the free shared tier is enough to start).
3. Under **Database Access**, add a database user with a strong password and
   the `readWrite` role on your database. Save the password somewhere safe.
4. Under **Network Access**, add your current IP. For Render, allow access from
   anywhere (`0.0.0.0/0`) or use Atlas IP access lists / private endpoints.
5. Under **Database → Connect → Drivers → Node.js**, copy the connection
   string. It looks like:

   ```text
   mongodb+srv://<user>:<url-encoded-password>@<cluster-host>/?retryWrites=true&w=majority
   ```

6. Paste it into `server/.env` as `MONGODB_URI` and choose a `MONGODB_DB_NAME`
   (for example `bechedaw`). **URL-encode special characters in the password.**
7. In production, set both variables in the **Render service dashboard**
   instead of any file. Never commit a connection string.

> The backend validates both variables at startup and refuses to listen without
> a valid `mongodb://` or `mongodb+srv://` URI. Credentials are never logged.

## Getting started

### 1. Backend

```bash
cd server
npm install
cp .env.example .env       # then fill in MONGODB_URI and MONGODB_DB_NAME
npm run dev                # http://localhost:4000
```

Startup order is **validate config → connect to MongoDB → listen**. If the
database is unreachable, the process exits with a non-zero code and no HTTP
port is opened.

### 2. Frontend

```bash
cd client
npm install
cp .env.example .env.local # optional for Phase 01 defaults
npm run dev                # http://localhost:3000
```

Run the two commands in separate terminals; the applications are independent
and do not yet communicate.

## Environment variables

### Server (`server/.env`)

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | Runtime mode; one of `development`, `test`, `staging`, `production` |
| `PORT` | No | `4000` | HTTP listen port (validated) |
| `APP_NAME` | No | `Bechedaw API` | Display name in the root response |
| `MONGODB_URI` | **Yes** | — | MongoDB connection string; `mongodb://` or `mongodb+srv://` |
| `MONGODB_DB_NAME` | **Yes** | — | Explicit database name, e.g. `bechedaw` |

### Client (`client/.env.local`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | API base URL for later phases |

Copy the `.env.example` files as shown above. **Never commit** `.env`,
`.env.local` or any file containing secrets. Only the `*.env.example` templates
are versioned. Development values live in local files; production values live
in the Vercel/Render dashboards.

## Available scripts

### Backend (`server/`)

| Command | Description |
| --- | --- |
| `npm run dev` | Start with auto-reload via `tsx watch` |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run the compiled production server |
| `npm run typecheck` | Type-check without emitting files |

### Frontend (`client/`)

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Create an optimized production build |
| `npm start` | Serve the production build |
| `npm run lint` | Run ESLint |

## Health endpoints

### `GET /health` — liveness

Confirms only that the HTTP process is alive. **Never** fails because of the
database, so orchestrators can still detect a hung process.

```json
{ "status": "ok", "service": "bechedaw-server", "environment": "development", "uptimeSeconds": 12, "timestamp": "2026-12-18T12:00:00.000Z" }
```

### `GET /health/ready` — readiness

Checks the real Mongoose connection state. Returns `200` when connected and
`503` when the database is unavailable or shutdown has begun. No credentials,
hosts or driver details are exposed.

```bash
curl -i http://localhost:4000/health/ready
```

```json
{ "status": "ready", "database": "connected", "timestamp": "2026-12-18T12:00:00.000Z" }
```

```json
{ "status": "unavailable", "database": "disconnected", "timestamp": "2026-12-18T12:00:00.000Z" }
```

## Shutdown behaviour

On `SIGTERM`/`SIGINT` the server: marks readiness as unavailable, stops
accepting new connections, waits for in-flight requests, disconnects Mongoose,
then exits. Repeating a signal never triggers a second shutdown sequence, and a
10-second failsafe prevents a hung deploy.

## Development workflow

Backend features follow this order:

```text
Service → Controller → Route → Central Route Integration → Build → API Testing → Commit
```

Frontend features follow:

```text
Component/Page → API Integration → Loading/Error/Empty States → Responsive Testing → Build → Commit
```

Only one significant feature is implemented at a time.

## Git conventions

- `main` is the production branch; use feature branches for larger work.
- Commit messages use [Conventional Commits](https://www.conventionalcommits.org/):
  `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`, `ci:`.
- Never force-push and never commit secrets.

## Roadmap

- [x] Phase 00 — project initialization, health check, builds
- [x] Phase 01 — MongoDB Atlas configuration, Mongoose connection, readiness check
- [ ] Phase 02 — planned next phase (awaiting approval)
- [ ] Better Auth with JWT
- [ ] Marketplace listings APIs
- [ ] Payments, image hosting and AI assistant
- [ ] CI/CD and production deployment
