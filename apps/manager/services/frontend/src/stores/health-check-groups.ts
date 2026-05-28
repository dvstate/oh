import { atom } from "nanostores";
import type {
  HealthCheckGroup,
  CreateHealthCheckGroupRequest,
  UpdateHealthCheckGroupRequest,
  GroupHierarchyNode,
  GroupTreeState,
} from "../types";
import { healthCheckGroupsService } from "../lib/health-check-groups-service";
import logger from "../lib/logger";

// Health Check Groups state atom
export const healthCheckGroupsState = atom<GroupTreeState>({
  groups: [],
  hierarchy: [],
  expandedGroups: new Set(["default"]), // Default group expanded by default
  isLoading: false,
  error: null,
});

// Actions
export const healthCheckGroupsActions = {
  // Load groups from API
  async loadGroups() {
    healthCheckGroupsState.set({
      ...healthCheckGroupsState.get(),
      isLoading: true,
      error: null,
    });

    try {
      const groups = await healthCheckGroupsService.getGroups();
      const hierarchy = healthCheckGroupsService.buildGroupHierarchy(groups);

      healthCheckGroupsState.set({
        ...healthCheckGroupsState.get(),
        groups,
        hierarchy,
        isLoading: false,
      });
    } catch (error) {
      logger.error("Failed to load health check groups", { error: error instanceof Error ? error.message : error });
      healthCheckGroupsState.set({
        ...healthCheckGroupsState.get(),
        isLoading: false,
        error: error instanceof Error ? error.message : "Failed to load groups",
      });
    }
  },

  // Create new group
  async createGroup(request: CreateHealthCheckGroupRequest) {
    healthCheckGroupsState.set({
      ...healthCheckGroupsState.get(),
      isLoading: true,
      error: null,
    });

    try {
      const newGroup = await healthCheckGroupsService.createGroup(request);

      // Reload groups to get updated hierarchy
      await this.loadGroups();

      // Expand parent group if specified
      if (request.parentId) {
        this.expandGroup(request.parentId);
      }
    } catch (error) {
      logger.error("Failed to create health check group", { error: error instanceof Error ? error.message : error });
      healthCheckGroupsState.set({
        ...healthCheckGroupsState.get(),
        isLoading: false,
        error: error instanceof Error ? error.message : "Failed to create group",
      });
      throw error;
    }
  },

  // Update group
  async updateGroup(id: string, updates: UpdateHealthCheckGroupRequest) {
    healthCheckGroupsState.set({
      ...healthCheckGroupsState.get(),
      isLoading: true,
      error: null,
    });

    try {
      await healthCheckGroupsService.updateGroup(id, updates);

      // Reload groups to get updated hierarchy
      await this.loadGroups();
    } catch (error) {
      logger.error("Failed to update health check group", { error: error instanceof Error ? error.message : error });
      healthCheckGroupsState.set({
        ...healthCheckGroupsState.get(),
        isLoading: false,
        error: error instanceof Error ? error.message : "Failed to update group",
      });
      throw error;
    }
  },

  // Delete group
  async deleteGroup(id: string) {
    healthCheckGroupsState.set({
      ...healthCheckGroupsState.get(),
      isLoading: true,
      error: null,
    });

    try {
      await healthCheckGroupsService.deleteGroup(id);

      // Reload groups to get updated hierarchy
      await this.loadGroups();
    } catch (error) {
      logger.error("Failed to delete health check group", { error: error instanceof Error ? error.message : error });
      healthCheckGroupsState.set({
        ...healthCheckGroupsState.get(),
        isLoading: false,
        error: error instanceof Error ? error.message : "Failed to delete group",
      });
      throw error;
    }
  },

  // Assign health check to group
  async assignHealthCheck(groupId: string, healthCheckId: string) {
    try {
      await healthCheckGroupsService.assignHealthCheck(groupId, healthCheckId);

      // Reload groups to get updated assignments
      await this.loadGroups();
    } catch (error) {
      logger.error("Failed to assign health check to group", { error: error instanceof Error ? error.message : error });
      throw error;
    }
  },

  // Unassign health check from group
  async unassignHealthCheck(groupId: string, healthCheckId: string) {
    try {
      await healthCheckGroupsService.unassignHealthCheck(groupId, healthCheckId);

      // Reload groups to get updated assignments
      await this.loadGroups();
    } catch (error) {
      logger.error("Failed to unassign health check from group", {
        error: error instanceof Error ? error.message : error,
      });
      throw error;
    }
  },

  // UI state management
  expandGroup(groupId: string) {
    const current = healthCheckGroupsState.get();
    const newExpanded = new Set(current.expandedGroups);
    newExpanded.add(groupId);

    healthCheckGroupsState.set({
      ...current,
      expandedGroups: newExpanded,
    });
  },

  collapseGroup(groupId: string) {
    const current = healthCheckGroupsState.get();
    const newExpanded = new Set(current.expandedGroups);
    newExpanded.delete(groupId);

    healthCheckGroupsState.set({
      ...current,
      expandedGroups: newExpanded,
    });
  },

  toggleGroupExpansion(groupId: string) {
    const current = healthCheckGroupsState.get();
    if (current.expandedGroups.has(groupId)) {
      this.collapseGroup(groupId);
    } else {
      this.expandGroup(groupId);
    }
  },

  // Utility methods
  getGroupHierarchy(): GroupHierarchyNode[] {
    return healthCheckGroupsState.get().hierarchy;
  },

  getChildGroups(parentId?: string): HealthCheckGroup[] {
    const { groups } = healthCheckGroupsState.get();
    return groups.filter((group) => group.parentId === parentId);
  },

  getGroupPath(groupId: string): HealthCheckGroup[] {
    const { groups } = healthCheckGroupsState.get();
    return healthCheckGroupsService.getGroupPath(groupId, groups);
  },

  findGroupForHealthCheck(healthCheckId: string): HealthCheckGroup | null {
    const { groups } = healthCheckGroupsState.get();
    return healthCheckGroupsService.findGroupForHealthCheck(healthCheckId, groups);
  },

  getHealthCheckAssignments(): Map<string, string> {
    const { groups } = healthCheckGroupsState.get();
    return healthCheckGroupsService.getHealthCheckAssignments(groups);
  },

  clearError() {
    healthCheckGroupsState.set({
      ...healthCheckGroupsState.get(),
      error: null,
    });
  },
};

// Initialize groups on store creation
if (typeof window !== "undefined") {
  healthCheckGroupsActions.loadGroups();
}
