"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
exports.validateEnv = validateEnv;
require("dotenv/config");
/**
 * Centralized, typed access to runtime configuration.
 * All environment reads for the server live here.
 */
exports.env = {
    nodeEnv: process.env.NODE_ENV ?? 'development',
    port: process.env.PORT ?? '4000',
    appName: process.env.APP_NAME ?? 'Bechedaw API',
};
/** Fail fast at startup when configuration is invalid. */
function validateEnv() {
    const port = Number(exports.env.port);
    if (!Number.isInteger(port) || port <= 0 || port > 65535) {
        throw new Error(`Invalid PORT value: "${exports.env.port}". Expected an integer between 1 and 65535.`);
    }
}
//# sourceMappingURL=env.js.map