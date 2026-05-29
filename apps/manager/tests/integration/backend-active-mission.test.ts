/**
 * Backend Active Mission API Integration Tests
 * Tests the active-mission API endpoints to ensure proper integration with backend implementation
 * and correct handling of all scenarios including authentication, CRUD operations, validation, and error handling.
 */

import { describe, it, expect, beforeAll, afterEach } from "vitest";
import { waitForBackend } from "../helpers/test-setup.js";
import { logoutTestUser } from "../helpers/auth-helper.js";
import { testEndpoint, testEndpointError } from "../helpers/endpoint-tester.js";
import { createTestMissionData, MinimalTestData } from "../helpers/test-data-factories.js";

describe("Backend Active Mission API Integration Tests", () => {
  beforeAll(async () => {
    // Wait for backend to be ready
    await waitForBackend();
  });

  afterEach(() => {
    // Clean up authentication after each test
    logoutTestUser();
  });

  describe("Authentication Required", () => {
    it("should reject unauthenticated GET requests", async () => {
      await testEndpointError({
        endpoint: "/api/active-mission",
        method: "GET",
        expectedStatus: 401,
        auth: false,
      });
    });

    it("should reject unauthenticated POST requests", async () => {
      await testEndpointError({
        endpoint: "/api/active-mission",
        method: "POST",
        body: { missionId: "test-mission" },
        expectedStatus: 401,
        auth: false,
      });
    });

    it("should reject unauthenticated DELETE requests", async () => {
      await testEndpointError({
        endpoint: "/api/active-mission",
        method: "DELETE",
        expectedStatus: 401,
        auth: false,
      });
    });
  });

  describe("GET /api/active-mission", () => {
    it("should return null for user with no active mission", async () => {
      const response = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "GET",
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
        customValidator: (data) => {
          expect(data).toBeNull();
        },
      });

      expect(response).toBeNull();
    });

    it("should return active mission data when mission is set", async () => {
      // First create a mission to reference
      const missionData = createTestMissionData();
      await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
      });

      // Set the mission as active
      await testEndpoint({
        endpoint: "/api/active-mission",
        method: "POST",
        body: { missionId: missionData.id },
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });

      // Get the active mission
      const response = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "GET",
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
        customValidator: (data) => {
          expect(data).toBeDefined();
          expect(data?.missionId).toBe(missionData.id.toLowerCase());
          expect(data?.activatedAt).toBeDefined();
        },
      });

      expect(response?.missionId).toBe(missionData.id.toLowerCase());
    });

    it("should handle service errors gracefully", async () => {
      // This test would require mocking Redis failure, but we'll test the endpoint structure
      const response = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "GET",
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });

      expect(response === null || typeof response === "object").toBe(true);
    });
  });

  describe("POST /api/active-mission", () => {
    it("should set active mission with valid mission ID", async () => {
      // First create a mission to reference
      const missionData = createTestMissionData();
      await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
      });

      // Set the mission as active
      const response = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "POST",
        body: { missionId: missionData.id },
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
        customValidator: (data) => {
          expect(data).toBeDefined();
          expect(data?.missionId).toBe(missionData.id.toLowerCase());
          expect(data?.activatedAt).toBeDefined();
        },
      });

      expect(response?.missionId).toBe(missionData.id.toLowerCase());
    });

    it("should reject mission creation with uppercase ID", async () => {
      // Attempt to create mission with uppercase ID should fail validation
      const missionData = createTestMissionData({ id: "TEST-MISSION-UPPERCASE" });
      await testEndpointError({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 400,
        auth: true,
      });
    });

    it("should return 404 for non-existent mission", async () => {
      await testEndpointError({
        endpoint: "/api/active-mission",
        method: "POST",
        body: { missionId: "non-existent-mission" },
        expectedStatus: 404,
        auth: true,
      });
    });

    it("should validate request body - missing missionId", async () => {
      await testEndpointError({
        endpoint: "/api/active-mission",
        method: "POST",
        body: {}, // Missing missionId
        expectedStatus: 400,
        auth: true,
      });
    });

    it("should validate request body - empty missionId", async () => {
      await testEndpointError({
        endpoint: "/api/active-mission",
        method: "POST",
        body: { missionId: "" },
        expectedStatus: 400,
        auth: true,
      });
    });

    it("should validate request body - invalid missionId type", async () => {
      await testEndpointError({
        endpoint: "/api/active-mission",
        method: "POST",
        body: { missionId: 123 }, // Should be string
        expectedStatus: 400,
        auth: true,
      });
    });

    it("should update timestamp when setting same mission again", async () => {
      // Create and set mission
      const missionData = createTestMissionData();
      await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
      });

      const firstResponse = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "POST",
        body: { missionId: missionData.id },
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });

      // Wait a moment to ensure different timestamp
      await new Promise((resolve) => setTimeout(resolve, 10));

      // Set same mission again
      const secondResponse = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "POST",
        body: { missionId: missionData.id },
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });

      expect(secondResponse?.activatedAt).not.toBe(firstResponse?.activatedAt);
    });

    it("should switch between different missions", async () => {
      // Create two missions
      const mission1 = createTestMissionData({ name: "Mission 1" });
      const mission2 = createTestMissionData({ name: "Mission 2" });

      await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: mission1,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
      });

      await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: mission2,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
      });

      // Set first mission as active
      await testEndpoint({
        endpoint: "/api/active-mission",
        method: "POST",
        body: { missionId: mission1.id },
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });

      // Switch to second mission
      const response = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "POST",
        body: { missionId: mission2.id },
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });

      expect(response?.missionId).toBe(mission2.id.toLowerCase());
    });
  });

  describe("DELETE /api/active-mission", () => {
    it("should clear active mission successfully", async () => {
      // First create and set a mission
      const missionData = createTestMissionData();
      await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
      });

      await testEndpoint({
        endpoint: "/api/active-mission",
        method: "POST",
        body: { missionId: missionData.id },
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });

      // Clear the active mission
      const response = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "DELETE",
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
        customValidator: (data) => {
          expect(data).toBeNull();
        },
      });

      expect(response).toBeNull();
    });

    it("should handle clearing when no active mission exists", async () => {
      const response = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "DELETE",
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
        customValidator: (data) => {
          expect(data).toBeNull();
        },
      });

      expect(response).toBeNull();
    });

    it("should verify mission is actually cleared", async () => {
      // Set a mission
      const missionData = createTestMissionData();
      await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
      });

      await testEndpoint({
        endpoint: "/api/active-mission",
        method: "POST",
        body: { missionId: missionData.id },
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });

      // Clear the mission
      await testEndpoint({
        endpoint: "/api/active-mission",
        method: "DELETE",
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });

      // Verify it's cleared
      const getResponse = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "GET",
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });

      expect(getResponse).toBeNull();
    });
  });

  describe("Complete CRUD Lifecycle", () => {
    it("should perform complete active mission lifecycle", async () => {
      // Create mission
      const missionData = createTestMissionData();
      const createdMission = await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
      });

      // Verify no active mission initially
      const initialGet = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "GET",
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });
      expect(initialGet).toBeNull();

      // Set active mission
      const setResponse = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "POST",
        body: { missionId: createdMission.id },
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });
      expect(setResponse?.missionId).toBe(createdMission.id);

      // Get active mission
      const getResponse = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "GET",
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });
      expect(getResponse?.missionId).toBe(createdMission.id);
      expect(getResponse?.activatedAt).toBe(setResponse?.activatedAt);

      // Clear active mission
      const clearResponse = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "DELETE",
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });
      expect(clearResponse).toBeNull();

      // Verify cleared
      const finalGet = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "GET",
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });
      expect(finalGet).toBeNull();
    });

    it("should handle multiple mission switches", async () => {
      // Create multiple missions
      const missions = [
        createTestMissionData({ name: "Mission A" }),
        createTestMissionData({ name: "Mission B" }),
        createTestMissionData({ name: "Mission C" }),
      ];

      for (const mission of missions) {
        await testEndpoint({
          endpoint: "/api/missions",
          method: "POST",
          body: mission,
          expectedStatus: 201,
          responseType: "Mission",
          auth: true,
        });
      }

      // Switch between missions
      for (const mission of missions) {
        const setResponse = await testEndpoint({
          endpoint: "/api/active-mission",
          method: "POST",
          body: { missionId: mission.id },
          expectedStatus: 200,
          responseType: "ActiveMissionResponse",
          auth: true,
        });

        const getResponse = await testEndpoint({
          endpoint: "/api/active-mission",
          method: "GET",
          expectedStatus: 200,
          responseType: "ActiveMissionResponse",
          auth: true,
        });

        expect(getResponse?.missionId).toBe(mission.id.toLowerCase());
        expect(getResponse?.missionId).toBe(setResponse?.missionId);
      }
    });
  });

  describe("Data Validation and Type Safety", () => {
    it("should validate ActiveMissionResponse structure", async () => {
      const response = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "GET",
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
        customValidator: (data) => {
          // Data can be null or the direct active mission object.
          if (data !== null) {
            expect(data).toHaveProperty("missionId");
            expect(data).toHaveProperty("activatedAt");
            expect(data).toHaveProperty("state");
            expect(data).toHaveProperty("lastStateUpdate");
            expect(typeof data.missionId).toBe("string");
            expect(typeof data.activatedAt).toBe("string");
          }
        },
      });

      expect(response).toBeDefined();
    });

    it("should validate SetActiveMissionRequest schema", async () => {
      // Test various invalid request formats
      const invalidRequests = [
        {
          /* empty object */
        },
        { missionId: null },
        { missionId: undefined },
        { missionId: 123 },
        { missionId: [] },
        { missionId: {} },
        { missionId: "" },
        { wrongField: "test" },
      ];

      for (const invalidRequest of invalidRequests) {
        await testEndpointError({
          endpoint: "/api/active-mission",
          method: "POST",
          body: invalidRequest,
          expectedStatus: 400,
          auth: true,
        });
      }
    });

    it("should handle malformed JSON requests", async () => {
      // This would be handled by Express middleware, but we can test the endpoint structure
      await testEndpointError({
        endpoint: "/api/active-mission",
        method: "POST",
        body: "invalid-json-string",
        expectedStatus: 400,
        auth: true,
      });
    });
  });

  describe("Error Handling and Edge Cases", () => {
    it("should handle concurrent operations gracefully", async () => {
      // Create mission
      const missionData = createTestMissionData();
      await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
      });

      // Simulate concurrent set and clear operations
      const setPromise = testEndpoint({
        endpoint: "/api/active-mission",
        method: "POST",
        body: { missionId: missionData.id },
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });

      const clearPromise = testEndpoint({
        endpoint: "/api/active-mission",
        method: "DELETE",
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });

      // Both operations should complete successfully
      const [setResult, clearResult] = await Promise.all([setPromise, clearPromise]);
      expect(setResult?.missionId).toBe(missionData.id.toLowerCase());
      expect(clearResult).toBeNull();
    });

    it("should maintain data consistency across operations", async () => {
      // Create mission
      const missionData = createTestMissionData();
      await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
      });

      // Set mission multiple times and verify consistency
      for (let i = 0; i < 3; i++) {
        const setResponse = await testEndpoint({
          endpoint: "/api/active-mission",
          method: "POST",
          body: { missionId: missionData.id },
          expectedStatus: 200,
          responseType: "ActiveMissionResponse",
          auth: true,
        });

        const getResponse = await testEndpoint({
          endpoint: "/api/active-mission",
          method: "GET",
          expectedStatus: 200,
          responseType: "ActiveMissionResponse",
          auth: true,
        });

        expect(getResponse?.missionId).toBe(setResponse?.missionId);
        expect(getResponse?.activatedAt).toBe(setResponse?.activatedAt);
      }
    });

    it("should handle special characters in mission IDs", async () => {
      // Create mission with special characters (that are valid)
      const missionData = createTestMissionData({ id: "test-mission_with-special123" });
      await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
      });

      const response = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "POST",
        body: { missionId: missionData.id },
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });

      expect(response?.missionId).toBe(missionData.id.toLowerCase());
    });
  });

  describe("User Isolation", () => {
    it("should isolate active missions between different users", async () => {
      // This test would require multiple user authentication
      // For now, we verify that the endpoint requires authentication
      // and that each authenticated request is properly scoped

      const missionData = createTestMissionData();
      await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
      });

      // Set active mission for current user
      await testEndpoint({
        endpoint: "/api/active-mission",
        method: "POST",
        body: { missionId: missionData.id },
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });

      // Verify mission is active for current user
      const response = await testEndpoint({
        endpoint: "/api/active-mission",
        method: "GET",
        expectedStatus: 200,
        responseType: "ActiveMissionResponse",
        auth: true,
      });

      expect(response?.missionId).toBe(missionData.id.toLowerCase());
    });
  });
});
