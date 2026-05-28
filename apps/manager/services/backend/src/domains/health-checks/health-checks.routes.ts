import express, { Router } from "express";
import { HealthChecksController } from "./health-checks.controller.js";
import { authenticate } from "../../middleware/auth.js";
import { RedisClientType } from "redis";

export function createHealthChecksRoutes(getRedisClient: () => RedisClientType | null): Router {
  const router = express.Router();
  let controller: HealthChecksController | null = null;

  // Lazy initialization - controller created only when first request arrives
  const getController = (): HealthChecksController => {
    if (!controller) {
      const redisClient = getRedisClient();
      if (!redisClient) {
        throw new Error("Redis client not available");
      }
      controller = new HealthChecksController(redisClient);
    }
    return controller;
  };

  // All health-checks routes require authentication
  router.use(authenticate);

  // GET /health-checks - Get all health checks for user
  router.get("/", (req, res) => getController().getAllHealthChecks(req, res));

  // GET /health-checks/:id - Get specific health check
  router.get("/:id", (req, res) => getController().getHealthCheckById(req, res));

  // POST /health-checks - Create new health check
  router.post("/", (req, res) => getController().createHealthCheck(req, res));

  // PUT /health-checks/:id - Update health check
  router.put("/:id", (req, res) => getController().updateHealthCheck(req, res));

  // DELETE /health-checks/:id - Delete health check
  router.delete("/:id", (req, res) => getController().deleteHealthCheck(req, res));

  return router;
}
