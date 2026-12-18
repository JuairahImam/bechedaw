"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.healthController = exports.HealthController = void 0;
const health_service_1 = require("../services/health.service");
/** Translates HTTP requests/responses to and from the health service. */
class HealthController {
    service;
    constructor(service) {
        this.service = service;
    }
    getHealth = (_req, res) => {
        res.status(200).json(this.service.getStatus());
    };
}
exports.HealthController = HealthController;
exports.healthController = new HealthController(health_service_1.healthService);
//# sourceMappingURL=health.controller.js.map