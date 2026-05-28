import type { RedisClientType } from "redis";
import { randomUUID } from "crypto";
import { HealthChecksRepository } from "./health-checks.repository.js";
import { HealthCheckSchema } from "@odyssey/shared/health";
import { createValidator } from "@odyssey/shared";
import type { HealthCheck } from "@odyssey/shared/health";
import log from "../../services/logger.js";

interface HealthCheckServiceResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: string;
}

export class HealthChecksService {
  private repository: HealthChecksRepository;
  private validateHealthCheck = createValidator(HealthCheckSchema);

  constructor(redisClient: RedisClientType) {
    this.repository = new HealthChecksRepository(redisClient);
  }

  // Get all health checks for a user
  async getAllHealthChecks(username: string): Promise<HealthCheckServiceResponse<HealthCheck[]>> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Health checks retrieval started", {
      operationId,
      operation: "getAllHealthChecks",
      username,
      operationType: "read",
      domain: "health-checks",
    });

    try {
      const healthChecks = await this.repository.getAllHealthChecks(username);
      const duration = Date.now() - startTime;

      log.info("Health checks retrieval successful", {
        operationId,
        operation: "getAllHealthChecks",
        username,
        operationType: "read",
        domain: "health-checks",
        duration,
        healthCheckCount: healthChecks.length,
        success: true,
      });

      return {
        success: true,
        data: healthChecks,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Health checks retrieval failed", {
        operationId,
        operation: "getAllHealthChecks",
        username,
        operationType: "read",
        domain: "health-checks",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to fetch health checks");
    }
  }

  // Get a specific health check by ID
  async getHealthCheckById(username: string, healthCheckId: string): Promise<HealthCheckServiceResponse<HealthCheck>> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Health check retrieval by ID started", {
      operationId,
      operation: "getHealthCheckById",
      username,
      healthCheckId,
      operationType: "read",
      domain: "health-checks",
    });

    try {
      const healthCheck = await this.repository.getHealthCheckById(username, healthCheckId);
      const duration = Date.now() - startTime;

      if (!healthCheck) {
        log.warn("Health check not found", {
          operationId,
          operation: "getHealthCheckById",
          username,
          healthCheckId,
          operationType: "read",
          domain: "health-checks",
          duration,
          success: false,
          reason: "not_found",
        });

        return {
          success: false,
          error: `Health check with ID "${healthCheckId}" not found`,
          timestamp: new Date().toISOString(),
        };
      }

      log.info("Health check retrieval by ID successful", {
        operationId,
        operation: "getHealthCheckById",
        username,
        healthCheckId,
        operationType: "read",
        domain: "health-checks",
        duration,
        success: true,
        healthCheckName: healthCheck.prettyName,
      });

      return {
        success: true,
        data: healthCheck,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Health check retrieval by ID failed", {
        operationId,
        operation: "getHealthCheckById",
        username,
        healthCheckId,
        operationType: "read",
        domain: "health-checks",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to fetch health check");
    }
  }

  // Create a new health check
  async createHealthCheck(username: string, healthCheckData: any): Promise<HealthCheckServiceResponse<HealthCheck>> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Health check creation started", {
      operationId,
      operation: "createHealthCheck",
      username,
      operationType: "create",
      domain: "health-checks",
      healthCheckId: healthCheckData?.id,
      healthCheckName: healthCheckData?.prettyName,
    });

    try {
      // Validate request data
      const { error, value } = this.validateHealthCheck.validate(healthCheckData);
      if (error) {
        const duration = Date.now() - startTime;

        log.warn("Health check creation validation failed", {
          operationId,
          operation: "createHealthCheck",
          username,
          operationType: "create",
          domain: "health-checks",
          duration,
          success: false,
          reason: "validation_failed",
          validationError: error.details[0]?.message || "Validation failed",
          healthCheckId: healthCheckData?.id,
        });

        return {
          success: false,
          error: error.details[0]?.message || "Validation failed",
          timestamp: new Date().toISOString(),
        };
      }

      // Check if health check already exists
      const exists = await this.repository.healthCheckExists(username, value.id);
      // IMPORTANT: Calling code depends on "already exists" wording, do not change lightly.
      if (exists) {
        const duration = Date.now() - startTime;

        log.warn("Health check creation failed - already exists", {
          operationId,
          operation: "createHealthCheck",
          username,
          healthCheckId: value.id,
          operationType: "create",
          domain: "health-checks",
          duration,
          success: false,
          reason: "already_exists",
        });

        return {
          success: false,
          error: `Health check with ID "${value.id}" already exists`,
          timestamp: new Date().toISOString(),
        };
      }

      // Create health check - cast validated value to HealthCheck since defaults are applied by Zod
      const validatedValue = value as HealthCheck;
      const createdHealthCheck = await this.repository.createHealthCheck(username, validatedValue);
      const duration = Date.now() - startTime;

      log.info("Health check creation successful", {
        operationId,
        operation: "createHealthCheck",
        username,
        healthCheckId: validatedValue.id,
        operationType: "create",
        domain: "health-checks",
        duration,
        success: true,
        healthCheckName: validatedValue.prettyName,
        ruleEvaluation: validatedValue.ruleEvaluation,
        defaultStatus: validatedValue.defaultStatus,
        rulesCount: validatedValue.rules?.length || 0,
      });

      return {
        success: true,
        data: createdHealthCheck,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Health check creation failed", {
        operationId,
        operation: "createHealthCheck",
        username,
        healthCheckId: healthCheckData?.id,
        operationType: "create",
        domain: "health-checks",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to create health check");
    }
  }

  // Update an existing health check
  async updateHealthCheck(
    username: string,
    healthCheckId: string,
    updateData: any,
  ): Promise<HealthCheckServiceResponse<HealthCheck>> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Health check update started", {
      operationId,
      operation: "updateHealthCheck",
      username,
      healthCheckId,
      operationType: "update",
      domain: "health-checks",
      newHealthCheckName: updateData?.prettyName,
    });

    try {
      // Validate request data
      const { error, value } = this.validateHealthCheck.validate(updateData);
      if (error) {
        const duration = Date.now() - startTime;

        log.warn("Health check update validation failed", {
          operationId,
          operation: "updateHealthCheck",
          username,
          healthCheckId,
          operationType: "update",
          domain: "health-checks",
          duration,
          success: false,
          reason: "validation_failed",
          validationError: error.details[0]?.message || "Validation failed",
        });

        return {
          success: false,
          error: error.details[0]?.message || "Validation failed",
          timestamp: new Date().toISOString(),
        };
      }

      // Cast validated value to HealthCheck since defaults are applied by Zod
      const validatedValue = value as HealthCheck;

      // Get original health check for change analysis
      const originalHealthCheck = await this.repository.getHealthCheckById(username, healthCheckId);

      // Update health check
      const updatedHealthCheck = await this.repository.updateHealthCheck(username, healthCheckId, validatedValue);
      const duration = Date.now() - startTime;

      if (!updatedHealthCheck) {
        log.warn("Health check update failed - not found", {
          operationId,
          operation: "updateHealthCheck",
          username,
          healthCheckId,
          operationType: "update",
          domain: "health-checks",
          duration,
          success: false,
          reason: "not_found",
        });

        return {
          success: false,
          error: `Health check with ID "${healthCheckId}" not found`,
          timestamp: new Date().toISOString(),
        };
      }

      // Analyze changes for audit trail
      const changes: any = {};
      if (originalHealthCheck) {
        if (originalHealthCheck.prettyName !== validatedValue.prettyName)
          changes.prettyName = { from: originalHealthCheck.prettyName, to: validatedValue.prettyName };
        if (originalHealthCheck.prettyDesc !== validatedValue.prettyDesc)
          changes.prettyDesc = { from: originalHealthCheck.prettyDesc, to: validatedValue.prettyDesc };
        if (originalHealthCheck.defaultStatus !== validatedValue.defaultStatus)
          changes.defaultStatus = { from: originalHealthCheck.defaultStatus, to: validatedValue.defaultStatus };
        if (originalHealthCheck.ruleEvaluation !== validatedValue.ruleEvaluation)
          changes.ruleEvaluation = { from: originalHealthCheck.ruleEvaluation, to: validatedValue.ruleEvaluation };
        if (JSON.stringify(originalHealthCheck.rules) !== JSON.stringify(validatedValue.rules))
          changes.rules = { changed: true };
      }

      log.info("Health check update successful", {
        operationId,
        operation: "updateHealthCheck",
        username,
        healthCheckId,
        operationType: "update",
        domain: "health-checks",
        duration,
        success: true,
        healthCheckName: validatedValue.prettyName,
        ruleEvaluation: validatedValue.ruleEvaluation,
        defaultStatus: validatedValue.defaultStatus,
        changesCount: Object.keys(changes).length,
        changes: Object.keys(changes).length > 0 ? changes : undefined,
      });

      return {
        success: true,
        data: updatedHealthCheck,
        timestamp: new Date().toISOString(),
      };
    } catch (error: any) {
      const duration = Date.now() - startTime;

      log.error("Health check update failed", {
        operationId,
        operation: "updateHealthCheck",
        username,
        healthCheckId,
        operationType: "update",
        domain: "health-checks",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      // Handle specific error cases
      if (error.message?.includes("already exists")) {
        return {
          success: false,
          error: error.message,
          timestamp: new Date().toISOString(),
        };
      }

      throw new Error("Failed to update health check");
    }
  }

  // Delete a health check
  async deleteHealthCheck(
    username: string,
    healthCheckId: string,
  ): Promise<HealthCheckServiceResponse<{ deletedHealthCheckId: string }>> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Health check deletion started", {
      operationId,
      operation: "deleteHealthCheck",
      username,
      healthCheckId,
      operationType: "delete",
      domain: "health-checks",
    });

    try {
      // Get health check details for audit trail before deletion
      const healthCheckToDelete = await this.repository.getHealthCheckById(username, healthCheckId);

      const result = await this.repository.deleteHealthCheck(username, healthCheckId);
      const duration = Date.now() - startTime;

      if (!result) {
        log.warn("Health check deletion failed - not found", {
          operationId,
          operation: "deleteHealthCheck",
          username,
          healthCheckId,
          operationType: "delete",
          domain: "health-checks",
          duration,
          success: false,
          reason: "not_found",
        });

        return {
          success: false,
          error: `Health check with ID "${healthCheckId}" not found`,
          timestamp: new Date().toISOString(),
        };
      }

      log.info("Health check deletion successful", {
        operationId,
        operation: "deleteHealthCheck",
        username,
        healthCheckId,
        operationType: "delete",
        domain: "health-checks",
        duration,
        success: true,
        deletedHealthCheckName: healthCheckToDelete?.prettyName,
        deletedRuleEvaluation: healthCheckToDelete?.ruleEvaluation,
        deletedDefaultStatus: healthCheckToDelete?.defaultStatus,
      });

      return {
        success: true,
        data: result,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Health check deletion failed", {
        operationId,
        operation: "deleteHealthCheck",
        username,
        healthCheckId,
        operationType: "delete",
        domain: "health-checks",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to delete health check");
    }
  }
}
