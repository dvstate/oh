/**
 * Example integration tests for Missions API
 * Demonstrates the type-safe testing framework in action
 */

import { describe, it, expect, beforeAll, afterEach } from "vitest";
import { waitForBackend } from "../helpers/test-setup.js";
import { logoutTestUser } from "../helpers/auth-helper.js";
import { testEndpoint, testEndpointError, testCrudOperations } from "../helpers/endpoint-tester.js";
import { createTestMissionData, MinimalTestData, RelatedTestData } from "../helpers/test-data-factories.js";
import { log } from "console";

describe("Missions API Integration Tests", () => {
  beforeAll(async () => {
    // Wait for backend to be ready
    await waitForBackend();
  });

  afterEach(() => {
    // Clean up authentication after each test
    logoutTestUser();
  });

  describe("Authentication Required", () => {
    it("should reject unauthenticated requests", async () => {
      await testEndpointError({
        endpoint: "/api/missions",
        method: "GET",
        expectedStatus: 401,
        auth: false,
      });
    });
  });

  describe("GET /api/missions", () => {
    it("should return empty array for new user", async () => {
      const missions = await testEndpoint({
        endpoint: "/api/missions",
        method: "GET",
        expectedStatus: 200,
        responseType: "Mission[]",
        auth: true,
      });

      expect(Array.isArray(missions)).toBe(true);
      expect(missions.length).toBe(0);
    });

    it("should return missions array with proper type validation", async () => {
      // First create a mission
      const missionData = createTestMissionData();
      await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
      });

      // Then get all missions
      const missions = await testEndpoint({
        endpoint: "/api/missions",
        method: "GET",
        expectedStatus: 200,
        responseType: "Mission[]",
        auth: true,
        customValidator: (data) => {
          expect(data.length).toBeGreaterThan(0);
          expect(data[0]).toHaveProperty("id");
          expect(data[0]).toHaveProperty("name");
        },
      });

      expect(missions.length).toBeGreaterThan(0);
    });
  });

  describe("POST /api/missions", () => {
    it("should create mission with minimal data", async () => {
      const missionData = MinimalTestData.mission();

      const createdMission = await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
        customValidator: (data) => {
          expect(data.id).toBe(missionData.id);
          expect(data.name).toBe(missionData.name);
          expect(data).toHaveProperty("created_at");
          expect(data).toHaveProperty("updated_at");
        },
      });

      expect(createdMission.id).toBe(missionData.id);
      expect(createdMission.name).toBe(missionData.name);
    });

    it("should create mission with complete data", async () => {
      const missionData = RelatedTestData.completeMission();

      const createdMission = await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
        customValidator: (data) => {
          expect(data.servers).toBeDefined();
          expect(Array.isArray(data.servers)).toBe(true);
        },
      });

      expect(createdMission.servers?.length).toBeGreaterThan(0);
    });

    it("should reject invalid mission data", async () => {
      await testEndpointError({
        endpoint: "/api/missions",
        method: "POST",
        body: {
          // Missing required fields
          name: "Test Mission",
          // id is missing
        },
        expectedStatus: 400,
        auth: true,
      });
    });

    it("should reject duplicate mission ID", async () => {
      const missionData = createTestMissionData();

      // Create first mission
      await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
      });

      // Try to create duplicate
      await testEndpointError({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData, // Same ID
        expectedStatus: 400,
        auth: true,
      });
    });
  });

  describe("GET /api/missions/:id", () => {
    it("should retrieve mission by ID", async () => {
      // Create a mission first
      const missionData = createTestMissionData();
      const createdMission = await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
      });

      // Retrieve by ID
      const retrievedMission = await testEndpoint({
        endpoint: `/api/missions/${createdMission.id}`,
        method: "GET",
        expectedStatus: 200,
        responseType: "Mission",
        auth: true,
        customValidator: (data) => {
          expect(data.id).toBe(createdMission.id);
          expect(data.name).toBe(createdMission.name);
        },
      });

      expect(retrievedMission.id).toBe(createdMission.id);
    });

    it("should return 404 for non-existent mission", async () => {
      await testEndpointError({
        endpoint: "/api/missions/non-existent-mission-id",
        method: "GET",
        expectedStatus: 404,
        auth: true,
      });
    });
  });

  describe("PUT /api/missions/:id", () => {
    it("should update mission", async () => {
      // Create a mission first
      const missionData = createTestMissionData();
      const createdMission = await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
      });

      // Update the mission
      const updateData = {
        ...createdMission,
        name: "Updated Mission Name",
        description: "Updated description",
      };

      const updatedMission = await testEndpoint({
        endpoint: `/api/missions/${createdMission.id}`,
        method: "PUT",
        body: updateData,
        expectedStatus: 200,
        responseType: "Mission",
        auth: true,
        customValidator: (data) => {
          expect(data.name).toBe("Updated Mission Name");
          expect(data.description).toBe("Updated description");
          expect(data.updated_at).not.toBe(createdMission.updated_at);
        },
      });

      expect(updatedMission.name).toBe("Updated Mission Name");
    });

    it("should return 404 for updating non-existent mission", async () => {
      await testEndpointError({
        endpoint: "/api/missions/non-existent-mission-id",
        method: "PUT",
        body: createTestMissionData(),
        expectedStatus: 404,
        auth: true,
      });
    });
  });

  describe("DELETE /api/missions/:id", () => {
    it("should delete mission", async () => {
      // Create a mission first
      const missionData = createTestMissionData();
      const createdMission = await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: missionData,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
      });

      // Delete the mission
      await testEndpoint({
        endpoint: `/api/missions/${createdMission.id}`,
        method: "DELETE",
        expectedStatus: 204,
        skipTypeValidation: true, // Delete responses may vary
        auth: true,
      });

      // Verify it's deleted
      await testEndpointError({
        endpoint: `/api/missions/${createdMission.id}`,
        method: "GET",
        expectedStatus: 404,
        auth: true,
      });
    });

    it("should return 404 for deleting non-existent mission", async () => {
      await testEndpointError({
        endpoint: "/api/missions/non-existent-mission-id",
        method: "DELETE",
        expectedStatus: 404,
        auth: true,
      });
    });
  });

  describe("CRUD Operations Test", () => {
    it("should perform complete CRUD lifecycle", async () => {
      const createData = createTestMissionData();
      const updateData = {
        ...createData,
        name: "Updated Mission Name",
        description: "Updated description",
      };

      const results = await testCrudOperations({
        baseEndpoint: "/api/missions",
        resourceType: "Mission",
        createData,
        updateData,
        getResourceId: (mission) => mission.id,
        auth: true,
      });

      // Verify all operations completed successfully
      expect(results.created.id).toBe(createData.id);
      expect(results.retrieved.id).toBe(createData.id);
      expect(results.updated.name).toBe("Updated Mission Name");
    });
  });

  describe("Complex Scenarios", () => {
    it("should handle mission with nested objects", async () => {
      const complexMission = RelatedTestData.completeMission();

      const createdMission = await testEndpoint({
        endpoint: "/api/missions",
        method: "POST",
        body: complexMission,
        expectedStatus: 201,
        responseType: "Mission",
        auth: true,
        customValidator: (data) => {
          // Validate nested servers
          expect(data.servers).toBeDefined();
          expect(Array.isArray(data.servers)).toBe(true);
          if (data.servers && data.servers.length > 0) {
            expect(data.servers[0]).toHaveProperty("id");
            expect(data.servers[0]).toHaveProperty("name");
            expect(data.servers[0]).toHaveProperty("url");
            expect(data.servers[0]).toHaveProperty("port");

            // Validate nested health checks
            expect(data.servers[0].healthChecks).toBeDefined();
            expect(Array.isArray(data.servers[0].healthChecks)).toBe(true);
            if (data.servers[0].healthChecks && data.servers[0].healthChecks.length > 0) {
              expect(data.servers[0].healthChecks[0]).toHaveProperty("id");
              expect(data.servers[0].healthChecks[0]).toHaveProperty("prettyName");
              expect(data.servers[0].healthChecks[0]).toHaveProperty("defaultStatus");
              expect(data.servers[0].healthChecks[0]).toHaveProperty("rules");
              expect(data.servers[0].healthChecks[0]).toHaveProperty("ruleEvaluation");
            }

            // Validate nested publishers
            expect(data.servers[0].publishers).toBeDefined();
            expect(Array.isArray(data.servers[0].publishers)).toBe(true);
            if (data.servers[0].publishers && data.servers[0].publishers.length > 0) {
              expect(data.servers[0].publishers[0]).toHaveProperty("id");
              expect(data.servers[0].publishers[0]).toHaveProperty("name");
            }
          }
        },
      });

      expect(createdMission).toBeDefined();
    });
  });
});
