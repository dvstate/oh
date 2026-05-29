/**
 * Generic endpoint testing helper with type validation
 * Provides a simple, declarative way to test API endpoints with automatic type checking
 */

import { expect } from "vitest";
import { makeRequest } from "./test-setup.js";
import { makeAuthenticatedRequest } from "./auth-helper.js";
import { validateType, getValidationError, ValidatableType } from "./type-validator.js";
import { ApiResponse } from "../../services/backend/src/types/index.js";

/**
 * Validates that a response object conforms to the ApiResponse schema
 */
function validateApiResponseSchema(responseData: any, description: string): void {
  // Check required 'success' field
  if (!("success" in responseData)) {
    throw new Error(`${description} - ApiResponse missing required 'success' field`);
  }

  if (typeof responseData.success !== "boolean") {
    throw new Error(
      `${description} - ApiResponse 'success' field must be boolean, got: ${typeof responseData.success}`,
    );
  }

  // Check optional fields have correct types if present
  if ("data" in responseData) {
    // data can be any type, so no specific validation needed
  }

  if ("message" in responseData && typeof responseData.message !== "string") {
    throw new Error(`${description} - ApiResponse 'message' field must be string, got: ${typeof responseData.message}`);
  }

  if ("error" in responseData && typeof responseData.error !== "string") {
    throw new Error(`${description} - ApiResponse 'error' field must be string, got: ${typeof responseData.error}`);
  }

  // Check for unexpected fields (optional - could be made configurable)
  const allowedFields = new Set(["success", "data", "message", "error"]);
  const unexpectedFields = Object.keys(responseData).filter((key) => !allowedFields.has(key));

  if (unexpectedFields.length > 0) {
    throw new Error(`${description} - ApiResponse contains unexpected fields: ${unexpectedFields.join(", ")}`);
  }
}

export interface EndpointTestOptions {
  /** API endpoint to test (e.g., "/missions", "/auth/login") */
  endpoint: string;

  /** HTTP method */
  method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";

  /** Request body (will be JSON.stringify'd) */
  body?: any;

  /** Expected HTTP status code */
  expectedStatus: number;

  /** Expected response type for validation */
  responseType?: ValidatableType;

  /** Whether endpoint requires authentication */
  auth?: boolean;

  /** Additional headers */
  headers?: Record<string, string>;

  /** Custom validation function for complex scenarios */
  customValidator?: (responseData: any) => void;

  /** Skip type validation (useful for error responses) */
  skipTypeValidation?: boolean;

  /** Test description for better error messages */
  description?: string;
}

/**
 * Test an API endpoint with automatic type validation
 *
 * @example
 * ```typescript
 * // Test GET endpoint returning a User
 * await testEndpoint({
 *   endpoint: "/auth/me",
 *   method: "GET",
 *   expectedStatus: 200,
 *   responseType: "User",
 *   auth: true
 * });
 *
 * // Test POST endpoint creating a Mission
 * await testEndpoint({
 *   endpoint: "/missions",
 *   method: "POST",
 *   body: { id: "test", name: "Test Mission" },
 *   expectedStatus: 201,
 *   responseType: "Mission",
 *   auth: true
 * });
 * ```
 */
