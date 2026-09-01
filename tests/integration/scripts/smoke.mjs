import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const config = {
  managerBaseUrl: process.env.MANAGER_BASE_URL || null,
  serverBaseUrl: process.env.SERVER_BASE_URL || null,
  managerHostPort: Number(process.env.MANAGER_HOST_PORT || 6500),
  adminUsername: process.env.MANAGER_ADMIN_USERNAME || "admin",
  adminPassword: process.env.MANAGER_ADMIN_PASSWORD || "password",
  timeoutMs: Number(process.env.INTEGRATION_TIMEOUT_MS || 10000),
};

const results = [];
let token = null;
let createdHealthCheckId = null;

function record(name, status, details = {}) {
  results.push({
    name,
    status,
    details,
    timestamp: new Date().toISOString(),
  });
}

function writeResults() {
  mkdirSync("test-results", { recursive: true });
  writeFileSync("test-results/smoke.json", `${JSON.stringify({ config: scrubbedConfig(), results }, null, 2)}\n`);
}

function scrubbedConfig() {
  return {
    managerBaseUrl: config.managerBaseUrl,
    serverBaseUrl: config.serverBaseUrl,
    managerHostPort: config.managerHostPort,
    adminUsername: config.adminUsername,
    timeoutMs: config.timeoutMs,
  };
}

function dockerGatewayHost() {
  try {
    const routes = readFileSync("/proc/net/route", "utf8").trim().split("\n").slice(1);
    const defaultRoute = routes
      .map((line) => line.trim().split(/\s+/))
      .find((columns) => columns[1] === "00000000" && columns[2] !== "00000000");

    if (!defaultRoute) {
      return null;
    }

    const gatewayHex = defaultRoute[2];
    const octets = gatewayHex.match(/../g);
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
  return candidates;
}

async function resolveBaseUrl(name, urls, probePath) {
  const failures = [];
  for (const url of urls) {
    try {
      await request(`${name} probe`, `${url}${probePath}`);
      return url;
    } catch (error) {
      failures.push(`${url}: ${error.message}`);
    }
  }

  throw new Error(`No reachable ${name} URL found. Tried: ${failures.join("; ")}`);
}

async function request(name, url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });

    const contentType = response.headers.get("content-type") || "";
    const body = contentType.includes("application/json") ? await response.json() : await response.text();

    if (!response.ok) {
      throw new Error(`${name} returned ${response.status}: ${JSON.stringify(body).slice(0, 500)}`);
    }

    return { response, body };
  } finally {
    clearTimeout(timeout);
  }
}

function unwrapApiData(body) {
  if (body && typeof body === "object" && "data" in body) {
    return body.data;
  }
  return body;
}

function requireField(value, fieldName, context) {
  if (value === undefined || value === null || value === "") {
    throw new Error(`${context} did not include ${fieldName}`);
  }
  return value;
}

async function step(name, fn) {
  try {
    const details = await fn();
    record(name, "passed", details);
    console.log(`[integration-tests] PASS ${name}`);
  } catch (error) {
    record(name, "failed", { message: error.message });
    console.error(`[integration-tests] FAIL ${name}: ${error.message}`);
    throw error;
  } finally {
    writeResults();
  }
}

async function authenticatedRequest(name, path, options = {}) {
  return request(name, `${config.managerBaseUrl}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });
}

function makeHealthCheckPayload() {
  const id = `smoke-healthcheck-${Date.now()}`;
  return {
    id,
    prettyName: "Smoke Health Check",
    prettyDesc: "Created by monorepo integration smoke test",
    defaultStatus: "UNKNOWN",
    ruleEvaluation: "WORST",
    rules: [
      {
        conditions: [
          {
            sensorId: "smoke-sensor",
            fieldId: "temperature",
            tagValues: { environment: "smoke" },
            operator: "GreaterThan",
            value: 100,
          },
        ],
        conditionLogic: "AND",
        status: "CRITICAL",
      },
    ],
  };
}

try {
  await step("resolve service URLs", async () => {
    config.serverBaseUrl = await resolveBaseUrl(
      "server",
      candidateBaseUrls(config.serverBaseUrl, 8000, "http://server:8000"),
      "/system/health",
    );
    config.managerBaseUrl = await resolveBaseUrl(
      "manager",
      candidateBaseUrls(config.managerBaseUrl, config.managerHostPort, "http://manager:6500"),
      "/",
    );
    return {
      managerBaseUrl: config.managerBaseUrl,
      serverBaseUrl: config.serverBaseUrl,
    };
  });

  await step("server health", async () => {
    await request("server health", `${config.serverBaseUrl}/system/health`);
    return { url: `${config.serverBaseUrl}/system/health` };
  });

  await step("manager frontend", async () => {
    const { body } = await request("manager frontend", `${config.managerBaseUrl}/`, {
      headers: { Accept: "text/html" },
    });
    if (typeof body !== "string" || !body.toLowerCase().includes("<!doctype html")) {
      throw new Error("manager frontend did not return the built HTML entrypoint");
    }
    return { url: `${config.managerBaseUrl}/` };
  });

  await step("manager admin login", async () => {
    const { body } = await request("manager admin login", `${config.managerBaseUrl}/api/auth/login`, {
      method: "POST",
      body: JSON.stringify({
        username: config.adminUsername,
        password: config.adminPassword,
      }),
    });

    const data = unwrapApiData(body);
    token = data?.access_token || data?.token || body?.access_token || body?.token;
    requireField(token, "access token", "manager admin login");
    return { username: config.adminUsername };
  });

  await step("manager authenticated routes", async () => {
    const routes = ["/api/auth/me", "/api/missions", "/api/health-checks", "/api/health-check-groups"];
    for (const route of routes) {
      await authenticatedRequest(`GET ${route}`, route);
    }
    return { routes };
  });

  await step("manager rules-based health-check CRUD", async () => {
    const payload = makeHealthCheckPayload();
    createdHealthCheckId = payload.id;

    const createResult = await authenticatedRequest("create health check", "/api/health-checks", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const created = unwrapApiData(createResult.body);

    if (created.defaultStatus !== "UNKNOWN" || created.ruleEvaluation !== "WORST" || !Array.isArray(created.rules)) {
      throw new Error("created health check did not preserve the rules-based schema");
    }

    const fetchResult = await authenticatedRequest(
      "fetch health check",
      `/api/health-checks/${encodeURIComponent(createdHealthCheckId)}`,
    );
    const fetched = unwrapApiData(fetchResult.body);
    if (fetched.id !== createdHealthCheckId) {
      throw new Error(`fetched health check id mismatch: ${fetched.id}`);
    }

    await authenticatedRequest(
      "delete health check",
      `/api/health-checks/${encodeURIComponent(createdHealthCheckId)}`,
      {
        method: "DELETE",
      },
    );
    createdHealthCheckId = null;

    return {
      id: payload.id,
      defaultStatus: created.defaultStatus,
      ruleEvaluation: created.ruleEvaluation,
      rules: created.rules.length,
    };
  });

  console.log("[integration-tests] smoke: passed");
} catch (error) {
  if (token && createdHealthCheckId) {
    try {
      await authenticatedRequest(
        "cleanup health check",
        `/api/health-checks/${encodeURIComponent(createdHealthCheckId)}`,
        { method: "DELETE" },
      );
    } catch (cleanupError) {
      record("cleanup health check", "failed", { message: cleanupError.message });
      writeResults();
    }
  }

  process.exitCode = 1;
}
