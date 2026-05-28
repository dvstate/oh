import { describe, it, expect, beforeAll } from "vitest";
import { makeRequest, createTestUser, waitForBackend } from "../helpers/test-setup";

describe("User Registration Integration", () => {
  beforeAll(async () => {
    // Wait for backend to be ready (started by test runner)
    await waitForBackend();
  });

  it("should register a new user successfully", async () => {
    // Arrange
    const testUser = createTestUser();

    // Act
    const response = await makeRequest("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(testUser),
    });

    // Assert
    expect(response.status).toBe(201);

    const responseData = await response.json();
    expect(responseData.data).toHaveProperty("access_token");
    expect(responseData.data).toHaveProperty("token_type");
    expect(responseData.data).toHaveProperty("expires_in");
    expect(responseData.data.user).toHaveProperty("username", testUser.username);
    expect(responseData.data.user).toHaveProperty("first_name", testUser.first_name);
    expect(responseData.data.user).toHaveProperty("last_name", testUser.last_name);
    expect(responseData.data.user).toHaveProperty("user_group", "ReadOnlyUser");
    expect(responseData.data.user).toHaveProperty("created_at");
    expect(responseData.data.user).toHaveProperty("last_login");

    // Should not return password
    expect(responseData.data.user).not.toHaveProperty("password");
  });

  it("should reject registration with duplicate username", async () => {
    // Arrange
    const testUser = createTestUser();

    // Act - Register user first time
    const firstResponse = await makeRequest("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(testUser),
    });

    expect(firstResponse.status).toBe(201);

    // Act - Try to register same username again
    const secondResponse = await makeRequest("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(testUser),
    });

    // Assert
    expect(secondResponse.status).toBe(400);

    const errorData = await secondResponse.json();
    expect(errorData).toHaveProperty("success", false);
  });

  it("should reject registration with invalid data", async () => {
    // Arrange - Missing required fields
    const invalidUser = {
      username: "testuser",
      // Missing password
    };

    // Act
    const response = await makeRequest("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(invalidUser),
    });

    // Assert
    expect(response.status).toBe(400);

    const errorData = await response.json();
    expect(errorData).toHaveProperty("error");
  });

  it("should reject registration with weak password", async () => {
    // Arrange
    const testUser = createTestUser({
      password: "123", // Too short
    });

    // Act
    const response = await makeRequest("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(testUser),
    });

    // Assert
    expect(response.status).toBe(400);

    const errorData = await response.json();
    expect(errorData).toHaveProperty("error");
  });

  it("should allow registration with optional name fields", async () => {
    // Arrange - User without names
    const testUser = createTestUser({
      first_name: undefined,
      last_name: undefined,
    });

    // Act
    const response = await makeRequest("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(testUser),
    });

    // Assert
    expect(response.status).toBe(201);

    const responseData = await response.json();
    expect(responseData.data.user).toHaveProperty("username", testUser.username);
    expect(responseData.data.user).toHaveProperty("first_name", "");
    expect(responseData.data.user).toHaveProperty("last_name", "");
  });
});
