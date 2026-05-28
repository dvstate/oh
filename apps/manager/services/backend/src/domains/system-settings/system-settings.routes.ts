import { Router, Request, Response, NextFunction } from "express";
import { RedisClientType } from "redis";
import { SystemSettingsRepository, SystemSettingsWithSource } from "./system-settings.repository.js";
import { ActiveMissionRepository } from "../active-mission/active-mission.repository.js";
import { authenticate, requireAdmin } from "../../middleware/auth.js";
import log from "../../services/logger.js";

/**
 * Active mission info for warning about manager ID changes
 */
interface ActiveMissionInfo {
  userId: string;
  missionId: string | null;
  activatedAt: string | null;
}

/**
 * Cleared mission info for response
 */
interface ClearedMissionInfo {
  userId: string;
  missionId: string | null;
}

/**
 * Response for GET /api/system/settings
 */
interface GetSystemSettingsResponse extends SystemSettingsWithSource {
  activeMissions: ActiveMissionInfo[];
  canModifyManagerId: boolean;
}

/**
 * Create system settings routes
 * All routes require admin authentication
 */
export function createSystemSettingsRoutes(getRedisClient: () => RedisClientType | null): Router {
  const router = Router();

  // Helper to get repository instances
  const getRepositories = () => {
    const redisClient = getRedisClient();
    if (!redisClient) {
      throw new Error("Redis client not available");
    }
    return {
      systemSettings: new SystemSettingsRepository(redisClient),
      activeMission: new ActiveMissionRepository(redisClient),
    };
  };

  /**
   * GET /api/system/settings
   * Get system settings including manager ID and active mission status
   */
  router.get("/settings", authenticate, requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const repos = getRepositories();

      // Get system settings
      const settings = await repos.systemSettings.getSettings();

      // Get all active missions
      const allActiveMissions = await repos.activeMission.getAllActiveMissions();

      // Format active missions for response
      const activeMissions: ActiveMissionInfo[] = allActiveMissions.map((m) => ({
        userId: m.userId,
        missionId: m.mission.missionId,
        activatedAt: m.mission.activatedAt,
      }));

      const response: GetSystemSettingsResponse = {
        ...settings,
        activeMissions,
        canModifyManagerId: activeMissions.length === 0,
      };

      log.info("System settings retrieved", {
        requestedBy: (req as any).user?.username,
        effectiveManagerId: settings.effectiveManagerId,
        source: settings.source,
        activeMissionCount: activeMissions.length,
        canModifyManagerId: response.canModifyManagerId,
      });

      return res.json({ success: true, data: response });
    } catch (error) {
      log.error("Failed to get system settings", {
        error: error instanceof Error ? error.message : String(error),
        requestedBy: (req as any).user?.username,
      });
      return next(error);
    }
  });

  /**
   * PUT /api/system/settings
   * Update system settings (manager ID)
   * If active missions exist and force is not true, returns 409 with warning
   * If force is true, clears all active missions before updating
   */
  router.put("/settings", authenticate, requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const repos = getRepositories();
      const { managerId, force } = req.body;
      const username = (req as any).user?.username;

      // Validate manager ID format
      if (managerId !== null && managerId !== undefined) {
        if (typeof managerId !== "string") {
          return res.status(400).json({ success: false, message: "Manager ID must be a string or null" });
        }
        if (managerId.length > 0 && managerId.length < 3) {
          return res.status(400).json({ success: false, message: "Manager ID must be at least 3 characters" });
        }
        if (managerId.length > 64) {
          return res.status(400).json({ success: false, message: "Manager ID must be at most 64 characters" });
        }
        // Only allow alphanumeric, hyphens, and underscores
        if (managerId.length > 0 && !/^[a-zA-Z0-9_-]+$/.test(managerId)) {
          return res.status(400).json({
            success: false,
            message: "Manager ID can only contain letters, numbers, hyphens, and underscores",
          });
        }
      }

      // Check for active missions
      const allActiveMissions = await repos.activeMission.getAllActiveMissions();
      let clearedMissions: ClearedMissionInfo[] = [];

      if (allActiveMissions.length > 0) {
        // If force is not true, return warning with 409 status
        if (!force) {
          const activeMissionInfo = allActiveMissions.map((m) => ({
            userId: m.userId,
            missionId: m.mission.missionId,
          }));

          log.warn("System settings update requires confirmation due to active missions", {
            requestedBy: username,
            attemptedManagerId: managerId,
            activeMissionCount: allActiveMissions.length,
            activeMissions: activeMissionInfo,
          });

          return res.status(409).json({
            success: false,
            message: "Active missions will be cleared if you proceed",
            error: {
              activeMissions: activeMissionInfo,
              details: "Changing the manager ID will deactivate all active missions for all users.",
              requiresConfirmation: true,
            },
          });
        }

        // Force is true - clear all active missions
        log.warn("Clearing all active missions due to forced manager ID change", {
          requestedBy: username,
          attemptedManagerId: managerId,
          activeMissionCount: allActiveMissions.length,
          activeMissions: allActiveMissions.map((m) => ({
            userId: m.userId,
            missionId: m.mission.missionId,
          })),
        });

        for (const { userId, mission } of allActiveMissions) {
          await repos.activeMission.clearActiveMission(userId);
          clearedMissions.push({
            userId,
            missionId: mission.missionId,
          });
        }

        log.info("All active missions cleared for manager ID change", {
          requestedBy: username,
          clearedCount: clearedMissions.length,
          clearedMissions,
        });
      }

      // Get current settings for logging
      const currentSettings = await repos.systemSettings.getSettings();

      // Save new manager ID (null to reset to default)
      const newSettings = await repos.systemSettings.saveSettings(managerId === "" ? null : managerId, username);

      log.info("System settings updated", {
        requestedBy: username,
        previousManagerId: currentSettings.effectiveManagerId,
        previousSource: currentSettings.source,
        newManagerId: newSettings.effectiveManagerId,
        newSource: newSettings.source,
        clearedMissionCount: clearedMissions.length,
      });

      const message =
        clearedMissions.length > 0
          ? `Manager ID updated. ${clearedMissions.length} active mission(s) were cleared. Please log out and back in to apply the change.`
          : "Manager ID updated. Please log out and back in to apply the change.";

      return res.json({
        success: true,
        data: {
          ...newSettings,
          activeMissions: [],
          canModifyManagerId: true,
          requiresReauth: true,
        },
        message,
        clearedMissions: clearedMissions.length > 0 ? clearedMissions : undefined,
      });
    } catch (error) {
      log.error("Failed to update system settings", {
        error: error instanceof Error ? error.message : String(error),
        requestedBy: (req as any).user?.username,
      });
      return next(error);
    }
  });

  /**
   * DELETE /api/system/settings/manager-id
   * Reset manager ID to ENV/default
   * If active missions exist and force is not true, returns 409 with warning
   * If force is true, clears all active missions before resetting
   */
  router.delete(
    "/settings/manager-id",
    authenticate,
    requireAdmin,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const repos = getRepositories();
        const username = (req as any).user?.username;
        const force = req.query.force === "true" || req.body?.force === true;

        // Check for active missions
        const allActiveMissions = await repos.activeMission.getAllActiveMissions();
        let clearedMissions: ClearedMissionInfo[] = [];

        if (allActiveMissions.length > 0) {
          // If force is not true, return warning with 409 status
          if (!force) {
            const activeMissionInfo = allActiveMissions.map((m) => ({
              userId: m.userId,
              missionId: m.mission.missionId,
            }));

            log.warn("Manager ID reset requires confirmation due to active missions", {
              requestedBy: username,
              activeMissionCount: allActiveMissions.length,
              activeMissions: activeMissionInfo,
            });

            return res.status(409).json({
              success: false,
              message: "Active missions will be cleared if you proceed",
              error: {
                activeMissions: activeMissionInfo,
                details: "Resetting the manager ID will deactivate all active missions for all users.",
                requiresConfirmation: true,
              },
            });
          }

          // Force is true - clear all active missions
          log.warn("Clearing all active missions due to forced manager ID reset", {
            requestedBy: username,
            activeMissionCount: allActiveMissions.length,
            activeMissions: allActiveMissions.map((m) => ({
              userId: m.userId,
              missionId: m.mission.missionId,
            })),
          });

          for (const { userId, mission } of allActiveMissions) {
            await repos.activeMission.clearActiveMission(userId);
            clearedMissions.push({
              userId,
              missionId: mission.missionId,
            });
          }

          log.info("All active missions cleared for manager ID reset", {
            requestedBy: username,
            clearedCount: clearedMissions.length,
            clearedMissions,
          });
        }

        // Reset to default
        const newSettings = await repos.systemSettings.resetManagerId(username);

        log.info("Manager ID reset to default", {
          requestedBy: username,
          newEffectiveManagerId: newSettings.effectiveManagerId,
          newSource: newSettings.source,
          clearedMissionCount: clearedMissions.length,
        });

        const message =
          clearedMissions.length > 0
            ? `Manager ID reset to default. ${clearedMissions.length} active mission(s) were cleared. Please log out and back in to apply the change.`
            : "Manager ID reset to default. Please log out and back in to apply the change.";

        return res.json({
          success: true,
          data: {
            ...newSettings,
            activeMissions: [],
            canModifyManagerId: true,
            requiresReauth: true,
          },
          message,
          clearedMissions: clearedMissions.length > 0 ? clearedMissions : undefined,
        });
      } catch (error) {
        log.error("Failed to reset manager ID", {
          error: error instanceof Error ? error.message : String(error),
          requestedBy: (req as any).user?.username,
        });
        return next(error);
      }
    },
  );

  return router;
}
