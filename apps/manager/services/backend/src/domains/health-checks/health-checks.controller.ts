import { Response } from "express";
import { HealthChecksService } from "./health-checks.service.js";
import { sendSuccess, sendError } from "../../helpers/response.js";
import { AuthenticatedRequest } from "../../types/common.types.js";
import { RedisClientType } from "redis";
import log from "../../services/logger.js";
import { randomUUID } from "crypto";

export class HealthChecksController {
  private service: HealthChecksService;

  constructor(redisClient: RedisClientType) {
    this.service = new HealthChecksService(redisClient);
  }

  // GET /health-checks - Get all health checks for user
  async getAllHealthChecks(req: AuthenticatedRequest, res: Response): Promise<Response> {
    const startTime = Date.now();
    const requestId = randomUUID();
    const username = req.user!.sub;

    log.info("Health checks retrieval initiated", {
      requestId,
      username,
      endpoint: "GET /health-checks",
      userAgent: req.get("User-Agent"),
      ip: req.ip,
    });

    try {
      const result = await this.service.getAllHealthChecks(username);
      const duration = Date.now() - startTime;

      log.info("Health checks retrieved successfully", {
        requestId,
        username,
        healthCheckCount: result.data?.length || 0,
        duration,
        endpoint: "GET /health-checks",
      });

      return sendSuccess(res, result.data, "Success", 200);
    } catch (error) {
      const duration = Date.now() - startTime;
      log.error("Health checks retrieval failed", {
        requestId,
        username,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        duration,
        endpoint: "GET /health-checks",
        userAgent: req.get("User-Agent"),
        ip: req.ip,
      });
      return sendError(res, "Failed to fetch health checks", 500);
    }
  }

  // GET /health-checks/:id - Get specific health check
  async getHealthCheckById(req: AuthenticatedRequest, res: Response): Promise<Response> {
    const startTime = Date.now();
    const requestId = randomUUID();
    const username = req.user!.sub;
    const { id } = req.params;

    log.info("Health check retrieval by ID initiated", {
      requestId,
      username,
      healthCheckId: id,
      endpoint: "GET /health-checks/:id",
      userAgent: req.get("User-Agent"),
      ip: req.ip,
    });

    try {
      if (!id) {
        log.warn("Health check retrieval failed - missing ID parameter", {
          requestId,
          username,
          endpoint: "GET /health-checks/:id",
          error: "Missing health check ID parameter",
        });
        return sendError(res, "Health check ID parameter is required", 400);
      }

      const result = await this.service.getHealthCheckById(username, id);
      const duration = Date.now() - startTime;

      if (!result.success) {
        log.warn("Health check not found", {
          requestId,
          username,
          healthCheckId: id,
          error: result.error,
          duration,
          endpoint: "GET /health-checks/:id",
        });
        return sendError(res, result.error || "Health check not found", 404);
      }

      log.info("Health check retrieved successfully", {
        requestId,
        username,
        healthCheckId: id,
        duration,
        endpoint: "GET /health-checks/:id",
      });

      return sendSuccess(res, result.data, "Success", 200);
    } catch (error) {
      const duration = Date.now() - startTime;
      log.error("Health check retrieval by ID failed", {
        requestId,
        username,
        healthCheckId: id,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        duration,
        endpoint: "GET /health-checks/:id",
        userAgent: req.get("User-Agent"),
        ip: req.ip,
      });
      return sendError(res, "Failed to fetch health check", 500);
    }
  }

  // POST /health-checks - Create new health check
  async createHealthCheck(req: AuthenticatedRequest, res: Response): Promise<Response> {
    const startTime = Date.now();
    const requestId = randomUUID();
    const username = req.user!.sub;
    const healthCheckData = req.body;

    log.info("Health check creation initiated", {
      requestId,
      username,
      healthCheckId: healthCheckData?.id,
      endpoint: "POST /health-checks",
      userAgent: req.get("User-Agent"),
      ip: req.ip,
    });

    try {
      const result = await this.service.createHealthCheck(username, healthCheckData);
      const duration = Date.now() - startTime;

      if (!result.success) {
        const statusCode = result.error?.includes("already exists") ? 409 : 400;
        const errorType = result.error?.includes("already exists") ? "conflict" : "validation";

        log.warn("Health check creation failed", {
          requestId,
          username,
          healthCheckId: healthCheckData?.id,
          error: result.error,
          errorType,
          duration,
          endpoint: "POST /health-checks",
        });

        return sendError(res, result.error || "Failed to create health check", statusCode);
      }

      log.info("Health check created successfully", {
        requestId,
        username,
        healthCheckId: result.data?.id,
        duration,
        endpoint: "POST /health-checks",
        operation: "create",
      });

      return sendSuccess(res, result.data, "Created successfully", 201);
    } catch (error) {
      const duration = Date.now() - startTime;
      log.error("Health check creation failed", {
        requestId,
        username,
        healthCheckId: healthCheckData?.id,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        duration,
        endpoint: "POST /health-checks",
        userAgent: req.get("User-Agent"),
        ip: req.ip,
      });
      return sendError(res, "Failed to create health check", 500);
    }
  }

