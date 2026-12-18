"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const app_1 = require("./app");
const env_1 = require("./config/env");
(0, env_1.validateEnv)();
const app = (0, app_1.createApp)();
const server = app.listen(env_1.env.port, () => {
    console.log(`[${env_1.env.nodeEnv}] ${env_1.env.appName} listening on port ${env_1.env.port}`);
});
/** Graceful shutdown keeps deployment platforms (e.g. Render) happy. */
const shutdown = (signal) => {
    console.log(`Received ${signal}; shutting down gracefully...`);
    server.close(() => {
        console.log('Server closed.');
        process.exit(0);
    });
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
//# sourceMappingURL=server.js.map