import type { NextFunction, Request, RequestHandler, Response } from 'express';

/** Forwards rejected promises from async controllers to the error middleware. */
export const asyncHandler =
  (handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
