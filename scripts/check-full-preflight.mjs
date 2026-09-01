import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { hostname } from "node:os";

const projectName = process.env.COMPOSE_PROJECT_NAME || "oh-dev";
const managerPort = process.env.MANAGER_HOST_PORT || "6500";
const timeoutMs = Number(process.env.INTEGRATION_TIMEOUT_MS || 10000);

const expectedServices = [
  "manager",
  "manager-api",
  "manager-redis",
  "server",
  "server-health-check-worker",
  "server-influx-publisher",
  "server-influxdb",
  "server-redis",
  "server-system-health-monitor",
];

const endpointChecks = [
  {
    name: "Odyssey Server",
    explicitUrl: process.env.SERVER_BASE_URL,
    serviceUrl: "http://server:8000",
    port: "8000",
    path: "/system/health",
    expectedText: '"status"',
  },
  {
    name: "Manager UI",
    explicitUrl: process.env.MANAGER_BASE_URL,
    serviceUrl: "http://manager:6500",
    port: managerPort,
    path: "/",
    expectedText: "<!doctype html",
  },
];

function dockerGatewayHost() {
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

function runDocker(args) {
  return execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function runningInContainer() {
  try {
    readFileSync("/.dockerenv");
    return true;
  } catch {
    return false;
  }
}

function detectContainerId() {
  try {
    const cgroupPath = readFileSync("/proc/1/cpuset", "utf8").trim().split("\n")[0];
    const cgroupId = cgroupPath.split("/").filter(Boolean).at(-1);
    if (/^[a-f0-9]{12,64}$/.test(cgroupId || "")) {
      return cgroupId;
    }
  } catch {
    // Fall through to hostname.
  }

  return hostname();
}

function ensureCurrentContainerOnComposeNetwork(project, log) {
  if (!runningInContainer()) {
    return;
  }

  const networkName = `${project}_default`;
  const containerId = detectContainerId();

  try {
    runDocker(["network", "inspect", networkName]);
  } catch {
    log(`[check:full:preflight] Compose network '${networkName}' is not available yet.`);
    return;
  }

  try {
    runDocker(["network", "connect", networkName, containerId]);
    log(`[check:full:preflight] Connected current devcontainer to '${networkName}'.`);
  } catch (error) {
    const message = String(error.stderr || error.message);
    if (message.includes("already exists")) {
      log(`[check:full:preflight] Current devcontainer is already connected to '${networkName}'.`);
      return;
    }
    log(`[check:full:preflight] Could not connect current devcontainer to '${networkName}': ${error.message}`);
  }
}

function getProjectContainers(project) {
  const output = runDocker([
    "ps",
    "--all",
    "--filter",
    `label=com.docker.compose.project=${project}`,
    "--format",
    '{{.Label "com.docker.compose.service"}}\t{{.Names}}\t{{.Status}}\t{{.Ports}}',
  ]);

  if (!output) {
    return [];
  }

  return output.split("\n").map((line) => {
    const [service, name, status, ports = ""] = line.split("\t");
    return { service, name, status, ports };
  });
}

function candidateBaseUrls(explicitUrl, port, serviceUrl = null) {
  if (explicitUrl) {
    return [explicitUrl];
  }

  const candidates = [
    serviceUrl,
    `http://localhost:${port}`,
    `http://127.0.0.1:${port}`,
    `http://host.docker.internal:${port}`,
  ].filter(Boolean);
  const gateway = dockerGatewayHost();
  if (gateway && gateway !== "127.0.0.1") {
    candidates.push(`http://${gateway}:${port}`);
  }
  return [...new Set(candidates)];
}

async function probeEndpoint(check) {
  const failures = [];
  for (const baseUrl of candidateBaseUrls(check.explicitUrl, check.port, check.serviceUrl)) {
    const url = `${baseUrl}${check.path}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, { signal: controller.signal });
      const body = await response.text();
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      if (check.expectedText && !body.toLowerCase().includes(check.expectedText.toLowerCase())) {
        throw new Error(`response did not include ${check.expectedText}`);
      }
      return { ok: true, url };
    } catch (error) {
      failures.push(`${url}: ${error.message}`);
    } finally {
      clearTimeout(timeout);
    }
  }

  return { ok: false, failures };
}

async function main() {
  const report = [];
  const log = (message) => report.push(message);

  console.log(`[check:full:preflight] Expected Compose project: ${projectName}`);
  console.log(`[check:full:preflight] Expected Manager host port: ${managerPort}`);

  let failed = false;
  let missingExpectedServices = false;
  let containers = [];

  try {
    containers = getProjectContainers(projectName);
  } catch (error) {
    console.log(`[check:full:preflight] FAIL Docker is not reachable: ${error.message}`);
    process.exit(1);
  }

  if (containers.length === 0) {
    log(`[check:full:preflight] FAIL No containers found for Compose project '${projectName}'.`);
    failed = true;
    missingExpectedServices = true;

    const serverOnlyContainers = getProjectContainers("oh-dev-server");
    if (serverOnlyContainers.length > 0 && projectName !== "oh-dev-server") {
      log(
        "[check:full:preflight] Found server-only project 'oh-dev-server'. " +
          "Run the full stack with 'pnpm compose:up' before 'pnpm check:full'.",
      );
    }
  }

  const byService = new Map(containers.map((container) => [container.service, container]));
  for (const service of expectedServices) {
    const container = byService.get(service);
    if (!container) {
      log(`[check:full:preflight] FAIL Missing service '${service}' in project '${projectName}'.`);
      failed = true;
      missingExpectedServices = true;
      continue;
    }

    const healthy = container.status.includes("(healthy)");
    const runningWithoutHealthcheck =
      container.status.startsWith("Up") &&
      ["server-health-check-worker", "server-influx-publisher", "server-system-health-monitor"].includes(service);

    if (healthy || runningWithoutHealthcheck) {
      log(`[check:full:preflight] OK ${service}: ${container.name} is ${container.status}`);
    } else {
      log(`[check:full:preflight] FAIL ${service}: ${container.name} is ${container.status}`);
      failed = true;
    }
  }

  if (missingExpectedServices) {
    log("[check:full:preflight] Skipping endpoint probes because the expected full-stack services are missing.");
  } else {
    ensureCurrentContainerOnComposeNetwork(projectName, log);

    for (const check of endpointChecks) {
      const result = await probeEndpoint(check);
      if (result.ok) {
        log(`[check:full:preflight] OK ${check.name} reachable at ${result.url}`);
      } else {
        log(`[check:full:preflight] FAIL ${check.name} endpoint is not reachable.`);
        for (const failure of result.failures) {
          log(`[check:full:preflight]   tried ${failure}`);
        }
        failed = true;
      }
    }
  }

  if (failed) {
    log("[check:full:preflight] Expected setup:");
    log("[check:full:preflight]   pnpm compose:up");
    if (managerPort !== "6500") {
      log(`[check:full:preflight]   MANAGER_HOST_PORT=${managerPort} pnpm check:full`);
    }
    log("[check:full:preflight] Use MANAGER_HOST_PORT when the Manager UI is published somewhere other than 6500.");
    console.log(report.join("\n"));
    process.exit(1);
  }

  log("[check:full:preflight] Full-stack preflight passed.");
  console.log(report.join("\n"));
}

await main();
