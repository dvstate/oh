import { Router } from "express";
import { RedisClientType } from "redis";
import { ActiveMissionController } from "./active-mission.controller.js";
import { authenticate } from "../../middleware/auth.js";

/**
 * Create Active Mission routes with lazy controller initialization
 */
export function createActiveMissionRoutes(getRedisClient: () => RedisClientType | null): Router {
  const router = Router();
  let controller: ActiveMissionController | null = null;

  /**
   * Get controller instance (lazy initialization)
   */
  function getController(): ActiveMissionController {
    if (!controller) {
      const redisClient = getRedisClient();
      if (!redisClient) {
        throw new Error("Redis client not available for Active Mission controller");
      }
      controller = new ActiveMissionController(redisClient);
    }
    return controller;
  }

  /**
   * Get user's active mission
   * GET /api/active-mission
   */
  router.get("/", authenticate, async (req, res) => {
    try {
      const activeMissionController = getController();
      await activeMissionController.getActiveMission(req, res);
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Active Mission service temporarily unavailable",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  /**
   * Set user's active mission
   * POST /api/active-mission
   */
  router.post("/", authenticate, async (req, res) => {
    try {
      const activeMissionController = getController();
      await activeMissionController.setActiveMission(req, res);
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Active Mission service temporarily unavailable",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  /**
   * Update mission activation state
   * PATCH /api/active-mission/state
   */
  router.patch("/state", authenticate, async (req, res) => {
    try {
      const activeMissionController = getController();
      await activeMissionController.updateState(req, res);
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Active Mission service temporarily unavailable",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  /**
   * Clear user's active mission
   * DELETE /api/active-mission
   */
  router.delete("/", authenticate, async (req, res) => {
    try {
      const activeMissionController = getController();
      await activeMissionController.clearActiveMission(req, res);
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Active Mission service temporarily unavailable",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  return router;
}
