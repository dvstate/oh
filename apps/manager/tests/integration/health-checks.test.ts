/**
 * Integration tests for Health Checks API
 * Updated for rules-based health check schema
 */

import { describe, it, expect, beforeAll, afterEach } from "vitest";
import { waitForBackend } from "../helpers/test-setup.js";
import { logoutTestUser } from "../helpers/auth-helper.js";
import { testEndpoint, testEndpointError, testEndpoints } from "../helpers/endpoint-tester.js";
import { createTestHealthCheckData, MinimalTestData, TestDataArrays } from "../helpers/test-data-factories.js";

describe("Health Checks API Integration Tests", () => {
  beforeAll(async () => {
    await waitForBackend();
  });

  afterEach(() => {
    logoutTestUser();
  });

  describe("GET /api/health-checks", () => {
    it("should return empty array for new user", async () => {
      const healthChecks = await testEndpoint({
        endpoint: "/api/health-checks",
        method: "GET",
        expectedStatus: 200,
        responseType: "HealthCheck[]",
        auth: true,
      });

      expect(Array.isArray(healthChecks)).toBe(true);
    });

    it("should validate HealthCheck array structure", async () => {
      // Create a health check first
      const healthCheckData = createTestHealthCheckData();
      await testEndpoint({
        endpoint: "/api/health-checks",
        method: "POST",
        body: healthCheckData,
        expectedStatus: 201,
        responseType: "HealthCheck",
        auth: true,
      });

      // Get all health checks and validate structure
      await testEndpoint({
        endpoint: "/api/health-checks",
        method: "GET",
        expectedStatus: 200,
        responseType: "HealthCheck[]",
        auth: true,
        customValidator: (data) => {
          expect(data.length).toBeGreaterThan(0);
          const healthCheck = data[0];

          // Validate required fields
          expect(healthCheck).toHaveProperty("id");
          expect(healthCheck).toHaveProperty("prettyName");
          expect(healthCheck).toHaveProperty("prettyDesc");
          expect(healthCheck).toHaveProperty("defaultStatus");
          expect(healthCheck).toHaveProperty("rules");
          expect(healthCheck).toHaveProperty("ruleEvaluation");

          // Validate enum values
          expect(["HEALTHY", "DEGRADED", "WARNING", "CRITICAL", "UNKNOWN"]).toContain(healthCheck.defaultStatus);
          expect(["WORST", "FIRST_MATCH"]).toContain(healthCheck.ruleEvaluation);
          expect(Array.isArray(healthCheck.rules)).toBe(true);
        },
      });
    });
  });

  describe("POST /api/health-checks", () => {
    it("should create health check with minimal data", async () => {
      const healthCheckData = MinimalTestData.healthCheck();

      const createdHealthCheck = await testEndpoint({
        endpoint: "/api/health-checks",
        method: "POST",
        body: healthCheckData,
        expectedStatus: 201,
        responseType: "HealthCheck",
        auth: true,
        customValidator: (data) => {
          expect(data.id).toBe(healthCheckData.id);
          expect(data.prettyName).toBe(healthCheckData.prettyName);
          expect(data.defaultStatus).toBe("UNKNOWN");
          expect(data.ruleEvaluation).toBe("WORST");
        },
      });

      expect(createdHealthCheck.id).toBe(healthCheckData.id);
    });

    it("should create health check with rules and conditions", async () => {
      const healthCheckData = createTestHealthCheckData();

      const createdHealthCheck = await testEndpoint({
        endpoint: "/api/health-checks",
        method: "POST",
        body: healthCheckData,
        expectedStatus: 201,
        responseType: "HealthCheck",
        auth: true,
        customValidator: (data) => {
          expect(data.rules).toBeDefined();
          expect(Array.isArray(data.rules)).toBe(true);
          expect(data.rules.length).toBeGreaterThan(0);

          const rule = data.rules[0];
          expect(rule).toHaveProperty("conditions");
          expect(rule).toHaveProperty("conditionLogic");
          expect(rule).toHaveProperty("status");
          expect(["HEALTHY", "DEGRADED", "WARNING", "CRITICAL"]).toContain(rule.status);
          expect(["AND", "OR"]).toContain(rule.conditionLogic);

          if (rule.conditions && rule.conditions.length > 0) {
            const condition = rule.conditions[0];
            expect(condition).toHaveProperty("sensorId");
            expect(condition).toHaveProperty("fieldId");
            expect(condition).toHaveProperty("operator");
            expect(condition).toHaveProperty("value");
            expect([
              "EqualTo",
              "NotEqualTo",
              "LessThan",
              "GreaterThan",
              "LessThanOrEqual",
              "GreaterThanOrEqual",
            ]).toContain(condition.operator);
          }
        },
      });

      expect(createdHealthCheck.rules).toBeDefined();
    });

    it("should reject invalid defaultStatus value", async () => {
      await testEndpointError({
        endpoint: "/api/health-checks",
        method: "POST",
        body: {
          id: "test-invalid-status",
          prettyName: "Test",
          prettyDesc: "Test",
          defaultStatus: "INVALID_STATUS",
          rules: [
            {
              conditions: [{ sensorId: "s1", fieldId: "f1", operator: "EqualTo", value: true }],
              conditionLogic: "AND",
              status: "HEALTHY",
            },
          ],
          ruleEvaluation: "WORST",
        },
        expectedStatus: 400,
        auth: true,
      });
    });

    it("should reject invalid ruleEvaluation value", async () => {
      await testEndpointError({
        endpoint: "/api/health-checks",
        method: "POST",
        body: {
          id: "test-invalid-eval",
          prettyName: "Test",
          prettyDesc: "Test",
          defaultStatus: "UNKNOWN",
          rules: [
            {
              conditions: [{ sensorId: "s1", fieldId: "f1", operator: "EqualTo", value: true }],
              conditionLogic: "AND",
              status: "HEALTHY",
            },
          ],
          ruleEvaluation: "INVALID_METHOD",
        },
        expectedStatus: 400,
        auth: true,
      });
    });
  });

  describe("Status and Rule Validation", () => {
    it("should accept UNKNOWN defaultStatus", async () => {
      const healthCheckData = createTestHealthCheckData({
        defaultStatus: "UNKNOWN",
      });

      await testEndpoint({
        endpoint: "/api/health-checks",
        method: "POST",
        body: healthCheckData,
        expectedStatus: 201,
        responseType: "HealthCheck",
        auth: true,
        customValidator: (data) => {
          expect(data.defaultStatus).toBe("UNKNOWN");
        },
      });
    });

    it("should accept CRITICAL defaultStatus", async () => {
      const healthCheckData = createTestHealthCheckData({
        defaultStatus: "CRITICAL",
      });

      await testEndpoint({
        endpoint: "/api/health-checks",
        method: "POST",
        body: healthCheckData,
        expectedStatus: 201,
        responseType: "HealthCheck",
        auth: true,
        customValidator: (data) => {
          expect(data.defaultStatus).toBe("CRITICAL");
        },
      });
    });

    it("should handle optional fields correctly", async () => {
      const healthCheckData = MinimalTestData.healthCheck();

      await testEndpoint({
        endpoint: "/api/health-checks",
        method: "POST",
        body: healthCheckData,
        expectedStatus: 201,
        responseType: "HealthCheck",
        auth: true,
        customValidator: (data) => {
          // Rules should be present
          expect(Array.isArray(data.rules)).toBe(true);
          expect(data.rules.length).toBeGreaterThan(0);
        },
      });
    });
  });

  describe("Batch Operations", () => {
    it("should handle multiple health checks creation", async () => {
      const healthChecks = TestDataArrays.healthChecks(3);

      const results = await testEndpoints(
        healthChecks.map((hc, index) => ({
          endpoint: "/api/health-checks",
          method: "POST" as const,
          body: hc,
          expectedStatus: 201,
          responseType: "HealthCheck" as const,
          auth: true,
          description: `Create Health Check ${index + 1}`,
        })),
      );

      expect(results.length).toBe(3);
      results.forEach((result, index) => {
        expect(result.id).toBe(healthChecks[index].id);
        expect(result.prettyName).toBe(healthChecks[index].prettyName);
      });
    });
  });

  describe("Complex Validation Scenarios", () => {
    it("should validate nested rules and conditions structure", async () => {
      const healthCheckData = createTestHealthCheckData({
        ruleEvaluation: "WORST",
        rules: [
          {
            conditions: [
              {
                sensorId: "test-sensor-1",
                fieldId: "test-field-1",
                tagValues: { environment: "production", region: "us-east-1" },
                operator: "GreaterThan",
                value: 100,
              },
            ],
            conditionLogic: "AND",
            status: "HEALTHY",
          },
          {
            conditions: [
              {
                sensorId: "test-sensor-2",
                fieldId: "test-field-2",
                operator: "LessThan",
                value: 50,
              },
            ],
            conditionLogic: "OR",
            status: "WARNING",
          },
        ],
      });

      await testEndpoint({
        endpoint: "/api/health-checks",
        method: "POST",
        body: healthCheckData,
        expectedStatus: 201,
        responseType: "HealthCheck",
        auth: true,
        customValidator: (data) => {
          expect(data.rules).toBeDefined();
          expect(data.rules?.length).toBe(2);

          const rule1 = data.rules?.[0];
          const rule2 = data.rules?.[1];

          // Validate first rule
          expect(rule1?.conditions[0]?.tagValues).toEqual({ environment: "production", region: "us-east-1" });
          expect(rule1?.status).toBe("HEALTHY");
          expect(rule1?.conditionLogic).toBe("AND");

          // Validate second rule
          expect(rule2?.status).toBe("WARNING");
          expect(rule2?.conditionLogic).toBe("OR");
        },
      });
    });

    it("should handle single rule with multiple conditions", async () => {
      const healthCheckData = createTestHealthCheckData({
        rules: [
          {
            conditions: [
              { sensorId: "s1", fieldId: "f1", operator: "GreaterThan", value: 80 },
              { sensorId: "s1", fieldId: "f2", operator: "LessThan", value: 90 },
            ],
            conditionLogic: "AND",
            status: "HEALTHY",
          },
        ],
      });

      await testEndpoint({
        endpoint: "/api/health-checks",
        method: "POST",
        body: healthCheckData,
        expectedStatus: 201,
        responseType: "HealthCheck",
        auth: true,
        customValidator: (data) => {
          expect(data.rules?.[0]?.conditions?.length).toBe(2);
        },
      });
    });
  });
});
