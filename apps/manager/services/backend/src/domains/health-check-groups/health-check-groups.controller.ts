import { Response } from "express";
import { RedisClientType } from "redis";
import { HealthCheckGroupsService } from "./health-check-groups.service.js";
import { sendSuccess, sendError } from "../../helpers/response.js";
import { AuthenticatedRequest } from "../../types/common.types.js";
import log from "../../services/logger.js";
import { randomUUID } from "crypto";

export class HealthCheckGroupsController {
  private service: HealthCheckGroupsService;

  constructor(redisClient: RedisClientType) {
    this.service = new HealthCheckGroupsService(redisClient);
  }

  // GET /health-check-groups - Get all groups
  async getAllGroups(req: AuthenticatedRequest, res: Response): Promise<Response> {
    const startTime = Date.now();
    const requestId = randomUUID();
    const username = req.user!.sub;

    log.info("Health check groups retrieval initiated", {
      requestId,
      username,
      endpoint: "GET /health-check-groups",
      userAgent: req.get("User-Agent"),
      ip: req.ip,
    });

    try {
      // TODO: Get actual health check IDs from health-checks service
      // For now, we'll use an empty array as placeholder
      const allHealthCheckIds: string[] = [];

      const result = await this.service.getAllGroups(allHealthCheckIds);
      const duration = Date.now() - startTime;

      log.info("Health check groups retrieved successfully", {
        requestId,
        username,
        groupCount: result.data?.length || 0,
        duration,
        endpoint: "GET /health-check-groups",
      });

      return sendSuccess(res, result.data, "Success", 200);
    } catch (error) {
      const duration = Date.now() - startTime;
      log.error("Health check groups retrieval failed", {
        requestId,
        username,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        duration,
        endpoint: "GET /health-check-groups",
        userAgent: req.get("User-Agent"),
        ip: req.ip,
      });
      return sendError(res, "Failed to fetch health check groups", 500);
    }
  }

  // POST /health-check-groups - Create new group
  async createGroup(req: AuthenticatedRequest, res: Response): Promise<Response> {
    const startTime = Date.now();
    const requestId = randomUUID();
    const username = req.user!.sub;
    const groupData = req.body;

    log.info("Health check group creation initiated", {
      requestId,
      username,
      groupId: groupData?.id,
      groupName: groupData?.name,
      endpoint: "POST /health-check-groups",
      userAgent: req.get("User-Agent"),
      ip: req.ip,
    });

    try {
      const result = await this.service.createGroup(groupData);
      const duration = Date.now() - startTime;

      if (!result.success) {
        const statusCode = result.error?.includes("does not exist") ? 400 : 400;
        const errorType = result.error?.includes("does not exist") ? "validation" : "general";

        log.warn("Health check group creation failed", {
          requestId,
          username,
          groupId: groupData?.id,
          groupName: groupData?.name,
          error: result.error,
          errorType,
          duration,
          endpoint: "POST /health-check-groups",
        });

        return sendError(res, result.error || "Failed to create group", statusCode);
      }

      log.info("Health check group created successfully", {
        requestId,
        username,
        groupId: result.data?.id,
        groupName: result.data?.name,
        duration,
        endpoint: "POST /health-check-groups",
        operation: "create",
      });

      return sendSuccess(res, result.data, "Created successfully", 201);
    } catch (error) {
      const duration = Date.now() - startTime;
      log.error("Health check group creation failed", {
        requestId,
        username,
        groupId: groupData?.id,
        groupName: groupData?.name,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        duration,
        endpoint: "POST /health-check-groups",
        userAgent: req.get("User-Agent"),
        ip: req.ip,
      });
      return sendError(res, "Failed to create health check group", 500);
    }
  }

