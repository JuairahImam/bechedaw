import { createAuthClient } from 'better-auth/react';
import { jwtClient } from 'better-auth/client/plugins';

const baseURL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

/**
 * Browser-side Better Auth client. Only public configuration is used here;
 * BETTER_AUTH_SECRET and all other backend secrets stay on the server.
 */
export const authClient = createAuthClient({
  baseURL,
  plugins: [jwtClient()],
  fetchOptions: {
    credentials: 'include',
  },
});

export const { signIn, signUp, signOut, getSession, token, jwks } = authClient;
