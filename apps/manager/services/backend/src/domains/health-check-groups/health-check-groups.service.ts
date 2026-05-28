import { randomUUID } from "crypto";
import { HealthCheckGroupsRepository } from "./health-check-groups.repository.js";
import { HealthCheckGroup, HealthCheckGroupSchema, createValidator } from "@odyssey/shared";
import { RedisClientType } from "redis";
import log from "../../services/logger.js";

interface ServiceResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: string;
}

export class HealthCheckGroupsService {
  private repository: HealthCheckGroupsRepository;
  private validateHealthCheckGroup = createValidator(HealthCheckGroupSchema);

  constructor(redisClient: RedisClientType) {
    this.repository = new HealthCheckGroupsRepository(redisClient);
  }

  // Get all groups including virtual default group
  async getAllGroups(allHealthCheckIds: string[] = []): Promise<ServiceResponse<HealthCheckGroup[]>> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Health check groups retrieval started", {
      operationId,
      operation: "getAllGroups",
      operationType: "read",
      domain: "health-check-groups",
      allHealthCheckIdsCount: allHealthCheckIds.length,
    });

    try {
      const groups = await this.repository.getAllGroupsWithDefault(allHealthCheckIds);
      const duration = Date.now() - startTime;

      log.info("Health check groups retrieval successful", {
        operationId,
        operation: "getAllGroups",
        operationType: "read",
        domain: "health-check-groups",
        duration,
        groupCount: groups.length,
        allHealthCheckIdsCount: allHealthCheckIds.length,
        success: true,
      });

      return {
        success: true,
        data: groups,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Health check groups retrieval failed", {
        operationId,
        operation: "getAllGroups",
        operationType: "read",
        domain: "health-check-groups",
        duration,
        allHealthCheckIdsCount: allHealthCheckIds.length,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to fetch health check groups");
    }
  }

  // Create a new group
  async createGroup(groupData: any): Promise<ServiceResponse<HealthCheckGroup>> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Health check group creation started", {
      operationId,
      operation: "createGroup",
      operationType: "create",
      domain: "health-check-groups",
      groupId: groupData?.id,
      groupName: groupData?.name,
      parentId: groupData?.parentId,
    });

    try {
      // Validate request data
      const { error, value } = this.validateHealthCheckGroup.validate(groupData);
      if (error) {
        const duration = Date.now() - startTime;

        log.warn("Health check group creation validation failed", {
          operationId,
          operation: "createGroup",
          operationType: "create",
          domain: "health-check-groups",
          duration,
          success: false,
          reason: "validation_failed",
          validationError: error.details[0]?.message || "Validation failed",
          groupId: groupData?.id,
        });

        return {
          success: false,
          error: error.details[0]?.message || "Validation failed",
          timestamp: new Date().toISOString(),
        };
      }

      // Prevent creating subgroups under default group
      if (value.parentId === "default") {
        const duration = Date.now() - startTime;

        log.warn("Health check group creation failed - default group restriction", {
          operationId,
          operation: "createGroup",
          operationType: "create",
          domain: "health-check-groups",
          duration,
          success: false,
          reason: "default_group_restriction",
          groupId: value.id,
          parentId: value.parentId,
        });

        return {
          success: false,
          error: "Cannot create subgroups under the default group",
          timestamp: new Date().toISOString(),
        };
      }

      // Create group
      const newGroup = await this.repository.createGroup(value);
      const duration = Date.now() - startTime;

      log.info("Health check group creation successful", {
        operationId,
        operation: "createGroup",
        operationType: "create",
        domain: "health-check-groups",
        duration,
        success: true,
        groupId: value.id,
        groupName: value.name,
        parentId: value.parentId,
        description: value.description,
        healthCheckIds: value.healthCheckIds?.length || 0,
      });

      return {
        success: true,
        data: newGroup,
        timestamp: new Date().toISOString(),
      };
    } catch (error: any) {
      const duration = Date.now() - startTime;

      log.error("Health check group creation failed", {
        operationId,
        operation: "createGroup",
        operationType: "create",
        domain: "health-check-groups",
        duration,
        success: false,
        groupId: groupData?.id,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      // Handle specific error cases
      if (error.message?.includes("does not exist")) {
        return {
          success: false,
          error: error.message,
          timestamp: new Date().toISOString(),
        };
      }

      throw new Error("Failed to create health check group");
    }
  }

  // Update an existing group
  async updateGroup(groupId: string, updateData: any): Promise<ServiceResponse<HealthCheckGroup>> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Health check group update started", {
      operationId,
      operation: "updateGroup",
      operationType: "update",
      domain: "health-check-groups",
      groupId,
      newGroupName: updateData?.name,
      newParentId: updateData?.parentId,
    });

    try {
      // Prevent modification of default group's parent
      if (groupId === "default" && updateData.parentId !== null && updateData.parentId !== undefined) {
        const duration = Date.now() - startTime;

        log.warn("Health check group update failed - default group parent restriction", {
          operationId,
          operation: "updateGroup",
          operationType: "update",
          domain: "health-check-groups",
          duration,
          success: false,
          reason: "default_group_parent_restriction",
          groupId,
          attemptedParentId: updateData.parentId,
        });

        return {
          success: false,
          error: "Cannot change parent of default group",
          timestamp: new Date().toISOString(),
        };
      }

      // Validate request data
      const { error, value } = this.validateHealthCheckGroup.validate(updateData);
      if (error) {
        const duration = Date.now() - startTime;

        log.warn("Health check group update validation failed", {
          operationId,
          operation: "updateGroup",
          operationType: "update",
          domain: "health-check-groups",
          duration,
          success: false,
          reason: "validation_failed",
          validationError: error.details[0]?.message || "Validation failed",
          groupId,
        });

        return {
          success: false,
          error: error.details[0]?.message || "Validation failed",
          timestamp: new Date().toISOString(),
        };
      }

      // Get original group for change analysis
      const originalGroup = await this.repository.findGroupById(groupId);

      // Update group
      const updatedGroup = await this.repository.updateGroup(groupId, value);
      const duration = Date.now() - startTime;

      if (!updatedGroup) {
        log.warn("Health check group update failed - not found", {
          operationId,
          operation: "updateGroup",
          operationType: "update",
          domain: "health-check-groups",
          duration,
          success: false,
          reason: "not_found",
          groupId,
        });

        return {
          success: false,
          error: `Group with ID "${groupId}" not found`,
          timestamp: new Date().toISOString(),
        };
      }

      // Analyze changes for audit trail
      const changes: any = {};
      if (originalGroup) {
        if (originalGroup.name !== value.name) changes.name = { from: originalGroup.name, to: value.name };
        if (originalGroup.description !== value.description)
          changes.description = { from: originalGroup.description, to: value.description };
        if (originalGroup.parentId !== value.parentId)
          changes.parentId = { from: originalGroup.parentId, to: value.parentId };
        if (JSON.stringify(originalGroup.healthCheckIds) !== JSON.stringify(value.healthCheckIds)) {
          changes.healthCheckIds = {
            from: originalGroup.healthCheckIds?.length || 0,
            to: value.healthCheckIds?.length || 0,
          };
        }
      }

      log.info("Health check group update successful", {
        operationId,
        operation: "updateGroup",
        operationType: "update",
        domain: "health-check-groups",
        duration,
        success: true,
        groupId,
        groupName: value.name,
        parentId: value.parentId,
        changesCount: Object.keys(changes).length,
        changes: Object.keys(changes).length > 0 ? changes : undefined,
      });

      return {
        success: true,
        data: updatedGroup,
        timestamp: new Date().toISOString(),
      };
    } catch (error: any) {
      const duration = Date.now() - startTime;

      log.error("Health check group update failed", {
        operationId,
        operation: "updateGroup",
        operationType: "update",
        domain: "health-check-groups",
        duration,
        success: false,
        groupId,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      // Handle specific error cases
      if (error.message?.includes("does not exist") || error.message?.includes("circular")) {
        return {
          success: false,
          error: error.message,
          timestamp: new Date().toISOString(),
        };
      }

      throw new Error("Failed to update health check group");
    }
  }

  // Delete a group
  async deleteGroup(groupId: string): Promise<ServiceResponse> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Health check group deletion started", {
      operationId,
      operation: "deleteGroup",
      operationType: "delete",
      domain: "health-check-groups",
      groupId,
    });

    try {
      // Prevent deletion of default group
      if (groupId === "default") {
        const duration = Date.now() - startTime;

        log.warn("Health check group deletion failed - default group restriction", {
          operationId,
          operation: "deleteGroup",
          operationType: "delete",
          domain: "health-check-groups",
          duration,
          success: false,
          reason: "default_group_restriction",
          groupId,
        });

        return {
          success: false,
          error: "Cannot delete the default group",
          timestamp: new Date().toISOString(),
        };
      }

      // Get group details for audit trail before deletion
      const groupToDelete = await this.repository.findGroupById(groupId);

      const result = await this.repository.deleteGroup(groupId);
      const duration = Date.now() - startTime;

      if (!result) {
        log.warn("Health check group deletion failed - not found", {
          operationId,
          operation: "deleteGroup",
          operationType: "delete",
          domain: "health-check-groups",
          duration,
          success: false,
          reason: "not_found",
          groupId,
        });

        return {
          success: false,
          error: `Group with ID "${groupId}" not found`,
          timestamp: new Date().toISOString(),
        };
      }

      log.info("Health check group deletion successful", {
        operationId,
        operation: "deleteGroup",
        operationType: "delete",
        domain: "health-check-groups",
        duration,
        success: true,
        groupId,
        deletedGroupName: groupToDelete?.name,
        deletedGroupParentId: groupToDelete?.parentId,
        deletedHealthCheckIds: groupToDelete?.healthCheckIds?.length || 0,
      });

      return {
        success: true,
        data: result,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Health check group deletion failed", {
        operationId,
        operation: "deleteGroup",
        operationType: "delete",
        domain: "health-check-groups",
        duration,
        success: false,
        groupId,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to delete health check group");
    }
  }

  // Assign health check to a group
  async assignHealthCheckToGroup(groupId: string, healthCheckId: string): Promise<ServiceResponse> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Health check assignment to group started", {
      operationId,
      operation: "assignHealthCheckToGroup",
      operationType: "update",
      domain: "health-check-groups",
      groupId,
      healthCheckId,
      action: "assign",
    });

    try {
      const result = await this.repository.assignHealthCheckToGroup(groupId, healthCheckId);
      const duration = Date.now() - startTime;

      if (!result) {
        log.warn("Health check assignment to group failed - group not found", {
          operationId,
          operation: "assignHealthCheckToGroup",
          operationType: "update",
          domain: "health-check-groups",
          duration,
          success: false,
          reason: "group_not_found",
          groupId,
          healthCheckId,
        });

        return {
          success: false,
          error: `Group with ID "${groupId}" not found`,
          timestamp: new Date().toISOString(),
        };
      }

      log.info("Health check assignment to group successful", {
        operationId,
        operation: "assignHealthCheckToGroup",
        operationType: "update",
        domain: "health-check-groups",
        duration,
        success: true,
        groupId,
        healthCheckId,
        action: "assign",
      });

      return {
        success: true,
        data: result,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Health check assignment to group failed", {
        operationId,
        operation: "assignHealthCheckToGroup",
        operationType: "update",
        domain: "health-check-groups",
        duration,
        success: false,
        groupId,
        healthCheckId,
        action: "assign",
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to assign health check to group");
    }
  }

  // Unassign health check from a group
  async unassignHealthCheckFromGroup(groupId: string, healthCheckId: string): Promise<ServiceResponse> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Health check unassignment from group started", {
      operationId,
      operation: "unassignHealthCheckFromGroup",
      operationType: "update",
      domain: "health-check-groups",
      groupId,
      healthCheckId,
      action: "unassign",
    });

    try {
      const result = await this.repository.unassignHealthCheckFromGroup(groupId, healthCheckId);
      const duration = Date.now() - startTime;

      if (!result) {
        log.warn("Health check unassignment from group failed - group not found", {
          operationId,
          operation: "unassignHealthCheckFromGroup",
          operationType: "update",
          domain: "health-check-groups",
          duration,
          success: false,
          reason: "group_not_found",
          groupId,
          healthCheckId,
        });

        return {
          success: false,
          error: `Group with ID "${groupId}" not found`,
          timestamp: new Date().toISOString(),
        };
      }

      log.info("Health check unassignment from group successful", {
        operationId,
        operation: "unassignHealthCheckFromGroup",
        operationType: "update",
        domain: "health-check-groups",
        duration,
        success: true,
        groupId,
        healthCheckId,
        action: "unassign",
      });

      return {
        success: true,
        data: result,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Health check unassignment from group failed", {
        operationId,
        operation: "unassignHealthCheckFromGroup",
        operationType: "update",
        domain: "health-check-groups",
        duration,
        success: false,
        groupId,
        healthCheckId,
        action: "unassign",
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error("Failed to unassign health check from group");
    }
  }
}
