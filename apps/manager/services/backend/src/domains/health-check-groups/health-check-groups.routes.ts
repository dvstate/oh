import express, { Router } from "express";
import { RedisClientType } from "redis";
import { HealthCheckGroupsController } from "./health-check-groups.controller.js";
import { authenticate } from "../../middleware/auth.js";

export function createHealthCheckGroupsRoutes(getRedisClient: () => RedisClientType | null): Router {
  const router = express.Router();
  let controller: HealthCheckGroupsController | null = null;

  // Lazy initialization - controller created only when first request arrives
  const getController = (): HealthCheckGroupsController => {
    if (!controller) {
      const redisClient = getRedisClient();
      if (!redisClient) {
        throw new Error("Redis client not available");
      }
      controller = new HealthCheckGroupsController(redisClient);
    }
    return controller;
  };

  // All health-check-groups routes require authentication
  router.use(authenticate);

  // GET /health-check-groups - Get all groups
  router.get("/", (req, res) => getController().getAllGroups(req, res));

  // POST /health-check-groups - Create new group
  router.post("/", (req, res) => getController().createGroup(req, res));

  // PUT /health-check-groups/:id - Update group
  router.put("/:id", (req, res) => getController().updateGroup(req, res));

  // DELETE /health-check-groups/:id - Delete group
  router.delete("/:id", (req, res) => getController().deleteGroup(req, res));

  // POST /health-check-groups/:id/assign/:healthCheckId - Assign health check to group
  router.post("/:id/assign/:healthCheckId", (req, res) => getController().assignHealthCheck(req, res));

  // DELETE /health-check-groups/:id/unassign/:healthCheckId - Remove health check from group
  router.delete("/:id/unassign/:healthCheckId", (req, res) => getController().unassignHealthCheck(req, res));

  return router;
}
