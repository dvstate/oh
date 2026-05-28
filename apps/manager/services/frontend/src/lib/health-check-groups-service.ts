import type {
  HealthCheckGroup,
  CreateHealthCheckGroupRequest,
  UpdateHealthCheckGroupRequest,
  GroupHierarchyNode,
  ApiResponse,
} from "../types";
import { AuthService } from "./auth-service";
import { config } from "../config";
import logger from "./logger";

class HealthCheckGroupsService {
  private baseUrl: string;
  private authService: AuthService;

  constructor(baseUrl?: string, authService?: AuthService) {
    this.baseUrl = baseUrl || config.backend.baseUrl;
    this.authService = authService || new AuthService(this.baseUrl);
  }

  private async authenticatedFetch(url: string, options: RequestInit = {}): Promise<Response> {
    const token = this.authService.getToken();
    if (!token) {
      throw new Error("No authentication token available");
    }

    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers,
    };

    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (response.status === 401) {
      this.authService.logout();
      throw new Error("Authentication failed");
    }

    return response;
  }

  private handleErrorResponse(response: Response, data: any): never {
    const contentType = response.headers.get("content-type");

    if (contentType && contentType.includes("application/json")) {
      // Handle JSON error response
      const errorMessage = data.error || data.message || "Unknown error occurred";
      throw new Error(errorMessage);
    } else {
      // Handle plain text error response
      const errorMessage = typeof data === "string" ? data : "Unknown error occurred";
      throw new Error(errorMessage);
    }
  }

  async getGroups(): Promise<HealthCheckGroup[]> {
    try {
      const url = `${this.baseUrl}/api/health-check-groups`;
      logger.request("GET", url);
      const response = await this.authenticatedFetch(url);

      if (!response.ok) {
        const errorData = await response.text();
        let parsedError;
        try {
          parsedError = JSON.parse(errorData);
        } catch {
          parsedError = errorData;
        }
        logger.request("GET", url, response.status, { error: parsedError });
        this.handleErrorResponse(response, parsedError);
      }

      const result: ApiResponse<HealthCheckGroup[]> = await response.json();
      logger.request("GET", url, response.status);
      return result.data || [];
    } catch (error) {
      logger.error("Error fetching health check groups", { error: error instanceof Error ? error.message : error });
      throw error;
    }
  }

  async createGroup(group: CreateHealthCheckGroupRequest): Promise<HealthCheckGroup> {
    try {
      const url = `${this.baseUrl}/api/health-check-groups`;
      logger.request("POST", url);
      const response = await this.authenticatedFetch(url, {
        method: "POST",
        body: JSON.stringify(group),
      });

      if (!response.ok) {
        const errorData = await response.text();
        let parsedError;
        try {
          parsedError = JSON.parse(errorData);
        } catch {
          parsedError = errorData;
        }
        logger.request("POST", url, response.status, { error: parsedError });
        this.handleErrorResponse(response, parsedError);
      }

      const result: ApiResponse<HealthCheckGroup> = await response.json();
      logger.request("POST", url, response.status);
      return result.data!;
    } catch (error) {
      logger.error("Error creating health check group", { error: error instanceof Error ? error.message : error });
      throw error;
    }
  }

  async updateGroup(id: string, updates: UpdateHealthCheckGroupRequest): Promise<HealthCheckGroup> {
    try {
      const url = `${this.baseUrl}/api/health-check-groups/${id}`;
      logger.request("PUT", url);
      const response = await this.authenticatedFetch(url, {
        method: "PUT",
        body: JSON.stringify(updates),
      });

      if (!response.ok) {
        const errorData = await response.text();
        let parsedError;
        try {
          parsedError = JSON.parse(errorData);
        } catch {
          parsedError = errorData;
        }
        logger.request("PUT", url, response.status, { error: parsedError });
        this.handleErrorResponse(response, parsedError);
      }

      const result: ApiResponse<HealthCheckGroup> = await response.json();
      logger.request("PUT", url, response.status);
      return result.data!;
    } catch (error) {
      logger.error("Error updating health check group", { error: error instanceof Error ? error.message : error });
      throw error;
    }
  }

  async deleteGroup(id: string): Promise<void> {
    try {
      const url = `${this.baseUrl}/api/health-check-groups/${id}`;
      logger.request("DELETE", url);
      const response = await this.authenticatedFetch(url, {
        method: "DELETE",
      });

      if (!response.ok) {
        const errorData = await response.text();
        let parsedError;
        try {
          parsedError = JSON.parse(errorData);
        } catch {
          parsedError = errorData;
        }
        logger.request("DELETE", url, response.status, { error: parsedError });
        this.handleErrorResponse(response, parsedError);
      }
      logger.request("DELETE", url, response.status);
    } catch (error) {
      logger.error("Error deleting health check group", { error: error instanceof Error ? error.message : error });
      throw error;
    }
  }

  async assignHealthCheck(groupId: string, healthCheckId: string): Promise<void> {
    try {
      const url = `${this.baseUrl}/api/health-check-groups/${groupId}/assign/${healthCheckId}`;
      logger.request("POST", url);
      const response = await this.authenticatedFetch(url, {
        method: "POST",
      });

      if (!response.ok) {
        const errorData = await response.text();
        let parsedError;
        try {
          parsedError = JSON.parse(errorData);
        } catch {
          parsedError = errorData;
        }
        logger.request("POST", url, response.status, { error: parsedError });
        this.handleErrorResponse(response, parsedError);
      }
      logger.request("POST", url, response.status);
    } catch (error) {
      logger.error("Error assigning health check to group", { error: error instanceof Error ? error.message : error });
      throw error;
    }
  }

  async unassignHealthCheck(groupId: string, healthCheckId: string): Promise<void> {
    try {
      const url = `${this.baseUrl}/api/health-check-groups/${groupId}/unassign/${healthCheckId}`;
      logger.request("DELETE", url);
      const response = await this.authenticatedFetch(url, {
        method: "DELETE",
      });

      if (!response.ok) {
        const errorData = await response.text();
        let parsedError;
        try {
          parsedError = JSON.parse(errorData);
        } catch {
          parsedError = errorData;
        }
        logger.request("DELETE", url, response.status, { error: parsedError });
        this.handleErrorResponse(response, parsedError);
      }
      logger.request("DELETE", url, response.status);
    } catch (error) {
      logger.error("Error unassigning health check from group", {
        error: error instanceof Error ? error.message : error,
      });
      throw error;
    }
  }

  // Utility methods for hierarchy management
  buildGroupHierarchy(groups: HealthCheckGroup[]): GroupHierarchyNode[] {
    const groupMap = new Map<string, HealthCheckGroup>();
    const rootGroups: GroupHierarchyNode[] = [];

    // Create map for quick lookup
    groups.forEach((group) => {
      groupMap.set(group.id, group);
    });

    // Build hierarchy
    const buildNode = (group: HealthCheckGroup, depth: number = 0): GroupHierarchyNode => {
      const children = group.childIds
        .map((childId) => groupMap.get(childId))
        .filter(Boolean)
        .map((childGroup) => buildNode(childGroup!, depth + 1));

      return {
        group,
        children,
        depth,
      };
    };

    // Find root groups (no parent or parent doesn't exist)
    groups.forEach((group) => {
      if (!group.parentId || !groupMap.has(group.parentId)) {
        rootGroups.push(buildNode(group));
      }
    });

    return rootGroups;
  }

  getGroupPath(groupId: string, groups: HealthCheckGroup[]): HealthCheckGroup[] {
    const groupMap = new Map<string, HealthCheckGroup>();
    groups.forEach((group) => {
      groupMap.set(group.id, group);
    });

    const path: HealthCheckGroup[] = [];
    let currentId = groupId;

    while (currentId && groupMap.has(currentId)) {
      const group = groupMap.get(currentId)!;
      path.unshift(group);
      currentId = group.parentId || "";
    }

    return path;
  }

  canMoveGroup(groupId: string, targetParentId: string | undefined, groups: HealthCheckGroup[]): boolean {
    // Cannot move to itself
    if (groupId === targetParentId) return false;

    // Cannot move default group
    if (groupId === "default") return false;

    // Check for circular reference
    if (targetParentId) {
      const groupMap = new Map<string, HealthCheckGroup>();
      groups.forEach((group) => {
        groupMap.set(group.id, group);
      });

      let currentId = targetParentId;
      const visited = new Set<string>();

      while (currentId && !visited.has(currentId)) {
        if (currentId === groupId) return false;
        visited.add(currentId);
        const parent = groupMap.get(currentId);
        currentId = parent?.parentId || "";
      }
    }

    return true;
  }

  getHealthCheckAssignments(groups: HealthCheckGroup[]): Map<string, string> {
    const assignments = new Map<string, string>();

    groups.forEach((group) => {
      group.healthCheckIds.forEach((healthCheckId) => {
        assignments.set(healthCheckId, group.id);
      });
    });

    return assignments;
  }

  findGroupForHealthCheck(healthCheckId: string, groups: HealthCheckGroup[]): HealthCheckGroup | null {
    return groups.find((group) => group.healthCheckIds.includes(healthCheckId)) || null;
  }
}

export const healthCheckGroupsService = new HealthCheckGroupsService(config.backend.baseUrl);
