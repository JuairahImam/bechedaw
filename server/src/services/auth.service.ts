import type { JWTPayload } from 'jose';

/** Only these fields are ever returned to clients — never a hash or secret. */
export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
}

export const toAuthenticatedUser = (payload: JWTPayload): AuthenticatedUser | null => {
  const { sub, email, name } = payload;

  if (typeof sub !== 'string' || typeof email !== 'string') {
    return null;
  }

  return {
    id: sub,
    email,
    name: typeof name === 'string' ? name : null,
  };
};
