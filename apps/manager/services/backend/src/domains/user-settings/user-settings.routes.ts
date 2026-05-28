import express, { Router } from "express";
import { RedisClientType } from "redis";
import { UserSettingsController } from "./user-settings.controller.js";
import { authenticate } from "../../middleware/auth.js";

export function createUserSettingsRoutes(getRedisClient: () => RedisClientType | null): Router {
  const router = express.Router();
  let controller: UserSettingsController | null = null;

  // Lazy initialization - controller created only when first request arrives
  const getController = (): UserSettingsController => {
    if (!controller) {
      const redisClient = getRedisClient();
      if (!redisClient) {
        throw new Error("Redis client not available");
      }
      controller = new UserSettingsController(redisClient);
    }
    return controller;
  };

  // All user-settings routes require authentication
  router.use(authenticate);

  // GET /user-settings - Get user settings
  router.get("/", (req, res) => getController().getUserSettings(req, res));

  // PUT /user-settings - Update user settings
  router.put("/", (req, res) => getController().updateUserSettings(req, res));

  // DELETE /user-settings - Reset user settings to defaults
  router.delete("/", (req, res) => getController().resetUserSettings(req, res));

  return router;
}
