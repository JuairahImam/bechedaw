import type { Request, Response } from 'express';

/** Returns identity from a verified JWT — no database or sensitive fields. */
export const getMe = (req: Request, res: Response): void => {
  res.status(200).json({
    success: true,
    user: req.authUser,
  });
};
