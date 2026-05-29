import { randomUUID } from "crypto";
import { HealthCheckGroup } from "@odyssey/shared/health";
import { RedisClientType } from "redis";
import log from "../../services/logger.js";

export interface DeleteGroupResult {
  deletedGroupId: string;
  orphanedHealthCheckIds: string[];
  orphanedChildIds: string[];
}

export interface AssignmentResult {
  groupId: string;
  healthCheckId: string;
  action: "assigned" | "unassigned" | "not_found";
}

export class HealthCheckGroupsRepository {
  private redisClient: RedisClientType;
  private readonly REDIS_KEY = "health-check-groups";

  constructor(redisClient: RedisClientType) {
    this.redisClient = redisClient;
  }

  // Initialize empty groups array if none exist
  async initializeGroups(): Promise<void> {
    const existing = await this.redisClient.get(this.REDIS_KEY);
    if (!existing) {
      await this.redisClient.set(this.REDIS_KEY, JSON.stringify([]));
    }
  }

  // Helper function to get all assigned health check IDs
  private getAssignedHealthCheckIds(groups: HealthCheckGroup[]): Set<string> {
    const assignedIds = new Set<string>();
    groups.forEach((group) => {
      group.healthCheckIds.forEach((id) => assignedIds.add(id));
    });
    return assignedIds;
  }

  // Helper function to create virtual Default group with unassigned health checks
  private createVirtualDefaultGroup(groups: HealthCheckGroup[], allHealthCheckIds: string[] = []): HealthCheckGroup {
    const assignedIds = this.getAssignedHealthCheckIds(groups);
    const unassignedIds = allHealthCheckIds.filter((id) => !assignedIds.has(id));

    return {
      id: "default",
      name: "Default",
      parentId: null,
      childIds: [],
      healthCheckIds: unassignedIds,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      isVirtual: true, // Mark as virtual group
    };
  }

  // Generate unique ID for a group
  private generateUniqueId(name: string, existingGroups: HealthCheckGroup[]): string {
    const generateId = (name: string): string => {
      return name
        .toLowerCase()
        .replace(/\s+/g, "_")
        .replace(/[^a-zA-Z0-9_-]/g, "");
    };

    let groupId = generateId(name);
    let counter = 1;
    const baseId = groupId;
    while (existingGroups.some((g) => g.id === groupId)) {
      groupId = `${baseId}_${counter}`;
      counter++;
    }
    return groupId;
  }

  // Check for circular parent-child relationships
  private wouldCreateCircle(groupId: string, targetParentId: string, allGroups: HealthCheckGroup[]): boolean {
    let currentId: string | null | undefined = targetParentId;
    const visited = new Set<string>();

    while (currentId && !visited.has(currentId)) {
      if (currentId === groupId) return true;
      visited.add(currentId);
      const parent = allGroups.find((g) => g.id === currentId);
      currentId = parent?.parentId;
    }
    return false;
  }