  // PUT /health-check-groups/:id - Update group
  async updateGroup(req: AuthenticatedRequest, res: Response): Promise<Response> {
    const startTime = Date.now();
    const requestId = randomUUID();
    const username = req.user!.sub;
    const { id } = req.params;
    const updateData = req.body;

    log.info("Health check group update initiated", {
      requestId,
      username,
      groupId: id,
      updateFields: Object.keys(updateData || {}),
      endpoint: "PUT /health-check-groups/:id",
      userAgent: req.get("User-Agent"),
      ip: req.ip,
    });

    try {
      if (!id) {
        log.warn("Health check group update failed - missing ID parameter", {
          requestId,
          username,
          endpoint: "PUT /health-check-groups/:id",
          error: "Missing group ID parameter",
        });
        return sendError(res, "Group ID parameter is required", 400);
      }

      const result = await this.service.updateGroup(id, updateData);
      const duration = Date.now() - startTime;

      if (!result.success) {
        let statusCode = 400;
        let errorType = "validation";

        if (result.error?.includes("not found")) {
          statusCode = 404;
          errorType = "not_found";
        } else if (result.error?.includes("does not exist") || result.error?.includes("circular")) {
          statusCode = 400;
          errorType = result.error?.includes("circular") ? "circular_reference" : "validation";
        }

        log.warn("Health check group update failed", {
          requestId,
          username,
          groupId: id,
          error: result.error,
          errorType,
          duration,
          endpoint: "PUT /health-check-groups/:id",
        });

        return sendError(res, result.error || "Failed to update group", statusCode);
      }

      log.info("Health check group updated successfully", {
        requestId,
        username,
        groupId: id,
        updatedFields: Object.keys(updateData || {}),
        duration,
        endpoint: "PUT /health-check-groups/:id",
        operation: "update",
      });

      return sendSuccess(res, result.data, "Success", 200);
    } catch (error) {
      const duration = Date.now() - startTime;
      log.error("Health check group update failed", {
        requestId,
        username,
        groupId: id,
        updateFields: Object.keys(updateData || {}),
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        duration,
        endpoint: "PUT /health-check-groups/:id",
        userAgent: req.get("User-Agent"),
        ip: req.ip,
      });
      return sendError(res, "Failed to update health check group", 500);
    }
  }

  // DELETE /health-check-groups/:id - Delete group
  async deleteGroup(req: AuthenticatedRequest, res: Response): Promise<Response> {
    const startTime = Date.now();
    const requestId = randomUUID();
    const username = req.user!.sub;
    const { id } = req.params;

    log.info("Health check group deletion initiated", {
      requestId,
      username,
      groupId: id,
      endpoint: "DELETE /health-check-groups/:id",
      userAgent: req.get("User-Agent"),
      ip: req.ip,
    });

    try {
      if (!id) {
        log.warn("Health check group deletion failed - missing ID parameter", {
          requestId,
          username,
          endpoint: "DELETE /health-check-groups/:id",
          error: "Missing group ID parameter",
        });
        return sendError(res, "Group ID parameter is required", 400);
      }

      const result = await this.service.deleteGroup(id);
      const duration = Date.now() - startTime;

      if (!result.success) {
        const statusCode = result.error?.includes("not found") ? 404 : 400;
        const errorType = result.error?.includes("not found") ? "not_found" : "general";

        log.warn("Health check group deletion failed", {
          requestId,
          username,
          groupId: id,
          error: result.error,
          errorType,
          duration,
          endpoint: "DELETE /health-check-groups/:id",
        });

        return sendError(res, result.error || "Failed to delete group", statusCode);
      }

      log.info("Health check group deleted successfully", {
        requestId,
        username,
        groupId: id,
        duration,
        endpoint: "DELETE /health-check-groups/:id",
        operation: "delete",
      });

      return sendSuccess(res, result.data, "Success", 200);
    } catch (error) {
      const duration = Date.now() - startTime;
      log.error("Health check group deletion failed", {
        requestId,
        username,
        groupId: id,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        duration,
        endpoint: "DELETE /health-check-groups/:id",
        userAgent: req.get("User-Agent"),
        ip: req.ip,
      });
      return sendError(res, "Failed to delete health check group", 500);
    }
  }

