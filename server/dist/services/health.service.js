"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.healthService = exports.HealthService = void 0;
const env_1 = require("../config/env");
/**
 * Owns the health-check business logic. Kept free of HTTP concerns so it can
 * later aggregate database/payment dependencies without changing the API layer.
 */
class HealthService {
    serviceName;
    constructor(serviceName) {
        this.serviceName = serviceName;
    }
    getStatus() {
        return {
            status: 'ok',
            service: this.serviceName,
            environment: env_1.env.nodeEnv,
            uptimeSeconds: Math.floor(process.uptime()),
            timestamp: new Date().toISOString(),
        };
    }
}
exports.HealthService = HealthService;
exports.healthService = new HealthService('bechedaw-server');
//# sourceMappingURL=health.service.js.map