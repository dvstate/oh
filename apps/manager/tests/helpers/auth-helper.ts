/**
 * Authentication helpers for integration testing
 * Manages JWT tokens and test user authentication
 */

import { LoginResponse } from "@odyssey/shared/auth";
import { ApiResponse } from "@odyssey/shared/common";
import { makeRequest, createTestUser } from "./test-setup.js";

// Store authentication state for tests
let currentAuthToken: string | null = null;
let currentTestUser: any = null;

/**
 * Login with test user and store JWT token
 */
export async function loginTestUser(userOverrides: any = {}): Promise<string> {
  // Create a test user
  const testUser = createTestUser(userOverrides);

  // Register the user first
  const registerResponse = await makeRequest("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(testUser),
  });

  if (!registerResponse.ok) {
    throw new Error(`Failed to register test user: ${registerResponse.status} ${await registerResponse.text()}`);
  }

  // Login to get JWT token
  const loginResponse = await makeRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      username: testUser.username,
      password: testUser.password,
    }),
  });

  if (!loginResponse.ok) {
    throw new Error(`Failed to login test user: ${loginResponse.status} ${await loginResponse.text()}`);
  }

  const loginData: ApiResponse<LoginResponse> = await loginResponse.json();
  //log.info("Login data:", loginData.data);

  if (!loginData.data || !loginData.data.access_token) {
    throw new Error("No access token received in login response");
  }

  // Store for subsequent requests
  currentAuthToken = loginData.data.access_token;
  currentTestUser = testUser;

  // Also store in localStorage for frontend services
  if (typeof localStorage !== "undefined") {
    localStorage.setItem("odyssey_auth_token", loginData.data.access_token);
    if (loginData.data.user) {
      localStorage.setItem("odyssey_user_info", JSON.stringify(loginData.data.user));
    }
  }

  return loginData.data.access_token;
}

/**
 * Get current JWT token (login first if needed)
 */
export async function getAuthToken(): Promise<string> {
  if (!currentAuthToken) {
    await loginTestUser();
  }

  // Ensure localStorage is also updated
  if (currentAuthToken && typeof localStorage !== "undefined") {
    localStorage.setItem("odyssey_auth_token", currentAuthToken);
  }

  return currentAuthToken!;
}

/**
 * Get current test user
 */
export function getCurrentTestUser(): any {
  return currentTestUser;
}

/**
 * Make authenticated request with JWT token
 */
export async function makeAuthenticatedRequest(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const token = await getAuthToken();

  const authenticatedOptions: RequestInit = {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  };

  return makeRequest(endpoint, authenticatedOptions);
}

/**
 * Logout and clear stored authentication
 */
export function logoutTestUser(): void {
  currentAuthToken = null;
  currentTestUser = null;

  // Also clear from localStorage
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem("odyssey_auth_token");
    localStorage.removeItem("odyssey_user_info");
  }
}

/**
 * Create admin test user and login
 */
export async function loginAdminUser(): Promise<string> {
  return loginTestUser({
    username: `admin${Date.now()}`,
    userGroup: "Admin", // Note: This might need to be set by backend after creation
  });
}

/**
 * Create trusted user and login
 */
export async function loginTrustedUser(): Promise<string> {
  return loginTestUser({
    username: `trusted${Date.now()}`,
    userGroup: "TrustedUser", // Note: This might need to be set by backend after creation
  });
}

/**
 * Create read-only user and login (default)
 */
export async function loginReadOnlyUser(): Promise<string> {
  return loginTestUser({
    username: `readonly${Date.now()}`,
    // userGroup defaults to ReadOnlyUser
  });
}
