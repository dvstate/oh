import { config } from "../config/index.ts";
import type { HealthCheck } from "../types/index.ts";
import { AuthService } from "./auth-service.ts";
import logger from "./logger";

export interface CreateHealthCheckRequest {
  id: string;
  prettyName: string;
  prettyDesc: string;
  defaultStatus?: "HEALTHY" | "DEGRADED" | "WARNING" | "CRITICAL" | "UNKNOWN";
  rules: Array<{
    conditions: Array<{
      sensorId: string;
      fieldId: string;
      tagValues?: Record<string, string>;
      operator: "EqualTo" | "NotEqualTo" | "LessThan" | "GreaterThan" | "LessThanOrEqual" | "GreaterThanOrEqual";
      value: string | number | boolean;
    }>;
    conditionLogic?: "AND" | "OR";
    status: "HEALTHY" | "DEGRADED" | "WARNING" | "CRITICAL";
  }>;
  ruleEvaluation?: "WORST" | "FIRST_MATCH";
}

export interface UpdateHealthCheckRequest {
  id?: string;
  prettyName?: string;
  prettyDesc?: string;
  defaultStatus?: "HEALTHY" | "DEGRADED" | "WARNING" | "CRITICAL" | "UNKNOWN";
  rules?: Array<{
    conditions: Array<{
      sensorId: string;
      fieldId: string;
      tagValues?: Record<string, string>;
      operator: "EqualTo" | "NotEqualTo" | "LessThan" | "GreaterThan" | "LessThanOrEqual" | "GreaterThanOrEqual";
      value: string | number | boolean;
    }>;
    conditionLogic?: "AND" | "OR";
    status: "HEALTHY" | "DEGRADED" | "WARNING" | "CRITICAL";
  }>;
  ruleEvaluation?: "WORST" | "FIRST_MATCH";
}

export interface HealthChecksApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: string;
}

export class HealthChecksService {
  private baseUrl: string;
  private authService: AuthService;

  constructor(authService: AuthService) {
    this.baseUrl = `${config.backend.baseUrl}/api/health-checks`;
    this.authService = authService;
  }

  /**
   * Handle error responses from the API
   * Supports both JSON and plain text error responses
   */
  private async handleErrorResponse(response: Response): Promise<string> {
    try {
      const contentType = response.headers.get("content-type");

      if (contentType && contentType.includes("application/json")) {
        const errorData = await response.json();
        return errorData.error || errorData.message || "An error occurred";
      } else {
        // Handle plain text responses
        const errorText = await response.text();
        return errorText || "An error occurred";
      }
    } catch (parseError) {
      logger.error("Error parsing error response", {
        error: parseError instanceof Error ? parseError.message : parseError,
      });
      return "An error occurred while processing the request";
    }
  }

  /**
   * Make authenticated fetch request
   */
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

    // Handle 401 responses by clearing the token
    if (response.status === 401) {
      this.authService.logout();
      throw new Error("Authentication failed. Please log in again.");
    }

