#!/usr/bin/env node

/**
 * Test Runner Script
 * Handles all test setup automatically so developers can just run "npm test"
 */

const { spawn, exec } = require("child_process");
const { promisify } = require("util");
const path = require("path");
const fs = require("fs");

const execAsync = promisify(exec);
let dockerComposeCommand = process.env.DOCKER_COMPOSE_COMMAND || null;

// Parse command line arguments
const args = process.argv.slice(2);
const testType = args[0] || "unit"; // Default to unit tests
const isCI = process.env.CI === "true";

// Check for bail flag
const bailIndex = args.indexOf("--bail");
const shouldBail = bailIndex !== -1;

// Remove --bail from args to avoid passing it to other commands
const filteredArgs = args.filter((arg) => arg !== "--bail");

// Colors for console output
const colors = {
  reset: "\x1b[0m",
  bright: "\x1b[1m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  cyan: "\x1b[36m",
};

function log(message, color = "reset") {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title) {
  console.log("");
  log(`${"=".repeat(60)}`, "cyan");
  log(`  ${title}`, "bright");
  log(`${"=".repeat(60)}`, "cyan");
  console.log("");
}

async function getDockerComposeCommand() {
  if (dockerComposeCommand) {
    return dockerComposeCommand;
  }

  try {
    await execAsync("docker compose version");
    dockerComposeCommand = "docker compose";
    return dockerComposeCommand;
  } catch (error) {
    await execAsync("docker-compose version");
    dockerComposeCommand = "docker-compose";
    return dockerComposeCommand;
  }
}

function isRunningInContainer() {
  return fs.existsSync("/.dockerenv");
}

function dockerGatewayHost() {
  try {
    const routes = fs.readFileSync("/proc/net/route", "utf8").trim().split("\n").slice(1);
    const defaultRoute = routes
      .map((line) => line.trim().split(/\s+/))
      .find((columns) => columns[1] === "00000000" && columns[2] !== "00000000");

    if (!defaultRoute) {
      return null;
    }

    const octets = defaultRoute[2].match(/../g);
    if (!octets) {
      return null;
    }

    return octets
      .reverse()
      .map((octet) => Number.parseInt(octet, 16))
      .join(".");
  } catch (error) {
    return null;
  }
}

function getRedisHostForBackend() {
  if (process.env.TEST_REDIS_HOST) {
    return process.env.TEST_REDIS_HOST;
  }

  if (isRunningInContainer()) {
    return dockerGatewayHost() || "localhost";
  }

  return "localhost";
}

/**
 * Clean up old log files, keeping only the most recent ones
 */
async function cleanupOldLogs() {
  try {
    const logsDir = path.join(process.cwd(), "tests", "logs");

    // Ensure logs directory exists
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true });
      return;
    }

    // Get all backend log files
    const files = fs
      .readdirSync(logsDir)
      .filter((file) => file.startsWith("backend-test-") && file.endsWith(".log"))
      .map((file) => ({
        name: file,
        path: path.join(logsDir, file),
        mtime: fs.statSync(path.join(logsDir, file)).mtime,
      }))
      .sort((a, b) => b.mtime - a.mtime); // Sort by modification time, newest first

    // Keep only the 5 most recent log files
    const filesToDelete = files.slice(5);

    for (const file of filesToDelete) {
      try {
        fs.unlinkSync(file.path);
        log(`Cleaned up old log file: ${file.name}`, "yellow");
      } catch (error) {
        // Ignore errors when deleting old logs
      }
    }
  } catch (error) {
    // Ignore cleanup errors - not critical
  }
}

/**
 * Find the most recent Winston-generated log file for this test run
 */
function findWinstonLogFile() {
  try {
    const logsDir = path.join(process.cwd(), "tests", "logs");

    if (!fs.existsSync(logsDir)) {
      return null;
    }

    // Get all backend log files (Winston generates these)
    const files = fs
      .readdirSync(logsDir)
      .filter((file) => file.startsWith("backend-test-") && file.endsWith(".log") && !file.includes("errors"))
      .map((file) => ({
        name: file,
        path: path.join(logsDir, file),
        mtime: fs.statSync(path.join(logsDir, file)).mtime,
      }))
      .sort((a, b) => b.mtime - a.mtime); // Sort by modification time, newest first

    // Return the most recent log file
    return files.length > 0 ? files[0].path : null;
  } catch (error) {
    return null;
  }
}