  // Get all groups from Redis
  async getAllGroups(): Promise<HealthCheckGroup[]> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Redis health check groups retrieval started", {
      operationId,
      operation: "getAllGroups",
      layer: "repository",
      domain: "health-check-groups",
      redisOperation: "get",
      redisKey: this.REDIS_KEY,
    });

    try {
      await this.initializeGroups();

      const getStart = Date.now();
      const groupsData = await this.redisClient.get(this.REDIS_KEY);
      const getDuration = Date.now() - getStart;

      const groups = groupsData ? JSON.parse(groupsData) : [];
      const dataSize = groupsData ? Buffer.byteLength(groupsData, "utf8") : 0;
      const totalDuration = Date.now() - startTime;

      log.info("Redis health check groups retrieval completed", {
        operationId,
        operation: "getAllGroups",
        layer: "repository",
        domain: "health-check-groups",
        redisOperation: "get",
        duration: totalDuration,
        getDuration,
        dataSize,
        groupCount: groups.length,
        redisKey: this.REDIS_KEY,
        success: true,
      });

      return groups;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Redis health check groups retrieval failed", {
        operationId,
        operation: "getAllGroups",
        layer: "repository",
        domain: "health-check-groups",
        duration,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  // Get all groups including virtual default group
  async getAllGroupsWithDefault(allHealthCheckIds: string[] = []): Promise<HealthCheckGroup[]> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Redis health check groups with default retrieval started", {
      operationId,
      operation: "getAllGroupsWithDefault",
      layer: "repository",
      domain: "health-check-groups",
      allHealthCheckIdsCount: allHealthCheckIds.length,
    });

    try {
      const groups = await this.getAllGroups();
      const virtualDefault = this.createVirtualDefaultGroup(groups, allHealthCheckIds);
      const result = [virtualDefault, ...groups];
      const duration = Date.now() - startTime;

      log.info("Redis health check groups with default retrieval completed", {
        operationId,
        operation: "getAllGroupsWithDefault",
        layer: "repository",
        domain: "health-check-groups",
        duration,
        allHealthCheckIdsCount: allHealthCheckIds.length,
        groupCount: groups.length,
        totalGroupCount: result.length,
        virtualDefaultHealthChecks: virtualDefault.healthCheckIds.length,
        success: true,
      });

      return result;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Redis health check groups with default retrieval failed", {
        operationId,
        operation: "getAllGroupsWithDefault",
        layer: "repository",
        domain: "health-check-groups",
        duration,
        allHealthCheckIdsCount: allHealthCheckIds.length,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  // Save groups to Redis
  async saveGroups(groups: HealthCheckGroup[]): Promise<void> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Redis health check groups save started", {
      operationId,
      operation: "saveGroups",
      layer: "repository",
      domain: "health-check-groups",
      redisOperation: "set",
      redisKey: this.REDIS_KEY,
      groupCount: groups.length,
    });

    try {
      const jsonData = JSON.stringify(groups);
      const dataSize = Buffer.byteLength(jsonData, "utf8");

      const setStart = Date.now();
      await this.redisClient.set(this.REDIS_KEY, jsonData);
      const setDuration = Date.now() - setStart;

      const totalDuration = Date.now() - startTime;

      log.info("Redis health check groups save completed", {
        operationId,
        operation: "saveGroups",
        layer: "repository",
        domain: "health-check-groups",
        redisOperation: "set",
        duration: totalDuration,
        setDuration,
        dataSize,
        groupCount: groups.length,
        redisKey: this.REDIS_KEY,
        success: true,
      });
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Redis health check groups save failed", {
        operationId,
        operation: "saveGroups",
        layer: "repository",
        domain: "health-check-groups",
        duration,
        groupCount: groups.length,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  // Find group by ID
  async findGroupById(groupId: string): Promise<HealthCheckGroup | undefined> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.debug("Redis health check group find by ID started", {
      operationId,
      operation: "findGroupById",
      layer: "repository",
      domain: "health-check-groups",
      groupId,
    });

    try {
      const groups = await this.getAllGroups();
      const group = groups.find((g) => g.id === groupId);
      const duration = Date.now() - startTime;

      log.debug("Redis health check group find by ID completed", {
        operationId,
        operation: "findGroupById",
        layer: "repository",
        domain: "health-check-groups",
        duration,
        groupId,
        found: !!group,
        groupName: group?.name,
        success: true,
      });

      return group;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Redis health check group find by ID failed", {
        operationId,
        operation: "findGroupById",
        layer: "repository",
        domain: "health-check-groups",
        duration,
        groupId,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  // Create a new group
  async createGroup(groupData: { name: string; parentId?: string | null }): Promise<HealthCheckGroup> {
    const operationId = randomUUID();
    const startTime = Date.now();

    log.info("Redis health check group creation started", {
      operationId,
      operation: "createGroup",
      layer: "repository",
      domain: "health-check-groups",
      groupName: groupData.name,
      parentId: groupData.parentId,
    });

    try {
      const groups = await this.getAllGroups();

      const groupId = this.generateUniqueId(groupData.name, groups);
      const { parentId } = groupData;

      // Validate parent exists if specified
      if (parentId && !groups.some((g) => g.id === parentId)) {
        const duration = Date.now() - startTime;

        log.warn("Redis health check group creation failed - parent not found", {
          operationId,
          operation: "createGroup",
          layer: "repository",
          domain: "health-check-groups",
          duration,
          groupName: groupData.name,
          parentId,
          reason: "parent_not_found",
        });

        throw new Error(`Parent group with ID "${parentId}" does not exist`);
      }

      // Create new group
      const newGroup: HealthCheckGroup = {
        id: groupId,
        name: groupData.name.trim(),
        parentId: parentId || null,
        childIds: [],
        healthCheckIds: [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      // Add to parent's childIds if parent specified
      if (parentId) {
        const parentGroup = groups.find((g) => g.id === parentId);
        if (parentGroup && !parentGroup.childIds.includes(groupId)) {
          parentGroup.childIds.push(groupId);
          parentGroup.updated_at = new Date().toISOString();
        }
      }

      groups.push(newGroup);
      await this.saveGroups(groups);

      const duration = Date.now() - startTime;

      log.info("Redis health check group creation completed", {
        operationId,
        operation: "createGroup",
        layer: "repository",
        domain: "health-check-groups",
        duration,
        groupId,
        groupName: newGroup.name,
        parentId: newGroup.parentId,
        totalGroupCount: groups.length,
        success: true,
      });

      return newGroup;
    } catch (error) {
      const duration = Date.now() - startTime;

      log.error("Redis health check group creation failed", {
        operationId,
        operation: "createGroup",
        layer: "repository",
        domain: "health-check-groups",
        duration,
        groupName: groupData.name,
        parentId: groupData.parentId,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw error;
    }
  }

  // Update an existing group
  async updateGroup(
    groupId: string,
    updateData: { name?: string; parentId?: string | null },
  ): Promise<HealthCheckGroup | null> {
    const groups = await this.getAllGroups();
    const groupIndex = groups.findIndex((g) => g.id === groupId);

    if (groupIndex === -1) {
      return null;
    }

    const group = groups[groupIndex]!;
    const oldParentId = group.parentId;
    const { name, parentId } = updateData;

    // Validate new parent exists and prevent circular references
    if (parentId !== undefined && parentId !== oldParentId) {
      if (parentId && !groups.some((g) => g.id === parentId)) {
        throw new Error(`Parent group with ID "${parentId}" does not exist`);
      }

      // Check for circular reference
      if (parentId && this.wouldCreateCircle(groupId, parentId, groups)) {
        throw new Error("Cannot create circular parent-child relationship");
      }
    }

    // Update group
    if (name !== undefined) group.name = name.trim();
    if (parentId !== undefined) group.parentId = parentId;
    group.updated_at = new Date().toISOString();

    // Update parent-child relationships
    if (parentId !== oldParentId) {
      // Remove from old parent's childIds
      if (oldParentId) {
        const oldParent = groups.find((g) => g.id === oldParentId);
        if (oldParent) {
          oldParent.childIds = oldParent.childIds.filter((childId) => childId !== groupId);
          oldParent.updated_at = new Date().toISOString();
        }
      }

      // Add to new parent's childIds
      if (parentId) {
        const newParent = groups.find((g) => g.id === parentId);
        if (newParent && !newParent.childIds.includes(groupId)) {
          newParent.childIds.push(groupId);
          newParent.updated_at = new Date().toISOString();
        }
      }
    }

    await this.saveGroups(groups);
    return group!;
  }

  // Delete a group
  async deleteGroup(groupId: string): Promise<DeleteGroupResult | null> {
    const groups = await this.getAllGroups();
    const groupIndex = groups.findIndex((g) => g.id === groupId);

    if (groupIndex === -1) {
      return null;
    }

    const group = groups[groupIndex]!;

    // Move child groups to parent or make them root level
    const targetParentId = group.parentId;

    if (group.childIds.length > 0) {
      // Update child groups' parentId
      group.childIds.forEach((childId) => {
        const childGroup = groups.find((g) => g.id === childId);
        if (childGroup) {
          childGroup.parentId = targetParentId;
          childGroup.updated_at = new Date().toISOString();
        }
      });

      // Add children to target parent's childIds if target parent exists
      if (targetParentId) {
        const targetParent = groups.find((g) => g.id === targetParentId);
        if (targetParent) {
          group.childIds.forEach((childId) => {
            if (!targetParent.childIds.includes(childId)) {
              targetParent.childIds.push(childId);
            }
          });
          targetParent.updated_at = new Date().toISOString();
        }
      }
    }

    // Remove from parent's childIds
    if (group.parentId) {
      const parent = groups.find((g) => g.id === group.parentId);
      if (parent) {
        parent.childIds = parent.childIds.filter((childId) => childId !== groupId);
        parent.updated_at = new Date().toISOString();
      }
    }

    // Remove the group
    groups.splice(groupIndex, 1);
    await this.saveGroups(groups);

    return {
      deletedGroupId: groupId,
      orphanedHealthCheckIds: group.healthCheckIds,
      orphanedChildIds: group.childIds,
    };
  }

  // Assign health check to a group
  async assignHealthCheckToGroup(groupId: string, healthCheckId: string): Promise<AssignmentResult | null> {
    const groups = await this.getAllGroups();

    // Handle assignment to virtual Default group (just remove from all other groups)
    if (groupId === "default") {
      // Remove health check from all groups (this makes it "unassigned" = default)
      groups.forEach((group) => {
        if (group.healthCheckIds.includes(healthCheckId)) {
          group.healthCheckIds = group.healthCheckIds.filter((hcId) => hcId !== healthCheckId);
          group.updated_at = new Date().toISOString();
        }
      });

      await this.saveGroups(groups);
      return { groupId, healthCheckId, action: "assigned" };
    }

    const targetGroup = groups.find((g) => g.id === groupId);
    if (!targetGroup) {
      return null;
    }

    // Remove health check from all other groups
    groups.forEach((group) => {
      if (group.healthCheckIds.includes(healthCheckId)) {
        group.healthCheckIds = group.healthCheckIds.filter((hcId) => hcId !== healthCheckId);
        group.updated_at = new Date().toISOString();
      }
    });

    // Add to target group if not already present
    if (!targetGroup.healthCheckIds.includes(healthCheckId)) {
      targetGroup.healthCheckIds.push(healthCheckId);
      targetGroup.updated_at = new Date().toISOString();
    }

    await this.saveGroups(groups);
    return { groupId, healthCheckId, action: "assigned" };
  }

  // Unassign health check from a group
  async unassignHealthCheckFromGroup(groupId: string, healthCheckId: string): Promise<AssignmentResult | null> {
    const groups = await this.getAllGroups();
    const group = groups.find((g) => g.id === groupId);

    if (!group) {
      return null;
    }

    // Remove from group
    const initialLength = group.healthCheckIds.length;
    group.healthCheckIds = group.healthCheckIds.filter((hcId) => hcId !== healthCheckId);

    if (group.healthCheckIds.length < initialLength) {
      group.updated_at = new Date().toISOString();
      await this.saveGroups(groups);
      return { groupId, healthCheckId, action: "unassigned" };
    }

    return { groupId, healthCheckId, action: "not_found" };
  }
}
