import type { Mission } from "../types";
import type { AuthService } from "./auth-service";
import { config } from "../config";
import logger from "./logger";

export interface ActiveMissionState {
  userId: string;
  missionId: string | null;
  activatedAt: string | null;
  state: "NO_ACTIVE_MISSION" | "ACTIVATING_MISSION" | "ACTIVATED_MISSION" | "DEACTIVATING_MISSION";
  lastStateUpdate: string;
}

export class ActiveMissionService {
  private authService: AuthService;
  private baseUrl: string;

  constructor(authService: AuthService, baseUrl: string = "") {
    this.authService = authService;
    this.baseUrl = baseUrl || config.backend.baseUrl;
  }

  /**
   * Set active mission for the current user (backend user settings only)
   */
  async setActiveMission(missionId: string): Promise<ActiveMissionState> {
    try {
      const url = `${this.baseUrl}/api/active-mission`;
      logger.request("POST", url);

      const response = await this.authService.authenticatedFetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ missionId }),
      });

      if (!response.ok) {
        const errorText = await this.handleErrorResponse(response);
        logger.request("POST", url, response.status, { error: errorText });
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      const responseData = await response.json();
      logger.request("POST", url, response.status);
      return responseData.data;
    } catch (error) {
      logger.error("Failed to set active mission", { error: error instanceof Error ? error.message : error });
      throw new Error(`Failed to set active mission: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  /**
   * Update mission activation state
   */
  async updateState(state: string): Promise<ActiveMissionState> {
    try {
      const url = `${this.baseUrl}/api/active-mission/state`;
      logger.request("PATCH", url);

      const response = await this.authService.authenticatedFetch(url, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ state }),
      });

      if (!response.ok) {
        const errorText = await this.handleErrorResponse(response);
        logger.request("PATCH", url, response.status, { error: errorText });
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      const responseData = await response.json();
      logger.request("PATCH", url, response.status);
      return responseData.data;
    } catch (error) {
      logger.error("Failed to update mission state", { error: error instanceof Error ? error.message : error });
      throw new Error(`Failed to update mission state: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  /**
   * Clear active mission for the current user (backend user settings only)
   */
  async clearActiveMission(): Promise<void> {
    try {
      const url = `${this.baseUrl}/api/active-mission`;
      logger.request("DELETE", url);

      const response = await this.authService.authenticatedFetch(url, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        const errorText = await this.handleErrorResponse(response);
        logger.request("DELETE", url, response.status, { error: errorText });
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      logger.request("DELETE", url, response.status);
    } catch (error) {
      logger.error("Failed to clear active mission", { error: error instanceof Error ? error.message : error });
      throw new Error(`Failed to clear active mission: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  /**
   * Get active mission selection for the current user (backend user settings only)
   */
  async getActiveMission(): Promise<ActiveMissionState | null> {
    try {
      const url = `${this.baseUrl}/api/active-mission`;
      logger.request("GET", url);

      const response = await this.authService.authenticatedFetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        if (response.status === 404) {
          // No active mission set
          logger.request("GET", url, response.status);
          return null;
        }
        const errorText = await this.handleErrorResponse(response);
        logger.request("GET", url, response.status, { error: errorText });
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      const responseData = await response.json();
      logger.request("GET", url, response.status);

      // Backend wraps response in { success, message, data }
      // Extract the data field which contains the actual mission object
      return responseData.data;
    } catch (error) {
      logger.error("Failed to get active mission", { error: error instanceof Error ? error.message : error });
      throw new Error(`Failed to get active mission: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  }

  /**
   * Handle error responses from the backend API
   * Supports both JSON and plain text error responses
   */
  private async handleErrorResponse(response: Response): Promise<string> {
    try {
      const contentType = response.headers.get("content-type");

      if (contentType && contentType.includes("application/json")) {
        // Try to parse JSON error response
        const errorData = await response.json();
        return errorData.message || errorData.error || `HTTP ${response.status}`;
      } else {
        // Handle plain text error response
        const errorText = await response.text();
        return errorText || `HTTP ${response.status}`;
      }
    } catch (parseError) {
      // If we can't parse the error response, return a generic message
      logger.debug("Failed to parse error response", { parseError });
      return `HTTP ${response.status}: ${response.statusText}`;
    }
  }
}