  // POST /health-check-groups/:id/assign/:healthCheckId - Assign health check to group
  async assignHealthCheck(req: AuthenticatedRequest, res: Response): Promise<Response> {
    const startTime = Date.now();
    const requestId = randomUUID();
    const username = req.user!.sub;
    const { id, healthCheckId } = req.params;

    log.info("Health check assignment to group initiated", {
      requestId,
      username,
      groupId: id,
      healthCheckId,
      endpoint: "POST /health-check-groups/:id/assign/:healthCheckId",
      userAgent: req.get("User-Agent"),
      ip: req.ip,
    });

    try {
      if (!id || !healthCheckId) {
        log.warn("Health check assignment failed - missing parameters", {
          requestId,
          username,
          groupId: id,
          healthCheckId,
          endpoint: "POST /health-check-groups/:id/assign/:healthCheckId",
          error: "Missing group ID or health check ID parameters",
        });
        return sendError(res, "Group ID and Health Check ID parameters are required", 400);
      }

      const result = await this.service.assignHealthCheckToGroup(id, healthCheckId);
      const duration = Date.now() - startTime;

      if (!result.success) {
        log.warn("Health check assignment to group failed", {
          requestId,
          username,
          groupId: id,
          healthCheckId,
          error: result.error,
          duration,
          endpoint: "POST /health-check-groups/:id/assign/:healthCheckId",
        });
        return sendError(res, result.error || "Failed to assign health check", 404);
      }

      log.info("Health check assigned to group successfully", {
        requestId,
        username,
        groupId: id,
        healthCheckId,
        duration,
        endpoint: "POST /health-check-groups/:id/assign/:healthCheckId",
        operation: "assign",
      });

      return sendSuccess(res, result.data, "Success", 200);
    } catch (error) {
      const duration = Date.now() - startTime;
      log.error("Health check assignment to group failed", {
        requestId,
        username,
        groupId: id,
        healthCheckId,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        duration,
        endpoint: "POST /health-check-groups/:id/assign/:healthCheckId",
        userAgent: req.get("User-Agent"),
        ip: req.ip,
      });
      return sendError(res, "Failed to assign health check to group", 500);
    }
  }

  // DELETE /health-check-groups/:id/unassign/:healthCheckId - Remove health check from group
  async unassignHealthCheck(req: AuthenticatedRequest, res: Response): Promise<Response> {
    const startTime = Date.now();
    const requestId = randomUUID();
    const username = req.user!.sub;
    const { id, healthCheckId } = req.params;

    log.info("Health check unassignment from group initiated", {
      requestId,
      username,
      groupId: id,
      healthCheckId,
      endpoint: "DELETE /health-check-groups/:id/unassign/:healthCheckId",
      userAgent: req.get("User-Agent"),
      ip: req.ip,
    });

    try {
      if (!id || !healthCheckId) {
        log.warn("Health check unassignment failed - missing parameters", {
          requestId,
          username,
          groupId: id,
          healthCheckId,
          endpoint: "DELETE /health-check-groups/:id/unassign/:healthCheckId",
          error: "Missing group ID or health check ID parameters",
        });
        return sendError(res, "Group ID and Health Check ID parameters are required", 400);
      }

      const result = await this.service.unassignHealthCheckFromGroup(id, healthCheckId);
      const duration = Date.now() - startTime;

      if (!result.success) {
        log.warn("Health check unassignment from group failed", {
          requestId,
          username,
          groupId: id,
          healthCheckId,
          error: result.error,
          duration,
          endpoint: "DELETE /health-check-groups/:id/unassign/:healthCheckId",
        });
        return sendError(res, result.error || "Failed to unassign health check", 404);
      }

      log.info("Health check unassigned from group successfully", {
        requestId,
        username,
        groupId: id,
        healthCheckId,
        duration,
        endpoint: "DELETE /health-check-groups/:id/unassign/:healthCheckId",
        operation: "unassign",
      });

      return sendSuccess(res, result.data, "Success", 200);
    } catch (error) {
      const duration = Date.now() - startTime;
      log.error("Health check unassignment from group failed", {
        requestId,
        username,
        groupId: id,
        healthCheckId,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        duration,
        endpoint: "DELETE /health-check-groups/:id/unassign/:healthCheckId",
        userAgent: req.get("User-Agent"),
        ip: req.ip,
      });
      return sendError(res, "Failed to unassign health check from group", 500);
    }
  }
}
