import { Response } from "express";
import { MissionsService } from "./missions.service.js";
import { sendSuccess, sendError, sendValidationError, sendNotFound } from "../../helpers/response.js";
import { MissionSchema, createValidator, createPartialValidator } from "@odyssey/shared";
import { ValidationError, NotFoundError, type AuthenticatedRequest } from "../../types/index.js";
import log from "../../services/logger.js";

/**
 * Missions controller for HTTP request/response handling
 */
export class MissionsController {
  private missionsService: MissionsService;
  private validateMission = createValidator(MissionSchema);
  private validatePartialMission = createPartialValidator(MissionSchema);

  constructor() {
    this.missionsService = new MissionsService();
  }

  /**
   * Create new mission
   */
  createMission = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const startTime = Date.now();
    const requestId = `createMission_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    log.info("Mission creation attempt", {
      requestId,
      username: req.user?.sub,
      missionId: req.body?.id,
      missionName: req.body?.name,
      userAgent: req.get("User-Agent"),
      ip: req.ip,
      timestamp: new Date().toISOString(),
    });

    try {
      // Validate request body
      const { error, value } = this.validateMission.validate(req.body);
      if (error) {
        const duration = Date.now() - startTime;
        log.warn("Mission creation validation failed", {
          requestId,
          username: req.user?.sub,
          missionId: req.body?.id,
          validationErrors: (error as any).fields || error.details?.[0]?.message,
          errorCount: (error as any).count || 1,
          duration,
          ip: req.ip,
        });
        sendValidationError(res, error);
        return;
      }

      const username = req.user!.sub;
      const mission = await this.missionsService.createMission(username, value);

      log.info("Mission creation successful", {
        requestId,
        username,
        missionId: mission.id,
        missionName: mission.name,
        duration: Date.now() - startTime,
        ip: req.ip,
        serversCount: mission.servers?.length || 0,
      });

      sendSuccess(res, mission, "Mission created successfully", 201);
    } catch (error) {
      const duration = Date.now() - startTime;
      log.error("Mission creation failed", {
        requestId,
        username: req.user?.sub,
        missionId: req.body?.id,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        duration,
        ip: req.ip,
        userAgent: req.get("User-Agent"),
      });

      if (error instanceof ValidationError) {
        sendError(res, error.message, 400);
      } else {
        sendError(res, "An error occurred during mission creation", 500);
      }
    }
  };

  /**
   * Get all missions for user
   */
  getAllMissions = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const startTime = Date.now();
    const requestId = `getAllMissions_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    log.info("Get all missions request", {
      requestId,
      username: req.user?.sub,
      ip: req.ip,
      userAgent: req.get("User-Agent"),
      timestamp: new Date().toISOString(),
    });

    try {
      const username = req.user!.sub;
      const missions = await this.missionsService.getAllMissions(username);

      log.info("Get all missions successful", {
        requestId,
        username,
        missionsCount: missions.length,
        duration: Date.now() - startTime,
        ip: req.ip,
      });

      sendSuccess(res, missions);
    } catch (error) {
      const duration = Date.now() - startTime;
      log.error("Get all missions failed", {
        requestId,
        username: req.user?.sub,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        duration,
        ip: req.ip,
        userAgent: req.get("User-Agent"),
      });

      sendError(res, "An error occurred while retrieving missions", 500);
    }
  };

  /**
   * Get specific mission
   */
  getMissionById = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      if (!id) {
        sendError(res, "Mission ID parameter is required", 400);
        return;
      }
      const username = req.user!.sub;
      const mission = await this.missionsService.getMissionById(username, id);
      sendSuccess(res, mission);
    } catch (error) {
      log.error("Get mission error:", error);
      if (error instanceof NotFoundError) {
        sendNotFound(res, "Mission");
      } else {
        sendError(res, "An error occurred while retrieving the mission", 500);
      }
    }
  };

  /**
   * Update mission
   */
  updateMission = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      // Validate request body using partial validation for updates
      const { error, value } = this.validatePartialMission.validate(req.body);
      if (error) {
        sendValidationError(res, error);
        return;
      }

      const { id } = req.params;
      if (!id) {
        sendError(res, "Mission ID parameter is required", 400);
        return;
      }
      const username = req.user!.sub;
      const mission = await this.missionsService.updateMission(username, id, value);
      sendSuccess(res, mission);
    } catch (error) {
      log.error("Update mission error:", error);
      if (error instanceof NotFoundError) {
        sendNotFound(res, "Mission");
      } else {
        sendError(res, "An error occurred while updating the mission", 500);
      }
    }
  };

  /**
   * Delete mission
   */
  deleteMission = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      if (!id) {
        sendError(res, "Mission ID parameter is required", 400);
        return;
      }
      const username = req.user!.sub;
      await this.missionsService.deleteMission(username, id);
      res.status(204).send();
    } catch (error) {
      log.error("Delete mission error:", error);
      if (error instanceof NotFoundError) {
        sendNotFound(res, "Mission");
      } else {
        sendError(res, "An error occurred while deleting the mission", 500);
      }
    }
  };
}
