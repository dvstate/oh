import { randomUUID } from "crypto";
import { RedisClientType } from "redis";
import { UserSettings, UserSettingsSchema, createValidator } from "@odyssey/shared";
import { UserSettingsRepository } from "./user-settings.repository.js";
import log from "../../services/logger.js";

/**
 * User Settings Service
 * Handles business logic for user settings
 */
export class UserSettingsService {
  private repository: UserSettingsRepository;
  private validateUserSettings = createValidator(UserSettingsSchema);

  constructor(redisClient: RedisClientType) {
    this.repository = new UserSettingsRepository(redisClient);
  }

  /**
   * Get user settings
   */
  async getUserSettings(username: string): Promise<UserSettings> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("User settings retrieval started", {
      operationId,
      operation: "getUserSettings",
      username,
      operationType: "read",
      domain: "user-settings",
    });

    try {
      const settings = await this.repository.getUserSettings(username);
      const duration = Date.now() - startTime;

      log.info("User settings retrieval successful", {
        operationId,
        operation: "getUserSettings",
        username,
        operationType: "read",
        domain: "user-settings",
        duration,
        success: true,
        settingsKeys: Object.keys(settings).length,
        hasEmail: !!settings.email,
      });

      return settings;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("User settings retrieval failed", {
        operationId,
        operation: "getUserSettings",
        username,
        operationType: "read",
        domain: "user-settings",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to retrieve user settings");
    }
  }

  /**
   * Update user settings (upsert)
   */
  async updateUserSettings(username: string, settings: UserSettings): Promise<UserSettings> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("User settings update started", {
      operationId,
      operation: "updateUserSettings",
      username,
      operationType: "update",
      domain: "user-settings",
      settingsKeys: Object.keys(settings).length,
      hasEmail: !!settings.email,
    });

    try {
      // Validate settings
      const { error, value } = this.validateUserSettings.validate(settings);
      if (error) {
        const duration = Date.now() - startTime;

        log.warn("User settings update validation failed", {
          operationId,
          operation: "updateUserSettings",
          username,
          operationType: "update",
          domain: "user-settings",
          duration,
          success: false,
          reason: "validation_failed",
          validationError: error.details[0]?.message || "Validation failed",
        });

        throw new Error(`Validation error: ${error.details[0]?.message}`);
      }

      // Get original settings for change analysis
      const originalSettings = await this.repository.getUserSettings(username);

      const updatedSettings = await this.repository.saveUserSettings(username, value);
      const duration = Date.now() - startTime;

      // Analyze changes for audit trail
      const changes: any = {};
      if (originalSettings.email !== value.email) {
        changes.email = { from: originalSettings.email, to: value.email };
      }

      log.info("User settings update successful", {
        operationId,
        operation: "updateUserSettings",
        username,
        operationType: "update",
        domain: "user-settings",
        duration,
        success: true,
        settingsKeys: Object.keys(updatedSettings).length,
        email: value.email,
        changesCount: Object.keys(changes).length,
        changes: Object.keys(changes).length > 0 ? changes : undefined,
      });

      return updatedSettings;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("User settings update failed", {
        operationId,
        operation: "updateUserSettings",
        username,
        operationType: "update",
        domain: "user-settings",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      if (error instanceof Error && error.message.includes("Validation error")) {
        throw error; // Re-throw validation errors as-is
      }
      throw new Error("Failed to update user settings");
    }
  }

  /**
   * Reset user settings to defaults
   */
  async resetUserSettings(username: string): Promise<UserSettings> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("User settings reset started", {
      operationId,
      operation: "resetUserSettings",
      username,
      operationType: "delete",
      domain: "user-settings",
    });

    try {
      // Get current settings for audit trail before reset
      const currentSettings = await this.repository.getUserSettings(username);

      const defaultSettings = await this.repository.deleteUserSettings(username);
      const duration = Date.now() - startTime;

      log.info("User settings reset successful", {
        operationId,
        operation: "resetUserSettings",
        username,
        operationType: "delete",
        domain: "user-settings",
        duration,
        success: true,
        previousEmail: currentSettings.email,
        resetToEmail: defaultSettings.email,
      });

      return defaultSettings;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("User settings reset failed", {
        operationId,
        operation: "resetUserSettings",
        username,
        operationType: "delete",
        domain: "user-settings",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to reset user settings");
    }
  }
}
