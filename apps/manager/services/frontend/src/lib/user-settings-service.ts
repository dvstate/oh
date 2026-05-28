import { config } from "../config/index.ts";
import { AuthService } from "./auth-service.ts";
import logger from "./logger";

export interface UserSettings {
  refreshInterval: number;
  autoRefresh: boolean;
}

export interface UserSettingsApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  timestamp: string;
}

export class UserSettingsService {
  private baseUrl: string;
  private authService: AuthService;

  constructor(authService: AuthService) {
    this.baseUrl = `${config.backend.baseUrl}/api/user-settings`;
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
   * Get user settings
   * Returns default settings if none exist
   */
  async getUserSettings(): Promise<UserSettings> {
    try {
      logger.request("GET", this.baseUrl);
      const response = await this.authenticatedFetch(this.baseUrl);

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response);
        logger.request("GET", this.baseUrl, response.status, { error: errorMessage });
        throw new Error(`Failed to fetch user settings: ${errorMessage}`);
      }

      const result: UserSettingsApiResponse<UserSettings> = await response.json();
      logger.request("GET", this.baseUrl, response.status);

      if (!result.success) {
        throw new Error(result.error || "Failed to fetch user settings");
      }

      return result.data || this.getDefaultSettings();
    } catch (error) {
      logger.error("Error fetching user settings", { error: error instanceof Error ? error.message : error });
      throw error;
    }
  }

  /**
   * Update user settings
   */
  async updateUserSettings(settings: UserSettings): Promise<UserSettings> {
    try {
      logger.request("PUT", this.baseUrl);
      const response = await this.authenticatedFetch(this.baseUrl, {
        method: "PUT",
        body: JSON.stringify(settings),
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response);
        logger.request("PUT", this.baseUrl, response.status, { error: errorMessage });
        throw new Error(`Failed to update user settings: ${errorMessage}`);
      }

      const result: UserSettingsApiResponse<UserSettings> = await response.json();
      logger.request("PUT", this.baseUrl, response.status);

      if (!result.success) {
        throw new Error(result.error || "Failed to update user settings");
      }

      if (!result.data) {
        throw new Error("No user settings data returned");
      }

      return result.data;
    } catch (error) {
      logger.error("Error updating user settings", { error: error instanceof Error ? error.message : error });
      throw error;
    }
  }

  /**
   * Reset user settings to defaults
   */
  async resetUserSettings(): Promise<UserSettings> {
    try {
      logger.request("DELETE", this.baseUrl);
      const response = await this.authenticatedFetch(this.baseUrl, {
        method: "DELETE",
      });

      if (!response.ok) {
        const errorMessage = await this.handleErrorResponse(response);
        logger.request("DELETE", this.baseUrl, response.status, { error: errorMessage });
        throw new Error(`Failed to reset user settings: ${errorMessage}`);
      }

      const result: UserSettingsApiResponse<UserSettings> = await response.json();
      logger.request("DELETE", this.baseUrl, response.status);

      if (!result.success) {
        throw new Error(result.error || "Failed to reset user settings");
      }

      return result.data || this.getDefaultSettings();
    } catch (error) {
      logger.error("Error resetting user settings", { error: error instanceof Error ? error.message : error });
      throw error;
    }
  }

  /**
   * Get default user settings
   */
  getDefaultSettings(): UserSettings {
    return {
      refreshInterval: 30000, // 30 seconds
      autoRefresh: true,
    };
  }

  /**
   * Validate user settings
   */
  validateSettings(settings: Partial<UserSettings>): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (settings.refreshInterval !== undefined) {
      if (typeof settings.refreshInterval !== "number" || !Number.isInteger(settings.refreshInterval)) {
        errors.push("Refresh interval must be an integer");
      } else if (settings.refreshInterval < 1000) {
        errors.push("Refresh interval must be at least 1 second (1000ms)");
      } else if (settings.refreshInterval > 3600000) {
        errors.push("Refresh interval must be at most 1 hour (3600000ms)");
      }
    }

    if (settings.autoRefresh !== undefined && typeof settings.autoRefresh !== "boolean") {
      errors.push("Auto refresh must be a boolean value");
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }
}

// Export a default instance that can be used throughout the app
// Note: This will need to be initialized with an AuthService instance
export let userSettingsService: UserSettingsService | null = null;

export const initializeUserSettingsService = (authService: AuthService) => {
  userSettingsService = new UserSettingsService(authService);
  return userSettingsService;
};

export const getUserSettingsService = (): UserSettingsService => {
  if (!userSettingsService) {
    throw new Error("UserSettingsService not initialized. Call initializeUserSettingsService first.");
  }
  return userSettingsService;
};
