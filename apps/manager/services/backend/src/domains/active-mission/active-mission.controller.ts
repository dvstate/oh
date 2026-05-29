import { Response } from "express";
import { randomUUID } from "crypto";
import { RedisClientType } from "redis";
import { SetActiveMissionRequestSchema, UpdateStateRequestSchema, createValidator } from "@odyssey/shared";
import { ActiveMissionService } from "./active-mission.service.js";
import { sendSuccess, sendError } from "../../helpers/response.js";
import { AuthenticatedRequest } from "../../types/common.types.js";
import log from "../../services/logger.js";

/**
 * Active Mission Controller
 * Handles HTTP requests for active mission management
 */
export class ActiveMissionController {
  private service: ActiveMissionService;
  private validateSetActiveMissionRequest = createValidator(SetActiveMissionRequestSchema);
  private validateUpdateStateRequest = createValidator(UpdateStateRequestSchema);

  constructor(redisClient: RedisClientType) {
    this.service = new ActiveMissionService(redisClient);
  }

  /**
   * Get user's active mission
   * GET /api/active-mission
   */
  async getActiveMission(req: AuthenticatedRequest, res: Response): Promise<void> {
    const operationId = randomUUID();
    const startTime = Date.now();
    const userId = req.user?.sub;

    log.info("Active mission controller - get active mission started", {
      operationId,
      operation: "getActiveMission",
      userId,
      method: req.method,
      path: req.path,
      userAgent: req.get("User-Agent"),
      ip: req.ip,
    });

    try {
      if (!userId) {
        const duration = Date.now() - startTime;

        log.warn("Active mission controller - unauthorized access", {
          operationId,
          operation: "getActiveMission",
          method: req.method,
          path: req.path,
          duration,
          reason: "missing_user_id",
          ip: req.ip,
        });

        sendError(res, "Unauthorized", 401);
        return;
      }

      const activeMission = await this.service.getActiveMission(userId);
      const duration = Date.now() - startTime;

      log.info("Active mission controller - get active mission successful", {
        operationId,
        operation: "getActiveMission",
        userId,
        method: req.method,
        path: req.path,
        duration,
        success: true,
        hasActiveMission: !!activeMission,
        missionId: activeMission?.missionId,
      });

      // Return the activeMission directly - sendSuccess will wrap it
      sendSuccess(
        res,
        activeMission,
        activeMission ? "Active mission retrieved successfully" : "No active mission found",
      );
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Active mission controller - get active mission failed", {
        operationId,
        operation: "getActiveMission",
        userId,
        method: req.method,
        path: req.path,
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      sendError(res, "Failed to retrieve active mission", 500);
    }
  }

  /**
   * Set user's active mission
   * POST /api/active-mission
   */
  async setActiveMission(req: AuthenticatedRequest, res: Response): Promise<void> {
    const operationId = randomUUID();
    const startTime = Date.now();
    const userId = req.user?.sub;

    log.info("Active mission controller - set active mission started", {
      operationId,
      operation: "setActiveMission",
      userId,
      method: req.method,
      path: req.path,
      userAgent: req.get("User-Agent"),
      ip: req.ip,
      requestBody: req.body,
    });

    try {
      if (!userId) {
        const duration = Date.now() - startTime;

        log.warn("Active mission controller - unauthorized access", {
          operationId,
          operation: "setActiveMission",
          method: req.method,
          path: req.path,
          duration,
          reason: "missing_user_id",
          ip: req.ip,
        });

        sendError(res, "Unauthorized", 401);
        return;
      }

      // Validate request body
      const { error, value } = this.validateSetActiveMissionRequest.validate(req.body);
      if (error) {
        const duration = Date.now() - startTime;

        log.warn("Active mission controller - validation failed", {
          operationId,
          operation: "setActiveMission",
          userId,
          method: req.method,
          path: req.path,
          duration,
          reason: "validation_failed",
          validationError: error.details[0]?.message || "Validation failed",
          requestBody: req.body,
        });

        sendError(res, `Validation error: ${error.details[0]?.message}`, 400);
        return;
      }

      const { missionId } = value;
      const activeMission = await this.service.setActiveMission(userId, missionId);
      const duration = Date.now() - startTime;

      log.info("Active mission controller - set active mission successful", {
        operationId,
        operation: "setActiveMission",
        userId,
        missionId,
        method: req.method,
        path: req.path,
        duration,
        success: true,
        activatedAt: activeMission.activatedAt,
      });

      sendSuccess(res, activeMission, "Mission activation started");
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Active mission controller - set active mission failed", {
        operationId,
        operation: "setActiveMission",
        userId,
        method: req.method,
        path: req.path,
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        requestBody: req.body,
      });

