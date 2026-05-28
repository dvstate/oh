import { randomUUID } from "crypto";
import { RedisClientType } from "redis";
import { ActiveMission, MissionActivationState } from "@odyssey/shared/active-mission";
import { ActiveMissionRepository } from "./active-mission.repository.js";
import { MissionsRepository } from "../missions/missions.repository.js";
import log from "../../services/logger.js";

/**
 * Active Mission Service
 * Handles business logic for active mission management
 */
export class ActiveMissionService {
  private repository: ActiveMissionRepository;
  private missionsRepository: MissionsRepository;

  constructor(redisClient: RedisClientType) {
    this.repository = new ActiveMissionRepository(redisClient);
    this.missionsRepository = new MissionsRepository();
  }

  /**
   * Get user's active mission
   */
  async getActiveMission(userId: string): Promise<ActiveMission | null> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Active mission service retrieval started", {
      operationId,
      operation: "getActiveMission",
      userId,
      operationType: "read",
      domain: "active-mission-service",
    });

    try {
      const activeMission = await this.repository.getActiveMission(userId);
      const duration = Date.now() - startTime;

      log.info("Active mission service retrieval successful", {
        operationId,
        operation: "getActiveMission",
        userId,
        operationType: "read",
        domain: "active-mission-service",
        duration,
        success: true,
        hasActiveMission: !!activeMission,
        missionId: activeMission?.missionId,
        state: activeMission?.state,
      });

      return activeMission;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Active mission service retrieval failed", {
        operationId,
        operation: "getActiveMission",
        userId,
        operationType: "read",
        domain: "active-mission-service",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to retrieve active mission");
    }
  }

  /**
   * Set user's active mission with validation
   */
  async setActiveMission(userId: string, missionId: string): Promise<ActiveMission> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Active mission service activation started", {
      operationId,
      operation: "setActiveMission",
      userId,
      missionId,
      operationType: "write",
      domain: "active-mission-service",
    });

    try {
      // Validate that the mission exists and belongs to the user
      const mission = await this.missionsRepository.getMissionById(userId, missionId);
      if (!mission) {
        const duration = Date.now() - startTime;

        log.warn("Active mission activation failed - mission not found", {
          operationId,
          operation: "setActiveMission",
          userId,
          missionId,
          operationType: "write",
          domain: "active-mission-service",
          duration,
          success: false,
          reason: "mission_not_found",
        });

        throw new Error(`Mission with ID '${missionId}' not found or does not belong to user`);
      }

      // Set the active mission
      const activeMission = await this.repository.setActiveMission(userId, missionId);
      const duration = Date.now() - startTime;

      log.info("Active mission service activation successful", {
        operationId,
        operation: "setActiveMission",
        userId,
        missionId,
        operationType: "write",
        domain: "active-mission-service",
        duration,
        success: true,
        missionName: mission.name,
        activatedAt: activeMission.activatedAt,
        state: activeMission.state,
      });

      return activeMission;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Active mission service activation failed", {
        operationId,
        operation: "setActiveMission",
        userId,
        missionId,
        operationType: "write",
        domain: "active-mission-service",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      if (error instanceof Error && error.message.includes("not found")) {
        throw error; // Re-throw validation errors as-is
      }
      throw new Error("Failed to set active mission");
    }
  }

  /**
   * Update mission activation state
   */
  async updateState(userId: string, state: MissionActivationState): Promise<ActiveMission> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Active mission service state update started", {
      operationId,
      operation: "updateState",
      userId,
      newState: state,
      operationType: "update",
      domain: "active-mission-service",
    });

    try {
      // Get current state for audit trail
      const current = await this.repository.getActiveMission(userId);
      const previousState = current?.state || MissionActivationState.NO_ACTIVE_MISSION;

      // Update state
      const updated = await this.repository.updateState(userId, state);
      const duration = Date.now() - startTime;

      log.info("Active mission service state update successful", {
        operationId,
        operation: "updateState",
        userId,
        previousState,
        newState: state,
        operationType: "update",
        domain: "active-mission-service",
        duration,
        success: true,
        missionId: updated.missionId,
      });

      return updated;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Active mission service state update failed", {
        operationId,
        operation: "updateState",
        userId,
        newState: state,
        operationType: "update",
        domain: "active-mission-service",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to update mission state");
    }
  }

  /**
   * Clear user's active mission
   */
  async clearActiveMission(userId: string): Promise<void> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Active mission service deactivation started", {
      operationId,
      operation: "clearActiveMission",
      userId,
      operationType: "delete",
      domain: "active-mission-service",
    });

    try {
      // Get current active mission for audit trail
      const currentActiveMission = await this.repository.getActiveMission(userId);

      await this.repository.clearActiveMission(userId);
      const duration = Date.now() - startTime;

      log.info("Active mission service deactivation successful", {
        operationId,
        operation: "clearActiveMission",
        userId,
        operationType: "delete",
        domain: "active-mission-service",
        duration,
        success: true,
        previousMissionId: currentActiveMission?.missionId,
        deactivatedAt: new Date().toISOString(),
      });
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Active mission service deactivation failed", {
        operationId,
        operation: "clearActiveMission",
        userId,
        operationType: "delete",
        domain: "active-mission-service",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to clear active mission");
    }
  }
}
