import { randomUUID } from "crypto";
import { RedisClientType } from "redis";
import { UserSettings } from "@odyssey/shared";
import log from "../../services/logger.js";

// Default user settings
const DEFAULT_USER_SETTINGS: UserSettings = {
  email: undefined,
};

/**
 * User Settings Repository
 * Handles data access for user settings
 */
export class UserSettingsRepository {
  private redis: RedisClientType;

  constructor(redisClient: RedisClientType) {
    this.redis = redisClient;
  }

  /**
   * Get user settings key for Redis
   */
  private getUserSettingsKey(username: string): string {
    return `user_settings:${username}`;
  }

  /**
   * Get user settings from Redis
   */
  async getUserSettings(username: string): Promise<UserSettings> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Redis user settings retrieval started", {
      operationId,
      operation: "getUserSettings",
      username,
      layer: "repository",
      domain: "user-settings",
      redisOperation: "get",
    });

    try {
      const settingsKey = this.getUserSettingsKey(username);

      const getStart = Date.now();
      const settingsData = await this.redis.get(settingsKey);
      const getDuration = Date.now() - getStart;

      if (settingsData) {
        const dataSize = Buffer.byteLength(settingsData, "utf8");

        try {
          const parseStart = Date.now();
          const parsedSettings = JSON.parse(settingsData);
          const parseDuration = Date.now() - parseStart;

          // Return only the expected user settings fields (exclude internal fields like updated_at)
          const userSettings = {
            email: parsedSettings.email || DEFAULT_USER_SETTINGS.email,
          };

          const totalDuration = Date.now() - startTime;

          log.info("Redis user settings retrieval completed - found", {
            operationId,
            operation: "getUserSettings",
            username,
            layer: "repository",
            domain: "user-settings",
            redisOperation: "get",
            duration: totalDuration,
            getDuration,
            parseDuration,
            dataSize,
            found: true,
            hasEmail: !!userSettings.email,
            redisKey: settingsKey,
            success: true,
          });

          return userSettings;
        } catch (parseError) {
          const totalDuration = Date.now() - startTime;

          log.error("Redis user settings JSON parse error", {
            operationId,
            operation: "getUserSettings",
            username,
            layer: "repository",
            domain: "user-settings",
            duration: totalDuration,
            dataSize,
            parseError: parseError instanceof Error ? parseError.message : String(parseError),
            fallbackToDefaults: true,
          });

          // If parsing fails, use defaults
          return DEFAULT_USER_SETTINGS;
        }
      } else {
        const totalDuration = Date.now() - startTime;

        log.info("Redis user settings retrieval completed - not found", {
          operationId,
          operation: "getUserSettings",
          username,
          layer: "repository",
          domain: "user-settings",
          redisOperation: "get",
          duration: totalDuration,
          getDuration,
          found: false,
          fallbackToDefaults: true,
          redisKey: settingsKey,
          success: true,
        });

        // No settings found, use defaults
        return DEFAULT_USER_SETTINGS;
      }
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Redis user settings retrieval failed", {
        operationId,
        operation: "getUserSettings",
        username,
        layer: "repository",
        domain: "user-settings",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  /**
   * Save user settings to Redis
   */
  async saveUserSettings(username: string, settings: UserSettings): Promise<UserSettings> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Redis user settings save started", {
      operationId,
      operation: "saveUserSettings",
      username,
      layer: "repository",
      domain: "user-settings",
      redisOperation: "set",
      hasEmail: !!settings.email,
      settingsFields: Object.keys(settings),
    });

    try {
      const settingsKey = this.getUserSettingsKey(username);

      // Prepare settings object with timestamp
      const userSettings = {
        ...settings,
        updated_at: new Date().toISOString(),
      };

      const jsonStart = Date.now();
      const settingsJson = JSON.stringify(userSettings);
      const jsonDuration = Date.now() - jsonStart;
      const dataSize = Buffer.byteLength(settingsJson, "utf8");

      // Store settings in Redis
      const setStart = Date.now();
      await this.redis.set(settingsKey, settingsJson);
      const setDuration = Date.now() - setStart;

      // Return the updated settings (without internal timestamp)
      const resultSettings = {
        email: settings.email,
      };

      const totalDuration = Date.now() - startTime;

      log.info("Redis user settings save completed", {
        operationId,
        operation: "saveUserSettings",
        username,
        layer: "repository",
        domain: "user-settings",
        redisOperation: "set",
        duration: totalDuration,
        jsonDuration,
        setDuration,
        dataSize,
        redisKey: settingsKey,
        hasEmail: !!resultSettings.email,
        success: true,
      });

      return resultSettings;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Redis user settings save failed", {
        operationId,
        operation: "saveUserSettings",
        username,
        layer: "repository",
        domain: "user-settings",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  /**
   * Delete user settings from Redis
   */
  async deleteUserSettings(username: string): Promise<UserSettings> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Redis user settings deletion started", {
      operationId,
      operation: "deleteUserSettings",
      username,
      layer: "repository",
      domain: "user-settings",
      redisOperation: "del",
    });

    try {
      const settingsKey = this.getUserSettingsKey(username);

      // Check if settings exist before deletion for audit trail
      const existsStart = Date.now();
      const settingsData = await this.redis.get(settingsKey);
      const existsDuration = Date.now() - existsStart;
      const settingsExisted = !!settingsData;

      let auditData = {};
      if (settingsData) {
        try {
          const parsedSettings = JSON.parse(settingsData);
          auditData = {
            deletedEmail: parsedSettings.email,
            deletedAt: parsedSettings.updated_at,
            dataSize: Buffer.byteLength(settingsData, "utf8"),
          };
        } catch (parseError) {
          auditData = {
            parseError: "Could not parse existing settings for audit",
            dataSize: Buffer.byteLength(settingsData, "utf8"),
          };
        }
      }

      // Delete user settings from Redis
      const delStart = Date.now();
      const deletedCount = await this.redis.del(settingsKey);
      const delDuration = Date.now() - delStart;

      const totalDuration = Date.now() - startTime;

      log.info("Redis user settings deletion completed", {
        operationId,
        operation: "deleteUserSettings",
        username,
        layer: "repository",
        domain: "user-settings",
        redisOperation: "del",
        duration: totalDuration,
        existsDuration,
        delDuration,
        redisKey: settingsKey,
        settingsExisted,
        deletedCount,
        ...auditData,
        success: true,
      });

      return DEFAULT_USER_SETTINGS;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Redis user settings deletion failed", {
        operationId,
        operation: "deleteUserSettings",
        username,
        layer: "repository",
        domain: "user-settings",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }
}
