import { randomUUID } from "crypto";
import { RedisClientType } from "redis";
import { ActiveMission, MissionActivationState } from "@odyssey/shared";
import log from "../../services/logger.js";

/**
 * Active Mission Repository
 * Handles Redis storage for active mission data
 */
export class ActiveMissionRepository {
  private redisClient: RedisClientType;
  private readonly keyPrefix = "active_mission";

  constructor(redisClient: RedisClientType) {
    this.redisClient = redisClient;
  }

  /**
   * Generate Redis key for user's active mission
   */
  private getUserActiveMissionKey(userId: string): string {
    return `${this.keyPrefix}:${userId}`;
  }

  /**
   * Get user's active mission
   */
  async getActiveMission(userId: string): Promise<ActiveMission | null> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Active mission retrieval started", {
      operationId,
      operation: "getActiveMission",
      userId,
      operationType: "read",
      domain: "active-mission",
    });

    try {
      if (!this.redisClient) {
        throw new Error("Redis client not available");
      }

      const key = this.getUserActiveMissionKey(userId);
      const data = await this.redisClient.get(key);
      const duration = Date.now() - startTime;

      if (!data) {
        log.info("No active mission found for user", {
          operationId,
          operation: "getActiveMission",
          userId,
          operationType: "read",
          domain: "active-mission",
          duration,
          success: true,
          result: "no_active_mission",
        });
        return null;
      }

      const parsed = JSON.parse(data);

      // Ensure state field exists for backward compatibility
      if (!parsed.state) {
        parsed.state = parsed.missionId
          ? MissionActivationState.ACTIVATED_MISSION
          : MissionActivationState.NO_ACTIVE_MISSION;
        parsed.lastStateUpdate = new Date().toISOString();
      }

      const activeMission = parsed as ActiveMission;

      log.info("Active mission retrieval successful", {
        operationId,
        operation: "getActiveMission",
        userId,
        operationType: "read",
        domain: "active-mission",
        duration,
        success: true,
        missionId: activeMission.missionId,
        activatedAt: activeMission.activatedAt,
        state: activeMission.state,
      });

      return activeMission;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Active mission retrieval failed", {
        operationId,
        operation: "getActiveMission",
        userId,
        operationType: "read",
        domain: "active-mission",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to retrieve active mission");
    }
  }

  /**
   * Set user's active mission
   */
  async setActiveMission(userId: string, missionId: string): Promise<ActiveMission> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Active mission activation started", {
      operationId,
      operation: "setActiveMission",
      userId,
      missionId,
      operationType: "write",
      domain: "active-mission",
    });

    try {
      if (!this.redisClient) {
        throw new Error("Redis client not available");
      }

      const now = new Date().toISOString();
      const activeMission: ActiveMission = {
        missionId,
        activatedAt: now,
        state: MissionActivationState.ACTIVATING_MISSION,
        lastStateUpdate: now,
      };

      const key = this.getUserActiveMissionKey(userId);
      await this.redisClient.set(key, JSON.stringify(activeMission));
      const duration = Date.now() - startTime;

      log.info("Active mission activation successful", {
        operationId,
        operation: "setActiveMission",
        userId,
        missionId,
        operationType: "write",
        domain: "active-mission",
        duration,
        success: true,
        activatedAt: now,
        state: activeMission.state,
      });

      return activeMission;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Active mission activation failed", {
        operationId,
        operation: "setActiveMission",
        userId,
        missionId,
        operationType: "write",
        domain: "active-mission",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to set active mission");
    }
  }

  /**
   * Update mission activation state
   */
  async updateState(userId: string, state: MissionActivationState): Promise<ActiveMission> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Active mission state update started", {
      operationId,
      operation: "updateState",
      userId,
      newState: state,
      operationType: "update",
      domain: "active-mission",
    });

    try {
      if (!this.redisClient) {
        throw new Error("Redis client not available");
      }

      // Get current active mission
      const current = await this.getActiveMission(userId);

      if (!current) {
        throw new Error("No active mission to update state for");
      }

      // Update state and timestamp
      const updated: ActiveMission = {
        ...current,
        state,
        lastStateUpdate: new Date().toISOString(),
      };

      const key = this.getUserActiveMissionKey(userId);
      await this.redisClient.set(key, JSON.stringify(updated));
      const duration = Date.now() - startTime;

      log.info("Active mission state update successful", {
        operationId,
        operation: "updateState",
        userId,
        previousState: current.state,
        newState: state,
        operationType: "update",
        domain: "active-mission",
        duration,
        success: true,
        missionId: updated.missionId,
      });

      return updated;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Active mission state update failed", {
        operationId,
        operation: "updateState",
        userId,
        newState: state,
        operationType: "update",
        domain: "active-mission",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to update mission state");
    }
  }

  /**
   * Get all active missions across all users
   * Used for admin operations that need to check if any missions are active
   */
  async getAllActiveMissions(): Promise<{ userId: string; mission: ActiveMission }[]> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("All active missions retrieval started", {
      operationId,
      operation: "getAllActiveMissions",
      operationType: "read",
      domain: "active-mission",
    });

    try {
      if (!this.redisClient) {
        throw new Error("Redis client not available");
      }

      const activeMissions: { userId: string; mission: ActiveMission }[] = [];

      // Use SCAN to find all active_mission:* keys (safer than KEYS for production)
      let cursor = 0;
      do {
        const result = await this.redisClient.scan(cursor, {
          MATCH: `${this.keyPrefix}:*`,
          COUNT: 100,
        });
        cursor = result.cursor;

        for (const key of result.keys) {
          const data = await this.redisClient.get(key);
          if (data) {
            const mission = JSON.parse(data) as ActiveMission;
            // Only include missions that are actually active (have a missionId)
            if (mission.missionId) {
              const userId = key.replace(`${this.keyPrefix}:`, "");
              activeMissions.push({ userId, mission });
            }
          }
        }
      } while (cursor !== 0);

      const duration = Date.now() - startTime;

      log.info("All active missions retrieval successful", {
        operationId,
        operation: "getAllActiveMissions",
        operationType: "read",
        domain: "active-mission",
        duration,
        success: true,
        activeMissionCount: activeMissions.length,
        users: activeMissions.map((m) => m.userId),
      });

      return activeMissions;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("All active missions retrieval failed", {
        operationId,
        operation: "getAllActiveMissions",
        operationType: "read",
        domain: "active-mission",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to retrieve all active missions");
    }
  }

  /**
   * Clear user's active mission
   */
  async clearActiveMission(userId: string): Promise<void> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Active mission deactivation started", {
      operationId,
      operation: "clearActiveMission",
      userId,
      operationType: "delete",
      domain: "active-mission",
    });

    try {
      if (!this.redisClient) {
        throw new Error("Redis client not available");
      }

      // Set state to NO_ACTIVE_MISSION before clearing for audit trail
      const current = await this.getActiveMission(userId);

      if (current) {
        const cleared: ActiveMission = {
          ...current,
          missionId: null,
          activatedAt: null,
          state: MissionActivationState.NO_ACTIVE_MISSION,
          lastStateUpdate: new Date().toISOString(),
        };

        const key = this.getUserActiveMissionKey(userId);
        await this.redisClient.set(key, JSON.stringify(cleared));
      }

      // Delete the key after setting state
      const key = this.getUserActiveMissionKey(userId);
      const deleted = await this.redisClient.del(key);
      const duration = Date.now() - startTime;

      log.info("Active mission deactivation successful", {
        operationId,
        operation: "clearActiveMission",
        userId,
        operationType: "delete",
        domain: "active-mission",
        duration,
        success: true,
        keysDeleted: deleted,
      });
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Active mission deactivation failed", {
        operationId,
        operation: "clearActiveMission",
        userId,
        operationType: "delete",
        domain: "active-mission",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to clear active mission");
    }
  }
}
