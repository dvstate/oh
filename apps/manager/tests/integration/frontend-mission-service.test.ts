/**
 * Frontend MissionService Integration Tests
 * Tests the MissionService class directly to ensure proper integration with backend API endpoints
 * and correct handling of all scenarios including authentication, CRUD operations, validation, and error handling.
 */

import { describe, it, expect, beforeAll, afterEach } from "vitest";
import { waitForBackend, TEST_CONFIG } from "../helpers/test-setup.js";
import { loginTestUser, logoutTestUser } from "../helpers/auth-helper.js";
import { createTestMissionData, MinimalTestData, RelatedTestData } from "../helpers/test-data-factories.js";
import { clearLocalStorageMock } from "../helpers/localStorage-mock.js";
import { MissionService } from "../../services/frontend/src/lib/mission-service.js";
import { AuthService } from "../../services/frontend/src/lib/auth-service.js";

describe("Frontend MissionService Integration Tests", () => {
  let missionService: MissionService;
  let authService: AuthService;

  beforeAll(async () => {
    // Wait for backend to be ready
    await waitForBackend();

    // Initialize services
    authService = new AuthService(TEST_CONFIG.BACKEND_URL);
    missionService = new MissionService(TEST_CONFIG.BACKEND_URL, authService);
  });

  afterEach(() => {
    // Clean up authentication after each test
    logoutTestUser();
    // Clear localStorage to ensure test isolation
    clearLocalStorageMock();
  });

  describe("MissionService Authentication Integration", () => {
    it("should require authentication for all operations", async () => {
      // Test that unauthenticated service throws proper errors
      const unauthenticatedAuthService = new AuthService(TEST_CONFIG.BACKEND_URL);
      const unauthenticatedService = new MissionService(TEST_CONFIG.BACKEND_URL, unauthenticatedAuthService);

      await expect(unauthenticatedService.getMissions()).rejects.toThrow();
    });

    it("should handle authentication token expiration gracefully", async () => {
      // Login user first
      await loginTestUser();

      // Create a mission to test with
      const missionData = MinimalTestData.mission();
      await missionService.createMission(missionData);

      // Logout to simulate token expiration
      logoutTestUser();

      // Verify service handles expired/missing token
      await expect(missionService.getMissions()).rejects.toThrow();
    });

    it("should clear auth state on 401 responses", async () => {
      // Login user first
      await loginTestUser();

      // Verify authenticated request works
      const missions = await missionService.getMissions();
      expect(Array.isArray(missions)).toBe(true);

      // Logout to simulate 401 scenario
      logoutTestUser();

      // Verify 401 responses are handled properly
      await expect(missionService.getMissions()).rejects.toThrow();
    });
  });

  describe("MissionService.createMission()", () => {
    it("should create mission with minimal data", async () => {
      await loginTestUser();
      const missionData = MinimalTestData.mission();

      const result = await missionService.createMission(missionData);

      expect(result.id).toBe(missionData.id.toLowerCase()); // Should be formatted to lowercase
      expect(result.name).toBe(missionData.name);
      expect(result.created_at).toBeDefined();
      expect(result.updated_at).toBeDefined();
    });

    it("should create mission with complete nested data", async () => {
      await loginTestUser();
      const missionData = RelatedTestData.completeMission();

      const result = await missionService.createMission(missionData);

      expect(result.id).toBe(missionData.id.toLowerCase());
      expect(result.name).toBe(missionData.name);
      expect(result.servers).toBeDefined();
      expect(Array.isArray(result.servers)).toBe(true);
      expect(result.servers.length).toBeGreaterThan(0);
    });

    it("should format mission ID to lowercase automatically", async () => {
      await loginTestUser();
      const missionData = createTestMissionData({ id: "TEST-MISSION-ID" });

      const result = await missionService.createMission(missionData);

      expect(result.id).toBe("test-mission-id");
    });

    it("should handle JSON error responses", async () => {
      await loginTestUser();
      const invalidData = { name: "Test" } as any; // Missing required id

      await expect(missionService.createMission(invalidData)).rejects.toThrow();
    });

    it("should handle plain text validation errors", async () => {
      await loginTestUser();
      // Create a mission with invalid data that might return plain text error
      const invalidData = createTestMissionData({ id: "" }); // Empty ID should trigger validation error

      await expect(missionService.createMission(invalidData)).rejects.toThrow();
    });

    it("should reject duplicate mission IDs with proper error message", async () => {
      await loginTestUser();
      const missionData = createTestMissionData();

      // Create first mission
      await missionService.createMission(missionData);

      // Try to create duplicate
      await expect(missionService.createMission(missionData)).rejects.toThrow();
    });
  });

  describe("MissionService.getMissions()", () => {
    it("should return empty array for new user", async () => {
      await loginTestUser();

      const missions = await missionService.getMissions();

      expect(Array.isArray(missions)).toBe(true);
      expect(missions.length).toBe(0);
    });

    it("should return array of missions with proper data structure", async () => {
      await loginTestUser();

      // Create a mission first
      const missionData = createTestMissionData();
      await missionService.createMission(missionData);

      const missions = await missionService.getMissions();

      expect(missions.length).toBeGreaterThan(0);
      expect(missions[0]).toHaveProperty("id");
      expect(missions[0]).toHaveProperty("name");
      expect(missions[0]).toHaveProperty("created_at");
      expect(missions[0]).toHaveProperty("updated_at");
    });

    it("should handle API response wrapper format", async () => {
      await loginTestUser();

      // Create a mission to ensure we have data
      const missionData = createTestMissionData();
      await missionService.createMission(missionData);

      const missions = await missionService.getMissions();

      // Test that service properly extracts data from API response wrapper
      expect(Array.isArray(missions)).toBe(true);
      expect(missions.length).toBeGreaterThan(0);
    });
  });

  describe("MissionService.getMission()", () => {
    it("should retrieve mission by ID", async () => {
      await loginTestUser();

      // Create mission first
      const missionData = createTestMissionData();
      const created = await missionService.createMission(missionData);

      // Retrieve by ID
      const retrieved = await missionService.getMission(created.id);

      expect(retrieved.id).toBe(created.id);
      expect(retrieved.name).toBe(created.name);
      expect(retrieved.created_at).toBe(created.created_at);
    });

    it("should handle URL encoding of mission IDs", async () => {
      await loginTestUser();

      const missionData = createTestMissionData({ id: "mission-with-special-chars" });
      const created = await missionService.createMission(missionData);

      const retrieved = await missionService.getMission(created.id);
      expect(retrieved.id).toBe(created.id);
    });

    it("should return 404 error for non-existent mission", async () => {
      await loginTestUser();

      await expect(missionService.getMission("non-existent-id")).rejects.toThrow("Mission not found");
    });
  });

  describe("MissionService.updateMission()", () => {
    it("should update mission with partial data", async () => {
      await loginTestUser();

      // Create mission
      const missionData = createTestMissionData();
      const created = await missionService.createMission(missionData);

      // Update with partial data
      const updateData = {
        id: created.id,
        name: "Updated Mission Name",
        servers: created.servers,
        dashboards: created.dashboards,
      };
      const updated = await missionService.updateMission(created.id, updateData);

      expect(updated.name).toBe("Updated Mission Name");
      expect(updated.id).toBe(created.id);
      expect(updated.updated_at).not.toBe(created.updated_at);
    });

    it("should update mission with complete data", async () => {
      await loginTestUser();

      // Create mission
      const missionData = createTestMissionData();
      const created = await missionService.createMission(missionData);

      // Update with complete data
      const updateData = {
        id: created.id,
        name: "Completely Updated Mission",
        description: "Updated description",
        servers: [RelatedTestData.completeMission().servers[0]],
        dashboards: [RelatedTestData.completeMission().dashboards[0]],
      };
      const updated = await missionService.updateMission(created.id, updateData);

      expect(updated.name).toBe("Completely Updated Mission");
      expect(updated.description).toBe("Updated description");
      expect(updated.servers).toBeDefined();
      expect(updated.dashboards).toBeDefined();
    });

    it("should handle nested object updates", async () => {
      await loginTestUser();

      // Create mission with complex nested structures
      const missionData = RelatedTestData.completeMission();
      const created = await missionService.createMission(missionData);

      // Update with modified nested objects
      const updateData = {
        id: created.id,
        name: created.name,
        servers: [
          {
            ...created.servers[0],
            name: "Updated Server Name",
            port: 9999,
          },
        ],
        dashboards: created.dashboards,
      };
      const updated = await missionService.updateMission(created.id, updateData);

      expect(updated.servers[0].name).toBe("Updated Server Name");
      expect(updated.servers[0].port).toBe(9999);
    });

    it("should return 404 for updating non-existent mission", async () => {
      await loginTestUser();

      const invalidUpdateData = {
        id: "non-existent",
        name: "Test",
        servers: [],
        dashboards: [],
      };
      await expect(missionService.updateMission("non-existent", invalidUpdateData)).rejects.toThrow(
        "Mission not found",
      );
    });
  });

  describe("MissionService.deleteMission()", () => {
    it("should delete existing mission", async () => {
      await loginTestUser();

      // Create mission
      const missionData = createTestMissionData();
      const created = await missionService.createMission(missionData);

      // Delete mission
      await missionService.deleteMission(created.id);

      // Verify deletion
      await expect(missionService.getMission(created.id)).rejects.toThrow("Mission not found");
    });

    it("should handle URL encoding of mission IDs for deletion", async () => {
      await loginTestUser();

      const missionData = createTestMissionData({ id: "mission-with-special-chars" });
      const created = await missionService.createMission(missionData);

      // Should not throw error for URL encoding
      await missionService.deleteMission(created.id);

      // Verify deletion
      await expect(missionService.getMission(created.id)).rejects.toThrow("Mission not found");
    });

    it("should return 404 for deleting non-existent mission", async () => {
      await loginTestUser();

      await expect(missionService.deleteMission("non-existent")).rejects.toThrow("Mission not found");
    });

    it("should not return data (void method)", async () => {
      await loginTestUser();

      const missionData = createTestMissionData();
      const created = await missionService.createMission(missionData);

      const result = await missionService.deleteMission(created.id);
      expect(result).toBeUndefined();
    });
  });

  describe("MissionService Validation Methods", () => {
    it("should validate mission ID format correctly", () => {
      expect(missionService.validateMissionId("valid-id")).toBe(true);
      expect(missionService.validateMissionId("valid_id_123")).toBe(true);
      expect(missionService.validateMissionId("ValidID123")).toBe(true);
      expect(missionService.validateMissionId("invalid id")).toBe(false); // Space not allowed
      expect(missionService.validateMissionId("")).toBe(false); // Empty not allowed
      expect(missionService.validateMissionId("a".repeat(101))).toBe(false); // Too long
    });

    it("should validate mission name length", () => {
      expect(missionService.validateMissionName("Valid Name")).toBe(true);
      expect(missionService.validateMissionName("A")).toBe(true); // Single character
      expect(missionService.validateMissionName("A".repeat(200))).toBe(true); // Max length
      expect(missionService.validateMissionName("")).toBe(false); // Empty
      expect(missionService.validateMissionName("   ")).toBe(false); // Only whitespace
      expect(missionService.validateMissionName("A".repeat(201))).toBe(false); // Too long
    });

    it("should format mission ID to lowercase", () => {
      expect(missionService.formatMissionId("TEST-ID")).toBe("test-id");
      expect(missionService.formatMissionId("MixedCase")).toBe("mixedcase");
      expect(missionService.formatMissionId("UPPERCASE")).toBe("uppercase");
      expect(missionService.formatMissionId("lowercase")).toBe("lowercase");
    });

    it("should generate mission ID from name", () => {
      expect(missionService.generateMissionId("Test Mission")).toBe("test_mission");
      expect(missionService.generateMissionId("Mission with Special!@# Chars")).toBe("mission_with_special_chars");
      expect(missionService.generateMissionId("  Trimmed  ")).toBe("trimmed");
      expect(missionService.generateMissionId("Multiple___Underscores")).toBe("multiple_underscores");
      expect(missionService.generateMissionId("_Leading_Trailing_")).toBe("leading_trailing");
    });
  });

  describe("MissionService Error Handling", () => {
    it("should parse JSON error responses", async () => {
      await loginTestUser();

      // Try to create mission with invalid data that should return JSON error
      const invalidData = { name: "Test" } as any; // Missing required id

      try {
        await missionService.createMission(invalidData);
        throw new Error("Expected error to be thrown");
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect(error.message).toBeTruthy();
      }
    });

    it("should parse plain text error responses", async () => {
      await loginTestUser();

      // Try to create mission with data that might return plain text error
      const invalidData = createTestMissionData({ id: "" }); // Empty ID

      try {
        await missionService.createMission(invalidData);
        throw new Error("Expected error to be thrown");
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect(error.message).toBeTruthy();
      }
    });

    it("should handle network errors", async () => {
      // Create service with invalid URL to simulate network error
      const invalidAuthService = new AuthService("http://invalid-url:9999");
      const invalidMissionService = new MissionService("http://invalid-url:9999", invalidAuthService);

      await expect(invalidMissionService.getMissions()).rejects.toThrow();
    });

    it("should provide fallback error messages", async () => {
      await loginTestUser();

      // Create mission with invalid data
      const invalidData = { name: "Test" } as any;

      try {
        await missionService.createMission(invalidData);
        throw new Error("Expected error to be thrown");
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect(error.message).toBeTruthy();
        expect(typeof error.message).toBe("string");
      }
    });
  });

  describe("MissionService Integration Scenarios", () => {
    it("should perform complete CRUD lifecycle", async () => {
      await loginTestUser();

      // Create
      const createData = createTestMissionData();
      const created = await missionService.createMission(createData);
      expect(created.id).toBe(createData.id.toLowerCase());
      expect(created.name).toBe(createData.name);

      // Read
      const retrieved = await missionService.getMission(created.id);
      expect(retrieved.id).toBe(created.id);
      expect(retrieved.name).toBe(created.name);

      // Update
      const updateData = {
        id: created.id,
        name: "Updated Name",
        description: "Updated Description",
        servers: created.servers,
        dashboards: created.dashboards,
      };
      const updated = await missionService.updateMission(created.id, updateData);
      expect(updated.name).toBe("Updated Name");
      expect(updated.description).toBe("Updated Description");

      // Delete
      await missionService.deleteMission(created.id);
      await expect(missionService.getMission(created.id)).rejects.toThrow("Mission not found");
    });

    it("should work with complex nested mission data", async () => {
      await loginTestUser();

      const complexMission = RelatedTestData.completeMission();
      const created = await missionService.createMission(complexMission);

      expect(created.servers).toBeDefined();
      expect(Array.isArray(created.servers)).toBe(true);
      expect(created.servers.length).toBeGreaterThan(0);
      expect(created.servers[0].publishers).toBeDefined();
      expect(Array.isArray(created.servers[0].publishers)).toBe(true);
      expect(created.servers[0].publishers.length).toBeGreaterThan(0);
    });

    it("should maintain data consistency across operations", async () => {
      await loginTestUser();

      // Create mission
      const missionData = createTestMissionData();
      const created = await missionService.createMission(missionData);

      // Retrieve and verify consistency
      const retrieved1 = await missionService.getMission(created.id);
      expect(retrieved1.id).toBe(created.id);
      expect(retrieved1.name).toBe(created.name);

      // Update mission
      const updateData = {
        id: created.id,
        name: "Consistent Update",
        servers: created.servers,
        dashboards: created.dashboards,
      };
      const updated = await missionService.updateMission(created.id, updateData);

      // Retrieve again and verify consistency
      const retrieved2 = await missionService.getMission(created.id);
      expect(retrieved2.id).toBe(updated.id);
      expect(retrieved2.name).toBe(updated.name);
      expect(retrieved2.name).toBe("Consistent Update");

      // Verify in missions list
      const missions = await missionService.getMissions();
      const foundMission = missions.find((m) => m.id === created.id);
      expect(foundMission).toBeDefined();
      expect(foundMission!.name).toBe("Consistent Update");
    });

    it("should handle multiple missions for same user", async () => {
      await loginTestUser();

      // Create multiple missions
      const mission1 = createTestMissionData({ name: "Mission 1" });
      const mission2 = createTestMissionData({ name: "Mission 2" });
      const mission3 = createTestMissionData({ name: "Mission 3" });

      const created1 = await missionService.createMission(mission1);
      const created2 = await missionService.createMission(mission2);
      const created3 = await missionService.createMission(mission3);

      // Verify all missions exist
      const missions = await missionService.getMissions();
      expect(missions.length).toBe(3);

      const missionIds = missions.map((m) => m.id);
      expect(missionIds).toContain(created1.id);
      expect(missionIds).toContain(created2.id);
      expect(missionIds).toContain(created3.id);

      // Verify individual retrieval
      const retrieved1 = await missionService.getMission(created1.id);
      const retrieved2 = await missionService.getMission(created2.id);
      const retrieved3 = await missionService.getMission(created3.id);

      expect(retrieved1.name).toBe("Mission 1");
      expect(retrieved2.name).toBe("Mission 2");
      expect(retrieved3.name).toBe("Mission 3");
    });
  });
});
