import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';

import { env } from '../config/env.js';

const jwksUrl = new URL('/api/auth/jwks', env.betterAuthUrl);
const BEARER_PATTERN = /^Bearer\s+(.+)$/i;

/** Parses a Bearer header without ever logging its contents. */
export const extractBearerToken = (header: string | undefined): string | null => {
  if (!header) return null;
  const match = BEARER_PATTERN.exec(header);
  return match ? match[1] : null;
};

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
