import { getRedisClient } from "../../services/redis.js";
import type { RedisClientType } from "redis";
import type { Mission } from "@odyssey/shared";
import log from "../../services/logger.js";
import { randomUUID } from "crypto";

/**
 * Missions repository for data access operations
 */
export class MissionsRepository {
  private redis: RedisClientType | null = null;

  /**
   * Get Redis client (lazy initialization)
   */
  private getRedis(): RedisClientType {
    if (!this.redis) {
      this.redis = getRedisClient();
      if (!this.redis) {
        throw new Error("Redis client not available. Ensure Redis is connected.");
      }
    }
    return this.redis;
  }

  /**
   * Helper function to get mission key
   */
  private getMissionKey(username: string, missionId: string): string {
    return `mission:${username}:${missionId}`;
  }

  /**
   * Helper function to get mission index key
   */
  private getMissionIndexKey(username: string): string {
    return `mission_index:${username}`;
  }

  /**
   * Get mission by ID and username
   */
  async getMissionById(username: string, missionId: string): Promise<Mission | null> {
    const startTime = Date.now();
    const operationId = randomUUID();
    const missionKey = this.getMissionKey(username, missionId);

    log.debug("Redis operation initiated - get mission by ID", {
      operationId,
      operation: "redis_get_mission",
      username,
      missionId,
      redisKey: missionKey,
      timestamp: new Date().toISOString(),
    });

    try {
      const redis = this.getRedis();
      const redisGetStart = Date.now();
      const missionJson = await redis.get(missionKey);
      const redisGetDuration = Date.now() - redisGetStart;
      const totalDuration = Date.now() - startTime;

      if (missionJson) {
        const parseStart = Date.now();
        const mission = JSON.parse(missionJson);
        const parseDuration = Date.now() - parseStart;

        log.debug("Redis operation completed - mission found", {
          operationId,
          operation: "redis_get_mission",
          username,
          missionId,
          redisKey: missionKey,
          found: true,
          dataSize: missionJson.length,
          redisGetDuration,
          parseDuration,
          totalDuration,
          timestamp: new Date().toISOString(),
        });

        return mission;
      } else {
        log.debug("Redis operation completed - mission not found", {
          operationId,
          operation: "redis_get_mission",
          username,
          missionId,
          redisKey: missionKey,
          found: false,
          redisGetDuration,
          totalDuration,
          timestamp: new Date().toISOString(),
        });

        return null;
      }
    } catch (error) {
      const totalDuration = Date.now() - startTime;

      log.error("Redis operation failed - get mission by ID", {
        operationId,
        operation: "redis_get_mission",
        username,
        missionId,
        redisKey: missionKey,
        error: error instanceof Error ? error.message : "Unknown error",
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
    const indexKey = this.getMissionIndexKey(username);

    log.debug("Redis operation initiated - get all missions", {
      operationId,
      operation: "redis_get_all_missions",
      username,
      indexKey,
      timestamp: new Date().toISOString(),
    });

    try {
      const redis = this.getRedis();

      // Get mission IDs from index
      const indexGetStart = Date.now();
      const missionIds = await redis.sMembers(indexKey);
      const indexGetDuration = Date.now() - indexGetStart;

      log.debug("Redis index operation completed", {
        operationId,
        operation: "redis_smembers",
        username,
        indexKey,
        missionIdsCount: missionIds.length,
        missionIds,
        duration: indexGetDuration,
        timestamp: new Date().toISOString(),
      });

      if (missionIds.length === 0) {
        const totalDuration = Date.now() - startTime;

        log.debug("Redis operation completed - no missions found", {
          operationId,
          operation: "redis_get_all_missions",
          username,
          missionsCount: 0,
          indexGetDuration,
          totalDuration,
          timestamp: new Date().toISOString(),
        });

        return [];
      }

      // Retrieve individual missions
      const missions: Mission[] = [];
      const missionRetrievalStart = Date.now();
      let totalDataSize = 0;
      let successfulRetrievals = 0;
      let failedRetrievals = 0;

      for (const missionId of missionIds) {
        const missionKey = this.getMissionKey(username, missionId);
        const missionGetStart = Date.now();

        try {
          const missionJson = await redis.get(missionKey);
          const missionGetDuration = Date.now() - missionGetStart;

          if (missionJson) {
            const parseStart = Date.now();
            const mission = JSON.parse(missionJson);
            const parseDuration = Date.now() - parseStart;

            missions.push(mission);
            totalDataSize += missionJson.length;
            successfulRetrievals++;

            log.debug("Mission retrieved successfully", {
              operationId,
              operation: "redis_get_individual_mission",
              username,
              missionId,
              missionKey,
              dataSize: missionJson.length,
              missionGetDuration,
              parseDuration,
              timestamp: new Date().toISOString(),
            });
          } else {
            failedRetrievals++;

            log.warn("Mission data missing for ID in index", {
              operationId,
              operation: "redis_get_individual_mission",
              username,
              missionId,
              missionKey,
              issue: "mission_data_missing",
              missionGetDuration,
              timestamp: new Date().toISOString(),
            });
          }
        } catch (missionError) {
          failedRetrievals++;

          log.error("Failed to retrieve individual mission", {
            operationId,
            operation: "redis_get_individual_mission",
            username,
            missionId,
            missionKey,
            error: missionError instanceof Error ? missionError.message : "Unknown error",
            duration: Date.now() - missionGetStart,
            timestamp: new Date().toISOString(),
          });
        }
      }

      const missionRetrievalDuration = Date.now() - missionRetrievalStart;

      // Sort missions by created_at (newest first)
      const sortStart = Date.now();
      missions.sort((a, b) => {
        const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
        return dateB - dateA;
      });
      const sortDuration = Date.now() - sortStart;
      const totalDuration = Date.now() - startTime;

      log.debug("Redis operation completed - all missions retrieved", {
        operationId,
        operation: "redis_get_all_missions",
        username,
        indexKey,
        totalMissionIds: missionIds.length,
        successfulRetrievals,
        failedRetrievals,
        finalMissionsCount: missions.length,
        totalDataSize,
        indexGetDuration,
        missionRetrievalDuration,
        sortDuration,
        totalDuration,
        performance: {
          averageRetrievalTime:
            successfulRetrievals > 0 ? Math.round(missionRetrievalDuration / successfulRetrievals) : 0,
          averageDataSize: successfulRetrievals > 0 ? Math.round(totalDataSize / successfulRetrievals) : 0,
          retrievalSuccessRate:
            missionIds.length > 0 ? Math.round((successfulRetrievals / missionIds.length) * 100) : 100,
        },
        timestamp: new Date().toISOString(),
      });

      return missions;
    } catch (error) {
      const totalDuration = Date.now() - startTime;

      log.error("Redis operation failed - get all missions", {
        operationId,
        operation: "redis_get_all_missions",
        username,
        indexKey,
        error: error instanceof Error ? error.message : "Unknown error",
        duration: totalDuration,
        timestamp: new Date().toISOString(),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  /**
   * Create new mission
   */
  async createMission(username: string, mission: Mission): Promise<Mission> {
    const startTime = Date.now();
    const operationId = randomUUID();
    const missionKey = this.getMissionKey(username, mission.id);
    const indexKey = this.getMissionIndexKey(username);

    log.debug("Redis operation initiated - create mission", {
      operationId,
      operation: "redis_create_mission",
      username,
      missionId: mission.id,
      missionKey,
      indexKey,
      timestamp: new Date().toISOString(),
    });

    try {
      const redis = this.getRedis();
      const missionJson = JSON.stringify(mission);

      // Store mission in Redis
      const setStart = Date.now();
      await redis.set(missionKey, missionJson);
      const setDuration = Date.now() - setStart;

      // Add mission ID to user's mission index
      const sAddStart = Date.now();
      await redis.sAdd(indexKey, mission.id);
      const sAddDuration = Date.now() - sAddStart;
      const totalDuration = Date.now() - startTime;

      log.debug("Redis operation completed - mission created", {
        operationId,
        operation: "redis_create_mission",
        username,
        missionId: mission.id,
        missionKey,
        indexKey,
        dataSize: missionJson.length,
        setDuration,
        sAddDuration,
        totalDuration,
        timestamp: new Date().toISOString(),
      });

      return mission;
    } catch (error) {
      const totalDuration = Date.now() - startTime;

      log.error("Redis operation failed - create mission", {
        operationId,
        operation: "redis_create_mission",
        username,
        missionId: mission.id,
        missionKey,
        indexKey,
        error: error instanceof Error ? error.message : "Unknown error",
        duration: totalDuration,
        timestamp: new Date().toISOString(),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  /**
   * Update mission
   */
  async updateMission(username: string, missionId: string, updates: Mission): Promise<Mission> {
    const startTime = Date.now();
    const operationId = randomUUID();
    const missionKey = this.getMissionKey(username, missionId);

    log.debug("Redis operation initiated - update mission", {
      operationId,
      operation: "redis_update_mission",
      username,
      missionId,
      missionKey,
      timestamp: new Date().toISOString(),
    });

    try {
      const updatedMission: Mission = {
        ...updates,
        updated_at: new Date().toISOString(),
      };

      const redis = this.getRedis();
      const missionJson = JSON.stringify(updatedMission);

      const setStart = Date.now();
      await redis.set(missionKey, missionJson);
      const setDuration = Date.now() - setStart;
      const totalDuration = Date.now() - startTime;

      log.debug("Redis operation completed - mission updated", {
        operationId,
        operation: "redis_update_mission",
        username,
        missionId,
        missionKey,
        dataSize: missionJson.length,
        setDuration,
        totalDuration,
        timestamp: new Date().toISOString(),
      });

      return updatedMission;
    } catch (error) {
      const totalDuration = Date.now() - startTime;

      log.error("Redis operation failed - update mission", {
        operationId,
        operation: "redis_update_mission",
        username,
        missionId,
        missionKey,
        error: error instanceof Error ? error.message : "Unknown error",
        duration: totalDuration,
        timestamp: new Date().toISOString(),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  /**
   * Delete mission
   */
  async deleteMission(username: string, missionId: string): Promise<boolean> {
    const startTime = Date.now();
    const operationId = randomUUID();
    const missionKey = this.getMissionKey(username, missionId);
    const indexKey = this.getMissionIndexKey(username);

    log.debug("Redis operation initiated - delete mission", {
      operationId,
      operation: "redis_delete_mission",
      username,
      missionId,
      missionKey,
      indexKey,
      timestamp: new Date().toISOString(),
    });

    try {
      const redis = this.getRedis();

      // Delete mission from Redis
      const delStart = Date.now();
      const deleted = await redis.del(missionKey);
      const delDuration = Date.now() - delStart;

      // Remove mission ID from user's mission index
      const sRemStart = Date.now();
      await redis.sRem(indexKey, missionId);
      const sRemDuration = Date.now() - sRemStart;
      const totalDuration = Date.now() - startTime;

      const success = deleted > 0;

      log.debug("Redis operation completed - mission deletion", {
        operationId,
        operation: "redis_delete_mission",
        username,
        missionId,
        missionKey,
        indexKey,
        success,
        deletedCount: deleted,
        delDuration,
        sRemDuration,
        totalDuration,
        timestamp: new Date().toISOString(),
      });

      return success;
    } catch (error) {
      const totalDuration = Date.now() - startTime;

      log.error("Redis operation failed - delete mission", {
        operationId,
        operation: "redis_delete_mission",
        username,
        missionId,
        missionKey,
        indexKey,
        error: error instanceof Error ? error.message : "Unknown error",
        duration: totalDuration,
        timestamp: new Date().toISOString(),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  /**
   * Check if mission exists for user
   */
  async missionExists(username: string, missionId: string): Promise<boolean> {
    const mission = await this.getMissionById(username, missionId);
    return mission !== null;
  }
}
