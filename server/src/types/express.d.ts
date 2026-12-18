import type { SafeUser } from '../types/domain.js';

declare global {
  namespace Express {
    interface Request {
      authUser?: {
        id: string;
        email: string;
        name: string | null;
      };
      /** Fresh, database-backed authorization state for the verified caller. */
      currentUser?: SafeUser;
    }
  }
}

export {};
