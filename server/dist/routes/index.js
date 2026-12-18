"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApiRouter = void 0;
const express_1 = require("express");
const health_routes_1 = require("./health.routes");
/** Single mount point for every route in the application. */
const createApiRouter = () => {
    const router = (0, express_1.Router)();
    router.use('/health', (0, health_routes_1.createHealthRouter)());
    return router;
};
exports.createApiRouter = createApiRouter;
//# sourceMappingURL=index.js.map