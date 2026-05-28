import crypto from "crypto";
import { randomUUID } from "crypto";
import type { RedisClientType } from "redis";
import type { HealthCheck } from "@odyssey/shared/health";
import log from "../../services/logger.js";

interface HealthCheckDeleteResponse {
  deletedHealthCheckId: string;
}

export class HealthChecksRepository {
  private redisClient: RedisClientType;

  constructor(redisClient: RedisClientType) {
    this.redisClient = redisClient;
  }

  // Helper methods for Redis keys
  private getUserHealthChecksKey(username: string): string {
    return `user:${username}:health-checks`;
  }

  private getUserHealthCheckKey(username: string, healthCheckId: string): string {
    return `user:${username}:health-checks:${healthCheckId}`;
  }

  // Generate hash for health check
  private generateHealthCheckHash(healthCheckData: Partial<HealthCheck>): string {
    const hashData = {
      id: healthCheckData.id,
      prettyName: healthCheckData.prettyName,
      prettyDesc: healthCheckData.prettyDesc,
      defaultStatus: healthCheckData.defaultStatus,
      rules: healthCheckData.rules || [],
      ruleEvaluation: healthCheckData.ruleEvaluation,
    };
    return crypto.createHash("sha256").update(JSON.stringify(hashData)).digest("hex");
  }

