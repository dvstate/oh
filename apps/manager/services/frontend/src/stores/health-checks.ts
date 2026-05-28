import { atom } from "nanostores";
import type { HealthCheck } from "../types/index.ts";
import { getHealthChecksService, initializeHealthChecksService } from "../lib/health-checks-service.ts";
import { authActions } from "./auth.ts";
import logger from "../lib/logger";

export interface HealthChecksState {
  healthChecks: HealthCheck[];
  isLoading: boolean;
  error: string | null;
  lastUpdated: string | null;
}

// Default state
const defaultState: HealthChecksState = {
  healthChecks: [],
  isLoading: false,
  error: null,
  lastUpdated: null,
};

// Health checks state atom
export const healthChecksState = atom<HealthChecksState>(defaultState);

// Initialize the health checks service
let healthChecksService: ReturnType<typeof getHealthChecksService> | null = null;

const getService = () => {
  if (!healthChecksService) {
    healthChecksService = initializeHealthChecksService(authActions.getAuthService());
  }
  return healthChecksService;
};

// Actions
export const healthChecksActions = {
  // Set loading state
  setLoading(isLoading: boolean) {
    healthChecksState.set({
      ...healthChecksState.get(),
      isLoading,
    });
  },

  // Set error state
  setError(error: string | null) {
    healthChecksState.set({
      ...healthChecksState.get(),
      error,
      isLoading: false,
    });
  },

  // Clear error
  clearError() {
    healthChecksState.set({
      ...healthChecksState.get(),
      error: null,
    });
  },

  // Load all health checks
  async loadHealthChecks() {
    this.setLoading(true);
    this.clearError();

    try {
      const service = getService();
      const healthChecks = await service.getHealthChecks();

      healthChecksState.set({
        healthChecks,
        isLoading: false,
        error: null,
        lastUpdated: new Date().toISOString(),
      });
    } catch (error) {
      logger.error("Failed to load health checks", { error: error instanceof Error ? error.message : error });
      this.setError(error instanceof Error ? error.message : "Failed to load health checks");
    }
  },

  // Create a new health check
  async createHealthCheck(healthCheckData: {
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
  }) {
    this.setLoading(true);
    this.clearError();

    try {
      const service = getService();
      const newHealthCheck = await service.createHealthCheck(healthCheckData);

      const currentState = healthChecksState.get();
      healthChecksState.set({
        ...currentState,
        healthChecks: [...currentState.healthChecks, newHealthCheck].sort((a, b) => a.id.localeCompare(b.id)),
        isLoading: false,
        lastUpdated: new Date().toISOString(),
      });

      return newHealthCheck;
    } catch (error) {
      logger.error("Failed to create health check", { error: error instanceof Error ? error.message : error });
      this.setError(error instanceof Error ? error.message : "Failed to create health check");
      throw error;
    }
  },

  // Update an existing health check
  async updateHealthCheck(
    id: string,
    updates: {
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
    },
  ) {
    this.setLoading(true);
    this.clearError();

    try {
      const service = getService();
      const updatedHealthCheck = await service.updateHealthCheck(id, updates);

      const currentState = healthChecksState.get();
      const updatedHealthChecks = currentState.healthChecks.map((hc) =>
        hc.id === id || hc.id === updates.id ? updatedHealthCheck : hc,
      );

      // If ID changed, we need to handle the old ID
      if (updates.id && updates.id !== id) {
        // Remove the old ID entry if it exists
        const filteredHealthChecks = updatedHealthChecks.filter((hc) => hc.id !== id);
        healthChecksState.set({
          ...currentState,
          healthChecks: filteredHealthChecks.sort((a, b) => a.id.localeCompare(b.id)),
          isLoading: false,
          lastUpdated: new Date().toISOString(),
        });
      } else {
        healthChecksState.set({
          ...currentState,
          healthChecks: updatedHealthChecks.sort((a, b) => a.id.localeCompare(b.id)),
          isLoading: false,
          lastUpdated: new Date().toISOString(),
        });
      }

      return updatedHealthCheck;
    } catch (error) {
      logger.error("Failed to update health check", { error: error instanceof Error ? error.message : error });
      this.setError(error instanceof Error ? error.message : "Failed to update health check");
      throw error;
    }
  },

  // Delete a health check
  async deleteHealthCheck(id: string) {
    this.setLoading(true);
    this.clearError();

    try {
      const service = getService();
      await service.deleteHealthCheck(id);

      const currentState = healthChecksState.get();
      healthChecksState.set({
        ...currentState,
        healthChecks: currentState.healthChecks.filter((hc) => hc.id !== id),
        isLoading: false,
        lastUpdated: new Date().toISOString(),
      });
    } catch (error) {
      logger.error("Failed to delete health check", { error: error instanceof Error ? error.message : error });
      this.setError(error instanceof Error ? error.message : "Failed to delete health check");
      throw error;
    }
  },

  // Get a specific health check by ID
  getHealthCheck(id: string): HealthCheck | undefined {
    const currentState = healthChecksState.get();
    return currentState.healthChecks.find((hc) => hc.id === id);
  },

  // Generate a unique health check ID
  async generateUniqueHealthCheckId(baseName: string, excludeId?: string): Promise<string> {
    const service = getService();
    try {
      return await service.generateUniqueHealthCheckId(baseName, excludeId);
    } catch (error) {
      logger.error("Failed to generate unique health check ID", {
        error: error instanceof Error ? error.message : error,
      });
      // Fallback to simple generation
      return service.generateHealthCheckId(baseName);
    }
  },

  // Check if a health check ID is unique
  async isHealthCheckIdUnique(id: string, excludeId?: string): Promise<boolean> {
    try {
      const service = getService();
      return await service.isHealthCheckIdUnique(id, excludeId);
    } catch (error) {
      logger.error("Failed to check health check ID uniqueness", {
        error: error instanceof Error ? error.message : error,
      });
      return false;
    }
  },

  // Reset state to default
  reset() {
    healthChecksState.set(defaultState);
  },

  // Refresh health checks (reload from server)
  async refresh() {
    await this.loadHealthChecks();
  },
};

// Initialize health checks on store creation if user is authenticated
if (typeof window !== "undefined") {
  // Check if user is authenticated and load health checks
  const authService = authActions.getAuthService();
  const currentAuth = authService.getUserInfo();
  if (currentAuth && authService.isAuthenticated()) {
    healthChecksActions.loadHealthChecks().catch((error) => {
      logger.error("Failed to initialize health checks", { error: error instanceof Error ? error.message : error });
    });
  }
}

// Listen for auth state changes to load/clear health checks
if (typeof window !== "undefined") {
  // This is a simple way to listen for auth changes
  // In a more complex app, you might want a more sophisticated event system
  const authService = authActions.getAuthService();
  let lastAuthState = authService.getUserInfo();

  setInterval(() => {
    const currentAuthState = authService.getUserInfo();

    // User logged in
    if (!lastAuthState && currentAuthState) {
      healthChecksActions.loadHealthChecks().catch((error) => {
        logger.error("Failed to load health checks after login", {
          error: error instanceof Error ? error.message : error,
        });
      });
    }

    // User logged out
    if (lastAuthState && !currentAuthState) {
      healthChecksActions.reset();
    }

    lastAuthState = currentAuthState;
  }, 1000); // Check every second
}