      if (error instanceof Error && error.message.includes("not found")) {
        sendError(res, error.message, 404);
      } else {
        sendError(res, "Failed to set active mission", 500);
      }
    }
  }

  /**
   * Update mission activation state
   * PATCH /api/active-mission/state
   */
  async updateState(req: AuthenticatedRequest, res: Response): Promise<void> {
    const operationId = randomUUID();
    const startTime = Date.now();
    const userId = req.user?.sub;

    log.info("Active mission controller - update state started", {
      operationId,
      operation: "updateState",
      userId,
      method: req.method,
      path: req.path,
      userAgent: req.get("User-Agent"),
      ip: req.ip,
      requestBody: req.body,
    });

    try {
      if (!userId) {
        const duration = Date.now() - startTime;

        log.warn("Active mission controller - unauthorized access", {
          operationId,
          operation: "updateState",
          method: req.method,
          path: req.path,
          duration,
          reason: "missing_user_id",
          ip: req.ip,
        });

        sendError(res, "Unauthorized", 401);
        return;
      }

      // Validate request body
      const { error, value } = this.validateUpdateStateRequest.validate(req.body);
      if (error) {
        const duration = Date.now() - startTime;

        log.warn("Active mission controller - validation failed", {
          operationId,
          operation: "updateState",
          userId,
          method: req.method,
          path: req.path,
          duration,
          reason: "validation_failed",
          validationError: error.details[0]?.message || "Validation failed",
          requestBody: req.body,
        });

        sendError(res, `Validation error: ${error.details[0]?.message}`, 400);
        return;
      }

      const { state } = value;
      const updated = await this.service.updateState(userId, state);
      const duration = Date.now() - startTime;

      log.info("Active mission controller - update state successful", {
        operationId,
        operation: "updateState",
        userId,
        newState: state,
        method: req.method,
        path: req.path,
        duration,
        success: true,
      });

      sendSuccess(res, updated, `Mission state updated to ${state}`);
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Active mission controller - update state failed", {
        operationId,
        operation: "updateState",
        userId,
        method: req.method,
        path: req.path,
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        requestBody: req.body,
      });

      if (error instanceof Error && error.message.includes("No active mission")) {
        sendError(res, error.message, 404);
      } else {
        sendError(res, "Failed to update mission state", 500);
      }
    }
  }

  /**
   * Clear user's active mission
   * DELETE /api/active-mission
   */
  async clearActiveMission(req: AuthenticatedRequest, res: Response): Promise<void> {
    const operationId = randomUUID();
    const startTime = Date.now();
    const userId = req.user?.sub;

    log.info("Active mission controller - clear active mission started", {
      operationId,
      operation: "clearActiveMission",
      userId,
      method: req.method,
      path: req.path,
      userAgent: req.get("User-Agent"),
      ip: req.ip,
    });

    try {
      if (!userId) {
        const duration = Date.now() - startTime;

        log.warn("Active mission controller - unauthorized access", {
          operationId,
          operation: "clearActiveMission",
          method: req.method,
          path: req.path,
          duration,
          reason: "missing_user_id",
          ip: req.ip,
        });

        sendError(res, "Unauthorized", 401);
        return;
      }

      await this.service.clearActiveMission(userId);
      const duration = Date.now() - startTime;

      log.info("Active mission controller - clear active mission successful", {
        operationId,
        operation: "clearActiveMission",
        userId,
        method: req.method,
        path: req.path,
        duration,
        success: true,
      });

      sendSuccess(res, null, "Mission deactivated successfully");
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Active mission controller - clear active mission failed", {
        operationId,
        operation: "clearActiveMission",
        userId,
        method: req.method,
        path: req.path,
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      sendError(res, "Failed to clear active mission", 500);
    }
  }
}
