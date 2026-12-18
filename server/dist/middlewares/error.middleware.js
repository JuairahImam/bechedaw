"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.errorHandler = void 0;
/**
 * Centralized error handler. Unknown/5xx details are hidden in production and
 * logged server-side; expected 4xx messages are safe to return to clients.
 */
const errorHandler = (err, _req, res, _next) => {
    const statusCode = err.statusCode ?? 500;
    const isProduction = process.env.NODE_ENV === 'production';
    if (statusCode >= 500) {
        console.error('[Unhandled error]', err);
    }
    res.status(statusCode).json({
        success: false,
        error: {
            message: isProduction && statusCode >= 500 ? 'Internal server error' : err.message,
            ...(!isProduction && err.stack ? { stack: err.stack } : {}),
        },
    });
};
exports.errorHandler = errorHandler;
//# sourceMappingURL=error.middleware.js.map