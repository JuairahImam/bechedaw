import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';

import { env } from '../config/env.js';

const BEARER_PATTERN = /^Bearer\s+(.+)$/i;

/** Parses a Bearer header without ever logging its contents. */
export const extractBearerToken = (header: string | undefined): string | null => {
  if (!header) return null;
  const match = BEARER_PATTERN.exec(header);
  return match ? match[1] : null;
};

let cachedJwks: ReturnType<typeof createRemoteJWKSet> | null = null;

/**
 * jose caches the remote key set and applies a cooldown after failed fetches.
 * Lazily created so validateEnv() runs before BETTER_AUTH_URL is parsed.
 */
const getJwks = (): ReturnType<typeof createRemoteJWKSet> => {
  if (!cachedJwks) {
    const jwksUrl = new URL('/api/auth/jwks', env.betterAuthUrl);
    cachedJwks = createRemoteJWKSet(jwksUrl, {
      cacheMaxAge: 60 * 60 * 1000,
      cooldownDuration: 30_000,
    });
  }
  return cachedJwks;
};

/** Verifies signature, issuer, audience and expiry in one step. */
export const verifyAccessToken = async (token: string): Promise<JWTPayload> => {
  const { payload } = await jwtVerify(token, getJwks(), {
    issuer: env.betterAuthUrl,
    audience: env.betterAuthUrl,
  });

  return payload;
};
