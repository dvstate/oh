import { MissionsRepository } from "./missions.repository.js";
import { NotFoundError, ValidationError } from "../../types/index.js";
import type { Mission } from "@odyssey/shared";
import log from "../../services/logger.js";
import { randomUUID } from "crypto";

interface MissionDeleteResponse {
  message: string;
  missionId: string;
}

/**
 * Missions service for business logic
 */
export class MissionsService {
  private missionsRepository: MissionsRepository;

  constructor() {
    this.missionsRepository = new MissionsRepository();
  }

  /**
   * Create new mission
   */
  async createMission(username: string, missionData: any): Promise<Mission> {
    const startTime = Date.now();
    const operationId = randomUUID();
    const { id, name, description } = missionData;

    log.info("Mission creation initiated", {
      operationId,
      operation: "create_mission",
      username,
      missionId: id,
      missionName: name,
      hasDescription: !!description,
      serversCount: missionData.servers?.length || 0,
      dashboardsCount: missionData.dashboards?.length || 0,
      timestamp: new Date().toISOString(),
    });

    try {
      // Check if mission already exists for this user
      const existsCheckStart = Date.now();
      const existingMission = await this.missionsRepository.missionExists(username, id);
      const existsCheckDuration = Date.now() - existsCheckStart;

      log.debug("Mission existence check completed", {
        operationId,
        operation: "mission_exists_check",
        username,
        missionId: id,
        exists: existingMission,
        duration: existsCheckDuration,
        timestamp: new Date().toISOString(),
      });

      if (existingMission) {
        log.warn("Mission creation failed - already exists", {
          operationId,
          operation: "create_mission",
          username,
          missionId: id,
          error: "mission_already_exists",
          duration: Date.now() - startTime,
          timestamp: new Date().toISOString(),
        });
        throw new ValidationError("Mission already exists");
      }

      // Create mission object preserving all incoming data
      const mission: Mission = {
        ...missionData, // Preserve all incoming data including servers, dashboards
        name: name.trim(), // Ensure name is trimmed
        description: description || "", // Ensure description has default
        servers: missionData.servers || [], // Preserve servers or default to empty
        dashboards: missionData.dashboards || [], // Preserve dashboards or default to empty
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      // Store mission
      const createStart = Date.now();
      await this.missionsRepository.createMission(username, mission);
      const createDuration = Date.now() - createStart;
      const totalDuration = Date.now() - startTime;

      log.info("Mission created successfully", {
        operationId,
        operation: "create_mission",
        username,
        missionId: id,
        missionName: name,
        hasDescription: !!description,
        descriptionLength: description?.length || 0,
        serversCount: mission.servers.length,
        dashboardsCount: mission.dashboards.length,
        createDuration,
        totalDuration,
        timestamp: new Date().toISOString(),
        lifecycle: "created",
      });

      return mission;
    } catch (error) {
      const totalDuration = Date.now() - startTime;

      log.error("Mission creation failed", {
        operationId,
        operation: "create_mission",
        username,
        missionId: id,
        error: error instanceof Error ? error.message : "Unknown error",
        errorType: error instanceof ValidationError ? "validation" : "system",
        duration: totalDuration,
        timestamp: new Date().toISOString(),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  /**
   * Get all missions for user
   */
  async getAllMissions(username: string): Promise<Mission[]> {
    const startTime = Date.now();
    const operationId = randomUUID();

    log.info("Mission retrieval initiated", {
      operationId,
      operation: "get_all_missions",
      username,
      timestamp: new Date().toISOString(),
    });

    try {
      const missions = await this.missionsRepository.getAllMissions(username);
      const duration = Date.now() - startTime;

      log.info("Missions retrieved successfully", {
        operationId,
        operation: "get_all_missions",
        username,
        missionsCount: missions.length,
        duration,
        timestamp: new Date().toISOString(),
        performance: {
          averageTimePerMission: missions.length > 0 ? Math.round(duration / missions.length) : 0,
          totalMissions: missions.length,
        },
      });

      return missions;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Mission retrieval failed", {
        operationId,
        operation: "get_all_missions",
        username,
        error: error instanceof Error ? error.message : "Unknown error",
        errorType: "system",
        duration,
        timestamp: new Date().toISOString(),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  /**
   * Get mission by ID
   */
  async getMissionById(username: string, missionId: string): Promise<Mission> {
    const startTime = Date.now();
    const operationId = randomUUID();

    log.info("Mission retrieval by ID initiated", {
      operationId,
      operation: "get_mission_by_id",
      username,
      missionId,
      timestamp: new Date().toISOString(),
    });

    try {
      const mission = await this.missionsRepository.getMissionById(username, missionId);
      const duration = Date.now() - startTime;

      if (!mission) {
        log.warn("Mission not found", {
          operationId,
          operation: "get_mission_by_id",
          username,
          missionId,
          error: "mission_not_found",
          duration,
          timestamp: new Date().toISOString(),
        });
        throw new NotFoundError("Mission");
      }

      log.info("Mission retrieved successfully", {
        operationId,
        operation: "get_mission_by_id",
        username,
        missionId,
        missionName: mission.name,
        hasDescription: !!mission.description,
        serversCount: mission.servers?.length || 0,
        dashboardsCount: mission.dashboards?.length || 0,
        createdAt: mission.created_at,
        updatedAt: mission.updated_at,
        duration,
        timestamp: new Date().toISOString(),
      });

      return mission;
    } catch (error) {
      const duration = Date.now() - startTime;

      if (!(error instanceof NotFoundError)) {
        log.error("Mission retrieval by ID failed", {
          operationId,
          operation: "get_mission_by_id",
          username,
          missionId,
          error: error instanceof Error ? error.message : "Unknown error",
          errorType: "system",
          duration,
          timestamp: new Date().toISOString(),
          stack: error instanceof Error ? error.stack : undefined,
        });
      }

      throw error;
    }
  }

  /**
   * Update mission
   */
  async updateMission(username: string, missionId: string, updateData: Partial<Mission>): Promise<Mission> {
    const startTime = Date.now();
    const operationId = randomUUID();

    log.info("Mission update initiated", {
      operationId,
      operation: "update_mission",
      username,
      missionId,
      updateFields: Object.keys(updateData),
      timestamp: new Date().toISOString(),
    });

    try {
      // Get existing mission
      const retrievalStart = Date.now();
      const existingMission = await this.missionsRepository.getMissionById(username, missionId);
      const retrievalDuration = Date.now() - retrievalStart;

      if (!existingMission) {
        log.warn("Mission update failed - not found", {
          operationId,
          operation: "update_mission",
          username,
          missionId,
          error: "mission_not_found",
          duration: Date.now() - startTime,
          timestamp: new Date().toISOString(),
        });
        throw new NotFoundError("Mission");
      }

      // Analyze changes
      const changes = this.analyzeChanges(existingMission, updateData);

      log.debug("Mission update analysis completed", {
        operationId,
        operation: "mission_update_analysis",
        username,
        missionId,
        retrievalDuration,
        changes,
        timestamp: new Date().toISOString(),
      });

      // Update mission with new data while preserving metadata and filling in defaults
      const updatedMission: Mission = {
        ...existingMission, // Start with existing mission
        ...updateData, // Override with new data
        id: missionId, // Ensure ID stays the same
        servers: updateData.servers || existingMission.servers || [],
        dashboards: updateData.dashboards || existingMission.dashboards || [],
        created_at: existingMission.created_at,
        updated_at: new Date().toISOString(),
      };

      // Save updated mission
      const updateStart = Date.now();
      await this.missionsRepository.updateMission(username, missionId, updatedMission);
      const updateDuration = Date.now() - updateStart;
      const totalDuration = Date.now() - startTime;

      log.info("Mission updated successfully", {
        operationId,
        operation: "update_mission",
        username,
        missionId,
        missionName: updatedMission.name,
        changes,
        serversCount: updatedMission.servers?.length || 0,
        dashboardsCount: updatedMission.dashboards?.length || 0,
        retrievalDuration,
        updateDuration,
        totalDuration,
        timestamp: new Date().toISOString(),
        lifecycle: "updated",
      });

      return updatedMission;
    } catch (error) {
      const totalDuration = Date.now() - startTime;

      if (!(error instanceof NotFoundError)) {
        log.error("Mission update failed", {
          operationId,
          operation: "update_mission",
          username,
          missionId,
          updateFields: Object.keys(updateData),
          error: error instanceof Error ? error.message : "Unknown error",
          errorType: "system",
          duration: totalDuration,
          timestamp: new Date().toISOString(),
          stack: error instanceof Error ? error.stack : undefined,
        });
      }

      throw error;
    }
  }

  /**
   * Delete mission
   */
  async deleteMission(username: string, missionId: string): Promise<MissionDeleteResponse> {
    const startTime = Date.now();
    const operationId = randomUUID();

    log.info("Mission deletion initiated", {
      operationId,
      operation: "delete_mission",
      username,
      missionId,
      timestamp: new Date().toISOString(),
    });

    try {
      // Check if mission exists and get mission details for audit trail
      const retrievalStart = Date.now();
      const mission = await this.missionsRepository.getMissionById(username, missionId);
      const retrievalDuration = Date.now() - retrievalStart;

      if (!mission) {
        log.warn("Mission deletion failed - not found", {
          operationId,
          operation: "delete_mission",
          username,
          missionId,
          error: "mission_not_found",
          duration: Date.now() - startTime,
          timestamp: new Date().toISOString(),
        });
        throw new NotFoundError("Mission");
      }

      // Log mission details before deletion for audit trail
      log.info("Mission deletion - pre-deletion audit", {
        operationId,
        operation: "delete_mission_audit",
        username,
        missionId,
        missionName: mission.name,
        hasDescription: !!mission.description,
        serversCount: mission.servers?.length || 0,
        dashboardsCount: mission.dashboards?.length || 0,
        createdAt: mission.created_at,
        updatedAt: mission.updated_at,
        retrievalDuration,
        timestamp: new Date().toISOString(),
      });

      // Delete mission
      const deleteStart = Date.now();
      const deleted = await this.missionsRepository.deleteMission(username, missionId);
      const deleteDuration = Date.now() - deleteStart;
      const totalDuration = Date.now() - startTime;

      if (!deleted) {
        log.error("Mission deletion failed - database operation failed", {
          operationId,
          operation: "delete_mission",
          username,
          missionId,
          missionName: mission.name,
          error: "delete_operation_failed",
          duration: totalDuration,
          timestamp: new Date().toISOString(),
        });
        throw new Error("Failed to delete mission");
      }

      log.info("Mission deleted successfully", {
        operationId,
        operation: "delete_mission",
        username,
        missionId,
        missionName: mission.name,
        serversCount: mission.servers?.length || 0,
        dashboardsCount: mission.dashboards?.length || 0,
        retrievalDuration,
        deleteDuration,
        totalDuration,
        timestamp: new Date().toISOString(),
        lifecycle: "deleted",
      });

      return {
        message: "Mission deleted successfully",
        missionId,
      };
    } catch (error) {
      const totalDuration = Date.now() - startTime;

      if (!(error instanceof NotFoundError)) {
        log.error("Mission deletion failed", {
          operationId,
          operation: "delete_mission",
          username,
          missionId,
          error: error instanceof Error ? error.message : "Unknown error",
          errorType: "system",
          duration: totalDuration,
          timestamp: new Date().toISOString(),
          stack: error instanceof Error ? error.stack : undefined,
        });
      }

      throw error;
    }
  }

  /**
   * Analyze changes between existing and updated mission data
   */
  private analyzeChanges(existing: Mission, updates: Partial<Mission>) {
    const changes: Record<string, any> = {};

    if (updates.name && updates.name !== existing.name) {
      changes.name = { from: existing.name, to: updates.name };
    }

    if (updates.description !== undefined && updates.description !== existing.description) {
      changes.description = {
        from: existing.description || "",
        to: updates.description || "",
        lengthChange: (updates.description?.length || 0) - (existing.description?.length || 0),
      };
    }

    if (updates.servers && JSON.stringify(updates.servers) !== JSON.stringify(existing.servers)) {
      changes.servers = {
        from: existing.servers?.length || 0,
        to: updates.servers.length,
        change: updates.servers.length - (existing.servers?.length || 0),
      };
    }

    if (updates.dashboards && JSON.stringify(updates.dashboards) !== JSON.stringify(existing.dashboards)) {
      changes.dashboards = {
        from: existing.dashboards?.length || 0,
        to: updates.dashboards.length,
        change: updates.dashboards.length - (existing.dashboards?.length || 0),
      };
    }

    return {
      hasChanges: Object.keys(changes).length > 0,
      changedFields: Object.keys(changes),
      fieldChanges: changes,
    };
  }
}
