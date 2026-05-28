import { defineConfig } from "vitest/config";
import { fileURLToPath, URL } from "node:url";

// Determine if we're running unit tests only
const isUnitTest =
  process.env.TEST_TYPE === "unit" || (!process.env.TEST_TYPE && process.argv.some((arg) => arg.includes("unit")));

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    // Only load setup files for integration/e2e tests that need database connections
    setupFiles: isUnitTest
      ? []
      : [
          fileURLToPath(new URL("./helpers/localStorage-mock.ts", import.meta.url)),
          fileURLToPath(new URL("./helpers/test-setup.ts", import.meta.url)),
        ],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html", "lcov"],
      exclude: ["**/node_modules/**", "**/tests/**", "**/dist/**", "**/*.config.ts", "**/*.config.js", "**/scripts/**"],
      include: ["services/backend/src/**/*.{js,ts}", "services/frontend/src/**/*.{ts,tsx}"],
      thresholds: {
        branches: 70,
        functions: 70,
        lines: 70,
        statements: 70,
      },
    },
    testTimeout: 30000,
    hookTimeout: 30000,
    pool: "forks",
    poolOptions: {
      forks: {
        singleFork: true,
      },
    },
    reporters: ["default", "html"],
    outputFile: {
      html: "./coverage/index.html",
    },
  },
  resolve: {
    alias: {
      "@backend": fileURLToPath(new URL("../services/backend/src", import.meta.url)),
      "@frontend": fileURLToPath(new URL("../services/frontend/src", import.meta.url)),
      "@test-utils": fileURLToPath(new URL("./helpers", import.meta.url)),
    },
  },
});