/**
 * Dump the tail of a log file to console
 */
async function dumpLogTail(logFilePath, lines = 20) {
  try {
    if (!fs.existsSync(logFilePath)) {
      log("No backend log file found", "yellow");
      return;
    }

    log("", "reset");
    log(`${"=".repeat(60)}`, "red");
    log(`  BACKEND LOG TAIL (Last ${lines} lines)`, "bright");
    log(`${"=".repeat(60)}`, "red");

    // Use tail command if available, otherwise read file manually
    try {
      const { stdout } = await execAsync(`tail -${lines} "${logFilePath}"`);
      console.log(stdout);
    } catch (error) {
      // Fallback: read file manually
      const content = fs.readFileSync(logFilePath, "utf8");
      const allLines = content.split("\n");
      const tailLines = allLines.slice(-lines).join("\n");
      console.log(tailLines);
    }

    log(`${"=".repeat(60)}`, "red");
    log(`Full log available at: ${logFilePath}`, "yellow");
    log("", "reset");
  } catch (error) {
    log(`Failed to dump log tail: ${error.message}`, "red");
  }
}

/**
 * Check if Docker is available and running
 */
async function checkDocker() {
  try {
    await execAsync("docker info");
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * Start Redis container for tests
 */
async function startRedisContainer() {
  log("Starting Redis test container...", "yellow");

  try {
    // Check if container already exists (running or stopped)
    const { stdout: existingContainer } = await execAsync(
      'docker ps -a --filter name=odyssey-test-redis --format "{{.Names}}"',
    );

    if (existingContainer.trim() === "odyssey-test-redis") {
      // Container exists, remove it first
      log("Removing existing test container...", "yellow");
      await execAsync("docker rm -f odyssey-test-redis");
    }

    // Start fresh container
    const compose = await getDockerComposeCommand();
    await execAsync(`${compose} -f tests/docker-compose.test.yml up -d`);

    // Wait for Redis to be ready using Docker health check
    log("Waiting for Redis to be ready...", "yellow");
    for (let i = 0; i < 60; i++) {
      try {
        const { stdout } = await execAsync("docker inspect --format='{{.State.Health.Status}}' odyssey-test-redis");
        if (stdout.trim() === "healthy") {
          log("✓ Redis is healthy!", "green");
          // Give Redis a bit more time to fully stabilize
          await new Promise((resolve) => setTimeout(resolve, 2000));
          return true;
        }
      } catch (error) {
        // Health check not available yet, fall back to ping
        try {
          const { stdout: pingResult } = await execAsync("docker exec odyssey-test-redis redis-cli ping");
          if (pingResult.trim() === "PONG") {
            log("✓ Redis is ready!", "green");
            await new Promise((resolve) => setTimeout(resolve, 2000));
            return true;
          }
        } catch (pingError) {
          // Not ready yet
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    throw new Error("Redis failed to start within 30 seconds");
  } catch (error) {
    log(`Failed to start Redis: ${error.message}`, "red");
    return false;
  }
}

/**
 * Kill process by port using system commands
 */
async function killProcessByPort(port) {
  try {
    log(`🔍 Looking for process on port ${port}...`, "yellow");

    // Find process using the port
    const { stdout } = await execAsync(`lsof -ti:${port} 2>/dev/null || echo ""`);
    const pids = stdout
      .trim()
      .split("\n")
      .filter((pid) => pid && pid.trim());

    if (pids.length === 0) {
      log(`✅ No process found on port ${port}`, "green");
      return true;
    }

    log(`🎯 Found ${pids.length} process(es) on port ${port}: ${pids.join(", ")}`, "cyan");

    // Kill each process
    for (const pid of pids) {
      try {
        log(`🔫 Killing process ${pid}...`, "yellow");
        await execAsync(`kill -TERM ${pid}`);

        // Wait a moment for graceful shutdown
        await new Promise((resolve) => setTimeout(resolve, 2000));

        // Check if process is still running
        try {
          await execAsync(`kill -0 ${pid}`);
          // Process still running, force kill
          log(`💥 Force killing stubborn process ${pid}...`, "yellow");
          await execAsync(`kill -KILL ${pid}`);
        } catch (error) {
          // Process already dead, which is what we want
        }

        log(`✅ Process ${pid} terminated`, "green");
      } catch (error) {
        log(`⚠️ Failed to kill process ${pid}: ${error.message}`, "yellow");
      }
    }

    return true;
  } catch (error) {
    log(`❌ Error in port-based cleanup: ${error.message}`, "red");
    return false;
  }
}

/**
 * Enhanced backend cleanup with multiple fallback strategies
 */
async function cleanupBackend(backendProcess) {
  if (!backendProcess) {
    // Even without a process reference, try port-based cleanup
    log("🧹 No backend process reference, attempting port-based cleanup...", "yellow");
    await killProcessByPort(7501);
    return;
  }

  log("Shutting down backend server gracefully...", "yellow");

  return new Promise(async (resolve) => {
    let shutdownComplete = false;
    let timeoutHandle;

    const completeShutdown = (method) => {
      if (!shutdownComplete) {
        shutdownComplete = true;
        if (timeoutHandle) clearTimeout(timeoutHandle);
        log(`✅ Backend shutdown complete via ${method}`, "green");
        resolve();
      }
    };

    // Step 1: Try graceful shutdown with SIGTERM
    try {
      if (!backendProcess.killed && backendProcess.exitCode === null) {
        log("📤 Sending SIGTERM for graceful shutdown...", "cyan");
        backendProcess.kill("SIGTERM");
      }
    } catch (error) {
      log(`⚠️ Error sending SIGTERM: ${error.message}`, "yellow");
    }

    // Step 2: Set up escalating timeouts
    const gracefulTimeout = setTimeout(async () => {
      if (shutdownComplete) return;

      log("⏰ Graceful shutdown timeout, trying SIGKILL...", "yellow");
      try {
        if (!backendProcess.killed && backendProcess.exitCode === null) {
          backendProcess.kill("SIGKILL");
        }
      } catch (error) {
        log(`⚠️ Error sending SIGKILL: ${error.message}`, "yellow");
      }

      // Step 3: Final timeout for port-based cleanup
      timeoutHandle = setTimeout(async () => {
        if (shutdownComplete) return;

        log("🚨 Process still not dead, trying port-based cleanup...", "red");
        await killProcessByPort(7501);
        completeShutdown("port-based-cleanup");
      }, 3000); // Additional 3 seconds for port cleanup
    }, 10000); // Increased to 10 seconds for graceful shutdown

    // Listen for process exit
    backendProcess.on("exit", (code, signal) => {
      clearTimeout(gracefulTimeout);
      completeShutdown(`process-exit (code: ${code}, signal: ${signal})`);
    });

    backendProcess.on("error", (error) => {
      clearTimeout(gracefulTimeout);
      log(`⚠️ Backend process error: ${error.message}`, "yellow");
      completeShutdown("process-error");
    });

    // Handle case where process is already dead
    if (backendProcess.killed || backendProcess.exitCode !== null) {
      clearTimeout(gracefulTimeout);
      completeShutdown("already-dead");
    }
  });
}

/**
 * Wait for backend server to be ready using HTTP health check
 */
async function waitForBackendReady(port = 7501, timeout = 15000) {
  const startTime = Date.now();

  log("Waiting for backend server to be ready...", "yellow");

  while (Date.now() - startTime < timeout) {
    try {
      // Try to fetch the health endpoint
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000); // 2 second request timeout

      const response = await fetch(`http://localhost:${port}/health`, {
        signal: controller.signal,
        headers: {
          Accept: "application/json",
        },
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        const healthData = await response.json();
        log("✓ Backend server is ready and healthy!", "green");
        log(`  Status: ${healthData.status}`, "cyan");
        return true;
      }
    } catch (error) {
      // Server not ready yet, continue polling
      // Don't log every attempt to avoid spam
    }

    // Wait 500ms before next attempt
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error(`Backend health check failed after ${timeout}ms`);
}

/**
 * Start backend server for integration tests
 */
async function startBackendServer() {
  return new Promise(async (resolve, reject) => {
    log("Starting backend server for integration tests...", "yellow");
    log("Backend logs will be handled by Winston logger", "cyan");

    const env = {
      ...process.env,
      NODE_ENV: "testing",
      PORT: "7501",
      REDIS_HOST: getRedisHostForBackend(),
      REDIS_PORT: "7502",
      REDIS_DB: "14",
      ADMIN_USERNAME: "testadmin",
      ADMIN_PASSWORD: "Test123!",
    };

    const backend = spawn("pnpm", ["--dir", "services/backend", "exec", "tsx", "src/server.ts"], {
      env,
      stdio: ["ignore", "pipe", "pipe"],
      cwd: process.cwd(),
    });

    let stdoutBuffer = "";
    let stderrBuffer = "";

    backend.stdout.on("data", (data) => {
      const output = data.toString();
      stdoutBuffer += output;

      // Log to console for debugging
      console.log("[Backend stdout]:", output.trim());
    });

    backend.stderr.on("data", (data) => {
      const error = data.toString();
      stderrBuffer += error;

      // Log to console for debugging
      console.error("[Backend stderr]:", error.trim());
    });

    backend.on("error", (error) => {
      console.error("[Backend spawn error]:", error);
      reject(error);
    });

    backend.on("exit", (code, signal) => {
      console.error(`[Backend exited] code: ${code}, signal: ${signal}`);
      console.error("[Backend stdout buffer]:", stdoutBuffer);
      console.error("[Backend stderr buffer]:", stderrBuffer);
    });

    // Give the process a moment to start, then begin health checks
    setTimeout(async () => {
      try {
        await waitForBackendReady(7501, 15000);

        // Find the Winston-generated log file after backend is ready
        const winstonLogFile = findWinstonLogFile();
        if (winstonLogFile) {
          backend.logFilePath = winstonLogFile;
          log(`Winston log file found: ${winstonLogFile}`, "green");
        } else {
          log("Warning: Could not find Winston log file", "yellow");
        }

        resolve(backend);
      } catch (error) {
        log(`Backend health check failed: ${error.message}`, "red");
        backend.kill();
        reject(error);
      }
    }, 2000); // Wait 2 seconds before starting health checks
  });
}

/**
 * Run tests with Vitest
 */
async function runTests(testPath, needsBackend = false, testType = "unit") {
  return new Promise((resolve, reject) => {
    let backendProcess = null;

    const runVitest = async () => {
      // Clean up old logs before starting
      if (needsBackend) {
        await cleanupOldLogs();
      }

      // Start backend if needed
      if (needsBackend) {
        try {
          backendProcess = await startBackendServer();
        } catch (error) {
          log(`Failed to start backend: ${error.message}`, "red");
          return reject(error);
        }
      }

      // Run vitest with TEST_TYPE environment variable
      const vitestArgs = ["vitest", "run", "--config", "tests/vitest.config.ts"];
      if (testPath) {
        vitestArgs.push("--dir", testPath);
      }

      // Add bail flag if requested
      if (shouldBail) {
        vitestArgs.push("--bail=1");
        log("🛑 Bail mode enabled - tests will stop on first failure", "yellow");
      }

      const vitest = spawn("npx", vitestArgs, {
        stdio: "inherit",
        shell: true,
        env: {
          ...process.env,
          TEST_TYPE: testType,
        },
      });

      vitest.on("close", async (code) => {
        // If tests failed and we have a backend process with logs, dump the log tail
        if (code !== 0 && backendProcess && backendProcess.logFilePath) {
          await dumpLogTail(backendProcess.logFilePath);
        }

        // Clean up backend process gracefully
        if (backendProcess) {
          await cleanupBackend(backendProcess);
        }

        // Always perform port-based cleanup as final safety measure
        log("🔍 Final port cleanup check...", "cyan");
        await killProcessByPort(7501);

        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Tests failed with exit code ${code}`));
        }
      });

      vitest.on("error", async (error) => {
        // If there was an error and we have backend logs, dump them
        if (backendProcess && backendProcess.logFilePath) {
          await dumpLogTail(backendProcess.logFilePath);
        }

        if (backendProcess) {
          backendProcess.kill();
        }
        reject(error);
      });
    };

    runVitest();
  });
}

/**
 * Clean up test environment
 */
async function cleanup() {
  log("Cleaning up test environment...", "yellow");

  try {
    const compose = await getDockerComposeCommand();
    await execAsync(`${compose} -f tests/docker-compose.test.yml down -v`);
    log("✓ Cleanup complete", "green");
  } catch (error) {
    log(`Warning: Cleanup failed: ${error.message}`, "yellow");
  }
}

/**
 * Pre-test cleanup to ensure clean environment
 */
async function preTestCleanup() {
  log("🧹 Performing pre-test cleanup...", "cyan");

  // Kill any existing backend processes on port 7501
  await killProcessByPort(7501);

  // Clean up any existing test containers
  try {
    const compose = await getDockerComposeCommand();
    await execAsync(`${compose} -f tests/docker-compose.test.yml down -v 2>/dev/null || true`);
    log("✅ Cleaned up existing test containers", "green");
  } catch (error) {
    // Ignore cleanup errors - not critical
    log("⚠️ Could not clean up existing containers (this is usually fine)", "yellow");
  }

  // Wait a moment for ports to be fully released
  await new Promise((resolve) => setTimeout(resolve, 1000));

  log("✅ Pre-test cleanup complete", "green");
}

/**
 * Main test runner
 */
async function main() {
  logSection("Odyssey Health Manager - Test Runner");

  try {
    // Perform pre-test cleanup
    await preTestCleanup();

    // Determine what tests to run
    let testsToRun = [];

    switch (testType) {
      case "unit":
        testsToRun = [
          { name: "Unit Tests", path: "tests/unit", needsDocker: false, needsBackend: false, type: "unit" },
        ];
        break;
      case "integration":
        testsToRun = [
          {
            name: "Integration Tests",
            path: "tests/integration",
            needsDocker: true,
            needsBackend: true,
            type: "integration",
          },
        ];
        break;
      case "e2e":
        testsToRun = [{ name: "E2E Tests", path: "tests/e2e", needsDocker: true, needsBackend: true, type: "e2e" }];
        break;
      case "all":
        testsToRun = [
          { name: "Unit Tests", path: "tests/unit", needsDocker: false, needsBackend: false, type: "unit" },
          {
            name: "Integration Tests",
            path: "tests/integration",
            needsDocker: true,
            needsBackend: true,
            type: "integration",
          },
          { name: "E2E Tests", path: "tests/e2e", needsDocker: true, needsBackend: true, type: "e2e" },
        ];
        break;
      default:
        log(`Unknown test type: ${testType}`, "red");
        log("Valid options: unit, integration, e2e, all", "yellow");
        process.exit(1);
    }

    // Check if we need Docker
    const needsDocker = testsToRun.some((t) => t.needsDocker);

    if (needsDocker) {
      log("Checking Docker availability...", "cyan");
      const dockerAvailable = await checkDocker();

      if (!dockerAvailable) {
        log("❌ Docker is not available or not running!", "red");
        log("", "reset");
        log("Docker is required for integration and E2E tests.", "yellow");
        log("Please ensure Docker Desktop is installed and running.", "yellow");
        log("", "reset");
        log("You can still run unit tests without Docker:", "green");
        log("  npm run test:unit", "bright");
        process.exit(1);
      }

      log("✓ Docker is available", "green");

      // Start Redis container
      const redisStarted = await startRedisContainer();
      if (!redisStarted) {
        process.exit(1);
      }
    }

    // Run each test suite
    for (const testSuite of testsToRun) {
      logSection(testSuite.name);

      try {
        await runTests(testSuite.path, testSuite.needsBackend, testSuite.type);
        log(`✓ ${testSuite.name} passed!`, "green");
      } catch (error) {
        log(`✗ ${testSuite.name} failed!`, "red");
        throw error;
      }
    }

    logSection("All Tests Passed! 🎉");

    // Clean up if not in CI
    if (!isCI && needsDocker) {
      await cleanup();
    }

    process.exit(0);
  } catch (error) {
    log("", "reset");
    log("Test run failed!", "red");
    console.error(error);

    // Clean up on failure
    if (!isCI) {
      await cleanup();
    }

    process.exit(1);
  }
}

// Handle process termination
process.on("SIGINT", async () => {
  log("\nInterrupted! Cleaning up...", "yellow");
  await cleanup();
  process.exit(130);
});

process.on("SIGTERM", async () => {
  log("\nTerminated! Cleaning up...", "yellow");
  await cleanup();
  process.exit(143);
});

// Run the test runner
main();
