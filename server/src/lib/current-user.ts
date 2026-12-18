import type { Request } from 'express';

import { unauthorized } from './http-error.js';

/** Authorization middleware guarantees this; the guard keeps controllers safe. */
export const currentUserId = (req: Request): string => {
  if (!req.currentUser) throw unauthorized();
  return req.currentUser.id;
};