  // PUT /health-checks/:id - Update health check
  async updateHealthCheck(req: AuthenticatedRequest, res: Response): Promise<Response> {
    const startTime = Date.now();
    const requestId = randomUUID();
    const username = req.user!.sub;
    const { id } = req.params;
    const updateData = req.body;

    log.info("Health check update initiated", {
      requestId,
      username,
      healthCheckId: id,
      updateFields: Object.keys(updateData || {}),
      endpoint: "PUT /health-checks/:id",
      userAgent: req.get("User-Agent"),
      ip: req.ip,
    });

    try {
      if (!id) {
        log.warn("Health check update failed - missing ID parameter", {
          requestId,
          username,
          endpoint: "PUT /health-checks/:id",
          error: "Missing health check ID parameter",
        });
        return sendError(res, "Health check ID parameter is required", 400);
      }

      const result = await this.service.updateHealthCheck(username, id, updateData);
      const duration = Date.now() - startTime;

      if (!result.success) {
        let statusCode = 400;
        let errorType = "validation";

        if (result.error?.includes("not found")) {
          statusCode = 404;
          errorType = "not_found";
        } else if (result.error?.includes("already exists")) {
          statusCode = 409;
          errorType = "conflict";
        }

        log.warn("Health check update failed", {
          requestId,
          username,
          healthCheckId: id,
          error: result.error,
          errorType,
          duration,
          endpoint: "PUT /health-checks/:id",
        });

        return sendError(res, result.error || "Failed to update health check", statusCode);
      }

      log.info("Health check updated successfully", {
        requestId,
        username,
        healthCheckId: id,
        updatedFields: Object.keys(updateData || {}),
        duration,
        endpoint: "PUT /health-checks/:id",
        operation: "update",
      });

      return sendSuccess(res, result.data, "Success", 200);
    } catch (error) {
      const duration = Date.now() - startTime;
      log.error("Health check update failed", {
        requestId,
        username,
        healthCheckId: id,
        updateFields: Object.keys(updateData || {}),
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        duration,
        endpoint: "PUT /health-checks/:id",
        userAgent: req.get("User-Agent"),
        ip: req.ip,
      });
      return sendError(res, "Failed to update health check", 500);
    }
  }

  // DELETE /health-checks/:id - Delete health check
  async deleteHealthCheck(req: AuthenticatedRequest, res: Response): Promise<Response> {
    const startTime = Date.now();
    const requestId = randomUUID();
    const username = req.user!.sub;
    const { id } = req.params;

    log.info("Health check deletion initiated", {
      requestId,
      username,
      healthCheckId: id,
      endpoint: "DELETE /health-checks/:id",
      userAgent: req.get("User-Agent"),
      ip: req.ip,
    });

    try {
      if (!id) {
        log.warn("Health check deletion failed - missing ID parameter", {
          requestId,
          username,
          endpoint: "DELETE /health-checks/:id",
          error: "Missing health check ID parameter",
        });
        return sendError(res, "Health check ID parameter is required", 400);
      }

      const result = await this.service.deleteHealthCheck(username, id);
      const duration = Date.now() - startTime;

      if (!result.success) {
        log.warn("Health check deletion failed - not found", {
          requestId,
          username,
          healthCheckId: id,
          error: result.error,
          duration,
          endpoint: "DELETE /health-checks/:id",
        });
        return sendError(res, result.error || "Health check not found", 404);
      }

      log.info("Health check deleted successfully", {
        requestId,
        username,
        healthCheckId: id,
        duration,
        endpoint: "DELETE /health-checks/:id",
        operation: "delete",
      });

      return sendSuccess(res, result.data, "Success", 200);
    } catch (error) {
      const duration = Date.now() - startTime;
      log.error("Health check deletion failed", {
        requestId,
        username,
        healthCheckId: id,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        duration,
        endpoint: "DELETE /health-checks/:id",
        userAgent: req.get("User-Agent"),
        ip: req.ip,
      });
      return sendError(res, "Failed to delete health check", 500);
    }
  }
}