  // Get all health checks for a user
  async getAllHealthChecks(username: string): Promise<HealthCheck[]> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Redis health checks retrieval started", {
      operationId,
      operation: "getAllHealthChecks",
      username,
      layer: "repository",
      domain: "health-checks",
      redisOperation: "sMembers + get (bulk)",
    });

    try {
      const healthChecksKey = this.getUserHealthChecksKey(username);

      // Get health check IDs
      const sMembersStart = Date.now();
      const healthCheckIds = await this.redisClient.sMembers(healthChecksKey);
      const sMembersDuration = Date.now() - sMembersStart;

      log.info("Redis sMembers operation completed", {
        operationId,
        operation: "getAllHealthChecks",
        username,
        layer: "repository",
        domain: "health-checks",
        redisOperation: "sMembers",
        duration: sMembersDuration,
        healthCheckIdsCount: healthCheckIds.length,
        redisKey: healthChecksKey,
      });

      if (healthCheckIds.length === 0) {
        const totalDuration = Date.now() - startTime;

        log.info("Redis health checks retrieval completed - empty result", {
          operationId,
          operation: "getAllHealthChecks",
          username,
          layer: "repository",
          domain: "health-checks",
          duration: totalDuration,
          healthCheckCount: 0,
          success: true,
        });

        return [];
      }

      // Get individual health checks
      const healthChecks: HealthCheck[] = [];
      let totalGetDuration = 0;
      let totalDataSize = 0;
      let successfulGets = 0;

      for (const healthCheckId of healthCheckIds) {
        const healthCheckKey = this.getUserHealthCheckKey(username, healthCheckId);

        const getStart = Date.now();
        const healthCheckData = await this.redisClient.get(healthCheckKey);
        const getDuration = Date.now() - getStart;

        totalGetDuration += getDuration;

        if (healthCheckData) {
          const dataSize = Buffer.byteLength(healthCheckData, "utf8");
          totalDataSize += dataSize;
          successfulGets++;

          try {
            const parseStart = Date.now();
            const parsedHealthCheck = JSON.parse(healthCheckData);
            const parseDuration = Date.now() - parseStart;

            healthChecks.push(parsedHealthCheck);

            log.debug("Redis health check retrieved and parsed", {
              operationId,
              operation: "getAllHealthChecks",
              username,
              healthCheckId,
              layer: "repository",
              domain: "health-checks",
              redisOperation: "get",
              getDuration,
              parseDuration,
              dataSize,
              redisKey: healthCheckKey,
            });
          } catch (parseError) {
            log.error("JSON parse error for health check", {
              operationId,
              operation: "getAllHealthChecks",
              username,
              healthCheckId,
              layer: "repository",
              domain: "health-checks",
              error: parseError instanceof Error ? parseError.message : String(parseError),
              dataSize: Buffer.byteLength(healthCheckData, "utf8"),
            });
          }
        } else {
          log.warn("Health check ID found in set but data missing", {
            operationId,
            operation: "getAllHealthChecks",
            username,
            healthCheckId,
            layer: "repository",
            domain: "health-checks",
            redisKey: healthCheckKey,
          });
        }
      }

      // Sort by ID for consistent ordering
      const sortStart = Date.now();
      const sortedHealthChecks = healthChecks.sort((a, b) => a.id.localeCompare(b.id));
      const sortDuration = Date.now() - sortStart;

      const totalDuration = Date.now() - startTime;

      log.info("Redis health checks retrieval completed", {
        operationId,
        operation: "getAllHealthChecks",
        username,
        layer: "repository",
        domain: "health-checks",
        duration: totalDuration,
        sMembersDuration,
        totalGetDuration,
        sortDuration,
        healthCheckIdsCount: healthCheckIds.length,
        healthCheckCount: sortedHealthChecks.length,
        successfulGets,
        totalDataSize,
        averageDataSize: successfulGets > 0 ? Math.round(totalDataSize / successfulGets) : 0,
        success: true,
      });

      return sortedHealthChecks;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Redis health checks retrieval failed", {
        operationId,
        operation: "getAllHealthChecks",
        username,
        layer: "repository",
        domain: "health-checks",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  // Get a specific health check by ID
  async getHealthCheckById(username: string, healthCheckId: string): Promise<HealthCheck | null> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Redis health check retrieval by ID started", {
      operationId,
      operation: "getHealthCheckById",
      username,
      healthCheckId,
      layer: "repository",
      domain: "health-checks",
      redisOperation: "get",
    });

    try {
      const healthCheckKey = this.getUserHealthCheckKey(username, healthCheckId);

      const getStart = Date.now();
      const healthCheckData = await this.redisClient.get(healthCheckKey);
      const getDuration = Date.now() - getStart;

      if (!healthCheckData) {
        const totalDuration = Date.now() - startTime;

        log.info("Redis health check retrieval by ID completed - not found", {
          operationId,
          operation: "getHealthCheckById",
          username,
          healthCheckId,
          layer: "repository",
          domain: "health-checks",
          redisOperation: "get",
          duration: totalDuration,
          getDuration,
          found: false,
          redisKey: healthCheckKey,
        });

        return null;
      }

      const dataSize = Buffer.byteLength(healthCheckData, "utf8");

      const parseStart = Date.now();
      const parsedHealthCheck = JSON.parse(healthCheckData);
      const parseDuration = Date.now() - parseStart;

      const totalDuration = Date.now() - startTime;

      log.info("Redis health check retrieval by ID completed", {
        operationId,
        operation: "getHealthCheckById",
        username,
        healthCheckId,
        layer: "repository",
        domain: "health-checks",
        redisOperation: "get",
        duration: totalDuration,
        getDuration,
        parseDuration,
        dataSize,
        found: true,
        redisKey: healthCheckKey,
        success: true,
      });

      return parsedHealthCheck;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Redis health check retrieval by ID failed", {
        operationId,
        operation: "getHealthCheckById",
        username,
        healthCheckId,
        layer: "repository",
        domain: "health-checks",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  // Check if health check exists
  async healthCheckExists(username: string, healthCheckId: string): Promise<boolean> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.debug("Redis health check existence check started", {
      operationId,
      operation: "healthCheckExists",
      username,
      healthCheckId,
      layer: "repository",
      domain: "health-checks",
      redisOperation: "exists",
    });

    try {
      const healthCheckKey = this.getUserHealthCheckKey(username, healthCheckId);

      const existsStart = Date.now();
      const exists = await this.redisClient.exists(healthCheckKey);
      const existsDuration = Date.now() - existsStart;

      const result = exists === 1;
      const totalDuration = Date.now() - startTime;

      log.debug("Redis health check existence check completed", {
        operationId,
        operation: "healthCheckExists",
        username,
        healthCheckId,
        layer: "repository",
        domain: "health-checks",
        redisOperation: "exists",
        duration: totalDuration,
        existsDuration,
        exists: result,
        redisKey: healthCheckKey,
        success: true,
      });

      return result;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Redis health check existence check failed", {
        operationId,
        operation: "healthCheckExists",
        username,
        healthCheckId,
        layer: "repository",
        domain: "health-checks",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  // Create a new health check
  async createHealthCheck(username: string, healthCheckData: HealthCheck): Promise<HealthCheck> {
    const operationId = randomUUID();
    const startTime = Date.now();
    const healthCheckId = healthCheckData.id;

    log.info("Redis health check creation started", {
      operationId,
      operation: "createHealthCheck",
      username,
      healthCheckId,
      layer: "repository",
      domain: "health-checks",
      redisOperation: "set + sAdd",
    });

    try {
      const healthChecksKey = this.getUserHealthChecksKey(username);
      const healthCheckKey = this.getUserHealthCheckKey(username, healthCheckId);

      // Create health check with metadata
      const now = new Date().toISOString();
      const completeHealthCheckData: HealthCheck = {
        ...healthCheckData,
        hash: this.generateHealthCheckHash(healthCheckData),
        lastModified: now,
        created_at: now,
        updated_at: now,
      } as HealthCheck;

      const jsonData = JSON.stringify(completeHealthCheckData);
      const dataSize = Buffer.byteLength(jsonData, "utf8");

      // Store health check
      const setStart = Date.now();
      await this.redisClient.set(healthCheckKey, jsonData);
      const setDuration = Date.now() - setStart;

      // Add to user's health checks set
      const sAddStart = Date.now();
      await this.redisClient.sAdd(healthChecksKey, healthCheckId);
      const sAddDuration = Date.now() - sAddStart;

      const totalDuration = Date.now() - startTime;

      log.info("Redis health check creation completed", {
        operationId,
        operation: "createHealthCheck",
        username,
        healthCheckId,
        layer: "repository",
        domain: "health-checks",
        redisOperation: "set + sAdd",
        duration: totalDuration,
        setDuration,
        sAddDuration,
        dataSize,
        healthCheckName: healthCheckData.prettyName,
        ruleEvaluation: healthCheckData.ruleEvaluation,
        rulesCount: healthCheckData.rules?.length || 0,
        redisKeys: [healthCheckKey, healthChecksKey],
        success: true,
      });

      return completeHealthCheckData;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Redis health check creation failed", {
        operationId,
        operation: "createHealthCheck",
        username,
        healthCheckId,
        layer: "repository",
        domain: "health-checks",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  // Update an existing health check
  async updateHealthCheck(
    username: string,
    currentId: string,
    updateData: Partial<HealthCheck>,
  ): Promise<HealthCheck | null> {
    const operationId = randomUUID();
    const startTime = Date.now();
    const newId = updateData.id || currentId;

    log.info("Redis health check update started", {
      operationId,
      operation: "updateHealthCheck",
      username,
      currentId,
      newId,
      layer: "repository",
      domain: "health-checks",
      redisOperation: "get + set + conditional(del + sRem + sAdd)",
      idChange: newId !== currentId,
    });

    try {
      const currentHealthCheckKey = this.getUserHealthCheckKey(username, currentId);

      // Get existing data
      const getStart = Date.now();
      const existingData = await this.redisClient.get(currentHealthCheckKey);
      const getDuration = Date.now() - getStart;

      if (!existingData) {
        const totalDuration = Date.now() - startTime;

        log.info("Redis health check update completed - not found", {
          operationId,
          operation: "updateHealthCheck",
          username,
          currentId,
          layer: "repository",
          domain: "health-checks",
          duration: totalDuration,
          getDuration,
          found: false,
          redisKey: currentHealthCheckKey,
        });

        return null;
      }

      const originalDataSize = Buffer.byteLength(existingData, "utf8");
      const existingHealthCheck: HealthCheck = JSON.parse(existingData);

      let idChangeDuration = 0;

      // Handle ID change
      if (newId !== currentId) {
        const healthChecksKey = this.getUserHealthChecksKey(username);
        const newHealthCheckKey = this.getUserHealthCheckKey(username, newId);

        // Check if new ID already exists
        const existsStart = Date.now();
        const existsWithNewId = await this.redisClient.exists(newHealthCheckKey);
        const existsDuration = Date.now() - existsStart;

        if (existsWithNewId === 1) {
          const totalDuration = Date.now() - startTime;

          log.warn("Redis health check update failed - new ID already exists", {
            operationId,
            operation: "updateHealthCheck",
            username,
            currentId,
            newId,
            layer: "repository",
            domain: "health-checks",
            duration: totalDuration,
            existsDuration,
            reason: "id_conflict",
          });

          throw new Error(`Health check with ID "${newId}" already exists`);
        }

        // Remove old key and add new key
        const idChangeStart = Date.now();
        await this.redisClient.del(currentHealthCheckKey);
        await this.redisClient.sRem(healthChecksKey, currentId);
        await this.redisClient.sAdd(healthChecksKey, newId);
        idChangeDuration = Date.now() - idChangeStart;

        log.debug("Redis health check ID change completed", {
          operationId,
          operation: "updateHealthCheck",
          username,
          currentId,
          newId,
          layer: "repository",
          domain: "health-checks",
          idChangeDuration,
          redisOperations: ["del", "sRem", "sAdd"],
        });
      }

      // Merge updates with existing data
      const updatedHealthCheck: HealthCheck = {
        ...existingHealthCheck,
        ...updateData,
        hash: this.generateHealthCheckHash({ ...existingHealthCheck, ...updateData }),
        lastModified: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      } as HealthCheck;

      // Store updated health check
      const finalKey = newId !== currentId ? this.getUserHealthCheckKey(username, newId) : currentHealthCheckKey;
      const jsonData = JSON.stringify(updatedHealthCheck);
      const newDataSize = Buffer.byteLength(jsonData, "utf8");

      const setStart = Date.now();
      await this.redisClient.set(finalKey, jsonData);
      const setDuration = Date.now() - setStart;

      const totalDuration = Date.now() - startTime;

      log.info("Redis health check update completed", {
        operationId,
        operation: "updateHealthCheck",
        username,
        currentId,
        newId,
        layer: "repository",
        domain: "health-checks",
        duration: totalDuration,
        getDuration,
        setDuration,
        idChangeDuration,
        originalDataSize,
        newDataSize,
        dataSizeChange: newDataSize - originalDataSize,
        idChange: newId !== currentId,
        redisKey: finalKey,
        success: true,
      });

      return updatedHealthCheck;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Redis health check update failed", {
        operationId,
        operation: "updateHealthCheck",
        username,
        currentId,
        newId,
        layer: "repository",
        domain: "health-checks",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  // Delete a health check
  async deleteHealthCheck(username: string, healthCheckId: string): Promise<HealthCheckDeleteResponse | null> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Redis health check deletion started", {
      operationId,
      operation: "deleteHealthCheck",
      username,
      healthCheckId,
      layer: "repository",
      domain: "health-checks",
      redisOperation: "get + del + sRem",
    });

    try {
      const healthChecksKey = this.getUserHealthChecksKey(username);
      const healthCheckKey = this.getUserHealthCheckKey(username, healthCheckId);

      // Check if health check exists
      const getStart = Date.now();
      const existingData = await this.redisClient.get(healthCheckKey);
      const getDuration = Date.now() - getStart;

      if (!existingData) {
        const totalDuration = Date.now() - startTime;

        log.info("Redis health check deletion completed - not found", {
          operationId,
          operation: "deleteHealthCheck",
          username,
          healthCheckId,
          layer: "repository",
          domain: "health-checks",
          duration: totalDuration,
          getDuration,
          found: false,
          redisKey: healthCheckKey,
        });

        return null;
      }

      const dataSize = Buffer.byteLength(existingData, "utf8");

      // Delete health check
      const deleteStart = Date.now();
      await this.redisClient.del(healthCheckKey);
      await this.redisClient.sRem(healthChecksKey, healthCheckId);
      const deleteDuration = Date.now() - deleteStart;

      const totalDuration = Date.now() - startTime;

      log.info("Redis health check deletion completed", {
        operationId,
        operation: "deleteHealthCheck",
        username,
        healthCheckId,
        layer: "repository",
        domain: "health-checks",
        duration: totalDuration,
        getDuration,
        deleteDuration,
        dataSize,
        redisKeys: [healthCheckKey, healthChecksKey],
        redisOperations: ["del", "sRem"],
        success: true,
      });

      return { deletedHealthCheckId: healthCheckId };
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Redis health check deletion failed", {
        operationId,
        operation: "deleteHealthCheck",
        username,
        healthCheckId,
        layer: "repository",
        domain: "health-checks",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }
}
