import { Response } from "express";
import { RedisClientType } from "redis";
import { AuthenticatedRequest } from "../../types/common.types.js";
import { UserSettingsService } from "./user-settings.service.js";
import { sendSuccess, sendError } from "../../helpers/response.js";
import log from "../../services/logger.js";
import { randomUUID } from "crypto";

/**
 * User Settings Controller
 * Handles HTTP request/response for user settings
 */
export class UserSettingsController {
  private service: UserSettingsService;

  constructor(redisClient: RedisClientType) {
    this.service = new UserSettingsService(redisClient);
  }

  /**
   * GET /user-settings
   * Retrieve user's settings
   */
  async getUserSettings(req: AuthenticatedRequest, res: Response): Promise<Response> {
    const startTime = Date.now();
    const requestId = randomUUID();
    const username = req.user?.sub;

    log.info("User settings retrieval initiated", {
      requestId,
      username,
      endpoint: "GET /user-settings",
      userAgent: req.get("User-Agent"),
      ip: req.ip,
    });

    try {
      if (!username) {
        log.warn("User settings retrieval failed - user not authenticated", {
          requestId,
          endpoint: "GET /user-settings",
          error: "User not authenticated",
        });
        return sendError(res, "User not authenticated", 401);
      }

      const userSettings = await this.service.getUserSettings(username);
      const duration = Date.now() - startTime;

      log.info("User settings retrieved successfully", {
        requestId,
        username,
        settingsKeys: Object.keys(userSettings || {}),
        duration,
        endpoint: "GET /user-settings",
      });

      return sendSuccess(res, userSettings);
    } catch (error) {
      const duration = Date.now() - startTime;
      log.error("User settings retrieval failed", {
        requestId,
        username,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        duration,
        endpoint: "GET /user-settings",
        userAgent: req.get("User-Agent"),
        ip: req.ip,
      });
      return sendError(res, "Failed to retrieve user settings", 500);
    }
  }

  /**
   * PUT /user-settings
   * Update user's settings (upsert)
   */
  async updateUserSettings(req: AuthenticatedRequest, res: Response): Promise<Response> {
    const startTime = Date.now();
    const requestId = randomUUID();
    const username = req.user?.sub;
    const settings = req.body;

    log.info("User settings update initiated", {
      requestId,
      username,
      updateFields: Object.keys(settings || {}),
      endpoint: "PUT /user-settings",
      userAgent: req.get("User-Agent"),
      ip: req.ip,
    });

    try {
      if (!username) {
        log.warn("User settings update failed - user not authenticated", {
          requestId,
          endpoint: "PUT /user-settings",
          error: "User not authenticated",
        });
        return sendError(res, "User not authenticated", 401);
      }

      const updatedSettings = await this.service.updateUserSettings(username, settings);
      const duration = Date.now() - startTime;

      log.info("User settings updated successfully", {
        requestId,
        username,
        updatedFields: Object.keys(settings || {}),
        settingsKeys: Object.keys(updatedSettings || {}),
        duration,
        endpoint: "PUT /user-settings",
        operation: "update",
      });

      return sendSuccess(res, updatedSettings);
    } catch (error) {
      const duration = Date.now() - startTime;

      // Handle validation errors
      if (error instanceof Error && error.message.includes("Validation error")) {
        log.warn("User settings update failed - validation error", {
          requestId,
          username,
          updateFields: Object.keys(settings || {}),
          error: error.message,
          errorType: "validation",
          duration,
          endpoint: "PUT /user-settings",
        });
        return sendError(res, error.message, 400);
      }

      log.error("User settings update failed", {
        requestId,
        username,
        updateFields: Object.keys(settings || {}),
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        duration,
        endpoint: "PUT /user-settings",
        userAgent: req.get("User-Agent"),
        ip: req.ip,
      });

      return sendError(res, "Failed to update user settings", 500);
    }
  }

  /**
   * DELETE /user-settings
   * Reset user settings to defaults
   */
  async resetUserSettings(req: AuthenticatedRequest, res: Response): Promise<Response> {
    const startTime = Date.now();
    const requestId = randomUUID();
    const username = req.user?.sub;

    log.info("User settings reset initiated", {
      requestId,
      username,
      endpoint: "DELETE /user-settings",
      userAgent: req.get("User-Agent"),
      ip: req.ip,
    });

    try {
      if (!username) {
        log.warn("User settings reset failed - user not authenticated", {
          requestId,
          endpoint: "DELETE /user-settings",
          error: "User not authenticated",
        });
        return sendError(res, "User not authenticated", 401);
      }

      const defaultSettings = await this.service.resetUserSettings(username);
      const duration = Date.now() - startTime;

      log.info("User settings reset successfully", {
        requestId,
        username,
        defaultSettingsKeys: Object.keys(defaultSettings || {}),
        duration,
        endpoint: "DELETE /user-settings",
        operation: "reset",
      });

      return sendSuccess(res, { ...defaultSettings, message: "User settings reset to defaults" });
    } catch (error) {
      const duration = Date.now() - startTime;
      log.error("User settings reset failed", {
        requestId,
        username,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        duration,
        endpoint: "DELETE /user-settings",
        userAgent: req.get("User-Agent"),
        ip: req.ip,
      });
      return sendError(res, "Failed to reset user settings", 500);
    }
  }
}
