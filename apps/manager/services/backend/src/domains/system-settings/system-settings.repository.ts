import { randomUUID } from "crypto";
import { RedisClientType } from "redis";
import log from "../../services/logger.js";
import config from "../../config/index.js";

/**
 * System Settings stored in Redis
 */
export interface SystemSettings {
  managerId: string | null; // null means use ENV/default
  updatedAt: string | null;
  updatedBy: string | null;
}

/**
 * System Settings with source information
 */
export interface SystemSettingsWithSource extends SystemSettings {
  effectiveManagerId: string;
  source: "redis" | "env" | "default";
}

/**
 * System Settings Repository
 * Handles Redis storage for system-wide settings
 */
export class SystemSettingsRepository {
  private redisClient: RedisClientType;
  private readonly key = "system:settings";

  constructor(redisClient: RedisClientType) {
    this.redisClient = redisClient;
  }

  /**
   * Get system settings with source information
   */
  async getSettings(): Promise<SystemSettingsWithSource> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("System settings retrieval started", {
      operationId,
      operation: "getSettings",
      operationType: "read",
      domain: "system-settings",
    });

    try {
      if (!this.redisClient) {
        throw new Error("Redis client not available");
      }

      const data = await this.redisClient.get(this.key);
      const duration = Date.now() - startTime;

      let settings: SystemSettings = {
        managerId: null,
        updatedAt: null,
        updatedBy: null,
      };

      if (data) {
        settings = JSON.parse(data) as SystemSettings;
      }

      // Determine effective manager ID and source
      let effectiveManagerId: string;
      let source: "redis" | "env" | "default";

      if (settings.managerId) {
        effectiveManagerId = settings.managerId;
        source = "redis";
      } else if (process.env.HEALTH_MANAGER_ID) {
        effectiveManagerId = process.env.HEALTH_MANAGER_ID;
        source = "env";
      } else {
        effectiveManagerId = config.auth.healthManagerId; // "manager"
        source = "default";
      }

      const result: SystemSettingsWithSource = {
        ...settings,
        effectiveManagerId,
        source,
      };

      log.info("System settings retrieval successful", {
        operationId,
        operation: "getSettings",
        operationType: "read",
        domain: "system-settings",
        duration,
        success: true,
        effectiveManagerId,
        source,
      });

      return result;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("System settings retrieval failed", {
        operationId,
        operation: "getSettings",
        operationType: "read",
        domain: "system-settings",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to retrieve system settings");
    }
  }

  /**
   * Save system settings
   */
  async saveSettings(managerId: string | null, updatedBy: string): Promise<SystemSettingsWithSource> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("System settings update started", {
      operationId,
      operation: "saveSettings",
      operationType: "write",
      domain: "system-settings",
      managerId,
      updatedBy,
    });

    try {
      if (!this.redisClient) {
        throw new Error("Redis client not available");
      }

      const settings: SystemSettings = {
        managerId,
        updatedAt: new Date().toISOString(),
        updatedBy,
      };

      await this.redisClient.set(this.key, JSON.stringify(settings));
      const duration = Date.now() - startTime;

      // Return with source information
      const result = await this.getSettings();

      log.info("System settings update successful", {
        operationId,
        operation: "saveSettings",
        operationType: "write",
        domain: "system-settings",
        duration,
        success: true,
        managerId,
        effectiveManagerId: result.effectiveManagerId,
        source: result.source,
      });

      return result;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("System settings update failed", {
        operationId,
        operation: "saveSettings",
        operationType: "write",
        domain: "system-settings",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to save system settings");
    }
  }

  /**
   * Reset manager ID to ENV/default (clears Redis override)
   */
  async resetManagerId(updatedBy: string): Promise<SystemSettingsWithSource> {
    return this.saveSettings(null, updatedBy);
  }

  /**
   * Get effective manager ID (convenience method)
   * This is the main method other services should use
   */
  async getEffectiveManagerId(): Promise<string> {
    const settings = await this.getSettings();
    return settings.effectiveManagerId;
  }
}
