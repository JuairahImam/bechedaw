"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = void 0;
const express_1 = __importDefault(require("express"));
const env_1 = require("./config/env");
const error_middleware_1 = require("./middlewares/error.middleware");
const not_found_middleware_1 = require("./middlewares/not-found.middleware");
const routes_1 = require("./routes");
/** Builds a fresh Express app, keeping the listen() concern in server.ts. */
const createApp = () => {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.get('/', (_req, res) => {
        res.json({
            success: true,
            message: `${env_1.env.appName} is running`,
            healthCheck: '/health',
        });
    });
    app.use((0, routes_1.createApiRouter)());
    app.use(not_found_middleware_1.notFoundHandler);
    app.use(error_middleware_1.errorHandler);
    return app;
};
exports.createApp = createApp;
//# sourceMappingURL=app.js.map