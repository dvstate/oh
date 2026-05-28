import config from "./config/index.js";
import { connectRedis, getRedisClient, disconnectRedis } from "./services/redis.js";
import { ensureAdminUser } from "./services/bootstrap.js";
import { keyManager } from "./services/key-manager.js";
import { setRedisClient as setManagerIdRedisClient } from "./services/manager-id.js";
import { createApp } from "./app.js";
import { systemHealthMonitor } from "./middleware/performance-monitor.js";
import log from "./services/logger.js";
import { Server } from "http";
import { initializeSSHWebSocket, cleanupSSHWebSocket } from "./domains/ssh/ssh.routes.js";

// Store HTTP server instance for graceful shutdown
let httpServer: Server | null = null;
let isShuttingDown = false;

// Graceful shutdown function with enhanced error handling and timeouts
async function gracefulShutdown(signal: string): Promise<void> {
  // Prevent multiple shutdown attempts
  if (isShuttingDown) {
    log.warn(`🔄 Shutdown already in progress, ignoring ${signal}`);
    return;
  }

  isShuttingDown = true;
  log.info(`🛑 ${signal} received, shutting down gracefully`);

  try {
    // 1. Cleanup SSH WebSocket connections
    log.info("🔌 Closing SSH WebSocket connections...");
    cleanupSSHWebSocket();
    log.info("✅ SSH WebSocket connections closed");

    // 2. Stop accepting new connections with timeout
    if (httpServer) {
      log.info("🔌 Closing HTTP server...");
      await Promise.race([
        new Promise<void>((resolve) => {
          httpServer!.close(() => {
            log.info("✅ HTTP server closed");
            resolve();
          });
        }),
        new Promise<void>((_, reject) => {
          setTimeout(() => reject(new Error("HTTP server close timeout")), 3000);
        }),
      ]);
    }

    // 2. Close Redis connection with timeout
    log.info("🔌 Closing Redis connection...");
    await Promise.race([
      disconnectRedis(),
      new Promise<void>((_, reject) => {
        setTimeout(() => reject(new Error("Redis disconnect timeout")), 2000);
      }),
    ]);
    log.info("✅ Redis connection closed");

    // 3. Exit cleanly
    log.info("✅ Graceful shutdown complete");
    process.exit(0);
  } catch (error) {
    log.error("❌ Error during graceful shutdown", {
      error: error instanceof Error ? error.message : error,
      signal,
      shutdownStep: error instanceof Error && error.message.includes("timeout") ? "timeout" : "unknown",
    });

    // Force exit after logging error
    log.warn("🚨 Force exiting due to shutdown error");
    process.exit(1);
  }
}

// Initialize Redis connection and start server
async function startServer(): Promise<void> {
  try {
    // Initialize RSA key manager
    await keyManager.initialize();
    log.success("RSA key manager initialized");

    await connectRedis();
    log.success("Redis connected successfully");

    // Set Redis client for manager-id service (dynamic manager ID lookup for JWT)
    setManagerIdRedisClient(getRedisClient());

    // Create Express app
    const app = createApp();

    // Make Redis client available to routes
    app.locals.redisClient = getRedisClient();

    // Ensure admin user exists if environment variables are provided
    await ensureAdminUser();

    // Store server instance for graceful shutdown
    httpServer = app.listen(config.server.port, config.server.host, () => {
      log.startup(`${config.app.name} running on port ${config.server.port}`);
      log.info(`📊 System health available at http://localhost:${config.server.port}/system/health`);
      log.info(`🔐 Authentication endpoints available at http://localhost:${config.server.port}/auth`);
      log.info(`🎯 Mission endpoints available at http://localhost:${config.server.port}/missions`);
      log.info(
        `🏥 Health Check Groups endpoints available at http://localhost:${config.server.port}/health-check-groups`,
      );
      log.info(`🩺 Health Checks endpoints available at http://localhost:${config.server.port}/health-checks`);
      log.info(`⚙️ User Settings endpoints available at http://localhost:${config.server.port}/user-settings`);

      // Initialize SSH WebSocket server (attached to HTTP server)
      initializeSSHWebSocket(httpServer!);
      log.info(`🖥️ SSH Terminal WebSocket available at ws://localhost:${config.server.port}/api/ssh/ws`);

      // Initialize system health monitoring
      systemHealthMonitor();
      log.info(`🔍 Performance monitoring and system health tracking enabled`);
    });
  } catch (error) {
    log.failure("Failed to start server", { error: error instanceof Error ? error.message : error });
    process.exit(1);
  }
}

// Setup graceful shutdown handlers
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

startServer();
