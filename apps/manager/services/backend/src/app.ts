import express, { Application } from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { RedisClientType } from "redis";

import config from "./config/index.js";
import { errorHandler } from "./middleware/error-handler.js";
import { notFoundHandler } from "./middleware/not-found.js";
import { performanceMonitor, rateLimitLogger } from "./middleware/performance-monitor.js";
import { addCorrelationId, httpLogger } from "./middleware/http-logger.js";

// Import domain routes
import authRoutes from "./domains/auth/auth.routes.js";
import { createMissionsRoutes } from "./domains/missions/missions.routes.js";
import { createHealthChecksRoutes } from "./domains/health-checks/health-checks.routes.js";
import { createHealthCheckGroupsRoutes } from "./domains/health-check-groups/health-check-groups.routes.js";
import { createUserSettingsRoutes } from "./domains/user-settings/user-settings.routes.js";
import { createActiveMissionRoutes } from "./domains/active-mission/active-mission.routes.js";
import { createSystemSettingsRoutes } from "./domains/system-settings/system-settings.routes.js";
import devtoolsRoutes from "./domains/devtools/devtools.routes.js";
import sshRoutes from "./domains/ssh/ssh.routes.js";

// Import system routes
import systemHealthRoutes from "./domains/system/health/health.routes.js";

/**
 * Create and configure Express application
 */
export function createApp(): Application {
  const app = express();

  // Getter function for Redis client from app.locals (will be set by server.js)
  // This ensures lazy access to the Redis client after it's been initialized
  const getRedisClient = (): RedisClientType => app.locals.redisClient;

  // Security middleware
  app.use(helmet());

  // CORS configuration
  app.use(
    cors({
      origin: config.cors.origin,
      credentials: config.cors.credentials,
      methods: config.cors.methods,
      allowedHeaders: config.cors.allowedHeaders,
    }),
  );

  // Rate limiting
  if (config.rateLimit.enabled) {
    const limiter = rateLimit({
      windowMs: config.rateLimit.windowMs,
      max: config.rateLimit.max,
      message: "Too many API calls, please try again later.",
    });
    app.use(limiter);
    // Rate limiting event logger (after rate limiting to capture 429 responses)
    app.use(rateLimitLogger);
  }

  // Body parsing middleware
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true }));

  // Correlation ID middleware (first to ensure all requests have correlation IDs)
  app.use(addCorrelationId);

  // Performance monitoring middleware (after correlation ID to include it in logs)
  app.use(performanceMonitor);

  // Winston-based HTTP logging middleware (replaces Morgan)
  app.use(httpLogger);

  // System routes - keep at root for Docker healthchecks
  app.use("/health", systemHealthRoutes);

  // API routes - all prefixed with /api for nginx reverse proxy
  // Stricter rate limiting for auth endpoints
  if (config.rateLimit.enabled) {
    const authLimiter = rateLimit({
      windowMs: config.rateLimit.windowMs,
      max: config.rateLimit.max / 2, // Half the general limit
      message: "Too many authentication attempts, please try again later.",
    });
    app.use("/api/auth", authLimiter, authRoutes);
    // Rate limiting event logger (after rate limiting to capture 429 responses)
    app.use(rateLimitLogger);
  } else {
    app.use("/api/auth", authRoutes);
  }
  app.use("/api/devtools", devtoolsRoutes);
  // Pass the getter function, not the result - enables lazy initialization
  app.use("/api/missions", createMissionsRoutes(getRedisClient));
  app.use("/api/health-checks", createHealthChecksRoutes(getRedisClient));
  app.use("/api/health-check-groups", createHealthCheckGroupsRoutes(getRedisClient));
  app.use("/api/user-settings", createUserSettingsRoutes(getRedisClient));
  app.use("/api/active-mission", createActiveMissionRoutes(getRedisClient));
  // System settings routes (admin only)
  app.use("/api/system", createSystemSettingsRoutes(getRedisClient));
  // SSH routes - REST endpoints for session management (WebSocket handled separately in server.ts)
  app.use("/api/ssh", sshRoutes);

  // 404 handler
  app.use("*", notFoundHandler);

  // Global error handler
  app.use(errorHandler);

  return app;
}
