/** Application error carrying an HTTP status and a stable machine-readable code. */
export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export const badRequest = (message: string, code = 'BAD_REQUEST'): ApiError =>
  new ApiError(400, code, message);

export const unauthorized = (message = 'Authentication required'): ApiError =>
  new ApiError(401, 'UNAUTHORIZED', message);

export const forbidden = (message = 'Insufficient permissions', code = 'FORBIDDEN'): ApiError =>
  new ApiError(403, code, message);

export const notFound = (message = 'Resource not found', code = 'NOT_FOUND'): ApiError =>
  new ApiError(404, code, message);

export const conflict = (message: string, code = 'CONFLICT'): ApiError =>
  new ApiError(409, code, message);
