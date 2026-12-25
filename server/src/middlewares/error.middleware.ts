import type { NextFunction, Request, Response } from 'express';

export interface AppError extends Error {
  statusCode?: number;
  code?: string;
}

export const errorHandler = (
  err: AppError,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  const statusCode = err.statusCode ?? 500;
  const isProduction = process.env.NODE_ENV === 'production';

  if (statusCode >= 500) {
    console.error('[Unhandled error]', err);
  }

  const safePaymentErrors = new Set(['PAYMENT_GATEWAY_NOT_CONFIGURED', 'PAYMENT_RECONCILIATION_REQUIRED']);
  const publicMessage = !isProduction || statusCode < 500 || safePaymentErrors.has(err.code ?? '')
    ? err.message : 'Internal server error';

  res.status(statusCode).json({
    success: false,
    error: {
      message: publicMessage,
      ...(err.code ? { code: err.code } : {}),
      ...(!isProduction && statusCode >= 500 && err.stack ? { stack: err.stack } : {}),
    },
  });
};
