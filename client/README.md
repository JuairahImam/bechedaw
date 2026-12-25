# Bechedaw Client

Next.js frontend for Bechedaw (App Router, TypeScript, Tailwind CSS).

See the [root README](../README.md) for the full stack overview, environment
variables, development workflow and deployment plan.

## Live deployment

- Frontend: https://bechedaw-client-puce.vercel.app
- Backend API: https://server-one-weld-92.vercel.app

The deployed build is configured with
`NEXT_PUBLIC_API_URL=https://server-one-weld-92.vercel.app`. The home page
renders a live API connection panel backed by `/health`, `/api/auth/ok`,
`/api/v1/categories` and `/api/v1/listings`.

## Server wiring

- `src/lib/api.ts` — `API_URL` and `apiFetch` helper (sends credentials, throws
  typed `ApiClientError` from the server's `{ error: { code, message } }` shape).
- `src/lib/auth-client.ts` — Better Auth browser client pointed at the API with
  the JWT client plugin.
- `src/components/api-status.tsx` — client component that verifies the live API
  connection on the home page.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Development server on http://localhost:3000 |
| `npm run build` | Optimized production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |

Configuration template: `.env.example` → copy to `.env.local`.
