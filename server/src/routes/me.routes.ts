import { Router } from 'express';

import { getMyProfile, updateMyProfile } from '../controllers/me.controller.js';
import { authenticateJWT, rejectBannedUser } from '../middlewares/authorize.js';

export const createMeRouter = (): Router => {
  const router = Router();

  router.use(authenticateJWT, rejectBannedUser);

  router.get('/profile', getMyProfile);
  router.patch('/profile', updateMyProfile);

  return router;
};