    return response;
  }

  /**
   * Get all health checks for the authenticated user
   */
  async getHealthChecks(): Promise<HealthCheck[]> {
    try {
      logger.request("GET", this.baseUrl);
      const response = await this.authenticatedFetch(this.baseUrl);

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response);
        logger.request("GET", this.baseUrl, response.status, { error: errorMessage });
        throw new Error(`Failed to fetch health checks: ${errorMessage}`);
      }

      const result: HealthChecksApiResponse<HealthCheck[]> = await response.json();
      logger.request("GET", this.baseUrl, response.status);

      if (!result.success) {
        throw new Error(result.error || "Failed to fetch health checks");
      }

      return result.data || [];
    } catch (error) {
      logger.error("Error fetching health checks", { error: error instanceof Error ? error.message : error });
      throw error;
    }
  }

  /**
   * Get a specific health check by ID
   */
  async getHealthCheck(id: string): Promise<HealthCheck> {
    try {
      const url = `${this.baseUrl}/${encodeURIComponent(id)}`;
      logger.request("GET", url);
      const response = await this.authenticatedFetch(url);

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response);
        logger.request("GET", url, response.status, { error: errorMessage });
        throw new Error(`Failed to fetch health check: ${errorMessage}`);
      }

      const result: HealthChecksApiResponse<HealthCheck> = await response.json();
      logger.request("GET", url, response.status);

      if (!result.success) {
        throw new Error(result.error || "Failed to fetch health check");
      }

      if (!result.data) {
        throw new Error("Health check not found");
      }

      return result.data;
    } catch (error) {
      logger.error("Error fetching health check", { error: error instanceof Error ? error.message : error });
      throw error;
    }
  }

  /**
   * Create a new health check
   */
  async createHealthCheck(healthCheckData: CreateHealthCheckRequest): Promise<HealthCheck> {
    try {
      logger.request("POST", this.baseUrl);
      const response = await this.authenticatedFetch(this.baseUrl, {
        method: "POST",
        body: JSON.stringify(healthCheckData),
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response);
        logger.request("POST", this.baseUrl, response.status, { error: errorMessage });
        throw new Error(`Failed to create health check: ${errorMessage}`);
      }

      const result: HealthChecksApiResponse<HealthCheck> = await response.json();
      logger.request("POST", this.baseUrl, response.status);

      if (!result.success) {
        throw new Error(result.error || "Failed to create health check");
      }

      if (!result.data) {
        throw new Error("No health check data returned");
      }

      return result.data;
    } catch (error) {
      logger.error("Error creating health check", { error: error instanceof Error ? error.message : error });
      throw error;
    }
  }

  /**
   * Update an existing health check
   */
  async updateHealthCheck(id: string, updates: UpdateHealthCheckRequest): Promise<HealthCheck> {
    try {
      const url = `${this.baseUrl}/${encodeURIComponent(id)}`;
      logger.request("PUT", url);
      const response = await this.authenticatedFetch(url, {
        method: "PUT",
        body: JSON.stringify(updates),
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response);
        logger.request("PUT", url, response.status, { error: errorMessage });
        throw new Error(`Failed to update health check: ${errorMessage}`);
      }

      const result: HealthChecksApiResponse<HealthCheck> = await response.json();
      logger.request("PUT", url, response.status);

      if (!result.success) {
        throw new Error(result.error || "Failed to update health check");
      }

      if (!result.data) {
        throw new Error("No health check data returned");
      }

      return result.data;
    } catch (error) {
      logger.error("Error updating health check", { error: error instanceof Error ? error.message : error });
      throw error;
    }
  }

  /**
   * Delete a health check
   */
  async deleteHealthCheck(id: string): Promise<void> {
    try {
      const url = `${this.baseUrl}/${encodeURIComponent(id)}`;
      logger.request("DELETE", url);
      const response = await this.authenticatedFetch(url, {
        method: "DELETE",
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response);
        logger.request("DELETE", url, response.status, { error: errorMessage });
        throw new Error(`Failed to delete health check: ${errorMessage}`);
      }

      const result: HealthChecksApiResponse<{ deletedHealthCheckId: string }> = await response.json();
      logger.request("DELETE", url, response.status);

      if (!result.success) {
        throw new Error(result.error || "Failed to delete health check");
      }
    } catch (error) {
      logger.error("Error deleting health check", { error: error instanceof Error ? error.message : error });
      throw error;
    }
  }

  /**
   * Generate a unique health check ID from a name
   */
  generateHealthCheckId(name: string): string {
    return name
      .toLowerCase()
      .replace(/\s+/g, "_")
      .replace(/[^a-zA-Z0-9_-]/g, "");
  }

  /**
   * Check if a health check ID is unique among existing health checks
   */
  async isHealthCheckIdUnique(id: string, excludeId?: string): Promise<boolean> {
    try {
      const healthChecks = await this.getHealthChecks();
      return !healthChecks.some((hc) => hc.id === id && hc.id !== excludeId);
    } catch (error) {
      logger.error("Error checking health check ID uniqueness", {
        error: error instanceof Error ? error.message : error,
      });
      // If we can't check, assume it's not unique to be safe
      return false;
    }
  }

  /**
   * Generate a unique health check ID with automatic numbering if needed
   */
  async generateUniqueHealthCheckId(baseName: string, excludeId?: string): Promise<string> {
    let id = this.generateHealthCheckId(baseName);
    let counter = 1;
    const baseId = id;

    while (!(await this.isHealthCheckIdUnique(id, excludeId))) {
      id = `${baseId}_${counter}`;
      counter++;
    }

    return id;
  }
}

// Export a default instance that can be used throughout the app
// Note: This will need to be initialized with an AuthService instance
export let healthChecksService: HealthChecksService | null = null;

export const initializeHealthChecksService = (authService: AuthService) => {
  healthChecksService = new HealthChecksService(authService);
  return healthChecksService;
};

export const getHealthChecksService = (): HealthChecksService => {
  if (!healthChecksService) {
    throw new Error("HealthChecksService not initialized. Call initializeHealthChecksService first.");
  }
  return healthChecksService;
};
