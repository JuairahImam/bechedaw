"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createHealthRouter = void 0;
const express_1 = require("express");
const health_controller_1 = require("../controllers/health.controller");
const createHealthRouter = () => {
    const router = (0, express_1.Router)();
    router.get('/', health_controller_1.healthController.getHealth);
    return router;
};
exports.createHealthRouter = createHealthRouter;
//# sourceMappingURL=health.routes.js.map