# Bechedaw Client

The Next.js App Router frontend for the Bechedaw community marketplace connects to the Express API in `../server`.

## Features

- Responsive marketplace with featured listings, categories, server-side search, location and price filters, sorting and pagination
- Better Auth registration and sign-in, JWT-protected API requests, profile settings and role-aware navigation
- Buyer wishlist, cart, checkout, payment verification, order tracking and reviews
- Seller applications, moderated listing management, sales and analytics
- Admin moderation for users, sellers, listings, categories, orders, payments and reviews
- Shopping assistant backed by the server, notifications and payment receipts

## Local development

1. Install Node.js 20.9 or newer and configure the server using `../README.md`.
2. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_API_URL` to the server origin, such as `http://localhost:4000`.
3. Run `npm ci` and `npm run dev` from this directory.
4. Open http://localhost:3000.

The server must allow the client origin in its trusted origins configuration. Payment, upload and AI providers require their respective server-side settings. Keep provider secrets out of client environment variables.

## Verification

| Command | Purpose |
| --- | --- |
| `npm run build` | Create the production build |
| `npm start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npx tsc --noEmit` | Check TypeScript |

## Packages

Next.js, React, TypeScript, Tailwind CSS, Better Auth, Motion, Lucide React and Geist provide the application framework, styling, authentication, animation, icons and fonts.

## Deployment

Set `NEXT_PUBLIC_API_URL` in the client deployment environment before building. The backend must allow the deployed frontend origin and use HTTPS for cross-site session cookies. The root README contains deployment links, demo accounts and the server API reference.
