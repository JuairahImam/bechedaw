import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';

import { env } from '../config/env.js';

const jwksUrl = new URL('/api/auth/jwks', env.betterAuthUrl);

/**
 * jose caches the remote key set and applies a cooldown after failed fetches.
 * Keys are only ever obtained from our own JWKS endpoint, never from the token.
 */
const JWKS = createRemoteJWKSet(jwksUrl, {
  cacheMaxAge: 60 * 60 * 1000,
  cooldownDuration: 30_000,
});

/** Verifies signature, issuer, audience and expiry in one step. */
export const verifyAccessToken = async (token: string): Promise<JWTPayload> => {
  const { payload } = await jwtVerify(token, JWKS, {
    issuer: env.betterAuthUrl,
    audience: env.betterAuthUrl,
  });

  return payload;
};
