import { createAuthClient } from 'better-auth/react';
import { jwtClient } from 'better-auth/client/plugins';

import { API_URL } from '@/lib/api';

/**
 * Browser-side Better Auth client. Only public configuration is used here;
 * BETTER_AUTH_SECRET and all other backend secrets stay on the server.
 */
export const authClient = createAuthClient({
  baseURL: API_URL,
  plugins: [jwtClient()],
  fetchOptions: {
    credentials: 'include',
  },
});

export const { signIn, signUp, signOut, getSession, token, jwks } = authClient;
