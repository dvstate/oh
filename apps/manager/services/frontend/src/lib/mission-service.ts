import type { Mission, MissionCreateRequest, MissionUpdateRequest } from "../types";
import type { AuthService } from "./auth-service";

export class MissionService {
  private baseUrl: string;
  private authService: AuthService;

  constructor(baseUrl: string, authService: AuthService) {
    this.baseUrl = baseUrl;
    this.authService = authService;
  }

  // Helper function to handle error responses (both JSON and plain text)
  private async handleErrorResponse(response: Response, defaultMessage: string): Promise<string> {
    try {
      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        const error = await response.json();
        return error.detail || error.message || defaultMessage;
      } else {
        // Handle plain text responses (like validation errors)
        return await response.text();
      }
    } catch (parseError) {
      // Fallback if we can't parse the response
      return `Request failed with status ${response.status}`;
    }
  }

  // Create a new mission
  async createMission(missionData: MissionCreateRequest): Promise<Mission> {
    // Ensure mission ID is lowercase as required by backend
    const formattedData = {
      ...missionData,
      id: this.formatMissionId(missionData.id),
    };

    const response = await this.authService.authenticatedFetch(`${this.baseUrl}/api/missions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(formattedData),
    });

    if (!response.ok) {
      const errorMessage = await this.handleErrorResponse(response, "Failed to create mission");
      throw new Error(errorMessage);
    }

    const apiResponse = await response.json();
    // Handle API response wrapper format
    return apiResponse.data || apiResponse;
  }

  // Get all missions
  async getMissions(): Promise<Mission[]> {
    const response = await this.authService.authenticatedFetch(`${this.baseUrl}/api/missions`);

    if (!response.ok) {
      const errorMessage = await this.handleErrorResponse(response, "Failed to get missions");
      throw new Error(errorMessage);
    }

    const apiResponse = await response.json();
    // Handle API response wrapper format
    return apiResponse.data || apiResponse;
  }

  // Get specific mission
  async getMission(missionId: string): Promise<Mission> {
    const response = await this.authService.authenticatedFetch(
      `${this.baseUrl}/api/missions/${encodeURIComponent(missionId)}`,
    );

    if (!response.ok) {
      if (response.status === 404) {
        throw new Error("Mission not found");
      }
      const errorMessage = await this.handleErrorResponse(response, "Failed to get mission");
      throw new Error(errorMessage);
    }

    const apiResponse = await response.json();
    // Handle API response wrapper format
    return apiResponse.data || apiResponse;
  }

  // Update mission
  async updateMission(missionId: string, updateData: MissionUpdateRequest): Promise<Mission> {
    const response = await this.authService.authenticatedFetch(
      `${this.baseUrl}/api/missions/${encodeURIComponent(missionId)}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updateData),
      },
    );

    if (!response.ok) {
      if (response.status === 404) {
        throw new Error("Mission not found");
      }
      const errorMessage = await this.handleErrorResponse(response, "Failed to update mission");
      throw new Error(errorMessage);
    }

    const apiResponse = await response.json();
    // Handle API response wrapper format
    return apiResponse.data || apiResponse;
  }

  // Delete mission
  async deleteMission(missionId: string): Promise<void> {
    const response = await this.authService.authenticatedFetch(
      `${this.baseUrl}/api/missions/${encodeURIComponent(missionId)}`,
      {
        method: "DELETE",
      },
    );

    if (!response.ok) {
      if (response.status === 404) {
        throw new Error("Mission not found");
      }
      const errorMessage = await this.handleErrorResponse(response, "Failed to delete mission");
      throw new Error(errorMessage);
    }
  }

  // Validate mission ID format
  validateMissionId(id: string): boolean {
    return /^[a-zA-Z0-9_-]{1,100}$/.test(id);
  }

  // Validate mission name
  validateMissionName(name: string): boolean {
    const trimmed = name.trim();
    return trimmed.length >= 1 && trimmed.length <= 200;
  }

  // Format mission ID (convert to lowercase as per API spec)
  formatMissionId(id: string): string {
    return id.toLowerCase();
  }

  // Generate mission ID from name
  generateMissionId(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]/g, "_") // Replace non-alphanumeric with underscores
      .replace(/_+/g, "_") // Replace multiple underscores with single
      .replace(/^_|_$/g, ""); // Remove leading/trailing underscores
  }
}
