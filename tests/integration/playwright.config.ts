import { defineConfig, devices } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";

function dockerGatewayHost(): string | null {
  try {
    const routes = readFileSync("/proc/net/route", "utf8").trim().split("\n").slice(1);
    const defaultRoute = routes
      .map((line) => line.trim().split(/\s+/))
      .find((columns) => columns[1] === "00000000" && columns[2] !== "00000000");

    if (!defaultRoute) {
      return null;
    }

    const octets = defaultRoute[2]?.match(/../g);
    if (!octets) {
      return null;
    }

    return octets
      .reverse()
      .map((octet) => Number.parseInt(octet, 16))
      .join(".");
  } catch {
    return null;
  }
}

const runningInContainer = existsSync("/.dockerenv");
const managerHostPort = process.env.MANAGER_HOST_PORT || "6500";
const defaultManagerBaseUrl = runningInContainer
  ? "http://manager:6500"
  : `http://${dockerGatewayHost() || "127.0.0.1"}:${managerHostPort}`;
const managerBaseUrl = process.env.MANAGER_BASE_URL || defaultManagerBaseUrl;

export default defineConfig({
  testDir: "./browser",
  timeout: 30_000,
  expect: {
    timeout: 10_000,
  },
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL: managerBaseUrl,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
