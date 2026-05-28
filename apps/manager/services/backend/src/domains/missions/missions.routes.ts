import express, { Router } from "express";
import { MissionsController } from "./missions.controller.js";
import { authenticate } from "../../middleware/auth.js";
import { RedisClientType } from "redis";

export function createMissionsRoutes(getRedisClient: () => RedisClientType | null): Router {
  const router = express.Router();
  let controller: MissionsController | null = null;

  // Lazy initialization - controller created only when first request arrives
  const getController = (): MissionsController => {
    if (!controller) {
      const redisClient = getRedisClient();
      if (!redisClient) {
        throw new Error("Redis client not available");
      }
      controller = new MissionsController();
    }
    return controller;
  };

  // All missions routes require authentication
  router.use(authenticate);

  // POST /missions - Create new mission
  router.post("/", (req, res) => getController().createMission(req, res));

  // GET /missions - Get all missions for user
  router.get("/", (req, res) => getController().getAllMissions(req, res));

  // GET /missions/:id - Get specific mission
  router.get("/:id", (req, res) => getController().getMissionById(req, res));

  // PUT /missions/:id - Update mission
  router.put("/:id", (req, res) => getController().updateMission(req, res));

  // DELETE /missions/:id - Delete mission
  router.delete("/:id", (req, res) => getController().deleteMission(req, res));

  return router;
}