export async function testEndpoint(options: EndpointTestOptions): Promise<any> {
  const {
    endpoint,
    method = "GET",
    body,
    expectedStatus,
    responseType,
    auth = false,
    headers = {},
    customValidator,
    skipTypeValidation = false,
    description = `${method} ${endpoint}`,
  } = options;

  // Prepare request options
  const requestOptions: RequestInit = {
    method,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
  };

  if (body) {
    requestOptions.body = JSON.stringify(body);
  }

  // Make request (authenticated or not)
  const response = auth
    ? await makeAuthenticatedRequest(endpoint, requestOptions)
    : await makeRequest(endpoint, requestOptions);

  // Validate status code
  expect(response.status, `${description} - Expected status ${expectedStatus}, got ${response.status}`).toBe(
    expectedStatus,
  );

  // Parse response
  let responseData: any;
  const contentType = response.headers.get("content-type");

  if (contentType && contentType.includes("application/json")) {
    try {
      responseData = await response.json();
    } catch (error) {
      throw new Error(`${description} - Failed to parse JSON response: ${error}`);
    }

    // Validate that the response is a proper JSON object
    if (typeof responseData !== "object" || responseData === null || Array.isArray(responseData)) {
      throw new Error(
        `${description} - Expected JSON object, got: ${
          typeof responseData === "object" && responseData === null
            ? "null"
            : Array.isArray(responseData)
              ? "array"
              : typeof responseData
        }`,
      );
    }

    // Validate ApiResponse schema structure
    if (!skipTypeValidation) {
      validateApiResponseSchema(responseData, description);
    }
  } else {
    // Handle non-JSON responses
    responseData = await response.text();

    // If we expected a specific type but got text, that's likely an error
    if (responseType && !skipTypeValidation) {
      throw new Error(`${description} - Expected ApiResponse JSON from API, got: ${responseData}`);
    }
  }

  // Type validation
  if (responseType && !skipTypeValidation) {
    const isValid = validateType(responseData.data, responseType);

    if (!isValid) {
      const errorMessage = getValidationError(responseData.data, responseType);
      throw new Error(`${description} - Type validation failed:\n${errorMessage}`);
    }
  }

  // Custom validation of underlying data if provided
  if (customValidator) {
    try {
      customValidator(responseData.data);
    } catch (error) {
      throw new Error(`${description} - Custom validation failed: ${error}`);
    }
  }

  return responseData.data;
}

/**
 * Test multiple endpoints in sequence
 * Useful for testing related endpoints or workflows
 */
export async function testEndpoints(tests: EndpointTestOptions[]): Promise<any[]> {
  const results: any[] = [];

  for (const test of tests) {
    const result = await testEndpoint(test);
    results.push(result);
  }

  return results;
}

/**
 * Test endpoint expecting an error response
 * Convenience function for testing error scenarios
 */
export async function testEndpointError(
  options: Omit<EndpointTestOptions, "skipTypeValidation"> & {
    /** Expected error message (partial match) */
    expectedErrorMessage?: string;
  },
): Promise<any> {
  const { expectedErrorMessage, ...testOptions } = options;

  const result = await testEndpoint({
    ...testOptions,
    skipTypeValidation: true, // Error responses may not match expected types
  });

  // If we expect a specific error message, validate it
  if (expectedErrorMessage) {
    const errorText = typeof result === "string" ? result : JSON.stringify(result);
    expect(errorText, `Expected error message to contain: ${expectedErrorMessage}`).toContain(expectedErrorMessage);
  }

  return result;
}

/**
 * Test CRUD operations for a resource
 * Convenience function for testing Create, Read, Update, Delete operations
 */
export async function testCrudOperations(options: {
  /** Base endpoint (e.g., "/missions") */
  baseEndpoint: string;

  /** Type name for validation */
  resourceType: ValidatableType;

  /** Data for creating resource */
  createData: any;

  /** Data for updating resource */
  updateData: any;

  /** Function to get resource ID from created resource */
  getResourceId: (resource: any) => string;

  /** Whether endpoints require authentication */
  auth?: boolean;
}): Promise<{
  created: any;
  retrieved: any;
  updated: any;
  deleted: any;
}> {
  const { baseEndpoint, resourceType, createData, updateData, getResourceId, auth = true } = options;

  // Create
  const created = await testEndpoint({
    endpoint: baseEndpoint,
    method: "POST",
    body: createData,
    expectedStatus: 201,
    responseType: resourceType,
    auth,
    description: `Create ${resourceType}`,
  });

  const resourceId = getResourceId(created);

  // Read
  const retrieved = await testEndpoint({
    endpoint: `${baseEndpoint}/${resourceId}`,
    method: "GET",
    expectedStatus: 200,
    responseType: resourceType,
    auth,
    description: `Get ${resourceType} by ID`,
  });

  // Update
  const updated = await testEndpoint({
    endpoint: `${baseEndpoint}/${resourceId}`,
    method: "PUT",
    body: updateData,
    expectedStatus: 200,
    responseType: resourceType,
    auth,
    description: `Update ${resourceType}`,
  });

  // Delete
  const deleted = await testEndpoint({
    endpoint: `${baseEndpoint}/${resourceId}`,
    method: "DELETE",
    expectedStatus: 204, // 204 because not returning the resource
    skipTypeValidation: true, // Delete responses may not return the resource
    auth,
    description: `Delete ${resourceType}`,
  });

  return { created, retrieved, updated, deleted };
}
