import { beforeAll, afterAll } from "vitest";
import log from "../../services/backend/src/services/logger.js";

// Test configuration
export const TEST_CONFIG = {
  BACKEND_URL: "http://localhost:7501",
  REDIS_PORT: 7502,
  REDIS_HOST: "localhost",
  REDIS_DB: 14,
};

// Global test setup
beforeAll(async () => {
  log.info("🧪 Setting up integration tests...");
  log.info(`Backend URL: ${TEST_CONFIG.BACKEND_URL}`);
  log.info(`Redis: ${TEST_CONFIG.REDIS_HOST}:${TEST_CONFIG.REDIS_PORT}`);
});

// Global test cleanup
afterAll(async () => {
  log.info("🧹 Cleaning up integration tests...");
});

// Helper function to wait for backend to be ready
export async function waitForBackend(maxAttempts = 30): Promise<void> {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const response = await fetch(`${TEST_CONFIG.BACKEND_URL}/system/health`);
      if (response.ok) {
        log.info("✅ Wait for backend: Backend is ready");
        return;
      }
    } catch (error) {
      // Backend not ready yet
    }

    log.info(`⏳ Waiting for backend... (${i + 1}/${maxAttempts})`);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error("Backend failed to start within timeout period");
}

// Helper function to make authenticated requests
export async function makeRequest(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const url = `${TEST_CONFIG.BACKEND_URL}${endpoint}`;

  const defaultOptions: RequestInit = {
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  };
  log.info(`Making request to ${url} with options:`, { ...defaultOptions, ...options });
  return fetch(url, { ...defaultOptions, ...options });
}

// Helper function to create test user data
export function createTestUser(overrides: Partial<any> = {}) {
  return {
    username: `testuser${Date.now()}`,
    password: "password123",
    first_name: "Test",
    last_name: "User",
    ...overrides,
  };
}
